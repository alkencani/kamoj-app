// server/index.ts
import fs4 from "fs";
import http from "http";
import path5 from "path";

// server/app.ts
import crypto5 from "crypto";
import cors from "cors";
import express from "express";
import fs2 from "fs";
import helmet from "helmet";
import multer from "multer";
import path3 from "path";

// server/auth.ts
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
var BCRYPT_ROUNDS = 10;
async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}
async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}
function signAuthToken(payload, config) {
  return jwt.sign(payload, config.jwtSecret, {
    algorithm: "HS256",
    expiresIn: config.jwtExpiresIn
  });
}
function verifyAuthToken(token, config) {
  const decoded = jwt.verify(token, config.jwtSecret, {
    algorithms: ["HS256"]
  });
  if (!decoded?.sub || !decoded?.role) {
    throw new Error("Token tidak valid.");
  }
  return decoded;
}
function requireAuth(config) {
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) {
      res.status(401).json({ error: "Autentikasi diperlukan. Silakan masuk terlebih dahulu." });
      return;
    }
    const token = header.slice("Bearer ".length).trim();
    if (!token) {
      res.status(401).json({ error: "Token tidak ditemukan." });
      return;
    }
    try {
      const decoded = jwt.verify(token, config.jwtSecret, {
        algorithms: ["HS256"]
      });
      if (!decoded?.sub || !decoded?.role) {
        res.status(401).json({ error: "Token tidak valid." });
        return;
      }
      req.auth = decoded;
      next();
    } catch {
      res.status(401).json({ error: "Sesi login telah berakhir atau token tidak valid." });
    }
  };
}
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) {
      res.status(401).json({ error: "Autentikasi diperlukan." });
      return;
    }
    if (!roles.includes(req.auth.role)) {
      res.status(403).json({ error: "Anda tidak memiliki akses ke fitur ini." });
      return;
    }
    next();
  };
}

// server/config.ts
import crypto from "crypto";
import dotenv from "dotenv";
import path from "path";
dotenv.config();
var EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString("hex");
var DEFAULT_PUBLIC_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://kamoj.web.id",
  "https://www.kamoj.web.id",
  "https://kamoj.firebaseapp.com"
];
function loadConfig() {
  const nodeEnv = process.env.NODE_ENV || "development";
  const rawOrigins = process.env.CORS_ORIGIN || "";
  const corsOrigins = Array.from(
    /* @__PURE__ */ new Set([
      ...DEFAULT_PUBLIC_ORIGINS,
      ...rawOrigins.split(",").map((o) => o.trim().replace(/\/+$/, "")).filter((o) => o.length > 0 && o !== "*")
    ])
  );
  const railwayDomain = (process.env.RAILWAY_PUBLIC_DOMAIN || "").trim();
  if (railwayDomain) {
    const railwayOrigin = (railwayDomain.startsWith("http") ? railwayDomain : `https://${railwayDomain}`).replace(/\/+$/, "");
    if (!corsOrigins.includes(railwayOrigin)) {
      corsOrigins.push(railwayOrigin);
    }
  }
  const rawAppUrl = (process.env.APP_URL || "").trim();
  if (/^https?:\/\//i.test(rawAppUrl)) {
    try {
      const appOrigin = new URL(rawAppUrl).origin;
      if (!corsOrigins.includes(appOrigin)) {
        corsOrigins.push(appOrigin);
      }
    } catch {
    }
  }
  const databaseUrl = (process.env.DATABASE_URL || "").trim();
  const dataDir = path.resolve((process.env.DATA_DIR || ".kamojek-data").trim());
  const uploadDir = path.resolve((process.env.UPLOAD_DIR || ".kamojek-uploads").trim());
  const envJwtSecret = (process.env.JWT_SECRET || "").trim();
  const isProd = nodeEnv === "production";
  if (isProd && envJwtSecret && envJwtSecret.length < 32) {
    throw new Error(
      "JWT_SECRET wajib diisi minimal 32 karakter pada mode production."
    );
  }
  if (isProd && databaseUrl && envJwtSecret.length < 32) {
    throw new Error(
      "JWT_SECRET wajib diisi minimal 32 karakter saat DATABASE_URL aktif pada mode production."
    );
  }
  const rawEmailProvider = (process.env.EMAIL_PROVIDER || "simulasi").trim().toLowerCase();
  const providerMode = rawEmailProvider === "smtp" || rawEmailProvider === "webhook" ? rawEmailProvider : "simulasi";
  const smtpHost = (process.env.SMTP_HOST || "").trim();
  const smtpUser = (process.env.SMTP_USER || "").trim();
  const smtpPass = (process.env.SMTP_PASS || "").trim();
  const webhookUrl = (process.env.EMAIL_WEBHOOK_URL || "").trim();
  const s3Endpoint = (process.env.S3_ENDPOINT || "").trim().replace(/\/+$/, "");
  const s3Region = (process.env.S3_REGION || "auto").trim() || "auto";
  const s3Bucket = (process.env.S3_BUCKET || "").trim();
  const s3AccessKeyId = (process.env.S3_ACCESS_KEY_ID || "").trim();
  const s3SecretAccessKey = (process.env.S3_SECRET_ACCESS_KEY || "").trim();
  const s3PublicBaseUrl = (process.env.S3_PUBLIC_BASE_URL || "").trim().replace(/\/+$/, "");
  const s3Configured = Boolean(s3Endpoint && s3Bucket && s3AccessKeyId && s3SecretAccessKey);
  const paymentProvider = (process.env.PAYMENT_PROVIDER || "manual").trim() || "manual";
  const paymentWebhookSecret = (process.env.PAYMENT_WEBHOOK_SECRET || "").trim();
  const vapidPublicKey = (process.env.VAPID_PUBLIC_KEY || "").trim();
  const vapidPrivateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
  const vapidSubject = (process.env.VAPID_SUBJECT || "").trim();
  return {
    port: Math.max(1, Number(process.env.PORT) || 4e3),
    host: (process.env.HOST || "0.0.0.0").trim() || "0.0.0.0",
    nodeEnv,
    appVersion: (process.env.npm_package_version || "1.0.0").trim() || "1.0.0",
    databaseUrl,
    dataDir,
    jwtSecret: envJwtSecret || EPHEMERAL_DEV_SECRET,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || "12h",
    corsOrigins,
    usingEphemeralJwtSecret: !envJwtSecret,
    email: {
      providerMode,
      fromAddress: (process.env.EMAIL_FROM || "KamOjek Digital <no-reply@kamojek.contoh>").trim(),
      smtpHost,
      smtpPort: Math.max(1, Number(process.env.SMTP_PORT) || 587),
      smtpConfigured: Boolean(smtpHost && smtpUser && smtpPass),
      webhookUrl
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
      s3Configured
    },
    payment: {
      providerName: paymentProvider,
      webhookSecret: paymentWebhookSecret,
      configured: Boolean(paymentWebhookSecret && paymentProvider !== "manual")
    },
    webPush: {
      publicKey: vapidPublicKey,
      privateKey: vapidPrivateKey,
      subject: vapidSubject,
      configured: Boolean(vapidPublicKey && vapidPrivateKey)
    },
    wallet: {
      minDeposit: Math.max(1e3, Math.round(Number(process.env.WALLET_MIN_DEPOSIT) || 1e4)),
      maxDeposit: 1e7,
      minWithdrawal: Math.max(1e3, Math.round(Number(process.env.WALLET_MIN_WD) || 2e4)),
      maxWithdrawal: 1e7,
      withdrawFee: Math.max(0, Math.round(Number(process.env.WALLET_WD_FEE) || 0))
    }
  };
}
var REDACTED_KEYS = /* @__PURE__ */ new Set([
  "password",
  "password_hash",
  "passwordhash",
  "confirmpassword",
  "confirm_password",
  "newpassword",
  "new_password",
  "authorization",
  "token",
  "jwt",
  "secret",
  "jwt_secret",
  "database_url",
  "api_key",
  "apikey",
  "smtp_pass",
  "smtp_password",
  "email_api_key",
  "s3_secret_access_key",
  "payment_webhook_secret",
  "vapid_private_key",
  "resetcode",
  "reset_code",
  "simulationcode"
]);
function sanitizeForLog(value) {
  if (value === null || value === void 0) return value;
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(sanitizeForLog);
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) {
      out[k] = "[REDACTED]";
    } else if (typeof v === "object" && v !== null) {
      out[k] = sanitizeForLog(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}
function logInfo(message, meta) {
  const payload = {
    level: "info",
    time: (/* @__PURE__ */ new Date()).toISOString(),
    message,
    ...meta ? { meta: sanitizeForLog(meta) } : {}
  };
  console.log(JSON.stringify(payload));
}
function logError(message, meta) {
  const payload = {
    level: "error",
    time: (/* @__PURE__ */ new Date()).toISOString(),
    message,
    ...meta ? { meta: sanitizeForLog(meta) } : {}
  };
  console.error(JSON.stringify(payload));
}

// server/domain.ts
import crypto2 from "crypto";
var ALLOWED_STATUS_TRANSITIONS = {
  baru: ["diterima", "dibatalkan"],
  diterima: ["menuju_jemput", "berjalan", "dibatalkan"],
  menuju_jemput: ["berjalan", "dibatalkan"],
  berjalan: ["selesai", "dibatalkan"],
  selesai: [],
  dibatalkan: []
};
function canTransitionStatus(from, to) {
  if (from === to) return false;
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}
function canRoleTransitionStatus(role, from, to, serviceType) {
  if (!canTransitionStatus(from, to)) {
    return {
      allowed: false,
      reason: `Transisi status dari "${from}" ke "${to}" tidak valid.`
    };
  }
  if (role === "admin") {
    return { allowed: true };
  }
  if (role === "customer") {
    if (to === "dibatalkan" && (from === "baru" || from === "diterima")) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: "Customer hanya dapat membatalkan pesanan saat status baru atau diterima."
    };
  }
  if (serviceType === "desain" || serviceType === "jasa" || serviceType === "ebook" || serviceType === "video" || serviceType === "jasa_video") {
    return {
      allowed: false,
      reason: "Pesanan produk/jasa digital hanya dapat diproses oleh admin."
    };
  }
  if (to === "dibatalkan" && from !== "selesai") {
    return { allowed: true };
  }
  if (to === "menuju_jemput" || to === "berjalan" || to === "selesai") {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: "Peran driver tidak diizinkan melakukan perubahan status ini."
  };
}
function sanitizePlainText(input) {
  return input.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
}
function generateOrderCode(serviceType) {
  const prefixMap = {
    motor: "KMM",
    mobil: "KMC",
    kurir: "KMK",
    food: "KMF",
    desain: "KMD",
    jasa: "KMJ",
    ebook: "KME",
    video: "KMV",
    jasa_video: "KMJV"
  };
  const rand = crypto2.randomBytes(3).toString("hex").toUpperCase();
  return `${prefixMap[serviceType]}-${rand}`;
}
function haversineKm(a, b) {
  const R = 6371;
  const toRad = (deg) => deg * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
function calculateRideFareFromTariff(tariff, distanceKm, extraAmount = 0) {
  const safeDistance = Math.max(0.5, Number(distanceKm.toFixed(2)));
  const raw = tariff.base_fare + safeDistance * tariff.per_km_rate + Math.max(0, extraAmount);
  const rounded = Math.round(raw / 100) * 100;
  const subtotal = Math.max(tariff.min_fare, rounded);
  const serviceFee = Math.max(0, Number(tariff.service_fee || 0));
  return {
    distanceKm: safeDistance,
    subtotal,
    serviceFee,
    totalBeforeDiscount: subtotal + serviceFee
  };
}
function calculateDiscount(baseAmount, discountPercent, maxDiscount) {
  if (baseAmount <= 0 || discountPercent <= 0) return 0;
  const raw = Math.round(baseAmount * discountPercent / 100);
  if (maxDiscount !== null && maxDiscount >= 0) {
    return Math.min(raw, Math.round(maxDiscount), baseAmount);
  }
  return Math.min(raw, baseAmount);
}

// server/rateLimit.ts
function createRateLimiter(options) {
  const buckets = /* @__PURE__ */ new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const cutoff = now - options.windowMs;
    const entry = buckets.get(key) || { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);
    if (entry.timestamps.length >= options.maxRequests) {
      res.status(429).json({ error: options.message });
      return;
    }
    entry.timestamps.push(now);
    buckets.set(key, entry);
    if (buckets.size > 5e3) {
      for (const [k, v] of buckets.entries()) {
        if (v.timestamps.every((t) => t <= cutoff)) {
          buckets.delete(k);
        }
      }
    }
    next();
  };
}

// server/sse.ts
var OrderEventHub = class {
  constructor() {
    this.channels = /* @__PURE__ */ new Map();
    this.listeners = /* @__PURE__ */ new Set();
  }
  onBroadcast(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  subscribe(orderId, res) {
    return this.subscribeKey(`order:${orderId}`, res);
  }
  subscribeUser(userId, res) {
    return this.subscribeKey(`user:${userId}`, res);
  }
  subscribeKey(channelKey, res) {
    let set = this.channels.get(channelKey);
    if (!set) {
      set = /* @__PURE__ */ new Set();
      this.channels.set(channelKey, set);
    }
    set.add(res);
    return () => {
      const current = this.channels.get(channelKey);
      if (!current) return;
      current.delete(res);
      if (current.size === 0) {
        this.channels.delete(channelKey);
      }
    };
  }
  publish(orderId, event, data) {
    this.publishKey(`order:${orderId}`, event, data);
  }
  publishToUser(userId, event, data) {
    this.publishKey(`user:${userId}`, event, data);
  }
  publishKey(channelKey, event, data) {
    const clients = this.channels.get(channelKey);
    if (clients && clients.size > 0) {
      const payload = `event: ${event}
data: ${JSON.stringify(data)}

`;
      for (const res of clients) {
        try {
          res.write(payload);
        } catch {
          clients.delete(res);
        }
      }
    }
    for (const listener of this.listeners) {
      try {
        listener(channelKey, event, data);
      } catch {
      }
    }
  }
};

// server/storage.ts
import crypto3 from "crypto";
import fs from "fs";
import path2 from "path";
var ALLOWED_IMAGE_MIME = /* @__PURE__ */ new Set(["image/jpeg", "image/png", "image/webp"]);
var MIME_EXT_MAP = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};
function detectVerifiedImageMime(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 255 && buf[1] === 216 && buf[2] === 255) {
    return "image/jpeg";
  }
  if (buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71 && buf[4] === 13 && buf[5] === 10 && buf[6] === 26 && buf[7] === 10) {
    return "image/png";
  }
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  return null;
}
function validateUploadBuffer(buf, declaredMime, maxBytes) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    return { ok: false, error: "File upload kosong." };
  }
  if (buf.length > maxBytes) {
    return { ok: false, error: `Ukuran file melebihi batas maksimal ${Math.round(maxBytes / (1024 * 1024))} MB.` };
  }
  const normalizedMime = declaredMime.toLowerCase().trim();
  if (normalizedMime && !ALLOWED_IMAGE_MIME.has(normalizedMime)) {
    return { ok: false, error: "Format file tidak didukung. Gunakan JPG, PNG, atau WebP." };
  }
  const detected = detectVerifiedImageMime(buf);
  if (!detected) {
    return { ok: false, error: "Isi file bukan gambar JPG, PNG, atau WebP yang valid." };
  }
  return {
    ok: true,
    mime: detected,
    ext: MIME_EXT_MAP[detected]
  };
}
function hmacSha256(key, data) {
  return crypto3.createHmac("sha256", key).update(data).digest();
}
function sha256Hex(data) {
  return crypto3.createHash("sha256").update(data).digest("hex");
}
async function uploadToS3Compatible(storage, key, body, contentType) {
  const endpointUrl = new URL(storage.s3Endpoint);
  const now = /* @__PURE__ */ new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = storage.s3Region || "auto";
  const service = "s3";
  const payloadHash = sha256Hex(body);
  const objectPath = `${endpointUrl.pathname.replace(/\/+$/, "")}/${storage.s3Bucket}/${key}`;
  const targetUrl = `${endpointUrl.origin}${objectPath}`;
  const host = endpointUrl.host;
  const canonicalHeaders = `content-type:${contentType}
host:${host}
x-amz-content-sha256:${payloadHash}
x-amz-date:${amzDate}
`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [
    "PUT",
    objectPath,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash
  ].join("\n");
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest)
  ].join("\n");
  const kDate = hmacSha256(`AWS4${storage.s3SecretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto3.createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  const authorization = `AWS4-HMAC-SHA256 Credential=${storage.s3AccessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const res = await fetch(targetUrl, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: authorization
    },
    body: new Uint8Array(body)
  });
  if (!res.ok) {
    throw new Error(`Upload ke S3 storage gagal (${res.status}).`);
  }
  return storage.s3PublicBaseUrl ? `${storage.s3PublicBaseUrl}/${key}` : targetUrl;
}
async function storeUploadedImage(params) {
  const checked = validateUploadBuffer(
    params.buffer,
    params.mimeType,
    params.storage.maxUploadBytes
  );
  if (!checked.ok) {
    throw new Error(checked.error);
  }
  const baseName = path2.basename(params.originalName || "upload").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 64);
  const safeId = crypto3.randomUUID();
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
      storageDriver: "s3",
      storageKey: s3Key,
      publicUrl,
      verifiedMime: checked.mime,
      sizeBytes: params.buffer.length,
      cleanFileName: baseName || safeFile
    };
  }
  const uploadBaseDir = path2.resolve(params.storage.uploadDir);
  fs.mkdirSync(uploadBaseDir, { recursive: true });
  const targetPath = path2.resolve(uploadBaseDir, safeFile);
  if (!targetPath.startsWith(uploadBaseDir + path2.sep)) {
    throw new Error("Lokasi penyimpanan upload tidak valid.");
  }
  fs.writeFileSync(targetPath, params.buffer);
  return {
    storageDriver: "local",
    storageKey: safeFile,
    publicUrl: `/uploads/${safeFile}`,
    verifiedMime: checked.mime,
    sizeBytes: params.buffer.length,
    cleanFileName: baseName || safeFile
  };
}

// server/types.ts
var PRIMARY_SUPER_ADMIN_EMAIL = "alkencanistore@gmail.com";
function toPublicUser(u) {
  return {
    id: u.id,
    email: u.email,
    phone: u.phone,
    full_name: u.full_name,
    avatar_url: u.avatar_url ?? null,
    role: u.role,
    admin_role: u.role === "admin" ? u.admin_role || "Admin Operasional" : null,
    is_active: u.is_active,
    created_at: u.created_at
  };
}
function toPublicAdminUser(u) {
  const isPrimary = u.email.toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL;
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: "admin",
    admin_role: isPrimary ? "Super Admin" : u.admin_role || "Admin Operasional",
    is_active: u.is_active,
    created_at: u.created_at,
    is_primary_super_admin: isPrimary
  };
}

// server/emailDelivery.ts
import crypto4 from "crypto";
function getEmailIntegrationStatus(config) {
  const emailCfg = config.email;
  if (!emailCfg) {
    return {
      providerMode: "simulasi",
      configured: false,
      simulationActive: true,
      fromAddress: "KamOjek Digital <no-reply@kamojek.contoh>",
      message: "Endpoint email siap dalam mode simulasi (belum ada kredensial SMTP/webhook)."
    };
  }
  const configured = emailCfg.providerMode === "smtp" && emailCfg.smtpConfigured || emailCfg.providerMode === "webhook" && Boolean(emailCfg.webhookUrl);
  return {
    providerMode: emailCfg.providerMode,
    configured,
    simulationActive: !configured || emailCfg.providerMode === "simulasi",
    fromAddress: emailCfg.fromAddress,
    message: configured ? `Integrasi email (${emailCfg.providerMode}) siap digunakan di server.` : "Endpoint email aktif dalam mode simulasi (isi env SMTP/EMAIL_WEBHOOK_URL di server untuk pengiriman nyata)."
  };
}
async function dispatchDigitalEmailDelivery(input, config) {
  const sentAt = (/* @__PURE__ */ new Date()).toISOString();
  const deliveryId = `DLV-${crypto4.randomBytes(4).toString("hex").toUpperCase()}`;
  const statusInfo = getEmailIntegrationStatus(config);
  if (config.email?.providerMode === "webhook" && config.email.webhookUrl && /^https?:\/\//i.test(config.email.webhookUrl)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5e3);
    try {
      const res = await fetch(config.email.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryId,
          from: statusInfo.fromAddress,
          to: input.recipientEmail,
          subject: `[KamOjek Digital] File ${input.productTitle} (${input.orderId})`,
          orderId: input.orderId,
          productKind: input.productKind,
          productTitle: input.productTitle,
          fileName: input.fileName,
          paymentReference: input.paymentReference || null,
          sentAt
        }),
        signal: controller.signal
      });
      if (res.ok) {
        return {
          deliveryId,
          orderId: input.orderId,
          productKind: input.productKind,
          productTitle: input.productTitle,
          recipientEmail: input.recipientEmail,
          fileName: input.fileName,
          status: "terjadwal_provider",
          mode: "webhook",
          isSimulation: false,
          sentAt,
          message: "Permintaan pengiriman email diteruskan ke webhook email terkonfigurasi."
        };
      }
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    deliveryId,
    orderId: input.orderId,
    productKind: input.productKind,
    productTitle: input.productTitle,
    recipientEmail: input.recipientEmail,
    fileName: input.fileName,
    status: "terkirim_simulasi",
    mode: config.email?.providerMode === "smtp" && config.email.smtpConfigured ? "smtp_ready" : "simulasi",
    isSimulation: true,
    sentAt,
    message: "Simulasi: permintaan pengiriman file ke email diterima backend. Hubungkan provider SMTP/API di environment server untuk mengirim email nyata."
  };
}

// server/validation.ts
import { z } from "zod";
var latSchema = z.number({ message: "Latitude harus berupa angka." }).finite("Latitude tidak valid.").min(-11.5, "Latitude berada di luar wilayah Indonesia.").max(6.5, "Latitude berada di luar wilayah Indonesia.");
var lngSchema = z.number({ message: "Longitude harus berupa angka." }).finite("Longitude tidak valid.").min(94.5, "Longitude berada di luar wilayah Indonesia.").max(141.5, "Longitude berada di luar wilayah Indonesia.");
var uuidSchema = z.string().uuid("Format ID tidak valid.");
var safeString = (min, max, label) => z.string({ message: `${label} wajib diisi.` }).transform((v) => sanitizePlainText(v)).refine((v) => v.length >= min, `${label} minimal ${min} karakter.`).refine((v) => v.length <= max, `${label} maksimal ${max} karakter.`);
var optionalSafeString = (max) => z.string().transform((v) => sanitizePlainText(v)).refine((v) => v.length <= max, `Teks maksimal ${max} karakter.`).optional();
var safeAssetUrlSchema = z.string().trim().max(512, "URL terlalu panjang.").refine(
  (v) => v.startsWith("/uploads/") || /^https:\/\//i.test(v),
  "URL file harus berasal dari /uploads/ atau HTTPS yang valid."
);
var registerSchema = z.object({
  email: z.string().trim().toLowerCase().email("Format email tidak valid.").max(120),
  password: z.string().min(8, "Password minimal 8 karakter.").max(100, "Password maksimal 100 karakter."),
  fullName: safeString(2, 80, "Nama lengkap"),
  phone: optionalSafeString(24),
  role: z.enum(["customer", "driver"]).default("customer"),
  // Required when role === 'driver'
  vehicleType: z.enum(["motor", "mobil", "kurir"]).optional(),
  vehicleModel: optionalSafeString(60),
  plateNumber: optionalSafeString(20),
  city: optionalSafeString(60)
}).superRefine((data, ctx) => {
  if (data.role === "driver") {
    if (!data.vehicleType) {
      ctx.addIssue({
        code: "custom",
        path: ["vehicleType"],
        message: "Jenis kendaraan (motor, mobil, atau kurir) wajib diisi untuk driver."
      });
    }
    if (!data.vehicleModel) {
      ctx.addIssue({
        code: "custom",
        path: ["vehicleModel"],
        message: "Model kendaraan wajib diisi untuk driver."
      });
    }
    if (!data.plateNumber) {
      ctx.addIssue({
        code: "custom",
        path: ["plateNumber"],
        message: "Nomor plat kendaraan wajib diisi untuk driver."
      });
    }
  }
});
var loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Format email tidak valid.").max(120),
  password: z.string().min(1, "Password wajib diisi.").max(100)
});
var updateProfileSchema = z.object({
  fullName: safeString(2, 80, "Nama lengkap").optional(),
  phone: optionalSafeString(24).nullable().optional(),
  avatarUrl: safeAssetUrlSchema.nullable().optional()
});
var createOrderSchema = z.object({
  serviceType: z.enum([
    "motor",
    "mobil",
    "kurir",
    "food",
    "desain",
    "jasa",
    "ebook",
    "video",
    "jasa_video"
  ]),
  regionCode: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,40}$/, "Kode wilayah tidak valid.").default("default"),
  paymentMethod: z.enum(["tunai", "qris", "saldo", "transfer"]).default("tunai"),
  pickup: z.object({
    name: safeString(1, 120, "Nama titik jemput"),
    address: safeString(1, 220, "Alamat jemput"),
    lat: latSchema,
    lng: lngSchema
  }).optional(),
  destination: z.object({
    name: safeString(1, 120, "Nama tujuan"),
    address: safeString(1, 220, "Alamat tujuan"),
    lat: latSchema,
    lng: lngSchema
  }).optional(),
  productId: z.string().uuid("Format productId tidak valid.").optional(),
  promoCode: z.string().trim().toUpperCase().max(32).optional(),
  foodItems: z.array(
    z.object({
      name: safeString(1, 80, "Nama menu"),
      unitPrice: z.number().finite().min(1e3).max(5e6),
      quantity: z.number().int().min(1).max(50)
    })
  ).max(30).optional(),
  parcelSize: z.enum(["S", "M", "L"]).optional(),
  notes: optionalSafeString(400)
}).superRefine((data, ctx) => {
  const needsRoute = data.serviceType === "motor" || data.serviceType === "mobil" || data.serviceType === "kurir" || data.serviceType === "food";
  if (needsRoute) {
    if (!data.pickup) {
      ctx.addIssue({
        code: "custom",
        path: ["pickup"],
        message: "Titik jemput wajib diisi untuk layanan ini."
      });
    }
    if (!data.destination) {
      ctx.addIssue({
        code: "custom",
        path: ["destination"],
        message: "Titik tujuan wajib diisi untuk layanan ini."
      });
    }
  }
  if (data.serviceType === "desain" || data.serviceType === "jasa" || data.serviceType === "ebook" || data.serviceType === "video" || data.serviceType === "jasa_video") {
    if (!data.productId) {
      ctx.addIssue({
        code: "custom",
        path: ["productId"],
        message: "ID produk wajib diisi untuk pesanan produk/jasa digital."
      });
    }
  }
  if (data.serviceType === "food" && (!data.foodItems || data.foodItems.length === 0)) {
    ctx.addIssue({
      code: "custom",
      path: ["foodItems"],
      message: "Keranjang makanan minimal berisi 1 item."
    });
  }
});
var updateOrderStatusSchema = z.object({
  status: z.enum([
    "baru",
    "diterima",
    "menuju_jemput",
    "berjalan",
    "selesai",
    "dibatalkan"
  ]),
  note: optionalSafeString(250)
});
var driverStatusSchema = z.object({
  status: z.enum(["online", "offline", "sibuk"]),
  lat: latSchema.optional(),
  lng: lngSchema.optional(),
  city: optionalSafeString(60)
});
var driverLocationSchema = z.object({
  lat: latSchema,
  lng: lngSchema,
  city: optionalSafeString(60)
});
function normalizeIndonesiaPhone(raw) {
  const cleaned = raw.replace(/[\s().-]/g, "");
  if (cleaned.startsWith("+62")) return `0${cleaned.slice(3)}`;
  if (cleaned.startsWith("62")) return `0${cleaned.slice(2)}`;
  return cleaned;
}
var indonesiaPhoneSchema = z.string({ message: "Nomor HP wajib diisi." }).transform((v) => normalizeIndonesiaPhone(sanitizePlainText(v))).refine(
  (v) => /^08[1-9][0-9]{7,11}$/.test(v),
  "Nomor HP wajib format Indonesia yang valid (mis. 081234567890 atau +6281234567890)."
);
var strongPasswordSchema = z.string({ message: "Kata sandi wajib diisi." }).min(8, "Kata sandi minimal 8 karakter.").max(100, "Kata sandi maksimal 100 karakter.").refine((v) => /[A-Z]/.test(v), "Kata sandi harus mengandung minimal 1 huruf besar.").refine((v) => /[a-z]/.test(v), "Kata sandi harus mengandung minimal 1 huruf kecil.").refine((v) => /[0-9]/.test(v), "Kata sandi harus mengandung minimal 1 angka.");
var forgotPasswordSchema = z.object({
  email: z.string({ message: "Email wajib diisi." }).trim().toLowerCase().email("Format email tidak valid.").max(120)
});
var resetPasswordSchema = z.object({
  email: z.string({ message: "Email wajib diisi." }).trim().toLowerCase().email("Format email tidak valid.").max(120),
  code: z.string({ message: "Kode reset wajib diisi." }).trim().min(6, "Kode reset minimal 6 karakter.").max(64),
  newPassword: strongPasswordSchema,
  confirmPassword: z.string({ message: "Konfirmasi kata sandi wajib diisi." })
}).refine((data) => data.newPassword === data.confirmPassword, {
  path: ["confirmPassword"],
  message: "Konfirmasi kata sandi tidak cocok."
});
var SAMPLE_DOC_PATTERN = /(?:contoh|simulasi|dummy|placeholder|sample)/i;
var driverDocumentUrlSchema = z.string().trim().max(512, "URL terlalu panjang.").refine(
  (v) => /^\/uploads\/driver_doc-[a-z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i.test(v) || /^https:\/\/.+\.(?:jpg|jpeg|png|webp)(?:\?.*)?$/i.test(v) && !SAMPLE_DOC_PATTERN.test(v),
  "Dokumen wajib diupload sebagai foto asli JPG, PNG, atau WebP."
).refine(
  (v) => !v.startsWith("data:") && !/\.svg(?:\?|$)/i.test(v) && !SAMPLE_DOC_PATTERN.test(v),
  "Gambar contoh atau placeholder tidak diizinkan. Upload foto asli dari perangkat."
);
var driverDocumentMetaSchema = z.object({
  url: driverDocumentUrlSchema,
  fileName: safeString(1, 140, "Nama file").refine((v) => !/\.svg$/i.test(v), "File SVG tidak diizinkan. Gunakan foto JPG, PNG, atau WebP.").refine(
    (v) => !SAMPLE_DOC_PATTERN.test(v),
    "File contoh/simulasi tidak diizinkan. Upload foto asli dari perangkat."
  ),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"], {
    message: "Format dokumen wajib JPG, PNG, atau WebP."
  }),
  sizeBytes: z.number({ message: "Ukuran file dokumen tidak valid." }).int().min(1, "File dokumen tidak boleh kosong.").max(2 * 1024 * 1024, "Ukuran file dokumen maksimal 2 MB.")
});
var driverApplicationSchema = z.object({
  fullName: safeString(2, 80, "Nama lengkap"),
  nik: z.string().transform((v) => v.replace(/\D/g, "")).refine((v) => v.length === 16, "NIK harus 16 digit angka."),
  phone: indonesiaPhoneSchema,
  email: z.string({ message: "Email wajib diisi." }).trim().toLowerCase().email("Format email tidak valid.").max(120),
  password: strongPasswordSchema,
  confirmPassword: z.string({ message: "Konfirmasi kata sandi wajib diisi." }),
  city: safeString(2, 60, "Kota"),
  address: safeString(4, 240, "Alamat"),
  serviceType: z.enum(["motor", "mobil", "kurir"]),
  vehicleModel: safeString(2, 80, "Model kendaraan"),
  vehicleYear: z.string().regex(/^(199\d|20[0-2]\d)$/, "Tahun kendaraan tidak valid."),
  vehicleColor: safeString(2, 40, "Warna kendaraan"),
  plateNumber: safeString(3, 20, "Nomor plat"),
  documents: z.object({
    fotoDiri: driverDocumentMetaSchema,
    ktp: driverDocumentMetaSchema,
    sim: driverDocumentMetaSchema,
    stnk: driverDocumentMetaSchema,
    skck: driverDocumentMetaSchema
  })
}).refine((data) => data.password === data.confirmPassword, {
  path: ["confirmPassword"],
  message: "Konfirmasi kata sandi tidak cocok."
});
var reviewDriverApplicationSchema = z.object({
  status: z.enum(["disetujui", "ditolak"]),
  adminNote: optionalSafeString(300)
});
var chatMessageSchema = z.object({
  body: safeString(1, 1e3, "Pesan chat")
});
var orderRatingSchema = z.object({
  rating: z.number().int().min(1).max(5),
  tags: z.array(safeString(1, 30, "Tag")).max(6).default([]),
  comment: optionalSafeString(400).default("")
});
var upsertProductSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,80}$/, "Slug hanya boleh huruf kecil, angka, dan tanda hubung.").optional(),
  productType: z.enum(["desain", "jasa", "ebook", "food", "kurir", "video", "jasa_video"]),
  category: safeString(2, 40, "Kategori"),
  title: safeString(3, 120, "Judul"),
  description: optionalSafeString(600).default(""),
  price: z.number().finite().min(0, "Harga minimal Rp0.").max(1e8),
  priceMax: z.number().finite().min(0).max(1e8).nullable().optional(),
  fileFormat: optionalSafeString(60),
  pageCount: z.number().int().min(1).max(5e3).nullable().optional(),
  estimatedDays: optionalSafeString(40),
  imageUrl: safeAssetUrlSchema.nullable().optional(),
  stock: z.number().int().min(0).max(1e5).nullable().optional(),
  isSample: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true)
});
var upsertPromoSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,32}$/, "Kode promo harus 3-32 karakter huruf besar/angka."),
  title: safeString(3, 120, "Judul promo"),
  discountPercent: z.number().finite().min(0).max(100),
  maxDiscount: z.number().finite().min(0).max(1e7).nullable().optional(),
  minOrderAmount: z.number().finite().min(0).max(1e8).default(0),
  serviceScope: z.enum([
    "semua",
    "motor",
    "mobil",
    "kurir",
    "food",
    "desain",
    "jasa",
    "ebook",
    "video",
    "jasa_video"
  ]).default("semua"),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal berlaku harus YYYY-MM-DD."),
  maxQuota: z.number().int().min(1).max(1e6).nullable().optional(),
  isActive: z.boolean().optional().default(true)
});
var validatePromoSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(32),
  serviceType: z.enum([
    "motor",
    "mobil",
    "kurir",
    "food",
    "desain",
    "jasa",
    "ebook",
    "video",
    "jasa_video"
  ]),
  subtotal: z.number().finite().min(0).max(1e8)
});
var tariffEstimateSchema = z.object({
  regionCode: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,40}$/, "Kode wilayah tidak valid.").default("default"),
  serviceType: z.enum(["motor", "mobil", "kurir", "food"]),
  pickup: z.object({ lat: latSchema, lng: lngSchema }),
  destination: z.object({ lat: latSchema, lng: lngSchema }),
  parcelSize: z.enum(["S", "M", "L"]).optional(),
  promoCode: z.string().trim().toUpperCase().max(32).optional()
});
var upsertTariffSchema = z.object({
  regionCode: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,40}$/, "Kode wilayah tidak valid."),
  regionName: safeString(2, 80, "Nama wilayah"),
  serviceType: z.enum(["motor", "mobil", "kurir", "food"]),
  baseFare: z.number().finite().min(0).max(5e6),
  perKmRate: z.number().finite().min(0).max(5e5),
  minFare: z.number().finite().min(0).max(5e6),
  serviceFee: z.number().finite().min(0).max(5e5).default(0),
  isActive: z.boolean().optional().default(true)
});
var adminDriverUpdateSchema = z.object({
  status: z.enum(["online", "offline", "sibuk"]).optional(),
  verifiedByAdmin: z.boolean().optional(),
  isActive: z.boolean().optional(),
  city: optionalSafeString(60),
  vehicleModel: optionalSafeString(60)
});
var adminUserUpdateSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(["customer", "driver", "admin"]).optional(),
  fullName: safeString(2, 80, "Nama lengkap").optional()
});
var ADMIN_ROLE_OPTIONS = [
  "Super Admin",
  "Admin Operasional",
  "Admin Keuangan",
  "Admin Support"
];
var createAdminSchema = z.object({
  fullName: safeString(2, 80, "Nama admin"),
  email: z.string().trim().toLowerCase().email("Format email admin tidak valid.").max(120),
  password: z.string({ message: "Kata sandi wajib diisi." }).min(8, "Kata sandi minimal 8 karakter.").max(100, "Kata sandi maksimal 100 karakter."),
  adminRole: z.enum(ADMIN_ROLE_OPTIONS, { message: "Peran admin tidak valid." })
});
var updateAdminSchema = z.object({
  adminRole: z.enum(ADMIN_ROLE_OPTIONS, { message: "Peran admin tidak valid." }).optional(),
  isActive: z.boolean().optional()
}).refine((value) => value.adminRole !== void 0 || value.isActive !== void 0, {
  message: "Minimal satu perubahan (peran atau status aktif) harus dikirim."
});
var cartAddItemSchema = z.object({
  productId: z.string().uuid("Format productId tidak valid."),
  quantity: z.number().int().min(1).max(50).default(1),
  variantLabel: optionalSafeString(60),
  notes: optionalSafeString(240)
});
var cartUpdateItemSchema = z.object({
  quantity: z.number().int().min(1).max(50)
});
var cartCheckoutSchema = z.object({
  paymentMethod: z.enum(["tunai", "qris", "saldo", "transfer"]).default("qris"),
  promoCode: z.string().trim().toUpperCase().max(32).optional(),
  regionCode: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,40}$/).default("default"),
  pickup: z.object({
    name: safeString(1, 120, "Nama titik jemput"),
    address: safeString(1, 220, "Alamat jemput"),
    lat: latSchema,
    lng: lngSchema
  }).optional(),
  destination: z.object({
    name: safeString(1, 120, "Nama tujuan"),
    address: safeString(1, 220, "Alamat tujuan"),
    lat: latSchema,
    lng: lngSchema
  }).optional(),
  notes: optionalSafeString(400)
});
var initiatePaymentSchema = z.object({
  method: z.enum(["tunai", "qris", "saldo", "transfer"]).optional()
});
var adminPaymentUpdateSchema = z.object({
  status: z.enum(["menunggu", "dibayar", "gagal", "kedaluwarsa", "refund"]),
  providerReference: optionalSafeString(100)
});
var paymentWebhookSchema = z.object({
  orderId: z.string().uuid().optional(),
  orderCode: optionalSafeString(40),
  transactionStatus: z.enum(["menunggu", "dibayar", "gagal", "kedaluwarsa", "refund", "settlement", "paid", "expire", "failed", "cancel"]),
  provider: optionalSafeString(40),
  providerReference: optionalSafeString(120)
});
var pushSubscribeSchema = z.object({
  endpoint: z.string().trim().url("Endpoint push tidak valid.").max(500),
  keys: z.object({
    p256dh: z.string().trim().min(10).max(300),
    auth: z.string().trim().min(6).max(120)
  })
});
var digitalDeliverySchema = z.object({
  orderId: safeString(2, 64, "Kode pesanan"),
  productKind: z.enum(["jual_desain", "jual_ebook", "jual_video"]),
  productTitle: safeString(2, 160, "Judul produk"),
  recipientEmail: z.string({ message: "Email pembeli wajib diisi." }).trim().toLowerCase().email("Format email pembeli tidak valid.").max(160, "Email pembeli maksimal 160 karakter."),
  fileName: safeString(3, 160, "Nama file"),
  paymentReference: optionalSafeString(80)
});
var createDepositSchema = z.object({
  amount: z.number({ message: "Nominal deposit harus berupa angka." }).int("Nominal deposit harus bilangan bulat (Rupiah).").min(1e3, "Nominal deposit tidak valid.").max(1e7, "Nominal deposit maksimal Rp10.000.000."),
  method: z.enum(["qris", "transfer", "ewallet", "gateway"]).default("qris"),
  note: optionalSafeString(200)
});
var confirmDepositSchema = z.object({
  status: z.enum(["dibayar", "gagal", "kedaluwarsa"]),
  providerReference: optionalSafeString(120),
  note: optionalSafeString(240)
});
var walletDepositWebhookSchema = z.object({
  depositId: z.string().uuid().optional(),
  referenceCode: optionalSafeString(40),
  transactionStatus: z.enum([
    "menunggu",
    "dibayar",
    "gagal",
    "kedaluwarsa",
    "settlement",
    "paid",
    "expire",
    "failed",
    "cancel"
  ]),
  provider: optionalSafeString(40),
  providerReference: optionalSafeString(120)
});
var createWithdrawalSchema = z.object({
  amount: z.number({ message: "Nominal penarikan harus berupa angka." }).int("Nominal penarikan harus bilangan bulat (Rupiah).").min(1e3, "Nominal penarikan tidak valid.").max(1e7, "Nominal penarikan maksimal Rp10.000.000."),
  destinationType: z.enum(["bank", "ewallet"]),
  destinationChannel: safeString(2, 40, "Nama bank / e-wallet"),
  destinationAccount: safeString(5, 40, "Nomor rekening / e-wallet").refine(
    (v) => /^[0-9+\-\s]{5,40}$/.test(v),
    "Nomor rekening / e-wallet hanya boleh berisi angka."
  ),
  destinationName: safeString(2, 80, "Nama pemilik rekening / e-wallet"),
  note: optionalSafeString(200)
});
var reviewWithdrawalSchema = z.object({
  status: z.enum(["disetujui", "ditolak", "dibayar"]),
  adminNote: optionalSafeString(240),
  proofReference: optionalSafeString(120)
});

