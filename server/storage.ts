import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { StorageConfig } from './config.ts';
import { UploadCategory } from './types.ts';

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Inspect actual magic bytes so spoofed MIME types / extensions cannot slip through.
 */
export function detectVerifiedImageMime(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (!buf || buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function validateUploadBuffer(
  buf: Buffer,
  declaredMime: string,
  maxBytes: number
): { ok: true; mime: 'image/jpeg' | 'image/png' | 'image/webp'; ext: string } | { ok: false; error: string } {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    return { ok: false, error: 'File upload kosong.' };
  }
  if (buf.length > maxBytes) {
    return { ok: false, error: `Ukuran file melebihi batas maksimal ${Math.round(maxBytes / (1024 * 1024))} MB.` };
  }

  const normalizedMime = declaredMime.toLowerCase().trim();
  if (normalizedMime && !ALLOWED_IMAGE_MIME.has(normalizedMime)) {
    return { ok: false, error: 'Format file tidak didukung. Gunakan JPG, PNG, atau WebP.' };
  }

  const detected = detectVerifiedImageMime(buf);
  if (!detected) {
    return { ok: false, error: 'Isi file bukan gambar JPG, PNG, atau WebP yang valid.' };
  }

  return {
    ok: true,
    mime: detected,
    ext: MIME_EXT_MAP[detected],
  };
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

async function uploadToS3Compatible(
  storage: StorageConfig,
  key: string,
  body: Buffer,
  contentType: string
): Promise<string> {
  const endpointUrl = new URL(storage.s3Endpoint);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = storage.s3Region || 'auto';
  const service = 's3';
  const payloadHash = sha256Hex(body);

  const objectPath = `${endpointUrl.pathname.replace(/\/+$/, '')}/${storage.s3Bucket}/${key}`;
  const targetUrl = `${endpointUrl.origin}${objectPath}`;
  const host = endpointUrl.host;

  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    objectPath,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${storage.s3SecretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign)
    .digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${storage.s3AccessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(targetUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: new Uint8Array(body),
  });

  if (!res.ok) {
    throw new Error(`Upload ke S3 storage gagal (${res.status}).`);
  }

  return storage.s3PublicBaseUrl ? `${storage.s3PublicBaseUrl}/${key}` : targetUrl;
}

export async function storeUploadedImage(params: {
  storage: StorageConfig;
  category: UploadCategory;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{
  storageDriver: 'local' | 's3';
  storageKey: string;
  publicUrl: string;
  verifiedMime: string;
  sizeBytes: number;
  cleanFileName: string;
}> {
  const checked = validateUploadBuffer(
    params.buffer,
    params.mimeType,
    params.storage.maxUploadBytes
  );
  if (!checked.ok) {
    throw new Error(checked.error);
  }

  const baseName = path
    .basename(params.originalName || 'upload')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 64);
  const safeId = crypto.randomUUID();
  const safeFile = `${params.category}-${safeId}.${checked.ext}`;

  if (params.storage.s3Configured) {
    const s3Key = `uploads/${params.category}/${safeFile}`;
    const publicUrl = await uploadToS3Compatible(
      params.storage,
      s3Key,
      params.buffer,
      checked.mime
    );
    return {
      storageDriver: 's3',
      storageKey: s3Key,
      publicUrl,
      verifiedMime: checked.mime,
      sizeBytes: params.buffer.length,
      cleanFileName: baseName || safeFile,
    };
  }

  const uploadBaseDir = path.resolve(params.storage.uploadDir);
  fs.mkdirSync(uploadBaseDir, { recursive: true });
  const targetPath = path.resolve(uploadBaseDir, safeFile);
  if (!targetPath.startsWith(uploadBaseDir + path.sep)) {
    throw new Error('Lokasi penyimpanan upload tidak valid.');
  }

  fs.writeFileSync(targetPath, params.buffer);

  return {
    storageDriver: 'local',
    storageKey: safeFile,
    publicUrl: `/uploads/${safeFile}`,
    verifiedMime: checked.mime,
    sizeBytes: params.buffer.length,
    cleanFileName: baseName || safeFile,
  };
}
