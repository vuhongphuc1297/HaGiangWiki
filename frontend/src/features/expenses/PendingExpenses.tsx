import { useId } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useTrip } from '../../context/TripContext';
import { cn } from '../../lib/utils';
import { money } from '../../utils/format';
import { useExpenseQueue } from './ExpenseQueueContext';

const labels = { pending: 'Chưa đồng bộ', syncing: 'Đang đồng bộ…', failed: 'Cần kiểm tra' };

export function PendingExpenses({ tripId }: { tripId?: string }) {
  const heading = useId();
  const { user, trips } = useTrip();
  const { items, online, syncing, sync, retry, discard } = useExpenseQueue();
  const visible = tripId ? items.filter((item) => item.tripId === tripId) : items;
  if (!visible.length) return null;
  const retryable = (id: string) => Boolean(user && trips.some((trip) => trip.id === id));

  return <section aria-labelledby={heading} className="mb-5 rounded-card border border-border-main bg-surface p-4">
    <h2 id={heading} className="font-serif text-xl font-bold">Khoản chi chờ xử lý</h2>
    <p className="mt-1 text-xs leading-5 text-text-muted">Tổng chi và công nợ chỉ tính các khoản máy chủ đã xác nhận.</p>
    <ul className="mt-3 divide-y divide-border-main border-y border-border-main">
      {visible.map((item) => <li key={item.id} className="space-y-1.5 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="min-w-0 break-words text-sm font-semibold [overflow-wrap:anywhere]">{item.payload.title}</h3>
          <span className="break-words text-sm font-semibold tabular-nums [overflow-wrap:anywhere]">{money(item.payload.amount)}</span>
        </div>
        <span role="status" className={cn('inline-block rounded-btn px-2 py-1 text-xs font-medium', item.status === 'failed'
          ? 'bg-state-warning/10 text-state-warning' : 'bg-accent-soft text-accent')}>{labels[item.status]}</span>
        {item.lastError && <p className="break-words text-xs leading-5 text-text-muted">{item.lastError}</p>}
        {item.status === 'failed' && <div className="flex flex-wrap gap-1">
          {retryable(item.tripId) && <Button tone="secondary" disabled={!online || syncing} onClick={() => { void retry(item); }}>Thử gửi lại</Button>}
          <Button tone="quiet" className="text-state-error" onClick={() => { void discard(item); }}>Xóa khỏi hàng đợi</Button>
        </div>}
      </li>)}
    </ul>
    {visible.some((item) => item.status !== 'failed') && <Button tone="secondary" className="mt-3 w-full" disabled={!online || !user || syncing} onClick={() => { void sync(); }}>
      <RefreshCw aria-hidden="true" className={cn('size-4', syncing && 'animate-spin motion-reduce:animate-none')} />
      {syncing ? 'Đang đồng bộ…' : 'Đồng bộ ngay'}
    </Button>}
  </section>;
}
