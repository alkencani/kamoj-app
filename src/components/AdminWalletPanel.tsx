import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  History,
  RefreshCw,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  ApiAdminWalletSummary,
  ApiDriverWalletWithUser,
  ApiWalletDeposit,
  ApiWalletLedger,
  ApiWalletLimits,
  ApiWalletWithdrawal,
  getAuthToken,
  kamojekApi,
} from '../lib/api';
import { formatRupiah } from '../utils/format';

interface AdminWalletPanelProps {
  onNotify?: (msg: string) => void;
}

type AdminWalletSubTab = 'deposits' | 'withdrawals' | 'wallets' | 'ledger';

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const AdminWalletPanel: React.FC<AdminWalletPanelProps> = ({ onNotify }) => {
  const [subTab, setSubTab] = useState<AdminWalletSubTab>('deposits');
  const [summary, setSummary] = useState<ApiAdminWalletSummary | null>(null);
  const [limits, setLimits] = useState<ApiWalletLimits | null>(null);
  const [wallets, setWallets] = useState<ApiDriverWalletWithUser[]>([]);
  const [deposits, setDeposits] = useState<ApiWalletDeposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<ApiWalletWithdrawal[]>([]);
  const [ledger, setLedger] = useState<ApiWalletLedger[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refDrafts, setRefDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const hasToken = Boolean(getAuthToken());

  const loadAll = useCallback(async () => {
    if (!hasToken) return;
    setLoading(true);
    setError(null);
    try {
      const [sumRes, wRes, dRes, wdRes, ledRes] = await Promise.all([
        kamojekApi.adminGetWalletSummary(),
        kamojekApi.adminListDriverWallets(),
        kamojekApi.adminListWalletDeposits(),
        kamojekApi.adminListWalletWithdrawals(),
        kamojekApi.adminListWalletLedger(undefined, 150),
      ]);
      setSummary(sumRes.summary);
      setLimits(sumRes.config);
      setWallets(wRes.wallets);
      setDeposits(dRes.deposits);
      setWithdrawals(wdRes.withdrawals);
      setLedger(ledRes.ledger);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data dompet driver.');
    } finally {
      setLoading(false);
    }
  }, [hasToken]);

  useEffect(() => {
    if (hasToken) {
      void loadAll();
    }
  }, [hasToken, loadAll]);

  const handleConfirmDeposit = async (
    d: ApiWalletDeposit,
    status: 'dibayar' | 'gagal' | 'kedaluwarsa'
  ) => {
    setBusyId(d.id);
    setError(null);
    try {
      await kamojekApi.adminConfirmWalletDeposit(d.id, {
        status,
        providerReference: refDrafts[d.id]?.trim() || undefined,
        note: noteDrafts[d.id]?.trim() || undefined,
      });
      onNotify?.(`Deposit ${d.reference_code} ditandai "${status}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses deposit.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewWithdrawal = async (
    w: ApiWalletWithdrawal,
    status: 'disetujui' | 'ditolak' | 'dibayar'
  ) => {
    setBusyId(w.id);
    setError(null);
    try {
      await kamojekApi.adminReviewWalletWithdrawal(w.id, {
        status,
        adminNote: noteDrafts[w.id]?.trim() || undefined,
        proofReference: refDrafts[w.id]?.trim() || undefined,
      });
      onNotify?.(`WD ${w.reference_code} diperbarui menjadi "${status}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses penarikan.');
    } finally {
      setBusyId(null);
    }
  };

  if (!hasToken) {
    return (
      <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.08] p-6 text-center text-xs text-white/60">
        Login admin backend diperlukan untuk mengelola deposit, penarikan (WD), dan ledger dompet driver/kurir.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-base font-extrabold text-white">
            Dompet Driver / Kurir (Deposit, WD &amp; Ledger)
          </h2>
          <p className="text-xs text-white/55">
            Konfirmasi deposit masuk, setujui/tolak/tandai dibayar penarikan (WD), dan pantau mutasi anti saldo negatif.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="min-h-[38px] px-3.5 rounded-xl bg-[#1F1F1F] hover:bg-[#2A2A2A] border border-white/10 text-xs font-bold text-white flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[#2E1417] border border-[#E51E2B]/40 text-xs font-semibold text-[#FF8A91]">
          {error}
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-3.5">
          <div className="text-[11px] font-semibold text-white/55">Total Saldo Driver</div>
          <div className="text-lg font-extrabold text-[#22C55E] tabular-nums mt-0.5">
            {formatRupiah(summary?.totalBalance ?? 0)}
          </div>
          <div className="text-[10.5px] text-white/45">{summary?.totalWallets ?? 0} dompet</div>
        </div>
        <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-3.5">
          <div className="text-[11px] font-semibold text-white/55">Saldo Ditahan (WD)</div>
          <div className="text-lg font-extrabold text-amber-300 tabular-nums mt-0.5">
            {formatRupiah(summary?.totalHeldBalance ?? 0)}
          </div>
          <div className="text-[10.5px] text-white/45">
            {summary?.pendingWithdrawalsCount ?? 0} menunggu · {summary?.approvedWithdrawalsCount ?? 0} disetujui
          </div>
        </div>
        <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-3.5">
          <div className="text-[11px] font-semibold text-white/55">Deposit Menunggu</div>
          <div className="text-lg font-extrabold text-white tabular-nums mt-0.5">
            {formatRupiah(summary?.pendingDepositsAmount ?? 0)}
          </div>
          <div className="text-[10.5px] text-white/45">
            {summary?.pendingDepositsCount ?? 0} permintaan
          </div>
        </div>
        <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-3.5">
          <div className="text-[11px] font-semibold text-white/55">Total WD Dibayar</div>
          <div className="text-lg font-extrabold text-sky-300 tabular-nums mt-0.5">
            {formatRupiah(summary?.paidWithdrawalsAmount ?? 0)}
          </div>
          <div className="text-[10.5px] text-white/45">
            Min WD {formatRupiah(limits?.minWithdrawal ?? 20000)} · Biaya {formatRupiah(limits?.withdrawFee ?? 0)}
          </div>
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="inline-flex flex-wrap rounded-xl bg-[#1A1A1A] border border-white/[0.08] p-1 gap-1">
        {(
          [
            ['deposits', `Deposit (${deposits.filter((d) => d.status === 'menunggu').length})`],
            ['withdrawals', `WD (${withdrawals.filter((w) => w.status === 'menunggu' || w.status === 'disetujui').length})`],
            ['wallets', `Saldo Driver (${wallets.length})`],
            ['ledger', `Mutasi (${ledger.length})`],
          ] as Array<[AdminWalletSubTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold transition-colors ${
              subTab === id
                ? 'bg-[#E51E2B] text-white kamoj-keep-white'
                : 'text-white/65 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* DEPOSITS TABLE */}
      {subTab === 'deposits' && (
        <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden">
          {deposits.length === 0 ? (
            <div className="p-8 text-center text-xs text-white/55">Belum ada permintaan deposit.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-white/50 border-b border-white/[0.06]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Ref / Driver</th>
                    <th className="py-3 px-4 font-semibold">Metode</th>
                    <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                    <th className="py-3 px-4 font-semibold">Ref &amp; Catatan</th>
                    <th className="py-3 px-4 font-semibold">Status &amp; Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {deposits.map((d) => (
                    <tr key={d.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-white">{d.reference_code}</div>
                        <div className="text-[11px] text-white/60">
                          {d.driver_name || d.driver_email || d.driver_id.slice(0, 8)}
                        </div>
                        <div className="text-[10px] text-white/45">{formatDateTime(d.created_at)}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap uppercase font-bold text-white/80">
                        {d.method}
                      </td>
                      <td className="py-3 px-4 text-right font-extrabold text-[#22C55E] tabular-nums whitespace-nowrap">
                        {formatRupiah(d.amount)}
                      </td>
                      <td className="py-3 px-4 min-w-[180px]">
                        {d.status === 'menunggu' ? (
                          <div className="space-y-1">
                            <input
                              type="text"
                              placeholder="Ref pembayaran (opsional)"
                              value={refDrafts[d.id] ?? ''}
                              onChange={(e) =>
                                setRefDrafts((p) => ({ ...p, [d.id]: e.target.value }))
                              }
                              className="w-full min-h-[30px] px-2 rounded-lg bg-[#242424] border border-white/10 text-[11px] text-white"
                            />
                            <input
                              type="text"
                              placeholder="Catatan admin"
                              value={noteDrafts[d.id] ?? ''}
                              onChange={(e) =>
                                setNoteDrafts((p) => ({ ...p, [d.id]: e.target.value }))
                              }
                              className="w-full min-h-[30px] px-2 rounded-lg bg-[#242424] border border-white/10 text-[11px] text-white"
                            />
                          </div>
                        ) : (
                          <div className="text-[11px] text-white/65">
                            {d.provider_reference || d.note || '-'}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {d.status === 'menunggu' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === d.id}
                              onClick={() => void handleConfirmDeposit(d, 'dibayar')}
                              className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-extrabold text-white flex items-center gap-1 kamoj-keep-white"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Konfirmasi</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === d.id}
                              onClick={() => void handleConfirmDeposit(d, 'gagal')}
                              className="min-h-[30px] px-2.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-[11px] font-bold text-white flex items-center gap-1 kamoj-keep-white"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Gagal</span>
                            </button>
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-bold text-white/80 uppercase">
                            {d.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* WITHDRAWALS TABLE */}
      {subTab === 'withdrawals' && (
        <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden">
          {withdrawals.length === 0 ? (
            <div className="p-8 text-center text-xs text-white/55">Belum ada pengajuan penarikan (WD).</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-white/50 border-b border-white/[0.06]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Ref / Driver</th>
                    <th className="py-3 px-4 font-semibold">Tujuan Transfer</th>
                    <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                    <th className="py-3 px-4 font-semibold">Bukti / Catatan</th>
                    <th className="py-3 px-4 font-semibold">Status &amp; Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {withdrawals.map((w) => (
                    <tr key={w.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-white">{w.reference_code}</div>
                        <div className="text-[11px] text-white/60">
                          {w.driver_name || w.driver_email || w.driver_id.slice(0, 8)}
                        </div>
                        <div className="text-[10px] text-white/45">{formatDateTime(w.created_at)}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-white">
                          {w.destination_channel} · {w.destination_account}
                        </div>
                        <div className="text-[11px] text-white/60">a.n. {w.destination_name}</div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="font-extrabold text-white tabular-nums">
                          {formatRupiah(w.amount)}
                        </div>
                        {w.fee > 0 && (
                          <div className="text-[10px] text-white/50 tabular-nums">
                            Biaya {formatRupiah(w.fee)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 min-w-[180px]">
                        {w.status === 'menunggu' || w.status === 'disetujui' ? (
                          <div className="space-y-1">
                            <input
                              type="text"
                              placeholder="No. referensi transfer"
                              value={refDrafts[w.id] ?? ''}
                              onChange={(e) =>
                                setRefDrafts((p) => ({ ...p, [w.id]: e.target.value }))
                              }
                              className="w-full min-h-[30px] px-2 rounded-lg bg-[#242424] border border-white/10 text-[11px] text-white"
                            />
                            <input
                              type="text"
                              placeholder="Catatan admin"
                              value={noteDrafts[w.id] ?? ''}
                              onChange={(e) =>
                                setNoteDrafts((p) => ({ ...p, [w.id]: e.target.value }))
                              }
                              className="w-full min-h-[30px] px-2 rounded-lg bg-[#242424] border border-white/10 text-[11px] text-white"
                            />
                          </div>
                        ) : (
                          <div className="text-[11px] text-white/65">
                            {w.proof_reference || w.admin_note || '-'}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {w.status === 'menunggu' ? (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              disabled={busyId === w.id}
                              onClick={() => void handleReviewWithdrawal(w, 'disetujui')}
                              className="min-h-[30px] px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-[11px] font-bold text-white kamoj-keep-white"
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              disabled={busyId === w.id}
                              onClick={() => void handleReviewWithdrawal(w, 'dibayar')}
                              className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white kamoj-keep-white"
                            >
                              Dibayar
                            </button>
                            <button
                              type="button"
                              disabled={busyId === w.id}
                              onClick={() => void handleReviewWithdrawal(w, 'ditolak')}
                              className="min-h-[30px] px-2.5 rounded-lg bg-red-600/85 hover:bg-red-600 text-[11px] font-bold text-white kamoj-keep-white"
                            >
                              Tolak
                            </button>
                          </div>
                        ) : w.status === 'disetujui' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === w.id}
                              onClick={() => void handleReviewWithdrawal(w, 'dibayar')}
                              className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white kamoj-keep-white"
                            >
                              Tandai Dibayar
                            </button>
                            <button
                              type="button"
                              disabled={busyId === w.id}
                              onClick={() => void handleReviewWithdrawal(w, 'ditolak')}
                              className="min-h-[30px] px-2.5 rounded-lg bg-red-600/85 hover:bg-red-600 text-[11px] font-bold text-white kamoj-keep-white"
                            >
                              Tolak
                            </button>
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-bold text-white/80 uppercase">
                            {w.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* WALLETS LIST */}
      {subTab === 'wallets' && (
        <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden">
          {wallets.length === 0 ? (
            <div className="p-8 text-center text-xs text-white/55">Belum ada akun driver terdaftar.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-white/50 border-b border-white/[0.06]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Driver / Kurir</th>
                    <th className="py-3 px-4 font-semibold">Armada</th>
                    <th className="py-3 px-4 font-semibold text-right">Saldo Tersedia</th>
                    <th className="py-3 px-4 font-semibold text-right">Ditahan (WD)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {wallets.map((w) => (
                    <tr key={w.user_id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4">
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <Wallet className="w-3.5 h-3.5 text-[#E51E2B]" />
                          <span>{w.full_name}</span>
                        </div>
                        <div className="text-[11px] text-white/55">{w.email}</div>
                      </td>
                      <td className="py-3 px-4 uppercase text-white/75 font-semibold">
                        {w.vehicle_type || '-'} {w.plate_number ? `· ${w.plate_number}` : ''}
                      </td>
                      <td className="py-3 px-4 text-right font-extrabold text-[#22C55E] tabular-nums">
                        {formatRupiah(w.balance)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-amber-300 tabular-nums">
                        {formatRupiah(w.held_balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* LEDGER TABLE */}
      {subTab === 'ledger' && (
        <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden">
          {ledger.length === 0 ? (
            <div className="p-8 text-center text-xs text-white/55 flex flex-col items-center gap-2">
              <History className="w-5 h-5 text-white/35" />
              <span>Belum ada riwayat mutasi ledger.</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-white/50 border-b border-white/[0.06]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Waktu / Ref</th>
                    <th className="py-3 px-4 font-semibold">Driver</th>
                    <th className="py-3 px-4 font-semibold">Keterangan</th>
                    <th className="py-3 px-4 font-semibold text-right">Mutasi</th>
                    <th className="py-3 px-4 font-semibold text-right">Saldo Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {ledger.map((l) => (
                    <tr key={l.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-white">{l.reference_code}</div>
                        <div className="text-[10px] text-white/45">{formatDateTime(l.created_at)}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-white/80">
                        {l.driver_name || l.driver_email || l.driver_id.slice(0, 8)}
                      </td>
                      <td className="py-3 px-4 text-white/75">{l.description}</td>
                      <td
                        className={`py-3 px-4 text-right font-extrabold tabular-nums whitespace-nowrap ${
                          l.direction === 'credit'
                            ? 'text-[#22C55E]'
                            : l.direction === 'debit'
                              ? 'text-[#FF6B74]'
                              : 'text-sky-300'
                        }`}
                      >
                        {l.direction === 'credit' ? '+' : l.direction === 'debit' ? '-' : ''}
                        {formatRupiah(l.amount)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-white tabular-nums whitespace-nowrap">
                        {formatRupiah(l.balance_after)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
