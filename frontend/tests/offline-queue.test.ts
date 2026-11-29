import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { ApiError } from '../src/services/api.ts';
import { OfflineDb, memoryOfflineStorage } from '../src/services/offlineDb.ts';
import type { PendingExpense, TripScope } from '../src/services/offlineDb.ts';
import { submitExpense, syncPendingExpenses } from '../src/features/expenses/offlineQueue.ts';
import type { AuthMe, ExpenseLedger, NewExpense, Trip } from '../src/types/api.ts';

const trip: Trip = {
  id: 'trip-a', title: 'Hà Giang', startDate: '2026-11-29', durationDays: 3,
  vehicle: 'XE_MAY', budget: '900000', timezone: 'Asia/Ho_Chi_Minh', version: 1,
  members: [{ id: 'owner', userId: 'user-a', nickname: 'A', displayName: 'A', role: 'OWNER', status: 'ACTIVE' }],
  stops: [{ id: 'stop', tripId: 'trip-a', name: 'Đồng Văn', category: null, day: 2, orderIndex: 0,
    arriveTime: null, leaveTime: null, latitude: null, longitude: null, estimatedCost: '100000', notes: 'Đổ xăng', version: 1 }],
};
const ledger: ExpenseLedger = {
  expenses: [], settlements: [], summary: { totalSpent: '0', budget: trip.budget, remainingBudget: trip.budget,
    spentByMember: { owner: '0' }, settlement: { debtorMemberId: null, creditorMemberId: null, netAmount: '0', isSettled: true } },
};
const scope: TripScope = { userId: 'user-a', tripId: trip.id };
const payload: NewExpense = { title: 'Xăng', amount: '100000', payerMemberId: 'owner', splitType: 'PERSONAL', category: null, stopId: 'stop' };
const auth = (userId = scope.userId, tripIds = [trip.id, 'trip-b']): AuthMe => ({
  user: { id: userId, displayName: userId },
  trips: tripIds.map((id) => ({ ...trip, id, membership: trip.members[0]! })),
});

async function setup() {
  const storage = memoryOfflineStorage();
  const reopen = () => new OfflineDb(storage, true);
  const db = reopen();
  const verify = async (me = auth()) => {
    const session = await db.verifySession(me, (await db.session()).revision);
    assert.ok(session);
    return session.revision;
  };
  const revision = await verify();
  return { db, reopen, verify, revision };
}

const queueItem = (createdAt: number, tripScope = scope): PendingExpense => {
  const key = crypto.randomUUID();
  return { ...tripScope, id: key, idempotencyKey: key, payload, createdAt, status: 'pending' };
};
const unexpected = () => { assert.fail('Unexpected callback'); };

test('the offline trip and ledger snapshots survive reopening and keep separate savedAt timestamps', async () => {
  const { db, reopen, revision } = await setup();
  await db.saveTrip(scope, trip, 1_000, revision);
  await db.saveLedger(scope, ledger, 2_000, revision);
  const next = reopen();
  const session = await next.session();
  assert.equal(session.selectedTripId, trip.id);
  assert.equal(session.user?.id, scope.userId);
  assert.deepEqual(await next.readSnapshot(scope), {
    ...scope, trip: { data: trip, savedAt: 1_000 }, expenseLedger: { data: ledger, savedAt: 2_000 },
  });
  assert.equal(await next.readSnapshot({ ...scope, tripId: 'trip-b' }), undefined);
});

test('an offline submission survives reopening with the exact payload and original key', async () => {
  const { db, reopen, revision } = await setup();
  const idempotencyKey = crypto.randomUUID();
  assert.equal(await submitExpense({ db, scope, revision, idempotencyKey, payload, offline: () => true, send: unexpected }), 'queued');
  const [item] = await reopen().listPending(scope.userId);
  assert.deepEqual(item, { ...scope, id: idempotencyKey, idempotencyKey, payload, createdAt: item?.createdAt, status: 'pending' });
  assert.ok(item && item.createdAt > 0);
  await assert.rejects(submitExpense({ db: new OfflineDb(memoryOfflineStorage(), false), scope, revision, idempotencyKey, payload,
    offline: () => true, send: unexpected }), /Bộ nhớ ngoại tuyến chưa khả dụng/);
});

