import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileImage,
  Package,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { VEHICLE_REAL_IMAGE_URLS } from './Icons';
import { DRIVER_DOC_META } from '../data/admin';
import { INDONESIA_REGIONS } from '../data/indonesia';
import {
  DriverApplication,
  DriverDocKey,
  DriverDocumentPreview,
} from '../types';
import { formatShortDate } from '../utils/format';
import {
  detectBackendAvailable,
  isStrongPasswordClient,
  isValidIndonesiaPhoneClient,
  kamojekApi,
} from '../lib/api';

interface DriverRegistrationModalProps {
  open: boolean;
  onClose: () => void;
  activeCityLabel: string;
  userDefaults: {
    name: string;
    email: string;
    phone: string;
  };
  applications: DriverApplication[];
  activeApplicationId: string | null;
  onSubmitApplication: (app: DriverApplication) => void;
}

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
const DOC_UPLOAD_HINT_TEXT = 'Pastikan gambar terang, utuh, dan terbaca jelas JPG/PNG/WebP maks 2 MB.';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readAndCompressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('File gambar kosong atau tidak valid.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 760;
          const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
          const targetW = Math.max(1, Math.round((img.width || maxDim) * scale));
          const targetH = Math.max(1, Math.round((img.height || maxDim) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const compressed = canvas.toDataURL(outMime, 0.8);
          resolve(compressed || rawUrl);
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () => reject(new Error('File tidak dapat dimuat sebagai gambar.'));
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function emptyDocuments(): Record<DriverDocKey, DriverDocumentPreview | null> {
  return {
    fotoDiri: null,
    ktp: null,
    sim: null,
    stnk: null,
    skck: null,
  };
}

export function DriverRegistrationModal({
  open,
  onClose,
  activeCityLabel,
  userDefaults,
  applications,
  activeApplicationId,
  onSubmitApplication,
}: DriverRegistrationModalProps) {
  const existingApp = useMemo(
    () =>
      (activeApplicationId
        ? applications.find((a) => a.id === activeApplicationId)
        : undefined) || null,
    [applications, activeApplicationId]
  );

  const [viewMode, setViewMode] = useState<'form' | 'status'>(() =>
    existingApp ? 'status' : 'form'
  );

  const [fullName, setFullName] = useState(
    existingApp?.fullName || ''
  );
  const [nik, setNik] = useState(existingApp?.nik || '');
  const [phone, setPhone] = useState(
    existingApp?.phone || ''
  );
  const [email, setEmail] = useState(
    existingApp?.email || ''
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [city, setCity] = useState(
    existingApp?.city || activeCityLabel || 'Jakarta'
  );
  const [address, setAddress] = useState(existingApp?.address || '');

  const [serviceType, setServiceType] = useState<'motor' | 'mobil' | 'kurir'>(
    existingApp?.serviceType || 'motor'
  );
  const [vehicleModel, setVehicleModel] = useState(
    existingApp?.vehicleModel || ''
  );
  const [vehicleYear, setVehicleYear] = useState(
    existingApp?.vehicleYear || ''
  );
  const [vehicleColor, setVehicleColor] = useState(
    existingApp?.vehicleColor || ''
  );
  const [plateNumber, setPlateNumber] = useState(
    existingApp?.plateNumber || ''
  );

  const [documents, setDocuments] = useState<
    Record<DriverDocKey, DriverDocumentPreview | null>
  >(existingApp?.documents || emptyDocuments());
  const rawFilesRef = useRef<Partial<Record<DriverDocKey, File>>>({});
  const [docErrors, setDocErrors] = useState<Partial<Record<DriverDocKey, string>>>(
    {}
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<DriverDocKey | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRefs = useRef<Partial<Record<DriverDocKey, HTMLInputElement | null>>>(
    {}
  );

  useEffect(() => {
    if (!open) return;
    setViewMode(existingApp ? 'status' : 'form');
    if (existingApp) {
      setFullName(existingApp.fullName);
      setNik(existingApp.nik);
      setPhone(existingApp.phone);
      setEmail(existingApp.email);
      setCity(existingApp.city);
      setAddress(existingApp.address);
      setServiceType(existingApp.serviceType);
      setVehicleModel(existingApp.vehicleModel);
      setVehicleYear(existingApp.vehicleYear);
      setVehicleColor(existingApp.vehicleColor);
      setPlateNumber(existingApp.plateNumber);
      setDocuments(existingApp.documents);
    } else {
      setFullName('');
      setNik('');
      setEmail('');
      setPhone('');
      setAddress('');
      setVehicleModel('');
      setVehicleYear('');
      setVehicleColor('');
      setPlateNumber('');
      setDocuments(emptyDocuments());
      setCity(activeCityLabel || 'Jakarta');
    }
    setPassword('');
    setConfirmPassword('');
    setDocErrors({});
    setFormError(null);
  }, [open, existingApp, activeCityLabel, userDefaults.name, userDefaults.email, userDefaults.phone]);

  if (!open) return null;

  const uploadedCount = DRIVER_DOC_META.filter((m) => Boolean(documents[m.key])).length;

  const handleFileChange = async (key: DriverDocKey, file: File | null) => {
    if (!file) return;
    setDocErrors((prev) => ({ ...prev, [key]: undefined }));

    const isValidType =
      ALLOWED_MIME_TYPES.has(file.type) || ALLOWED_EXTENSIONS.test(file.name);
    if (!isValidType) {
      setDocErrors((prev) => ({
        ...prev,
        [key]: 'Format tidak didukung. Gunakan gambar JPG, PNG, atau WebP.',
      }));
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setDocErrors((prev) => ({
        ...prev,
        [key]: `Ukuran file maksimal 2 MB (file Anda ${formatFileSize(file.size)}).`,
      }));
      return;
    }

    setUploadingKey(key);
    try {
      const dataUrl = await readAndCompressImage(file);
      let remoteUrl: string | undefined;
      try {
        const hasBackend = await detectBackendAvailable({ force: true });
        if (hasBackend) {
          const uploaded = await kamojekApi.uploadDriverDoc(file);
          remoteUrl = uploaded.url;
        }
      } catch {
        // Fallback safely when backend is offline or unreachable
      }

      rawFilesRef.current[key] = file;
      const meta = DRIVER_DOC_META.find((m) => m.key === key)!;
      setDocuments((prev) => ({
        ...prev,
        [key]: {
          key,
          label: meta.label,
          fileName: file.name,
          mimeType: file.type === 'image/png' ? 'image/png' : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg',
          sizeBytes: file.size,
          dataUrl,
          remoteUrl,
        },
      }));
    } catch (err) {
      setDocErrors((prev) => ({
        ...prev,
        [key]:
          err instanceof Error
            ? err.message
            : 'Gagal memproses gambar. Coba file JPG/PNG lain.',
      }));
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!fullName.trim()) {
      setFormError('Nama lengkap wajib diisi sesuai KTP.');
      return;
    }
    const cleanNik = nik.replace(/\D/g, '');
    if (cleanNik.length !== 16) {
      setFormError('NIK wajib terdiri dari 16 digit angka.');
      return;
    }
    if (!isValidIndonesiaPhoneClient(phone)) {
      setFormError('Nomor HP wajib format Indonesia yang valid (mis. 081234567890 atau +6281234567890).');
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setFormError('Alamat email aktif wajib valid.');
      return;
    }
    const pwdIssue = isStrongPasswordClient(password);
    if (pwdIssue) {
      setFormError(pwdIssue);
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    if (!city.trim() || !address.trim()) {
      setFormError('Kota operasi dan alamat domisili wajib diisi.');
      return;
    }
    if (!vehicleModel.trim() || !vehicleColor.trim() || !plateNumber.trim()) {
      setFormError('Merk/model, warna, dan plat nomor kendaraan wajib diisi.');
      return;
    }
    const yearNum = Number(vehicleYear);
    if (!Number.isFinite(yearNum) || yearNum < 1995 || yearNum > 2027) {
      setFormError('Tahun kendaraan harus antara 1995 hingga 2027.');
      return;
    }

    const nextDocErrors: Partial<Record<DriverDocKey, string>> = {};
    let hasMissingDoc = false;
    DRIVER_DOC_META.forEach((m) => {
      if (!documents[m.key]) {
        nextDocErrors[m.key] = `Foto asli ${m.label} wajib diunggah sebelum melanjutkan.`;
        hasMissingDoc = true;
      }
    });
    if (hasMissingDoc) {
      setDocErrors(nextDocErrors);
      setFormError('Lengkapi unggahan seluruh 5 foto dokumen asli (Foto Profil, KTP, SIM, STNK, SKCK).');
      return;
    }

    setSubmitting(true);
    try {
      const reqKeys: DriverDocKey[] = ['fotoDiri', 'ktp', 'sim', 'stnk', 'skck'];
      const hasBackend = await detectBackendAvailable({ force: true });
      if (!hasBackend) {
        throw new Error('Server backend belum terhubung. Pendaftaran driver hanya dapat dikirim saat backend aktif.');
      }
      let finalDocuments = { ...documents };

      const uploadedDocs: Record<
        DriverDocKey,
        { url: string; fileName: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; sizeBytes: number }
      > = {} as Record<
        DriverDocKey,
        { url: string; fileName: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; sizeBytes: number }
      >;

      for (const key of reqKeys) {
        const doc = finalDocuments[key]!;
        let url = doc.remoteUrl;
        if (!url) {
          const rawFile = rawFilesRef.current[key];
          if (!rawFile) {
            throw new Error(`Unggah ulang foto asli ${doc.label} dari perangkat Anda.`);
          }
          const up = await kamojekApi.uploadDriverDoc(rawFile);
          url = up.url;
          finalDocuments = {
            ...finalDocuments,
            [key]: { ...doc, remoteUrl: url },
          };
        }
        const mime: 'image/jpeg' | 'image/png' | 'image/webp' =
          doc.mimeType === 'image/png'
            ? 'image/png'
            : doc.mimeType === 'image/webp'
              ? 'image/webp'
              : 'image/jpeg';
        uploadedDocs[key] = {
          url,
          fileName: doc.fileName,
          mimeType: mime,
          sizeBytes: doc.sizeBytes,
        };
      }

      const result = await kamojekApi.submitDriverApplication({
        fullName: fullName.trim(),
        nik: cleanNik,
        phone: phone.trim(),
        email: normalizedEmail,
        password,
        confirmPassword,
        city: city.trim(),
        address: address.trim(),
        serviceType,
        vehicleModel: vehicleModel.trim(),
        vehicleYear: vehicleYear.trim(),
        vehicleColor: vehicleColor.trim(),
        plateNumber: plateNumber.trim().toUpperCase(),
        documents: uploadedDocs,
      });
      const nowIso = new Date().toISOString();
      const payload: DriverApplication = {
        id: result.application.id,
        createdAt: result.application.created_at || nowIso,
        updatedAt: result.application.updated_at || nowIso,
        status: result.application.status,
        adminNote: result.application.admin_note || undefined,
        reviewedAt: result.application.reviewed_at || undefined,
        fullName: fullName.trim(),
        nik: cleanNik,
        phone: phone.trim(),
        email: normalizedEmail,
        city: city.trim(),
        address: address.trim(),
        serviceType,
        vehicleModel: vehicleModel.trim(),
        vehicleYear: vehicleYear.trim(),
        vehicleColor: vehicleColor.trim(),
        plateNumber: plateNumber.trim().toUpperCase(),
        documents: {
          fotoDiri: finalDocuments.fotoDiri
            ? { ...finalDocuments.fotoDiri, dataUrl: finalDocuments.fotoDiri.remoteUrl || '' }
            : null,
          ktp: finalDocuments.ktp
            ? { ...finalDocuments.ktp, dataUrl: finalDocuments.ktp.remoteUrl || '' }
            : null,
          sim: finalDocuments.sim
            ? { ...finalDocuments.sim, dataUrl: finalDocuments.sim.remoteUrl || '' }
            : null,
          stnk: finalDocuments.stnk
            ? { ...finalDocuments.stnk, dataUrl: finalDocuments.stnk.remoteUrl || '' }
            : null,
          skck: finalDocuments.skck
            ? { ...finalDocuments.skck, dataUrl: finalDocuments.skck.remoteUrl || '' }
            : null,
        },
        isSample: false,
      };

      setPassword('');
      setConfirmPassword('');
      onSubmitApplication(payload);
      setViewMode('status');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal mengirim pendaftaran mitra. Periksa data Anda.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const statusMeta = existingApp
    ? existingApp.status === 'disetujui'
      ? {
          label: 'Disetujui Admin',
          bg: 'bg-[#16A34A]/15 border-[#22C55E]/50 text-[#22C55E]',
          icon: <CheckCircle2 className="w-5 h-5 text-[#22C55E]" />,
          desc: 'Pendaftaran Anda disetujui Admin dan akun mitra aktif untuk masuk ke Mode Driver/Kurir.',
        }
      : existingApp.status === 'ditolak'
        ? {
            label: 'Ditolak Admin',
            bg: 'bg-[#3A191C] border-[#E51E2B]/55 text-[#FF6B74]',
            icon: <XCircle className="w-5 h-5 text-[#E51E2B]" />,
            desc:
              existingApp.adminNote ||
              'Pendaftaran ditolak oleh Admin. Perbarui data atau unggah ulang dokumen asli lalu kirim ulang.',
          }
        : {
            label: 'Menunggu Verifikasi Admin',
            bg: 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#F59E0B]',
            icon: <Clock className="w-5 h-5 text-[#F59E0B]" />,
            desc: 'Berkas pendaftaran Anda sedang ditinjau Admin. Login Mode Driver/Kurir aktif setelah diverifikasi Admin.',
          }
    : null;

  return (
    <div
      className="fixed inset-0 z-[1150] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Daftar Jadi Driver / Kurir KamOjek"
    >
      <div className="w-full max-w-[660px] h-[94dvh] sm:h-auto sm:max-h-[90dvh] bg-[#181818] text-white rounded-t-3xl sm:rounded-3xl border-t sm:border border-white/15 shadow-2xl flex flex-col overflow-hidden animate-slide-up">
        {/* Header */}
        <header className="shrink-0 px-4 sm:px-5 py-3.5 bg-[#1C1C1C] border-b border-white/12 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
              Daftar Jadi Driver / Kurir
            </h2>
            <p className="text-[11px] font-semibold text-white/70 truncate mt-0.5">
              Wajib nomor HP Indonesia, email, kata sandi akun, dan unggahan foto dokumen asli
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kembali dari pendaftaran driver"
            className="h-10 px-3 shrink-0 rounded-full bg-[#262626] hover:bg-[#343434] border border-white/12 flex items-center justify-center text-white transition-colors"
          >
            <span className="text-xs font-bold">Kembali</span>
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {/* Toggle between Status View & Form View if an application already exists */}
          {existingApp && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#242424] border border-white/10">
              <button
                type="button"
                onClick={() => setViewMode('status')}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold transition-colors ${
                  viewMode === 'status'
                    ? 'bg-[#E51E2B] text-white kamoj-keep-white'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                Status Verifikasi
              </button>
              <button
                type="button"
                onClick={() => setViewMode('form')}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold transition-colors ${
                  viewMode === 'form'
                    ? 'bg-[#E51E2B] text-white kamoj-keep-white'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                Edit / Kirim Ulang
              </button>
            </div>
          )}

          {/* STATUS VIEW */}
          {viewMode === 'status' && existingApp && statusMeta && (
            <div className="space-y-4">
              <div className={`rounded-2xl border p-4 space-y-2 ${statusMeta.bg}`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    {statusMeta.icon}
                    <span className="text-sm font-extrabold">{statusMeta.label}</span>
                  </div>
                  <span className="text-[11px] font-mono font-bold opacity-85">
                    {existingApp.id}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-white/90">{statusMeta.desc}</p>
                <div className="text-[11px] text-white/70 tabular-nums">
                  Dikirim: {formatShortDate(existingApp.updatedAt)}
                  {existingApp.reviewedAt ? ` · Ditinjau: ${formatShortDate(existingApp.reviewedAt)}` : ''}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#242424] border border-white/12 p-3.5 space-y-1.5 text-xs">
                  <div className="text-[11px] font-extrabold text-[#FF6B74] uppercase tracking-wide">
                    Data Diri Pendaftar
                  </div>
                  <div className="font-extrabold text-sm text-white">{existingApp.fullName}</div>
                  <div className="text-white/75 tabular-nums">NIK: {existingApp.nik}</div>
                  <div className="text-white/75 tabular-nums">HP: {existingApp.phone}</div>
                  <div className="text-white/75 truncate">Email: {existingApp.email}</div>
                  <div className="text-white/75">
                    {existingApp.city} · {existingApp.address}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#242424] border border-white/12 p-3.5 space-y-1.5 text-xs">
                  <div className="text-[11px] font-extrabold text-[#FF6B74] uppercase tracking-wide">
                    Kendaraan
                  </div>
                  <div className="font-extrabold text-sm text-white">
                    {existingApp.vehicleModel} ({existingApp.vehicleYear})
                  </div>
                  <div className="text-white/75 uppercase font-mono font-bold">
                    Plat: {existingApp.plateNumber}
                  </div>
                  <div className="text-white/75 capitalize">
                    Layanan: {existingApp.serviceType} · Warna: {existingApp.vehicleColor}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#242424] border border-white/12 p-3.5 space-y-2.5">
                <div className="text-xs font-extrabold text-white">
                  Pratinjau Dokumen Asli Terunggah
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {DRIVER_DOC_META.map((meta) => {
                    const doc = existingApp.documents[meta.key];
                    return (
                      <div
                        key={meta.key}
                        className="rounded-xl bg-[#181818] border border-white/12 overflow-hidden"
                      >
                        <div className="aspect-[4/3] bg-[#141414] flex items-center justify-center overflow-hidden">
                          {doc ? (
                            <img
                              src={doc.dataUrl}
                              alt={meta.label}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileImage className="w-5 h-5 text-white/35" />
                          )}
                        </div>
                        <div className="p-1.5 text-[10px] font-bold text-white/85 truncate text-center">
                          {meta.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setViewMode('form')}
                  className="flex-1 min-h-[46px] px-4 rounded-2xl bg-[#262626] hover:bg-[#323232] border border-white/12 text-xs font-extrabold text-white flex items-center justify-center gap-2 transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Edit Data &amp; Kirim Ulang</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[46px] px-6 rounded-2xl bg-[#E51E2B] hover:bg-[#C81823] text-xs font-extrabold text-white transition-colors kamoj-keep-white"
                >
                  Selesai
                </button>
              </div>
            </div>
          )}

          {/* FORM VIEW */}
          {viewMode === 'form' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* 1. DATA DIRI & KREDENSIAL LOGIN */}
              <section className="rounded-2xl bg-[#212121] border border-white/12 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#E51E2B]" />
                  <h3 className="text-sm font-extrabold text-white">
                    1. Data Diri &amp; Akun Login Driver/Kurir
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-white/80">
                      Nama Lengkap Sesuai KTP *
                    </span>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nama lengkap"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#282828] border border-white/12 text-xs font-semibold text-white placeholder:text-white/40 focus:outline-none focus:border-[#E51E2B]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-white/80">
                      NIK KTP (16 Digit) *
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      value={nik}
                      onChange={(e) => setNik(e.target.value.replace(/\D/g, '').slice(0, 16))}
                      placeholder="16 digit angka"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#282828] border border-white/12 text-xs font-semibold text-white tabular-nums placeholder:text-white/40 focus:outline-none focus:border-[#E51E2B]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-white/80">
                      Nomor HP Indonesia *
                    </span>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="081234567890"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#282828] border border-white/12 text-xs font-semibold text-white tabular-nums placeholder:text-white/40 focus:outline-none focus:border-[#E51E2B]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-white/80">
                      Email Aktif (Untuk Login) *
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="mitra@email.com"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#282828] border border-white/12 text-xs font-semibold text-white placeholder:text-white/40 focus:outline-none focus:border-[#E51E2B]"
                    />
                  </label>

                  <div className="space-y-1">
                    <span className="block text-xs font-semibold text-white/80">
                      Kata Sandi Akun *
                    </span>
                    <div className="flex items-center px-3 rounded-xl bg-[#282828] border border-white/12 focus-within:border-[#E51E2B]">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min. 8 karakter + huruf besar/kecil/angka"
                        className="w-full min-h-[42px] bg-transparent text-xs font-semibold text-white placeholder:text-white/40 focus:outline-none min-w-0"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                        className="p-1.5 text-white/65 hover:text-white shrink-0"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="block text-xs font-semibold text-white/80">
                      Konfirmasi Kata Sandi *
                    </span>
                    <div className="flex items-center px-3 rounded-xl bg-[#282828] border border-white/12 focus-within:border-[#E51E2B]">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi kata sandi"
                        className="w-full min-h-[42px] bg-transparent text-xs font-semibold text-white placeholder:text-white/40 focus:outline-none min-w-0"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((p) => !p)}
                        aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi sandi' : 'Lihat konfirmasi sandi'}
                        className="p-1.5 text-white/65 hover:text-white shrink-0"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-white/80">Kota Operasi *</span>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#282828] border border-white/12 text-xs font-semibold text-white focus:outline-none focus:border-[#E51E2B]"
                    >
                      {Array.from(
                        new Set([activeCityLabel, ...INDONESIA_REGIONS.map((r) => r.name)])
                      )
                        .filter(Boolean)
                        .map((cityName) => (
                          <option key={cityName} value={cityName} className="bg-[#1A1A1A]">
                            {cityName}
                          </option>
                        ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-white/80">
                      Alamat Domisili *
                    </span>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Alamat lengkap sesuai domisili"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#282828] border border-white/12 text-xs font-semibold text-white placeholder:text-white/40 focus:outline-none focus:border-[#E51E2B]"
                    />
                  </label>
                </div>
              </section>

              {/* 2. DATA KENDARAAN */}
              <section className="rounded-2xl bg-[#212121] border border-white/12 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <img
                    src={VEHICLE_REAL_IMAGE_URLS[serviceType === 'mobil' ? 'mobil' : 'motor']}
                    alt="Kendaraan KamOjek"
                    className="w-7 h-5 rounded object-cover border border-white/15 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  <h3 className="text-sm font-extrabold text-white">
                    2. Data Kendaraan
                  </h3>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-white/80 mb-1.5">
                    Jenis Layanan *
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: 'motor',
                          label: 'Motor',
                          visual: (
                            <img
                              src={VEHICLE_REAL_IMAGE_URLS.motor}
                              alt="Motor KamOjek"
                              className="w-7 h-5 rounded object-cover shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ),
                        },
                        {
                          id: 'mobil',
                          label: 'Mobil',
                          visual: (
                            <img
                              src={VEHICLE_REAL_IMAGE_URLS.mobil}
                              alt="Mobil KamOjek"
                              className="w-7 h-5 rounded object-cover shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ),
                        },
                        {
                          id: 'kurir',
                          label: 'Kurir',
                          visual: (
                            <img
                              src={VEHICLE_REAL_IMAGE_URLS.kurir}
                              alt="Kurir KamOjek"
                              className="w-7 h-5 rounded object-cover shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ),
                        },
                      ] as const
                    ).map((opt) => {
                      const active = serviceType === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setServiceType(opt.id)}
                          className={`min-h-[42px] rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-[#2B1518] border-[#E51E2B] text-white'
                              : 'bg-[#282828] border-white/12 text-white/80 hover:bg-[#323232]'
                          }`}
                        >
                          {opt.visual}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-white/80">
                      Merk &amp; Model Kendaraan *
                    </span>
                    <input
                      type="text"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      placeholder="Mis. Honda Vario 160 / Avanza"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#282828] border border-white/12 text-xs font-semibold text-white placeholder:text-white/40 focus:outline-none focus:border-[#E51E2B]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-white/80">Plat Nomor *</span>
                    <input
                      type="text"
                      value={plateNumber}
                      onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                      placeholder="Mis. B 4821 KMO"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#282828] border border-white/12 text-xs font-mono font-bold uppercase text-white placeholder:text-white/40 focus:outline-none focus:border-[#E51E2B]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-white/80">Tahun *</span>
                    <input
                      type="number"
                      min="1995"
                      max="2027"
                      value={vehicleYear}
                      onChange={(e) => setVehicleYear(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#282828] border border-white/12 text-xs font-semibold text-white tabular-nums focus:outline-none focus:border-[#E51E2B]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-white/80">Warna Kendaraan *</span>
                    <input
                      type="text"
                      value={vehicleColor}
                      onChange={(e) => setVehicleColor(e.target.value)}
                      placeholder="Mis. Hitam Merah"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#282828] border border-white/12 text-xs font-semibold text-white placeholder:text-white/40 focus:outline-none focus:border-[#E51E2B]"
                    />
                  </label>
                </div>
              </section>

              {/* 3. UPLOAD 5 FOTO & DOKUMEN ASLI */}
              <section className="rounded-2xl bg-[#212121] border border-white/12 p-4 space-y-3">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#E51E2B]" />
                    <h3 className="text-sm font-extrabold text-white">
                      3. Unggah Foto Profil &amp; Dokumen Asli ({uploadedCount}/5)
                    </h3>
                  </div>
                  <p className="text-[11px] text-white/75 mt-1">
                    {DOC_UPLOAD_HINT_TEXT}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {DRIVER_DOC_META.map((meta) => {
                    const doc = documents[meta.key];
                    const err = docErrors[meta.key];
                    const isBusy = uploadingKey === meta.key;

                    return (
                      <div
                        key={meta.key}
                        className={`rounded-2xl bg-[#181818] border p-3 space-y-2.5 ${
                          err ? 'border-[#E51E2B]' : 'border-white/12'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-extrabold text-white block">
                            {meta.label} *
                          </span>
                          <div className="text-[10.5px] text-white/65 leading-snug mt-0.5">
                            {DOC_UPLOAD_HINT_TEXT}
                          </div>
                        </div>

                        <input
                          ref={(el) => {
                            fileInputRefs.current[meta.key] = el;
                          }}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            e.target.value = '';
                            handleFileChange(meta.key, f);
                          }}
                        />

                        {doc ? (
                          <div className="space-y-2">
                            <div className="relative aspect-[16/10] rounded-xl overflow-hidden bg-[#141414] border border-white/12">
                              <img
                                src={doc.dataUrl}
                                alt={`Pratinjau ${meta.label}`}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/75 text-white text-[9.5px] font-extrabold kamoj-keep-white">
                                PRATINJAU FOTO
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[10.5px] text-white/75">
                              <span className="truncate font-semibold">{doc.fileName}</span>
                              <span className="tabular-nums shrink-0">
                                {formatFileSize(doc.sizeBytes)}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => fileInputRefs.current[meta.key]?.click()}
                                className="min-h-[36px] rounded-xl bg-[#262626] hover:bg-[#323232] border border-white/12 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Ganti</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  delete rawFilesRef.current[meta.key];
                                  setDocuments((prev) => ({ ...prev, [meta.key]: null }));
                                  setDocErrors((prev) => ({ ...prev, [meta.key]: undefined }));
                                }}
                                className="min-h-[36px] rounded-xl bg-[#3A2020] hover:bg-[#4A2828] border border-[#E51E2B]/35 text-xs font-bold text-[#FCA5A5] flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => fileInputRefs.current[meta.key]?.click()}
                            className="w-full min-h-[76px] rounded-xl border border-dashed border-white/25 hover:border-[#E51E2B] bg-[#222222] hover:bg-[#282828] flex flex-col items-center justify-center gap-1.5 p-3 text-center transition-colors"
                          >
                            <Upload className="w-5 h-5 text-[#E51E2B]" />
                            <span className="text-xs font-bold text-white">
                              {isBusy ? 'Memproses gambar...' : 'Unggah Foto'}
                            </span>
                          </button>
                        )}

                        {err && (
                          <p className="text-[11px] font-bold text-[#FF6B74] leading-snug">
                            {err}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {formError && (
                <div className="rounded-2xl bg-[#3A191C] border border-[#E51E2B]/60 p-3 text-xs font-bold text-[#FCA5A5]">
                  {formError}
                </div>
              )}

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[48px] px-5 rounded-2xl bg-[#262626] hover:bg-[#323232] border border-white/12 text-xs font-bold text-white transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploadingKey !== null}
                  className="flex-1 min-h-[48px] px-5 rounded-2xl bg-[#E51E2B] hover:bg-[#C81823] disabled:opacity-60 text-sm font-extrabold text-white shadow-[0_8px_22px_rgba(229,30,43,0.3)] transition-colors kamoj-keep-white"
                >
                  {submitting ? 'Mengirim Pendaftaran...' : 'Kirim Pendaftaran Mitra'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
