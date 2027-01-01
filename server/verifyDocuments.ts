import fs from 'fs';
import path from 'path';
import Tesseract from 'tesseract.js';

/**
 * Verifikasi dokumen mitra (KTP/SIM/STNK/SKCK/foto profil) dengan OCR.
 *
 * Aturan bos: dokumen asli dicek sistem terhadap data isian; tidak sesuai
 * ditolak otomatis (422) sebelum aplikasi tersimpan, login hanya sesudah
 * admin menyetujui. Kegagalan MESIN OCR (worker/timeout/unduh bahasa) bukan
 * kesalahan pendaftar: hasil ditandai `engineError` supaya pemanggil tetap
 * menyimpan aplikasi berstatus "menunggu" untuk diperiksa admin, bukan
 * menolak/mengembalikan 500 ke pendaftar yang dokumennya mungkin benar.
 */

export interface DriverDocumentVerification {
  ok: boolean;
  reasons: string[];
  engineError: boolean;
  details: Record<string, { ocrChars?: number; bytes?: number }>;
}

const OCR_TIMEOUT_MS = 60_000;

function norm(value: unknown): string {
  return String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function nameMatches(ocrTextNorm: string, fullName: string): boolean {
  const full = norm(fullName);
  if (!full) return true;
  if (ocrTextNorm.includes(full)) return true;
  // OCR sering menghilangkan spasi / salah baca satu huruf: terima bila
  // semua kata nama (>=3 huruf) terbaca di dokumen.
  const tokens = String(fullName || '')
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter((t) => t.length >= 3);
  return tokens.length > 0 && tokens.every((t) => ocrTextNorm.includes(t));
}

async function loadDocumentBuffer(
  doc: unknown,
  uploadDir?: string
): Promise<Buffer | null> {
  const value =
    typeof doc === 'string'
      ? doc
      : (doc as { dataUrl?: string; url?: string; remoteUrl?: string } | null)
          ?.dataUrl ||
        (doc as { url?: string } | null)?.url ||
        (doc as { remoteUrl?: string } | null)?.remoteUrl ||
        '';
  const dataUrl = String(value).match(/^data:[^;]+;base64,(.+)$/);
  if (dataUrl) return Buffer.from(dataUrl[1], 'base64');
  if (String(value).startsWith('http')) {
    try {
      const res = await fetch(String(value));
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch {
      return null;
    }
  }
  const fileName = path.basename(String(value));
  if (!fileName) return null;
  // File unggahan lokal disimpan storage.ts di uploadDir (default
  // .kamojek-uploads). Folder lama tetap dicek sebagai cadangan.
  const dirs = [
    uploadDir || '',
    process.env.UPLOAD_DIR || '',
    path.resolve(process.cwd(), '.kamojek-uploads'),
    'uploads',
    'public/uploads',
    '/app/uploads',
  ];
  for (const dir of dirs) {
    if (!dir) continue;
    const resolvedDir = path.resolve(dir);
    const file = path.resolve(resolvedDir, fileName);
    if (file.startsWith(resolvedDir + path.sep) && fs.existsSync(file)) {
      return fs.readFileSync(file);
    }
  }
  return null;
}

/**
 * OCR semua dokumen dengan 2 worker bersama. Tesseract.recognize() per
 * dokumen membuat worker + unduh bahasa berulang (terukur >25 dtk/dokumen
 * dan menabrak timeout klien); worker bersama terukur ~4-6 dtk/dokumen.
 */
async function ocrAll(
  buffers: Array<Buffer | null>
): Promise<Array<string | null>> {
  const work = (async () => {
    const workers = await Promise.all([
      Tesseract.createWorker('ind+eng'),
      Tesseract.createWorker('ind+eng'),
    ]);
    try {
      const results: Array<string | null> = buffers.map(() => null);
      let next = 0;
      await Promise.all(
        workers.map(async (worker) => {
          while (next < buffers.length) {
            const index = next++;
            const buffer = buffers[index];
            if (!buffer) continue;
            const r = await worker.recognize(buffer);
            results[index] = r.data.text || '';
          }
        })
      );
      return results;
    } finally {
      await Promise.all(workers.map((w) => w.terminate().catch(() => undefined)));
    }
  })();
  const timeout = new Promise<never>((_resolve, reject) => {
    setTimeout(() => reject(new Error('OCR timeout')), OCR_TIMEOUT_MS).unref?.();
  });
  return Promise.race([work, timeout]);
}

export async function verifyDriverDocuments(
  input: {
    fullName?: string;
    nik?: string;
    plateNumber?: string;
    documents?: Record<string, unknown>;
  },
  uploadDir?: string
): Promise<DriverDocumentVerification> {
  const docs = input.documents || {};
  const nik = norm(input.nik);
  const plate = norm(input.plateNumber);
  const reasons: string[] = [];
  const details: DriverDocumentVerification['details'] = {};
  let engineError = false;

  const checks: Array<[string, unknown, string[]]> = [
    ['ktp', docs.ktp, ['KTP', 'NIK', 'PROVINSI', 'KARTU']],
    ['sim', docs.sim, ['SIM', 'SURATIZIN', 'MENGEMUDI']],
    ['stnk', docs.stnk, ['STNK', 'TANDANOMOR', 'KENDARAAN']],
    ['skck', docs.skck, ['SKCK', 'KEPOLISIAN', 'CATATAN']],
  ];

  const buffers = await Promise.all(
    checks.map(([, doc]) => loadDocumentBuffer(doc, uploadDir))
  );
  let ocrResults: Array<string | null> = buffers.map(() => null);
  try {
    ocrResults = await ocrAll(
      buffers.map((b) => (b && b.length >= 3000 ? b : null))
    );
  } catch {
    engineError = true;
  }
  checks.forEach(([key, , keywords], index) => {
      const label = key.toUpperCase();
      const buffer = buffers[index];
      if (!buffer || buffer.length < 3000) {
        details[key] = { ocrChars: 0 };
        reasons.push(
          `${label} belum terunggah ke server atau file terlalu kecil, unggah ulang foto asli`
        );
        return;
      }
      if (engineError) {
        details[key] = { ocrChars: 0 };
        return;
      }
      const text = norm(ocrResults[index] || '');
      details[key] = { ocrChars: text.length };
      if (text.length < 20) {
        reasons.push(`${label} tidak terbaca sebagai dokumen, foto harus terang dan utuh`);
        return;
      }
      if (!keywords.some((w) => text.includes(w))) {
        reasons.push(`${label} tidak sesuai jenis dokumen`);
      }
      if (key === 'ktp' && nik && !text.includes(nik)) {
        reasons.push('NIK pada KTP tidak sesuai data isian');
      }
      if (
        (key === 'ktp' || key === 'sim' || key === 'skck') &&
        input.fullName &&
        !nameMatches(text, input.fullName)
      ) {
        reasons.push(`Nama pada ${label} tidak sesuai data isian`);
      }
      if (key === 'stnk' && plate && !text.includes(plate)) {
        reasons.push('Plat pada STNK tidak sesuai data isian');
      }
  });

  const foto = await loadDocumentBuffer(docs.fotoDiri, uploadDir);
  details.fotoDiri = { bytes: foto ? foto.length : 0 };
  if (!foto || foto.length < 5000) {
    reasons.push('Foto profil tidak valid/terlalu kecil, unggah ulang foto wajah asli');
  }

  return { ok: reasons.length === 0 && !engineError, reasons, engineError, details };
}
