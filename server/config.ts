import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

// Ephemeral fallback strictly for local dev/test when JWT_SECRET is unset (never a hardcoded secret)
const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

export interface EmailIntegrationConfig {
  providerMode: 'simulasi' | 'smtp' | 'webhook';
  fromAddress: string;
  smtpHost: string;
  smtpPort: number;
  smtpConfigured: boolean;
  webhookUrl: string;
}

export interface StorageConfig {
  uploadDir: string;
  maxUploadBytes: number;
  s3Endpoint: string;
  s3Region: string;
  s3Bucket: string;
  s3AccessKeyId: string;
  s3SecretAccessKey: string;
  s3PublicBaseUrl: string;
  s3Configured: boolean;
}

export interface PaymentGatewayConfig {
  providerName: string;
  webhookSecret: string;
  configured: boolean;
}

export interface WebPushConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
  configured: boolean;
}

export interface WalletConfig {
  minDeposit: number;
  maxDeposit: number;
  minWithdrawal: number;
  maxWithdrawal: number;
  withdrawFee: number;
}

export interface ServerConfig {
  port: number;
  host: string;
  nodeEnv: string;
  appVersion: string;
  databaseUrl: string;
  dataDir: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  corsOrigins: string[];
  usingEphemeralJwtSecret: boolean;
  email?: EmailIntegrationConfig;
  storage?: StorageConfig;
  payment?: PaymentGatewayConfig;
  webPush?: WebPushConfig;
  wallet?: WalletConfig;
}

const DEFAULT_PUBLIC_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://kamoj.web.id',
  'https://www.kamoj.web.id',
  'https://kamoj.firebaseapp.com',
];

