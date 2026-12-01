import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api, ApiError, errorMessage, expectedUser, isAccessDenied, isConnectionError } from '../services/api';
import { offlineDb, unavailableTrip, watchOfflineDb } from '../services/offlineDb';
import type { TripScope } from '../services/offlineDb';
import { DEMO_TRIP_ID } from '../types/api';
import type { AuthMe, Trip, TripSummary, User } from '../types/api';
import { attachReturnSync } from './returnSync';

type Workspace = {
  user: User | null; trips: TripSummary[]; trip: Trip | null; loading: boolean; syncing: boolean;
  sessionChecked: boolean; error: string | null; syncError: string | null; lastSyncedAt: number | null;
  offline: boolean; offlineRevision: string | null; queueUserId: string | null;
};
type RefreshOptions = { background?: boolean };
type TripContextValue = Workspace & {
  isDemo: boolean; refresh: (tripId?: string, options?: RefreshOptions) => Promise<Trip | undefined>;
  applyTrip: (trip: Trip) => void;
  denyAccess?: (scope: TripScope, reason: ApiError, revision: string | null) => Promise<void>;
  deleteTrip?: (tripId: string) => Promise<void>;
  logout?: () => Promise<void>;
};
const TripContext = createContext<TripContextValue | null>(null);
const initialWorkspace: Workspace = {
  user: null, trips: [], trip: null, loading: true, syncing: false,
  sessionChecked: false, error: null, syncError: null, lastSyncedAt: null,
  offline: false, offlineRevision: null, queueUserId: null,
};

const tripStorageKey = (userId: string) => `hagiangwiki:trip:${userId}`;
function storedTrip(userId: string): string | null {
  try { return localStorage.getItem(tripStorageKey(userId)); } catch { return null; }
}
function forgetTrip(userId: string, tripId?: string) {
  try {
    if (!tripId || storedTrip(userId) === tripId) localStorage.removeItem(tripStorageKey(userId));
  } catch { /* Storage is optional. */ }
}