// server/app.ts
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
function formatZodError(err) {
  const first = err.issues[0];
  return first?.message || "Input tidak valid.";
}
var PARCEL_EXTRA = {
  S: 0,
  M: 3e3,
  L: 7e3
};
var VALID_PRODUCT_TYPES = /* @__PURE__ */ new Set([
  "desain",
  "jasa",
  "ebook",
  "food",
  "kurir",
  "video",
  "jasa_video"
]);
var STATIC_ASSET_EXT_RE = /\.(?:js|mjs|cjs|css|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|eot|map|json|webmanifest|txt|xml)$/i;
function parseDataUrlPayload(dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  try {
    const buffer = Buffer.from(match[2], "base64");
    return { mimeType: match[1].toLowerCase(), buffer };
  } catch {
    return null;
  }
}
function timingSafeCompare(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto5.timingSafeEqual(bufA, bufB);
}
function createApp({
  config,
  repo,
  storageMode,
  databaseConfigured,
  staticDir,
  hub: injectedHub
}) {
  const app = express();
  const hub = injectedHub || new OrderEventHub();
  const authMiddleware = requireAuth(config);
  const resolvedStaticDir = path3.resolve(staticDir || path3.join(process.cwd(), "dist"));
  const indexHtmlPath = path3.join(resolvedStaticDir, "index.html");
  const hasWebDist = fs2.existsSync(indexHtmlPath);
  const storageConfig = config.storage || {
    uploadDir: path3.resolve(process.cwd(), ".kamojek-uploads"),
    maxUploadBytes: 2 * 1024 * 1024,
    s3Endpoint: "",
    s3Region: "auto",
    s3Bucket: "",
    s3AccessKeyId: "",
    s3SecretAccessKey: "",
    s3PublicBaseUrl: "",
    s3Configured: false
  };
  const uploadMiddleware = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: storageConfig.maxUploadBytes,
      files: 1
    }
  });
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
          imgSrc: ["'self'", "data:", "blob:", "https:"],
          connectSrc: [
            "'self'",
            "ws:",
            "wss:",
            "https://kamoj.web.id",
            "https://www.kamoj.web.id",
            "https://nominatim.openstreetmap.org",
            "https://photon.komoot.io",
            "https://router.project-osrm.org",
            "https://routing.openstreetmap.de",
            "https://overpass-api.de",
            "https://overpass.kumi.systems",
            "https://maps.mail.ru",
            "https://tile.openstreetmap.de",
            "https://*.tile.openstreetmap.fr",
            "https://server.arcgisonline.com",
            "https://services.arcgisonline.com",
            ...config.corsOrigins
          ],
          frameAncestors: [
            "'self'",
            "https://kamoj.web.id",
            "https://www.kamoj.web.id",
            "https://aistudio.google.com",
            "https://*.googleusercontent.com"
          ]
        }
      }
    })
  );
  app.use(
    cors((req, callback) => {
      const origin = req.header("origin");
      const normalizedOrigin = origin ? origin.trim().replace(/\/+$/, "") : "";
      const rawHostHeaders = [
        req.header("x-forwarded-host") || "",
        req.header("host") || ""
      ].join(",").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
      let isSameOrigin = false;
      if (normalizedOrigin && rawHostHeaders.length > 0) {
        try {
          const originUrl = new URL(normalizedOrigin);
          const originHost = originUrl.host.toLowerCase();
          const originHostname = originUrl.hostname.toLowerCase();
          isSameOrigin = rawHostHeaders.some(
            (h) => h === originHost || h === originHostname
          );
        } catch {
          isSameOrigin = false;
        }
      }
      const isPublicReadPath = (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") && !req.path.startsWith("/api/");
      const allowed = !normalizedOrigin || isSameOrigin || isPublicReadPath || config.corsOrigins.includes(normalizedOrigin);
      callback(allowed ? null : new Error("Origin tidak diizinkan oleh CORS."), {
        origin: allowed ? normalizedOrigin || true : false,
        credentials: false,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization", "X-Webhook-Secret", "X-Signature"]
      });
    })
  );
  const largeUploadJsonParser = express.json({ limit: "3mb" });
  app.use((req, res, next) => {
    if (req.path === "/api/uploads" || req.path === "/api/uploads/driver-doc") {
      largeUploadJsonParser(req, res, next);
      return;
    }
    next();
  });
  app.use(express.json({ limit: "512kb" }));
  const authRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1e3,
    maxRequests: 40,
    message: "Terlalu banyak percobaan login/registrasi. Coba lagi beberapa menit lagi."
  });
  const orderRateLimit = createRateLimiter({
    windowMs: 60 * 1e3,
    maxRequests: 25,
    message: "Terlalu banyak permintaan dalam waktu singkat. Coba sebentar lagi."
  });
  const uploadRateLimit = createRateLimiter({
    windowMs: 10 * 60 * 1e3,
    maxRequests: 40,
    message: "Terlalu banyak upload file dalam waktu singkat. Coba sebentar lagi."
  });
  const tryReadOptionalAuth = (req) => {
    const authHeader = req.header("authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return null;
    try {
      return verifyAuthToken(authHeader.slice(7).trim(), config);
    } catch {
      return null;
    }
  };
  const canAccessOrder = (auth, order) => {
    if (auth.role === "admin") return true;
    if (auth.role === "customer" && order.customer_id === auth.sub) return true;
    if (auth.role === "driver" && order.driver_id === auth.sub) return true;
    return false;
  };
  const notifyOrderParticipants = async (order, title, body, kind, excludeUserId) => {
    const targets = [order.customer_id, order.driver_id].filter(
      (id) => Boolean(id && id !== excludeUserId)
    );
    for (const userId of targets) {
      const notif = await repo.createNotification({
        userId,
        title,
        body,
        kind,
        orderId: order.id
      });
      hub.publishToUser(userId, "notification:new", notif);
    }
  };
  const recordAdminAudit = async (req, category, action, detail, targetType, targetId) => {
    if (!req.auth) return;
    await repo.createAuditLog({
      actorUserId: req.auth.sub,
      actorEmail: req.auth.email,
      category,
      action,
      detail,
      targetType: targetType ?? null,
      targetId: targetId ?? null
    });
  };
  app.get("/uploads/:filename", (req, res) => {
    const rawName = String(req.params.filename || "");
    if (!/^[a-z0-9_.-]+$/i.test(rawName)) {
      res.status(400).json({ error: "Nama file tidak valid." });
      return;
    }
    const baseDir = path3.resolve(storageConfig.uploadDir);
    const targetPath = path3.resolve(baseDir, rawName);
    if (!targetPath.startsWith(baseDir + path3.sep) || !fs2.existsSync(targetPath)) {
      res.status(404).json({ error: "File tidak ditemukan." });
      return;
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(targetPath);
  });
  const buildHealthHandler = (strictDbStatus) => asyncHandler(async (_req, res) => {
    const dbNotConfigured = databaseConfigured === false;
    const nowIso2 = (/* @__PURE__ */ new Date()).toISOString();
    const baseMeta = {
      nama: "KamOjek",
      service: "kamojek-api",
      versi: config.appVersion || "1.0.0",
      storageMode,
      storageDriver: storageConfig.s3Configured ? "s3" : "local",
      paymentProvider: config.payment?.providerName || "manual",
      paymentGatewayConfigured: Boolean(config.payment?.configured),
      webPushConfigured: Boolean(config.webPush?.configured),
      realtimeWebSocket: true,
      webAvailable: hasWebDist,
      waktu: nowIso2,
      timestamp: nowIso2
    };
    if (dbNotConfigured) {
      res.status(200).json({
        status: "ok",
        ...baseMeta,
        database: "belum_terhubung",
        databaseConnected: false,
        mode: storageMode === "file" ? "local_file" : "simulasi"
      });
      return;
    }
    const dbOk = await repo.ping();
    const httpStatus = dbOk || !strictDbStatus ? 200 : 503;
    res.status(httpStatus).json({
      status: dbOk ? "ok" : "degraded",
      ...baseMeta,
      database: dbOk ? "terhubung" : "terputus",
      databaseConnected: dbOk,
      mode: storageMode === "postgres" ? "production" : storageMode
    });
  });
  app.get("/health", buildHealthHandler(true));
  app.get("/api/health", buildHealthHandler(true));
  app.get(
    "/api/tariffs",
    asyncHandler(async (req, res) => {
      const region = typeof req.query.region === "string" ? req.query.region : void 0;
      const items = await repo.listTariffs(region);
      res.json({ tariffs: items.filter((t) => t.is_active) });
    })
  );
  app.post(
    "/api/tariffs/estimate",
    asyncHandler(async (req, res) => {
      const parsed = tariffEstimateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const data = parsed.data;
      const tariff = await repo.getTariff(data.regionCode, data.serviceType);
      if (!tariff) {
        res.status(404).json({ error: "Tarif layanan tidak tersedia untuk wilayah ini." });
        return;
      }
      const rawDist = haversineKm(data.pickup, data.destination) * 1.28;
      const parcelExtra = data.serviceType === "kurir" && data.parcelSize ? PARCEL_EXTRA[data.parcelSize] : 0;
      const calc = calculateRideFareFromTariff(tariff, rawDist, parcelExtra);
      let discountAmount = 0;
      let promoApplied = null;
      if (data.promoCode) {
        const promo = await repo.findActivePromoByCode(data.promoCode);
        if (promo && (promo.service_scope === "semua" || promo.service_scope === data.serviceType) && calc.subtotal >= promo.min_order_amount) {
          discountAmount = calculateDiscount(
            calc.subtotal,
            promo.discount_percent,
            promo.max_discount
          );
          promoApplied = promo.code;
        }
      }
      res.json({
        estimate: {
          ...calc,
          discountAmount,
          promoApplied,
          finalTotal: Math.max(0, calc.totalBeforeDiscount - discountAmount),
          tariffRegion: tariff.region_name
        }
      });
    })
  );
  app.get(
    "/api/products",
    asyncHandler(async (req, res) => {
      const rawType = typeof req.query.type === "string" ? req.query.type : void 0;
      const productType = rawType && VALID_PRODUCT_TYPES.has(rawType) ? rawType : void 0;
      const items = await repo.listProducts({ productType, includeInactive: false });
      res.json({ products: items });
    })
  );
  app.get(
    "/api/promos",
    asyncHandler(async (_req, res) => {
      const items = await repo.listPromos({ includeInactive: false });
      res.json({ promos: items });
    })
  );
  app.post(
    "/api/promos/validate",
    asyncHandler(async (req, res) => {
      const parsed = validatePromoSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const promo = await repo.findActivePromoByCode(parsed.data.code);
      if (!promo) {
        res.status(404).json({ error: "Kode promo tidak valid, kedaluwarsa, atau kuota habis." });
        return;
      }
      if (promo.service_scope !== "semua" && promo.service_scope !== parsed.data.serviceType) {
        res.status(400).json({
          error: `Promo ${promo.code} hanya berlaku untuk layanan ${promo.service_scope}.`
        });
        return;
      }
      if (parsed.data.subtotal < promo.min_order_amount) {
        res.status(400).json({
          error: `Minimal transaksi untuk promo ${promo.code} adalah Rp${promo.min_order_amount}.`
        });
        return;
      }
      const discountAmount = calculateDiscount(
        parsed.data.subtotal,
        promo.discount_percent,
        promo.max_discount
      );
      res.json({
        valid: true,
        promo,
        discountAmount
      });
    })
  );
  app.get("/api/digital-delivery/status", (_req, res) => {
    res.json({ ok: true, ...getEmailIntegrationStatus(config) });
  });
  app.post(
    "/api/digital-delivery/send",
    authMiddleware,
    orderRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = digitalDeliverySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const delivery = await dispatchDigitalEmailDelivery(parsed.data, config);
      logInfo("Digital product email delivery processed", {
        orderId: delivery.orderId,
        productKind: delivery.productKind,
        mode: delivery.mode,
        isSimulation: delivery.isSimulation
      });
      res.status(200).json({ ok: true, delivery });
    })
  );
  app.post(
    "/api/auth/register",
    authRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const data = parsed.data;
      const existing = await repo.findUserByEmail(data.email);
      if (existing) {
        res.status(409).json({ error: "Email sudah terdaftar. Silakan masuk." });
        return;
      }
      const passwordHash = await hashPassword(data.password);
      const { user, driverProfile } = await repo.createUser({
        email: data.email,
        phone: data.phone,
        fullName: data.fullName,
        passwordHash,
        role: data.role,
        driverProfile: data.role === "driver" && data.vehicleType && data.vehicleModel && data.plateNumber ? {
          vehicleType: data.vehicleType,
          vehicleModel: data.vehicleModel,
          plateNumber: data.plateNumber,
          city: data.city || "Jakarta"
        } : void 0
      });
      const token = signAuthToken(
        { sub: user.id, role: user.role, email: user.email },
        config
      );
      logInfo("User registered", { userId: user.id, role: user.role });
      res.status(201).json({
        token,
        user: toPublicUser(user),
        driverProfile: driverProfile || null
      });
    })
  );
  app.post(
    "/api/auth/login",
    authRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const user = await repo.findUserByEmail(parsed.data.email);
      if (!user || !user.is_active) {
        res.status(401).json({ error: "Email atau password salah." });
        return;
      }
      const valid = await verifyPassword(parsed.data.password, user.password_hash);
      if (!valid) {
        res.status(401).json({ error: "Email atau password salah." });
        return;
      }
      let driverProfile = null;
      if (user.role === "driver") {
        driverProfile = await repo.getDriverProfile(user.id);
        const applications = await repo.listDriverApplications({ userId: user.id });
        const latestApp = applications[0];
        if (!driverProfile?.verified_by_admin || latestApp && latestApp.status !== "disetujui") {
          const message = latestApp?.status === "ditolak" ? `Pendaftaran Driver/Kurir Anda ditolak Admin${latestApp.admin_note ? `: ${latestApp.admin_note}` : "."}` : "Akun Driver/Kurir Anda masih menunggu verifikasi Admin. Anda dapat masuk setelah disetujui.";
          res.status(403).json({
            error: message,
            verificationStatus: latestApp?.status || "menunggu"
          });
          return;
        }
      }
      const token = signAuthToken(
        {
          sub: user.id,
          role: user.role,
          email: user.email,
          driverType: driverProfile?.vehicle_type || null,
          verifiedByAdmin: driverProfile ? Boolean(driverProfile.verified_by_admin) : void 0
        },
        config
      );
      res.json({
        token,
        user: toPublicUser(user),
        driverProfile
      });
    })
  );
  app.post(
    "/api/admin/login",
    authRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const user = await repo.findUserByEmail(parsed.data.email);
      if (!user || user.role !== "admin" || !user.is_active) {
        res.status(401).json({ error: "Email atau password admin salah." });
        return;
      }
      if (!await verifyPassword(parsed.data.password, user.password_hash)) {
        res.status(401).json({ error: "Email atau password admin salah." });
        return;
      }
      const token = signAuthToken(
        { sub: user.id, role: "admin", email: user.email },
        config
      );
      res.json({ token, user: toPublicAdminUser(user) });
    })
  );
  app.post(
    "/api/auth/forgot-password",
    authRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = forgotPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const email = parsed.data.email;
      const user = await repo.findUserByEmail(email);
      const emailStatus = getEmailIntegrationStatus(config);
      if (user && user.is_active) {
        const rawCode = crypto5.randomBytes(4).toString("hex").slice(0, 6).toUpperCase();
        const tokenHash = crypto5.createHash("sha256").update(rawCode).digest("hex");
        const expiresAt = new Date(Date.now() + 15 * 60 * 1e3).toISOString();
        await repo.createPasswordReset({
          userId: user.id,
          email: user.email,
          tokenHash,
          expiresAt
        });
        logInfo("Password reset code created", {
          userId: user.id,
          providerMode: emailStatus.providerMode
        });
        if (emailStatus.simulationActive) {
          res.status(200).json({
            ok: true,
            mode: "simulasi",
            simulationCode: rawCode,
            message: "Kode reset kata sandi telah dibuat (mode lokal/simulasi karena SMTP email belum dikonfigurasi)."
          });
          return;
        }
      }
      res.status(200).json({
        ok: true,
        mode: emailStatus.providerMode,
        message: "Jika email terdaftar dan aktif, instruksi reset kata sandi telah dikirim."
      });
    })
  );
  app.post(
    "/api/auth/reset-password",
    authRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = resetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const normalizedCode = parsed.data.code.trim().toUpperCase();
      const tokenHash = crypto5.createHash("sha256").update(normalizedCode).digest("hex");
      const newPasswordHash = await hashPassword(parsed.data.newPassword);
      const ok = await repo.consumePasswordReset({
        email: parsed.data.email,
        tokenHash,
        newPasswordHash
      });
      if (!ok) {
        res.status(400).json({
          error: "Kode reset kata sandi tidak valid atau sudah kedaluwarsa."
        });
        return;
      }
      logInfo("Password reset completed", { email: parsed.data.email });
      res.status(200).json({
        ok: true,
        message: "Kata sandi berhasil diperbarui. Silakan masuk menggunakan kata sandi baru."
      });
    })
  );
  app.get(
    "/api/auth/me",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const user = await repo.findUserById(req.auth.sub);
      if (!user) {
        res.status(404).json({ error: "Akun tidak ditemukan." });
        return;
      }
      const driverProfile = user.role === "driver" ? await repo.getDriverProfile(user.id) : null;
      res.json({ user: toPublicUser(user), driverProfile });
    })
  );
  app.patch(
    "/api/auth/profile",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const parsed = updateProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const updated = await repo.updateUserProfile(req.auth.sub, parsed.data);
      if (!updated) {
        res.status(404).json({ error: "Akun tidak ditemukan." });
        return;
      }
      res.json({ user: toPublicUser(updated) });
    })
  );
  const handleImageUpload = async (req, res, forcedCategory, userId = null) => {
    let buffer = null;
    let originalName = "image.png";
    let mimeType = "";
    let category = forcedCategory || "general";
    if (req.file) {
      buffer = req.file.buffer;
      originalName = req.file.originalname || "upload";
      mimeType = req.file.mimetype || "";
      const rawCat = typeof req.body?.category === "string" ? req.body.category : "";
      if (!forcedCategory && (rawCat === "avatar" || rawCat === "driver_doc" || rawCat === "product" || rawCat === "general")) {
        category = rawCat;
      }
    } else if (typeof req.body?.dataUrl === "string") {
      const decoded = parseDataUrlPayload(req.body.dataUrl);
      if (!decoded) {
        res.status(400).json({ error: "Format gambar upload tidak valid. Gunakan JPG, PNG, atau WebP." });
        return;
      }
      buffer = decoded.buffer;
      mimeType = decoded.mimeType;
      originalName = typeof req.body.fileName === "string" ? req.body.fileName : "upload.png";
      const rawCat = typeof req.body?.category === "string" ? req.body.category : "";
      if (!forcedCategory && (rawCat === "avatar" || rawCat === "driver_doc" || rawCat === "product" || rawCat === "general")) {
        category = rawCat;
      }
    }
    if (!buffer) {
      res.status(400).json({ error: "File gambar wajib dilampirkan." });
      return;
    }
    const stored = await storeUploadedImage({
      storage: storageConfig,
      category,
      originalName,
      mimeType,
      buffer
    });
    const upload = await repo.createUploadRecord({
      userId,
      category,
      fileName: stored.cleanFileName,
      mimeType: stored.verifiedMime,
      sizeBytes: stored.sizeBytes,
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      publicUrl: stored.publicUrl
    });
    res.status(201).json({
      upload,
      url: upload.public_url,
      storageDriver: upload.storage_driver
    });
  };
  app.post(
    "/api/uploads",
    authMiddleware,
    uploadRateLimit,
    uploadMiddleware.single("file"),
    asyncHandler(async (req, res) => {
      await handleImageUpload(req, res, void 0, req.auth.sub);
    })
  );
  app.post(
    "/api/uploads/driver-doc",
    uploadRateLimit,
    uploadMiddleware.single("file"),
    asyncHandler(async (req, res) => {
      const optionalAuth = tryReadOptionalAuth(req);
      await handleImageUpload(req, res, "driver_doc", optionalAuth?.sub || null);
    })
  );
  app.get(
    "/api/uploads/me",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const uploads = await repo.listUploadsByUser(req.auth.sub);
      res.json({ uploads });
    })
  );
  app.post(
    "/api/driver/applications",
    authRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = driverApplicationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const optionalAuth = tryReadOptionalAuth(req);
      const data = parsed.data;
      const docEntries = Object.entries(data.documents);
      const baseUploadDir = path3.resolve(storageConfig.uploadDir);
      for (const [, doc] of docEntries) {
        if (doc.url.startsWith("/uploads/") && !storageConfig.s3Configured) {
          const fileName = doc.url.slice("/uploads/".length);
          const resolvedFile = path3.resolve(baseUploadDir, fileName);
          if (!resolvedFile.startsWith(baseUploadDir + path3.sep) || !fs2.existsSync(resolvedFile)) {
            res.status(400).json({
              error: "File foto/dokumen belum diunggah ke server. Unggah foto asli dari perangkat Anda terlebih dahulu."
            });
            return;
          }
        }
      }
      const existingUser = await repo.findUserByEmail(data.email);
      if (existingUser && existingUser.id !== optionalAuth?.sub) {
        res.status(409).json({
          error: "Email sudah terdaftar. Gunakan email lain untuk mendaftar sebagai Driver/Kurir."
        });
        return;
      }
      const passwordHash = await hashPassword(data.password);
      const { application, user, driverProfile } = await repo.submitDriverApplication({
        userId: optionalAuth?.sub || null,
        fullName: data.fullName,
        nik: data.nik,
        phone: data.phone,
        email: data.email,
        passwordHash,
        city: data.city,
        address: data.address,
        serviceType: data.serviceType,
        vehicleModel: data.vehicleModel,
        vehicleYear: data.vehicleYear,
        vehicleColor: data.vehicleColor,
        plateNumber: data.plateNumber,
        documents: data.documents
      });
      const admins = await repo.listUsers({ role: "admin" });
      for (const admin of admins) {
        const notif = await repo.createNotification({
          userId: admin.id,
          title: "Pendaftaran Mitra Baru",
          body: `${application.full_name} mendaftar sebagai ${application.service_type.toUpperCase()} (${application.city}).`,
          kind: "driver_application"
        });
        hub.publishToUser(admin.id, "notification:new", notif);
      }
      logInfo("Driver/Kurir application submitted", {
        applicationId: application.id,
        userId: user.id,
        serviceType: application.service_type
      });
      res.status(201).json({
        application,
        user: toPublicUser(user),
        driverProfile,
        verificationStatus: application.status
      });
    })
  );
  app.get(
    "/api/driver/applications/me",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const applications = await repo.listDriverApplications({ userId: req.auth.sub });
      res.json({ applications });
    })
  );
  app.get(
    "/api/cart",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const items = await repo.listCartItems(req.auth.sub);
      const subtotal = items.reduce(
        (acc, item) => acc + item.product.price * item.quantity,
        0
      );
      res.json({ items, subtotal });
    })
  );
  app.post(
    "/api/cart/items",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const parsed = cartAddItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const product = await repo.getProductById(parsed.data.productId);
      if (!product || !product.is_active) {
        res.status(404).json({ error: "Produk tidak ditemukan atau nonaktif." });
        return;
      }
      const item = await repo.addCartItem({
        userId: req.auth.sub,
        productId: product.id,
        quantity: parsed.data.quantity,
        variantLabel: parsed.data.variantLabel,
        notes: parsed.data.notes
      });
      res.status(201).json({ item });
    })
  );
  app.patch(
    "/api/cart/items/:id",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID item keranjang tidak valid." });
        return;
      }
      const parsed = cartUpdateItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const updated = await repo.updateCartItemQuantity(
        idCheck.data,
        req.auth.sub,
        parsed.data.quantity
      );
      if (!updated) {
        res.status(404).json({ error: "Item keranjang tidak ditemukan." });
        return;
      }
      res.json({ item: updated });
    })
  );
  app.delete(
    "/api/cart/items/:id",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID item keranjang tidak valid." });
        return;
      }
      const ok = await repo.removeCartItem(idCheck.data, req.auth.sub);
      if (!ok) {
        res.status(404).json({ error: "Item keranjang tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    })
  );
  app.post(
    "/api/cart/checkout",
    authMiddleware,
    requireRole("customer"),
    orderRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = cartCheckoutSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const items = await repo.listCartItems(req.auth.sub);
      if (items.length === 0) {
        res.status(400).json({ error: "Keranjang masih kosong." });
        return;
      }
      const primaryType = items[0].product.product_type;
      const subtotalProducts = items.reduce(
        (acc, item) => acc + item.product.price * item.quantity,
        0
      );
      let distanceKm = 0;
      let serviceFee = 0;
      let deliveryFee = 0;
      if ((primaryType === "food" || primaryType === "kurir") && parsed.data.pickup && parsed.data.destination) {
        const tariff = await repo.getTariff(parsed.data.regionCode, primaryType);
        if (tariff) {
          const rawDist = haversineKm(parsed.data.pickup, parsed.data.destination) * 1.28;
          const ride = calculateRideFareFromTariff(tariff, rawDist, 0);
          distanceKm = ride.distanceKm;
          deliveryFee = ride.subtotal;
          serviceFee = ride.serviceFee;
        }
      }
      const subtotalAmount = subtotalProducts + deliveryFee;
      let discountAmount = 0;
      let appliedPromo = null;
      if (parsed.data.promoCode) {
        const promo = await repo.findActivePromoByCode(parsed.data.promoCode);
        if (!promo) {
          res.status(400).json({ error: "Kode promo tidak valid atau kuota habis." });
          return;
        }
        if (promo.service_scope !== "semua" && promo.service_scope !== primaryType) {
          res.status(400).json({
            error: `Promo ${promo.code} hanya berlaku untuk layanan ${promo.service_scope}.`
          });
          return;
        }
        if (subtotalAmount < promo.min_order_amount) {
          res.status(400).json({
            error: `Minimal transaksi untuk promo ${promo.code} adalah Rp${promo.min_order_amount}.`
          });
          return;
        }
        discountAmount = calculateDiscount(
          subtotalAmount,
          promo.discount_percent,
          promo.max_discount
        );
        appliedPromo = promo.code;
      }
      const totalAmount = Math.max(0, subtotalAmount + serviceFee - discountAmount);
      const { order, payment } = await repo.createOrder({
        orderCode: generateOrderCode(primaryType),
        serviceType: primaryType,
        customerId: req.auth.sub,
        productId: items[0].product_id,
        regionCode: parsed.data.regionCode,
        pickupName: parsed.data.pickup?.name ?? null,
        pickupAddress: parsed.data.pickup?.address ?? null,
        pickupLat: parsed.data.pickup?.lat ?? null,
        pickupLng: parsed.data.pickup?.lng ?? null,
        destinationName: parsed.data.destination?.name ?? null,
        destinationAddress: parsed.data.destination?.address ?? null,
        destinationLat: parsed.data.destination?.lat ?? null,
        destinationLng: parsed.data.destination?.lng ?? null,
        distanceKm,
        subtotalAmount,
        serviceFee,
        discountAmount,
        totalAmount,
        promoCode: appliedPromo,
        paymentMethod: parsed.data.paymentMethod,
        notes: parsed.data.notes ?? null,
        metadata: {
          checkoutFromCart: true,
          deliveryFee,
          cartItems: items.map((i) => ({
            productId: i.product_id,
            title: i.product.title,
            productType: i.product.product_type,
            unitPrice: i.product.price,
            quantity: i.quantity,
            variantLabel: i.variant_label
          }))
        }
      });
      if (appliedPromo) {
        await repo.incrementPromoUsage(appliedPromo);
      }
      await repo.clearCart(req.auth.sub);
      const notif = await repo.createNotification({
        userId: req.auth.sub,
        title: `Pesanan ${order.order_code} Dibuat`,
        body: `Checkout ${items.length} item berhasil dibuat. Total Rp${order.total_amount.toLocaleString("id-ID")}.`,
        kind: "order",
        orderId: order.id
      });
      hub.publishToUser(req.auth.sub, "notification:new", notif);
      res.status(201).json({ order, payment });
    })
  );
  app.post(
    "/api/orders",
    authMiddleware,
    requireRole("customer"),
    orderRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = createOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const input = parsed.data;
      let distanceKm = 0;
      let subtotal = 0;
      let serviceFee = 0;
      let productId = null;
      const metadata = {};
      if (input.serviceType === "motor" || input.serviceType === "mobil" || input.serviceType === "kurir" || input.serviceType === "food") {
        const tariff = await repo.getTariff(
          input.regionCode,
          input.serviceType
        );
        if (!tariff) {
          res.status(400).json({
            error: `Tarif layanan "${input.serviceType}" belum tersedia.`
          });
          return;
        }
        const pickup = input.pickup;
        const destination = input.destination;
        const rawDist = haversineKm(pickup, destination) * 1.28;
        const parcelExtra = input.serviceType === "kurir" && input.parcelSize ? PARCEL_EXTRA[input.parcelSize] : 0;
        const rideCalc = calculateRideFareFromTariff(tariff, rawDist, parcelExtra);
        distanceKm = rideCalc.distanceKm;
        if (input.serviceType === "food") {
          const items = input.foodItems || [];
          const foodSubtotal = items.reduce(
            (acc, item) => acc + Math.round(item.unitPrice) * item.quantity,
            0
          );
          subtotal = foodSubtotal + rideCalc.subtotal;
          serviceFee = rideCalc.serviceFee || 2e3;
          metadata.foodItems = items;
          metadata.deliveryFee = rideCalc.subtotal;
        } else {
          subtotal = rideCalc.subtotal;
          serviceFee = rideCalc.serviceFee;
          if (input.parcelSize) metadata.parcelSize = input.parcelSize;
        }
      } else {
        const product = await repo.getProductById(input.productId);
        if (!product || !product.is_active) {
          res.status(404).json({ error: "Produk tidak ditemukan atau sedang nonaktif." });
          return;
        }
        if (product.product_type !== input.serviceType) {
          res.status(400).json({ error: "Jenis produk tidak sesuai dengan layanan pesanan." });
          return;
        }
        productId = product.id;
        subtotal = product.price;
        serviceFee = 0;
        metadata.productTitle = product.title;
        metadata.productCategory = product.category;
      }
      let discountAmount = 0;
      let appliedPromo = null;
      if (input.promoCode) {
        const promo = await repo.findActivePromoByCode(input.promoCode);
        if (!promo) {
          res.status(400).json({ error: "Kode promo tidak valid, kuota habis, atau kedaluwarsa." });
          return;
        }
        if (promo.service_scope !== "semua" && promo.service_scope !== input.serviceType) {
          res.status(400).json({
            error: `Promo ${promo.code} hanya berlaku untuk layanan ${promo.service_scope}.`
          });
          return;
        }
        if (subtotal < promo.min_order_amount) {
          res.status(400).json({
            error: `Minimal transaksi untuk promo ${promo.code} adalah Rp${promo.min_order_amount}.`
          });
          return;
        }
        discountAmount = calculateDiscount(
          subtotal,
          promo.discount_percent,
          promo.max_discount
        );
        appliedPromo = promo.code;
      }
      const totalAmount = Math.max(0, subtotal + serviceFee - discountAmount);
      const { order, payment } = await repo.createOrder({
        orderCode: generateOrderCode(input.serviceType),
        serviceType: input.serviceType,
        customerId: req.auth.sub,
        productId,
        regionCode: input.regionCode,
        pickupName: input.pickup?.name ?? null,
        pickupAddress: input.pickup?.address ?? null,
        pickupLat: input.pickup?.lat ?? null,
        pickupLng: input.pickup?.lng ?? null,
        destinationName: input.destination?.name ?? null,
        destinationAddress: input.destination?.address ?? null,
        destinationLat: input.destination?.lat ?? null,
        destinationLng: input.destination?.lng ?? null,
        distanceKm,
        subtotalAmount: subtotal,
        serviceFee,
        discountAmount,
        totalAmount,
        promoCode: appliedPromo,
        paymentMethod: input.paymentMethod,
        notes: input.notes ?? null,
        metadata
      });
      if (appliedPromo) {
        await repo.incrementPromoUsage(appliedPromo);
      }
      const customerNotif = await repo.createNotification({
        userId: req.auth.sub,
        title: `Order ${order.order_code} Dibuat`,
        body: `Pesanan ${order.service_type.toUpperCase()} senilai Rp${order.total_amount.toLocaleString("id-ID")} sedang diproses.`,
        kind: "order",
        orderId: order.id
      });
      hub.publishToUser(req.auth.sub, "notification:new", customerNotif);
      if (order.service_type === "motor" || order.service_type === "mobil" || order.service_type === "kurir" || order.service_type === "food") {
        const onlineDrivers = await repo.listDrivers({ status: "online" });
        for (const drv of onlineDrivers) {
          const match = order.service_type === "mobil" ? drv.vehicle_type === "mobil" : drv.vehicle_type === "kurir" ? order.service_type === "kurir" || order.service_type === "food" : drv.vehicle_type === "motor";
          if (match) {
            hub.publishToUser(drv.user_id, "order:available", order);
          }
        }
      }
      logInfo("Order created", {
        orderId: order.id,
        orderCode: order.order_code,
        serviceType: order.service_type
      });
      res.status(201).json({ order, payment });
    })
  );
  app.get(
    "/api/orders",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const auth = req.auth;
      if (auth.role === "customer") {
        const orders2 = await repo.listOrdersForCustomer(auth.sub);
        res.json({ orders: orders2 });
        return;
      }
      if (auth.role === "driver") {
        const orders2 = await repo.listOrdersForDriver(auth.sub);
        res.json({ orders: orders2 });
        return;
      }
      const orders = await repo.listAllOrders({ limit: 100 });
      res.json({ orders });
    })
  );
  app.get(
    "/api/orders/:id",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID order tidak valid." });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: "Order tidak ditemukan." });
        return;
      }
      if (!canAccessOrder(req.auth, order)) {
        res.status(403).json({ error: "Anda tidak memiliki akses ke order ini." });
        return;
      }
      const [history, payment, rating] = await Promise.all([
        repo.listOrderHistory(order.id),
        repo.getPaymentByOrderId(order.id),
        repo.getOrderRating(order.id)
      ]);
      res.json({ order, history, payment, rating });
    })
  );
  app.get(
    "/api/orders/:id/status",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID order tidak valid." });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: "Order tidak ditemukan." });
        return;
      }
      if (!canAccessOrder(req.auth, order)) {
        res.status(403).json({ error: "Anda tidak memiliki akses ke status order ini." });
        return;
      }
      const history = await repo.listOrderHistory(order.id);
      res.json({
        id: order.id,
        order_code: order.order_code,
        status: order.status,
        driver_id: order.driver_id,
        updated_at: order.updated_at,
        history
      });
    })
  );
  app.get(
    "/api/orders/:id/stream",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID order tidak valid." });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: "Order tidak ditemukan." });
        return;
      }
      if (!canAccessOrder(req.auth, order)) {
        res.status(403).json({ error: "Anda tidak memiliki akses ke stream order ini." });
        return;
      }
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();
      res.write(`event: status
data: ${JSON.stringify({ status: order.status, orderId: order.id })}

`);
      const unsubscribe = hub.subscribe(order.id, res);
      req.on("close", () => {
        unsubscribe();
      });
    })
  );
  app.patch(
    "/api/orders/:id/status",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID order tidak valid." });
        return;
      }
      const parsed = updateOrderStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: "Order tidak ditemukan." });
        return;
      }
      if (!canAccessOrder(req.auth, order)) {
        res.status(403).json({ error: "Anda tidak memiliki akses untuk mengubah order ini." });
        return;
      }
      const check = canRoleTransitionStatus(
        req.auth.role,
        order.status,
        parsed.data.status,
        order.service_type
      );
      if (!check.allowed) {
        res.status(400).json({ error: check.reason || "Perubahan status tidak diizinkan." });
        return;
      }
      const updated = await repo.updateOrderStatus(
        order.id,
        parsed.data.status,
        req.auth.sub,
        req.auth.role,
        parsed.data.note
      );
      if (!updated) {
        res.status(404).json({ error: "Order tidak ditemukan." });
        return;
      }
      hub.publish(order.id, "status", {
        orderId: updated.id,
        status: updated.status,
        driverId: updated.driver_id,
        updatedAt: updated.updated_at
      });
      await notifyOrderParticipants(
        updated,
        `Status Order ${updated.order_code}`,
        `Status order berubah menjadi "${updated.status}".`,
        "order",
        req.auth.sub
      );
      if (req.auth.role === "admin") {
        await recordAdminAudit(
          req,
          "order",
          "Ubah Status Order",
          `Order ${updated.order_code}: ${order.status} -> ${updated.status}`,
          "order",
          updated.id
        );
      }
      res.json({ order: updated });
    })
  );
  app.post(
    "/api/orders/:id/rating",
    authMiddleware,
    requireRole("customer"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID order tidak valid." });
        return;
      }
      const parsed = orderRatingSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: "Order tidak ditemukan." });
        return;
      }
      if (order.customer_id !== req.auth.sub) {
        res.status(403).json({ error: "Hanya pemilik pesanan yang dapat memberi rating." });
        return;
      }
      if (order.status !== "selesai") {
        res.status(400).json({ error: "Rating hanya dapat diberikan setelah order selesai." });
        return;
      }
      const rating = await repo.upsertOrderRating({
        orderId: order.id,
        customerId: req.auth.sub,
        driverId: order.driver_id,
        rating: parsed.data.rating,
        tags: parsed.data.tags,
        comment: parsed.data.comment || ""
      });
      if (order.driver_id) {
        const notif = await repo.createNotification({
          userId: order.driver_id,
          title: `Rating Baru ${rating.rating}/5`,
          body: `Pelanggan memberi rating ${rating.rating} bintang untuk order ${order.order_code}.`,
          kind: "rating",
          orderId: order.id
        });
        hub.publishToUser(order.driver_id, "notification:new", notif);
      }
      res.status(201).json({ rating });
    })
  );
  app.get(
    "/api/orders/:id/messages",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID order tidak valid." });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: "Order tidak ditemukan." });
        return;
      }
      if (!canAccessOrder(req.auth, order)) {
        res.status(403).json({ error: "Anda tidak dapat membaca chat order ini." });
        return;
      }
      const messages = await repo.listChatMessages(order.id);
      res.json({ messages });
    })
  );
  app.post(
    "/api/orders/:id/messages",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID order tidak valid." });
        return;
      }
      const parsed = chatMessageSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: "Order tidak ditemukan." });
        return;
      }
      if (!canAccessOrder(req.auth, order)) {
        res.status(403).json({ error: "Anda tidak dapat mengirim pesan pada order ini." });
        return;
      }
      const msg = await repo.addChatMessage({
        orderId: order.id,
        senderId: req.auth.sub,
        senderRole: req.auth.role,
        body: parsed.data.body
      });
      hub.publish(order.id, "chat", msg);
      await notifyOrderParticipants(
        order,
        `Pesan Baru (${order.order_code})`,
        msg.body.slice(0, 100),
        "chat",
        req.auth.sub
      );
      res.status(201).json({ message: msg });
    })
  );
  app.get(
    "/api/payments/:orderId",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.orderId);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID order tidak valid." });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: "Order tidak ditemukan." });
        return;
      }
      if (!canAccessOrder(req.auth, order)) {
        res.status(403).json({ error: "Anda tidak memiliki akses ke pembayaran order ini." });
        return;
      }
      const payment = await repo.getPaymentByOrderId(order.id);
      if (!payment) {
        res.status(404).json({ error: "Data pembayaran tidak ditemukan." });
        return;
      }
      res.json({
        payment,
        gatewayActive: Boolean(config.payment?.configured),
        provider: config.payment?.providerName || "manual"
      });
    })
  );
  app.post(
    "/api/payments/:orderId/initiate",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.orderId);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID order tidak valid." });
        return;
      }
      const parsed = initiatePaymentSchema.safeParse(req.body || {});
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: "Order tidak ditemukan." });
        return;
      }
      if (req.auth.role !== "admin" && order.customer_id !== req.auth.sub) {
        res.status(403).json({ error: "Anda tidak memiliki akses memulai pembayaran ini." });
        return;
      }
      const method = parsed.data.method || order.payment_method;
      const gatewayActive = Boolean(config.payment?.configured);
      const expiresAt = method === "qris" || method === "transfer" ? new Date(Date.now() + 30 * 60 * 1e3).toISOString() : null;
      const ref = `KMJ-PAY-${order.order_code}`;
      const instructions = method === "tunai" ? {
        mode: "tunai",
        note: "Bayarkan tunai langsung kepada driver/kurir saat pesanan selesai."
      } : method === "qris" ? {
        mode: "qris",
        reference: ref,
        gatewayActive,
        qrisString: gatewayActive ? `KAMOJ:${order.order_code}:${order.total_amount}` : null,
        note: gatewayActive ? "Scan QRIS resmi untuk menyelesaikan pembayaran." : "Gateway pembayaran eksternal belum aktif (PAYMENT_PROVIDER/PAYMENT_WEBHOOK_SECRET kosong). Konfirmasi pembayaran dapat dilakukan oleh admin."
      } : {
        mode: method,
        reference: ref,
        gatewayActive,
        note: gatewayActive ? `Selesaikan pembayaran melalui ${config.payment?.providerName}.` : "Menunggu verifikasi pembayaran oleh admin atau pengisian env PAYMENT_PROVIDER."
      };
      const payment = await repo.updatePaymentStatus(order.id, {
        method,
        provider: config.payment?.providerName || "manual",
        providerReference: ref,
        instructions,
        expiresAt
      });
      res.json({
        payment,
        gatewayActive,
        provider: config.payment?.providerName || "manual"
      });
    })
  );
  app.post(
    "/api/payments/webhook",
    asyncHandler(async (req, res) => {
      if (!config.payment?.webhookSecret) {
        res.status(501).json({
          error: "Webhook pembayaran belum dikonfigurasi pada server. Isi PAYMENT_WEBHOOK_SECRET terlebih dahulu."
        });
        return;
      }
      const headerSecret = (req.header("x-webhook-secret") || "").trim();
      const sigHeader = (req.header("x-signature") || "").trim();
      const rawBody = JSON.stringify(req.body || {});
      const expectedHmac = crypto5.createHmac("sha256", config.payment.webhookSecret).update(rawBody).digest("hex");
      const authorized = headerSecret && timingSafeCompare(headerSecret, config.payment.webhookSecret) || sigHeader && timingSafeCompare(sigHeader.toLowerCase(), expectedHmac.toLowerCase());
      if (!authorized) {
        res.status(401).json({ error: "Signature webhook pembayaran tidak valid." });
        return;
      }
      const parsed = paymentWebhookSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const order = parsed.data.orderId ? await repo.getOrderById(parsed.data.orderId) : parsed.data.orderCode ? await repo.getOrderByCode(parsed.data.orderCode) : null;
      if (!order) {
        res.status(404).json({ error: "Order pembayaran tidak ditemukan." });
        return;
      }
      const statusMap = {
        menunggu: "menunggu",
        dibayar: "dibayar",
        settlement: "dibayar",
        paid: "dibayar",
        gagal: "gagal",
        failed: "gagal",
        cancel: "gagal",
        kedaluwarsa: "kedaluwarsa",
        expire: "kedaluwarsa",
        refund: "refund"
      };
      const nextStatus = statusMap[parsed.data.transactionStatus] || "menunggu";
      const payment = await repo.updatePaymentStatus(order.id, {
        status: nextStatus,
        provider: parsed.data.provider || config.payment.providerName,
        providerReference: parsed.data.providerReference ?? void 0
      });
      hub.publish(order.id, "payment", { orderId: order.id, status: nextStatus, payment });
      const notif = await repo.createNotification({
        userId: order.customer_id,
        title: `Pembayaran ${order.order_code}`,
        body: `Status pembayaran diperbarui menjadi "${nextStatus}".`,
        kind: "payment",
        orderId: order.id
      });
      hub.publishToUser(order.customer_id, "notification:new", notif);
      res.json({ ok: true, payment });
    })
  );
  app.get(
    "/api/drivers/nearby",
    asyncHandler(async (req, res) => {
      const lat = latSchema.safeParse(Number(req.query.lat));
      const lng = lngSchema.safeParse(Number(req.query.lng));
      if (!lat.success || !lng.success) {
        res.status(400).json({ error: "Koordinat lat/lng tidak valid." });
        return;
      }
      const radiusKm = Math.min(30, Math.max(0.5, Number(req.query.radiusKm) || 8));
      const rawVehicle = typeof req.query.vehicleType === "string" ? req.query.vehicleType : void 0;
      const vehicleType = rawVehicle === "motor" || rawVehicle === "mobil" || rawVehicle === "kurir" ? rawVehicle : void 0;
      const drivers = await repo.listNearbyDrivers({
        lat: lat.data,
        lng: lng.data,
        radiusKm,
        vehicleType
      });
      res.json({ drivers });
    })
  );
  app.get(
    "/api/driver/profile",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const profile = await repo.getDriverProfile(req.auth.sub);
      if (!profile) {
        res.status(404).json({ error: "Profil driver tidak ditemukan." });
        return;
      }
      res.json({ driverProfile: profile });
    })
  );
  app.patch(
    "/api/driver/status",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const parsed = driverStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const currentProfile = await repo.getDriverProfile(req.auth.sub);
      if (!currentProfile) {
        res.status(404).json({ error: "Profil driver tidak ditemukan." });
        return;
      }
      const apps = await repo.listDriverApplications({ userId: req.auth.sub });
      if (apps.length > 0 && (!currentProfile.verified_by_admin || apps[0].status !== "disetujui")) {
        res.status(403).json({ error: "Akun Driver/Kurir menunggu verifikasi Admin sebelum dapat Online." });
        return;
      }
      const updated = await repo.updateDriverStatus(req.auth.sub, parsed.data);
      res.json({ driverProfile: updated });
    })
  );
  app.patch(
    "/api/driver/location",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const parsed = driverLocationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const updated = await repo.updateDriverLocation(req.auth.sub, parsed.data);
      if (!updated) {
        res.status(404).json({ error: "Profil driver tidak ditemukan." });
        return;
      }
      const activeOrders = await repo.listOrdersForDriver(req.auth.sub);
      for (const order of activeOrders) {
        if (order.status === "diterima" || order.status === "menuju_jemput" || order.status === "berjalan") {
          hub.publish(order.id, "driver:location", {
            orderId: order.id,
            driverId: req.auth.sub,
            lat: updated.last_lat,
            lng: updated.last_lng,
            updatedAt: updated.location_updated_at
          });
        }
      }
      res.json({ driverProfile: updated });
    })
  );
  app.get(
    "/api/driver/orders/available",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const profile = await repo.getDriverProfile(req.auth.sub);
      if (!profile) {
        res.status(404).json({ error: "Profil driver tidak ditemukan." });
        return;
      }
      if (profile.status !== "online") {
        res.json({
          orders: [],
          message: "Aktifkan status Online untuk melihat order masuk."
        });
        return;
      }
      const orders = await repo.listAvailableOrdersForDriver(profile.vehicle_type);
      res.json({ orders });
    })
  );
  app.post(
    "/api/driver/orders/:id/accept",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID order tidak valid." });
        return;
      }
      const profile = await repo.getDriverProfile(req.auth.sub);
      const apps = await repo.listDriverApplications({ userId: req.auth.sub });
      if (apps.length > 0 && (!profile?.verified_by_admin || apps[0].status !== "disetujui")) {
        res.status(403).json({ error: "Akun Driver/Kurir belum diverifikasi Admin." });
        return;
      }
      const result = await repo.claimOrderAtomic(idCheck.data, req.auth.sub);
      if (!result.ok) {
        const messageMap = {
          not_found: [404, "Order tidak ditemukan."],
          already_claimed: [409, "Order sudah diambil driver lain."],
          wrong_status: [409, "Order sudah tidak tersedia."],
          wrong_vehicle: [403, "Jenis kendaraan tidak sesuai dengan order ini."],
          driver_unavailable: [400, "Status driver harus Online sebelum menerima order."]
        };
        const [statusCode, msg] = messageMap[result.reason || "wrong_status"];
        res.status(statusCode).json({ error: msg });
        return;
      }
      const order = result.order;
      hub.publish(order.id, "status", {
        orderId: order.id,
        status: order.status,
        driverId: order.driver_id,
        updatedAt: order.updated_at
      });
      await notifyOrderParticipants(
        order,
        `Driver Menuju Lokasi (${order.order_code})`,
        "Order Anda telah diterima oleh driver KamOjek.",
        "order",
        req.auth.sub
      );
      res.json({ order });
    })
  );
  app.post(
    "/api/driver/orders/:id/reject",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID order tidak valid." });
        return;
      }
      res.json({ ok: true, orderId: idCheck.data, message: "Order dilewati." });
    })
  );
  app.get(
    "/api/notifications",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
      const notifications = await repo.listNotifications(req.auth.sub, limit);
      const unreadCount = notifications.filter((n) => !n.is_read).length;
      res.json({ notifications, unreadCount });
    })
  );
  app.get(
    "/api/notifications/stream",
    authMiddleware,
    asyncHandler(async (req, res) => {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();
      res.write(`event: connected
data: ${JSON.stringify({ userId: req.auth.sub })}

`);
      const unsubscribe = hub.subscribeUser(req.auth.sub, res);
      req.on("close", () => {
        unsubscribe();
      });
    })
  );
  app.patch(
    "/api/notifications/:id/read",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID notifikasi tidak valid." });
        return;
      }
      const ok = await repo.markNotificationRead(idCheck.data, req.auth.sub);
      if (!ok) {
        res.status(404).json({ error: "Notifikasi tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    })
  );
  app.post(
    "/api/notifications/read-all",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const marked = await repo.markAllNotificationsRead(req.auth.sub);
      res.json({ ok: true, marked });
    })
  );
  app.get("/api/notifications/push/config", (_req, res) => {
    res.json({
      webPushConfigured: Boolean(config.webPush?.configured),
      publicKey: config.webPush?.configured ? config.webPush.publicKey : null
    });
  });
  app.post(
    "/api/notifications/push/subscribe",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const parsed = pushSubscribeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const subscription = await repo.savePushSubscription({
        userId: req.auth.sub,
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        userAgent: req.header("user-agent") || null
      });
      res.status(201).json({
        subscription,
        webPushConfigured: Boolean(config.webPush?.configured)
      });
    })
  );
  app.delete(
    "/api/notifications/push/subscribe",
    authMiddleware,
    asyncHandler(async (req, res) => {
      const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint : "";
      if (!endpoint) {
        res.status(400).json({ error: "Endpoint push wajib diisi." });
        return;
      }
      const removed = await repo.deletePushSubscription(req.auth.sub, endpoint);
      res.json({ ok: removed });
    })
  );
  app.get(
    "/api/admin/overview",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (_req, res) => {
      const [users, drivers, driverApps, orders, payments] = await Promise.all([
        repo.listUsers(),
        repo.listDrivers(),
        repo.listDriverApplications(),
        repo.listAllOrders({ limit: 250 }),
        repo.listPayments()
      ]);
      const revenuePaid = payments.filter((p) => p.status === "dibayar").reduce((acc, p) => acc + p.amount, 0);
      res.json({
        overview: {
          totalUsers: users.length,
          totalDrivers: drivers.length,
          onlineDrivers: drivers.filter((d) => d.status === "online").length,
          pendingApplications: driverApps.filter((a) => a.status === "menunggu").length,
          totalOrders: orders.length,
          activeOrders: orders.filter(
            (o) => o.status === "baru" || o.status === "diterima" || o.status === "menuju_jemput" || o.status === "berjalan"
          ).length,
          completedOrders: orders.filter((o) => o.status === "selesai").length,
          revenuePaid
        }
      });
    })
  );
  app.get(
    "/api/admin/users",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const role = req.query.role === "customer" || req.query.role === "driver" || req.query.role === "admin" ? req.query.role : void 0;
      const users = await repo.listUsers({ role });
      res.json({ users: users.map(toPublicUser) });
    })
  );
  app.patch(
    "/api/admin/users/:userId",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.userId);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID user tidak valid." });
        return;
      }
      const parsed = adminUserUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const user = await repo.adminUpdateUser(idCheck.data, parsed.data);
      if (!user) {
        res.status(404).json({ error: "Pengguna tidak ditemukan." });
        return;
      }
      await recordAdminAudit(
        req,
        "pelanggan",
        "Update Pengguna",
        `Pengguna ${user.email} (${user.role}): aktif=${user.is_active ? "ya" : "suspend"}`,
        "user",
        user.id
      );
      res.json({ user: toPublicUser(user) });
    })
  );
  app.get(
    "/api/admin/team",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const actor = await repo.findUserById(req.auth.sub);
      if (!actor || actor.role !== "admin" || !actor.is_active) {
        res.status(403).json({ error: "Akses admin tidak aktif." });
        return;
      }
      const admins = await repo.listAdmins();
      res.json({ admins: admins.map(toPublicAdminUser) });
    })
  );
  app.post(
    "/api/admin/team",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const actor = await repo.findUserById(req.auth.sub);
      if (!actor || actor.role !== "admin" || !actor.is_active || actor.email.toLowerCase() !== PRIMARY_SUPER_ADMIN_EMAIL && actor.admin_role !== "Super Admin") {
        res.status(403).json({ error: "Hanya Super Admin aktif yang dapat mengelola tim admin." });
        return;
      }
      const parsed = createAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      if (await repo.findUserByEmail(parsed.data.email)) {
        res.status(409).json({ error: "Email sudah terdaftar. Gunakan email admin lain." });
        return;
      }
      const { user } = await repo.createUser({
        email: parsed.data.email,
        fullName: parsed.data.fullName,
        passwordHash: await hashPassword(parsed.data.password),
        role: "admin",
        adminRole: parsed.data.adminRole
      });
      logInfo("Admin team member added", {
        createdBy: actor.id,
        newAdminId: user.id,
        adminRole: user.admin_role
      });
      res.status(201).json({ admin: toPublicAdminUser(user) });
    })
  );
  app.patch(
    "/api/admin/team/:id",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const actor = await repo.findUserById(req.auth.sub);
      if (!actor || actor.role !== "admin" || !actor.is_active || actor.email.toLowerCase() !== PRIMARY_SUPER_ADMIN_EMAIL && actor.admin_role !== "Super Admin") {
        res.status(403).json({ error: "Hanya Super Admin aktif yang dapat mengelola tim admin." });
        return;
      }
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID admin tidak valid." });
        return;
      }
      const parsed = updateAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const target = await repo.findUserById(idCheck.data);
      if (!target || target.role !== "admin") {
        res.status(404).json({ error: "Akun admin tidak ditemukan." });
        return;
      }
      if (target.email.toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL) {
        res.status(403).json({ error: "Admin utama tidak dapat diubah atau dinonaktifkan." });
        return;
      }
      const admin = await repo.updateAdminMember(target.id, parsed.data);
      if (!admin) {
        res.status(404).json({ error: "Akun admin tidak ditemukan." });
        return;
      }
      res.json({ admin: toPublicAdminUser(admin) });
    })
  );
  app.delete(
    "/api/admin/team/:id",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const actor = await repo.findUserById(req.auth.sub);
      if (!actor || actor.role !== "admin" || !actor.is_active || actor.email.toLowerCase() !== PRIMARY_SUPER_ADMIN_EMAIL && actor.admin_role !== "Super Admin") {
        res.status(403).json({ error: "Hanya Super Admin aktif yang dapat mengelola tim admin." });
        return;
      }
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID admin tidak valid." });
        return;
      }
      const target = await repo.findUserById(idCheck.data);
      if (!target || target.role !== "admin") {
        res.status(404).json({ error: "Akun admin tidak ditemukan." });
        return;
      }
      if (target.email.toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL || target.id === actor.id) {
        res.status(403).json({ error: "Admin utama atau akun yang sedang digunakan tidak dapat dihapus." });
        return;
      }
      if (!await repo.deleteAdminMember(target.id)) {
        res.status(404).json({ error: "Akun admin tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    })
  );
  app.get(
    "/api/admin/driver-applications",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const status = req.query.status === "menunggu" || req.query.status === "disetujui" || req.query.status === "ditolak" ? req.query.status : void 0;
      const applications = await repo.listDriverApplications({ status });
      res.json({ applications });
    })
  );
  app.patch(
    "/api/admin/driver-applications/:id",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID pendaftaran driver tidak valid." });
        return;
      }
      const parsed = reviewDriverApplicationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const application = await repo.reviewDriverApplication(idCheck.data, {
        status: parsed.data.status,
        adminNote: parsed.data.adminNote,
        reviewedBy: req.auth.sub
      });
      if (!application) {
        res.status(404).json({ error: "Pendaftaran driver tidak ditemukan." });
        return;
      }
      if (application.user_id) {
        const notif = await repo.createNotification({
          userId: application.user_id,
          title: application.status === "disetujui" ? "Pendaftaran Mitra Disetujui!" : "Pendaftaran Mitra Ditolak",
          body: application.status === "disetujui" ? "Akun mitra KamOjek Anda sudah diverifikasi admin dan siap menerima order." : application.admin_note || "Silakan perbaiki data/dokumen pendaftaran Anda.",
          kind: "driver_application"
        });
        hub.publishToUser(application.user_id, "notification:new", notif);
      }
      await recordAdminAudit(
        req,
        "driver",
        application.status === "disetujui" ? "Setujui Mitra Driver/Kurir" : "Tolak Mitra Driver/Kurir",
        `${application.full_name} (${application.service_type.toUpperCase()}) \u2014 ${application.status}`,
        "driver_application",
        application.id
      );
      res.json({ application });
    })
  );
  app.get(
    "/api/admin/payments",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const rawStatus = typeof req.query.status === "string" ? req.query.status : void 0;
      const status = rawStatus === "menunggu" || rawStatus === "dibayar" || rawStatus === "gagal" || rawStatus === "kedaluwarsa" || rawStatus === "refund" ? rawStatus : void 0;
      const payments = await repo.listPayments({ status });
      res.json({ payments });
    })
  );
  app.patch(
    "/api/admin/payments/:id",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID pembayaran tidak valid." });
        return;
      }
      const parsed = adminPaymentUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const payment = await repo.updatePaymentById(idCheck.data, parsed.data);
      if (!payment) {
        res.status(404).json({ error: "Data pembayaran tidak ditemukan." });
        return;
      }
      const order = await repo.getOrderById(payment.order_id);
      if (order) {
        hub.publish(order.id, "payment", { orderId: order.id, status: payment.status, payment });
        const notif = await repo.createNotification({
          userId: order.customer_id,
          title: `Pembayaran ${order.order_code}`,
          body: `Status pembayaran diperbarui admin menjadi "${payment.status}".`,
          kind: "payment",
          orderId: order.id
        });
        hub.publishToUser(order.customer_id, "notification:new", notif);
      }
      await recordAdminAudit(
        req,
        "pembayaran",
        "Verifikasi Pembayaran",
        `Pembayaran ${payment.provider_reference || payment.id} diubah menjadi "${payment.status}".`,
        "payment",
        payment.id
      );
      res.json({ payment });
    })
  );
  app.get(
    "/api/admin/orders",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const rawService = typeof req.query.serviceType === "string" ? req.query.serviceType : void 0;
      const rawStatus = typeof req.query.status === "string" ? req.query.status : void 0;
      const orders = await repo.listAllOrders({
        serviceType: rawService,
        status: rawStatus,
        limit: Math.min(200, Math.max(1, Number(req.query.limit) || 100))
      });
      res.json({ orders });
    })
  );
  app.get(
    "/api/admin/drivers",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const actor = await repo.findUserById(req.auth.sub);
      if (!actor || actor.role !== "admin" || !actor.is_active) {
        res.status(403).json({ error: "Akses admin tidak aktif." });
        return;
      }
      const city = typeof req.query.city === "string" ? req.query.city : void 0;
      const status = req.query.status === "online" || req.query.status === "offline" || req.query.status === "sibuk" ? req.query.status : void 0;
      const drivers = (await repo.listDrivers({ city, status })).filter(
        (driver) => driver.verified_by_admin
      );
      res.json({ drivers });
    })
  );
  app.patch(
    "/api/admin/drivers/:userId",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.userId);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID driver tidak valid." });
        return;
      }
      const parsed = adminDriverUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const driver = await repo.adminUpdateDriver(idCheck.data, parsed.data);
      if (!driver) {
        res.status(404).json({ error: "Driver tidak ditemukan." });
        return;
      }
      await recordAdminAudit(
        req,
        "driver",
        parsed.data.isActive === false ? "Suspend Akun Driver" : parsed.data.isActive === true ? "Aktifkan Akun Driver" : "Update Driver",
        `Driver ${driver.full_name} (${driver.plate_number}): aktif=${driver.is_active}, status=${driver.status}, verified=${driver.verified_by_admin}`,
        "driver",
        driver.user_id
      );
      res.json({ driverProfile: driver, driver });
    })
  );
  app.get(
    "/api/admin/products",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (_req, res) => {
      const products = await repo.listProducts({ includeInactive: true });
      res.json({ products });
    })
  );
  app.post(
    "/api/admin/products",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const parsed = upsertProductSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const product = await repo.upsertProduct({
        ...parsed.data,
        description: parsed.data.description || ""
      });
      await recordAdminAudit(
        req,
        "produk",
        "Tambah Produk",
        `${product.title} (${product.product_type}) Rp${product.price.toLocaleString("id-ID")}`,
        "product",
        product.id
      );
      res.status(201).json({ product });
    })
  );
  app.put(
    "/api/admin/products/:id",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID produk tidak valid." });
        return;
      }
      const parsed = upsertProductSchema.safeParse({ ...req.body, id: idCheck.data });
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const product = await repo.upsertProduct({
        ...parsed.data,
        id: idCheck.data,
        description: parsed.data.description || ""
      });
      await recordAdminAudit(
        req,
        "produk",
        "Edit Produk",
        `${product.title} (${product.product_type}) Rp${product.price.toLocaleString("id-ID")}`,
        "product",
        product.id
      );
      res.json({ product });
    })
  );
  app.delete(
    "/api/admin/products/:id",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID produk tidak valid." });
        return;
      }
      const deleted = await repo.deleteProduct(idCheck.data);
      if (!deleted) {
        res.status(404).json({ error: "Produk tidak ditemukan." });
        return;
      }
      await recordAdminAudit(
        req,
        "produk",
        "Hapus Produk",
        `Produk ID ${idCheck.data} dihapus.`,
        "product",
        idCheck.data
      );
      res.json({ ok: true });
    })
  );
  app.get(
    "/api/admin/promos",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (_req, res) => {
      const promos = await repo.listPromos({ includeInactive: true });
      res.json({ promos });
    })
  );
  app.post(
    "/api/admin/promos",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const parsed = upsertPromoSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const promo = await repo.upsertPromo(parsed.data);
      await recordAdminAudit(
        req,
        "promo",
        "Tambah Promo",
        `${promo.code} \u2014 diskon ${promo.discount_percent}%`,
        "promo",
        promo.id
      );
      res.status(201).json({ promo });
    })
  );
  app.put(
    "/api/admin/promos/:id",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID promo tidak valid." });
        return;
      }
      const parsed = upsertPromoSchema.safeParse({ ...req.body, id: idCheck.data });
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const promo = await repo.upsertPromo({ ...parsed.data, id: idCheck.data });
      await recordAdminAudit(
        req,
        "promo",
        "Edit Promo",
        `${promo.code} \u2014 diskon ${promo.discount_percent}%, aktif=${promo.is_active}`,
        "promo",
        promo.id
      );
      res.json({ promo });
    })
  );
  app.delete(
    "/api/admin/promos/:id",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID promo tidak valid." });
        return;
      }
      const deleted = await repo.deletePromo(idCheck.data);
      if (!deleted) {
        res.status(404).json({ error: "Promo tidak ditemukan." });
        return;
      }
      await recordAdminAudit(
        req,
        "promo",
        "Hapus Promo",
        `Promo ID ${idCheck.data} dihapus.`,
        "promo",
        idCheck.data
      );
      res.json({ ok: true });
    })
  );
  app.get(
    "/api/admin/tariffs",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (_req, res) => {
      const tariffs = await repo.listTariffs();
      res.json({ tariffs });
    })
  );
  app.put(
    "/api/admin/tariffs",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const parsed = upsertTariffSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const tariff = await repo.upsertTariff(parsed.data);
      await recordAdminAudit(
        req,
        "tarif",
        "Simpan Tarif Layanan",
        `${tariff.region_name} (${tariff.service_type}): base Rp${tariff.base_fare}, /km Rp${tariff.per_km_rate}`,
        "tariff",
        tariff.id
      );
      res.json({ tariff });
    })
  );
  app.get(
    "/api/admin/audit-logs",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const rawCat = typeof req.query.category === "string" ? req.query.category : void 0;
      const validCategories = /* @__PURE__ */ new Set([
        "order",
        "driver",
        "tarif",
        "promo",
        "produk",
        "pembayaran",
        "pelanggan",
        "sistem"
      ]);
      const category = rawCat && validCategories.has(rawCat) ? rawCat : void 0;
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
      const logs = await repo.listAuditLogs({ category, limit });
      res.json({ logs });
    })
  );
  const csvCell = (val) => {
    const raw = val === null || val === void 0 ? "" : String(val);
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };
  app.get(
    "/api/admin/reports",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const rawFrom = typeof req.query.from === "string" ? req.query.from.trim() : "";
      const rawTo = typeof req.query.to === "string" ? req.query.to.trim() : "";
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;
      const fromDate = dateRe.test(rawFrom) ? rawFrom : "";
      const toDate = dateRe.test(rawTo) ? rawTo : "";
      const reportType = req.query.type === "orders" || req.query.type === "drivers" || req.query.type === "payments" ? req.query.type : "summary";
      const format = req.query.format === "csv" ? "csv" : "json";
      const inRange = (iso) => {
        const day = iso.slice(0, 10);
        if (fromDate && day < fromDate) return false;
        if (toDate && day > toDate) return false;
        return true;
      };
      const [ordersAll, driversAll, paymentsAll] = await Promise.all([
        repo.listAllOrders({ limit: 500 }),
        repo.listDrivers(),
        repo.listPayments()
      ]);
      const orders = ordersAll.filter((o) => inRange(o.created_at));
      const payments = paymentsAll.filter((p) => inRange(p.created_at));
      const drivers = driversAll.filter((d) => inRange(d.created_at));
      const revenuePaid = payments.filter((p) => p.status === "dibayar").reduce((acc, p) => acc + p.amount, 0);
      const revenuePending = payments.filter((p) => p.status === "menunggu").reduce((acc, p) => acc + p.amount, 0);
      const summary = {
        from: fromDate || null,
        to: toDate || null,
        totalOrders: orders.length,
        completedOrders: orders.filter((o) => o.status === "selesai").length,
        cancelledOrders: orders.filter((o) => o.status === "dibatalkan").length,
        activeOrders: orders.filter(
          (o) => o.status === "baru" || o.status === "diterima" || o.status === "menuju_jemput" || o.status === "berjalan"
        ).length,
        totalDrivers: drivers.length,
        verifiedDrivers: drivers.filter((d) => d.verified_by_admin).length,
        suspendedDrivers: drivers.filter((d) => !d.is_active).length,
        revenuePaid,
        revenuePending,
        totalPayments: payments.length,
        paidPayments: payments.filter((p) => p.status === "dibayar").length
      };
      if (format === "csv") {
        let lines = [];
        if (reportType === "drivers") {
          lines = [
            ["ID", "Nama", "Email", "HP", "Layanan", "Kendaraan", "Plat", "Kota", "Status", "Verifikasi", "Aktif", "Trip", "Rating", "Terdaftar"].map(csvCell).join(","),
            ...drivers.map(
              (d) => [
                d.user_id,
                d.full_name,
                d.email,
                d.phone || "",
                d.vehicle_type,
                d.vehicle_model,
                d.plate_number,
                d.city,
                d.status,
                d.verified_by_admin ? "disetujui" : "menunggu",
                d.is_active ? "aktif" : "suspend",
                d.total_trips,
                d.rating,
                d.created_at
              ].map(csvCell).join(",")
            )
          ];
        } else if (reportType === "payments") {
          lines = [
            ["ID Pembayaran", "ID Order", "Metode", "Jumlah", "Status", "Provider", "Referensi", "Dibayar Pada", "Dibuat"].map(csvCell).join(","),
            ...payments.map(
              (p) => [
                p.id,
                p.order_id,
                p.method,
                p.amount,
                p.status,
                p.provider || "manual",
                p.provider_reference || "",
                p.paid_at || "",
                p.created_at
              ].map(csvCell).join(",")
            )
          ];
        } else {
          lines = [
            ["Kode Order", "Layanan", "Status", "Metode Bayar", "Jarak (km)", "Subtotal", "Biaya Layanan", "Diskon", "Total", "Promo", "Jemput", "Tujuan", "Dibuat"].map(csvCell).join(","),
            ...orders.map(
              (o) => [
                o.order_code,
                o.service_type,
                o.status,
                o.payment_method,
                o.distance_km,
                o.subtotal_amount,
                o.service_fee,
                o.discount_amount,
                o.total_amount,
                o.promo_code || "",
                o.pickup_address || o.pickup_name || "",
                o.destination_address || o.destination_name || "",
                o.created_at
              ].map(csvCell).join(",")
            )
          ];
        }
        const filename = `kamojek-laporan-${reportType}-${fromDate || "awal"}-${toDate || "sekarang"}.csv`;
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        res.send("\uFEFF" + lines.join("\n"));
        return;
      }
      res.json({ summary, orders, drivers, payments });
    })
  );
  const getWalletLimits = () => ({
    minDeposit: config.wallet?.minDeposit ?? 1e4,
    maxDeposit: config.wallet?.maxDeposit ?? 1e7,
    minWithdrawal: config.wallet?.minWithdrawal ?? 2e4,
    maxWithdrawal: config.wallet?.maxWithdrawal ?? 1e7,
    withdrawFee: config.wallet?.withdrawFee ?? 0,
    gatewayActive: Boolean(config.payment?.configured),
    provider: config.payment?.providerName || "manual"
  });
  const generateWalletRef = (prefix) => {
    const datePart = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10).replace(/-/g, "");
    const randPart = crypto5.randomBytes(3).toString("hex").toUpperCase();
    return `${prefix}-${datePart}-${randPart}`;
  };
  app.get(
    "/api/driver/wallet",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const driverId = req.auth.sub;
      const [wallet, deposits, withdrawals, ledger] = await Promise.all([
        repo.getDriverWallet(driverId),
        repo.listWalletDeposits({ driverId, limit: 30 }),
        repo.listWalletWithdrawals({ driverId, limit: 30 }),
        repo.listWalletLedger({ driverId, limit: 50 })
      ]);
      res.json({
        wallet,
        config: getWalletLimits(),
        deposits,
        withdrawals,
        ledger
      });
    })
  );
  app.get(
    "/api/driver/wallet/ledger",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
      const ledger = await repo.listWalletLedger({ driverId: req.auth.sub, limit });
      res.json({ ledger });
    })
  );
  app.get(
    "/api/driver/wallet/deposits",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
      const rawStatus = typeof req.query.status === "string" ? req.query.status : "";
      const allowed = ["menunggu", "dibayar", "gagal", "kedaluwarsa"];
      const status = allowed.includes(rawStatus) ? rawStatus : void 0;
      const deposits = await repo.listWalletDeposits({ driverId: req.auth.sub, status, limit });
      res.json({ deposits });
    })
  );
  app.post(
    "/api/driver/wallet/deposits",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const parsed = createDepositSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const limits = getWalletLimits();
      if (parsed.data.amount < limits.minDeposit) {
        res.status(400).json({
          error: `Nominal deposit minimal Rp${limits.minDeposit.toLocaleString("id-ID")}.`
        });
        return;
      }
      if (parsed.data.amount > limits.maxDeposit) {
        res.status(400).json({
          error: `Nominal deposit maksimal Rp${limits.maxDeposit.toLocaleString("id-ID")}.`
        });
        return;
      }
      const referenceCode = generateWalletRef("DEP");
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1e3).toISOString();
      const instructions = {
        mode: parsed.data.method,
        reference: referenceCode,
        amount: parsed.data.amount,
        gatewayActive: limits.gatewayActive,
        note: limits.gatewayActive ? `Selesaikan pembayaran deposit melalui ${limits.provider} dengan kode referensi ${referenceCode}.` : "Permintaan deposit tercatat. Konfirmasi pembayaran akan diproses oleh admin (atau otomatis jika gateway pembayaran dikonfigurasi)."
      };
      const deposit = await repo.createWalletDeposit({
        referenceCode,
        driverId: req.auth.sub,
        amount: parsed.data.amount,
        method: parsed.data.method,
        provider: limits.provider,
        note: parsed.data.note ?? null,
        instructions,
        expiresAt
      });
      await repo.createAuditLog({
        actorUserId: req.auth.sub,
        actorEmail: req.auth.email,
        category: "pembayaran",
        action: "deposit_request",
        detail: `Driver mengajukan deposit ${referenceCode} sebesar Rp${deposit.amount.toLocaleString("id-ID")} (${deposit.method.toUpperCase()}).`,
        targetType: "wallet_deposit",
        targetId: deposit.id
      });
      res.status(201).json({ deposit, config: limits });
    })
  );
  app.get(
    "/api/driver/wallet/withdrawals",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
      const rawStatus = typeof req.query.status === "string" ? req.query.status : "";
      const allowed = ["menunggu", "disetujui", "ditolak", "dibayar"];
      const status = allowed.includes(rawStatus) ? rawStatus : void 0;
      const withdrawals = await repo.listWalletWithdrawals({
        driverId: req.auth.sub,
        status,
        limit
      });
      res.json({ withdrawals });
    })
  );
  app.post(
    "/api/driver/wallet/withdrawals",
    authMiddleware,
    requireRole("driver"),
    asyncHandler(async (req, res) => {
      const parsed = createWithdrawalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const limits = getWalletLimits();
      if (parsed.data.amount < limits.minWithdrawal) {
        res.status(400).json({
          error: `Nominal penarikan minimal Rp${limits.minWithdrawal.toLocaleString("id-ID")}.`
        });
        return;
      }
      if (parsed.data.amount > limits.maxWithdrawal) {
        res.status(400).json({
          error: `Nominal penarikan maksimal Rp${limits.maxWithdrawal.toLocaleString("id-ID")}.`
        });
        return;
      }
      const referenceCode = generateWalletRef("WD");
      const result = await repo.createWalletWithdrawalAtomic({
        referenceCode,
        driverId: req.auth.sub,
        amount: parsed.data.amount,
        fee: limits.withdrawFee,
        destinationType: parsed.data.destinationType,
        destinationChannel: parsed.data.destinationChannel,
        destinationAccount: parsed.data.destinationAccount,
        destinationName: parsed.data.destinationName,
        note: parsed.data.note ?? null
      });
      if (!result.ok) {
        res.status(400).json({
          error: `Saldo tidak mencukupi. Saldo tersedia: Rp${result.availableBalance.toLocaleString("id-ID")} (termasuk biaya admin Rp${limits.withdrawFee.toLocaleString("id-ID")}).`,
          availableBalance: result.availableBalance
        });
        return;
      }
      await repo.createAuditLog({
        actorUserId: req.auth.sub,
        actorEmail: req.auth.email,
        category: "pembayaran",
        action: "withdrawal_request",
        detail: `Driver mengajukan WD ${referenceCode} Rp${result.withdrawal.amount.toLocaleString("id-ID")} (biaya Rp${result.withdrawal.fee.toLocaleString("id-ID")}) ke ${result.withdrawal.destination_channel} ${result.withdrawal.destination_account}.`,
        targetType: "wallet_withdrawal",
        targetId: result.withdrawal.id
      });
      res.status(201).json({
        withdrawal: result.withdrawal,
        wallet: result.wallet,
        ledger: result.ledger
      });
    })
  );
  app.post(
    "/api/webhooks/wallet-deposit",
    asyncHandler(async (req, res) => {
      if (!config.payment?.webhookSecret) {
        res.status(503).json({
          error: "Webhook deposit belum dikonfigurasi pada server. Isi PAYMENT_WEBHOOK_SECRET terlebih dahulu."
        });
        return;
      }
      const headerSecret = (req.header("x-webhook-secret") || "").trim();
      const sigHeader = (req.header("x-signature") || "").trim();
      const rawBody = JSON.stringify(req.body || {});
      const expectedHmac = crypto5.createHmac("sha256", config.payment.webhookSecret).update(rawBody).digest("hex");
      const authorized = headerSecret && timingSafeCompare(headerSecret, config.payment.webhookSecret) || sigHeader && timingSafeCompare(sigHeader.toLowerCase(), expectedHmac.toLowerCase());
      if (!authorized) {
        res.status(401).json({ error: "Signature webhook deposit tidak valid." });
        return;
      }
      const parsed = walletDepositWebhookSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const deposit = parsed.data.depositId ? await repo.getWalletDepositById(parsed.data.depositId) : parsed.data.referenceCode ? await repo.getWalletDepositByRef(parsed.data.referenceCode) : null;
      if (!deposit) {
        res.status(404).json({ error: "Data deposit tidak ditemukan." });
        return;
      }
      const statusMap = {
        menunggu: "menunggu",
        dibayar: "dibayar",
        settlement: "dibayar",
        paid: "dibayar",
        gagal: "gagal",
        failed: "gagal",
        cancel: "gagal",
        kedaluwarsa: "kedaluwarsa",
        expire: "kedaluwarsa"
      };
      const nextStatus = statusMap[parsed.data.transactionStatus] || "menunggu";
      if (nextStatus === "menunggu") {
        res.json({ ok: true, idempotent: true, deposit });
        return;
      }
      const result = await repo.confirmWalletDepositAtomic({
        depositId: deposit.id,
        status: nextStatus,
        provider: parsed.data.provider || config.payment.providerName,
        providerReference: parsed.data.providerReference ?? void 0
      });
      if (!result.ok) {
        if (result.reason === "already_processed") {
          res.json({ ok: true, idempotent: true, deposit: result.deposit });
          return;
        }
        res.status(404).json({ error: "Data deposit tidak ditemukan." });
        return;
      }
      const notif = await repo.createNotification({
        userId: result.deposit.driver_id,
        title: `Deposit ${result.deposit.reference_code}`,
        body: result.deposit.status === "dibayar" ? `Saldo Rp${result.deposit.amount.toLocaleString("id-ID")} berhasil masuk ke dompet Anda.` : `Status deposit diperbarui menjadi "${result.deposit.status}".`,
        kind: "wallet"
      });
      hub.publishToUser(result.deposit.driver_id, "notification", notif);
      await repo.createAuditLog({
        actorUserId: null,
        actorEmail: "webhook@kamoj.system",
        category: "pembayaran",
        action: `deposit_webhook_${result.deposit.status}`,
        detail: `Webhook mengonfirmasi deposit ${result.deposit.reference_code} menjadi ${result.deposit.status}.`,
        targetType: "wallet_deposit",
        targetId: result.deposit.id
      });
      res.json({
        ok: true,
        deposit: result.deposit,
        wallet: result.wallet,
        ledger: result.ledger ?? null
      });
    })
  );
  app.get(
    "/api/admin/wallet/summary",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (_req, res) => {
      const summary = await repo.getAdminWalletSummary();
      res.json({ summary, config: getWalletLimits() });
    })
  );
  app.get(
    "/api/admin/wallet/wallets",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (_req, res) => {
      const wallets = await repo.listDriverWallets();
      res.json({ wallets });
    })
  );
  app.get(
    "/api/admin/wallet/deposits",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
      const rawStatus = typeof req.query.status === "string" ? req.query.status : "";
      const allowed = ["menunggu", "dibayar", "gagal", "kedaluwarsa"];
      const status = allowed.includes(rawStatus) ? rawStatus : void 0;
      const driverId = typeof req.query.driverId === "string" && uuidSchema.safeParse(req.query.driverId).success ? req.query.driverId : void 0;
      const deposits = await repo.listWalletDeposits({ driverId, status, limit });
      res.json({ deposits });
    })
  );
  app.post(
    "/api/admin/wallet/deposits/:id/confirm",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID deposit tidak valid." });
        return;
      }
      const parsed = confirmDepositSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const result = await repo.confirmWalletDepositAtomic({
        depositId: idCheck.data,
        status: parsed.data.status,
        actorId: req.auth.sub,
        providerReference: parsed.data.providerReference ?? void 0,
        note: parsed.data.note ?? void 0
      });
      if (!result.ok) {
        if (result.reason === "not_found") {
          res.status(404).json({ error: "Data deposit tidak ditemukan." });
          return;
        }
        res.status(409).json({
          error: `Deposit sudah pernah diproses dengan status "${result.deposit?.status}". Tidak dapat diproses ulang.`,
          deposit: result.deposit
        });
        return;
      }
      const notif = await repo.createNotification({
        userId: result.deposit.driver_id,
        title: `Deposit ${result.deposit.reference_code}`,
        body: result.deposit.status === "dibayar" ? `Deposit Rp${result.deposit.amount.toLocaleString("id-ID")} dikonfirmasi. Saldo dompet telah bertambah.` : `Deposit Anda ditandai "${result.deposit.status}".`,
        kind: "wallet"
      });
      hub.publishToUser(result.deposit.driver_id, "notification", notif);
      await repo.createAuditLog({
        actorUserId: req.auth.sub,
        actorEmail: req.auth.email,
        category: "pembayaran",
        action: `admin_deposit_${result.deposit.status}`,
        detail: `Admin memproses deposit ${result.deposit.reference_code} (Rp${result.deposit.amount.toLocaleString("id-ID")}) menjadi "${result.deposit.status}".`,
        targetType: "wallet_deposit",
        targetId: result.deposit.id
      });
      res.json({
        deposit: result.deposit,
        wallet: result.wallet,
        ledger: result.ledger ?? null
      });
    })
  );
  app.get(
    "/api/admin/wallet/withdrawals",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
      const rawStatus = typeof req.query.status === "string" ? req.query.status : "";
      const allowed = ["menunggu", "disetujui", "ditolak", "dibayar"];
      const status = allowed.includes(rawStatus) ? rawStatus : void 0;
      const driverId = typeof req.query.driverId === "string" && uuidSchema.safeParse(req.query.driverId).success ? req.query.driverId : void 0;
      const withdrawals = await repo.listWalletWithdrawals({ driverId, status, limit });
      res.json({ withdrawals });
    })
  );
  app.post(
    "/api/admin/wallet/withdrawals/:id/review",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: "ID penarikan tidak valid." });
        return;
      }
      const parsed = reviewWithdrawalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const result = await repo.reviewWalletWithdrawalAtomic({
        withdrawalId: idCheck.data,
        status: parsed.data.status,
        reviewedBy: req.auth.sub,
        adminNote: parsed.data.adminNote ?? void 0,
        proofReference: parsed.data.proofReference ?? void 0
      });
      if (!result.ok) {
        if (result.reason === "not_found") {
          res.status(404).json({ error: "Data penarikan tidak ditemukan." });
          return;
        }
        res.status(409).json({
          error: `Penarikan sudah diproses dengan status "${result.withdrawal?.status}" dan tidak dapat diubah lagi.`,
          withdrawal: result.withdrawal
        });
        return;
      }
      const msgByStatus = {
        disetujui: `Pengajuan WD ${result.withdrawal.reference_code} sebesar Rp${result.withdrawal.amount.toLocaleString("id-ID")} telah disetujui admin dan sedang diproses transfer.`,
        ditolak: `Pengajuan WD ${result.withdrawal.reference_code} ditolak. Saldo sebesar Rp${result.withdrawal.total_deducted.toLocaleString("id-ID")} telah dikembalikan ke dompet Anda.`,
        dibayar: `WD ${result.withdrawal.reference_code} sebesar Rp${result.withdrawal.amount.toLocaleString("id-ID")} telah ditransfer ke ${result.withdrawal.destination_channel} ${result.withdrawal.destination_account}.`
      };
      const notif = await repo.createNotification({
        userId: result.withdrawal.driver_id,
        title: `Penarikan Saldo ${result.withdrawal.reference_code}`,
        body: msgByStatus[result.withdrawal.status],
        kind: "wallet"
      });
      hub.publishToUser(result.withdrawal.driver_id, "notification", notif);
      await repo.createAuditLog({
        actorUserId: req.auth.sub,
        actorEmail: req.auth.email,
        category: "pembayaran",
        action: `admin_withdrawal_${result.withdrawal.status}`,
        detail: `Admin memperbarui WD ${result.withdrawal.reference_code} (Rp${result.withdrawal.amount.toLocaleString("id-ID")}) menjadi "${result.withdrawal.status}"${parsed.data.proofReference ? ` (Ref: ${parsed.data.proofReference})` : ""}.`,
        targetType: "wallet_withdrawal",
        targetId: result.withdrawal.id
      });
      res.json({
        withdrawal: result.withdrawal,
        wallet: result.wallet,
        ledger: result.ledger ?? null
      });
    })
  );
  app.get(
    "/api/admin/wallet/ledger",
    authMiddleware,
    requireRole("admin"),
    asyncHandler(async (req, res) => {
      const limit = Math.min(300, Math.max(1, Number(req.query.limit) || 150));
      const driverId = typeof req.query.driverId === "string" && uuidSchema.safeParse(req.query.driverId).success ? req.query.driverId : void 0;
      const ledger = await repo.listWalletLedger({ driverId, limit });
      res.json({ ledger });
    })
  );
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Endpoint tidak ditemukan." });
  });
  if (hasWebDist) {
    app.use(
      express.static(resolvedStaticDir, {
        index: false,
        maxAge: "1d",
        setHeaders: (res, filePath) => {
          if (filePath.endsWith("index.html")) {
            res.setHeader("Cache-Control", "no-cache");
          }
        }
      })
    );
  }
  app.get("*", (req, res, next) => {
    if (req.path === "/api" || req.path.startsWith("/api/")) {
      next();
      return;
    }
    if (hasWebDist) {
      if (req.path !== "/" && STATIC_ASSET_EXT_RE.test(req.path)) {
        res.status(404).json({ error: "File statis tidak ditemukan." });
        return;
      }
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(indexHtmlPath);
      return;
    }
    if (req.path === "/") {
      res.status(200).json({
        status: "ok",
        nama: "KamOjek",
        versi: config.appVersion || "1.0.0",
        database: databaseConfigured === false ? "belum_terhubung" : "terhubung",
        pesan: "Server KamOjek aktif. Jalankan build web (npm run build) untuk menampilkan antarmuka.",
        health: "/health",
        apiHealth: "/api/health",
        waktu: (/* @__PURE__ */ new Date()).toISOString()
      });
      return;
    }
    next();
  });
  app.use((_req, res) => {
    res.status(404).json({ error: "Endpoint tidak ditemukan." });
  });
  app.use(
    (err, _req, res, _next) => {
      if (err.code === "LIMIT_FILE_SIZE") {
        res.status(400).json({ error: "Ukuran file melebihi batas maksimal 2 MB." });
        return;
      }
      if (err.message === "Origin tidak diizinkan oleh CORS.") {
        res.status(403).json({ error: err.message });
        return;
      }
      if (err.code === "23505") {
        res.status(409).json({ error: "Data sudah terdaftar." });
        return;
      }
      if (err.message.includes("Format file") || err.message.includes("Isi file") || err.message.includes("File upload")) {
        res.status(400).json({ error: err.message });
        return;
      }
      logError("Unhandled API error", { message: err.message, code: err.code });
      res.status(err.status || 500).json({ error: "Terjadi kesalahan pada server." });
    }
  );
  return app;
}

