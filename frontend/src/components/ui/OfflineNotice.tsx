import { WifiOff } from 'lucide-react';

const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });

export function OfflineNotice({ savedAt, ledger = false, demo = false }: { savedAt: number | null; ledger?: boolean; demo?: boolean }) {
  return <div role="status" className="flex items-start gap-2 rounded-card border border-state-warning/25 bg-state-warning/10 px-3 py-2.5 text-xs leading-5">
    <WifiOff className="mt-0.5 size-4 shrink-0 text-state-warning" aria-hidden="true" />
    <div>
      <p className="font-semibold">{ledger ? 'Sổ chi tiêu' : 'Đang ngoại tuyến'}{savedAt !== null && <> {ledger ? 'lưu lúc' : '· Dữ liệu lưu lúc'} <time dateTime={new Date(savedAt).toISOString()}>{clock.format(savedAt)}</time></>}</p>
      {!ledger && !demo && <p className="text-text-muted">Bạn vẫn có thể thêm khoản chi. Chỉnh sửa lịch trình, chi tiêu cũ và hành trang cần kết nối mạng.</p>}
    </div>
  </div>;
}