export function TripProvider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState(initialWorkspace);
  const latest = useRef(workspace);
  const generation = useRef(0);
  const ongoing = useRef<Promise<Trip | undefined> | null>(null);
  const update = useCallback((change: (current: Workspace) => Workspace) => {
    const next = change(latest.current);
    latest.current = next;
    setWorkspace(next);
  }, []);

  const denyAccess = useCallback(async ({ userId, tripId }: TripScope, reason: ApiError, revision: string | null) => {
    const signedOut = reason.status === 401;
    const applies = latest.current.user?.id === userId && latest.current.offlineRevision === revision;
    const selected = latest.current.trip?.id === tripId || !latest.current.trip;
    if (applies) {
      generation.current += 1;
      ongoing.current = null;
      forgetTrip(userId, signedOut ? undefined : tripId);
      update((current) => ({
        ...current, user: signedOut ? null : current.user,
        trips: signedOut ? [] : current.trips.filter((item) => item.id !== tripId),
        trip: signedOut || current.trip?.id === tripId ? null : current.trip,
        loading: false, syncing: false, offline: false, sessionChecked: true,
        lastSyncedAt: signedOut || current.trip?.id === tripId ? null : current.lastSyncedAt,
        error: signedOut || selected ? errorMessage(reason) : current.error, syncError: null, offlineRevision: null,
      }));
    }
    await offlineDb.deny(userId, signedOut ? null : tripId, errorMessage(reason), revision ?? undefined).catch(() => {});
    if (applies && !signedOut && !selected) {
      const current = await offlineDb.session().catch(() => null);
      if (current?.user?.id === userId && latest.current.user?.id === userId && latest.current.offlineRevision === null) {
        update((workspace) => ({ ...workspace, offlineRevision: current.revision }));
      }
    }
  }, [update]);

  const load = useCallback(async (preferredId?: string, options: RefreshOptions = {}) => {
    const requestId = ++generation.current;
    const currentRequest = () => requestId === generation.current;
    const background = Boolean(options.background && latest.current.trip);
    update((current) => ({ ...current, loading: !background, syncing: background, error: null, syncError: null }));
    let session = await offlineDb.session().catch(() => null);
    if (!currentRequest()) return;
    let scope: TripScope | undefined;
    try {
      const me = await api<AuthMe>('/auth/me');
      if (!currentRequest()) return;
      const { user } = me;
      if (session?.ownerId && session.ownerId !== user.id) forgetTrip(session.ownerId);
      const trips = me.trips.filter((item) => item.id !== DEMO_TRIP_ID && item.membership.status === 'ACTIVE');
      const previouslySelected = latest.current.user?.id === user.id ? latest.current.trip?.id : undefined;
      const wanted = preferredId ?? previouslySelected ?? (session?.user?.id === user.id ? session.selectedTripId : null) ?? undefined;
      if (session) {
        const verified = await offlineDb.verifySession({ ...me, trips }, session.revision).catch(() => null);
        if (!currentRequest()) return;
        if (!verified) {
          const current = await offlineDb.session().catch(() => null);
          if (!currentRequest()) return;
          if (current && current.revision !== session.revision) {
            update(() => ({ ...initialWorkspace, loading: false, sessionChecked: true }));
            return;
          }
        }
        session = verified;
      }
      const recentId = storedTrip(user.id);
      const missing = Boolean(wanted && !trips.some((item) => item.id === wanted));
      if (missing) forgetTrip(user.id, wanted);
      const selected = missing ? undefined : trips.find((item) => item.id === wanted) ?? trips.find((item) => item.id === recentId) ?? trips[0];
      update((current) => {
        const retained = current.user?.id === user.id && current.trip?.id === selected?.id ? current.trip : null;
        return {
          ...current, user, trips, sessionChecked: true, trip: retained, queueUserId: user.id,
          loading: Boolean(selected) && (!retained || !background), syncing: Boolean(retained && background),
          lastSyncedAt: retained ? current.lastSyncedAt : null, offlineRevision: session?.revision ?? null,
          error: missing ? unavailableTrip : null,
        };
      });
      if (!selected) return;
      scope = { userId: user.id, tripId: selected.id };
      const trip = await api<Trip>(`/trips/${encodeURIComponent(selected.id)}`, { headers: expectedUser(user.id) });
      if (!currentRequest()) return;
      if (trip.id !== selected.id || trip.readOnly || !trip.members.some((member) => member.userId === user.id && member.status === 'ACTIVE')) {
        throw new ApiError('Bạn chưa có quyền truy cập chuyến đi này.', 403);
      }
      const savedAt = Date.now();
      if (session) await offlineDb.saveTrip(scope, trip, savedAt, session.revision).catch(() => {});
      if (!currentRequest()) return;
      try { localStorage.setItem(tripStorageKey(user.id), trip.id); } catch { /* Storage is optional. */ }
      update((current) => ({ ...current, trip, loading: false, syncing: false, offline: false, lastSyncedAt: savedAt }));
      return trip;
    } catch (error) {
      if (!currentRequest()) return;
      if (isAccessDenied(error)) {
        if (scope) { await denyAccess(scope, error, session?.revision ?? null); return; }
        const ownerId = session?.ownerId ?? latest.current.queueUserId;
        if (ownerId && session?.user) await offlineDb.deny(ownerId, null, errorMessage(error), session.revision).catch(() => {});
        if (!currentRequest()) return;
        if (ownerId) forgetTrip(ownerId);
        update((current) => ({ ...initialWorkspace, loading: false, sessionChecked: true,
          queueUserId: current.queueUserId, error: ownerId || error.status !== 401 ? errorMessage(error) : null,
        }));
        return;
      }
      if (isConnectionError(error)) {
        const user = session?.user;
        if (session && user && session.expiresAt !== undefined && session.expiresAt <= Date.now()) {
          await offlineDb.expire(user.id, session.revision).catch(() => {});
          if (currentRequest()) update((current) => ({ ...initialWorkspace, loading: false, sessionChecked: true,
            queueUserId: current.queueUserId, error: 'Phiên đã hết hạn. Hãy kết nối mạng và đăng nhập lại.',
          }));
          return;
        }
        const tripId = scope?.tripId ?? preferredId ?? session?.selectedTripId;
        const saved = user && tripId ? await offlineDb.readSnapshot({ userId: user.id, tripId }).catch(() => undefined) : undefined;
        if (!currentRequest()) return;
        const memory = latest.current;
        const retained = memory.trip?.id === tripId && memory.user?.id === user?.id ? memory.trip : null;
        const trip = saved?.trip?.data ?? retained;
        if (trip && user && session) {
          const revision = session.revision;
          const member = trip.members.find((item) => item.userId === user.id && item.status === 'ACTIVE');
          if (member) {
            const { members: _members, stops: _stops, ...summary } = trip;
            const trips = memory.user?.id === user.id && memory.trips.some((item) => item.id === trip.id)
              ? memory.trips : [{ ...summary, membership: member }];
            update((current) => ({ ...current, user, trips, trip, loading: false, syncing: false, sessionChecked: true,
              offline: true, offlineRevision: revision, queueUserId: user.id, lastSyncedAt: saved?.trip?.savedAt ?? memory.lastSyncedAt,
            }));
            return trip;
          }
        }
      }
      update((current) => ({
        ...current, loading: false, syncing: false, sessionChecked: true, offline: isConnectionError(error),
        error: current.trip ? null : errorMessage(error), syncError: current.trip ? errorMessage(error) : null,
      }));
    }
  }, [denyAccess, update]);

  const refresh = useCallback((preferredId?: string, options: RefreshOptions = {}) => {
    if (options.background && ongoing.current) return ongoing.current;
    const request = load(preferredId, options);
    ongoing.current = request;
    void request.finally(() => { if (ongoing.current === request) ongoing.current = null; });
    return request;
  }, [load]);

  const applyTrip = useCallback((trip: Trip) => {
    const { user, trip: previous, offlineRevision } = latest.current;
    if (!user || previous?.id !== trip.id || !trip.members.some((member) => member.userId === user.id && member.status === 'ACTIVE')) return;
    // A PATCH response is newer than any read started before that commit.
    generation.current += 1;
    ongoing.current = null;
    const savedAt = Date.now();
    if (offlineRevision) {
      void offlineDb.saveTrip({ userId: user.id, tripId: trip.id }, trip, savedAt, offlineRevision).catch(() => {});
    }
    update((current) => ({ ...current, trip, loading: false, syncing: false, offline: false, error: null, syncError: null, lastSyncedAt: savedAt,
      trips: current.trips.map((summary) => summary.id === trip.id ? {
        ...summary, title: trip.title, startDate: trip.startDate, durationDays: trip.durationDays,
        vehicle: trip.vehicle, budget: trip.budget, timezone: trip.timezone, version: trip.version,
      } : summary),
    }));
  }, [update]);

  const deleteTrip = useCallback(async (tripId: string) => {
    const user = latest.current.user;
    if (!user) throw new Error('Yêu cầu đăng nhập hoặc phiên làm việc hợp lệ.');
    await api<{ success: true; deletedTripId: string }>(`/trips/${encodeURIComponent(tripId)}`, { method: 'DELETE', headers: expectedUser(user.id) });
    generation.current += 1;
    ongoing.current = null;
    forgetTrip(user.id, tripId);
    if (latest.current.user?.id === user.id) update((current) => {
      const trips = current.trips.filter((trip) => trip.id !== tripId);
      if (current.trip?.id !== tripId) return { ...current, trips };
      return { ...current, trips, trip: null, loading: true, offline: false, lastSyncedAt: null };
    });
    await offlineDb.purge(user.id, tripId).catch(() => {});
    await refresh(latest.current.trip?.id);
  }, [refresh, update]);

  const logout = useCallback(async () => {
    const user = latest.current.user;
    if (!user) return;
    try { await api('/auth/logout', { method: 'POST', headers: expectedUser(user.id) }); }
    catch (error) { if (!(error instanceof ApiError) || error.status !== 401) throw error; }
    generation.current += 1;
    ongoing.current = null;
    forgetTrip(user.id);
    update(() => ({ ...initialWorkspace, loading: false, sessionChecked: true }));
    await offlineDb.purge(user.id);
  }, [update]);

  useEffect(() => {
    void refresh();
    return () => { generation.current += 1; ongoing.current = null; };
  }, [refresh]);

  useEffect(() => {
    const reconnect = () => { void refresh(latest.current.trip?.id, { background: !latest.current.offline }); };
    const disconnect = () => { void refresh(latest.current.trip?.id); };
    const detachReturn = attachReturnSync({ document, window, refresh: reconnect });
    const detachDb = watchOfflineDb((event, remote) => {
      if (!remote || event.kind !== 'access' || latest.current.queueUserId !== event.userId) return;
      update(() => ({ ...initialWorkspace }));
      void refresh();
    });
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', disconnect);
    return () => {
      detachReturn();
      detachDb();
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', disconnect);
    };
  }, [refresh, update]);

  return <TripContext.Provider value={{ ...workspace, isDemo: false, refresh, applyTrip, denyAccess, deleteTrip, logout }}>{children}</TripContext.Provider>;
}

