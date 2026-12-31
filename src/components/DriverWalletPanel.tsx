import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Clock,
  History,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import {
  ApiDriverWallet,
  ApiWalletDeposit,
  ApiWalletLedger,
  ApiWalletLimits,
  ApiWalletWithdrawal,
  kamojekApi,
} from '../lib/api';
import { formatRupiah } from '../utils/format';

interface DriverWalletPanelProps {
  hasBackendToken: boolean;
  onNotify?: (msg: string) => void;
}

type WalletTabMode = 'deposit' | 'wd' | 'mutasi';

const DEPOSIT_STATUS_META: Record<
  ApiWalletDeposit['status'],
  { label: string; className: string }
> = {
  menunggu: {
    label: 'Menunggu',
    className: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  },
  dibayar: {
    label: 'Dibayar',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  },
  gagal: {
    label: 'Gagal',
    className: 'bg-red-500/15 text-red-300 border-red-400/30',
  },
  kedaluwarsa: {
    label: 'Kedaluwarsa',
    className: 'bg-white/10 text-white/60 border-white/15',
  },
};

const WD_STATUS_META: Record<
  ApiWalletWithdrawal['status'],
  { label: string; className: string }
> = {
  menunggu: {
    label: 'Menunggu',
    className: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  },
  disetujui: {
    label: 'Disetujui',
    className: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  },
  ditolak: {
    label: 'Ditolak (Refund)',
    className: 'bg-red-500/15 text-red-300 border-red-400/30',
  },
  dibayar: {
    label: 'Dibayar',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  },
};

