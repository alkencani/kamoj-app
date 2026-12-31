import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Car,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  Moon,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { AdminDriver, DriverApplication } from '../types';
import { AppTheme } from '../hooks/useTheme';
import {
  detectBackendAvailable,
  isBackendConfigured,
  isStrongPasswordClient,
  kamojekApi,
  setAuthToken,
} from '../lib/api';

interface DriverLoginGateProps {
  drivers: AdminDriver[];
  driverApplications: DriverApplication[];
  activeCityLabel: string;
  theme: AppTheme;
  onToggleTheme: () => void;
  onAuthenticated: (driver: AdminDriver) => void;
  onBackToCustomer: () => void;
}

export function DriverLoginGate({
  drivers,
  driverApplications,
  activeCityLabel,
  theme,
  onToggleTheme,
  onAuthenticated,
  onBackToCustomer,
}: DriverLoginGateProps) {
  const [viewMode, setViewMode] = useState<'login' | 'forgot' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [simulationResetHint, setSimulationResetHint] = useState<string | null>(null);

  const [backendReady, setBackendReady] = useState(isBackendConfigured());
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let alive = true;
    detectBackendAvailable().then((ok) => {
      if (alive) setBackendReady(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  const registeredDrivers = React.useMemo(() => {
    const map = new Map<string, AdminDriver>();
    for (const d of drivers) {
      const e = (d.email || '').trim().toLowerCase();
      if (e) {
        map.set(e, d);
      }
    }
    for (const app of driverApplications) {
      if (app.status !== 'disetujui') continue;
      const e = (app.email || '').trim().toLowerCase();
      if (!e || map.has(e)) continue;
      const serviceText =
        app.serviceType === 'mobil' ? 'Mobil' : app.serviceType === 'kurir' ? 'Kurir' : 'Motor';
      map.set(e, {
        id: `drv-app-${app.id}`,
        name: app.fullName,
        email: app.email,
        vehicle: `${app.vehicleModel} (${serviceText})`,
        plate: app.plateNumber,
        rating: 4.95,
        city: app.city,
        phone: app.phone,
        status: 'online',
        isSample: true,
      });
    }
    return Array.from(map.entries()).map(([normalizedEmail, driver]) => ({
      email: normalizedEmail,
      driver,
    }));
  }, [drivers, driverApplications]);

  const handleSubmitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedPassword = password.trim();

    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setErrorMsg('Masukkan email Driver/Kurir terdaftar yang valid.');
      return;
    }
    if (trimmedPassword.length < 6) {
      setErrorMsg('Kata sandi Driver/Kurir minimal 6 karakter.');
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');

    const hasBackend = backendReady || (await detectBackendAvailable());
    if (hasBackend) {
      setBusy(true);
      try {
        const res = await kamojekApi.login(normalizedEmail, trimmedPassword);
        if (res.user.role !== 'driver' && res.user.role !== 'admin') {
          setErrorMsg('Akun ini bukan akun Driver atau Kurir terdaftar.');
          setBusy(false);
          return;
        }
        setAuthToken(res.token);
        const dp = res.driverProfile;
        const matched = registeredDrivers.find((r) => r.email === normalizedEmail)?.driver;
        setPassword('');
        onAuthenticated(
          matched || {
            id: res.user.id,
            name: res.user.full_name || res.user.email,
            email: res.user.email,
            vehicle: dp
              ? `${dp.vehicle_model} (${dp.vehicle_type.toUpperCase()})`
              : 'Kendaraan Mitra Terdaftar',
            plate: dp?.plate_number || '-',
            rating: dp?.rating_avg || 5.0,
            city: dp?.city || activeCityLabel,
            phone: res.user.phone || '-',
            status: dp?.status || 'online',
            isSample: true,
          }
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Login Driver/Kurir gagal.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // Offline fallback mode when backend server is unreachable
    const pendingMatch = driverApplications.find(
      (a) => a.email.trim().toLowerCase() === normalizedEmail && a.status !== 'disetujui'
    );
    if (pendingMatch) {
      setErrorMsg(
        pendingMatch.status === 'ditolak'
          ? 'Pendaftaran email Driver/Kurir ini ditolak admin.'
          : 'Akun Driver/Kurir masih Menunggu Verifikasi Admin sebelum dapat masuk.'
      );
      return;
    }

    const match = registeredDrivers.find((r) => r.email === normalizedEmail);
    if (!match) {
      setErrorMsg(
        'Email Driver/Kurir tidak terdaftar atau belum disetujui Admin.'
      );
      return;
    }

    setPassword('');
    setShowPassword(false);
    onAuthenticated(match.driver);
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setSimulationResetHint(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setErrorMsg('Masukkan alamat email Driver/Kurir yang terdaftar.');
      return;
    }

    const hasBackend = backendReady || (await detectBackendAvailable());
    if (!hasBackend) {
      setErrorMsg('Server backend belum terhubung untuk memproses reset kata sandi.');
      return;
    }

    setBusy(true);
    try {
      const res = await kamojekApi.forgotPassword(normalizedEmail);
      setSuccessMsg(res.message);
      if (res.simulationCode) {
        setSimulationResetHint(res.simulationCode);
        setResetCode(res.simulationCode);
      }
      setViewMode('reset');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal meminta kode reset kata sandi.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setErrorMsg('Email wajib valid.');
      return;
    }
    if (resetCode.trim().length < 6) {
      setErrorMsg('Masukkan kode reset kata sandi.');
      return;
    }
    const pwdIssue = isStrongPasswordClient(newPassword);
    if (pwdIssue) {
      setErrorMsg(pwdIssue);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setBusy(true);
    try {
      const res = await kamojekApi.resetPassword({
        email: normalizedEmail,
        code: resetCode.trim(),
        newPassword,
        confirmPassword: confirmNewPassword,
      });
      setNewPassword('');
      setConfirmNewPassword('');
      setResetCode('');
      setSimulationResetHint(null);
      setSuccessMsg(res.message);
      setViewMode('login');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[960] bg-[#141414] text-white flex flex-col overflow-y-auto">
      <header className="shrink-0 bg-[#181818] border-b border-white/12 px-4 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToCustomer}
          className="min-h-[40px] px-3 rounded-xl bg-[#242424] hover:bg-[#303030] border border-white/12 text-white font-bold text-xs flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Beranda Customer</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
          className="h-10 px-3 rounded-xl bg-[#242424] hover:bg-[#303030] border border-white/12 text-xs font-bold text-white flex items-center gap-1.5 transition-colors"
        >
          {theme === 'dark' ? (
            <Sun className="w-3.5 h-3.5 text-[#E51E2B]" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-[#E51E2B]" />
          )}
          <span className="hidden sm:inline">{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
        </button>
      </header>

      <div className="flex-1 flex items-center justify-center p-5">
        <div className="w-full max-w-[400px] rounded-3xl bg-[#1C1C1C] border border-white/12 p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#E51E2B] text-white flex items-center justify-center shrink-0 kamoj-keep-white">
              {viewMode === 'login' ? <Car className="w-6 h-6" /> : <KeyRound className="w-6 h-6" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-extrabold text-white tracking-tight">
                  {viewMode === 'login'
                    ? 'Login Mode Driver / Kurir'
                    : viewMode === 'forgot'
                      ? 'Lupa Kata Sandi Mitra'
                      : 'Atur Kata Sandi Baru'}
                </h1>
                {!backendReady && (
                  <span className="px-2 py-0.5 rounded-md bg-[#2E1417] border border-[#E51E2B]/40 text-[10px] font-extrabold text-[#FF6B74]">
                    Mode Offline
                  </span>
                )}
              </div>
              <p className="text-xs text-white/70 mt-0.5">
                {viewMode === 'login'
                  ? 'Masuk memakai email & kata sandi pendaftaran Driver/Kurir.'
                  : 'Pemulihan akses akun Driver / Kurir terdaftar.'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#2E1417] border border-[#E51E2B]/35 px-3 py-2.5 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-[#FF6B74] shrink-0 mt-0.5" />
            <p className="text-[11px] text-white/90 leading-relaxed font-medium">
              {backendReady
                ? 'Terhubung ke server KamOjek: akun diverifikasi di backend & wajib berstatus Disetujui Admin.'
                : 'Backend belum aktif pada host ini. Gunakan akun mitra lokal yang sudah disetujui Admin.'}
            </p>
          </div>

          {successMsg && (
            <div className="rounded-2xl bg-[#16A34A]/15 border border-[#22C55E]/45 px-3 py-2.5 flex items-start gap-2 text-xs text-emerald-300 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{successMsg}</p>
                {simulationResetHint && (
                  <p className="font-mono text-[11px] text-white">
                    Kode reset sementara: <strong>{simulationResetHint}</strong>
                  </p>
                )}
              </div>
            </div>
          )}

          {viewMode === 'login' && (
            <form onSubmit={handleSubmitLogin} className="space-y-3" noValidate>
              <div className="px-3.5 py-2.5 rounded-2xl bg-[#242424] border border-white/12 focus-within:border-[#E51E2B]">
                <label htmlFor="drv-login-email" className="block text-[11px] font-semibold text-white/75 mb-0.5">
                  Email Driver / Kurir
                </label>
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-white/60 shrink-0" />
                  <input
                    id="drv-login-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrorMsg('');
                    }}
                    placeholder="mitra@email.com"
                    className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-white/40 focus:outline-none"
                  />
                </div>
              </div>

              <div className="px-3.5 py-2.5 rounded-2xl bg-[#242424] border border-white/12 focus-within:border-[#E51E2B]">
                <label htmlFor="drv-login-password" className="block text-[11px] font-semibold text-white/75 mb-0.5">
                  Kata Sandi Akun
                </label>
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-white/60 shrink-0" />
                  <input
                    id="drv-login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    autoComplete="current-password"
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrorMsg('');
                    }}
                    placeholder="Masukkan kata sandi"
                    className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-white/40 focus:outline-none min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                    className="w-8 h-8 -mr-1 rounded-xl hover:bg-white/10 text-white/75 flex items-center justify-center shrink-0"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setSuccessMsg('');
                    setViewMode('forgot');
                  }}
                  className="text-xs font-bold text-[#FF6B74] hover:underline"
                >
                  Lupa Kata Sandi?
                </button>
              </div>

              {errorMsg && (
                <p className="text-xs font-bold text-[#FF6B74]" role="alert">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[50px] rounded-2xl bg-[#E51E2B] hover:bg-[#C81823] disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(229,30,43,0.3)] transition-colors kamoj-keep-white"
              >
                <LogIn className="w-4 h-4" />
                <span>{busy ? 'Memverifikasi...' : 'Masuk Mode Driver / Kurir'}</span>
              </button>
            </form>
          )}

          {viewMode === 'forgot' && (
            <form onSubmit={handleRequestReset} className="space-y-3" noValidate>
              <div className="px-3.5 py-2.5 rounded-2xl bg-[#242424] border border-white/12 focus-within:border-[#E51E2B]">
                <label htmlFor="drv-forgot-email" className="block text-[11px] font-semibold text-white/75 mb-0.5">
                  Email Akun Terdaftar
                </label>
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-white/60 shrink-0" />
                  <input
                    id="drv-forgot-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrorMsg('');
                    }}
                    placeholder="mitra@email.com"
                    className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-white/40 focus:outline-none"
                  />
                </div>
              </div>

              {errorMsg && (
                <p className="text-xs font-bold text-[#FF6B74]" role="alert">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] rounded-2xl bg-[#E51E2B] hover:bg-[#C81823] disabled:opacity-60 text-white font-extrabold text-sm transition-colors kamoj-keep-white"
              >
                {busy ? 'Memproses...' : 'Kirim Kode Reset Kata Sandi'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setViewMode('login');
                }}
                className="w-full min-h-[42px] rounded-2xl bg-[#242424] hover:bg-[#2F2F2F] text-xs font-bold text-white/80"
              >
                Kembali ke Login
              </button>
            </form>
          )}

          {viewMode === 'reset' && (
            <form onSubmit={handleConfirmReset} className="space-y-3" noValidate>
              <div className="px-3.5 py-2.5 rounded-2xl bg-[#242424] border border-white/12">
                <label className="block text-[11px] font-semibold text-white/75 mb-0.5">
                  Kode Reset Kata Sandi
                </label>
                <input
                  type="text"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                  placeholder="6 karakter kode reset"
                  className="w-full bg-transparent text-sm font-mono font-bold uppercase text-white placeholder:text-white/40 focus:outline-none"
                />
              </div>

              <div className="px-3.5 py-2.5 rounded-2xl bg-[#242424] border border-white/12">
                <label className="block text-[11px] font-semibold text-white/75 mb-0.5">
                  Kata Sandi Baru
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 8 karakter + huruf & angka"
                    className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-white/40 focus:outline-none min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((p) => !p)}
                    className="p-1 text-white/70 hover:text-white shrink-0"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="px-3.5 py-2.5 rounded-2xl bg-[#242424] border border-white/12">
                <label className="block text-[11px] font-semibold text-white/75 mb-0.5">
                  Konfirmasi Kata Sandi Baru
                </label>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-white/40 focus:outline-none"
                />
              </div>

              {errorMsg && (
                <p className="text-xs font-bold text-[#FF6B74]" role="alert">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] rounded-2xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white font-extrabold text-sm transition-colors kamoj-keep-white"
              >
                {busy ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setViewMode('login');
                }}
                className="w-full min-h-[42px] rounded-2xl bg-[#242424] hover:bg-[#2F2F2F] text-xs font-bold text-white/80"
              >
                Kembali ke Login
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
