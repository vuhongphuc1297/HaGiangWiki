import { useId, useRef, useState } from 'react';
import { Check, Download, Eye, LoaderCircle, LogOut, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Sheet } from '../../components/ui/Sheet';
import { Button } from '../../components/ui/Button';
import { ErrorNotice } from '../../components/ui/Feedback';
import { useTrip } from '../../context/TripContext';
import { errorMessage } from '../../services/api';
import { dateRange, money, vehicleNames } from '../../utils/format';
import { downloadTripBackup } from './backup';

export function SettingsModal({ onClose, onInvite, onEditTrip }: { onClose: () => void; onInvite?: () => void; onEditTrip?: () => void }) {
  const { user, trip, trips, isDemo, refresh, deleteTrip, logout: endSession } = useTrip();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const membership = !isDemo && trip?.members.find((member) => member.userId === user?.id && member.status === 'ACTIVE');
  const owner = membership && membership.role === 'OWNER';
  const disabled = busy || exporting;
  async function logout() {
    setBusy(true);
    try { await endSession?.(); onClose(); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }

  async function exportBackup() {
    if (!trip || !user || !membership || disabled) return;
    setExporting(true);
    setExportError(null);
    try { await downloadTripBackup(trip.id, user.id); }
    catch (reason) { setExportError(errorMessage(reason)); }
    finally { setExporting(false); }
  }

  function cancelDeletion() {
    setConfirmingDelete(false);
    setDeleteError(null);
    requestAnimationFrame(() => deleteButton.current?.focus());
  }

  async function removeTrip() {
    if (!trip || !owner || !deleteTrip || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteTrip(trip.id);
      onClose();
    } catch (reason) { setDeleteError(errorMessage(reason)); }
    finally { setDeleting(false); }
  }

  if (owner && trip && confirmingDelete) {
    return <Sheet open variant="dialog" title="Xóa chuyến đi?" describedBy={descriptionId} busy={deleting} onClose={cancelDeletion}>
      <p id={descriptionId} className="mb-4 break-words text-sm leading-7">Chuyến đi <strong>{trip.title}</strong> cùng toàn bộ lịch trình, các khoản chi tiêu và danh sách hành lý sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.</p>
      {deleteError && <div className="mb-4"><ErrorNotice>{deleteError}</ErrorNotice></div>}
      <div className="flex flex-wrap justify-end gap-3">
        <Button autoFocus tone="secondary" disabled={deleting} onClick={cancelDeletion}>Hủy</Button>
        <Button tone="danger" disabled={deleting} onClick={() => { void removeTrip(); }}>
          {deleting && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {deleting ? 'Đang xóa…' : 'Xóa vĩnh viễn'}
        </Button>
      </div>
    </Sheet>;
  }

  return <Sheet open title="Chuyến đi của bạn" onClose={onClose} busy={disabled}>
    {trip && <div className="mb-5 rounded-card border border-border-main bg-bg-page p-4">
      <p className="font-serif text-xl font-bold">{trip.title}</p>
      <p className="mt-2 text-sm leading-6 text-text-muted">{dateRange(trip.startDate, trip.durationDays)}<br />{trip.durationDays} ngày · {vehicleNames[trip.vehicle]}<br />Ngân sách {money(trip.budget)}</p>
      {isDemo && <p className="mt-3 text-xs text-route">Lịch trình mẫu · Chỉ xem</p>}
    </div>}
    {!isDemo && trip && !owner && <p className="mb-5 flex items-start gap-2 text-sm leading-6 text-text-muted"><Eye className="mt-1 size-4 shrink-0" aria-hidden="true" />Bạn đang xem cấu hình. Chỉ chủ chuyến đi mới có thể chỉnh sửa.</p>}
    {owner && onEditTrip && <Button className="mb-4 w-full" disabled={disabled} onClick={onEditTrip}><Pencil className="size-4" aria-hidden="true" />Chỉnh sửa cấu hình</Button>}
    {user && <p className="mb-5 text-sm text-text-muted">Bạn đang dùng tên <strong className="text-text-main">{user.displayName}</strong>.</p>}
    {trips.length > 1 && <div className="mb-5 space-y-2"><h3 className="field-label">Đổi chuyến đi</h3>{trips.map((item) => <button key={item.id} type="button" disabled={disabled} onClick={() => { setBusy(true); void refresh(item.id).then(onClose).finally(() => setBusy(false)); }} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-btn border border-border-main p-3 text-left text-sm"><span>{item.title}</span>{item.id === trip?.id && <Check aria-hidden="true" className="size-4 shrink-0 text-accent" />}</button>)}</div>}
    {error && <ErrorNotice>{error}</ErrorNotice>}
    {onInvite && <Button tone="secondary" className="mb-2 w-full" disabled={disabled} onClick={onInvite}><UserPlus className="size-4" aria-hidden="true" />Mời người đồng hành</Button>}
    {membership && <div className="mt-2 space-y-2">
      <Button tone="secondary" className="w-full" disabled={disabled} aria-busy={exporting} onClick={() => { void exportBackup(); }}>
        {exporting ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
        {exporting ? 'Đang tải bản sao lưu…' : 'Xuất bản sao lưu (.json)'}
      </Button>
      {exportError && <ErrorNotice>{exportError}</ErrorNotice>}
    </div>}
    <Button tone={owner ? 'secondary' : 'primary'} className="mt-3 w-full" disabled={disabled} onClick={() => { onClose(); navigate('/onboarding?template=1'); }}><Plus className="size-5" aria-hidden="true" />{isDemo ? 'Tạo chuyến đi của bạn' : 'Tạo chuyến đi mới'}</Button>
    {user && <Button tone="quiet" disabled={disabled} className="mt-2 w-full" onClick={() => { void logout(); }}><LogOut className="size-4" aria-hidden="true" />{busy ? 'Đang đăng xuất…' : 'Đăng xuất'}</Button>}
    {owner && trip && <button ref={deleteButton} type="button" disabled={disabled} className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-btn px-4 py-3 text-sm font-semibold text-state-error hover:bg-state-error/10 disabled:opacity-60" onClick={() => setConfirmingDelete(true)}><Trash2 className="size-4" aria-hidden="true" />Xóa chuyến đi này</button>}
  </Sheet>;
}
