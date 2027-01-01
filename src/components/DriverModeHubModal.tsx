import courierImg from '../assets/images/kamoj_courier_red_1798608576078.jpg';
import React, { useState, useRef } from 'react';
import {
  Package,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  X,
  Upload,
  Trash2,
  HelpCircle,
  AlertTriangle,
  LogIn,
  User,
  RefreshCw,
  Eye,
  EyeOff,
} from 'lucide-react';
import { DRIVER_DOC_META } from '../data/admin';
import { DriverApplication, DriverDocKey, DriverDocumentPreview } from '../types';
import { VEHICLE_REAL_IMAGE_URLS } from './Icons';
import {
  detectBackendAvailable,
  isStrongPasswordClient,
  isValidIndonesiaPhoneClient,
  kamojekApi,
} from '../lib/api';

interface DriverModeHubModalProps {
  open: boolean;
  onClose: () => void;
  onOpenLogin: () => void;
  onExitToCustomer: () => void;
  activeCityLabel: string;
  userDefaults: {
    name: string;
    email: string;
    phone: string;
  };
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
          const maxDim = 820;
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
          const compressed = canvas.toDataURL(outMime, 0.82);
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

export function DriverModeHubModal({
  open,
  onClose,
  onOpenLogin,
  onExitToCustomer,
  activeCityLabel,
  userDefaults: _userDefaults,
  onSubmitApplication,
}: DriverModeHubModalProps) {
  const [flowState, setFlowState] = useState<'hub' | 'vehicle_select' | 'pengemudi_wizard' | 'kurir_wizard' | 'success'>('hub');
  const [selectedVehicleType, setSelectedVehicleType] = useState<'mobil' | 'motor'>('motor');
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [confirmBackOpen, setConfirmBackOpen] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);

  // Form Data States for Pengemudi (6 steps) & Kurir (3 steps)
  // Semua kolom kosong sebelum diisi pengguna: tidak ada data login,
  // contoh, atau dummy yang terisi otomatis, pernyataan tidak tercentang.
  const emptyForm = () => ({
    firstName: '',
    fullName: '',
    birthDate: '',
    phone: '',
    email: '',
    nik: '',
    address: '',
    simNumber: '',
    simExpiry: '',
    skckExpiry: '',
    vehicleBrand: '',
    vehiclePlate: '',
    vehicleYear: '',
    vehicleColor: '',
    bankName: '',
    bankAccount: '',
    agreed: false,
  });
  const [formData, setFormData] = useState(emptyForm);
  const resetForm = () => {
    setFormData(emptyForm());
    setPassword('');
    setConfirmPassword('');
    setDocuments(emptyDocuments());
    rawFilesRef.current = {};
    setDocErrors({});
    setStepError(null);
    setCurrentStep(1);
  };

  // Credential states kept strictly in component memory (never stored in localStorage)
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [documents, setDocuments] = useState<Record<DriverDocKey, DriverDocumentPreview | null>>(
    emptyDocuments
  );
  const rawFilesRef = useRef<Partial<Record<DriverDocKey, File>>>({});
  const [docErrors, setDocErrors] = useState<Partial<Record<DriverDocKey, string>>>({});
  const [uploadingKey, setUploadingKey] = useState<DriverDocKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const fileInputRefs = useRef<Partial<Record<DriverDocKey, HTMLInputElement | null>>>({});

  if (!open) return null;

  const totalSteps = flowState === 'pengemudi_wizard' ? 6 : flowState === 'kurir_wizard' ? 3 : 1;

