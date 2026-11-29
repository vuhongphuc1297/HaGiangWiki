import { api, ApiError, errorMessage, expectedUser, isAccessDenied, isOffline, needsConnection } from '../../services/api.ts';
import type { OfflineDb, PendingExpense, TripScope } from '../../services/offlineDb.ts';
import type { NewExpense } from '../../types/api';

export function sendExpense({ userId, tripId, idempotencyKey, payload }: PendingExpense) {
  return api(`/trips/${encodeURIComponent(tripId)}/expenses`, {
    method: 'POST', body: payload, headers: { ...expectedUser(userId), 'Idempotency-Key': idempotencyKey },
  });
}

export async function submitExpense({
  db, scope, revision, idempotencyKey, payload, send = sendExpense, offline = isOffline,
}: {
  db: OfflineDb; scope: TripScope; revision: string | null; idempotencyKey: string; payload: NewExpense;
  send?: typeof sendExpense; offline?: () => boolean;
}): Promise<'sent' | 'queued'> {
  const item: PendingExpense = {
    ...scope, id: idempotencyKey, idempotencyKey, payload, createdAt: Date.now(), status: 'pending',
  };
  try {
    if (offline()) throw new ApiError(needsConnection, 0);
    await send(item);
    return 'sent';
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 0) throw error;
    if (!revision) throw new Error('Chưa xác minh được phiên để lưu khoản chi ngoại tuyến. Hãy giữ biểu mẫu và thử lại khi có mạng.');
    await db.enqueue(item, revision);
    return 'queued';
  }
}

const activeRuns = new Map<string, Promise<void>>();
const leaseMs = 30_000; // Longer than the request timeout when Web Locks is unavailable.

export function syncPendingExpenses({
  db, userId, send = sendExpense, offline = isOffline, onDenied, onConfirmed,
}: {
  db: OfflineDb; userId: string; send?: typeof sendExpense; offline?: () => boolean;
  onDenied: (item: TripScope, reason: ApiError, revision: string) => Promise<void>;
  onConfirmed: (tripIds: string[]) => void;
}) {
  const existing = activeRuns.get(userId);
  if (existing) return existing;
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  async function drain() {
    const confirmed = new Set<string>();
    try {
      for (const item of await db.listPending(userId)) {
        if (offline()) break;
        if (item.status === 'failed') continue;
        const session = await db.session();
        if (session.user?.id !== userId) break;
        const startedAt = Date.now();
        const claimed = await db.changePending(item, (current) => {
          if (current.status === 'failed') return;
          if (!locks && current.status === 'syncing' && startedAt - (current.syncStartedAt ?? 0) < leaseMs) return;
          return { ...current, status: 'syncing', syncStartedAt: startedAt };
        }, session.revision);
        if (!claimed) break;
        const ownsAttempt = (current: PendingExpense) => current.status === 'syncing' && current.syncStartedAt === startedAt;
        try {
          await send(item);
        } catch (error) {
          const transient = error instanceof ApiError && (error.status === 0 || error.status >= 500);
          await db.changePending(item, (current) => ownsAttempt(current) ? {
            ...current, status: transient ? 'pending' : 'failed', lastError: errorMessage(error), syncStartedAt: undefined,
          } : undefined);
          // A POST 404 can refer to its stop. Refresh trip access before removing any snapshot.
          if (isAccessDenied(error)) await onDenied(item, error, session.revision);
          if (transient || (error instanceof ApiError && error.status === 401)) break;
          continue;
        }
        await db.changePending(item, (current) => ownsAttempt(current) ? null : undefined);
        confirmed.add(item.tripId);
      }
    } finally {
      if (confirmed.size) onConfirmed([...confirmed]);
    }
  }
  const run = Promise.resolve().then(async () => {
    if (locks) await locks.request(`hagiangwiki:expenses:${userId}`, drain);
    else await drain();
  }).finally(() => activeRuns.delete(userId));
  activeRuns.set(userId, run);
  return run;
}