test('response loss after the server commits leads to one replay and one ledger refresh', async () => {
  const { db, reopen, revision } = await setup();
  const idempotencyKey = crypto.randomUUID();
  const server = new Map<string, NewExpense>();
  const received: string[] = [];
  let inserts = 0;
  const send = async (item: PendingExpense) => {
    received.push(item.idempotencyKey);
    if (!server.has(item.idempotencyKey)) {
      server.set(item.idempotencyKey, item.payload);
      inserts++;
      throw new ApiError('Response lost', 0);
    }
    assert.deepEqual(server.get(item.idempotencyKey), item.payload);
    return { cache: 'HIT' };
  };
  assert.equal(await submitExpense({ db, scope, revision, idempotencyKey, payload, send, offline: () => false }), 'queued');
  const store = reopen();
  const confirmed: string[][] = [];
  const sync = () => syncPendingExpenses({ db: store, userId: scope.userId, send, offline: () => false,
    onDenied: unexpected, onConfirmed: (tripIds) => confirmed.push(tripIds) });
  await Promise.all([sync(), sync()]);
  assert.deepEqual(received, [idempotencyKey, idempotencyKey]);
  assert.equal(inserts, 1);
  assert.deepEqual(confirmed, [[trip.id]]);
  assert.deepEqual(await store.listPending(scope.userId), []);
});

for (const [status, message] of [[401, 'Phiên đã hết hạn'], [403, 'Đã thu hồi quyền'], [404, 'Điểm dừng đã bị xóa']] as const) {
  test(`HTTP ${status} keeps a visible failed item and stops automatic retries`, async () => {
    const { db, revision } = await setup();
    await db.saveTrip(scope, trip, 1_000, revision);
    await db.enqueue(queueItem(1), revision);
    let attempts = 0;
    const sync = () => syncPendingExpenses({
      db, userId: scope.userId, offline: () => false,
      send: async () => { attempts++; throw new ApiError(message, status); },
      onDenied: async (item, reason, lease) => {
        if (reason.status !== 404) await db.deny(item.userId, reason.status === 401 ? null : item.tripId, reason.message, lease);
      },
      onConfirmed: unexpected,
    });
    await sync();
    await sync();
    const [item] = await db.listPending(scope.userId);
    assert.equal(item?.status, 'failed');
    assert.equal(item.lastError, message);
    assert.equal(attempts, 1);
    assert.equal(Boolean(await db.readSnapshot(scope)), status === 404);
    await db.changePending(item, () => null);
    assert.deepEqual(await db.listPending(scope.userId), []);
  });
}

test('a transient error keeps FIFO order and a stale syncing lease can be recovered', async () => {
  const { db, revision } = await setup();
  const first = { ...queueItem(1), status: 'syncing' as const, syncStartedAt: 1 };
  const second = queueItem(2);
  await db.enqueue(second, revision);
  await db.enqueue(first, revision);
  const sent: string[] = [];
  let fail = true;
  const sync = () => syncPendingExpenses({
    db, userId: scope.userId, offline: () => false, onDenied: unexpected, onConfirmed: () => {},
    send: async (item) => {
      sent.push(item.id);
      if (fail) throw new ApiError('Máy chủ chưa sẵn sàng', 503);
    },
  });
  await sync();
  assert.deepEqual(sent, [first.id]);
  assert.deepEqual((await db.listPending(scope.userId)).map((item) => item.status), ['pending', 'pending']);
  fail = false;
  await sync();
  assert.deepEqual(sent, [first.id, first.id, second.id]);
  assert.deepEqual(await db.listPending(scope.userId), []);
});