// server/repositories/memoryRepository.ts
import crypto6 from "crypto";
import fs3 from "fs";
import path4 from "path";
function nowIso() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
var MemoryRepository = class {
  constructor(options) {
    this.users = /* @__PURE__ */ new Map();
    this.drivers = /* @__PURE__ */ new Map();
    this.driverApplications = /* @__PURE__ */ new Map();
    this.tariffs = /* @__PURE__ */ new Map();
    this.products = /* @__PURE__ */ new Map();
    this.promos = /* @__PURE__ */ new Map();
    this.cartItems = /* @__PURE__ */ new Map();
    this.orders = /* @__PURE__ */ new Map();
    this.history = [];
    this.ratings = /* @__PURE__ */ new Map();
    this.payments = /* @__PURE__ */ new Map();
    this.uploads = /* @__PURE__ */ new Map();
    this.chats = [];
    this.notifications = /* @__PURE__ */ new Map();
    this.pushSubscriptions = /* @__PURE__ */ new Map();
    this.passwordResets = /* @__PURE__ */ new Map();
    this.auditLogs = [];
    this.driverWallets = /* @__PURE__ */ new Map();
    this.walletDeposits = /* @__PURE__ */ new Map();
    this.walletWithdrawals = /* @__PURE__ */ new Map();
    this.walletLedger = [];
    this.persistFilePath = options?.persistFilePath ? path4.resolve(options.persistFilePath) : null;
    if (this.persistFilePath && this.loadFromFile(this.persistFilePath)) {
      return;
    }
    this.seedDefaults();
    this.flushToFile();
  }
  loadFromFile(filePath) {
    try {
      if (!fs3.existsSync(filePath)) return false;
      const raw = fs3.readFileSync(filePath, "utf8");
      if (!raw.trim()) return false;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.users)) this.users = new Map(parsed.users);
      if (Array.isArray(parsed.drivers)) this.drivers = new Map(parsed.drivers);
      if (Array.isArray(parsed.driverApplications)) {
        this.driverApplications = new Map(parsed.driverApplications);
      }
      if (Array.isArray(parsed.tariffs)) this.tariffs = new Map(parsed.tariffs);
      if (Array.isArray(parsed.products)) this.products = new Map(parsed.products);
      if (Array.isArray(parsed.promos)) this.promos = new Map(parsed.promos);
      if (Array.isArray(parsed.cartItems)) this.cartItems = new Map(parsed.cartItems);
      if (Array.isArray(parsed.orders)) this.orders = new Map(parsed.orders);
      if (Array.isArray(parsed.history)) this.history = parsed.history;
      if (Array.isArray(parsed.ratings)) this.ratings = new Map(parsed.ratings);
      if (Array.isArray(parsed.payments)) this.payments = new Map(parsed.payments);
      if (Array.isArray(parsed.uploads)) this.uploads = new Map(parsed.uploads);
      if (Array.isArray(parsed.chats)) this.chats = parsed.chats;
      if (Array.isArray(parsed.notifications)) {
        this.notifications = new Map(parsed.notifications);
      }
      if (Array.isArray(parsed.pushSubscriptions)) {
        this.pushSubscriptions = new Map(parsed.pushSubscriptions);
      }
      if (Array.isArray(parsed.passwordResets)) {
        this.passwordResets = new Map(parsed.passwordResets);
      }
      if (Array.isArray(parsed.auditLogs)) {
        this.auditLogs = parsed.auditLogs;
      }
      if (Array.isArray(parsed.driverWallets)) {
        this.driverWallets = new Map(parsed.driverWallets);
      }
      if (Array.isArray(parsed.walletDeposits)) {
        this.walletDeposits = new Map(parsed.walletDeposits);
      }
      if (Array.isArray(parsed.walletWithdrawals)) {
        this.walletWithdrawals = new Map(parsed.walletWithdrawals);
      }
      if (Array.isArray(parsed.walletLedger)) {
        this.walletLedger = parsed.walletLedger;
      }
      if (this.tariffs.size === 0 || this.products.size === 0 || this.promos.size === 0) {
        this.seedDefaults();
        this.flushToFile();
      }
      return true;
    } catch {
      return false;
    }
  }
  flushToFile() {
    if (!this.persistFilePath) return;
    try {
      const dir = path4.dirname(this.persistFilePath);
      fs3.mkdirSync(dir, { recursive: true });
      const snapshot = {
        users: Array.from(this.users.entries()),
        drivers: Array.from(this.drivers.entries()),
        driverApplications: Array.from(this.driverApplications.entries()),
        tariffs: Array.from(this.tariffs.entries()),
        products: Array.from(this.products.entries()),
        promos: Array.from(this.promos.entries()),
        cartItems: Array.from(this.cartItems.entries()),
        orders: Array.from(this.orders.entries()),
        history: this.history,
        ratings: Array.from(this.ratings.entries()),
        payments: Array.from(this.payments.entries()),
        uploads: Array.from(this.uploads.entries()),
        chats: this.chats,
        notifications: Array.from(this.notifications.entries()),
        pushSubscriptions: Array.from(this.pushSubscriptions.entries()),
        passwordResets: Array.from(this.passwordResets.entries()),
        auditLogs: this.auditLogs,
        driverWallets: Array.from(this.driverWallets.entries()),
        walletDeposits: Array.from(this.walletDeposits.entries()),
        walletWithdrawals: Array.from(this.walletWithdrawals.entries()),
        walletLedger: this.walletLedger
      };
      const tmpPath = `${this.persistFilePath}.tmp`;
      fs3.writeFileSync(tmpPath, JSON.stringify(snapshot), "utf8");
      fs3.renameSync(tmpPath, this.persistFilePath);
    } catch {
    }
  }
  seedDefaults() {
    const ts = nowIso();
    const baseTariffs = [
      ["default", "Default Indonesia", "motor", 5e3, 2400, 8e3, 0],
      ["default", "Default Indonesia", "mobil", 1e4, 4500, 15e3, 0],
      ["default", "Default Indonesia", "kurir", 7e3, 2500, 9e3, 0],
      ["default", "Default Indonesia", "food", 5e3, 2200, 7e3, 2e3],
      ["jakarta", "Jakarta", "motor", 6e3, 2800, 1e4, 0],
      ["jakarta", "Jakarta", "mobil", 12e3, 5e3, 18e3, 0],
      ["jakarta", "Jakarta", "kurir", 8e3, 2900, 12e3, 0],
      ["jakarta", "Jakarta", "food", 6e3, 2500, 8e3, 2e3]
    ];
    for (const [regionCode, regionName, serviceType, baseFare, perKmRate, minFare, serviceFee] of baseTariffs) {
      const key = `${regionCode}:${serviceType}`;
      if (!this.tariffs.has(key)) {
        this.tariffs.set(key, {
          id: crypto6.randomUUID(),
          region_code: regionCode,
          region_name: regionName,
          service_type: serviceType,
          base_fare: baseFare,
          per_km_rate: perKmRate,
          min_fare: minFare,
          service_fee: serviceFee,
          is_active: true,
          created_at: ts,
          updated_at: ts
        });
      }
    }
    if (this.products.size === 0) {
      const seedProducts = [
        {
          slug: "wpap-potret-merah",
          product_type: "desain",
          category: "WPAP",
          title: "WPAP Potret Kontras Merah (Contoh)",
          description: "Desain contoh bergaya hitam-putih-merah KamOj.",
          price: 85e3,
          price_max: null,
          file_format: "PNG, PDF, AI",
          page_count: null,
          estimated_days: "2-3 hari",
          image_url: null,
          stock: null,
          is_sample: true,
          is_active: true
        },
        {
          slug: "paket-brand-logo-umkm",
          product_type: "jasa",
          category: "Logo UMKM",
          title: "Paket Logo & Identitas Brand",
          description: "Jasa pembuatan logo profesional + panduan warna & file vektor.",
          price: 15e4,
          price_max: 35e4,
          file_format: "AI, SVG, PNG",
          page_count: null,
          estimated_days: "2-4 hari",
          image_url: null,
          stock: null,
          is_sample: true,
          is_active: true
        },
        {
          slug: "ebook-grid-swiss",
          product_type: "ebook",
          category: "Desain",
          title: "Panduan Tata Letak Grid Modern",
          description: "E-book panduan praktis tata letak poster dan aplikasi.",
          price: 49e3,
          price_max: null,
          file_format: "PDF",
          page_count: 68,
          estimated_days: null,
          image_url: null,
          stock: null,
          is_sample: true,
          is_active: true
        },
        {
          slug: "food-ayam-geprek-nusantara",
          product_type: "food",
          category: "Ayam",
          title: "Ayam Geprek Sambal Korek + Nasi",
          description: "Paket menu populer restoran mitra KamOjek Food.",
          price: 22e3,
          price_max: null,
          file_format: null,
          page_count: null,
          estimated_days: "20 mnt",
          image_url: null,
          stock: 100,
          is_sample: true,
          is_active: true
        },
        {
          slug: "kurir-paket-kilat-sameday",
          product_type: "kurir",
          category: "Paket",
          title: "KamOjek Kurir Sameday Dalam Kota",
          description: "Layanan kirim dokumen & paket ukuran S/M/L dalam kota.",
          price: 12e3,
          price_max: 25e3,
          file_format: null,
          page_count: null,
          estimated_days: "1-2 jam",
          image_url: null,
          stock: null,
          is_sample: true,
          is_active: true
        }
      ];
      for (const p of seedProducts) {
        const id = crypto6.randomUUID();
        this.products.set(id, { ...p, id, created_at: ts, updated_at: ts });
      }
    }
    if (this.promos.size === 0) {
      const promo = {
        id: crypto6.randomUUID(),
        code: "KAMOJBARU",
        title: "Diskon Pengguna Baru 20%",
        discount_percent: 20,
        max_discount: 1e4,
        min_order_amount: 1e4,
        service_scope: "semua",
        valid_until: "2099-12-31",
        max_quota: 500,
        used_count: 0,
        is_active: true,
        created_at: ts,
        updated_at: ts
      };
      this.promos.set(promo.id, promo);
    }
  }
  async ping() {
    return true;
  }
  async close() {
    this.flushToFile();
  }
  async findUserByEmail(email) {
    const target = email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === target) return { ...u };
    }
    return null;
  }
  async findUserById(id) {
    const u = this.users.get(id);
    return u ? { ...u } : null;
  }
  async createUser(input) {
    const existing = await this.findUserByEmail(input.email);
    if (existing) {
      throw Object.assign(new Error("Email sudah terdaftar."), { code: "23505" });
    }
    if (input.driverProfile) {
      const plateUpper = input.driverProfile.plateNumber.toUpperCase();
      for (const d of this.drivers.values()) {
        if (d.plate_number.toUpperCase() === plateUpper) {
          throw Object.assign(new Error("Nomor plat sudah terdaftar."), { code: "23505" });
        }
      }
    }
    const ts = nowIso();
    const user = {
      id: crypto6.randomUUID(),
      email: input.email.toLowerCase(),
      phone: input.phone || null,
      full_name: input.fullName,
      avatar_url: null,
      password_hash: input.passwordHash,
      role: input.role,
      admin_role: input.role === "admin" ? input.adminRole || "Admin Operasional" : null,
      is_active: true,
      created_at: ts,
      updated_at: ts
    };
    this.users.set(user.id, user);
    let driverProfile;
    if (input.role === "driver" && input.driverProfile) {
      driverProfile = {
        user_id: user.id,
        vehicle_type: input.driverProfile.vehicleType,
        vehicle_model: input.driverProfile.vehicleModel,
        plate_number: input.driverProfile.plateNumber.toUpperCase(),
        city: input.driverProfile.city || "Jakarta",
        status: "offline",
        rating: 5,
        total_trips: 0,
        last_lat: null,
        last_lng: null,
        location_updated_at: null,
        verified_by_admin: false,
        created_at: ts,
        updated_at: ts
      };
      this.drivers.set(user.id, driverProfile);
    }
    this.flushToFile();
    return {
      user: { ...user },
      driverProfile: driverProfile ? { ...driverProfile } : void 0
    };
  }
  async updateUserProfile(userId, patch) {
    const u = this.users.get(userId);
    if (!u) return null;
    if (patch.fullName !== void 0) u.full_name = patch.fullName;
    if (patch.phone !== void 0) u.phone = patch.phone;
    if (patch.avatarUrl !== void 0) u.avatar_url = patch.avatarUrl;
    u.updated_at = nowIso();
    this.flushToFile();
    return { ...u };
  }
  async listUsers(filter) {
    return Array.from(this.users.values()).filter((u) => !filter?.role ? true : u.role === filter.role).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((u) => ({ ...u }));
  }
  async listAdmins() {
    return (await this.listUsers({ role: "admin" })).map((user) => ({
      ...user,
      admin_role: user.email.toLowerCase() === "alkencanistore@gmail.com" ? "Super Admin" : user.admin_role || "Admin Operasional"
    }));
  }
  async updateAdminMember(id, patch) {
    const user = this.users.get(id);
    if (!user || user.role !== "admin") return null;
    if (patch.adminRole !== void 0) user.admin_role = patch.adminRole;
    if (patch.isActive !== void 0) user.is_active = patch.isActive;
    user.updated_at = nowIso();
    this.flushToFile();
    return { ...user };
  }
  async syncAdminCredential(id, patch) {
    const user = this.users.get(id);
    if (!user) return null;
    if (patch.role !== void 0) user.role = patch.role;
    if (patch.adminRole !== void 0) user.admin_role = patch.adminRole;
    if (patch.isActive !== void 0) user.is_active = patch.isActive;
    if (patch.passwordHash !== void 0) user.password_hash = patch.passwordHash;
    if (patch.fullName !== void 0) user.full_name = patch.fullName;
    user.updated_at = nowIso();
    this.flushToFile();
    return { ...user };
  }
  async deleteAdminMember(id) {
    const user = this.users.get(id);
    if (!user || user.role !== "admin") return false;
    this.users.delete(id);
    this.flushToFile();
    return true;
  }
  async adminUpdateUser(userId, patch) {
    const u = this.users.get(userId);
    if (!u) return null;
    if (patch.isActive !== void 0) u.is_active = patch.isActive;
    if (patch.role !== void 0) u.role = patch.role;
    if (patch.fullName !== void 0) u.full_name = patch.fullName;
    u.updated_at = nowIso();
    this.flushToFile();
    return { ...u };
  }
  async getDriverProfile(userId) {
    const d = this.drivers.get(userId);
    return d ? { ...d } : null;
  }
  async updateDriverStatus(userId, patch) {
    const d = this.drivers.get(userId);
    if (!d) return null;
    const ts = nowIso();
    d.status = patch.status;
    if (patch.lat !== void 0 && patch.lng !== void 0) {
      d.last_lat = patch.lat;
      d.last_lng = patch.lng;
      d.location_updated_at = ts;
    }
    if (patch.city) d.city = patch.city;
    d.updated_at = ts;
    this.flushToFile();
    return { ...d };
  }
  async updateDriverLocation(userId, coords) {
    const d = this.drivers.get(userId);
    if (!d) return null;
    const ts = nowIso();
    d.last_lat = coords.lat;
    d.last_lng = coords.lng;
    d.location_updated_at = ts;
    if (coords.city) d.city = coords.city;
    d.updated_at = ts;
    this.flushToFile();
    return { ...d };
  }
  async listNearbyDrivers(params) {
    const out = [];
    for (const d of this.drivers.values()) {
      if (d.status !== "online") continue;
      if (d.last_lat === null || d.last_lng === null) continue;
      if (params.vehicleType && d.vehicle_type !== params.vehicleType) continue;
      const u = this.users.get(d.user_id);
      if (!u || !u.is_active) continue;
      const dist = haversineKm({ lat: params.lat, lng: params.lng }, { lat: d.last_lat, lng: d.last_lng });
      if (dist <= params.radiusKm) {
        out.push({
          user_id: d.user_id,
          full_name: u.full_name,
          vehicle_type: d.vehicle_type,
          vehicle_model: d.vehicle_model,
          plate_number: d.plate_number,
          city: d.city,
          status: d.status,
          rating: d.rating,
          lat: d.last_lat,
          lng: d.last_lng,
          distance_km: Number(dist.toFixed(2)),
          verified_by_admin: d.verified_by_admin,
          location_updated_at: d.location_updated_at
        });
      }
    }
    return out.sort((a, b) => a.distance_km - b.distance_km).slice(0, 30);
  }
  async listDrivers(filter) {
    const out = [];
    for (const d of this.drivers.values()) {
      if (filter?.status && d.status !== filter.status) continue;
      if (filter?.city && d.city.toLowerCase() !== filter.city.toLowerCase()) continue;
      const u = this.users.get(d.user_id);
      if (!u) continue;
      out.push({
        ...d,
        full_name: u.full_name,
        email: u.email,
        phone: u.phone,
        is_active: u.is_active
      });
    }
    return out;
  }
  async adminUpdateDriver(userId, patch) {
    const d = this.drivers.get(userId);
    const u = this.users.get(userId);
    if (!d || !u) return null;
    const ts = nowIso();
    if (patch.status !== void 0) d.status = patch.status;
    if (patch.verifiedByAdmin !== void 0) d.verified_by_admin = patch.verifiedByAdmin;
    if (patch.city !== void 0) d.city = patch.city;
    if (patch.vehicleModel !== void 0) d.vehicle_model = patch.vehicleModel;
    if (patch.isActive !== void 0) {
      u.is_active = patch.isActive;
      u.updated_at = ts;
      if (!patch.isActive) {
        d.status = "offline";
      }
    }
    d.updated_at = ts;
    this.flushToFile();
    return {
      ...d,
      full_name: u.full_name,
      email: u.email,
      phone: u.phone,
      is_active: u.is_active
    };
  }
  async submitDriverApplication(input) {
    const existing = await this.findUserByEmail(input.email);
    if (existing) {
      throw Object.assign(new Error("Email sudah terdaftar."), { code: "23505" });
    }
    const plateUpper = input.plateNumber.toUpperCase();
    for (const d of this.drivers.values()) {
      if (d.plate_number.toUpperCase() === plateUpper) {
        throw Object.assign(new Error("Nomor plat sudah terdaftar."), { code: "23505" });
      }
    }
    const ts = nowIso();
    const user = {
      id: crypto6.randomUUID(),
      email: input.email.toLowerCase(),
      phone: input.phone,
      full_name: input.fullName,
      avatar_url: input.documents?.fotoDiri?.url ?? null,
      password_hash: input.passwordHash,
      role: "driver",
      is_active: true,
      created_at: ts,
      updated_at: ts
    };
    this.users.set(user.id, user);
    const driverProfile = {
      user_id: user.id,
      vehicle_type: input.serviceType,
      vehicle_model: input.vehicleModel,
      plate_number: plateUpper,
      city: input.city,
      status: "offline",
      rating: 5,
      total_trips: 0,
      last_lat: null,
      last_lng: null,
      location_updated_at: null,
      verified_by_admin: false,
      created_at: ts,
      updated_at: ts
    };
    this.drivers.set(user.id, driverProfile);
    const record = {
      id: crypto6.randomUUID(),
      user_id: user.id,
      full_name: input.fullName,
      nik: input.nik,
      phone: input.phone,
      email: input.email.toLowerCase(),
      city: input.city,
      address: input.address,
      service_type: input.serviceType,
      vehicle_model: input.vehicleModel,
      vehicle_year: input.vehicleYear,
      vehicle_color: input.vehicleColor,
      plate_number: plateUpper,
      documents: input.documents,
      status: "menunggu",
      admin_note: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: ts,
      updated_at: ts
    };
    this.driverApplications.set(record.id, record);
    this.flushToFile();
    return {
      application: { ...record },
      user: { ...user },
      driverProfile: { ...driverProfile }
    };
  }
  async createPasswordReset(input) {
    const rec = {
      id: crypto6.randomUUID(),
      user_id: input.userId,
      email: input.email.toLowerCase(),
      token_hash: input.tokenHash,
      expires_at: input.expiresAt,
      used_at: null,
      created_at: nowIso()
    };
    this.passwordResets.set(rec.id, rec);
    this.flushToFile();
    return { ...rec };
  }
  async consumePasswordReset(input) {
    const emailLower = input.email.toLowerCase();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    let matched = null;
    for (const r of this.passwordResets.values()) {
      if (r.email === emailLower && r.token_hash === input.tokenHash && r.used_at === null && r.expires_at > now) {
        if (!matched || r.created_at > matched.created_at) {
          matched = r;
        }
      }
    }
    if (!matched) return false;
    const user = this.users.get(matched.user_id);
    if (!user) return false;
    user.password_hash = input.newPasswordHash;
    user.updated_at = now;
    matched.used_at = now;
    this.flushToFile();
    return true;
  }
  async listDriverApplications(filter) {
    return Array.from(this.driverApplications.values()).filter((a) => {
      if (filter?.userId && a.user_id !== filter.userId) return false;
      if (filter?.status && a.status !== filter.status) return false;
      return true;
    }).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((a) => ({ ...a }));
  }
  async reviewDriverApplication(appId, decision) {
    const app = this.driverApplications.get(appId);
    if (!app) return null;
    const ts = nowIso();
    app.status = decision.status;
    app.admin_note = decision.adminNote ?? null;
    app.reviewed_by = decision.reviewedBy;
    app.reviewed_at = ts;
    app.updated_at = ts;
    if (decision.status === "disetujui") {
      const linkedUser = (app.user_id ? this.users.get(app.user_id) : void 0) || Array.from(this.users.values()).find((u) => u.email.toLowerCase() === app.email.toLowerCase());
      if (linkedUser) {
        if (linkedUser.role === "customer") {
          linkedUser.role = "driver";
          linkedUser.updated_at = ts;
        }
        const existingDp = this.drivers.get(linkedUser.id);
        if (existingDp) {
          existingDp.vehicle_type = app.service_type;
          existingDp.vehicle_model = app.vehicle_model;
          existingDp.plate_number = app.plate_number;
          existingDp.city = app.city;
          existingDp.verified_by_admin = true;
          existingDp.updated_at = ts;
        } else {
          this.drivers.set(linkedUser.id, {
            user_id: linkedUser.id,
            vehicle_type: app.service_type,
            vehicle_model: app.vehicle_model,
            plate_number: app.plate_number,
            city: app.city,
            status: "offline",
            rating: 5,
            total_trips: 0,
            last_lat: null,
            last_lng: null,
            location_updated_at: null,
            verified_by_admin: true,
            created_at: ts,
            updated_at: ts
          });
        }
      }
    }
    this.flushToFile();
    return { ...app };
  }
  async listTariffs(regionCode) {
    const out = [];
    for (const t of this.tariffs.values()) {
      if (!regionCode || t.region_code === regionCode.toLowerCase()) {
        out.push({ ...t });
      }
    }
    return out;
  }
  async getTariff(regionCode, serviceType) {
    const direct = this.tariffs.get(`${regionCode.toLowerCase()}:${serviceType}`);
    if (direct && direct.is_active) return { ...direct };
    const fallback = this.tariffs.get(`default:${serviceType}`);
    return fallback && fallback.is_active ? { ...fallback } : null;
  }
  async upsertTariff(input) {
    const key = `${input.regionCode.toLowerCase()}:${input.serviceType}`;
    const existing = this.tariffs.get(key);
    const ts = nowIso();
    const record = {
      id: existing?.id || crypto6.randomUUID(),
      region_code: input.regionCode.toLowerCase(),
      region_name: input.regionName,
      service_type: input.serviceType,
      base_fare: input.baseFare,
      per_km_rate: input.perKmRate,
      min_fare: input.minFare,
      service_fee: input.serviceFee,
      is_active: input.isActive,
      created_at: existing?.created_at || ts,
      updated_at: ts
    };
    this.tariffs.set(key, record);
    this.flushToFile();
    return { ...record };
  }
  async listProducts(filter) {
    return Array.from(this.products.values()).filter((p) => {
      if (!filter?.includeInactive && !p.is_active) return false;
      if (filter?.productType && p.product_type !== filter.productType) return false;
      return true;
    }).map((p) => ({ ...p }));
  }
  async getProductById(id) {
    const p = this.products.get(id);
    return p ? { ...p } : null;
  }
  async upsertProduct(input) {
    const ts = nowIso();
    const id = input.id || crypto6.randomUUID();
    const existing = this.products.get(id);
    const record = {
      id,
      slug: input.slug || existing?.slug || null,
      product_type: input.productType,
      category: input.category,
      title: input.title,
      description: input.description,
      price: input.price,
      price_max: input.priceMax ?? null,
      file_format: input.fileFormat || null,
      page_count: input.pageCount ?? null,
      estimated_days: input.estimatedDays || null,
      image_url: input.imageUrl ?? existing?.image_url ?? null,
      stock: input.stock ?? existing?.stock ?? null,
      is_sample: input.isSample,
      is_active: input.isActive,
      created_at: existing?.created_at || ts,
      updated_at: ts
    };
    this.products.set(id, record);
    this.flushToFile();
    return { ...record };
  }
  async deleteProduct(id) {
    const deleted = this.products.delete(id);
    if (deleted) this.flushToFile();
    return deleted;
  }
  async listPromos(filter) {
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    return Array.from(this.promos.values()).filter((p) => {
      if (!filter?.includeInactive) {
        const hasQuota = p.max_quota === null || p.max_quota === void 0 || (p.used_count || 0) < p.max_quota;
        return p.is_active && p.valid_until >= today && hasQuota;
      }
      return true;
    }).map((p) => ({ ...p }));
  }
  async findActivePromoByCode(code) {
    const target = code.trim().toUpperCase();
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    for (const p of this.promos.values()) {
      if (p.code.toUpperCase() === target && p.is_active && p.valid_until >= today) {
        if (p.max_quota !== null && p.max_quota !== void 0 && (p.used_count || 0) >= p.max_quota) {
          return null;
        }
        return { ...p };
      }
    }
    return null;
  }
  async incrementPromoUsage(code) {
    const target = code.trim().toUpperCase();
    for (const p of this.promos.values()) {
      if (p.code.toUpperCase() === target) {
        if (p.max_quota !== null && p.max_quota !== void 0 && (p.used_count || 0) >= p.max_quota) {
          return false;
        }
        p.used_count = (p.used_count || 0) + 1;
        p.updated_at = nowIso();
        this.flushToFile();
        return true;
      }
    }
    return false;
  }
  async upsertPromo(input) {
    const ts = nowIso();
    const id = input.id || crypto6.randomUUID();
    const existing = this.promos.get(id);
    const record = {
      id,
      code: input.code.toUpperCase(),
      title: input.title,
      discount_percent: input.discountPercent,
      max_discount: input.maxDiscount ?? null,
      min_order_amount: input.minOrderAmount,
      service_scope: input.serviceScope,
      valid_until: input.validUntil,
      max_quota: input.maxQuota !== void 0 ? input.maxQuota : existing?.max_quota ?? null,
      used_count: existing?.used_count || 0,
      is_active: input.isActive,
      created_at: existing?.created_at || ts,
      updated_at: ts
    };
    this.promos.set(id, record);
    this.flushToFile();
    return { ...record };
  }
  async deletePromo(id) {
    const deleted = this.promos.delete(id);
    if (deleted) this.flushToFile();
    return deleted;
  }
  async listCartItems(userId) {
    const out = [];
    for (const item of this.cartItems.values()) {
      if (item.user_id !== userId) continue;
      const product = this.products.get(item.product_id);
      if (!product || !product.is_active) continue;
      out.push({ ...item, product: { ...product } });
    }
    return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  async addCartItem(input) {
    const ts = nowIso();
    for (const existing of this.cartItems.values()) {
      if (existing.user_id === input.userId && existing.product_id === input.productId && (existing.variant_label || null) === (input.variantLabel || null)) {
        existing.quantity = Math.min(50, existing.quantity + input.quantity);
        if (input.notes) existing.notes = input.notes;
        existing.updated_at = ts;
        this.flushToFile();
        return { ...existing };
      }
    }
    const record = {
      id: crypto6.randomUUID(),
      user_id: input.userId,
      product_id: input.productId,
      quantity: input.quantity,
      variant_label: input.variantLabel ?? null,
      notes: input.notes ?? null,
      created_at: ts,
      updated_at: ts
    };
    this.cartItems.set(record.id, record);
    this.flushToFile();
    return { ...record };
  }
  async updateCartItemQuantity(itemId, userId, quantity) {
    const item = this.cartItems.get(itemId);
    if (!item || item.user_id !== userId) return null;
    item.quantity = quantity;
    item.updated_at = nowIso();
    this.flushToFile();
    return { ...item };
  }
  async removeCartItem(itemId, userId) {
    const item = this.cartItems.get(itemId);
    if (!item || item.user_id !== userId) return false;
    this.cartItems.delete(itemId);
    this.flushToFile();
    return true;
  }
  async clearCart(userId) {
    for (const [id, item] of this.cartItems.entries()) {
      if (item.user_id === userId) this.cartItems.delete(id);
    }
    this.flushToFile();
  }
  async createOrder(input) {
    const ts = nowIso();
    const order = {
      id: crypto6.randomUUID(),
      order_code: input.orderCode,
      service_type: input.serviceType,
      customer_id: input.customerId,
      driver_id: null,
      product_id: input.productId ?? null,
      region_code: input.regionCode,
      pickup_name: input.pickupName ?? null,
      pickup_address: input.pickupAddress ?? null,
      pickup_lat: input.pickupLat ?? null,
      pickup_lng: input.pickupLng ?? null,
      destination_name: input.destinationName ?? null,
      destination_address: input.destinationAddress ?? null,
      destination_lat: input.destinationLat ?? null,
      destination_lng: input.destinationLng ?? null,
      distance_km: input.distanceKm,
      subtotal_amount: input.subtotalAmount,
      service_fee: input.serviceFee,
      discount_amount: input.discountAmount,
      total_amount: input.totalAmount,
      promo_code: input.promoCode ?? null,
      payment_method: input.paymentMethod,
      status: "baru",
      notes: input.notes ?? null,
      metadata: input.metadata || {},
      accepted_at: null,
      completed_at: null,
      cancelled_at: null,
      created_at: ts,
      updated_at: ts
    };
    this.orders.set(order.id, order);
    this.history.push({
      id: crypto6.randomUUID(),
      order_id: order.id,
      from_status: null,
      to_status: "baru",
      changed_by: input.customerId,
      changed_by_role: "customer",
      note: "Pesanan dibuat.",
      created_at: ts
    });
    const payment = {
      id: crypto6.randomUUID(),
      order_id: order.id,
      method: input.paymentMethod,
      amount: input.totalAmount,
      status: "menunggu",
      provider: null,
      provider_reference: null,
      instructions: {},
      expires_at: input.paymentMethod === "qris" || input.paymentMethod === "transfer" ? new Date(Date.now() + 30 * 60 * 1e3).toISOString() : null,
      paid_at: null,
      created_at: ts,
      updated_at: ts
    };
    this.payments.set(order.id, payment);
    this.flushToFile();
    return { order: { ...order }, payment: { ...payment } };
  }
  async getOrderById(id) {
    const o = this.orders.get(id);
    return o ? { ...o } : null;
  }
  async getOrderByCode(orderCode) {
    const target = orderCode.trim().toUpperCase();
    for (const o of this.orders.values()) {
      if (o.order_code.toUpperCase() === target) return { ...o };
    }
    return null;
  }
  async listOrdersForCustomer(customerId) {
    return Array.from(this.orders.values()).filter((o) => o.customer_id === customerId).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((o) => ({ ...o }));
  }
  async listOrdersForDriver(driverId) {
    return Array.from(this.orders.values()).filter((o) => o.driver_id === driverId).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((o) => ({ ...o }));
  }
  async listAvailableOrdersForDriver(vehicleType) {
    const allowedServices = vehicleType === "mobil" ? ["mobil"] : vehicleType === "kurir" ? ["kurir", "food"] : ["motor", "kurir", "food"];
    return Array.from(this.orders.values()).filter(
      (o) => o.status === "baru" && o.driver_id === null && allowedServices.includes(o.service_type)
    ).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((o) => ({ ...o }));
  }
  async listAllOrders(filter) {
    return Array.from(this.orders.values()).filter((o) => {
      if (filter?.serviceType && o.service_type !== filter.serviceType) return false;
      if (filter?.status && o.status !== filter.status) return false;
      return true;
    }).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, filter?.limit || 100).map((o) => ({ ...o }));
  }
  // Single-threaded atomic claim mirroring PostgreSQL UPDATE ... WHERE status='baru' AND driver_id IS NULL
  async claimOrderAtomic(orderId, driverId) {
    const driver = this.drivers.get(driverId);
    if (!driver || driver.status !== "online") {
      return { ok: false, reason: "driver_unavailable" };
    }
    const order = this.orders.get(orderId);
    if (!order) return { ok: false, reason: "not_found" };
    if (order.driver_id !== null) return { ok: false, reason: "already_claimed" };
    if (order.status !== "baru") return { ok: false, reason: "wrong_status" };
    const compatible = driver.vehicle_type === "mobil" ? order.service_type === "mobil" : driver.vehicle_type === "kurir" ? order.service_type === "kurir" || order.service_type === "food" : order.service_type === "motor" || order.service_type === "kurir" || order.service_type === "food";
    if (!compatible) return { ok: false, reason: "wrong_vehicle" };
    const ts = nowIso();
    order.driver_id = driverId;
    order.status = "diterima";
    order.accepted_at = ts;
    order.updated_at = ts;
    driver.status = "sibuk";
    driver.updated_at = ts;
    this.history.push({
      id: crypto6.randomUUID(),
      order_id: order.id,
      from_status: "baru",
      to_status: "diterima",
      changed_by: driverId,
      changed_by_role: "driver",
      note: "Order diterima oleh driver.",
      created_at: ts
    });
    this.flushToFile();
    return { ok: true, order: { ...order } };
  }
  async updateOrderStatus(orderId, toStatus, changedBy, changedByRole, note) {
    const order = this.orders.get(orderId);
    if (!order) return null;
    const fromStatus = order.status;
    const ts = nowIso();
    order.status = toStatus;
    order.updated_at = ts;
    if (toStatus === "selesai") {
      order.completed_at = ts;
      const payment = this.payments.get(orderId);
      if (payment && payment.method === "tunai") {
        payment.status = "dibayar";
        payment.paid_at = ts;
        payment.updated_at = ts;
      }
      if (order.driver_id) {
        const d = this.drivers.get(order.driver_id);
        if (d) {
          d.status = "online";
          d.total_trips += 1;
          d.updated_at = ts;
        }
      }
    }
    if (toStatus === "dibatalkan") {
      order.cancelled_at = ts;
      if (order.driver_id) {
        const d = this.drivers.get(order.driver_id);
        if (d && d.status === "sibuk") {
          d.status = "online";
          d.updated_at = ts;
        }
      }
    }
    this.history.push({
      id: crypto6.randomUUID(),
      order_id: orderId,
      from_status: fromStatus,
      to_status: toStatus,
      changed_by: changedBy,
      changed_by_role: changedByRole,
      note: note || null,
      created_at: ts
    });
    this.flushToFile();
    return { ...order };
  }
  async listOrderHistory(orderId) {
    return this.history.filter((h) => h.order_id === orderId).map((h) => ({ ...h }));
  }
  async upsertOrderRating(input) {
    const existing = this.ratings.get(input.orderId);
    const record = {
      id: existing?.id || crypto6.randomUUID(),
      order_id: input.orderId,
      customer_id: input.customerId,
      driver_id: input.driverId,
      rating: input.rating,
      tags: input.tags,
      comment: input.comment,
      created_at: existing?.created_at || nowIso()
    };
    this.ratings.set(input.orderId, record);
    if (input.driverId) {
      const driver = this.drivers.get(input.driverId);
      if (driver) {
        const driverRatings = Array.from(this.ratings.values()).filter(
          (r) => r.driver_id === input.driverId
        );
        const avg = driverRatings.reduce((acc, r) => acc + r.rating, 0) / Math.max(1, driverRatings.length);
        driver.rating = Number(avg.toFixed(2));
        driver.updated_at = nowIso();
      }
    }
    this.flushToFile();
    return { ...record };
  }
  async getOrderRating(orderId) {
    const r = this.ratings.get(orderId);
    return r ? { ...r } : null;
  }
  async getPaymentByOrderId(orderId) {
    const p = this.payments.get(orderId);
    return p ? { ...p } : null;
  }
  async listPayments(filter) {
    return Array.from(this.payments.values()).filter((p) => !filter?.status ? true : p.status === filter.status).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((p) => ({ ...p }));
  }
  async updatePaymentStatus(orderId, patch) {
    const p = this.payments.get(orderId);
    if (!p) return null;
    const ts = nowIso();
    if (patch.status !== void 0) {
      p.status = patch.status;
      if (patch.status === "dibayar" && !p.paid_at) {
        p.paid_at = ts;
      }
    }
    if (patch.method !== void 0) p.method = patch.method;
    if (patch.provider !== void 0) p.provider = patch.provider;
    if (patch.providerReference !== void 0) p.provider_reference = patch.providerReference;
    if (patch.instructions !== void 0) p.instructions = patch.instructions;
    if (patch.expiresAt !== void 0) p.expires_at = patch.expiresAt;
    p.updated_at = ts;
    this.flushToFile();
    return { ...p };
  }
  async updatePaymentById(paymentId, patch) {
    for (const p of this.payments.values()) {
      if (p.id === paymentId) {
        const ts = nowIso();
        p.status = patch.status;
        if (patch.status === "dibayar" && !p.paid_at) p.paid_at = ts;
        if (patch.providerReference !== void 0) p.provider_reference = patch.providerReference;
        p.updated_at = ts;
        this.flushToFile();
        return { ...p };
      }
    }
    return null;
  }
  async createUploadRecord(input) {
    const rec = {
      id: crypto6.randomUUID(),
      user_id: input.userId,
      category: input.category,
      file_name: input.fileName,
      mime_type: input.mimeType,
      size_bytes: input.sizeBytes,
      storage_driver: input.storageDriver,
      storage_key: input.storageKey,
      public_url: input.publicUrl,
      created_at: nowIso()
    };
    this.uploads.set(rec.id, rec);
    this.flushToFile();
    return { ...rec };
  }
  async listUploadsByUser(userId) {
    return Array.from(this.uploads.values()).filter((u) => u.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((u) => ({ ...u }));
  }
  async listChatMessages(orderId) {
    return this.chats.filter((c) => c.order_id === orderId).map((c) => ({ ...c }));
  }
  async addChatMessage(input) {
    const msg = {
      id: crypto6.randomUUID(),
      order_id: input.orderId,
      sender_id: input.senderId,
      sender_role: input.senderRole,
      body: input.body,
      created_at: nowIso()
    };
    this.chats.push(msg);
    this.flushToFile();
    return { ...msg };
  }
  async createNotification(input) {
    const rec = {
      id: crypto6.randomUUID(),
      user_id: input.userId,
      title: input.title,
      body: input.body,
      kind: input.kind,
      order_id: input.orderId ?? null,
      is_read: false,
      created_at: nowIso()
    };
    this.notifications.set(rec.id, rec);
    this.flushToFile();
    return { ...rec };
  }
  async listNotifications(userId, limit = 50) {
    return Array.from(this.notifications.values()).filter((n) => n.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit).map((n) => ({ ...n }));
  }
  async markNotificationRead(notificationId, userId) {
    const n = this.notifications.get(notificationId);
    if (!n || n.user_id !== userId) return false;
    n.is_read = true;
    this.flushToFile();
    return true;
  }
  async markAllNotificationsRead(userId) {
    let count = 0;
    for (const n of this.notifications.values()) {
      if (n.user_id === userId && !n.is_read) {
        n.is_read = true;
        count += 1;
      }
    }
    if (count > 0) this.flushToFile();
    return count;
  }
  async savePushSubscription(input) {
    const rec = {
      id: crypto6.randomUUID(),
      user_id: input.userId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      user_agent: input.userAgent ?? null,
      created_at: nowIso()
    };
    this.pushSubscriptions.set(input.endpoint, rec);
    this.flushToFile();
    return { ...rec };
  }
  async deletePushSubscription(userId, endpoint) {
    const sub = this.pushSubscriptions.get(endpoint);
    if (!sub || sub.user_id !== userId) return false;
    this.pushSubscriptions.delete(endpoint);
    this.flushToFile();
    return true;
  }
  async createAuditLog(input) {
    const rec = {
      id: crypto6.randomUUID(),
      actor_user_id: input.actorUserId,
      actor_email: input.actorEmail,
      category: input.category,
      action: input.action,
      detail: input.detail,
      target_type: input.targetType ?? null,
      target_id: input.targetId ?? null,
      created_at: nowIso()
    };
    this.auditLogs.unshift(rec);
    if (this.auditLogs.length > 500) {
      this.auditLogs = this.auditLogs.slice(0, 500);
    }
    this.flushToFile();
    return { ...rec };
  }
  async listAuditLogs(filter) {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    return this.auditLogs.filter((a) => !filter?.category ? true : a.category === filter.category).slice(0, limit).map((a) => ({ ...a }));
  }
  enrichDeposit(d) {
    const user = this.users.get(d.driver_id);
    return {
      ...d,
      instructions: { ...d.instructions },
      driver_name: user?.full_name,
      driver_email: user?.email
    };
  }
  enrichWithdrawal(w) {
    const user = this.users.get(w.driver_id);
    return {
      ...w,
      driver_name: user?.full_name,
      driver_email: user?.email
    };
  }
  enrichLedger(l) {
    const user = this.users.get(l.driver_id);
    return {
      ...l,
      driver_name: user?.full_name,
      driver_email: user?.email
    };
  }
  async ensureDriverWallet(driverId) {
    let wallet = this.driverWallets.get(driverId);
    if (!wallet) {
      wallet = {
        user_id: driverId,
        balance: 0,
        held_balance: 0,
        updated_at: nowIso()
      };
      this.driverWallets.set(driverId, wallet);
      this.flushToFile();
    }
    return { ...wallet };
  }
  async getDriverWallet(driverId) {
    return this.ensureDriverWallet(driverId);
  }
  async listDriverWallets() {
    const result = [];
    for (const user of this.users.values()) {
      if (user.role !== "driver") continue;
      const wallet = await this.ensureDriverWallet(user.id);
      const profile = this.drivers.get(user.id);
      result.push({
        user_id: user.id,
        balance: wallet.balance,
        held_balance: wallet.held_balance,
        updated_at: wallet.updated_at,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        vehicle_type: profile?.vehicle_type ?? null,
        plate_number: profile?.plate_number ?? null
      });
    }
    return result.sort((a, b) => b.balance - a.balance || a.full_name.localeCompare(b.full_name));
  }
  async createWalletDeposit(input) {
    await this.ensureDriverWallet(input.driverId);
    const ts = nowIso();
    const rec = {
      id: crypto6.randomUUID(),
      reference_code: input.referenceCode,
      driver_id: input.driverId,
      amount: Math.round(input.amount),
      method: input.method,
      status: "menunggu",
      provider: input.provider,
      provider_reference: input.providerReference ?? null,
      note: input.note ?? null,
      instructions: input.instructions ? { ...input.instructions } : {},
      expires_at: input.expiresAt ?? null,
      confirmed_by: null,
      paid_at: null,
      created_at: ts,
      updated_at: ts
    };
    this.walletDeposits.set(rec.id, rec);
    this.flushToFile();
    return this.enrichDeposit(rec);
  }
  async getWalletDepositById(id) {
    const rec = this.walletDeposits.get(id);
    return rec ? this.enrichDeposit(rec) : null;
  }
  async getWalletDepositByRef(referenceCode) {
    for (const rec of this.walletDeposits.values()) {
      if (rec.reference_code === referenceCode) {
        return this.enrichDeposit(rec);
      }
    }
    return null;
  }
  async listWalletDeposits(filter) {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    return Array.from(this.walletDeposits.values()).filter((d) => !filter?.driverId ? true : d.driver_id === filter.driverId).filter((d) => !filter?.status ? true : d.status === filter.status).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit).map((d) => this.enrichDeposit(d));
  }
  async confirmWalletDepositAtomic(input) {
    const deposit = this.walletDeposits.get(input.depositId);
    if (!deposit) return { ok: false, reason: "not_found" };
    if (deposit.status !== "menunggu") {
      return {
        ok: false,
        reason: "already_processed",
        deposit: this.enrichDeposit(deposit)
      };
    }
    let wallet = this.driverWallets.get(deposit.driver_id);
    if (!wallet) {
      wallet = {
        user_id: deposit.driver_id,
        balance: 0,
        held_balance: 0,
        updated_at: nowIso()
      };
      this.driverWallets.set(deposit.driver_id, wallet);
    }
    const ts = nowIso();
    deposit.status = input.status;
    deposit.confirmed_by = input.actorId ?? deposit.confirmed_by;
    if (input.provider) deposit.provider = input.provider;
    if (input.providerReference !== void 0) {
      deposit.provider_reference = input.providerReference ?? deposit.provider_reference;
    }
    if (input.note !== void 0 && input.note !== null) {
      deposit.note = input.note;
    }
    deposit.updated_at = ts;
    let ledger;
    if (input.status === "dibayar") {
      const balanceBefore = wallet.balance;
      const balanceAfter = balanceBefore + deposit.amount;
      wallet.balance = balanceAfter;
      wallet.updated_at = ts;
      deposit.paid_at = ts;
      ledger = {
        id: crypto6.randomUUID(),
        driver_id: deposit.driver_id,
        entry_type: "deposit_credit",
        direction: "credit",
        amount: deposit.amount,
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        held_before: wallet.held_balance,
        held_after: wallet.held_balance,
        reference_type: "deposit",
        reference_id: deposit.id,
        reference_code: deposit.reference_code,
        description: `Deposit saldo masuk (${deposit.method.toUpperCase()}) ${deposit.reference_code}`,
        actor_id: input.actorId ?? null,
        created_at: ts
      };
      this.walletLedger.unshift(ledger);
    }
    this.flushToFile();
    return {
      ok: true,
      deposit: this.enrichDeposit(deposit),
      wallet: { ...wallet },
      ...ledger ? { ledger: this.enrichLedger(ledger) } : {}
    };
  }
  async createWalletWithdrawalAtomic(input) {
    let wallet = this.driverWallets.get(input.driverId);
    if (!wallet) {
      wallet = {
        user_id: input.driverId,
        balance: 0,
        held_balance: 0,
        updated_at: nowIso()
      };
      this.driverWallets.set(input.driverId, wallet);
    }
    const amount = Math.round(input.amount);
    const fee = Math.max(0, Math.round(input.fee));
    const totalDeducted = amount + fee;
    if (wallet.balance < totalDeducted) {
      return {
        ok: false,
        reason: "insufficient_balance",
        availableBalance: wallet.balance
      };
    }
    const ts = nowIso();
    const balanceBefore = wallet.balance;
    const heldBefore = wallet.held_balance;
    wallet.balance = balanceBefore - totalDeducted;
    wallet.held_balance = heldBefore + totalDeducted;
    wallet.updated_at = ts;
    const withdrawal = {
      id: crypto6.randomUUID(),
      reference_code: input.referenceCode,
      driver_id: input.driverId,
      amount,
      fee,
      total_deducted: totalDeducted,
      net_amount: amount,
      destination_type: input.destinationType,
      destination_channel: input.destinationChannel,
      destination_account: input.destinationAccount,
      destination_name: input.destinationName,
      status: "menunggu",
      note: input.note ?? null,
      admin_note: null,
      proof_reference: null,
      reviewed_by: null,
      reviewed_at: null,
      paid_at: null,
      created_at: ts,
      updated_at: ts
    };
    this.walletWithdrawals.set(withdrawal.id, withdrawal);
    const ledger = {
      id: crypto6.randomUUID(),
      driver_id: input.driverId,
      entry_type: "withdraw_hold",
      direction: "debit",
      amount: totalDeducted,
      balance_before: balanceBefore,
      balance_after: wallet.balance,
      held_before: heldBefore,
      held_after: wallet.held_balance,
      reference_type: "withdrawal",
      reference_id: withdrawal.id,
      reference_code: withdrawal.reference_code,
      description: `Saldo ditahan untuk WD ${input.destinationChannel} ${input.destinationAccount}${fee > 0 ? ` (termasuk biaya Rp${fee.toLocaleString("id-ID")})` : ""}`,
      actor_id: input.driverId,
      created_at: ts
    };
    this.walletLedger.unshift(ledger);
    this.flushToFile();
    return {
      ok: true,
      withdrawal: this.enrichWithdrawal(withdrawal),
      wallet: { ...wallet },
      ledger: this.enrichLedger(ledger)
    };
  }
  async getWalletWithdrawalById(id) {
    const rec = this.walletWithdrawals.get(id);
    return rec ? this.enrichWithdrawal(rec) : null;
  }
  async listWalletWithdrawals(filter) {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    return Array.from(this.walletWithdrawals.values()).filter((w) => !filter?.driverId ? true : w.driver_id === filter.driverId).filter((w) => !filter?.status ? true : w.status === filter.status).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit).map((w) => this.enrichWithdrawal(w));
  }
  async reviewWalletWithdrawalAtomic(input) {
    const withdrawal = this.walletWithdrawals.get(input.withdrawalId);
    if (!withdrawal) return { ok: false, reason: "not_found" };
    if (withdrawal.status === "ditolak" || withdrawal.status === "dibayar") {
      return {
        ok: false,
        reason: "already_processed",
        withdrawal: this.enrichWithdrawal(withdrawal)
      };
    }
    if (withdrawal.status === "disetujui" && input.status === "disetujui") {
      return {
        ok: false,
        reason: "already_processed",
        withdrawal: this.enrichWithdrawal(withdrawal)
      };
    }
    let wallet = this.driverWallets.get(withdrawal.driver_id);
    if (!wallet) {
      wallet = {
        user_id: withdrawal.driver_id,
        balance: 0,
        held_balance: 0,
        updated_at: nowIso()
      };
      this.driverWallets.set(withdrawal.driver_id, wallet);
    }
    const ts = nowIso();
    let ledger;
    if (input.status === "ditolak") {
      const balanceBefore = wallet.balance;
      const heldBefore = wallet.held_balance;
      if (heldBefore < withdrawal.total_deducted) {
        return {
          ok: false,
          reason: "invalid_transition",
          withdrawal: this.enrichWithdrawal(withdrawal)
        };
      }
      wallet.balance = balanceBefore + withdrawal.total_deducted;
      wallet.held_balance = heldBefore - withdrawal.total_deducted;
      wallet.updated_at = ts;
      ledger = {
        id: crypto6.randomUUID(),
        driver_id: withdrawal.driver_id,
        entry_type: "withdraw_refund",
        direction: "credit",
        amount: withdrawal.total_deducted,
        balance_before: balanceBefore,
        balance_after: wallet.balance,
        held_before: heldBefore,
        held_after: wallet.held_balance,
        reference_type: "withdrawal",
        reference_id: withdrawal.id,
        reference_code: withdrawal.reference_code,
        description: `Pengembalian saldo WD ditolak (${withdrawal.reference_code})${input.adminNote ? `: ${input.adminNote}` : ""}`,
        actor_id: input.reviewedBy,
        created_at: ts
      };
      this.walletLedger.unshift(ledger);
    } else if (input.status === "dibayar") {
      const heldBefore = wallet.held_balance;
      if (heldBefore < withdrawal.total_deducted) {
        return {
          ok: false,
          reason: "invalid_transition",
          withdrawal: this.enrichWithdrawal(withdrawal)
        };
      }
      wallet.held_balance = heldBefore - withdrawal.total_deducted;
      wallet.updated_at = ts;
      withdrawal.paid_at = ts;
      ledger = {
        id: crypto6.randomUUID(),
        driver_id: withdrawal.driver_id,
        entry_type: "withdraw_payout",
        direction: "info",
        amount: withdrawal.total_deducted,
        balance_before: wallet.balance,
        balance_after: wallet.balance,
        held_before: heldBefore,
        held_after: wallet.held_balance,
        reference_type: "withdrawal",
        reference_id: withdrawal.id,
        reference_code: withdrawal.reference_code,
        description: `WD dicairkan ke ${withdrawal.destination_channel} ${withdrawal.destination_account}${input.proofReference ? ` (Ref: ${input.proofReference})` : ""}`,
        actor_id: input.reviewedBy,
        created_at: ts
      };
      this.walletLedger.unshift(ledger);
    }
    withdrawal.status = input.status;
    withdrawal.reviewed_by = input.reviewedBy;
    withdrawal.reviewed_at = ts;
    if (input.adminNote !== void 0) withdrawal.admin_note = input.adminNote;
    if (input.proofReference !== void 0) withdrawal.proof_reference = input.proofReference;
    withdrawal.updated_at = ts;
    this.flushToFile();
    return {
      ok: true,
      withdrawal: this.enrichWithdrawal(withdrawal),
      wallet: { ...wallet },
      ...ledger ? { ledger: this.enrichLedger(ledger) } : {}
    };
  }
  async listWalletLedger(filter) {
    const limit = Math.min(300, Math.max(1, filter?.limit || 100));
    return this.walletLedger.filter((l) => !filter?.driverId ? true : l.driver_id === filter.driverId).slice(0, limit).map((l) => this.enrichLedger(l));
  }
  async getAdminWalletSummary() {
    let totalBalance = 0;
    let totalHeldBalance = 0;
    for (const w of this.driverWallets.values()) {
      totalBalance += w.balance;
      totalHeldBalance += w.held_balance;
    }
    let pendingDepositsCount = 0;
    let pendingDepositsAmount = 0;
    let paidDepositsAmount = 0;
    for (const d of this.walletDeposits.values()) {
      if (d.status === "menunggu") {
        pendingDepositsCount += 1;
        pendingDepositsAmount += d.amount;
      } else if (d.status === "dibayar") {
        paidDepositsAmount += d.amount;
      }
    }
    let pendingWithdrawalsCount = 0;
    let pendingWithdrawalsAmount = 0;
    let approvedWithdrawalsCount = 0;
    let paidWithdrawalsAmount = 0;
    for (const w of this.walletWithdrawals.values()) {
      if (w.status === "menunggu") {
        pendingWithdrawalsCount += 1;
        pendingWithdrawalsAmount += w.amount;
      } else if (w.status === "disetujui") {
        approvedWithdrawalsCount += 1;
      } else if (w.status === "dibayar") {
        paidWithdrawalsAmount += w.amount;
      }
    }
    return {
      totalWallets: this.driverWallets.size,
      totalBalance,
      totalHeldBalance,
      pendingDepositsCount,
      pendingDepositsAmount,
      paidDepositsAmount,
      pendingWithdrawalsCount,
      pendingWithdrawalsAmount,
      approvedWithdrawalsCount,
      paidWithdrawalsAmount
    };
  }
};

