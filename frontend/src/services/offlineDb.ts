import type { AuthMe, ExpenseLedger, NewExpense, Trip, User } from '../types/api';

export type TripScope = { userId: string; tripId: string };
type Saved<T> = { data: T; savedAt: number };
type Snapshot = TripScope & { trip?: Saved<Trip>; expenseLedger?: Saved<ExpenseLedger> };
export type PendingExpense = TripScope & {
  id: string; idempotencyKey: string; payload: NewExpense; createdAt: number;
  status: 'pending' | 'syncing' | 'failed'; lastError?: string; syncStartedAt?: number;
};
type Session = {
  id: 'active'; revision: string; ownerId: string | null; user: User | null;
  tripIds: string[]; selectedTripId: string | null; expiresAt?: number;
};
type Table<T> = {
  get: (key: IDBValidKey) => Promise<T | undefined>;
  all: () => Promise<T[]>;
  put: (value: T) => Promise<unknown>;
  remove: (key: IDBValidKey) => Promise<unknown>;
};
type Tables = { session: Table<Session>; snapshots: Table<Snapshot>; pendingExpenses: Table<PendingExpense> };
type Transaction = <T>(write: boolean, work: (tables: Tables) => Promise<T>) => Promise<T>;
type Change = { kind: 'queue' | 'access'; userId: string };

const stores = {
  session: 'id',
  snapshots: ['userId', 'tripId'],
  pendingExpenses: ['userId', 'tripId', 'id'],
} as const;
const blank: Session = { id: 'active', revision: '', ownerId: null, user: null, tripIds: [], selectedTripId: null };
export const unavailableTrip = 'Chuyến đi đã bị xóa hoặc bạn không còn quyền truy cập.';
const expiredSession = 'Phiên của tài khoản này đã hết hạn. Vui lòng đăng nhập lại.';
const scopeKey = ({ userId, tripId }: TripScope) => [userId, tripId];
const queueKey = (item: PendingExpense) => [...scopeKey(item), item.id];
const canRead = (session: Session | undefined, scope: TripScope) =>
  session?.user?.id === scope.userId && session.tripIds.includes(scope.tripId) &&
  (session.expiresAt === undefined || session.expiresAt > Date.now());

function request<T>(value: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    value.onsuccess = () => resolve(value.result);
    value.onerror = () => reject(value.error);
  });
}

function indexedTransactions(factory: IDBFactory, name: string): Transaction {
  let connection: Promise<IDBDatabase> | undefined;
  function open() {
    if (connection) return connection;
    const opening = factory.open(name, 1);
    opening.onupgradeneeded = () => {
      for (const [store, keyPath] of Object.entries(stores)) {
        opening.result.createObjectStore(store, { keyPath: typeof keyPath === 'string' ? keyPath : [...keyPath] });
      }
    };
    connection = request(opening).then((db) => {
      db.onversionchange = () => { db.close(); connection = undefined; };
      return db;
    }).catch((error: unknown) => { connection = undefined; throw error; });
    return connection;
  }
  return async (write, work) => {
    const tx = (await open()).transaction(Object.keys(stores), write ? 'readwrite' : 'readonly');
    const complete = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Giao dịch ngoại tuyến bị hủy.'));
    });
    function table<T>(name: keyof Tables): Table<T> {
      const store = tx.objectStore(name);
      return {
        get: (key) => request(store.get(key)),
        all: () => request(store.getAll()),
        put: (value) => request(store.put(value)),
        remove: (key) => request(store.delete(key)),
      };
    }
    try {
      const result = await work({ session: table('session'), snapshots: table('snapshots'), pendingExpenses: table('pendingExpenses') });
      await complete;
      return result;
    } catch (error) {
      try { tx.abort(); } catch { /* The transaction may already be closed. */ }
      await complete.catch(() => {});
      throw error;
    }
  };
}

