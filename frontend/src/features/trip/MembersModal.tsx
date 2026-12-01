import { useId, useRef, useState } from 'react';
import { Check, LoaderCircle, UserMinus, UserPlus } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { ErrorNotice } from '../../components/ui/Feedback';
import { Sheet } from '../../components/ui/Sheet';
import { useTrip } from '../../context/TripContext';
import { cn } from '../../lib/utils';
import { api, errorMessage, expectedUser } from '../../services/api';
import type { Trip, TripMember } from '../../types/api';
import { initial } from '../../utils/format';

export function MembersModal({ trip, currentUserId, isOwner, onClose, onInvite }: {
  trip: Trip; currentUserId?: string; isOwner: boolean; onClose: () => void; onInvite: () => void;
}) {
  const { refresh } = useTrip();
  const [target, setTarget] = useState<TripMember | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const revokeButton = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const active = trip.members.filter((member) => member.status === 'ACTIVE');
  const full = active.length >= 2;
  const hasFormerCompanion = !full && trip.members.length >= 2;
  const canInvite = isOwner && !trip.readOnly && trip.members.length === 1;

  function cancelRevocation() {
    setTarget(null);
    setRevokeError(null);
    requestAnimationFrame(() => revokeButton.current?.focus());
  }

  async function revoke() {
    if (!target || !currentUserId || !isOwner || trip.readOnly || revoking) return;
    setRevoking(true);
    setRevokeError(null);
    try {
      await api(`/trips/${encodeURIComponent(trip.id)}/members/${encodeURIComponent(target.id)}`, {
        method: 'DELETE', headers: expectedUser(currentUserId),
      });
      const updated = await refresh(trip.id);
      if (!updated || updated.members.some((member) => member.id === target.id && member.status === 'ACTIVE')) {
        throw new Error('Đã thu hồi quyền. Hãy thử lại để cập nhật danh sách thành viên.');
      }
      onClose();
    } catch (reason) { setRevokeError(errorMessage(reason)); }
    finally { setRevoking(false); }
  }

  if (target) return <Sheet open variant="dialog" title="Thu hồi quyền đồng hành?" describedBy={descriptionId} busy={revoking} onClose={cancelRevocation}>
    <p id={descriptionId} className="mb-4 break-words text-sm leading-7"><strong>{target.displayName?.trim() || target.nickname}</strong> sẽ mất quyền xem và chỉnh sửa chuyến đi. Chi tiêu và các lần chuyển trả đã ghi vẫn được giữ lại.</p>
    {revokeError && <div className="mb-4"><ErrorNotice>{revokeError}</ErrorNotice></div>}
    <div className="flex flex-wrap justify-end gap-3">
      <Button autoFocus tone="secondary" disabled={revoking} onClick={cancelRevocation}>Hủy</Button>
      <Button tone="danger" disabled={revoking} onClick={() => { void revoke(); }}>
        {revoking && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {revoking ? 'Đang thu hồi…' : 'Thu hồi quyền'}
      </Button>
    </div>
  </Sheet>;

  return <Sheet open title="Thành viên chuyến đi" onClose={onClose}>
    <div className="mb-5 flex items-start justify-between gap-3">
      <p className="min-w-0 break-words text-sm leading-6 text-text-muted [overflow-wrap:anywhere]">{trip.title}</p>
      <span className="shrink-0 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold leading-5 text-accent">{active.length}/2 người</span>
    </div>
    <ul aria-label="Danh sách thành viên đang hoạt động" className="space-y-3">
      {active.map((member) => {
        const owner = member.role === 'OWNER';
        const name = member.displayName?.trim() || member.nickname;
        return <li key={member.id} className="flex items-start gap-3 rounded-card border border-border-main bg-bg-page p-4">
          <span aria-hidden="true" className={cn('flex size-12 shrink-0 items-center justify-center rounded-full font-serif text-xl font-semibold', owner ? 'bg-accent/10 text-accent' : 'bg-route/10 text-route')}>{initial(name)}</span>
          <div className="min-w-0 flex-1">
            <p className="break-words text-base font-semibold leading-6 [overflow-wrap:anywhere]">{name}{member.userId === currentUserId && currentUserId && <span className="ml-1.5 text-xs font-normal text-text-muted">(Bạn)</span>}</p>
            <span className={cn('mt-2 inline-block rounded-btn px-2 py-1 text-xs font-medium leading-5', owner ? 'bg-accent/10 text-accent' : 'bg-route/10 text-route')}>{owner ? 'Trưởng nhóm / Người tạo' : 'Bạn đồng hành / Người tham gia'}</span>
            {isOwner && currentUserId && !trip.readOnly && !owner && <button ref={revokeButton} type="button"
              className="mt-1 flex min-h-11 items-center gap-2 rounded-btn pr-3 text-left text-sm font-semibold text-state-error underline-offset-4 hover:underline"
              onClick={() => setTarget(member)}><UserMinus className="size-4 shrink-0" aria-hidden="true" />Thu hồi quyền</button>}
          </div>
        </li>;
      })}
    </ul>
    {!full && !hasFormerCompanion && <div className="mt-3 flex items-start gap-3 rounded-card border border-dashed border-border-main p-4 text-text-muted">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-bg-page"><UserPlus className="size-5" aria-hidden="true" /></span>
      <div className="min-w-0 py-1"><p className="text-sm font-semibold leading-6">Chưa có người đồng hành</p><p className="mt-1 text-xs leading-5">Một người bạn cùng chuẩn bị cho hành trình.</p></div>
    </div>}
    {trip.readOnly ? <p className="mt-5 text-sm leading-6 text-text-muted">Đây là lịch trình mẫu. Tạo chuyến đi của bạn để mời người đồng hành.</p> : full ? <div role="status" className="mt-5 flex items-start gap-2 rounded-card bg-accent-soft p-4 text-sm leading-6 text-accent"><Check className="mt-0.5 size-5 shrink-0" aria-hidden="true" /><p>Chuyến đi 2 người đã đầy đủ thành viên. Hai bạn đã có thể cùng nhau lên lịch trình.</p></div> : hasFormerCompanion ? <p className="mt-5 text-sm leading-6 text-text-muted">Chuyến đi đã có lịch sử của hai người. Tạo chuyến đi mới để mời người đồng hành khác.</p> : !canInvite && <p className="mt-5 text-sm leading-6 text-text-muted">Chỉ trưởng nhóm mới có quyền tạo liên kết mời bạn đồng hành.</p>}
    {canInvite && <Button className="mt-5 w-full" onClick={onInvite}><UserPlus className="size-5" aria-hidden="true" />Mời người đồng hành</Button>}
    <Button tone="secondary" className="mt-3 w-full" onClick={onClose}>Về lịch trình</Button>
  </Sheet>;
}