// server/repositories/postgresRepository.ts
import pg from "pg";
var { Pool } = pg;
function mapOrder(row) {
  return {
    ...row,
    distance_km: Number(row.distance_km || 0),
    subtotal_amount: Number(row.subtotal_amount || 0),
    service_fee: Number(row.service_fee || 0),
    discount_amount: Number(row.discount_amount || 0),
    total_amount: Number(row.total_amount || 0),
    metadata: row.metadata || {}
  };
}
function mapTariff(row) {
  return {
    ...row,
    base_fare: Number(row.base_fare || 0),
    per_km_rate: Number(row.per_km_rate || 0),
    min_fare: Number(row.min_fare || 0),
    service_fee: Number(row.service_fee || 0)
  };
}
function mapProduct(row) {
  return {
    ...row,
    price: Number(row.price || 0),
    price_max: row.price_max === null || row.price_max === void 0 ? null : Number(row.price_max),
    image_url: row.image_url ?? null,
    stock: row.stock === null || row.stock === void 0 ? null : Number(row.stock)
  };
}
function mapPromo(row) {
  return {
    ...row,
    discount_percent: Number(row.discount_percent || 0),
    max_discount: row.max_discount === null || row.max_discount === void 0 ? null : Number(row.max_discount),
    min_order_amount: Number(row.min_order_amount || 0),
    max_quota: row.max_quota === null || row.max_quota === void 0 ? null : Number(row.max_quota),
    used_count: Number(row.used_count || 0),
    valid_until: row.valid_until instanceof Date ? row.valid_until.toISOString().slice(0, 10) : String(row.valid_until).slice(0, 10)
  };
}
function mapPayment(row) {
  return {
    ...row,
    amount: Number(row.amount || 0),
    instructions: row.instructions || {},
    expires_at: row.expires_at ? String(row.expires_at) : null
  };
}
function mapDriverProfile(row) {
  return {
    ...row,
    rating: Number(row.rating || 5),
    total_trips: Number(row.total_trips || 0),
    last_lat: row.last_lat === null || row.last_lat === void 0 ? null : Number(row.last_lat),
    last_lng: row.last_lng === null || row.last_lng === void 0 ? null : Number(row.last_lng)
  };
}
function mapDriverApplication(row) {
  return {
    ...row,
    documents: row.documents || {}
  };
}
function mapWallet(row) {
  return {
    user_id: String(row.user_id),
    balance: Number(row.balance || 0),
    held_balance: Number(row.held_balance || 0),
    updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at)
  };
}
function mapDeposit(row) {
  return {
    ...row,
    amount: Number(row.amount || 0),
    instructions: row.instructions || {},
    expires_at: row.expires_at ? String(row.expires_at) : null,
    paid_at: row.paid_at ? String(row.paid_at) : null,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at)
  };
}
function mapWithdrawal(row) {
  return {
    ...row,
    amount: Number(row.amount || 0),
    fee: Number(row.fee || 0),
    total_deducted: Number(row.total_deducted || 0),
    net_amount: Number(row.net_amount || 0),
    reviewed_at: row.reviewed_at ? String(row.reviewed_at) : null,
    paid_at: row.paid_at ? String(row.paid_at) : null,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at)
  };
}
function mapLedger(row) {
  return {
    ...row,
    amount: Number(row.amount || 0),
    balance_before: Number(row.balance_before || 0),
    balance_after: Number(row.balance_after || 0),
    held_before: Number(row.held_before || 0),
    held_after: Number(row.held_after || 0),
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at)
  };
}
function servicesForVehicle(vehicleType) {
  if (vehicleType === "mobil") return ["mobil"];
  if (vehicleType === "kurir") return ["kurir", "food"];
  return ["motor", "kurir", "food"];
}
var PostgresRepository = class {
  constructor(connectionString) {
    this.pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 3e4,
      connectionTimeoutMillis: 8e3,
      ssl: connectionString.includes("localhost") || connectionString.includes("127.0.0.1") ? void 0 : { rejectUnauthorized: false }
    });
  }
  async ping() {
    try {
      await this.pool.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }
  async close() {
    await this.pool.end();
  }
  async findUserByEmail(email) {
    const res = await this.pool.query(
      "SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [email]
    );
    return res.rows[0] || null;
  }
  async findUserById(id) {
    const res = await this.pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [id]);
    return res.rows[0] || null;
  }
  async createUser(input) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const userRes = await client.query(
        `INSERT INTO users (email, phone, full_name, password_hash, role, admin_role)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          input.email.toLowerCase(),
          input.phone || null,
          input.fullName,
          input.passwordHash,
          input.role,
          input.role === "admin" ? input.adminRole || "Admin Operasional" : "Admin Operasional"
        ]
      );
      const user = userRes.rows[0];
      let driverProfile;
      if (input.role === "driver" && input.driverProfile) {
        const dpRes = await client.query(
          `INSERT INTO driver_profiles (user_id, vehicle_type, vehicle_model, plate_number, city, status)
           VALUES ($1, $2, $3, $4, $5, 'offline')
           RETURNING *`,
          [
            user.id,
            input.driverProfile.vehicleType,
            input.driverProfile.vehicleModel,
            input.driverProfile.plateNumber.toUpperCase(),
            input.driverProfile.city || "Jakarta"
          ]
        );
        driverProfile = mapDriverProfile(dpRes.rows[0]);
      }
      await client.query("COMMIT");
      return { user, driverProfile };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async updateUserProfile(userId, patch) {
    const res = await this.pool.query(
      `UPDATE users
       SET full_name = COALESCE($2, full_name),
           phone = CASE WHEN $3 THEN $4 ELSE phone END,
           avatar_url = CASE WHEN $5 THEN $6 ELSE avatar_url END
       WHERE id = $1
       RETURNING *`,
      [
        userId,
        patch.fullName ?? null,
        patch.phone !== void 0,
        patch.phone ?? null,
        patch.avatarUrl !== void 0,
        patch.avatarUrl ?? null
      ]
    );
    return res.rows[0] || null;
  }
  async listUsers(filter) {
    const res = filter?.role ? await this.pool.query("SELECT * FROM users WHERE role = $1 ORDER BY created_at DESC", [
      filter.role
    ]) : await this.pool.query("SELECT * FROM users ORDER BY created_at DESC LIMIT 250");
    return res.rows;
  }
  async listAdmins() {
    const res = await this.pool.query(
      `SELECT * FROM users
       WHERE role = 'admin'
       ORDER BY created_at ASC`
    );
    return res.rows;
  }
  async updateAdminMember(id, patch) {
    const res = await this.pool.query(
      `UPDATE users
       SET admin_role = COALESCE($2, admin_role),
           is_active = COALESCE($3, is_active),
           updated_at = NOW()
       WHERE id = $1 AND role = 'admin'
       RETURNING *`,
      [id, patch.adminRole ?? null, patch.isActive ?? null]
    );
    return res.rows[0] || null;
  }
  async syncAdminCredential(id, patch) {
    const res = await this.pool.query(
      `UPDATE users
       SET role = COALESCE($2, role),
           admin_role = COALESCE($3, admin_role),
           is_active = COALESCE($4, is_active),
           password_hash = COALESCE($5, password_hash),
           full_name = COALESCE($6, full_name),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        patch.role ?? null,
        patch.adminRole ?? null,
        patch.isActive ?? null,
        patch.passwordHash ?? null,
        patch.fullName ?? null
      ]
    );
    return res.rows[0] || null;
  }
  async deleteAdminMember(id) {
    const res = await this.pool.query(
      `DELETE FROM users WHERE id = $1 AND role = 'admin'`,
      [id]
    );
    return (res.rowCount ?? 0) > 0;
  }
  async adminUpdateUser(userId, patch) {
    const res = await this.pool.query(
      `UPDATE users
       SET is_active = COALESCE($2, is_active),
           role = COALESCE($3, role),
           full_name = COALESCE($4, full_name)
       WHERE id = $1
       RETURNING *`,
      [userId, patch.isActive ?? null, patch.role ?? null, patch.fullName ?? null]
    );
    return res.rows[0] || null;
  }
  async getDriverProfile(userId) {
    const res = await this.pool.query(
      "SELECT * FROM driver_profiles WHERE user_id = $1 LIMIT 1",
      [userId]
    );
    return res.rows[0] ? mapDriverProfile(res.rows[0]) : null;
  }
  async updateDriverStatus(userId, patch) {
    const hasCoords = patch.lat !== void 0 && patch.lng !== void 0;
    const res = await this.pool.query(
      `UPDATE driver_profiles
       SET status = $2,
           last_lat = CASE WHEN $3 THEN $4 ELSE last_lat END,
           last_lng = CASE WHEN $3 THEN $5 ELSE last_lng END,
           location_updated_at = CASE WHEN $3 THEN NOW() ELSE location_updated_at END,
           city = COALESCE($6, city)
       WHERE user_id = $1
       RETURNING *`,
      [userId, patch.status, hasCoords, patch.lat ?? null, patch.lng ?? null, patch.city ?? null]
    );
    return res.rows[0] ? mapDriverProfile(res.rows[0]) : null;
  }
  async updateDriverLocation(userId, coords) {
    const res = await this.pool.query(
      `UPDATE driver_profiles
       SET last_lat = $2,
           last_lng = $3,
           location_updated_at = NOW(),
           city = COALESCE($4, city)
       WHERE user_id = $1
       RETURNING *`,
      [userId, coords.lat, coords.lng, coords.city ?? null]
    );
    return res.rows[0] ? mapDriverProfile(res.rows[0]) : null;
  }
  async listNearbyDrivers(params) {
    const clauses = [
      `dp.status = 'online'`,
      `dp.last_lat IS NOT NULL`,
      `dp.last_lng IS NOT NULL`,
      `u.is_active = TRUE`
    ];
    const queryParams = [];
    if (params.vehicleType) {
      queryParams.push(params.vehicleType);
      clauses.push(`dp.vehicle_type = $${queryParams.length}`);
    }
    const res = await this.pool.query(
      `SELECT dp.*, u.full_name
       FROM driver_profiles dp
       INNER JOIN users u ON u.id = dp.user_id
       WHERE ${clauses.join(" AND ")}`,
      queryParams
    );
    const nearby = [];
    for (const row of res.rows) {
      const lat = Number(row.last_lat);
      const lng = Number(row.last_lng);
      const dist = haversineKm({ lat: params.lat, lng: params.lng }, { lat, lng });
      if (dist <= params.radiusKm) {
        nearby.push({
          user_id: String(row.user_id),
          full_name: String(row.full_name),
          vehicle_type: row.vehicle_type,
          vehicle_model: String(row.vehicle_model),
          plate_number: String(row.plate_number),
          city: String(row.city),
          status: row.status,
          rating: Number(row.rating || 5),
          lat,
          lng,
          distance_km: Number(dist.toFixed(2)),
          verified_by_admin: Boolean(row.verified_by_admin),
          location_updated_at: row.location_updated_at ? String(row.location_updated_at) : null
        });
      }
    }
    return nearby.sort((a, b) => a.distance_km - b.distance_km).slice(0, 30);
  }
  async listDrivers(filter) {
    const clauses = [];
    const params = [];
    if (filter?.status) {
      params.push(filter.status);
      clauses.push(`dp.status = $${params.length}`);
    }
    if (filter?.city) {
      params.push(filter.city);
      clauses.push(`LOWER(dp.city) = LOWER($${params.length})`);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const res = await this.pool.query(
      `SELECT dp.*, u.full_name, u.email, u.phone, u.is_active
       FROM driver_profiles dp
       INNER JOIN users u ON u.id = dp.user_id
       ${where}
       ORDER BY dp.updated_at DESC`,
      params
    );
    return res.rows.map((r) => ({
      ...mapDriverProfile(r),
      full_name: String(r.full_name),
      email: String(r.email),
      phone: r.phone ? String(r.phone) : null,
      is_active: Boolean(r.is_active)
    }));
  }
  async adminUpdateDriver(userId, patch) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      if (patch.isActive !== void 0) {
        await client.query(`UPDATE users SET is_active = $2 WHERE id = $1`, [
          userId,
          patch.isActive
        ]);
      }
      const nextStatus = patch.isActive === false ? "offline" : patch.status ?? null;
      const dpRes = await client.query(
        `UPDATE driver_profiles
         SET status = COALESCE($2, status),
             verified_by_admin = COALESCE($3, verified_by_admin),
             city = COALESCE($4, city),
             vehicle_model = COALESCE($5, vehicle_model)
         WHERE user_id = $1
         RETURNING *`,
        [
          userId,
          nextStatus,
          patch.verifiedByAdmin ?? null,
          patch.city ?? null,
          patch.vehicleModel ?? null
        ]
      );
      if (dpRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return null;
      }
      const userRes = await client.query(
        `SELECT full_name, email, phone, is_active FROM users WHERE id = $1 LIMIT 1`,
        [userId]
      );
      if (userRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return null;
      }
      await client.query("COMMIT");
      const u = userRes.rows[0];
      return {
        ...mapDriverProfile(dpRes.rows[0]),
        full_name: String(u.full_name),
        email: String(u.email),
        phone: u.phone ? String(u.phone) : null,
        is_active: Boolean(u.is_active)
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async submitDriverApplication(input) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const userRes = await client.query(
        `INSERT INTO users (email, phone, full_name, avatar_url, password_hash, role)
         VALUES (LOWER($1), $2, $3, $4, $5, 'driver')
         RETURNING *`,
        [
          input.email,
          input.phone,
          input.fullName,
          input.documents?.fotoDiri?.url ?? null,
          input.passwordHash
        ]
      );
      const user = userRes.rows[0];
      const dpRes = await client.query(
        `INSERT INTO driver_profiles (user_id, vehicle_type, vehicle_model, plate_number, city, status, verified_by_admin)
         VALUES ($1, $2, $3, $4, $5, 'offline', FALSE)
         RETURNING *`,
        [
          user.id,
          input.serviceType,
          input.vehicleModel,
          input.plateNumber.toUpperCase(),
          input.city
        ]
      );
      const driverProfile = mapDriverProfile(dpRes.rows[0]);
      const appRes = await client.query(
        `INSERT INTO driver_applications (
           user_id, full_name, nik, phone, email, city, address,
           service_type, vehicle_model, vehicle_year, vehicle_color, plate_number, documents
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING *`,
        [
          user.id,
          input.fullName,
          input.nik,
          input.phone,
          input.email.toLowerCase(),
          input.city,
          input.address,
          input.serviceType,
          input.vehicleModel,
          input.vehicleYear,
          input.vehicleColor,
          input.plateNumber.toUpperCase(),
          JSON.stringify(input.documents || {})
        ]
      );
      const application = mapDriverApplication(appRes.rows[0]);
      await client.query("COMMIT");
      return { application, user, driverProfile };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async createPasswordReset(input) {
    const res = await this.pool.query(
      `INSERT INTO password_resets (user_id, email, token_hash, expires_at)
       VALUES ($1, LOWER($2), $3, $4)
       RETURNING *`,
      [input.userId, input.email, input.tokenHash, input.expiresAt]
    );
    return res.rows[0];
  }
  async consumePasswordReset(input) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const res = await client.query(
        `SELECT * FROM password_resets
         WHERE LOWER(email) = LOWER($1)
           AND token_hash = $2
           AND used_at IS NULL
           AND expires_at > NOW()
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [input.email, input.tokenHash]
      );
      if (res.rows.length === 0) {
        await client.query("ROLLBACK");
        return false;
      }
      const resetRow = res.rows[0];
      await client.query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [
        resetRow.user_id,
        input.newPasswordHash
      ]);
      await client.query(`UPDATE password_resets SET used_at = NOW() WHERE id = $1`, [
        resetRow.id
      ]);
      await client.query("COMMIT");
      return true;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async listDriverApplications(filter) {
    const clauses = [];
    const params = [];
    if (filter?.userId) {
      params.push(filter.userId);
      clauses.push(`user_id = $${params.length}`);
    }
    if (filter?.status) {
      params.push(filter.status);
      clauses.push(`status = $${params.length}`);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const res = await this.pool.query(
      `SELECT * FROM driver_applications ${where} ORDER BY created_at DESC LIMIT 200`,
      params
    );
    return res.rows.map(mapDriverApplication);
  }
  async reviewDriverApplication(appId, decision) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const res = await client.query(
        `UPDATE driver_applications
         SET status = $2,
             admin_note = $3,
             reviewed_by = $4,
             reviewed_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [appId, decision.status, decision.adminNote ?? null, decision.reviewedBy]
      );
      if (res.rows.length === 0) {
        await client.query("ROLLBACK");
        return null;
      }
      const app = mapDriverApplication(res.rows[0]);
      if (decision.status === "disetujui") {
        const userRes = app.user_id ? await client.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [app.user_id]) : await client.query("SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1", [
          app.email
        ]);
        const linkedUser = userRes.rows[0];
        if (linkedUser) {
          if (linkedUser.role === "customer") {
            await client.query(`UPDATE users SET role = 'driver' WHERE id = $1`, [linkedUser.id]);
          }
          await client.query(
            `INSERT INTO driver_profiles (
               user_id, vehicle_type, vehicle_model, plate_number, city, status, verified_by_admin
             ) VALUES ($1, $2, $3, $4, $5, 'offline', TRUE)
             ON CONFLICT (user_id)
             DO UPDATE SET
               vehicle_type = EXCLUDED.vehicle_type,
               vehicle_model = EXCLUDED.vehicle_model,
               plate_number = EXCLUDED.plate_number,
               city = EXCLUDED.city,
               verified_by_admin = TRUE`,
            [linkedUser.id, app.service_type, app.vehicle_model, app.plate_number, app.city]
          );
        }
      }
      await client.query("COMMIT");
      return app;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async listTariffs(regionCode) {
    const res = regionCode ? await this.pool.query(
      "SELECT * FROM tariffs WHERE region_code = LOWER($1) ORDER BY service_type ASC",
      [regionCode]
    ) : await this.pool.query(
      "SELECT * FROM tariffs ORDER BY region_code ASC, service_type ASC"
    );
    return res.rows.map(mapTariff);
  }
  async getTariff(regionCode, serviceType) {
    const res = await this.pool.query(
      `SELECT * FROM tariffs
       WHERE service_type = $2
         AND is_active = TRUE
         AND region_code IN (LOWER($1), 'default')
       ORDER BY CASE WHEN region_code = LOWER($1) THEN 0 ELSE 1 END
       LIMIT 1`,
      [regionCode, serviceType]
    );
    return res.rows[0] ? mapTariff(res.rows[0]) : null;
  }
  async upsertTariff(input) {
    const res = await this.pool.query(
      `INSERT INTO tariffs (region_code, region_name, service_type, base_fare, per_km_rate, min_fare, service_fee, is_active)
       VALUES (LOWER($1), $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (region_code, service_type)
       DO UPDATE SET
         region_name = EXCLUDED.region_name,
         base_fare = EXCLUDED.base_fare,
         per_km_rate = EXCLUDED.per_km_rate,
         min_fare = EXCLUDED.min_fare,
         service_fee = EXCLUDED.service_fee,
         is_active = EXCLUDED.is_active
       RETURNING *`,
      [
        input.regionCode,
        input.regionName,
        input.serviceType,
        input.baseFare,
        input.perKmRate,
        input.minFare,
        input.serviceFee,
        input.isActive
      ]
    );
    return mapTariff(res.rows[0]);
  }
  async listProducts(filter) {
    const clauses = [];
    const params = [];
    if (!filter?.includeInactive) {
      clauses.push("is_active = TRUE");
    }
    if (filter?.productType) {
      params.push(filter.productType);
      clauses.push(`product_type = $${params.length}`);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const res = await this.pool.query(
      `SELECT * FROM products ${where} ORDER BY created_at DESC`,
      params
    );
    return res.rows.map(mapProduct);
  }
  async getProductById(id) {
    const res = await this.pool.query("SELECT * FROM products WHERE id = $1 LIMIT 1", [id]);
    return res.rows[0] ? mapProduct(res.rows[0]) : null;
  }
  async upsertProduct(input) {
    if (input.id) {
      const res2 = await this.pool.query(
        `UPDATE products
         SET slug = COALESCE($2, slug),
             product_type = $3,
             category = $4,
             title = $5,
             description = $6,
             price = $7,
             price_max = $8,
             file_format = $9,
             page_count = $10,
             estimated_days = $11,
             image_url = COALESCE($12, image_url),
             stock = COALESCE($13, stock),
             is_sample = $14,
             is_active = $15
         WHERE id = $1
         RETURNING *`,
        [
          input.id,
          input.slug ?? null,
          input.productType,
          input.category,
          input.title,
          input.description,
          input.price,
          input.priceMax ?? null,
          input.fileFormat ?? null,
          input.pageCount ?? null,
          input.estimatedDays ?? null,
          input.imageUrl ?? null,
          input.stock ?? null,
          input.isSample,
          input.isActive
        ]
      );
      if (res2.rows[0]) return mapProduct(res2.rows[0]);
    }
    const res = await this.pool.query(
      `INSERT INTO products (slug, product_type, category, title, description, price, price_max, file_format, page_count, estimated_days, image_url, stock, is_sample, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [
        input.slug ?? null,
        input.productType,
        input.category,
        input.title,
        input.description,
        input.price,
        input.priceMax ?? null,
        input.fileFormat ?? null,
        input.pageCount ?? null,
        input.estimatedDays ?? null,
        input.imageUrl ?? null,
        input.stock ?? null,
        input.isSample,
        input.isActive
      ]
    );
    return mapProduct(res.rows[0]);
  }
  async deleteProduct(id) {
    const res = await this.pool.query("DELETE FROM products WHERE id = $1", [id]);
    return (res.rowCount || 0) > 0;
  }
  async listPromos(filter) {
    const res = filter?.includeInactive ? await this.pool.query("SELECT * FROM promos ORDER BY created_at DESC") : await this.pool.query(
      `SELECT * FROM promos
           WHERE is_active = TRUE
             AND valid_until >= CURRENT_DATE
             AND (max_quota IS NULL OR used_count < max_quota)
           ORDER BY created_at DESC`
    );
    return res.rows.map(mapPromo);
  }
  async findActivePromoByCode(code) {
    const res = await this.pool.query(
      `SELECT * FROM promos
       WHERE UPPER(code) = UPPER($1)
         AND is_active = TRUE
         AND valid_until >= CURRENT_DATE
         AND (max_quota IS NULL OR used_count < max_quota)
       LIMIT 1`,
      [code]
    );
    return res.rows[0] ? mapPromo(res.rows[0]) : null;
  }
  async incrementPromoUsage(code) {
    const res = await this.pool.query(
      `UPDATE promos
       SET used_count = used_count + 1
       WHERE UPPER(code) = UPPER($1)
         AND (max_quota IS NULL OR used_count < max_quota)`,
      [code]
    );
    return (res.rowCount || 0) > 0;
  }
  async upsertPromo(input) {
    if (input.id) {
      const res2 = await this.pool.query(
        `UPDATE promos
         SET code = UPPER($2),
             title = $3,
             discount_percent = $4,
             max_discount = $5,
             min_order_amount = $6,
             service_scope = $7,
             valid_until = $8,
             max_quota = $9,
             is_active = $10
         WHERE id = $1
         RETURNING *`,
        [
          input.id,
          input.code,
          input.title,
          input.discountPercent,
          input.maxDiscount ?? null,
          input.minOrderAmount,
          input.serviceScope,
          input.validUntil,
          input.maxQuota ?? null,
          input.isActive
        ]
      );
      if (res2.rows[0]) return mapPromo(res2.rows[0]);
    }
    const res = await this.pool.query(
      `INSERT INTO promos (code, title, discount_percent, max_discount, min_order_amount, service_scope, valid_until, max_quota, is_active)
       VALUES (UPPER($1), $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        input.code,
        input.title,
        input.discountPercent,
        input.maxDiscount ?? null,
        input.minOrderAmount,
        input.serviceScope,
        input.validUntil,
        input.maxQuota ?? null,
        input.isActive
      ]
    );
    return mapPromo(res.rows[0]);
  }
  async deletePromo(id) {
    const res = await this.pool.query("DELETE FROM promos WHERE id = $1", [id]);
    return (res.rowCount || 0) > 0;
  }
  async listCartItems(userId) {
    const res = await this.pool.query(
      `SELECT c.*, row_to_json(p.*) AS product_json
       FROM cart_items c
       INNER JOIN products p ON p.id = c.product_id
       WHERE c.user_id = $1 AND p.is_active = TRUE
       ORDER BY c.created_at DESC`,
      [userId]
    );
    return res.rows.map((row) => ({
      id: String(row.id),
      user_id: String(row.user_id),
      product_id: String(row.product_id),
      quantity: Number(row.quantity || 1),
      variant_label: row.variant_label ? String(row.variant_label) : null,
      notes: row.notes ? String(row.notes) : null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      product: mapProduct(row.product_json)
    }));
  }
  async addCartItem(input) {
    const existing = await this.pool.query(
      `SELECT * FROM cart_items
       WHERE user_id = $1 AND product_id = $2 AND COALESCE(variant_label, '') = COALESCE($3, '')
       LIMIT 1`,
      [input.userId, input.productId, input.variantLabel ?? null]
    );
    if (existing.rows[0]) {
      const nextQty = Math.min(50, Number(existing.rows[0].quantity || 0) + input.quantity);
      const upd = await this.pool.query(
        `UPDATE cart_items SET quantity = $2, notes = COALESCE($3, notes) WHERE id = $1 RETURNING *`,
        [existing.rows[0].id, nextQty, input.notes ?? null]
      );
      return upd.rows[0];
    }
    const res = await this.pool.query(
      `INSERT INTO cart_items (user_id, product_id, quantity, variant_label, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        input.userId,
        input.productId,
        input.quantity,
        input.variantLabel ?? null,
        input.notes ?? null
      ]
    );
    return res.rows[0];
  }
  async updateCartItemQuantity(itemId, userId, quantity) {
    const res = await this.pool.query(
      `UPDATE cart_items SET quantity = $3 WHERE id = $1 AND user_id = $2 RETURNING *`,
      [itemId, userId, quantity]
    );
    return res.rows[0] || null;
  }
  async removeCartItem(itemId, userId) {
    const res = await this.pool.query(
      `DELETE FROM cart_items WHERE id = $1 AND user_id = $2`,
      [itemId, userId]
    );
    return (res.rowCount || 0) > 0;
  }
  async clearCart(userId) {
    await this.pool.query(`DELETE FROM cart_items WHERE user_id = $1`, [userId]);
  }
  async createOrder(input) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const orderRes = await client.query(
        `INSERT INTO orders (
           order_code, service_type, customer_id, product_id, region_code,
           pickup_name, pickup_address, pickup_lat, pickup_lng,
           destination_name, destination_address, destination_lat, destination_lng,
           distance_km, subtotal_amount, service_fee, discount_amount, total_amount,
           promo_code, payment_method, status, notes, metadata
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'baru',$21,$22
         ) RETURNING *`,
        [
          input.orderCode,
          input.serviceType,
          input.customerId,
          input.productId ?? null,
          input.regionCode,
          input.pickupName ?? null,
          input.pickupAddress ?? null,
          input.pickupLat ?? null,
          input.pickupLng ?? null,
          input.destinationName ?? null,
          input.destinationAddress ?? null,
          input.destinationLat ?? null,
          input.destinationLng ?? null,
          input.distanceKm,
          input.subtotalAmount,
          input.serviceFee,
          input.discountAmount,
          input.totalAmount,
          input.promoCode ?? null,
          input.paymentMethod,
          input.notes ?? null,
          JSON.stringify(input.metadata || {})
        ]
      );
      const order = mapOrder(orderRes.rows[0]);
      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, changed_by_role, note)
         VALUES ($1, NULL, 'baru', $2, 'customer', 'Pesanan dibuat.')`,
        [order.id, input.customerId]
      );
      const expiresAt = input.paymentMethod === "qris" || input.paymentMethod === "transfer" ? new Date(Date.now() + 30 * 60 * 1e3).toISOString() : null;
      const payRes = await client.query(
        `INSERT INTO payments (order_id, method, amount, status, instructions, expires_at)
         VALUES ($1, $2, $3, 'menunggu', '{}'::jsonb, $4)
         RETURNING *`,
        [order.id, input.paymentMethod, input.totalAmount, expiresAt]
      );
      const payment = mapPayment(payRes.rows[0]);
      await client.query("COMMIT");
      return { order, payment };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async getOrderById(id) {
    const res = await this.pool.query("SELECT * FROM orders WHERE id = $1 LIMIT 1", [id]);
    return res.rows[0] ? mapOrder(res.rows[0]) : null;
  }
  async getOrderByCode(orderCode) {
    const res = await this.pool.query(
      "SELECT * FROM orders WHERE UPPER(order_code) = UPPER($1) LIMIT 1",
      [orderCode]
    );
    return res.rows[0] ? mapOrder(res.rows[0]) : null;
  }
  async listOrdersForCustomer(customerId) {
    const res = await this.pool.query(
      "SELECT * FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 100",
      [customerId]
    );
    return res.rows.map(mapOrder);
  }
  async listOrdersForDriver(driverId) {
    const res = await this.pool.query(
      "SELECT * FROM orders WHERE driver_id = $1 ORDER BY created_at DESC LIMIT 100",
      [driverId]
    );
    return res.rows.map(mapOrder);
  }
  async listAvailableOrdersForDriver(vehicleType) {
    const services = servicesForVehicle(vehicleType);
    const res = await this.pool.query(
      `SELECT * FROM orders
       WHERE status = 'baru'
         AND driver_id IS NULL
         AND service_type = ANY($1::text[])
       ORDER BY created_at ASC
       LIMIT 50`,
      [services]
    );
    return res.rows.map(mapOrder);
  }
  async listAllOrders(filter) {
    const clauses = [];
    const params = [];
    if (filter?.serviceType) {
      params.push(filter.serviceType);
      clauses.push(`service_type = $${params.length}`);
    }
    if (filter?.status) {
      params.push(filter.status);
      clauses.push(`status = $${params.length}`);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    params.push(filter?.limit || 100);
    const res = await this.pool.query(
      `SELECT * FROM orders ${where} ORDER BY created_at DESC LIMIT $${params.length}`,
      params
    );
    return res.rows.map(mapOrder);
  }
  async claimOrderAtomic(orderId, driverId) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const dpRes = await client.query(
        "SELECT * FROM driver_profiles WHERE user_id = $1 FOR UPDATE",
        [driverId]
      );
      const driver = dpRes.rows[0] ? mapDriverProfile(dpRes.rows[0]) : void 0;
      if (!driver || driver.status !== "online") {
        await client.query("ROLLBACK");
        return { ok: false, reason: "driver_unavailable" };
      }
      const services = servicesForVehicle(driver.vehicle_type);
      const updRes = await client.query(
        `UPDATE orders
         SET driver_id = $2, status = 'diterima', accepted_at = NOW()
         WHERE id = $1
           AND status = 'baru'
           AND driver_id IS NULL
           AND service_type = ANY($3::text[])
         RETURNING *`,
        [orderId, driverId, services]
      );
      if (updRes.rows.length === 0) {
        const checkRes = await client.query(
          "SELECT status, driver_id, service_type FROM orders WHERE id = $1",
          [orderId]
        );
        await client.query("ROLLBACK");
        if (checkRes.rows.length === 0) return { ok: false, reason: "not_found" };
        const existing = checkRes.rows[0];
        if (existing.driver_id) return { ok: false, reason: "already_claimed" };
        if (existing.status !== "baru") return { ok: false, reason: "wrong_status" };
        return { ok: false, reason: "wrong_vehicle" };
      }
      const order = mapOrder(updRes.rows[0]);
      await client.query(
        `UPDATE driver_profiles SET status = 'sibuk' WHERE user_id = $1`,
        [driverId]
      );
      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, changed_by_role, note)
         VALUES ($1, 'baru', 'diterima', $2, 'driver', 'Order diterima oleh driver.')`,
        [orderId, driverId]
      );
      await client.query("COMMIT");
      return { ok: true, order };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async updateOrderStatus(orderId, toStatus, changedBy, changedByRole, note) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const curRes = await client.query(
        "SELECT * FROM orders WHERE id = $1 FOR UPDATE",
        [orderId]
      );
      if (curRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return null;
      }
      const prev = mapOrder(curRes.rows[0]);
      const updRes = await client.query(
        `UPDATE orders
         SET status = $2,
             completed_at = CASE WHEN $2 = 'selesai' THEN NOW() ELSE completed_at END,
             cancelled_at = CASE WHEN $2 = 'dibatalkan' THEN NOW() ELSE cancelled_at END
         WHERE id = $1
         RETURNING *`,
        [orderId, toStatus]
      );
      const updated = mapOrder(updRes.rows[0]);
      if (toStatus === "selesai") {
        await client.query(
          `UPDATE payments SET status = 'dibayar', paid_at = NOW()
           WHERE order_id = $1 AND method = 'tunai'`,
          [orderId]
        );
        if (updated.driver_id) {
          await client.query(
            `UPDATE driver_profiles
             SET status = 'online', total_trips = total_trips + 1
             WHERE user_id = $1`,
            [updated.driver_id]
          );
        }
      } else if (toStatus === "dibatalkan" && updated.driver_id) {
        await client.query(
          `UPDATE driver_profiles
           SET status = 'online'
           WHERE user_id = $1 AND status = 'sibuk'`,
          [updated.driver_id]
        );
      }
      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, changed_by_role, note)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, prev.status, toStatus, changedBy, changedByRole, note ?? null]
      );
      await client.query("COMMIT");
      return updated;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async listOrderHistory(orderId) {
    const res = await this.pool.query(
      "SELECT * FROM order_status_history WHERE order_id = $1 ORDER BY created_at ASC",
      [orderId]
    );
    return res.rows;
  }
  async upsertOrderRating(input) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const res = await client.query(
        `INSERT INTO order_ratings (order_id, customer_id, driver_id, rating, tags, comment)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (order_id)
         DO UPDATE SET rating = EXCLUDED.rating, tags = EXCLUDED.tags, comment = EXCLUDED.comment
         RETURNING *`,
        [
          input.orderId,
          input.customerId,
          input.driverId,
          input.rating,
          JSON.stringify(input.tags || []),
          input.comment || ""
        ]
      );
      if (input.driverId) {
        await client.query(
          `UPDATE driver_profiles
           SET rating = COALESCE(
             (SELECT ROUND(AVG(rating)::numeric, 2) FROM order_ratings WHERE driver_id = $1),
             5.00
           )
           WHERE user_id = $1`,
          [input.driverId]
        );
      }
      await client.query("COMMIT");
      const row = res.rows[0];
      return {
        ...row,
        rating: Number(row.rating),
        tags: Array.isArray(row.tags) ? row.tags : []
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async getOrderRating(orderId) {
    const res = await this.pool.query("SELECT * FROM order_ratings WHERE order_id = $1 LIMIT 1", [
      orderId
    ]);
    if (!res.rows[0]) return null;
    const row = res.rows[0];
    return {
      ...row,
      rating: Number(row.rating),
      tags: Array.isArray(row.tags) ? row.tags : []
    };
  }
  async getPaymentByOrderId(orderId) {
    const res = await this.pool.query(
      "SELECT * FROM payments WHERE order_id = $1 LIMIT 1",
      [orderId]
    );
    return res.rows[0] ? mapPayment(res.rows[0]) : null;
  }
  async listPayments(filter) {
    const res = filter?.status ? await this.pool.query(
      "SELECT * FROM payments WHERE status = $1 ORDER BY created_at DESC LIMIT 200",
      [filter.status]
    ) : await this.pool.query("SELECT * FROM payments ORDER BY created_at DESC LIMIT 200");
    return res.rows.map(mapPayment);
  }
  async updatePaymentStatus(orderId, patch) {
    const res = await this.pool.query(
      `UPDATE payments
       SET status = COALESCE($2, status),
           method = COALESCE($3, method),
           provider = CASE WHEN $4 THEN $5 ELSE provider END,
           provider_reference = CASE WHEN $6 THEN $7 ELSE provider_reference END,
           instructions = COALESCE($8, instructions),
           expires_at = CASE WHEN $9 THEN $10 ELSE expires_at END,
           paid_at = CASE WHEN $2 = 'dibayar' AND paid_at IS NULL THEN NOW() ELSE paid_at END
       WHERE order_id = $1
       RETURNING *`,
      [
        orderId,
        patch.status ?? null,
        patch.method ?? null,
        patch.provider !== void 0,
        patch.provider ?? null,
        patch.providerReference !== void 0,
        patch.providerReference ?? null,
        patch.instructions !== void 0 ? JSON.stringify(patch.instructions) : null,
        patch.expiresAt !== void 0,
        patch.expiresAt ?? null
      ]
    );
    return res.rows[0] ? mapPayment(res.rows[0]) : null;
  }
  async updatePaymentById(paymentId, patch) {
    const res = await this.pool.query(
      `UPDATE payments
       SET status = $2,
           provider_reference = CASE WHEN $3 THEN $4 ELSE provider_reference END,
           paid_at = CASE WHEN $2 = 'dibayar' AND paid_at IS NULL THEN NOW() ELSE paid_at END
       WHERE id = $1
       RETURNING *`,
      [paymentId, patch.status, patch.providerReference !== void 0, patch.providerReference ?? null]
    );
    return res.rows[0] ? mapPayment(res.rows[0]) : null;
  }
  async createUploadRecord(input) {
    const res = await this.pool.query(
      `INSERT INTO uploads (user_id, category, file_name, mime_type, size_bytes, storage_driver, storage_key, public_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        input.userId,
        input.category,
        input.fileName,
        input.mimeType,
        input.sizeBytes,
        input.storageDriver,
        input.storageKey,
        input.publicUrl
      ]
    );
    return res.rows[0];
  }
  async listUploadsByUser(userId) {
    const res = await this.pool.query(
      "SELECT * FROM uploads WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100",
      [userId]
    );
    return res.rows;
  }
  async listChatMessages(orderId) {
    const res = await this.pool.query(
      "SELECT * FROM chat_messages WHERE order_id = $1 ORDER BY created_at ASC",
      [orderId]
    );
    return res.rows;
  }
  async addChatMessage(input) {
    const res = await this.pool.query(
      `INSERT INTO chat_messages (order_id, sender_id, sender_role, body)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [input.orderId, input.senderId, input.senderRole, input.body]
    );
    return res.rows[0];
  }
  async createNotification(input) {
    const res = await this.pool.query(
      `INSERT INTO notifications (user_id, title, body, kind, order_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [input.userId, input.title, input.body, input.kind, input.orderId ?? null]
    );
    return res.rows[0];
  }
  async listNotifications(userId, limit = 50) {
    const res = await this.pool.query(
      "SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2",
      [userId, limit]
    );
    return res.rows;
  }
  async markNotificationRead(notificationId, userId) {
    const res = await this.pool.query(
      "UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2",
      [notificationId, userId]
    );
    return (res.rowCount || 0) > 0;
  }
  async markAllNotificationsRead(userId) {
    const res = await this.pool.query(
      "UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE",
      [userId]
    );
    return res.rowCount || 0;
  }
  async savePushSubscription(input) {
    const res = await this.pool.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (endpoint)
       DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent
       RETURNING *`,
      [input.userId, input.endpoint, input.p256dh, input.auth, input.userAgent ?? null]
    );
    return res.rows[0];
  }
  async deletePushSubscription(userId, endpoint) {
    const res = await this.pool.query(
      "DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2",
      [userId, endpoint]
    );
    return (res.rowCount || 0) > 0;
  }
  async createAuditLog(input) {
    const res = await this.pool.query(
      `INSERT INTO audit_logs (actor_user_id, actor_email, category, action, detail, target_type, target_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        input.actorUserId,
        input.actorEmail,
        input.category,
        input.action,
        input.detail,
        input.targetType ?? null,
        input.targetId ?? null
      ]
    );
    return res.rows[0];
  }
  async listAuditLogs(filter) {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    const res = filter?.category ? await this.pool.query(
      `SELECT * FROM audit_logs WHERE category = $1 ORDER BY created_at DESC LIMIT $2`,
      [filter.category, limit]
    ) : await this.pool.query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1`, [
      limit
    ]);
    return res.rows;
  }
  async ensureDriverWallet(driverId) {
    await this.pool.query(
      `INSERT INTO driver_wallets (user_id, balance, held_balance)
       VALUES ($1, 0, 0)
       ON CONFLICT (user_id) DO NOTHING`,
      [driverId]
    );
    const res = await this.pool.query(`SELECT * FROM driver_wallets WHERE user_id = $1`, [
      driverId
    ]);
    return mapWallet(res.rows[0]);
  }
  async getDriverWallet(driverId) {
    return this.ensureDriverWallet(driverId);
  }
  async listDriverWallets() {
    const res = await this.pool.query(
      `SELECT u.id AS user_id,
              COALESCE(w.balance, 0) AS balance,
              COALESCE(w.held_balance, 0) AS held_balance,
              COALESCE(w.updated_at, u.created_at) AS updated_at,
              u.full_name,
              u.email,
              u.phone,
              dp.vehicle_type,
              dp.plate_number
       FROM users u
       LEFT JOIN driver_wallets w ON w.user_id = u.id
       LEFT JOIN driver_profiles dp ON dp.user_id = u.id
       WHERE u.role = 'driver'
       ORDER BY COALESCE(w.balance, 0) DESC, u.full_name ASC`
    );
    return res.rows.map((row) => ({
      ...mapWallet(row),
      full_name: String(row.full_name),
      email: String(row.email),
      phone: row.phone ? String(row.phone) : null,
      vehicle_type: row.vehicle_type ?? null,
      plate_number: row.plate_number ? String(row.plate_number) : null
    }));
  }
  async createWalletDeposit(input) {
    await this.ensureDriverWallet(input.driverId);
    const res = await this.pool.query(
      `INSERT INTO wallet_deposits
         (reference_code, driver_id, amount, method, status, provider, provider_reference, note, instructions, expires_at)
       VALUES ($1, $2, $3, $4, 'menunggu', $5, $6, $7, $8::jsonb, $9)
       RETURNING *`,
      [
        input.referenceCode,
        input.driverId,
        Math.round(input.amount),
        input.method,
        input.provider,
        input.providerReference ?? null,
        input.note ?? null,
        JSON.stringify(input.instructions || {}),
        input.expiresAt ?? null
      ]
    );
    return mapDeposit(res.rows[0]);
  }
  async getWalletDepositById(id) {
    const res = await this.pool.query(
      `SELECT d.*, u.full_name AS driver_name, u.email AS driver_email
       FROM wallet_deposits d
       LEFT JOIN users u ON u.id = d.driver_id
       WHERE d.id = $1`,
      [id]
    );
    return res.rows.length > 0 ? mapDeposit(res.rows[0]) : null;
  }
  async getWalletDepositByRef(referenceCode) {
    const res = await this.pool.query(
      `SELECT d.*, u.full_name AS driver_name, u.email AS driver_email
       FROM wallet_deposits d
       LEFT JOIN users u ON u.id = d.driver_id
       WHERE d.reference_code = $1`,
      [referenceCode]
    );
    return res.rows.length > 0 ? mapDeposit(res.rows[0]) : null;
  }
  async listWalletDeposits(filter) {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    const conditions = [];
    const params = [];
    if (filter?.driverId) {
      params.push(filter.driverId);
      conditions.push(`d.driver_id = $${params.length}`);
    }
    if (filter?.status) {
      params.push(filter.status);
      conditions.push(`d.status = $${params.length}`);
    }
    params.push(limit);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const res = await this.pool.query(
      `SELECT d.*, u.full_name AS driver_name, u.email AS driver_email
       FROM wallet_deposits d
       LEFT JOIN users u ON u.id = d.driver_id
       ${whereClause}
       ORDER BY d.created_at DESC
       LIMIT $${params.length}`,
      params
    );
    return res.rows.map(mapDeposit);
  }
  async confirmWalletDepositAtomic(input) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const depRes = await client.query(
        `SELECT * FROM wallet_deposits WHERE id = $1 FOR UPDATE`,
        [input.depositId]
      );
      if (depRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return { ok: false, reason: "not_found" };
      }
      const existing = mapDeposit(depRes.rows[0]);
      if (existing.status !== "menunggu") {
        await client.query("ROLLBACK");
        return { ok: false, reason: "already_processed", deposit: existing };
      }
      await client.query(
        `INSERT INTO driver_wallets (user_id, balance, held_balance)
         VALUES ($1, 0, 0)
         ON CONFLICT (user_id) DO NOTHING`,
        [existing.driver_id]
      );
      const walletRes = await client.query(
        `SELECT * FROM driver_wallets WHERE user_id = $1 FOR UPDATE`,
        [existing.driver_id]
      );
      const walletBefore = mapWallet(walletRes.rows[0]);
      const updDepRes = await client.query(
        `UPDATE wallet_deposits
         SET status = $2,
             confirmed_by = COALESCE($3, confirmed_by),
             provider = COALESCE($4, provider),
             provider_reference = COALESCE($5, provider_reference),
             note = COALESCE($6, note),
             paid_at = CASE WHEN $2 = 'dibayar' THEN NOW() ELSE paid_at END
         WHERE id = $1
         RETURNING *`,
        [
          input.depositId,
          input.status,
          input.actorId ?? null,
          input.provider ?? null,
          input.providerReference ?? null,
          input.note ?? null
        ]
      );
      const deposit = mapDeposit(updDepRes.rows[0]);
      let wallet = walletBefore;
      let ledger;
      if (input.status === "dibayar") {
        const balanceAfter = walletBefore.balance + existing.amount;
        const updWalletRes = await client.query(
          `UPDATE driver_wallets
           SET balance = $2, updated_at = NOW()
           WHERE user_id = $1
           RETURNING *`,
          [existing.driver_id, balanceAfter]
        );
        wallet = mapWallet(updWalletRes.rows[0]);
        const ledRes = await client.query(
          `INSERT INTO wallet_ledger
             (driver_id, entry_type, direction, amount, balance_before, balance_after, held_before, held_after, reference_type, reference_id, reference_code, description, actor_id)
           VALUES ($1, 'deposit_credit', 'credit', $2, $3, $4, $5, $5, 'deposit', $6, $7, $8, $9)
           RETURNING *`,
          [
            existing.driver_id,
            existing.amount,
            walletBefore.balance,
            balanceAfter,
            walletBefore.held_balance,
            existing.id,
            existing.reference_code,
            `Deposit saldo masuk (${existing.method.toUpperCase()}) ${existing.reference_code}`,
            input.actorId ?? null
          ]
        );
        ledger = mapLedger(ledRes.rows[0]);
      }
      await client.query("COMMIT");
      return { ok: true, deposit, wallet, ...ledger ? { ledger } : {} };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async createWalletWithdrawalAtomic(input) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO driver_wallets (user_id, balance, held_balance)
         VALUES ($1, 0, 0)
         ON CONFLICT (user_id) DO NOTHING`,
        [input.driverId]
      );
      const walletRes = await client.query(
        `SELECT * FROM driver_wallets WHERE user_id = $1 FOR UPDATE`,
        [input.driverId]
      );
      const walletBefore = mapWallet(walletRes.rows[0]);
      const amount = Math.round(input.amount);
      const fee = Math.max(0, Math.round(input.fee));
      const totalDeducted = amount + fee;
      if (walletBefore.balance < totalDeducted) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          reason: "insufficient_balance",
          availableBalance: walletBefore.balance
        };
      }
      const updWalletRes = await client.query(
        `UPDATE driver_wallets
         SET balance = balance - $2,
             held_balance = held_balance + $2,
             updated_at = NOW()
         WHERE user_id = $1 AND balance >= $2
         RETURNING *`,
        [input.driverId, totalDeducted]
      );
      if (updWalletRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          reason: "insufficient_balance",
          availableBalance: walletBefore.balance
        };
      }
      const wallet = mapWallet(updWalletRes.rows[0]);
      const wdRes = await client.query(
        `INSERT INTO wallet_withdrawals
           (reference_code, driver_id, amount, fee, total_deducted, net_amount, destination_type, destination_channel, destination_account, destination_name, status, note)
         VALUES ($1, $2, $3, $4, $5, $3, $6, $7, $8, $9, 'menunggu', $10)
         RETURNING *`,
        [
          input.referenceCode,
          input.driverId,
          amount,
          fee,
          totalDeducted,
          input.destinationType,
          input.destinationChannel,
          input.destinationAccount,
          input.destinationName,
          input.note ?? null
        ]
      );
      const withdrawal = mapWithdrawal(wdRes.rows[0]);
      const ledRes = await client.query(
        `INSERT INTO wallet_ledger
           (driver_id, entry_type, direction, amount, balance_before, balance_after, held_before, held_after, reference_type, reference_id, reference_code, description, actor_id)
         VALUES ($1, 'withdraw_hold', 'debit', $2, $3, $4, $5, $6, 'withdrawal', $7, $8, $9, $1)
         RETURNING *`,
        [
          input.driverId,
          totalDeducted,
          walletBefore.balance,
          wallet.balance,
          walletBefore.held_balance,
          wallet.held_balance,
          withdrawal.id,
          withdrawal.reference_code,
          `Saldo ditahan untuk WD ${input.destinationChannel} ${input.destinationAccount}${fee > 0 ? ` (termasuk biaya Rp${fee.toLocaleString("id-ID")})` : ""}`
        ]
      );
      const ledger = mapLedger(ledRes.rows[0]);
      await client.query("COMMIT");
      return { ok: true, withdrawal, wallet, ledger };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async getWalletWithdrawalById(id) {
    const res = await this.pool.query(
      `SELECT w.*, u.full_name AS driver_name, u.email AS driver_email
       FROM wallet_withdrawals w
       LEFT JOIN users u ON u.id = w.driver_id
       WHERE w.id = $1`,
      [id]
    );
    return res.rows.length > 0 ? mapWithdrawal(res.rows[0]) : null;
  }
  async listWalletWithdrawals(filter) {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    const conditions = [];
    const params = [];
    if (filter?.driverId) {
      params.push(filter.driverId);
      conditions.push(`w.driver_id = $${params.length}`);
    }
    if (filter?.status) {
      params.push(filter.status);
      conditions.push(`w.status = $${params.length}`);
    }
    params.push(limit);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const res = await this.pool.query(
      `SELECT w.*, u.full_name AS driver_name, u.email AS driver_email
       FROM wallet_withdrawals w
       LEFT JOIN users u ON u.id = w.driver_id
       ${whereClause}
       ORDER BY w.created_at DESC
       LIMIT $${params.length}`,
      params
    );
    return res.rows.map(mapWithdrawal);
  }
  async reviewWalletWithdrawalAtomic(input) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const wdRes = await client.query(
        `SELECT * FROM wallet_withdrawals WHERE id = $1 FOR UPDATE`,
        [input.withdrawalId]
      );
      if (wdRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return { ok: false, reason: "not_found" };
      }
      const existing = mapWithdrawal(wdRes.rows[0]);
      if (existing.status === "ditolak" || existing.status === "dibayar") {
        await client.query("ROLLBACK");
        return { ok: false, reason: "already_processed", withdrawal: existing };
      }
      if (existing.status === "disetujui" && input.status === "disetujui") {
        await client.query("ROLLBACK");
        return { ok: false, reason: "already_processed", withdrawal: existing };
      }
      const walletRes = await client.query(
        `SELECT * FROM driver_wallets WHERE user_id = $1 FOR UPDATE`,
        [existing.driver_id]
      );
      if (walletRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return { ok: false, reason: "invalid_transition", withdrawal: existing };
      }
      const walletBefore = mapWallet(walletRes.rows[0]);
      let wallet = walletBefore;
      let ledger;
      if (input.status === "ditolak") {
        if (walletBefore.held_balance < existing.total_deducted) {
          await client.query("ROLLBACK");
          return { ok: false, reason: "invalid_transition", withdrawal: existing };
        }
        const updWalletRes = await client.query(
          `UPDATE driver_wallets
           SET balance = balance + $2,
               held_balance = held_balance - $2,
               updated_at = NOW()
           WHERE user_id = $1 AND held_balance >= $2
           RETURNING *`,
          [existing.driver_id, existing.total_deducted]
        );
        wallet = mapWallet(updWalletRes.rows[0]);
        const ledRes = await client.query(
          `INSERT INTO wallet_ledger
             (driver_id, entry_type, direction, amount, balance_before, balance_after, held_before, held_after, reference_type, reference_id, reference_code, description, actor_id)
           VALUES ($1, 'withdraw_refund', 'credit', $2, $3, $4, $5, $6, 'withdrawal', $7, $8, $9, $10)
           RETURNING *`,
          [
            existing.driver_id,
            existing.total_deducted,
            walletBefore.balance,
            wallet.balance,
            walletBefore.held_balance,
            wallet.held_balance,
            existing.id,
            existing.reference_code,
            `Pengembalian saldo WD ditolak (${existing.reference_code})${input.adminNote ? `: ${input.adminNote}` : ""}`,
            input.reviewedBy
          ]
        );
        ledger = mapLedger(ledRes.rows[0]);
      } else if (input.status === "dibayar") {
        if (walletBefore.held_balance < existing.total_deducted) {
          await client.query("ROLLBACK");
          return { ok: false, reason: "invalid_transition", withdrawal: existing };
        }
        const updWalletRes = await client.query(
          `UPDATE driver_wallets
           SET held_balance = held_balance - $2,
               updated_at = NOW()
           WHERE user_id = $1 AND held_balance >= $2
           RETURNING *`,
          [existing.driver_id, existing.total_deducted]
        );
        wallet = mapWallet(updWalletRes.rows[0]);
        const ledRes = await client.query(
          `INSERT INTO wallet_ledger
             (driver_id, entry_type, direction, amount, balance_before, balance_after, held_before, held_after, reference_type, reference_id, reference_code, description, actor_id)
           VALUES ($1, 'withdraw_payout', 'info', $2, $3, $3, $4, $5, 'withdrawal', $6, $7, $8, $9)
           RETURNING *`,
          [
            existing.driver_id,
            existing.total_deducted,
            wallet.balance,
            walletBefore.held_balance,
            wallet.held_balance,
            existing.id,
            existing.reference_code,
            `WD dicairkan ke ${existing.destination_channel} ${existing.destination_account}${input.proofReference ? ` (Ref: ${input.proofReference})` : ""}`,
            input.reviewedBy
          ]
        );
        ledger = mapLedger(ledRes.rows[0]);
      }
      const updWdRes = await client.query(
        `UPDATE wallet_withdrawals
         SET status = $2,
             reviewed_by = $3,
             reviewed_at = NOW(),
             admin_note = COALESCE($4, admin_note),
             proof_reference = COALESCE($5, proof_reference),
             paid_at = CASE WHEN $2 = 'dibayar' THEN NOW() ELSE paid_at END
         WHERE id = $1
         RETURNING *`,
        [
          input.withdrawalId,
          input.status,
          input.reviewedBy,
          input.adminNote ?? null,
          input.proofReference ?? null
        ]
      );
      const withdrawal = mapWithdrawal(updWdRes.rows[0]);
      await client.query("COMMIT");
      return { ok: true, withdrawal, wallet, ...ledger ? { ledger } : {} };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async listWalletLedger(filter) {
    const limit = Math.min(300, Math.max(1, filter?.limit || 100));
    const res = filter?.driverId ? await this.pool.query(
      `SELECT l.*, u.full_name AS driver_name, u.email AS driver_email
           FROM wallet_ledger l
           LEFT JOIN users u ON u.id = l.driver_id
           WHERE l.driver_id = $1
           ORDER BY l.created_at DESC
           LIMIT $2`,
      [filter.driverId, limit]
    ) : await this.pool.query(
      `SELECT l.*, u.full_name AS driver_name, u.email AS driver_email
           FROM wallet_ledger l
           LEFT JOIN users u ON u.id = l.driver_id
           ORDER BY l.created_at DESC
           LIMIT $1`,
      [limit]
    );
    return res.rows.map(mapLedger);
  }
  async getAdminWalletSummary() {
    const [wRes, dRes, wdRes] = await Promise.all([
      this.pool.query(
        `SELECT COUNT(*)::int AS total_wallets,
                COALESCE(SUM(balance), 0)::bigint AS total_balance,
                COALESCE(SUM(held_balance), 0)::bigint AS total_held_balance
         FROM driver_wallets`
      ),
      this.pool.query(
        `SELECT COUNT(*) FILTER (WHERE status = 'menunggu')::int AS pending_count,
                COALESCE(SUM(amount) FILTER (WHERE status = 'menunggu'), 0)::bigint AS pending_amount,
                COALESCE(SUM(amount) FILTER (WHERE status = 'dibayar'), 0)::bigint AS paid_amount
         FROM wallet_deposits`
      ),
      this.pool.query(
        `SELECT COUNT(*) FILTER (WHERE status = 'menunggu')::int AS pending_count,
                COALESCE(SUM(amount) FILTER (WHERE status = 'menunggu'), 0)::bigint AS pending_amount,
                COUNT(*) FILTER (WHERE status = 'disetujui')::int AS approved_count,
                COALESCE(SUM(amount) FILTER (WHERE status = 'dibayar'), 0)::bigint AS paid_amount
         FROM wallet_withdrawals`
      )
    ]);
    return {
      totalWallets: Number(wRes.rows[0].total_wallets || 0),
      totalBalance: Number(wRes.rows[0].total_balance || 0),
      totalHeldBalance: Number(wRes.rows[0].total_held_balance || 0),
      pendingDepositsCount: Number(dRes.rows[0].pending_count || 0),
      pendingDepositsAmount: Number(dRes.rows[0].pending_amount || 0),
      paidDepositsAmount: Number(dRes.rows[0].paid_amount || 0),
      pendingWithdrawalsCount: Number(wdRes.rows[0].pending_count || 0),
      pendingWithdrawalsAmount: Number(wdRes.rows[0].pending_amount || 0),
      approvedWithdrawalsCount: Number(wdRes.rows[0].approved_count || 0),
      paidWithdrawalsAmount: Number(wdRes.rows[0].paid_amount || 0)
    };
  }
};