export function memoryOfflineStorage(): Transaction {
  const records = { session: new Map(), snapshots: new Map(), pendingExpenses: new Map() };
  let tail = Promise.resolve<unknown>(undefined);
  return (write, work) => {
    const run = tail.then(async () => {
      const next = write ? structuredClone(records) : records;
      function table<T>(name: keyof Tables): Table<T> {
        const map = next[name];
        const keyPath = stores[name];
        return {
          get: async (key) => structuredClone(map.get(JSON.stringify(key))),
          all: async () => structuredClone([...map.values()]),
          put: async (value) => {
            const fields = value as Record<string, unknown>;
            const key = typeof keyPath === 'string' ? fields[keyPath] : keyPath.map((field) => fields[field]);
            map.set(JSON.stringify(key), structuredClone(value));
          },
          remove: async (key) => { map.delete(JSON.stringify(key)); },
        };
      }
      const result = await work({ session: table('session'), snapshots: table('snapshots'), pendingExpenses: table('pendingExpenses') });
      if (write) Object.assign(records, next);
      return result;
    });
    tail = run.catch(() => {});
    return run;
  };
}

export class OfflineDb {
  private readonly transact: Transaction;
  private readonly durable: boolean;
  private readonly changed: (event: Change) => void;

  constructor(
    transact = typeof indexedDB === 'undefined' ? memoryOfflineStorage() : indexedTransactions(indexedDB, 'hagiangwiki-offline'),
    durable = typeof indexedDB !== 'undefined',
    changed: (event: Change) => void = () => {},
  ) {
    this.transact = transact;
    this.durable = durable;
    this.changed = changed;
  }

  session = () => this.transact(false, async ({ session }) => await session.get('active') ?? blank);

  async verifySession(me: AuthMe, revision: string) {
    const result = await this.transact(true, async ({ session, snapshots, pendingExpenses }) => {
      const previous = await session.get('active') ?? blank;
      if (previous.revision !== revision) return null;
      const userId = me.user.id;
      const tripIds = me.trips.map((trip) => trip.id);
      const sameOwner = previous.ownerId === userId;
      const lostAccess = sameOwner && previous.tripIds.some((id) => !tripIds.includes(id));
      const next: Session = {
        id: 'active', user: me.user, ownerId: userId, tripIds,
        revision: previous.user?.id === userId && !lostAccess ? revision : crypto.randomUUID(),
        selectedTripId: sameOwner && tripIds.includes(previous.selectedTripId ?? '') ? previous.selectedTripId : null,
        expiresAt: me.sessionExpiresAt ? Date.parse(me.sessionExpiresAt) : undefined,
      };
      if (!sameOwner || lostAccess) {
        for (const snapshot of await snapshots.all()) {
          if (snapshot.userId !== userId || !tripIds.includes(snapshot.tripId)) await snapshots.remove(scopeKey(snapshot));
        }
        for (const item of await pendingExpenses.all()) {
          if (item.userId !== userId) await pendingExpenses.remove(queueKey(item));
          else if (!tripIds.includes(item.tripId) && item.status !== 'failed') {
            await pendingExpenses.put({ ...item, status: 'failed', lastError: unavailableTrip });
          }
        }
      }
      await session.put(next);
      return { next, previousOwner: previous.ownerId, lostAccess };
    });
    if (result?.previousOwner && (result.previousOwner !== me.user.id || result.lostAccess)) {
      this.changed({ kind: 'access', userId: result.previousOwner });
    }
    return result?.next ?? null;
  }

  async readSnapshot(scope: TripScope) {
    return this.transact(false, async ({ session, snapshots }) => canRead(await session.get('active'), scope)
      ? snapshots.get(scopeKey(scope)) : undefined);
  }

  async saveTrip(scope: TripScope, trip: Trip, savedAt: number, revision: string) {
    await this.transact(true, async ({ session, snapshots }) => {
      const current = await session.get('active');
      if (!current || current.revision !== revision || !canRead(current, scope)) return;
      const previous = await snapshots.get(scopeKey(scope));
      const cached = previous?.trip;
      if (!cached || (cached.savedAt <= savedAt && cached.data.version <= trip.version)) {
        await snapshots.put({ ...previous, ...scope, trip: { data: trip, savedAt } });
      }
      await session.put({ ...current, selectedTripId: scope.tripId });
    });
  }

  async saveLedger(scope: TripScope, data: ExpenseLedger, savedAt: number, revision: string) {
    await this.transact(true, async ({ session, snapshots }) => {
      const current = await session.get('active');
      if (current?.revision !== revision || !canRead(current, scope)) return;
      const previous = await snapshots.get(scopeKey(scope));
      if ((previous?.expenseLedger?.savedAt ?? 0) <= savedAt) await snapshots.put({ ...previous, ...scope, expenseLedger: { data, savedAt } });
    });
  }

