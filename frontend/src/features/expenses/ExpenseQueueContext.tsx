import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useTrip } from '../../context/TripContext';
import { api, expectedUser, isAccessDenied, isOffline } from '../../services/api';
import { offlineDb, watchOfflineDb } from '../../services/offlineDb';
import type { PendingExpense } from '../../services/offlineDb';
import type { NewExpense } from '../../types/api';
import { submitExpense, syncPendingExpenses } from './offlineQueue';

type QueueContextValue = {
  items: PendingExpense[]; syncing: boolean; saving: boolean; online: boolean; message: string | null;
  confirmed: { userId: string; tripIds: string[] } | null;
  sync: () => Promise<void>; retry: (item: PendingExpense) => Promise<void>; discard: (item: PendingExpense) => Promise<void>;
  add: (tripId: string, payload: NewExpense, key: string) => Promise<'sent' | 'queued'>;
  setSaving: (saving: boolean) => void;
};
const QueueContext = createContext<QueueContextValue | null>(null);
const storageError = 'Chưa thể cập nhật hàng đợi ngoại tuyến. Hãy thử lại.';

export function ExpenseQueueProvider({ children }: { children: ReactNode }) {
  const { user, trip, loading, queueUserId, offlineRevision, denyAccess, refresh } = useTrip();
  const userId = user?.id;
  const tripId = trip?.id;
  const [online, setOnline] = useState(() => !isOffline());
  const [queue, setQueue] = useState<{ userId: string; items: PendingExpense[] } | null>(null);
  const [message, setMessage] = useState<{ userId: string; text: string; pendingId?: string } | null>(null);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState<QueueContextValue['confirmed']>(null);
  const current = useRef({ userId, queueUserId, tripId });
  current.current = { userId, queueUserId, tripId };

  const load = useCallback(async () => {
    if (!queueUserId) return;
    const items = await offlineDb.listPending(queueUserId);
    if (current.current.queueUserId === queueUserId) setQueue({ userId: queueUserId, items });
  }, [queueUserId]);

  const sync = useCallback(async () => {
    if (!userId || current.current.userId !== userId || isOffline()) return;
    setSyncing(userId);
    try {
      await syncPendingExpenses({
        db: offlineDb, userId, onDenied: async (scope, reason, revision) => {
          if (reason.status === 404) {
            if (current.current.tripId === scope.tripId) {
              await refresh(scope.tripId, { background: true });
            } else {
              try { await api(`/trips/${encodeURIComponent(scope.tripId)}`, { headers: expectedUser(userId) }); }
              catch (error) { if (isAccessDenied(error)) await denyAccess?.(scope, error, revision); }
            }
          } else await denyAccess?.(scope, reason, revision);
        },
        onConfirmed: (tripIds) => setConfirmed({ userId, tripIds }),
      });
    } catch {
      setMessage({ userId, text: storageError });
    } finally {
      setSyncing((value) => value === userId ? null : value);
    }
  }, [denyAccess, refresh, userId]);

  useEffect(() => {
    const loadQueue = () => { void load().catch(() => {}); };
    loadQueue();
    return watchOfflineDb((event) => {
      if (event.userId === queueUserId) loadQueue();
    });
  }, [load, queueUserId]);

  useEffect(() => {
    const connect = () => { setOnline(true); void sync(); };
    const disconnect = () => { setOnline(false); };
    const returnToApp = () => { if (document.visibilityState === 'visible') void sync(); };
    window.addEventListener('online', connect);
    window.addEventListener('offline', disconnect);
    window.addEventListener('focus', returnToApp);
    document.addEventListener('visibilitychange', returnToApp);
    return () => {
      window.removeEventListener('online', connect);
      window.removeEventListener('offline', disconnect);
      window.removeEventListener('focus', returnToApp);
      document.removeEventListener('visibilitychange', returnToApp);
    };
  }, [sync]);

  useEffect(() => {
    if (userId && !loading) void sync();
  }, [sync, userId, loading]);

  async function add(expenseTripId: string, payload: NewExpense, idempotencyKey: string) {
    if (!userId || tripId !== expenseTripId) throw new Error('Chuyến đi hoặc phiên đăng nhập đã thay đổi.');
    const scope = { userId, tripId };
    const result = await submitExpense({ db: offlineDb, scope, revision: offlineRevision, idempotencyKey, payload });
    if (result === 'queued') {
      await load().catch(() => {});
      setMessage({ userId, pendingId: idempotencyKey, text: 'Đã lưu tạm vào hàng đợi · Sẽ tự đồng bộ khi có mạng' });
    }
    return result;
  }

  async function retry(item: PendingExpense) {
    if (userId !== item.userId || !offlineRevision || isOffline()) return;
    try {
      const queued = await offlineDb.changePending(item, (record) => record.status === 'failed'
        ? { ...record, status: 'pending', lastError: undefined } : undefined, offlineRevision);
      if (queued) await sync();
    } catch { setMessage({ userId, text: storageError }); }
  }

  async function discard(item: PendingExpense) {
    if (queueUserId !== item.userId) return;
    try { await offlineDb.changePending(item, (record) => record.status === 'failed' ? null : undefined); }
    catch { setMessage({ userId: item.userId, text: storageError }); }
  }

  const items = queue && queue.userId === queueUserId ? queue.items : [];
  const visibleMessage = message && message.userId === queueUserId && (!message.pendingId ||
    items.some((item) => item.id === message.pendingId && item.status !== 'failed')) ? message.text : null;
  return <QueueContext.Provider value={{
    items, online, syncing: Boolean(userId && syncing === userId),
    saving, message: visibleMessage, confirmed,
    add, sync, retry, discard, setSaving,
  }}>{children}</QueueContext.Provider>;
}

export function useExpenseQueue() {
  const value = useContext(QueueContext);
  if (!value) throw new Error('ExpenseQueueProvider is required.');
  return value;
}
