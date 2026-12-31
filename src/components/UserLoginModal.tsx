import React, { useEffect, useState } from 'react';
import {
  LogIn,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  X,
  ShieldAlert,
} from 'lucide-react';
import { KamOjekLogo } from './Icons';
import { detectBackendAvailable, kamojekApi, setAuthToken } from '../lib/api';

interface UserLoginModalProps {
  open: boolean;
  onCloseToGuest: () => void;
  onLoginSuccess: (info: { name: string; email: string; phone?: string }) => void;
}

export function UserLoginModal({
  open,
  onCloseToGuest,
  onLoginSuccess,
}: UserLoginModalProps) {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [backendAvailable, setBackendAvailable] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (open) {
      setPassword('');
      setShowPassword(false);
      setErrorMsg('');
      setSubmitting(false);
      detectBackendAvailable()
        .then((ok) => setBackendAvailable(ok))
        .catch(() => setBackendAvailable(false));
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if ((authTab === 'register' || !backendAvailable) && !trimmedName) {
      setErrorMsg('Masukkan nama lengkap Anda.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Format email belum valid.');
      return;
    }
    if (password.trim().length < (backendAvailable ? 8 : 6)) {
      setErrorMsg(
        backendAvailable ? 'Kata sandi minimal 8 karakter.' : 'Sandi simulasi minimal 6 karakter.'
      );
      return;
    }

    if (backendAvailable) {
      setSubmitting(true);
      setErrorMsg('');
      try {
        const res =
          authTab === 'register'
            ? await kamojekApi.register({
                email: trimmedEmail,
                password,
                fullName: trimmedName,
                role: 'customer',
              })
            : await kamojekApi.login(trimmedEmail, password);
        setAuthToken(res.token);
        setPassword('');
        setShowPassword(false);
        setSubmitting(false);
        onLoginSuccess({
          name: res.user.full_name || trimmedName || trimmedEmail.split('@')[0],
          email: res.user.email || trimmedEmail,
          phone: res.user.phone || undefined,
        });
        return;
      } catch (err) {
        setSubmitting(false);
        setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke akun.');
        return;
      }
    }

    setErrorMsg('');
    setPassword('');
    setShowPassword(false);
    onLoginSuccess({
      name: trimmedName,
      email: trimmedEmail,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[1250] bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kamoj-user-login-title"
    >
      <div className="w-full max-w-[420px] max-h-[92dvh] overflow-y-auto bg-[#1A1A1A] border-t sm:border border-white/15 rounded-t-[28px] sm:rounded-[28px] p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <KamOjekLogo size="sm" showTagline />
          <button
            type="button"
            onClick={onCloseToGuest}
            aria-label="Lanjut sebagai tamu"
            className="w-9 h-9 rounded-full bg-[#2A2A2A] hover:bg-[#383838] text-white/85 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h2
              id="kamoj-user-login-title"
              className="text-xl font-extrabold text-white tracking-tight"
            >
              Masuk ke KamOjek
            </h2>
            {!backendAvailable && (
              <span className="px-2.5 py-0.5 rounded-md bg-[#2E1417] border border-[#E51E2B]/45 text-[11px] font-extrabold text-[#FF6B74]">
                Mode Lokal
              </span>
            )}
          </div>
          {!backendAvailable && (
            <div className="rounded-2xl bg-[#2E1417] border border-[#E51E2B]/35 px-3 py-2.5 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-[#FF6B74] shrink-0 mt-0.5" />
              <p className="text-xs text-white/90 leading-relaxed font-medium">
                Server backend belum tersambung — sesi berjalan dalam mode lokal sementara.
              </p>
            </div>
          )}
        </div>

        {backendAvailable && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#242424] border border-white/10">
            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                setErrorMsg('');
              }}
              className={`min-h-[36px] rounded-xl text-xs font-extrabold transition-colors ${
                authTab === 'login'
                  ? 'bg-[#E51E2B] text-white kamoj-keep-white'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('register');
                setErrorMsg('');
              }}
              className={`min-h-[36px] rounded-xl text-xs font-extrabold transition-colors ${
                authTab === 'register'
                  ? 'bg-[#E51E2B] text-white kamoj-keep-white'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Daftar Baru
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          {(authTab === 'register' || !backendAvailable) && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-[#242424] border border-white/12 focus-within:border-[#E51E2B]">
              <label
                htmlFor="guest-login-name"
                className="block text-[11px] font-semibold text-white/75 mb-0.5"
              >
                Nama lengkap
              </label>
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-white/65 shrink-0" />
                <input
                  id="guest-login-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="Nama lengkap Anda"
                  className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-white/45 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="px-3.5 py-2.5 rounded-2xl bg-[#242424] border border-white/12 focus-within:border-[#E51E2B]">
            <label
              htmlFor="guest-login-email"
              className="block text-[11px] font-semibold text-white/75 mb-0.5"
            >
              Email akun
            </label>
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-white/65 shrink-0" />
              <input
                id="guest-login-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="nama@email.com"
                className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-white/45 focus:outline-none"
              />
            </div>
          </div>

          <div className="px-3.5 py-2 rounded-2xl bg-[#242424] border border-white/12 focus-within:border-[#E51E2B]">
            <label
              htmlFor="guest-login-password"
              className="block text-[11px] font-semibold text-white/75 mb-0.5"
            >
              {backendAvailable ? 'Kata sandi (min. 8 karakter)' : 'Sandi lokal (min. 6 karakter)'}
            </label>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-white/65 shrink-0" />
              <input
                id="guest-login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                autoComplete="off"
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="Masukkan kata sandi"
                className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-white/45 focus:outline-none min-w-0"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                title={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                className="w-9 h-9 -mr-1.5 rounded-xl hover:bg-white/10 text-white/80 flex items-center justify-center transition-colors shrink-0"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-[#FF6B74] font-bold" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="pt-1 space-y-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[50px] rounded-2xl bg-[#E51E2B] hover:bg-[#C81823] disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(229,30,43,0.3)] transition-colors kamoj-keep-white"
            >
              <LogIn className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Memproses...'
                  : backendAvailable
                    ? authTab === 'register'
                      ? 'Daftar & Masuk'
                      : 'Masuk Akun'
                    : 'Masuk (Lokal)'}
              </span>
            </button>
            <button
              type="button"
              onClick={onCloseToGuest}
              className="w-full min-h-[44px] rounded-2xl bg-[#262626] hover:bg-[#323232] border border-white/10 text-white/90 font-bold text-xs transition-colors"
            >
              Kembali ke beranda tamu
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