  async deny(userId: string, tripId: string | null, lastError: string, revision?: string) {
    const changed = await this.transact(true, async ({ session, snapshots, pendingExpenses }) => {
      const current = await session.get('active') ?? blank;
      if (current.ownerId !== userId || (revision !== undefined && current.revision !== revision)) return false;
      await session.put(tripId
        ? { ...current, revision: crypto.randomUUID(), tripIds: current.tripIds.filter((id) => id !== tripId),
          selectedTripId: current.selectedTripId === tripId ? null : current.selectedTripId }
        : { ...blank, revision: crypto.randomUUID(), ownerId: userId });
      for (const snapshot of await snapshots.all()) {
        if (snapshot.userId === userId && (!tripId || snapshot.tripId === tripId)) await snapshots.remove(scopeKey(snapshot));
      }
      for (const item of await pendingExpenses.all()) {
        if (item.userId === userId && (!tripId || item.tripId === tripId) && item.status !== 'failed') {
          await pendingExpenses.put({ ...item, status: 'failed', lastError });
        }
      }
      return true;
    });
    if (changed) this.changed({ kind: 'access', userId });
  }

  expire = (userId: string, revision: string) => this.deny(userId, null, expiredSession, revision);

  async purge(userId: string, tripId?: string) {
    await this.transact(true, async ({ session, snapshots, pendingExpenses }) => {
      const current = await session.get('active');
      if (current?.ownerId === userId) await session.put(tripId
        ? { ...current, revision: crypto.randomUUID(), tripIds: current.tripIds.filter((id) => id !== tripId),
          selectedTripId: current.selectedTripId === tripId ? null : current.selectedTripId }
        : { ...blank, revision: crypto.randomUUID() });
      const matches = (row: TripScope) => tripId ? row.tripId === tripId : row.userId === userId;
      for (const snapshot of await snapshots.all()) if (matches(snapshot)) await snapshots.remove(scopeKey(snapshot));
      for (const item of await pendingExpenses.all()) if (matches(item)) await pendingExpenses.remove(queueKey(item));
    });
    this.changed({ kind: 'access', userId });
  }

  async enqueue(item: PendingExpense, revision: string) {
    if (!this.durable) throw new Error('Bộ nhớ ngoại tuyến chưa khả dụng. Hãy giữ biểu mẫu và thử lại khi có mạng.');
    await this.transact(true, async ({ session, pendingExpenses }) => {
      const current = await session.get('active');
      if (current?.revision !== revision || !canRead(current, item)) throw new Error('Phiên hoặc quyền truy cập chuyến đi đã thay đổi.');
      if (!await pendingExpenses.get(queueKey(item))) await pendingExpenses.put(item);
    });
    this.changed({ kind: 'queue', userId: item.userId });
  }

  listPending(userId: string) {
    return this.transact(false, async ({ session, pendingExpenses }) => (await session.get('active'))?.ownerId === userId
      ? (await pendingExpenses.all()).filter((item) => item.userId === userId).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)) : []);
  }

  async changePending(item: PendingExpense, update: (current: PendingExpense) => PendingExpense | null | undefined, revision?: string) {
    const changed = await this.transact(true, async ({ session, pendingExpenses }) => {
      const active = await session.get('active');
      if (active?.ownerId !== item.userId || (revision !== undefined && (active.revision !== revision || !canRead(active, item)))) return false;
      const key = queueKey(item);
      const current = await pendingExpenses.get(key);
      if (!current) return false;
      const next = update(current);
      if (next === undefined) return false;
      if (next === null) await pendingExpenses.remove(key);
      else await pendingExpenses.put(next);
      return true;
    });
    if (changed) this.changed({ kind: 'queue', userId: item.userId });
    return changed;
  }
}

const channel = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hagiangwiki-offline') : null;
const listeners = new Set<(event: Change, remote: boolean) => void>();
if (channel) channel.onmessage = ({ data }: MessageEvent<Change>) => listeners.forEach((listener) => listener(data, true));
export const offlineDb = new OfflineDb(undefined, undefined, (event) => {
  listeners.forEach((listener) => listener(event, false));
  channel?.postMessage(event);
});
export function watchOfflineDb(listener: (event: Change, remote: boolean) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