export function DemoTripProvider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState({ ...initialWorkspace, sessionChecked: true });
  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async (_tripId?: string, options: RefreshOptions = {}) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setWorkspace((current) => ({
      ...current, loading: !current.trip, syncing: Boolean(current.trip && options.background), error: null, syncError: null,
    }));
    try {
      const trip = await api<Trip>(`/trips/${DEMO_TRIP_ID}`, { signal: controller.signal });
      if (trip.id !== DEMO_TRIP_ID || !trip.readOnly) throw new Error('Lịch trình tham khảo hiện chưa khả dụng.');
      if (!controller.signal.aborted) {
        setWorkspace((current) => ({
          ...current, trip, loading: false, syncing: false, lastSyncedAt: Date.now(),
        }));
        return trip;
      }
    } catch (reason) {
      if (!controller.signal.aborted) {
        setWorkspace((current) => ({
          ...current, loading: false, syncing: false,
          error: current.trip ? null : errorMessage(reason), syncError: current.trip ? errorMessage(reason) : null,
        }));
      }
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, []);

  useEffect(() => {
    void refresh();
    return () => pending.current?.abort();
  }, [refresh]);

  return <TripContext.Provider value={{ ...workspace, isDemo: true, refresh, applyTrip: () => {} }}>{children}</TripContext.Provider>;
}

export function useTrip() {
  const value = useContext(TripContext);
  if (!value) throw new Error('TripProvider is required.');
  return value;
}
