import { RefreshCw } from 'lucide-react';

export type AdminBackendStatus = 'checking' | 'online' | 'offline';

export const INITIAL_ADMIN_BACKEND_STATUS: AdminBackendStatus = 'checking';

interface AdminBackendStatusMessageProps {
  status: AdminBackendStatus;
  onRetry: () => void;
}

export function AdminBackendStatusMessage({ status, onRetry }: AdminBackendStatusMessageProps) {
  if (status === 'online') return null;

  if (status === 'checking') {
    return (
      <div role="status" className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 text-xs text-white/65">
        Memeriksa koneksi backend...
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#2A1E14] border border-amber-500/40 p-3 text-xs text-amber-200 leading-relaxed">
      <div>
        Backend API belum terdeteksi di origin ini. Pastikan server Node/Express aktif dan variabel{' '}
        <code className="font-mono text-white">ADMIN_EMAIL</code> &amp;{' '}
        <code className="font-mono text-white">ADMIN_PASSWORD</code> terisi di server.
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-amber-300/30 px-2.5 font-bold text-amber-100 hover:bg-amber-200/10"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Coba lagi
      </button>
    </div>
  );
}