  const handleFileUpload = async (key: DriverDocKey, file: File | null) => {
    if (!file) return;
    setStepError(null);
    setDocErrors((prev) => ({ ...prev, [key]: undefined }));

    if (!ALLOWED_MIME_TYPES.has(file.type) && !ALLOWED_EXTENSIONS.test(file.name)) {
      setDocErrors((prev) => ({
        ...prev,
        [key]: 'Format file tidak didukung. Gunakan foto JPG, PNG, atau WebP.',
      }));
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setDocErrors((prev) => ({
        ...prev,
        [key]: `Ukuran file (${formatFileSize(file.size)}) melebihi batas maksimal 2 MB.`,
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
        // Fallback smoothly when backend is offline or unreachable
      }

      rawFilesRef.current[key] = file;
      const meta = DRIVER_DOC_META.find((m) => m.key === key);
      setDocuments((prev) => ({
        ...prev,
        [key]: {
          key,
          label: meta?.label || key,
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
        [key]: err instanceof Error ? err.message : 'Gagal memproses gambar.',
      }));
    } finally {
      setUploadingKey(null);
    }
  };

  const renderDocUploadBox = (
    key: DriverDocKey,
    options: {
      title: string;
      circularPreview?: boolean;
    }
  ) => {
    const doc = documents[key];
    const err = docErrors[key];
    const isBusy = uploadingKey === key;

    return (
      <div
        className={`rounded-2xl border p-4 space-y-3 bg-slate-50 ${
          err ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold text-slate-900">{options.title}</div>
            <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{DOC_UPLOAD_HINT_TEXT}</p>
          </div>
          {doc && (
            <span className="shrink-0 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-[10px] font-extrabold">
              Siap
            </span>
          )}
        </div>

        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          ref={(el) => {
            fileInputRefs.current[key] = el;
          }}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0] || null;
            e.target.value = '';
            handleFileUpload(key, file);
          }}
        />

        {doc ? (
          <div className="space-y-2.5">
            {options.circularPreview ? (
              <div className="flex flex-col items-center gap-2 py-1">
                <img
                  src={doc.dataUrl}
                  alt={`Pratinjau ${options.title}`}
                  className="w-28 h-28 object-cover rounded-full border-2 border-white shadow-md bg-slate-200"
                />
              </div>
            ) : (
              <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-slate-200 border border-slate-300 shadow-xs">
                <img
                  src={doc.dataUrl}
                  alt={`Pratinjau ${options.title}`}
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-extrabold kamoj-keep-white">
                  PRATINJAU FOTO
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
              <span className="truncate font-semibold">{doc.fileName}</span>
              <span className="tabular-nums shrink-0">{formatFileSize(doc.sizeBytes)}</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => fileInputRefs.current[key]?.click()}
                className="min-h-[40px] rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Ganti Foto</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  delete rawFilesRef.current[key];
                  setDocuments((prev) => ({ ...prev, [key]: null }));
                  setDocErrors((prev) => ({ ...prev, [key]: undefined }));
                }}
                className="min-h-[40px] rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRefs.current[key]?.click()}
              className="w-full min-h-[54px] px-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-[#E51E2B] bg-white hover:bg-rose-50/40 text-slate-800 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Upload className="w-4 h-4 text-[#E51E2B]" />
              <span>{isBusy ? 'Memproses...' : 'Unggah Foto'}</span>
            </button>
          </div>
        )}

        {err && (
          <p className="text-[11px] font-bold text-rose-600 leading-snug">{err}</p>
        )}
      </div>
    );
  };

  const validateAccountCredentials = (): string | null => {
    if (!formData.firstName.trim() || !formData.fullName.trim()) {
      return 'Nama depan dan nama lengkap sesuai KTP wajib diisi.';
    }
    const cleanNik = formData.nik.replace(/\D/g, '');
    if (cleanNik.length !== 16) {
      return 'NIK wajib terdiri dari 16 digit angka.';
    }
    if (!isValidIndonesiaPhoneClient(formData.phone)) {
      return 'Nomor HP wajib format Indonesia yang valid (mis. 081234567890 atau +6281234567890).';
    }
    const trimmedEmail = formData.email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return 'Alamat email aktif wajib diisi dengan format yang benar.';
    }
    const pwdIssue = isStrongPasswordClient(password);
    if (pwdIssue) {
      return pwdIssue;
    }
    if (password !== confirmPassword) {
      return 'Konfirmasi kata sandi tidak cocok.';
    }
    if (formData.address.trim().length < 8) {
      return 'Alamat domisili lengkap wajib diisi.';
    }
    return null;
  };

  const validateVehicle = (): string | null => {
    if (!formData.vehiclePlate.trim() || !formData.vehicleBrand.trim()) {
      return 'Plat nomor dan merek/model kendaraan wajib diisi.';
    }
    if (!/^(199\d|20[0-2]\d)$/.test(formData.vehicleYear.trim())) {
      return 'Tahun kendaraan wajib 4 digit yang valid.';
    }
    if (!formData.vehicleColor.trim()) {
      return 'Warna kendaraan wajib diisi.';
    }
    if (!documents.stnk || !documents.skck) {
      return 'Foto STNK dan foto SKCK asli wajib diunggah.';
    }
    if (!formData.skckExpiry || new Date(formData.skckExpiry) < new Date()) {
      return 'Masa berlaku SKCK wajib diisi dan belum kedaluwarsa.';
    }
    return null;
  };

  const validateBank = (): string | null => {
    if (!formData.bankName.trim()) {
      return 'Nama bank / e-wallet wajib diisi.';
    }
    if (formData.bankAccount.replace(/\D/g, '').length < 8) {
      return 'Nomor rekening/QRIS wajib diisi dengan benar.';
    }
    if (!formData.agreed) {
      return 'Pernyataan kebenaran data wajib disetujui.';
    }
    return null;
  };

  const handleNextStep = async () => {
    setStepError(null);
    if (flowState === 'pengemudi_wizard') {
      if (currentStep === 1) {
        const credErr = validateAccountCredentials();
        if (credErr) {
          setStepError(credErr);
          return;
        }
        if (!formData.birthDate) {
          setStepError('Tanggal lahir wajib diisi.');
          return;
        }
      } else if (currentStep === 2) {
        if (!documents.fotoDiri) {
          setStepError('Foto profil asli wajib diunggah sebelum melanjutkan.');
          return;
        }
      } else if (currentStep === 3) {
        if (!formData.simNumber.trim() || !formData.simExpiry || new Date(formData.simExpiry) < new Date() || !documents.sim) {
          setStepError('Nomor SIM, masa berlaku yang belum kedaluwarsa, dan foto SIM asli wajib diisi/diunggah.');
          return;
        }
      } else if (currentStep === 4) {
        const vehicleErr = validateVehicle();
        if (vehicleErr) {
          setStepError(vehicleErr);
          return;
        }
      } else if (currentStep === 5) {
        if (!documents.ktp) {
          setStepError('Foto KTP asli wajib diunggah sebelum melanjutkan.');
          return;
        }
      } else if (currentStep === 6) {
        const bankErr = validateBank();
        if (bankErr) {
          setStepError(bankErr);
          return;
        }
      }

      if (currentStep < 6) {
        setCurrentStep((s) => s + 1);
      } else {
        await submitFinalApplication('pengemudi');
      }
    } else if (flowState === 'kurir_wizard') {
      if (currentStep === 1) {
        const credErr = validateAccountCredentials();
        if (credErr) {
          setStepError(credErr);
          return;
        }
        if (!documents.fotoDiri) {
          setStepError('Foto profil kurir asli wajib diunggah sebelum melanjutkan.');
          return;
        }
      } else if (currentStep === 2) {
        if (!formData.simNumber.trim() || !documents.sim || !documents.ktp) {
          setStepError('Nomor SIM, foto SIM, dan foto KTP asli wajib diisi/diunggah.');
          return;
        }
      } else if (currentStep === 3) {
        const vehicleErr = validateVehicle() || validateBank();
        if (vehicleErr) {
          setStepError(vehicleErr);
          return;
        }
      }

      if (currentStep < 3) {
        setCurrentStep((s) => s + 1);
      } else {
        await submitFinalApplication('kurir');
      }
    }
  };

  const submitFinalApplication = async (type: 'pengemudi' | 'kurir') => {
    const reqKeys: DriverDocKey[] = ['fotoDiri', 'ktp', 'sim', 'stnk', 'skck'];
    for (const key of reqKeys) {
      if (!documents[key]) {
        setStepError('Seluruh 5 foto dokumen asli wajib diunggah sebelum dikirim.');
        return;
      }
    }

    setSubmitting(true);
    setStepError(null);
    try {
      const cleanNik = formData.nik.replace(/\D/g, '');
      const cleanEmail = formData.email.trim().toLowerCase();
      const serviceType = type === 'kurir' ? 'kurir' : selectedVehicleType;
      const resolvedAddress = formData.address.trim();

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
        fullName: formData.fullName.trim(),
        nik: cleanNik,
        phone: formData.phone.trim(),
        email: cleanEmail,
        password,
        confirmPassword,
        city: activeCityLabel,
        address: resolvedAddress,
        serviceType,
        vehicleModel: formData.vehicleBrand.trim(),
        vehicleYear: formData.vehicleYear.trim(),
        vehicleColor: formData.vehicleColor.trim(),
        plateNumber: formData.vehiclePlate.trim().toUpperCase(),
        documents: uploadedDocs,
      });
      const nowIso = new Date().toISOString();
      const appPayload: DriverApplication = {
        id: result.application.id,
        createdAt: result.application.created_at || nowIso,
        updatedAt: result.application.updated_at || nowIso,
        status: result.application.status,
        adminNote: result.application.admin_note || undefined,
        reviewedAt: result.application.reviewed_at || undefined,
        fullName: formData.fullName.trim(),
        nik: cleanNik,
        phone: formData.phone.trim(),
        email: cleanEmail,
        city: activeCityLabel,
        address: resolvedAddress,
        serviceType,
        vehicleModel: formData.vehicleBrand.trim(),
        vehicleYear: formData.vehicleYear.trim(),
        vehicleColor: formData.vehicleColor.trim(),
        plateNumber: formData.vehiclePlate.trim().toUpperCase(),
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
      onSubmitApplication(appPayload);
      setFlowState('success');
    } catch (err) {
      setStepError(
        err instanceof Error ? err.message : 'Gagal mengirim pendaftaran mitra. Periksa data Anda.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] bg-black/80 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4 animate-fade-in">
      <div className="w-full max-w-[520px] h-[100dvh] sm:h-auto sm:max-h-[92dvh] bg-white text-slate-900 rounded-none sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-slide-up">
        
        {/* HUB MENU VIEW */}
        {flowState === 'hub' && (
          <>
            <header className="shrink-0 px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#E51E2B] text-white flex items-center justify-center font-extrabold kamoj-keep-white">
                  K
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Mode Driver KamOjek</h2>
                  <p className="text-xs text-slate-500">Pilih layanan kemitraan &amp; penghasilan fleksibel</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50">
              {/* Large Light Green Card */}
              <div className="rounded-3xl bg-[#DCFCE7] border border-[#22C55E]/35 p-5 text-[#14532D] space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-2xl bg-[#22C55E] text-white flex items-center justify-center font-extrabold shrink-0 kamoj-keep-white">
                    <ShieldCheck className="w-6 h-6" />
                  </span>
                  <div>
                    <h3 className="text-base font-extrabold text-[#14532D]">
                      Dapatkan penghasilan bersama kami
                    </h3>
                    <p className="text-xs font-semibold opacity-85">
                      Bergabung resmi sebagai Mitra KamOjek seluruh Indonesia.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="p-2.5 rounded-2xl bg-white/70 border border-[#22C55E]/20 text-center">
                    <div className="text-[11px] font-extrabold text-[#166534]">Jam kerja</div>
                    <div className="text-xs font-bold text-slate-800 mt-0.5">Fleksibel</div>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-white/70 border border-[#22C55E]/20 text-center">
                    <div className="text-[11px] font-extrabold text-[#166534]">Harga</div>
                    <div className="text-xs font-bold text-slate-800 mt-0.5">Dari Anda</div>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-white/70 border border-[#22C55E]/20 text-center">
                    <div className="text-[11px] font-extrabold text-[#166534]">Potongan</div>
                    <div className="text-xs font-bold text-slate-800 mt-0.5">Kecil &amp; Transparan</div>
                  </div>
                </div>
              </div>

              {/* Two White Cards: Pengemudi & Kurir */}
              <div className="grid grid-cols-1 gap-3">
                <button
                  type="button"
                  onClick={() => setFlowState('vehicle_select')}
                  className="w-full text-left rounded-3xl bg-white hover:bg-slate-50 border border-slate-200/80 p-4.5 flex items-center justify-between gap-4 transition-all shadow-xs group"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-12 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0 group-hover:scale-105 transition-transform">
                      <img
                        src={VEHICLE_REAL_IMAGE_URLS.mobil}
                        alt="Pengemudi Motor & Mobil KamOjek"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">Pengemudi (Motor &amp; Mobil)</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Antar penumpang dengan tawar tarif fleksibel</p>
                    </div>
                  </div>
                  <span className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-bold">
                    →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedVehicleType('motor');
                    resetForm();
                    setFlowState('kurir_wizard');
                  }}
                  className="w-full text-left rounded-3xl bg-white hover:bg-slate-50 border border-slate-200/80 p-4.5 flex items-center justify-between gap-4 transition-all shadow-xs group"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#16A34A] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <img src={courierImg} alt="Kurir pengiriman barang" className="w-full h-full object-cover" />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">Kurir Pengiriman Barang</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Kirim paket kilat, dokumen &amp; makanan</p>
                    </div>
                  </div>
                  <span className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-bold">
                    →
                  </span>
                </button>
              </div>

              {/* Action Buttons: Saya sudah memiliki akun & Masuk ke mode penumpang */}
              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLogin();
                  }}
                  className="w-full min-h-[48px] rounded-2xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-extrabold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4 text-[#E51E2B]" />
                  <span>Saya sudah memiliki akun</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onExitToCustomer();
                  }}
                  className="w-full min-h-[48px] rounded-2xl bg-[#E51E2B] hover:bg-[#C81823] text-white font-extrabold text-xs flex items-center justify-center gap-2 transition-colors kamoj-keep-white shadow-md"
                >
                  <User className="w-4 h-4" />
                  <span>Masuk ke mode penumpang</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* VEHICLE SELECT FOR PENGEMUDI */}
        {flowState === 'vehicle_select' && (
          <>
            <header className="shrink-0 px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <button
                type="button"
                onClick={() => setFlowState('hub')}
                className="text-xs font-extrabold text-slate-600 hover:text-slate-900 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali</span>
              </button>
              <h3 className="text-sm font-extrabold text-slate-900">Pilih Jenis Kendaraan</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            <div className="flex-1 p-6 flex flex-col justify-center space-y-4 bg-slate-50">
              <div className="text-center space-y-1 pb-2">
                <h4 className="text-lg font-extrabold text-slate-900">Kendaraan apa yang Anda gunakan?</h4>
                <p className="text-xs text-slate-500">Pilihan ini akan menentukan jenis order yang masuk ke akun Anda.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedVehicleType('motor')}
                  className={`p-3.5 sm:p-4 rounded-3xl border-2 text-center transition-all ${
                    selectedVehicleType === 'motor'
                      ? 'border-[#E51E2B] bg-rose-50/50 shadow-md'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="w-full h-28 sm:h-32 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 mb-3 shadow-xs">
                    <img
                      src={VEHICLE_REAL_IMAGE_URLS.motor}
                      alt="Motor KamOjek"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="text-sm font-extrabold text-slate-900">Motor</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Ojek &amp; Kurir Cepat</div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedVehicleType('mobil')}
                  className={`p-3.5 sm:p-4 rounded-3xl border-2 text-center transition-all ${
                    selectedVehicleType === 'mobil'
                      ? 'border-[#E51E2B] bg-rose-50/50 shadow-md'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="w-full h-28 sm:h-32 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 mb-3 shadow-xs">
                    <img
                      src={VEHICLE_REAL_IMAGE_URLS.mobil}
                      alt="Mobil KamOjek"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="text-sm font-extrabold text-slate-900">Mobil</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Kenyamanan Maksimal</div>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setFlowState('pengemudi_wizard');
                }}
                className="w-full min-h-[50px] rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm shadow-[0_4px_14px_rgba(22,163,74,0.3)] transition-colors kamoj-keep-white mt-4"
              >
                Lanjutkan Pendaftaran ({selectedVehicleType.toUpperCase()})
              </button>
            </div>
          </>
        )}

        {/* WIZARD FOR PENGEMUDI (6 STEPS) & KURIR (3 STEPS) */}
        {(flowState === 'pengemudi_wizard' || flowState === 'kurir_wizard') && (
          <>
            <header className="shrink-0 px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-white">
              <button
                type="button"
                onClick={() => {
                  if (currentStep > 1) {
                    setConfirmBackOpen(true);
                  } else {
                    setStepError(null);
                    setFlowState('hub');
                  }
                }}
                className="text-xs font-extrabold text-slate-600 hover:text-slate-900 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali</span>
              </button>

              <div className="text-center">
                <div className="text-xs font-extrabold text-slate-900">
                  {flowState === 'pengemudi_wizard' ? 'Daftar Pengemudi' : 'Daftar Kurir'}
                </div>
                <div className="text-[10px] font-semibold text-slate-500 tabular-nums">
                  Langkah {currentStep} dari {totalSteps}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  className="text-xs font-extrabold text-[#2563EB] hover:underline flex items-center gap-1"
                >
                  <HelpCircle className="w-4 h-4" />
                  <span className="hidden sm:inline">Bantuan</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup"
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Progress Bar */}
            <div className="w-full bg-slate-100 h-1.5">
              <div
                className="bg-[#16A34A] h-1.5 transition-all duration-300"
                style={{ width: `${(currentStep / totalSteps) * 100}%` }}
              />
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-white text-slate-900">
              {/* STEP CONTENT */}
              {flowState === 'pengemudi_wizard' && (
                <>
                  {currentStep === 1 && (
                    <div className="space-y-3">
                      <h3 className="text-base font-extrabold text-slate-900">1. Informasi Pribadi &amp; Akun Login</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-slate-700">Nama Depan *</span>
                          <input
                            type="text"
                            value={formData.firstName}
                            onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-slate-700">Tanggal Lahir *</span>
                          <input
                            type="date"
                            value={formData.birthDate}
                            onChange={(e) => setFormData({ ...formData, birthDate: e.target.value })}
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]"
                          />
                        </label>
                      </div>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Nama Lengkap Sesuai KTP *</span>
                        <input
                          type="text"
                          value={formData.fullName}
                          onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]"
                        />
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-slate-700">NIK KTP (16 Digit) *</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={16}
                            value={formData.nik}
                            onChange={(e) =>
                              setFormData({ ...formData, nik: e.target.value.replace(/\D/g, '').slice(0, 16) })
                            }
                            placeholder="16 digit angka"
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-[#E51E2B]"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-slate-700">Nomor HP Indonesia *</span>
                          <input
                            type="tel"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                            placeholder="081234567890"
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-[#E51E2B]"
                          />
                        </label>
                      </div>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Email Aktif (Untuk Login Driver) *</span>
                        <input
                          type="email"
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          placeholder="nama@email.com"
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]"
                        />
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <span className="block text-xs font-semibold text-slate-700">Kata Sandi Akun *</span>
                          <div className="flex items-center px-3 rounded-xl bg-slate-100 border border-slate-200 focus-within:border-[#E51E2B]">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Min. 8 karakter + huruf/angka"
                              className="w-full min-h-[44px] bg-transparent text-xs font-semibold text-slate-900 focus:outline-none min-w-0"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((p) => !p)}
                              aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                              className="p-1.5 text-slate-500 hover:text-slate-800 shrink-0"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="block text-xs font-semibold text-slate-700">Konfirmasi Kata Sandi *</span>
                          <div className="flex items-center px-3 rounded-xl bg-slate-100 border border-slate-200 focus-within:border-[#E51E2B]">
                            <input
                              type={showConfirmPassword ? 'text' : 'password'}
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Ulangi kata sandi"
                              className="w-full min-h-[44px] bg-transparent text-xs font-semibold text-slate-900 focus:outline-none min-w-0"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((p) => !p)}
                              aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi sandi' : 'Lihat konfirmasi sandi'}
                              className="p-1.5 text-slate-500 hover:text-slate-800 shrink-0"
                            >
                              {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                      </div>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Alamat Domisili</span>
                        <input
                          type="text"
                          value={formData.address}
                          onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                          placeholder={`Alamat lengkap di ${activeCityLabel}`}
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]"
                        />
                      </label>
                    </div>
                  )}

                  {currentStep === 2 && (
                    <div className="space-y-3.5">
                      <h3 className="text-base font-extrabold text-slate-900">2. Foto Profil</h3>
                      {renderDocUploadBox('fotoDiri', {
                        title: 'Foto Wajah Pengemudi *',
                        circularPreview: true,
                      })}
                    </div>
                  )}

                  {currentStep === 3 && (
                    <div className="space-y-3.5">
                      <h3 className="text-base font-extrabold text-slate-900">3. Informasi SIM</h3>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Nomor SIM *</span>
                        <input
                          type="text"
                          value={formData.simNumber}
                          onChange={(e) => setFormData({ ...formData, simNumber: e.target.value })}
                          placeholder="1234-5678-9012"
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Masa Berlaku SIM *</span>
                        <input
                          type="date"
                          value={formData.simExpiry}
                          onChange={(e) => setFormData({ ...formData, simExpiry: e.target.value })}
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]"
                        />
                      </label>
                      {renderDocUploadBox('sim', {
                        title: 'Foto SIM Aktif *',
                      })}
                    </div>
                  )}

                  {currentStep === 4 && (
                    <div className="space-y-3.5">
                      <h3 className="text-base font-extrabold text-slate-900">4. Kendaraan, STNK &amp; SKCK</h3>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Plat Nomor Kendaraan *</span>
                        <input
                          type="text"
                          value={formData.vehiclePlate}
                          onChange={(e) => setFormData({ ...formData, vehiclePlate: e.target.value.toUpperCase() })}
                          placeholder="B 1234 KMO"
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-mono font-bold text-slate-900 uppercase focus:outline-none focus:border-[#E51E2B]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Merek &amp; Model *</span>
                        <input
                          type="text"
                          value={formData.vehicleBrand}
                          onChange={(e) => setFormData({ ...formData, vehicleBrand: e.target.value })}
                          placeholder="Honda Vario / Toyota Avanza"
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Tahun Kendaraan *</span>
                        <input type="text" value={formData.vehicleYear} onChange={(e) => setFormData({ ...formData, vehicleYear: e.target.value })} placeholder="mis. 2023" inputMode="numeric" maxLength={4} className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]" />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Warna Kendaraan *</span>
                        <input type="text" value={formData.vehicleColor} onChange={(e) => setFormData({ ...formData, vehicleColor: e.target.value })} placeholder="mis. Hitam"  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]" />
                      </label>
                      </div>
                      {renderDocUploadBox('stnk', {
                        title: 'Foto STNK Aktif *',
                      })}
                      {renderDocUploadBox('skck', {
                        title: 'Foto SKCK Aktif *',
                      })}
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Masa Berlaku SKCK *</span>
                        <input type="date" value={formData.skckExpiry} onChange={(e) => setFormData({ ...formData, skckExpiry: e.target.value })} placeholder=""  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]" />
                      </label>
                    </div>
                  )}

                  {currentStep === 5 && (
                    <div className="space-y-3.5">
                      <h3 className="text-base font-extrabold text-slate-900">5. Dokumen Pribadi (KTP &amp; SKCK)</h3>
                      {renderDocUploadBox('ktp', {
                        title: 'Foto KTP / Identitas Resmi *',
                      })}
                    </div>
                  )}

                  {currentStep === 6 && (
                    <div className="space-y-3.5">
                      <h3 className="text-base font-extrabold text-slate-900">6. Rekening &amp; Verifikasi Akhir</h3>
<label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Nama Bank / E-Wallet *</span>
                        <input type="text" value={formData.bankName} onChange={(e) => setFormData({ ...formData, bankName: e.target.value })} placeholder="mis. BCA / DANA"  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]" />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Nomor Rekening / QRIS *</span>
                        <input
                          type="text"
                          value={formData.bankAccount}
                          onChange={(e) => setFormData({ ...formData, bankAccount: e.target.value })}
                          placeholder="Nomor rekening / QRIS"
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]"
                        />
                      </label>
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={formData.agreed}
                          onChange={(e) => setFormData({ ...formData, agreed: e.target.checked })}
                          className="mt-1"
                        />
                        <span className="text-xs text-slate-700 leading-relaxed">
                          Saya menyatakan seluruh data dan dokumen yang diunggah adalah benar milik saya pribadi dan siap mematuhi syarat ketentuan Mitra KamOjek.
                        </span>
                      </div>
                    </div>
                  )}
                </>
              )}

              {flowState === 'kurir_wizard' && (
                <>
                  {currentStep === 1 && (
                    <div className="space-y-3">
                      <h3 className="text-base font-extrabold text-slate-900">1. Data Kurir, Akun Login &amp; Foto Profil</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-slate-700">Nama Depan *</span>
                          <input
                            type="text"
                            value={formData.firstName}
                            onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-slate-700">Nama Lengkap KTP *</span>
                          <input
                            type="text"
                            value={formData.fullName}
                            onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-slate-700">NIK KTP (16 Digit) *</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={16}
                            value={formData.nik}
                            onChange={(e) =>
                              setFormData({ ...formData, nik: e.target.value.replace(/\D/g, '').slice(0, 16) })
                            }
                            placeholder="16 digit angka"
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 tabular-nums"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-slate-700">Nomor HP Indonesia *</span>
                          <input
                            type="tel"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                            placeholder="081234567890"
                            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 tabular-nums"
                          />
                        </label>
                      </div>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Email Aktif (Untuk Login Kurir) *</span>
                        <input
                          type="email"
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          placeholder="kurir@email.com"
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900"
                        />
                      </label>
<label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Alamat Domisili Lengkap *</span>
                        <input type="text" value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} placeholder="Alamat lengkap sesuai domisili"  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]" />
                      </label>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <span className="block text-xs font-semibold text-slate-700">Kata Sandi Akun *</span>
                          <div className="flex items-center px-3 rounded-xl bg-slate-100 border border-slate-200">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Min. 8 karakter + huruf/angka"
                              className="w-full min-h-[44px] bg-transparent text-xs font-semibold text-slate-900 focus:outline-none min-w-0"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((p) => !p)}
                              aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                              className="p-1.5 text-slate-500 hover:text-slate-800 shrink-0"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="block text-xs font-semibold text-slate-700">Konfirmasi Kata Sandi *</span>
                          <div className="flex items-center px-3 rounded-xl bg-slate-100 border border-slate-200">
                            <input
                              type={showConfirmPassword ? 'text' : 'password'}
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Ulangi kata sandi"
                              className="w-full min-h-[44px] bg-transparent text-xs font-semibold text-slate-900 focus:outline-none min-w-0"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((p) => !p)}
                              aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi sandi' : 'Lihat konfirmasi sandi'}
                              className="p-1.5 text-slate-500 hover:text-slate-800 shrink-0"
                            >
                              {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                      </div>
                      {renderDocUploadBox('fotoDiri', {
                        title: 'Foto Profil Kurir *',
                        circularPreview: true,
                      })}
                    </div>
                  )}

                  {currentStep === 2 && (
                    <div className="space-y-3.5">
                      <h3 className="text-base font-extrabold text-slate-900">2. Dokumen SIM &amp; KTP</h3>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Nomor SIM *</span>
                        <input
                          type="text"
                          value={formData.simNumber}
                          onChange={(e) => setFormData({ ...formData, simNumber: e.target.value })}
                          placeholder="1234-5678-9012"
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900"
                        />
                      </label>
                      {renderDocUploadBox('sim', {
                        title: 'Foto SIM Aktif *',
                      })}
                      {renderDocUploadBox('ktp', {
                        title: 'Foto KTP *',
                      })}
                    </div>
                  )}

                  {currentStep === 3 && (
                    <div className="space-y-3.5">
                      <h3 className="text-base font-extrabold text-slate-900">3. Kendaraan, STNK, SKCK &amp; Rekening</h3>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Plat Kendaraan Kurir *</span>
                        <input
                          type="text"
                          value={formData.vehiclePlate}
                          onChange={(e) => setFormData({ ...formData, vehiclePlate: e.target.value.toUpperCase() })}
                          placeholder="B 1234 KMO"
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-mono font-bold uppercase text-slate-900"
                        />
                      </label>
<label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Merek &amp; Model Kendaraan *</span>
                        <input type="text" value={formData.vehicleBrand} onChange={(e) => setFormData({ ...formData, vehicleBrand: e.target.value })} placeholder="mis. Honda Vario"  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]" />
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Tahun Kendaraan *</span>
                        <input type="text" value={formData.vehicleYear} onChange={(e) => setFormData({ ...formData, vehicleYear: e.target.value })} placeholder="mis. 2023" inputMode="numeric" maxLength={4} className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]" />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Warna Kendaraan *</span>
                        <input type="text" value={formData.vehicleColor} onChange={(e) => setFormData({ ...formData, vehicleColor: e.target.value })} placeholder="mis. Hitam"  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]" />
                      </label>
                      </div>
                      {renderDocUploadBox('stnk', {
                        title: 'Foto STNK *',
                      })}
                      {renderDocUploadBox('skck', {
                        title: 'Foto SKCK Kurir Aktif *',
                      })}
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Masa Berlaku SKCK *</span>
                        <input type="date" value={formData.skckExpiry} onChange={(e) => setFormData({ ...formData, skckExpiry: e.target.value })} placeholder=""  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]" />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Nama Bank / E-Wallet *</span>
                        <input type="text" value={formData.bankName} onChange={(e) => setFormData({ ...formData, bankName: e.target.value })} placeholder="mis. BCA / DANA"  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]" />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Nomor Rekening / QRIS *</span>
                        <input type="text" value={formData.bankAccount} onChange={(e) => setFormData({ ...formData, bankAccount: e.target.value })} placeholder="Nomor rekening / QRIS"  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#E51E2B]" />
                      </label>
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                        <input type="checkbox" checked={formData.agreed} onChange={(e) => setFormData({ ...formData, agreed: e.target.checked })} className="mt-1" />
                        <span className="text-xs text-slate-700 leading-relaxed">Saya menyatakan seluruh data dan dokumen yang diunggah adalah benar milik saya pribadi dan siap mematuhi syarat ketentuan Mitra KamOjek.</span>
                      </div>
                    </div>
                  )}
                </>
              )}

              {stepError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                  {stepError}
                </div>
              )}

              <button
                type="button"
                disabled={submitting || uploadingKey !== null}
                onClick={handleNextStep}
                className="w-full min-h-[50px] rounded-2xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white font-extrabold text-sm shadow-[0_4px_14px_rgba(22,163,74,0.3)] transition-colors kamoj-keep-white mt-6"
              >
                {submitting
                  ? 'Mengirim Pendaftaran...'
                  : currentStep === totalSteps
                    ? 'Kirim Pendaftaran Mitra'
                    : 'Selanjutnya'}
              </button>
            </div>
          </>
        )}

        {/* SUCCESS VIEW */}
        {flowState === 'success' && (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4 bg-white">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-[#16A34A] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">Pendaftaran Berhasil Dikirim!</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Akun &amp; dokumen asli Anda telah dikirim ke sistem KamOjek dengan status <strong>Menunggu Verifikasi Admin</strong>. Setelah disetujui Admin, silakan masuk menggunakan email dan kata sandi Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] rounded-2xl bg-[#E51E2B] hover:bg-[#C81823] text-white font-extrabold text-xs transition-colors kamoj-keep-white"
            >
              Selesai &amp; Kembali
            </button>
          </div>
        )}

        {/* BOTTOM CONFIRMATION POPUP FOR UNSAVED CHANGES */}
        {confirmBackOpen && (
          <div className="fixed inset-0 z-[1300] bg-black/60 flex items-end justify-center p-4 animate-fade-in">
            <div className="w-full max-w-[400px] bg-white rounded-3xl p-5 shadow-2xl space-y-4 animate-slide-up">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </span>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">Kembali ke langkah sebelumnya?</h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Perubahan yang belum disimpan akan hilang.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmBackOpen(false)}
                  className="min-h-[44px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs"
                >
                  Batalkan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmBackOpen(false);
                    setStepError(null);
                    setCurrentStep((s) => Math.max(1, s - 1));
                  }}
                  className="min-h-[44px] rounded-2xl bg-[#E51E2B] hover:bg-[#C81823] text-white font-extrabold text-xs kamoj-keep-white"
                >
                  Kembali
                </button>
              </div>
            </div>
          </div>
        )}

        {/* BANTUAN MODAL */}
        {helpOpen && (
          <div className="fixed inset-0 z-[1300] bg-black/60 flex items-center justify-center p-4 animate-fade-in">
            <div className="w-full max-w-[360px] bg-white rounded-3xl p-5 shadow-2xl space-y-4">
              <h4 className="text-sm font-extrabold text-[#2563EB]">Bantuan Pendaftaran Mitra</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Pastikan data diri, nomor HP Indonesia, email, dan kata sandi valid serta seluruh foto dokumen asli Anda terang, utuh, dan terbaca jelas (JPG/PNG/WebP maks 2 MB).
              </p>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="w-full min-h-[44px] rounded-2xl bg-[#2563EB] text-white font-extrabold text-xs"
              >
                Tutup Bantuan
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