export function loadConfig(): ServerConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const rawOrigins = process.env.CORS_ORIGIN || '';
  const corsOrigins = Array.from(
    new Set([
      ...DEFAULT_PUBLIC_ORIGINS,
      ...rawOrigins
        .split(',')
        .map((o) => o.trim().replace(/\/+$/, ''))
        .filter((o) => o.length > 0 && o !== '*'),
    ])
  );

  // Include Railway's auto-provided public domain when available (never wildcard '*')
  const railwayDomain = (process.env.RAILWAY_PUBLIC_DOMAIN || '').trim();
  if (railwayDomain) {
    const railwayOrigin = (
      railwayDomain.startsWith('http') ? railwayDomain : `https://${railwayDomain}`
    ).replace(/\/+$/, '');
    if (!corsOrigins.includes(railwayOrigin)) {
      corsOrigins.push(railwayOrigin);
    }
  }

  // Include valid HTTP/HTTPS APP_URL origin when configured
  const rawAppUrl = (process.env.APP_URL || '').trim();
  if (/^https?:\/\//i.test(rawAppUrl)) {
    try {
      const appOrigin = new URL(rawAppUrl).origin;
      if (!corsOrigins.includes(appOrigin)) {
        corsOrigins.push(appOrigin);
      }
    } catch {
      // Ignore invalid APP_URL
    }
  }

  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  const dataDir = path.resolve((process.env.DATA_DIR || '.kamojek-data').trim());
  const uploadDir = path.resolve((process.env.UPLOAD_DIR || '.kamojek-uploads').trim());
  const envJwtSecret = (process.env.JWT_SECRET || '').trim();
  const isProd = nodeEnv === 'production';

  if (isProd && envJwtSecret && envJwtSecret.length < 32) {
    throw new Error(
      'JWT_SECRET wajib diisi minimal 32 karakter pada mode production.'
    );
  }

  if (isProd && databaseUrl && envJwtSecret.length < 32) {
    throw new Error(
      'JWT_SECRET wajib diisi minimal 32 karakter saat DATABASE_URL aktif pada mode production.'
    );
  }

  const rawEmailProvider = (process.env.EMAIL_PROVIDER || 'simulasi').trim().toLowerCase();
  const providerMode: 'simulasi' | 'smtp' | 'webhook' =
    rawEmailProvider === 'smtp' || rawEmailProvider === 'webhook'
      ? rawEmailProvider
      : 'simulasi';
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const webhookUrl = (process.env.EMAIL_WEBHOOK_URL || '').trim();

  const s3Endpoint = (process.env.S3_ENDPOINT || '').trim().replace(/\/+$/, '');
  const s3Region = (process.env.S3_REGION || 'auto').trim() || 'auto';
  const s3Bucket = (process.env.S3_BUCKET || '').trim();
  const s3AccessKeyId = (process.env.S3_ACCESS_KEY_ID || '').trim();
  const s3SecretAccessKey = (process.env.S3_SECRET_ACCESS_KEY || '').trim();
  const s3PublicBaseUrl = (process.env.S3_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  const s3Configured = Boolean(s3Endpoint && s3Bucket && s3AccessKeyId && s3SecretAccessKey);

  const paymentProvider = (process.env.PAYMENT_PROVIDER || 'manual').trim() || 'manual';
  const paymentWebhookSecret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();

  const vapidPublicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const vapidPrivateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const vapidSubject = (process.env.VAPID_SUBJECT || '').trim();

  return {
    port: Math.max(1, Number(process.env.PORT) || 4000),
    host: (process.env.HOST || '0.0.0.0').trim() || '0.0.0.0',
    nodeEnv,
    appVersion: (process.env.npm_package_version || '1.0.0').trim() || '1.0.0',
    databaseUrl,
    dataDir,
    jwtSecret: envJwtSecret || EPHEMERAL_DEV_SECRET,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
    corsOrigins,
    usingEphemeralJwtSecret: !envJwtSecret,
    email: {
      providerMode,
      fromAddress:
        (process.env.EMAIL_FROM || 'KamOjek Digital <no-reply@kamojek.contoh>').trim(),
      smtpHost,
      smtpPort: Math.max(1, Number(process.env.SMTP_PORT) || 587),
      smtpConfigured: Boolean(smtpHost && smtpUser && smtpPass),
      webhookUrl,
    },
    storage: {
      uploadDir,
      maxUploadBytes: 2 * 1024 * 1024,
      s3Endpoint,
      s3Region,
      s3Bucket,
      s3AccessKeyId,
      s3SecretAccessKey,
      s3PublicBaseUrl,
      s3Configured,
    },
    payment: {
      providerName: paymentProvider,
      webhookSecret: paymentWebhookSecret,
      configured: Boolean(paymentWebhookSecret && paymentProvider !== 'manual'),
    },
    webPush: {
      publicKey: vapidPublicKey,
      privateKey: vapidPrivateKey,
      subject: vapidSubject,
      configured: Boolean(vapidPublicKey && vapidPrivateKey),
    },
    wallet: {
      minDeposit: Math.max(1000, Math.round(Number(process.env.WALLET_MIN_DEPOSIT) || 10000)),
      maxDeposit: 10_000_000,
      minWithdrawal: Math.max(1000, Math.round(Number(process.env.WALLET_MIN_WD) || 20000)),
      maxWithdrawal: 10_000_000,
      withdrawFee: Math.max(0, Math.round(Number(process.env.WALLET_WD_FEE) || 0)),
    },
  };
}

const REDACTED_KEYS = new Set([
  'password',
  'password_hash',
  'passwordhash',
  'confirmpassword',
  'confirm_password',
  'newpassword',
  'new_password',
  'authorization',
  'token',
  'jwt',
  'secret',
  'jwt_secret',
  'database_url',
  'api_key',
  'apikey',
  'smtp_pass',
  'smtp_password',
  'email_api_key',
  's3_secret_access_key',
  'payment_webhook_secret',
  'vapid_private_key',
  'resetcode',
  'reset_code',
  'simulationcode',
]);

export function sanitizeForLog(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sanitizeForLog);

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) {
      out[k] = '[REDACTED]';
    } else if (typeof v === 'object' && v !== null) {
      out[k] = sanitizeForLog(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function logInfo(message: string, meta?: Record<string, unknown>): void {
  const payload = {
    level: 'info',
    time: new Date().toISOString(),
    message,
    ...(meta ? { meta: sanitizeForLog(meta) } : {}),
  };
  console.log(JSON.stringify(payload));
}

export function logError(message: string, meta?: Record<string, unknown>): void {
  const payload = {
    level: 'error',
    time: new Date().toISOString(),
    message,
    ...(meta ? { meta: sanitizeForLog(meta) } : {}),
  };
  console.error(JSON.stringify(payload));
}