const BANK_CHANNELS = ['BCA', 'BRI', 'BNI', 'Mandiri', 'BSI', 'CIMB Niaga'];
const EWALLET_CHANNELS = ['DANA', 'OVO', 'GoPay', 'ShopeePay', 'LinkAja'];

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const DriverWalletPanel: React.FC<DriverWalletPanelProps> = ({
  hasBackendToken,
  onNotify,
}) => {
  const [wallet, setWallet] = useState<ApiDriverWallet | null>(null);
  const [limits, setLimits] = useState<ApiWalletLimits | null>(null);
  const [deposits, setDeposits] = useState<ApiWalletDeposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<ApiWalletWithdrawal[]>([]);
  const [ledger, setLedger] = useState<ApiWalletLedger[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [activeMode, setActiveMode] = useState<WalletTabMode>('deposit');

  // Deposit form
  const [depositAmount, setDepositAmount] = useState('50000');
  const [depositMethod, setDepositMethod] = useState<ApiWalletDeposit['method']>('qris');
  const [depositNote, setDepositNote] = useState('');

  // Withdrawal form
  const [wdAmount, setWdAmount] = useState('50000');
  const [wdDestType, setWdDestType] = useState<'bank' | 'ewallet'>('bank');
  const [wdChannel, setWdChannel] = useState('BCA');
  const [wdAccount, setWdAccount] = useState('');
  const [wdName, setWdName] = useState('');
  const [wdNote, setWdNote] = useState('');

  const loadWallet = useCallback(async () => {
    if (!hasBackendToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await kamojekApi.driverGetWallet();
      setWallet(data.wallet);
      setLimits(data.config);
      setDeposits(data.deposits);
      setWithdrawals(data.withdrawals);
      setLedger(data.ledger);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat dompet driver.');
    } finally {
      setLoading(false);
    }
  }, [hasBackendToken]);

  useEffect(() => {
    if (hasBackendToken) {
      void loadWallet();
    }
  }, [hasBackendToken, loadWallet]);

  const handleSubmitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(depositAmount) || 0);
    if (amount <= 0) {
      setError('Masukkan nominal deposit yang valid.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await kamojekApi.driverCreateDeposit({
        amount,
        method: depositMethod,
        note: depositNote.trim() || undefined,
      });
      setDepositNote('');
      onNotify?.(`Permintaan deposit ${res.deposit.reference_code} dibuat.`);
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat permintaan deposit.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(wdAmount) || 0);
    if (amount <= 0) {
      setError('Masukkan nominal penarikan yang valid.');
      return;
    }
    if (!wdAccount.trim() || !wdName.trim()) {
      setError('Nomor rekening/e-wallet dan nama pemilik wajib diisi.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await kamojekApi.driverCreateWithdrawal({
        amount,
        destinationType: wdDestType,
        destinationChannel: wdChannel,
        destinationAccount: wdAccount.trim(),
        destinationName: wdName.trim(),
        note: wdNote.trim() || undefined,
      });
      setWdNote('');
      onNotify?.(
        `Pengajuan WD ${res.withdrawal.reference_code} dibuat. Saldo ditahan sementara.`
      );
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengajukan penarikan saldo.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!hasBackendToken) {
    return (
      <section className="rounded-3xl bg-[#181818] border border-white/12 p-4 space-y-2">
        <div className="flex items-center gap-2 text-sm font-extrabold text-white">
          <Wallet className="w-4 h-4 text-[#E51E2B]" />
          <span>Dompet Saldo Driver (Deposit &amp; WD)</span>
        </div>
        <p className="text-xs text-white/65 leading-relaxed">
          Masuk dengan akun driver/kurir backend Anda untuk menggunakan fitur top-up/deposit,
          tarik saldo (WD) ke rekening/e-wallet, dan melihat mutasi saldo asli.
        </p>
      </section>
    );
  }

  const fee = limits?.withdrawFee ?? 0;
  const minDeposit = limits?.minDeposit ?? 10000;
  const minWd = limits?.minWithdrawal ?? 20000;
  const channels = wdDestType === 'bank' ? BANK_CHANNELS : EWALLET_CHANNELS;

  return (
    <section className="rounded-3xl bg-[#181818] border border-white/12 p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-extrabold text-white">
          <Wallet className="w-4 h-4 text-[#E51E2B]" />
          <span>Dompet Saldo Driver / Kurir</span>
        </div>
        <button
          type="button"
          onClick={() => void loadWallet()}
          disabled={loading}
          className="min-h-[34px] px-2.5 rounded-xl bg-[#242424] hover:bg-[#2F2F2F] border border-white/10 text-[11px] font-bold text-white/85 flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Summary balances */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-3.5 rounded-2xl bg-[#242424] border border-white/12">
          <div className="text-[11px] font-semibold text-white/65">Saldo Tersedia</div>
          <div className="text-xl font-extrabold text-[#22C55E] tabular-nums mt-0.5">
            {formatRupiah(wallet?.balance ?? 0)}
          </div>
          <div className="text-[10.5px] text-white/50 mt-0.5">Siap ditarik atau dipakai</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#242424] border border-white/12">
          <div className="text-[11px] font-semibold text-white/65">Saldo Ditahan (WD)</div>
          <div className="text-xl font-extrabold text-amber-300 tabular-nums mt-0.5">
            {formatRupiah(wallet?.held_balance ?? 0)}
          </div>
          <div className="text-[10.5px] text-white/50 mt-0.5">Menunggu proses admin</div>
        </div>
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-[#2E1417] border border-[#E51E2B]/40 text-xs font-semibold text-[#FF8A91]">
          {error}
        </div>
      )}

      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#111111] border border-white/10">
        <button
          type="button"
          onClick={() => setActiveMode('deposit')}
          className={`min-h-[38px] rounded-xl text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
            activeMode === 'deposit'
              ? 'bg-[#E51E2B] text-white kamoj-keep-white'
              : 'text-white/70 hover:text-white'
          }`}
        >
          <ArrowUpFromLine className="w-3.5 h-3.5" />
          <span>Deposit</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveMode('wd')}
          className={`min-h-[38px] rounded-xl text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
            activeMode === 'wd'
              ? 'bg-[#E51E2B] text-white kamoj-keep-white'
              : 'text-white/70 hover:text-white'
          }`}
        >
          <ArrowDownToLine className="w-3.5 h-3.5" />
          <span>Tarik (WD)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveMode('mutasi')}
          className={`min-h-[38px] rounded-xl text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
            activeMode === 'mutasi'
              ? 'bg-[#E51E2B] text-white kamoj-keep-white'
              : 'text-white/70 hover:text-white'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Mutasi</span>
        </button>
      </div>

      {/* DEPOSIT TAB */}
      {activeMode === 'deposit' && (
        <div className="space-y-3">
          <form
            onSubmit={handleSubmitDeposit}
            className="p-3.5 rounded-2xl bg-[#202020] border border-white/10 space-y-2.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">Ajukan Deposit / Top-Up</span>
              <span className="text-[10.5px] text-white/55 tabular-nums">
                Min. {formatRupiah(minDeposit)}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[25000, 50000, 100000, 200000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setDepositAmount(String(amt))}
                  className="px-2.5 py-1 rounded-lg bg-[#2B2B2B] hover:bg-[#363636] text-[11px] font-bold text-white tabular-nums"
                >
                  {formatRupiah(amt)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10.5px] font-semibold text-white/65 mb-1">
                  Nominal (Rp)
                </label>
                <input
                  type="number"
                  min={minDeposit}
                  step="1000"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#282828] border border-white/12 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#E51E2B]"
                  required
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-white/65 mb-1">
                  Metode
                </label>
                <select
                  value={depositMethod}
                  onChange={(e) => setDepositMethod(e.target.value as ApiWalletDeposit['method'])}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#282828] border border-white/12 text-xs font-bold text-white focus:outline-none focus:border-[#E51E2B]"
                >
                  <option value="qris">QRIS</option>
                  <option value="transfer">Transfer Bank</option>
                  <option value="ewallet">E-Wallet</option>
                  <option value="gateway">Gateway Otomatis</option>
                </select>
              </div>
            </div>

            <input
              type="text"
              placeholder="Catatan (opsional, mis. nama pengirim)"
              value={depositNote}
              onChange={(e) => setDepositNote(e.target.value)}
              maxLength={200}
              className="w-full min-h-[38px] px-3 rounded-xl bg-[#282828] border border-white/12 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#E51E2B]"
            />

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[10.5px] text-white/55">
                {limits?.gatewayActive
                  ? `Gateway aktif (${limits.provider})`
                  : 'Konfirmasi manual oleh admin'}
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[40px] px-4 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] disabled:opacity-60 text-xs font-extrabold text-white kamoj-keep-white"
              >
                {submitting ? 'Memproses...' : 'Buat Deposit'}
              </button>
            </div>
          </form>

          <div className="space-y-1.5">
            <div className="text-xs font-extrabold text-white/80">Riwayat Deposit</div>
            {deposits.length === 0 ? (
              <div className="p-3 rounded-xl bg-[#202020] text-[11.5px] text-white/55 text-center">
                Belum ada permintaan deposit.
              </div>
            ) : (
              deposits.map((d) => {
                const badge = DEPOSIT_STATUS_META[d.status];
                return (
                  <div
                    key={d.id}
                    className="p-3 rounded-2xl bg-[#242424] border border-white/10 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-bold text-white">
                          {d.reference_code}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-white/55 mt-0.5 flex items-center gap-1 tabular-nums">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>
                          {d.method.toUpperCase()} · {formatDateTime(d.created_at)}
                        </span>
                      </div>
                      {d.note && <div className="text-[10.5px] text-white/65 mt-0.5">{d.note}</div>}
                    </div>
                    <div className="text-sm font-extrabold text-[#22C55E] tabular-nums shrink-0">
                      +{formatRupiah(d.amount)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* WITHDRAWAL TAB */}
      {activeMode === 'wd' && (
        <div className="space-y-3">
          <form
            onSubmit={handleSubmitWithdrawal}
            className="p-3.5 rounded-2xl bg-[#202020] border border-white/10 space-y-2.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">Ajukan Penarikan Saldo (WD)</span>
              <span className="text-[10.5px] text-white/55 tabular-nums">
                Min. {formatRupiah(minWd)} · Biaya {formatRupiah(fee)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setWdDestType('bank');
                  setWdChannel(BANK_CHANNELS[0]);
                }}
                className={`min-h-[36px] rounded-xl text-xs font-bold border ${
                  wdDestType === 'bank'
                    ? 'bg-[#2E1417] border-[#E51E2B]/60 text-white'
                    : 'bg-[#282828] border-white/10 text-white/70'
                }`}
              >
                Transfer Bank
              </button>
              <button
                type="button"
                onClick={() => {
                  setWdDestType('ewallet');
                  setWdChannel(EWALLET_CHANNELS[0]);
                }}
                className={`min-h-[36px] rounded-xl text-xs font-bold border ${
                  wdDestType === 'ewallet'
                    ? 'bg-[#2E1417] border-[#E51E2B]/60 text-white'
                    : 'bg-[#282828] border-white/10 text-white/70'
                }`}
              >
                E-Wallet
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10.5px] font-semibold text-white/65 mb-1">
                  Tujuan
                </label>
                <select
                  value={wdChannel}
                  onChange={(e) => setWdChannel(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#282828] border border-white/12 text-xs font-bold text-white focus:outline-none focus:border-[#E51E2B]"
                >
                  {channels.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-white/65 mb-1">
                  Nominal WD (Rp)
                </label>
                <input
                  type="number"
                  min={minWd}
                  step="1000"
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#282828] border border-white/12 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#E51E2B]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10.5px] font-semibold text-white/65 mb-1">
                  {wdDestType === 'bank' ? 'Nomor Rekening' : 'Nomor HP E-Wallet'}
                </label>
                <input
                  type="text"
                  placeholder="Contoh: 081234567890"
                  value={wdAccount}
                  onChange={(e) => setWdAccount(e.target.value)}
                  maxLength={40}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#282828] border border-white/12 text-xs font-bold text-white tabular-nums placeholder:text-white/35 focus:outline-none focus:border-[#E51E2B]"
                  required
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-white/65 mb-1">
                  Nama Pemilik
                </label>
                <input
                  type="text"
                  placeholder="Sesuai buku tabungan / akun"
                  value={wdName}
                  onChange={(e) => setWdName(e.target.value)}
                  maxLength={80}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#282828] border border-white/12 text-xs font-bold text-white placeholder:text-white/35 focus:outline-none focus:border-[#E51E2B]"
                  required
                />
              </div>
            </div>

            <input
              type="text"
              placeholder="Catatan (opsional)"
              value={wdNote}
              onChange={(e) => setWdNote(e.target.value)}
              maxLength={200}
              className="w-full min-h-[38px] px-3 rounded-xl bg-[#282828] border border-white/12 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#E51E2B]"
            />

            <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
              <span className="text-white/65 tabular-nums">
                Total ditahan:{' '}
                <strong className="text-white">
                  {formatRupiah((Math.round(Number(wdAmount) || 0) || 0) + fee)}
                </strong>
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[40px] px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-xs font-extrabold text-white kamoj-keep-white"
              >
                {submitting ? 'Memproses...' : 'Ajukan WD'}
              </button>
            </div>
          </form>

          <div className="space-y-1.5">
            <div className="text-xs font-extrabold text-white/80">Riwayat Penarikan (WD)</div>
            {withdrawals.length === 0 ? (
              <div className="p-3 rounded-xl bg-[#202020] text-[11.5px] text-white/55 text-center">
                Belum ada pengajuan penarikan saldo.
              </div>
            ) : (
              withdrawals.map((w) => {
                const badge = WD_STATUS_META[w.status];
                return (
                  <div
                    key={w.id}
                    className="p-3 rounded-2xl bg-[#242424] border border-white/10 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-xs font-bold text-white">
                            {w.reference_code}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-white/80 mt-0.5">
                          {w.destination_channel} · {w.destination_account} ({w.destination_name})
                        </div>
                        <div className="text-[10.5px] text-white/55 tabular-nums">
                          {formatDateTime(w.created_at)}
                          {w.fee > 0 ? ` · Biaya ${formatRupiah(w.fee)}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-extrabold text-white tabular-nums">
                          {formatRupiah(w.amount)}
                        </div>
                        {w.status === 'ditolak' && (
                          <div className="text-[10px] font-bold text-emerald-400">Dikembalikan</div>
                        )}
                      </div>
                    </div>
                    {w.admin_note && (
                      <div className="text-[10.5px] text-amber-200/80 pt-1 border-t border-white/[0.06]">
                        Admin: {w.admin_note}
                      </div>
                    )}
                    {w.proof_reference && (
                      <div className="text-[10.5px] text-emerald-300/85">
                        Ref transfer: {w.proof_reference}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* MUTASI / LEDGER TAB */}
      {activeMode === 'mutasi' && (
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold text-white/80">Riwayat Mutasi / Ledger</div>
          {ledger.length === 0 ? (
            <div className="p-3 rounded-xl bg-[#202020] text-[11.5px] text-white/55 text-center">
              Belum ada mutasi saldo.
            </div>
          ) : (
            ledger.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-2xl bg-[#242424] border border-white/10 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-snug">
                    {item.description}
                  </div>
                  <div className="text-[10.5px] text-white/55 mt-0.5 tabular-nums">
                    {item.reference_code} · {formatDateTime(item.created_at)}
                  </div>
                  <div className="text-[10.5px] text-white/60 tabular-nums mt-0.5">
                    Saldo: {formatRupiah(item.balance_before)} → {formatRupiah(item.balance_after)}
                  </div>
                </div>
                <span
                  className={`text-xs font-extrabold tabular-nums shrink-0 ${
                    item.direction === 'credit'
                      ? 'text-[#22C55E]'
                      : item.direction === 'debit'
                        ? 'text-[#FF6B74]'
                        : 'text-sky-300'
                  }`}
                >
                  {item.direction === 'credit' ? '+' : item.direction === 'debit' ? '-' : ''}
                  {formatRupiah(item.amount)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
};
