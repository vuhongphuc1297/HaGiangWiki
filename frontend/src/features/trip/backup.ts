import { apiWithHeaders, expectedUser, isOffline, needsConnection } from '../../services/api';

const backupCollections = ['members', 'stops', 'expenses', 'settlements', 'expenseCategories', 'packingCategories', 'packingItems'] as const;

export async function downloadTripBackup(tripId: string, userId: string) {
  if (isOffline()) throw new Error(needsConnection);
  const { data, headers } = await apiWithHeaders<unknown>(`/trips/${encodeURIComponent(tripId)}/export`, {
    headers: expectedUser(userId), redirect: 'error',
  });
  const fileName = /^attachment;\s*filename="([a-z\d._-]+\.json)"$/i.exec(headers.get('Content-Disposition') ?? '')?.[1];
  const contentType = headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase();
  if (!fileName || contentType !== 'application/json' || !isTripBackup(data, tripId)) {
    throw new Error('Máy chủ trả về bản sao lưu thiếu dữ liệu. Hãy thử xuất lại.');
  }

  const file = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  try { link.click(); }
  finally {
    link.remove();
    // Let browsers start the download before the object URL is released.
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
}

function isTripBackup(value: unknown, tripId: string) {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, unknown>;
  const trip = data.trip;
  const members = data.members;
  return data.schemaVersion === 1 && typeof data.exportedAt === 'string' && Number.isFinite(Date.parse(data.exportedAt))
    && trip !== null && typeof trip === 'object' && 'id' in trip && trip.id === tripId
    && 'title' in trip && typeof trip.title === 'string'
    && 'budget' in trip && typeof trip.budget === 'string' && /^\d+$/.test(trip.budget)
    && 'startDate' in trip && typeof trip.startDate === 'string'
    && 'durationDays' in trip && typeof trip.durationDays === 'number'
    && 'vehicle' in trip && typeof trip.vehicle === 'string'
    && 'timezone' in trip && typeof trip.timezone === 'string'
    && typeof data.exporterMemberId === 'string' && Array.isArray(members)
    && members.some((member: unknown) => member !== null && typeof member === 'object' && 'id' in member && member.id === data.exporterMemberId)
    && backupCollections.every((collection) => Array.isArray(data[collection]));
}

export async function readTripBackup(file: File): Promise<{ source: string; body: unknown }> {
  if (file.size > 4 * 1024 * 1024) throw new Error('Tệp sao lưu vượt quá 4 MiB. Hãy chọn tệp nhỏ hơn.');
  let source: string;
  try { source = await file.text(); }
  catch { throw new Error('Không đọc được tệp. Hãy chọn lại bản sao lưu.'); }
  try { return { source, body: JSON.parse(source) }; }
  catch { throw new Error('Tệp sao lưu không chứa JSON hợp lệ. Hãy chọn tệp .json đã xuất từ HaGiangWiki.'); }
}