// server/ws.ts
import { URL as URL2 } from "url";
import { WebSocket, WebSocketServer } from "ws";
function sendJson(ws, payload) {
  if (ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
  }
}
function attachRealtimeWebSocket(httpServer, opts) {
  const { config, repo, hub } = opts;
  const wss = new WebSocketServer({ noServer: true });
  const sessions = /* @__PURE__ */ new Set();
  const userSockets = /* @__PURE__ */ new Map();
  const orderSockets = /* @__PURE__ */ new Map();
  const addToMapSet = (map, key, session) => {
    let set = map.get(key);
    if (!set) {
      set = /* @__PURE__ */ new Set();
      map.set(key, set);
    }
    set.add(session);
  };
  const removeFromMapSet = (map, key, session) => {
    const set = map.get(key);
    if (!set) return;
    set.delete(session);
    if (set.size === 0) map.delete(key);
  };
  const unsubscribeHub = hub.onBroadcast((channelKey, event, data) => {
    const timestamp = (/* @__PURE__ */ new Date()).toISOString();
    if (channelKey.startsWith("order:")) {
      const orderId = channelKey.slice("order:".length);
      const targets = orderSockets.get(orderId);
      if (!targets || targets.size === 0) return;
      for (const s of targets) {
        sendJson(s.ws, { channel: "order", orderId, event, data, timestamp });
      }
      return;
    }
    if (channelKey.startsWith("user:")) {
      const userId = channelKey.slice("user:".length);
      const targets = userSockets.get(userId);
      if (!targets || targets.size === 0) return;
      for (const s of targets) {
        sendJson(s.ws, { channel: "user", userId, event, data, timestamp });
      }
    }
  });
  const canAccessOrder = (auth, order) => {
    if (auth.role === "admin") return true;
    if (auth.role === "customer" && order.customer_id === auth.sub) return true;
    if (auth.role === "driver" && order.driver_id === auth.sub) return true;
    return false;
  };
  const bindAuth = (session, auth) => {
    if (session.auth) {
      removeFromMapSet(userSockets, session.auth.sub, session);
    }
    session.auth = auth;
    addToMapSet(userSockets, auth.sub, session);
    sendJson(session.ws, {
      event: "auth:ok",
      data: { userId: auth.sub, role: auth.role },
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  };
  const onUpgrade = (req, socket, head) => {
    try {
      const parsed = new URL2(req.url || "/", "http://localhost");
      if (parsed.pathname !== "/ws") {
        socket.destroy();
        return;
      }
      const tokenParam = parsed.searchParams.get("token");
      let initialAuth = null;
      if (tokenParam) {
        try {
          initialAuth = verifyAuthToken(tokenParam, config);
        } catch {
          socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
          socket.destroy();
          return;
        }
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req, initialAuth);
      });
    } catch {
      socket.destroy();
    }
  };
  httpServer.on("upgrade", onUpgrade);
  wss.on(
    "connection",
    (ws, _req, initialAuth) => {
      const session = {
        ws,
        auth: null,
        subscribedOrders: /* @__PURE__ */ new Set()
      };
      sessions.add(session);
      if (initialAuth) {
        bindAuth(session, initialAuth);
      } else {
        sendJson(ws, {
          event: "auth:required",
          data: { message: 'Kirim { type: "auth", token } untuk autentikasi.' },
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        });
      }
      ws.on("message", async (raw) => {
        try {
          const text = typeof raw === "string" ? raw : raw.toString("utf8");
          if (text.length > 8192) return;
          const msg = JSON.parse(text);
          if (msg.type === "ping") {
            sendJson(ws, { event: "pong", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
            return;
          }
          if (msg.type === "auth" && typeof msg.token === "string") {
            try {
              const verified = verifyAuthToken(msg.token, config);
              bindAuth(session, verified);
            } catch {
              sendJson(ws, { event: "auth:error", data: { error: "Token tidak valid." } });
              ws.close(4001, "Unauthorized");
            }
            return;
          }
          if (!session.auth) {
            sendJson(ws, { event: "error", data: { error: "Autentikasi diperlukan." } });
            return;
          }
          if (msg.type === "subscribe_order" && typeof msg.orderId === "string") {
            const idCheck = uuidSchema.safeParse(msg.orderId);
            if (!idCheck.success) return;
            const order = await repo.getOrderById(idCheck.data);
            if (!order || !canAccessOrder(session.auth, order)) {
              sendJson(ws, {
                event: "subscribe:error",
                data: { orderId: idCheck.data, error: "Akses order ditolak." }
              });
              return;
            }
            session.subscribedOrders.add(order.id);
            addToMapSet(orderSockets, order.id, session);
            sendJson(ws, {
              event: "subscribe:ok",
              data: { orderId: order.id, status: order.status },
              timestamp: (/* @__PURE__ */ new Date()).toISOString()
            });
            return;
          }
          if (msg.type === "unsubscribe_order" && typeof msg.orderId === "string") {
            session.subscribedOrders.delete(msg.orderId);
            removeFromMapSet(orderSockets, msg.orderId, session);
            return;
          }
          if (msg.type === "driver_location" && session.auth.role === "driver") {
            const parsedLoc = driverLocationSchema.safeParse({
              lat: msg.lat,
              lng: msg.lng,
              city: msg.city
            });
            if (!parsedLoc.success) return;
            const updated = await repo.updateDriverLocation(session.auth.sub, parsedLoc.data);
            if (!updated) return;
            const activeOrders = await repo.listOrdersForDriver(session.auth.sub);
            for (const o of activeOrders) {
              if (o.status === "diterima" || o.status === "menuju_jemput" || o.status === "berjalan") {
                hub.publish(o.id, "driver:location", {
                  orderId: o.id,
                  driverId: session.auth.sub,
                  lat: updated.last_lat,
                  lng: updated.last_lng,
                  updatedAt: updated.location_updated_at
                });
              }
            }
          }
        } catch {
        }
      });
      ws.on("close", () => {
        sessions.delete(session);
        if (session.auth) {
          removeFromMapSet(userSockets, session.auth.sub, session);
        }
        for (const orderId of session.subscribedOrders) {
          removeFromMapSet(orderSockets, orderId, session);
        }
        session.subscribedOrders.clear();
      });
    }
  );
  return () => {
    unsubscribeHub();
    httpServer.off("upgrade", onUpgrade);
    for (const s of sessions) {
      s.ws.close();
    }
    wss.close();
  };
}

// server/seedAdmins.ts
var VALID_ADMIN_ROLES = /* @__PURE__ */ new Set([
  "Super Admin",
  "Admin Operasional",
  "Admin Keuangan",
  "Admin Support"
]);
function resolveAdminRole(raw, fallback) {
  const trimmed = (raw || "").trim();
  return VALID_ADMIN_ROLES.has(trimmed) ? trimmed : fallback;
}
function resolveConfiguredEnvAdmins(env) {
  const specs = [];
  const admin1Email = (env.ADMIN1_EMAIL || env.ADMIN_EMAIL || PRIMARY_SUPER_ADMIN_EMAIL).trim().toLowerCase();
  const admin1Password = env.ADMIN1_PASSWORD || env.ADMIN_PASSWORD || "";
  const admin1Name = (env.ADMIN1_NAME || env.ADMIN_NAME || "Super Admin KamOjek").trim();
  if (admin1Email && admin1Password) {
    specs.push({
      slot: "admin1",
      email: admin1Email,
      password: admin1Password,
      fullName: admin1Name || "Super Admin KamOjek",
      adminRole: "Super Admin",
      enforceRoleOnExisting: true
    });
  }
  const admin2Email = (env.ADMIN2_EMAIL || "").trim().toLowerCase();
  const admin2Password = env.ADMIN2_PASSWORD || "";
  const admin2Name = (env.ADMIN2_NAME || "Admin 2 KamOjek").trim();
  const admin2Role = resolveAdminRole(env.ADMIN2_ROLE, "Admin Operasional");
  if (admin2Email && admin2Password && admin2Email !== admin1Email) {
    const isPrimary = admin2Email === PRIMARY_SUPER_ADMIN_EMAIL;
    specs.push({
      slot: "admin2",
      email: admin2Email,
      password: admin2Password,
      fullName: admin2Name || "Admin 2 KamOjek",
      adminRole: isPrimary ? "Super Admin" : admin2Role,
      enforceRoleOnExisting: isPrimary
    });
  }
  return specs;
}
async function syncConfiguredEnvAdmins(repo, env = process.env) {
  const specs = resolveConfiguredEnvAdmins(env);
  if (specs.length === 0) return;
  for (const spec of specs) {
    if (spec.password.length < 8) {
      logError("Password akun admin dari environment terlalu pendek; akun tidak disinkronkan.", {
        slot: spec.slot
      });
      continue;
    }
    try {
      const existing = await repo.findUserByEmail(spec.email);
      if (!existing) {
        const passwordHash = await hashPassword(spec.password);
        await repo.createUser({
          email: spec.email,
          fullName: spec.fullName,
          passwordHash,
          role: "admin",
          adminRole: spec.adminRole
        });
        logInfo("Akun admin dari environment disinkronkan (baru)", {
          slot: spec.slot,
          adminRole: spec.adminRole
        });
        continue;
      }
      const passwordMatches = await verifyPassword(spec.password, existing.password_hash);
      const isPrimary = spec.email === PRIMARY_SUPER_ADMIN_EMAIL;
      const needsRolePromotion = existing.role !== "admin";
      const needsActive = !existing.is_active;
      const targetAdminRole = isPrimary ? existing.admin_role !== "Super Admin" ? "Super Admin" : void 0 : spec.enforceRoleOnExisting && existing.admin_role !== spec.adminRole ? spec.adminRole : needsRolePromotion ? spec.adminRole : void 0;
      if (!passwordMatches || needsRolePromotion || needsActive || targetAdminRole !== void 0) {
        const nextPasswordHash = passwordMatches ? void 0 : await hashPassword(spec.password);
        await repo.syncAdminCredential(existing.id, {
          ...needsRolePromotion ? { role: "admin" } : {},
          ...needsActive ? { isActive: true } : {},
          ...targetAdminRole !== void 0 ? { adminRole: targetAdminRole } : {},
          ...nextPasswordHash ? { passwordHash: nextPasswordHash } : {}
        });
        logInfo("Akun admin dari environment diperbarui", {
          slot: spec.slot,
          passwordUpdated: !passwordMatches,
          roleUpdated: Boolean(needsRolePromotion || targetAdminRole)
        });
      }
    } catch (err) {
      logError("Gagal menyinkronkan akun admin dari environment", {
        slot: spec.slot
      });
    }
  }
}

// server/index.ts
async function start() {
  const config = loadConfig();
  let repo;
  let storageMode;
  let databaseConfigured = false;
  const fallbackStorePath = path5.join(config.dataDir, "store.json");
  if (config.databaseUrl) {
    const pgRepo = new PostgresRepository(config.databaseUrl);
    const ok = await pgRepo.ping();
    if (ok) {
      repo = pgRepo;
      storageMode = "postgres";
      databaseConfigured = true;
    } else {
      await pgRepo.close().catch(() => {
      });
      logError(
        "Gagal terhubung ke DATABASE_URL \u2014 server beralih ke database lokal berbasis file di DATA_DIR."
      );
      repo = new MemoryRepository({ persistFilePath: fallbackStorePath });
      storageMode = "file";
      databaseConfigured = false;
    }
  } else {
    logInfo(
      "DATABASE_URL belum diatur \u2014 server berjalan dengan penyimpanan lokal persisten berbasis file di DATA_DIR."
    );
    repo = new MemoryRepository({ persistFilePath: fallbackStorePath });
    storageMode = "file";
    databaseConfigured = false;
  }
  await syncConfiguredEnvAdmins(repo);
  if (config.usingEphemeralJwtSecret) {
    logInfo("JWT_SECRET kosong \u2014 memakai secret sementara khusus sesi lokal/dev.");
  }
  const staticDir = path5.resolve(process.cwd(), "dist");
  const webDistAvailable = fs4.existsSync(path5.join(staticDir, "index.html"));
  const hub = new OrderEventHub();
  const app = createApp({
    config,
    repo,
    storageMode,
    databaseConfigured,
    staticDir,
    hub
  });
  const httpServer = http.createServer(app);
  const closeWs = attachRealtimeWebSocket(httpServer, { config, repo, hub });
  httpServer.listen(config.port, config.host, () => {
    logInfo("KamOjek server aktif", {
      host: config.host,
      port: config.port,
      nodeEnv: config.nodeEnv,
      storageMode,
      database: databaseConfigured ? "terhubung" : "lokal_file",
      storageDriver: config.storage?.s3Configured ? "s3" : "local",
      webDistAvailable,
      corsOrigins: config.corsOrigins
    });
  });
  const shutdown = async () => {
    logInfo("Mematikan KamOjek server...");
    closeWs();
    httpServer.close(async () => {
      await repo.close();
      process.exit(0);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
start().catch((err) => {
  logError("Server gagal dijalankan", {
    message: err instanceof Error ? err.message : String(err)
  });
  process.exit(1);
});