test('trip deletion and logout erase scoped data and fence out late writes', async () => {
  const { db, revision } = await setup();
  const other = { ...scope, tripId: 'trip-b' };
  await db.saveTrip(scope, trip, 1_000, revision);
  await db.saveLedger(other, ledger, 2_000, revision);
  await db.enqueue(queueItem(1), revision);
  const remaining = queueItem(2, other);
  await db.enqueue(remaining, revision);
  assert.deepEqual(await db.listPending('user-b'), []);
  assert.equal(await db.readSnapshot({ ...scope, userId: 'user-b' }), undefined);

  await db.purge(scope.userId, trip.id);
  assert.equal(await db.readSnapshot(scope), undefined);
  assert.deepEqual(await db.listPending(scope.userId), [remaining]);
  assert.ok(await db.readSnapshot(other));
  await assert.rejects(db.enqueue(queueItem(3), revision), /quyền truy cập/);
  await db.purge(scope.userId);
  await db.saveLedger(other, ledger, 3_000, revision);
  await db.changePending(remaining, (item) => ({ ...item, status: 'failed' }));
  assert.equal((await db.session()).user, null);
  assert.deepEqual(await db.listPending(scope.userId), []);
  assert.equal(await db.readSnapshot(other), undefined);
  assert.equal(await db.verifySession(auth(), revision), null);
});

test('switching accounts or losing access cannot restore another account or a revoked trip', async () => {
  const { db, verify, revision } = await setup();
  await db.saveTrip(scope, trip, 1_000, revision);
  await db.enqueue(queueItem(1), revision);
  await verify(auth(scope.userId, ['trip-b']));
  assert.equal(await db.readSnapshot(scope), undefined);
  assert.equal((await db.listPending(scope.userId))[0]?.status, 'failed');
  await verify(auth('user-b'));
  assert.deepEqual(await db.listPending(scope.userId), []);
  assert.equal(await db.readSnapshot({ ...scope, userId: 'user-b' }), undefined);
  await verify();
  assert.deepEqual(await db.listPending(scope.userId), []);
  assert.equal(await db.readSnapshot(scope), undefined);
});

test('offline reads stop at the verified session expiry while its failed drafts remain recoverable', async () => {
  const { db, verify, revision } = await setup();
  await db.saveTrip(scope, trip, 1_000, revision);
  await db.enqueue(queueItem(1), revision);
  await verify({ ...auth(), sessionExpiresAt: new Date(0).toISOString() });
  assert.equal(await db.readSnapshot(scope), undefined);
  await db.expire(scope.userId, revision);
  assert.equal((await db.session()).user, null);
  const [draft] = await db.listPending(scope.userId);
  assert.equal(draft?.status, 'failed');
  assert.match(draft.lastError ?? '', /hết hạn/);
  await verify();
  assert.equal((await db.listPending(scope.userId))[0]?.idempotencyKey, draft.idempotencyKey);
  assert.equal(await db.readSnapshot(scope), undefined);
});

test('the service worker uses only the versioned shell and bypasses API and non-GET requests', () => {
  const handlers = new Map<string, (event: unknown) => void>();
  const cached: string[] = [];
  const response = { source: 'cache' };
  runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), {
    importScripts: () => {}, URL,
    APP_SHELL_VERSION: 'test', APP_SHELL_ASSETS: ['/index.html', '/assets/app.js'],
    caches: { open: async () => ({ match: async (path: string) => { cached.push(path); return response; } }) },
    self: { location: { origin: 'https://test.invalid' }, addEventListener: (name: string, handler: (event: unknown) => void) => handlers.set(name, handler) },
  });
  const intercepted = (path: string, method = 'GET', mode = 'navigate') => {
    let result: unknown;
    handlers.get('fetch')!({ request: { url: new URL(path, 'https://test.invalid').href, method, mode },
      respondWith: (value: unknown) => { result = value; } });
    return result;
  };
  for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
    assert.equal(intercepted('/api/auth/me', method), undefined);
    assert.equal(intercepted('/api/trips/x/expenses', method), undefined);
  }
  assert.equal(intercepted('/trip', 'POST'), undefined);
  assert.equal(intercepted('https://tiles.test.invalid/map.png', 'GET', 'cors'), undefined);
  return Promise.all([intercepted('/trip?tab=expenses'), intercepted('/assets/app.js', 'GET', 'cors')]).then((results) => {
    assert.deepEqual(results, [response, response]);
    assert.deepEqual(cached, ['/index.html', '/assets/app.js']);
  });
});
