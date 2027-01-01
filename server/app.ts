import {
  verifyDriverDocuments,
  type DriverDocumentVerification,
} from './verifyDocuments';
import crypto from 'crypto';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import helmet from 'helmet';
import multer from 'multer';
import path from 'path';
import { ZodError } from 'zod';
import {
  hashPassword,
  requireAuth,
  requireRole,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
} from './auth.ts';
import { logError, logInfo, ServerConfig } from './config.ts';
import {
  calculateDiscount,
  calculateRideFareFromTariff,
  canRoleTransitionStatus,
  generateOrderCode,
  haversineKm,
} from './domain.ts';
import { createRateLimiter } from './rateLimit.ts';
import { DataRepository } from './repositories/types.ts';
import { OrderEventHub } from './sse.ts';
import { storeUploadedImage } from './storage.ts';
import {
  AuditLogCategory,
  DriverVehicleType,
  OrderStatus,
  PaymentStatus,
  ProductType,
  ServiceType,
  TariffServiceType,
  PRIMARY_SUPER_ADMIN_EMAIL,
  toPublicAdminUser,
  toPublicUser,
  UploadCategory,
  WalletDepositStatus,
  WalletWithdrawalStatus,
} from './types.ts';
import { dispatchDigitalEmailDelivery, getEmailIntegrationStatus } from './emailDelivery.ts';
import {
  adminDriverUpdateSchema,
  adminPaymentUpdateSchema,
  adminUserUpdateSchema,
  cartAddItemSchema,
  cartCheckoutSchema,
  cartUpdateItemSchema,
  chatMessageSchema,
  createAdminSchema,
  confirmDepositSchema,
  createDepositSchema,
  createOrderSchema,
  createWithdrawalSchema,
  digitalDeliverySchema,
  driverApplicationSchema,
  driverLocationSchema,
  driverStatusSchema,
  forgotPasswordSchema,
  initiatePaymentSchema,
  latSchema,
  lngSchema,
  loginSchema,
  orderRatingSchema,
  paymentWebhookSchema,
  pushSubscribeSchema,
  registerSchema,
  resetPasswordSchema,
  reviewDriverApplicationSchema,
  reviewWithdrawalSchema,
  tariffEstimateSchema,
  updateOrderStatusSchema,
  updateProfileSchema,
  updateAdminSchema,
  upsertProductSchema,
  upsertPromoSchema,
  upsertTariffSchema,
  uuidSchema,
  validatePromoSchema,
  walletDepositWebhookSchema,
} from './validation.ts';

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function formatZodError(err: ZodError): string {
  const first = err.issues[0];
  return first?.message || 'Input tidak valid.';
}

const PARCEL_EXTRA: Record<'S' | 'M' | 'L', number> = {
  S: 0,
  M: 3000,
  L: 7000,
};

const VALID_PRODUCT_TYPES = new Set<ProductType>([
  'desain',
  'jasa',
  'ebook',
  'food',
  'kurir',
  'video',
  'jasa_video',
]);

export interface CreateAppOptions {
  config: ServerConfig;
  repo: DataRepository;
  storageMode: 'postgres' | 'file' | 'memory';
  databaseConfigured?: boolean;
  staticDir?: string;
  hub?: OrderEventHub;
  /** Hanya untuk tes: produksi selalu memakai OCR asli. */
  verifyDocuments?: (
    data: Parameters<typeof verifyDriverDocuments>[0],
    uploadDir?: string
  ) => Promise<DriverDocumentVerification>;
}

const STATIC_ASSET_EXT_RE = /\.(?:js|mjs|cjs|css|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|eot|map|json|webmanifest|txt|xml)$/i;

function parseDataUrlPayload(dataUrl: string): { mimeType: string; buffer: Buffer } | null {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  try {
    const buffer = Buffer.from(match[2], 'base64');
    return { mimeType: match[1].toLowerCase(), buffer };
  } catch {
    return null;
  }
}

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createApp({
  config,
  repo,
  storageMode,
  databaseConfigured,
  staticDir,
  hub: injectedHub,
  verifyDocuments: injectedVerifyDocuments,
}: CreateAppOptions) {
  const app = express();
  const hub = injectedHub || new OrderEventHub();
  const authMiddleware = requireAuth(config);
  const resolvedStaticDir = path.resolve(staticDir || path.join(process.cwd(), 'dist'));
  const indexHtmlPath = path.join(resolvedStaticDir, 'index.html');
  const hasWebDist = fs.existsSync(indexHtmlPath);

  const storageConfig = config.storage || {
    uploadDir: path.resolve(process.cwd(), '.kamojek-uploads'),
    maxUploadBytes: 2 * 1024 * 1024,
    s3Endpoint: '',
    s3Region: 'auto',
    s3Bucket: '',
    s3AccessKeyId: '',
    s3SecretAccessKey: '',
    s3PublicBaseUrl: '',
    s3Configured: false,
  };

  const uploadMiddleware = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: storageConfig.maxUploadBytes,
      files: 1,
    },
  });

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          connectSrc: [
            "'self'",
            'ws:',
            'wss:',
            'https://kamoj.web.id',
            'https://www.kamoj.web.id',
            'https://nominatim.openstreetmap.org',
            'https://photon.komoot.io',
            'https://router.project-osrm.org',
            'https://routing.openstreetmap.de',
            'https://overpass-api.de',
            'https://overpass.kumi.systems',
            'https://maps.mail.ru',
            'https://tile.openstreetmap.de',
            'https://*.tile.openstreetmap.fr',
            'https://server.arcgisonline.com',
            'https://services.arcgisonline.com',
            ...config.corsOrigins,
          ],
          frameAncestors: [
            "'self'",
            'https://kamoj.web.id',
            'https://www.kamoj.web.id',
            'https://aistudio.google.com',
            'https://*.googleusercontent.com',
          ],
        },
      },
    })
  );

  // Restricted CORS from env allowlist + same-origin requests (never wildcard '*')
  app.use(
    cors((req, callback) => {
      const origin = req.header('origin');
      const normalizedOrigin = origin ? origin.trim().replace(/\/+$/, '') : '';
      const rawHostHeaders = [
        req.header('x-forwarded-host') || '',
        req.header('host') || '',
      ]
        .join(',')
        .split(',')
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);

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

      const isPublicReadPath =
        (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') &&
        !req.path.startsWith('/api/');
      const allowed =
        !normalizedOrigin ||
        isSameOrigin ||
        isPublicReadPath ||
        config.corsOrigins.includes(normalizedOrigin);

      callback(allowed ? null : new Error('Origin tidak diizinkan oleh CORS.'), {
        origin: allowed ? normalizedOrigin || true : false,
        credentials: false,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Webhook-Secret', 'X-Signature'],
      });
    })
  );

  const largeUploadJsonParser = express.json({ limit: '3mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/uploads' || req.path === '/api/uploads/driver-doc') {
      largeUploadJsonParser(req, res, next);
      return;
    }
    next();
  });
  app.use(express.json({ limit: '512kb' }));

  const authRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 40,
    message: 'Terlalu banyak percobaan login/registrasi. Coba lagi beberapa menit lagi.',
  });

  const orderRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 25,
    message: 'Terlalu banyak permintaan dalam waktu singkat. Coba sebentar lagi.',
  });

  const uploadRateLimit = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    maxRequests: 40,
    message: 'Terlalu banyak upload file dalam waktu singkat. Coba sebentar lagi.',
  });

  const tryReadOptionalAuth = (req: Request) => {
    const authHeader = req.header('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    try {
      return verifyAuthToken(authHeader.slice(7).trim(), config);
    } catch {
      return null;
    }
  };

  // Helper to verify access to an order (owner customer, assigned driver, or admin)
  const canAccessOrder = (
    auth: NonNullable<Request['auth']>,
    order: { customer_id: string; driver_id: string | null }
  ) => {
    if (auth.role === 'admin') return true;
    if (auth.role === 'customer' && order.customer_id === auth.sub) return true;
    if (auth.role === 'driver' && order.driver_id === auth.sub) return true;
    return false;
  };

  const notifyOrderParticipants = async (
    order: { id: string; order_code: string; customer_id: string; driver_id: string | null },
    title: string,
    body: string,
    kind: string,
    excludeUserId?: string
  ) => {
    const targets = [order.customer_id, order.driver_id].filter(
      (id): id is string => Boolean(id && id !== excludeUserId)
    );
    for (const userId of targets) {
      const notif = await repo.createNotification({
        userId,
        title,
        body,
        kind,
        orderId: order.id,
      });
      hub.publishToUser(userId, 'notification:new', notif);
    }
  };

  const recordAdminAudit = async (
    req: Request,
    category: AuditLogCategory,
    action: string,
    detail: string,
    targetType?: string,
    targetId?: string
  ) => {
    if (!req.auth) return;
    await repo.createAuditLog({
      actorUserId: req.auth.sub,
      actorEmail: req.auth.email,
      category,
      action,
      detail,
      targetType: targetType ?? null,
      targetId: targetId ?? null,
    });
  };

  // --- 0. SAFE LOCAL UPLOAD FILE SERVING ---
  app.get('/uploads/:filename', (req, res) => {
    const rawName = String(req.params.filename || '');
    if (!/^[a-z0-9_.-]+$/i.test(rawName)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }
    const baseDir = path.resolve(storageConfig.uploadDir);
    const targetPath = path.resolve(baseDir, rawName);
    if (!targetPath.startsWith(baseDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'File tidak ditemukan.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(targetPath);
  });

  // --- 1. HEALTH CHECK (/health & /api/health) ---
  const buildHealthHandler = (strictDbStatus: boolean) =>
    asyncHandler(async (_req, res) => {
      const dbNotConfigured = databaseConfigured === false;
      const nowIso = new Date().toISOString();
      const baseMeta = {
        nama: 'KamOjek',
        service: 'kamojek-api',
        versi: config.appVersion || '1.0.0',
        storageMode,
        storageDriver: storageConfig.s3Configured ? 's3' : 'local',
        paymentProvider: config.payment?.providerName || 'manual',
        paymentGatewayConfigured: Boolean(config.payment?.configured),
        webPushConfigured: Boolean(config.webPush?.configured),
        realtimeWebSocket: true,
        webAvailable: hasWebDist,
        waktu: nowIso,
        timestamp: nowIso,
      };

      if (dbNotConfigured) {
        res.status(200).json({
          status: 'ok',
          ...baseMeta,
          database: 'belum_terhubung',
          databaseConnected: false,
          mode: storageMode === 'file' ? 'local_file' : 'simulasi',
        });
        return;
      }

      const dbOk = await repo.ping();
      const httpStatus = dbOk || !strictDbStatus ? 200 : 503;
      res.status(httpStatus).json({
        status: dbOk ? 'ok' : 'degraded',
        ...baseMeta,
        database: dbOk ? 'terhubung' : 'terputus',
        databaseConnected: dbOk,
        mode: storageMode === 'postgres' ? 'production' : storageMode,
      });
    });

  app.get('/health', buildHealthHandler(true));
  app.get('/api/health', buildHealthHandler(true));

  // --- 2. PUBLIC CATALOGS, TARIFF ESTIMATOR & PROMO VALIDATION ---
  app.get(
    '/api/tariffs',
    asyncHandler(async (req, res) => {
      const region = typeof req.query.region === 'string' ? req.query.region : undefined;
      const items = await repo.listTariffs(region);
      res.json({ tariffs: items.filter((t) => t.is_active) });
    })
  );

  app.post(
    '/api/tariffs/estimate',
    asyncHandler(async (req, res) => {
      const parsed = tariffEstimateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const data = parsed.data;
      const tariff = await repo.getTariff(data.regionCode, data.serviceType);
      if (!tariff) {
        res.status(404).json({ error: 'Tarif layanan tidak tersedia untuk wilayah ini.' });
        return;
      }
      const rawDist = haversineKm(data.pickup, data.destination) * 1.28;
      const parcelExtra =
        data.serviceType === 'kurir' && data.parcelSize ? PARCEL_EXTRA[data.parcelSize] : 0;
      const calc = calculateRideFareFromTariff(tariff, rawDist, parcelExtra);

      let discountAmount = 0;
      let promoApplied: string | null = null;
      if (data.promoCode) {
        const promo = await repo.findActivePromoByCode(data.promoCode);
        if (
          promo &&
          (promo.service_scope === 'semua' || promo.service_scope === data.serviceType) &&
          calc.subtotal >= promo.min_order_amount
        ) {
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
          tariffRegion: tariff.region_name,
        },
      });
    })
  );

  app.get(
    '/api/products',
    asyncHandler(async (req, res) => {
      const rawType = typeof req.query.type === 'string' ? req.query.type : undefined;
      const productType: ProductType | undefined =
        rawType && VALID_PRODUCT_TYPES.has(rawType as ProductType)
          ? (rawType as ProductType)
          : undefined;
      const items = await repo.listProducts({ productType, includeInactive: false });
      res.json({ products: items });
    })
  );

  app.get(
    '/api/promos',
    asyncHandler(async (_req, res) => {
      const items = await repo.listPromos({ includeInactive: false });
      res.json({ promos: items });
    })
  );

  app.post(
    '/api/promos/validate',
    asyncHandler(async (req, res) => {
      const parsed = validatePromoSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const promo = await repo.findActivePromoByCode(parsed.data.code);
      if (!promo) {
        res.status(404).json({ error: 'Kode promo tidak valid, kedaluwarsa, atau kuota habis.' });
        return;
      }
      if (
        promo.service_scope !== 'semua' &&
        promo.service_scope !== parsed.data.serviceType
      ) {
        res.status(400).json({
          error: `Promo ${promo.code} hanya berlaku untuk layanan ${promo.service_scope}.`,
        });
        return;
      }
      if (parsed.data.subtotal < promo.min_order_amount) {
        res.status(400).json({
          error: `Minimal transaksi untuk promo ${promo.code} adalah Rp${promo.min_order_amount}.`,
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
        discountAmount,
      });
    })
  );

  app.get('/api/digital-delivery/status', (_req, res) => {
    res.json({ ok: true, status: 'ok', service: 'kamojek-api', ...getEmailIntegrationStatus(config) });
  });

  app.post(
    '/api/digital-delivery/send',
    authMiddleware,
    orderRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = digitalDeliverySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const delivery = await dispatchDigitalEmailDelivery(parsed.data, config);
      logInfo('Digital product email delivery processed', {
        orderId: delivery.orderId,
        productKind: delivery.productKind,
        mode: delivery.mode,
        isSimulation: delivery.isSimulation,
      });
      res.status(200).json({ ok: true, delivery });
    })
  );

  // --- 3. AUTH & PROFILE ---
  app.post(
    '/api/auth/register',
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
        res.status(409).json({ error: 'Email sudah terdaftar. Silakan masuk.' });
        return;
      }

      const passwordHash = await hashPassword(data.password);
      const { user, driverProfile } = await repo.createUser({
        email: data.email,
        phone: data.phone,
        fullName: data.fullName,
        passwordHash,
        role: data.role,
        driverProfile:
          data.role === 'driver' && data.vehicleType && data.vehicleModel && data.plateNumber
            ? {
                vehicleType: data.vehicleType,
                vehicleModel: data.vehicleModel,
                plateNumber: data.plateNumber,
                city: data.city || 'Jakarta',
              }
            : undefined,
      });

      const token = signAuthToken(
        { sub: user.id, role: user.role, email: user.email },
        config
      );

      logInfo('User registered', { userId: user.id, role: user.role });
      res.status(201).json({
        token,
        user: toPublicUser(user),
        driverProfile: driverProfile || null,
      });
    })
  );

  app.post(
    '/api/auth/login',
    authRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const user = await repo.findUserByEmail(parsed.data.email);
      if (!user || !user.is_active) {
        res.status(401).json({ error: 'Email atau password salah.' });
        return;
      }

      const valid = await verifyPassword(parsed.data.password, user.password_hash);
      if (!valid) {
        res.status(401).json({ error: 'Email atau password salah.' });
        return;
      }

      let driverProfile = null;
      if (user.role === 'driver') {
        driverProfile = await repo.getDriverProfile(user.id);
        const applications = await repo.listDriverApplications({ userId: user.id });
        const latestApp = applications[0];
        if (
          !driverProfile?.verified_by_admin ||
          (latestApp && latestApp.status !== 'disetujui')
        ) {
          const message =
            latestApp?.status === 'ditolak'
              ? `Pendaftaran Driver/Kurir Anda ditolak Admin${latestApp.admin_note ? `: ${latestApp.admin_note}` : '.'}`
              : 'Akun Driver/Kurir Anda masih menunggu verifikasi Admin. Anda dapat masuk setelah disetujui.';
          res.status(403).json({
            error: message,
            verificationStatus: latestApp?.status || 'menunggu',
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
          verifiedByAdmin: driverProfile ? Boolean(driverProfile.verified_by_admin) : undefined,
        },
        config
      );

      res.json({
        token,
        user: toPublicUser(user),
        driverProfile,
      });
    })
  );

  app.post(
    '/api/admin/login',
    authRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const user = await repo.findUserByEmail(parsed.data.email);
      if (!user || user.role !== 'admin' || !user.is_active) {
        res.status(401).json({ error: 'Email atau password admin salah.' });
        return;
      }
      if (!(await verifyPassword(parsed.data.password, user.password_hash))) {
        res.status(401).json({ error: 'Email atau password admin salah.' });
        return;
      }

      const token = signAuthToken(
        { sub: user.id, role: 'admin', email: user.email },
        config
      );
      res.json({ token, user: toPublicAdminUser(user) });
    })
  );

  app.post(
    '/api/auth/forgot-password',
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
        const rawCode = crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
        const tokenHash = crypto.createHash('sha256').update(rawCode).digest('hex');
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

        await repo.createPasswordReset({
          userId: user.id,
          email: user.email,
          tokenHash,
          expiresAt,
        });

        logInfo('Password reset code created', {
          userId: user.id,
          providerMode: emailStatus.providerMode,
        });

        if (emailStatus.simulationActive) {
          res.status(200).json({
            ok: true,
            mode: 'simulasi',
            simulationCode: rawCode,
            message:
              'Kode reset kata sandi telah dibuat (mode lokal/simulasi karena SMTP email belum dikonfigurasi).',
          });
          return;
        }
      }

      res.status(200).json({
        ok: true,
        mode: emailStatus.providerMode,
        message:
          'Jika email terdaftar dan aktif, instruksi reset kata sandi telah dikirim.',
      });
    })
  );

  app.post(
    '/api/auth/reset-password',
    authRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = resetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const normalizedCode = parsed.data.code.trim().toUpperCase();
      const tokenHash = crypto.createHash('sha256').update(normalizedCode).digest('hex');
      const newPasswordHash = await hashPassword(parsed.data.newPassword);

      const ok = await repo.consumePasswordReset({
        email: parsed.data.email,
        tokenHash,
        newPasswordHash,
      });

      if (!ok) {
        res.status(400).json({
          error: 'Kode reset kata sandi tidak valid atau sudah kedaluwarsa.',
        });
        return;
      }

      logInfo('Password reset completed', { email: parsed.data.email });
      res.status(200).json({
        ok: true,
        message: 'Kata sandi berhasil diperbarui. Silakan masuk menggunakan kata sandi baru.',
      });
    })
  );

  app.get(
    '/api/auth/me',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const user = await repo.findUserById(req.auth!.sub);
      if (!user) {
        res.status(404).json({ error: 'Akun tidak ditemukan.' });
        return;
      }
      const driverProfile =
        user.role === 'driver' ? await repo.getDriverProfile(user.id) : null;
      res.json({ user: toPublicUser(user), driverProfile });
    })
  );

  app.patch(
    '/api/auth/profile',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const parsed = updateProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const updated = await repo.updateUserProfile(req.auth!.sub, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Akun tidak ditemukan.' });
        return;
      }
      res.json({ user: toPublicUser(updated) });
    })
  );

  // --- 3B. FILE UPLOADS (Local Disk Fallback / S3-compatible via env) ---
  const handleImageUpload = async (
    req: Request,
    res: Response,
    forcedCategory?: UploadCategory,
    userId: string | null = null
  ) => {
    let buffer: Buffer | null = null;
    let originalName = 'image.png';
    let mimeType = '';
    let category: UploadCategory = forcedCategory || 'general';

    if (req.file) {
      buffer = req.file.buffer;
      originalName = req.file.originalname || 'upload';
      mimeType = req.file.mimetype || '';
      const rawCat = typeof req.body?.category === 'string' ? req.body.category : '';
      if (
        !forcedCategory &&
        (rawCat === 'avatar' || rawCat === 'driver_doc' || rawCat === 'product' || rawCat === 'general')
      ) {
        category = rawCat;
      }
    } else if (typeof req.body?.dataUrl === 'string') {
      const decoded = parseDataUrlPayload(req.body.dataUrl);
      if (!decoded) {
        res.status(400).json({ error: 'Format gambar upload tidak valid. Gunakan JPG, PNG, atau WebP.' });
        return;
      }
      buffer = decoded.buffer;
      mimeType = decoded.mimeType;
      originalName = typeof req.body.fileName === 'string' ? req.body.fileName : 'upload.png';
      const rawCat = typeof req.body?.category === 'string' ? req.body.category : '';
      if (
        !forcedCategory &&
        (rawCat === 'avatar' || rawCat === 'driver_doc' || rawCat === 'product' || rawCat === 'general')
      ) {
        category = rawCat;
      }
    }

    if (!buffer) {
      res.status(400).json({ error: 'File gambar wajib dilampirkan.' });
      return;
    }

    const stored = await storeUploadedImage({
      storage: storageConfig,
      category,
      originalName,
      mimeType,
      buffer,
    });

    const upload = await repo.createUploadRecord({
      userId,
      category,
      fileName: stored.cleanFileName,
      mimeType: stored.verifiedMime,
      sizeBytes: stored.sizeBytes,
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      publicUrl: stored.publicUrl,
    });

    res.status(201).json({
      upload,
      url: upload.public_url,
      storageDriver: upload.storage_driver,
    });
  };

  app.post(
    '/api/uploads',
    authMiddleware,
    uploadRateLimit,
    uploadMiddleware.single('file'),
    asyncHandler(async (req, res) => {
      await handleImageUpload(req, res, undefined, req.auth!.sub);
    })
  );

  app.post(
    '/api/uploads/driver-doc',
    uploadRateLimit,
    uploadMiddleware.single('file'),
    asyncHandler(async (req, res) => {
      const optionalAuth = tryReadOptionalAuth(req);
      await handleImageUpload(req, res, 'driver_doc', optionalAuth?.sub || null);
    })
  );

  app.get(
    '/api/uploads/me',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const uploads = await repo.listUploadsByUser(req.auth!.sub);
      res.json({ uploads });
    })
  );

  // --- 3C. DRIVER / KURIR APPLICATIONS ---
  app.post(
    '/api/driver/applications',
    authRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = driverApplicationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const optionalAuth = tryReadOptionalAuth(req);
      const data = parsed.data;

      // Verify local uploaded document files exist on disk so raw fake /uploads/ URLs are rejected
      const docEntries = Object.entries(data.documents) as Array<
        [string, (typeof data.documents)['fotoDiri']]
      >;
      const baseUploadDir = path.resolve(storageConfig.uploadDir);
      for (const [, doc] of docEntries) {
        if (doc.url.startsWith('/uploads/') && !storageConfig.s3Configured) {
          const fileName = doc.url.slice('/uploads/'.length);
          const resolvedFile = path.resolve(baseUploadDir, fileName);
          if (
            !resolvedFile.startsWith(baseUploadDir + path.sep) ||
            !fs.existsSync(resolvedFile)
          ) {
            res.status(400).json({
              error:
                'File foto/dokumen belum diunggah ke server. Unggah foto asli dari perangkat Anda terlebih dahulu.',
            });
            return;
          }
        }
      }

      const verification = await (injectedVerifyDocuments || verifyDriverDocuments)(data, storageConfig.uploadDir);
      if (verification.reasons.length > 0) {
        res.status(422).json({
          error: 'Verifikasi dokumen otomatis gagal: ' + verification.reasons.join('; '),
          verification,
        });
        return;
      }
      if (verification.engineError) {
        // Mesin OCR gagal (bukan dokumen salah): aplikasi tetap masuk
        // berstatus menunggu agar admin memeriksa dokumen aslinya.
        logError('OCR dokumen mitra gagal, aplikasi diteruskan ke admin', {
          email: data.email,
          serviceType: data.serviceType,
        });
      }
      const existingUser = await repo.findUserByEmail(data.email);
      if (existingUser && existingUser.id !== optionalAuth?.sub) {
        res.status(409).json({
          error: 'Email sudah terdaftar. Gunakan email lain untuk mendaftar sebagai Driver/Kurir.',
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
        documents: data.documents,
      });

      const admins = await repo.listUsers({ role: 'admin' });
      for (const admin of admins) {
        const notif = await repo.createNotification({
          userId: admin.id,
          title: 'Pendaftaran Mitra Baru',
          body: `${application.full_name} mendaftar sebagai ${application.service_type.toUpperCase()} (${application.city}).`,
          kind: 'driver_application',
        });
        hub.publishToUser(admin.id, 'notification:new', notif);
      }

      logInfo('Driver/Kurir application submitted', {
        applicationId: application.id,
        userId: user.id,
        serviceType: application.service_type,
      });

      res.status(201).json({
        application,
        user: toPublicUser(user),
        driverProfile,
        verificationStatus: application.status,
      });
    })
  );

  app.get(
    '/api/driver/applications/me',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const applications = await repo.listDriverApplications({ userId: req.auth!.sub });
      res.json({ applications });
    })
  );

  // --- 4. CART & CHECKOUT (Produk Desain/Food/Kurir) ---
  app.get(
    '/api/cart',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const items = await repo.listCartItems(req.auth!.sub);
      const subtotal = items.reduce(
        (acc, item) => acc + item.product.price * item.quantity,
        0
      );
      res.json({ items, subtotal });
    })
  );

  app.post(
    '/api/cart/items',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const parsed = cartAddItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const product = await repo.getProductById(parsed.data.productId);
      if (!product || !product.is_active) {
        res.status(404).json({ error: 'Produk tidak ditemukan atau nonaktif.' });
        return;
      }
      const item = await repo.addCartItem({
        userId: req.auth!.sub,
        productId: product.id,
        quantity: parsed.data.quantity,
        variantLabel: parsed.data.variantLabel,
        notes: parsed.data.notes,
      });
      res.status(201).json({ item });
    })
  );

  app.patch(
    '/api/cart/items/:id',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID item keranjang tidak valid.' });
        return;
      }
      const parsed = cartUpdateItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const updated = await repo.updateCartItemQuantity(
        idCheck.data,
        req.auth!.sub,
        parsed.data.quantity
      );
      if (!updated) {
        res.status(404).json({ error: 'Item keranjang tidak ditemukan.' });
        return;
      }
      res.json({ item: updated });
    })
  );

  app.delete(
    '/api/cart/items/:id',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID item keranjang tidak valid.' });
        return;
      }
      const ok = await repo.removeCartItem(idCheck.data, req.auth!.sub);
      if (!ok) {
        res.status(404).json({ error: 'Item keranjang tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  app.post(
    '/api/cart/checkout',
    authMiddleware,
    requireRole('customer'),
    orderRateLimit,
    asyncHandler(async (req, res) => {
      const parsed = cartCheckoutSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const items = await repo.listCartItems(req.auth!.sub);
      if (items.length === 0) {
        res.status(400).json({ error: 'Keranjang masih kosong.' });
        return;
      }

      const primaryType = items[0].product.product_type as ServiceType;
      const subtotalProducts = items.reduce(
        (acc, item) => acc + item.product.price * item.quantity,
        0
      );

      let distanceKm = 0;
      let serviceFee = 0;
      let deliveryFee = 0;
      if (
        (primaryType === 'food' || primaryType === 'kurir') &&
        parsed.data.pickup &&
        parsed.data.destination
      ) {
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
      let appliedPromo: string | null = null;
      if (parsed.data.promoCode) {
        const promo = await repo.findActivePromoByCode(parsed.data.promoCode);
        if (!promo) {
          res.status(400).json({ error: 'Kode promo tidak valid atau kuota habis.' });
          return;
        }
        if (promo.service_scope !== 'semua' && promo.service_scope !== primaryType) {
          res.status(400).json({
            error: `Promo ${promo.code} hanya berlaku untuk layanan ${promo.service_scope}.`,
          });
          return;
        }
        if (subtotalAmount < promo.min_order_amount) {
          res.status(400).json({
            error: `Minimal transaksi untuk promo ${promo.code} adalah Rp${promo.min_order_amount}.`,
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
        customerId: req.auth!.sub,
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
            variantLabel: i.variant_label,
          })),
        },
      });

      if (appliedPromo) {
        await repo.incrementPromoUsage(appliedPromo);
      }
      await repo.clearCart(req.auth!.sub);

      const notif = await repo.createNotification({
        userId: req.auth!.sub,
        title: `Pesanan ${order.order_code} Dibuat`,
        body: `Checkout ${items.length} item berhasil dibuat. Total Rp${order.total_amount.toLocaleString('id-ID')}.`,
        kind: 'order',
        orderId: order.id,
      });
      hub.publishToUser(req.auth!.sub, 'notification:new', notif);

      res.status(201).json({ order, payment });
    })
  );

  // --- 5. ORDERS (Customer, Driver Participant, Admin Sync) ---
  app.post(
    '/api/orders',
    authMiddleware,
    requireRole('customer'),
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
      let productId: string | null = null;
      const metadata: Record<string, unknown> = {};

      if (
        input.serviceType === 'motor' ||
        input.serviceType === 'mobil' ||
        input.serviceType === 'kurir' ||
        input.serviceType === 'food'
      ) {
        const tariff = await repo.getTariff(
          input.regionCode,
          input.serviceType as TariffServiceType
        );
        if (!tariff) {
          res.status(400).json({
            error: `Tarif layanan "${input.serviceType}" belum tersedia.`,
          });
          return;
        }
        const pickup = input.pickup!;
        const destination = input.destination!;
        const rawDist = haversineKm(pickup, destination) * 1.28;
        const parcelExtra =
          input.serviceType === 'kurir' && input.parcelSize
            ? PARCEL_EXTRA[input.parcelSize]
            : 0;
        const rideCalc = calculateRideFareFromTariff(tariff, rawDist, parcelExtra);
        distanceKm = rideCalc.distanceKm;

        if (input.serviceType === 'food') {
          const items = input.foodItems || [];
          const foodSubtotal = items.reduce(
            (acc, item) => acc + Math.round(item.unitPrice) * item.quantity,
            0
          );
          subtotal = foodSubtotal + rideCalc.subtotal;
          serviceFee = rideCalc.serviceFee || 2000;
          metadata.foodItems = items;
          metadata.deliveryFee = rideCalc.subtotal;
        } else {
          subtotal = rideCalc.subtotal;
          serviceFee = rideCalc.serviceFee;
          if (input.parcelSize) metadata.parcelSize = input.parcelSize;
        }
      } else {
        const product = await repo.getProductById(input.productId!);
        if (!product || !product.is_active) {
          res.status(404).json({ error: 'Produk tidak ditemukan atau sedang nonaktif.' });
          return;
        }
        if (product.product_type !== input.serviceType) {
          res.status(400).json({ error: 'Jenis produk tidak sesuai dengan layanan pesanan.' });
          return;
        }
        productId = product.id;
        subtotal = product.price;
        serviceFee = 0;
        metadata.productTitle = product.title;
        metadata.productCategory = product.category;
      }

      let discountAmount = 0;
      let appliedPromo: string | null = null;
      if (input.promoCode) {
        const promo = await repo.findActivePromoByCode(input.promoCode);
        if (!promo) {
          res.status(400).json({ error: 'Kode promo tidak valid, kuota habis, atau kedaluwarsa.' });
          return;
        }
        if (
          promo.service_scope !== 'semua' &&
          promo.service_scope !== input.serviceType
        ) {
          res.status(400).json({
            error: `Promo ${promo.code} hanya berlaku untuk layanan ${promo.service_scope}.`,
          });
          return;
        }
        if (subtotal < promo.min_order_amount) {
          res.status(400).json({
            error: `Minimal transaksi untuk promo ${promo.code} adalah Rp${promo.min_order_amount}.`,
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
        customerId: req.auth!.sub,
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
        metadata,
      });

      if (appliedPromo) {
        await repo.incrementPromoUsage(appliedPromo);
      }

      const customerNotif = await repo.createNotification({
        userId: req.auth!.sub,
        title: `Order ${order.order_code} Dibuat`,
        body: `Pesanan ${order.service_type.toUpperCase()} senilai Rp${order.total_amount.toLocaleString('id-ID')} sedang diproses.`,
        kind: 'order',
        orderId: order.id,
      });
      hub.publishToUser(req.auth!.sub, 'notification:new', customerNotif);

      if (
        order.service_type === 'motor' ||
        order.service_type === 'mobil' ||
        order.service_type === 'kurir' ||
        order.service_type === 'food'
      ) {
        const onlineDrivers = await repo.listDrivers({ status: 'online' });
        for (const drv of onlineDrivers) {
          const match =
            order.service_type === 'mobil'
              ? drv.vehicle_type === 'mobil'
              : drv.vehicle_type === 'kurir'
                ? order.service_type === 'kurir' || order.service_type === 'food'
                : drv.vehicle_type === 'motor';
          if (match) {
            hub.publishToUser(drv.user_id, 'order:available', order);
          }
        }
      }

      logInfo('Order created', {
        orderId: order.id,
        orderCode: order.order_code,
        serviceType: order.service_type,
      });

      res.status(201).json({ order, payment });
    })
  );

  app.get(
    '/api/orders',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const auth = req.auth!;
      if (auth.role === 'customer') {
        const orders = await repo.listOrdersForCustomer(auth.sub);
        res.json({ orders });
        return;
      }
      if (auth.role === 'driver') {
        const orders = await repo.listOrdersForDriver(auth.sub);
        res.json({ orders });
        return;
      }
      const orders = await repo.listAllOrders({ limit: 100 });
      res.json({ orders });
    })
  );

  app.get(
    '/api/orders/:id',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID order tidak valid.' });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: 'Order tidak ditemukan.' });
        return;
      }
      if (!canAccessOrder(req.auth!, order)) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke order ini.' });
        return;
      }
      const [history, payment, rating] = await Promise.all([
        repo.listOrderHistory(order.id),
        repo.getPaymentByOrderId(order.id),
        repo.getOrderRating(order.id),
      ]);
      res.json({ order, history, payment, rating });
    })
  );

  app.get(
    '/api/orders/:id/status',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID order tidak valid.' });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: 'Order tidak ditemukan.' });
        return;
      }
      if (!canAccessOrder(req.auth!, order)) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke status order ini.' });
        return;
      }
      const history = await repo.listOrderHistory(order.id);
      res.json({
        id: order.id,
        order_code: order.order_code,
        status: order.status,
        driver_id: order.driver_id,
        updated_at: order.updated_at,
        history,
      });
    })
  );

  app.get(
    '/api/orders/:id/stream',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID order tidak valid.' });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: 'Order tidak ditemukan.' });
        return;
      }
      if (!canAccessOrder(req.auth!, order)) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke stream order ini.' });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      res.write(`event: status\ndata: ${JSON.stringify({ status: order.status, orderId: order.id })}\n\n`);

      const unsubscribe = hub.subscribe(order.id, res);
      req.on('close', () => {
        unsubscribe();
      });
    })
  );

  app.patch(
    '/api/orders/:id/status',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID order tidak valid.' });
        return;
      }
      const parsed = updateOrderStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: 'Order tidak ditemukan.' });
        return;
      }
      if (!canAccessOrder(req.auth!, order)) {
        res.status(403).json({ error: 'Anda tidak memiliki akses untuk mengubah order ini.' });
        return;
      }

      const check = canRoleTransitionStatus(
        req.auth!.role,
        order.status,
        parsed.data.status,
        order.service_type
      );
      if (!check.allowed) {
        res.status(400).json({ error: check.reason || 'Perubahan status tidak diizinkan.' });
        return;
      }

      const updated = await repo.updateOrderStatus(
        order.id,
        parsed.data.status,
        req.auth!.sub,
        req.auth!.role,
        parsed.data.note
      );
      if (!updated) {
        res.status(404).json({ error: 'Order tidak ditemukan.' });
        return;
      }

      hub.publish(order.id, 'status', {
        orderId: updated.id,
        status: updated.status,
        driverId: updated.driver_id,
        updatedAt: updated.updated_at,
      });

      await notifyOrderParticipants(
        updated,
        `Status Order ${updated.order_code}`,
        `Status order berubah menjadi "${updated.status}".`,
        'order',
        req.auth!.sub
      );

      if (req.auth!.role === 'admin') {
        await recordAdminAudit(
          req,
          'order',
          'Ubah Status Order',
          `Order ${updated.order_code}: ${order.status} -> ${updated.status}`,
          'order',
          updated.id
        );
      }

      res.json({ order: updated });
    })
  );

  app.post(
    '/api/orders/:id/rating',
    authMiddleware,
    requireRole('customer'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID order tidak valid.' });
        return;
      }
      const parsed = orderRatingSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: 'Order tidak ditemukan.' });
        return;
      }
      if (order.customer_id !== req.auth!.sub) {
        res.status(403).json({ error: 'Hanya pemilik pesanan yang dapat memberi rating.' });
        return;
      }
      if (order.status !== 'selesai') {
        res.status(400).json({ error: 'Rating hanya dapat diberikan setelah order selesai.' });
        return;
      }

      const rating = await repo.upsertOrderRating({
        orderId: order.id,
        customerId: req.auth!.sub,
        driverId: order.driver_id,
        rating: parsed.data.rating,
        tags: parsed.data.tags,
        comment: parsed.data.comment || '',
      });

      if (order.driver_id) {
        const notif = await repo.createNotification({
          userId: order.driver_id,
          title: `Rating Baru ${rating.rating}/5`,
          body: `Pelanggan memberi rating ${rating.rating} bintang untuk order ${order.order_code}.`,
          kind: 'rating',
          orderId: order.id,
        });
        hub.publishToUser(order.driver_id, 'notification:new', notif);
      }

      res.status(201).json({ rating });
    })
  );

  // --- 6. CHAT PER ORDER (participants + admin only) ---
  app.get(
    '/api/orders/:id/messages',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID order tidak valid.' });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: 'Order tidak ditemukan.' });
        return;
      }
      if (!canAccessOrder(req.auth!, order)) {
        res.status(403).json({ error: 'Anda tidak dapat membaca chat order ini.' });
        return;
      }
      const messages = await repo.listChatMessages(order.id);
      res.json({ messages });
    })
  );

  app.post(
    '/api/orders/:id/messages',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID order tidak valid.' });
        return;
      }
      const parsed = chatMessageSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: 'Order tidak ditemukan.' });
        return;
      }
      if (!canAccessOrder(req.auth!, order)) {
        res.status(403).json({ error: 'Anda tidak dapat mengirim pesan pada order ini.' });
        return;
      }
      const msg = await repo.addChatMessage({
        orderId: order.id,
        senderId: req.auth!.sub,
        senderRole: req.auth!.role,
        body: parsed.data.body,
      });

      hub.publish(order.id, 'chat', msg);
      await notifyOrderParticipants(
        order,
        `Pesan Baru (${order.order_code})`,
        msg.body.slice(0, 100),
        'chat',
        req.auth!.sub
      );

      res.status(201).json({ message: msg });
    })
  );

  // --- 7. PAYMENTS & WEBHOOK ---
  app.get(
    '/api/payments/:orderId',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.orderId);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID order tidak valid.' });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: 'Order tidak ditemukan.' });
        return;
      }
      if (!canAccessOrder(req.auth!, order)) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke pembayaran order ini.' });
        return;
      }
      const payment = await repo.getPaymentByOrderId(order.id);
      if (!payment) {
        res.status(404).json({ error: 'Data pembayaran tidak ditemukan.' });
        return;
      }
      res.json({
        payment,
        gatewayActive: Boolean(config.payment?.configured),
        provider: config.payment?.providerName || 'manual',
      });
    })
  );

  app.post(
    '/api/payments/:orderId/initiate',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.orderId);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID order tidak valid.' });
        return;
      }
      const parsed = initiatePaymentSchema.safeParse(req.body || {});
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const order = await repo.getOrderById(idCheck.data);
      if (!order) {
        res.status(404).json({ error: 'Order tidak ditemukan.' });
        return;
      }
      if (req.auth!.role !== 'admin' && order.customer_id !== req.auth!.sub) {
        res.status(403).json({ error: 'Anda tidak memiliki akses memulai pembayaran ini.' });
        return;
      }

      const method = parsed.data.method || order.payment_method;
      const gatewayActive = Boolean(config.payment?.configured);
      const expiresAt =
        method === 'qris' || method === 'transfer'
          ? new Date(Date.now() + 30 * 60 * 1000).toISOString()
          : null;
      const ref = `KMJ-PAY-${order.order_code}`;

      const instructions: Record<string, unknown> =
        method === 'tunai'
          ? {
              mode: 'tunai',
              note: 'Bayarkan tunai langsung kepada driver/kurir saat pesanan selesai.',
            }
          : method === 'qris'
            ? {
                mode: 'qris',
                reference: ref,
                gatewayActive,
                qrisString: gatewayActive
                  ? `KAMOJ:${order.order_code}:${order.total_amount}`
                  : null,
                note: gatewayActive
                  ? 'Scan QRIS resmi untuk menyelesaikan pembayaran.'
                  : 'Gateway pembayaran eksternal belum aktif (PAYMENT_PROVIDER/PAYMENT_WEBHOOK_SECRET kosong). Konfirmasi pembayaran dapat dilakukan oleh admin.',
              }
            : {
                mode: method,
                reference: ref,
                gatewayActive,
                note: gatewayActive
                  ? `Selesaikan pembayaran melalui ${config.payment?.providerName}.`
                  : 'Menunggu verifikasi pembayaran oleh admin atau pengisian env PAYMENT_PROVIDER.',
              };

      const payment = await repo.updatePaymentStatus(order.id, {
        method,
        provider: config.payment?.providerName || 'manual',
        providerReference: ref,
        instructions,
        expiresAt,
      });

      res.json({
        payment,
        gatewayActive,
        provider: config.payment?.providerName || 'manual',
      });
    })
  );

  app.post(
    '/api/payments/webhook',
    asyncHandler(async (req, res) => {
      if (!config.payment?.webhookSecret) {
        res.status(501).json({
          error:
            'Webhook pembayaran belum dikonfigurasi pada server. Isi PAYMENT_WEBHOOK_SECRET terlebih dahulu.',
        });
        return;
      }

      const headerSecret = (req.header('x-webhook-secret') || '').trim();
      const sigHeader = (req.header('x-signature') || '').trim();
      const rawBody = JSON.stringify(req.body || {});
      const expectedHmac = crypto
        .createHmac('sha256', config.payment.webhookSecret)
        .update(rawBody)
        .digest('hex');

      const authorized =
        (headerSecret && timingSafeCompare(headerSecret, config.payment.webhookSecret)) ||
        (sigHeader && timingSafeCompare(sigHeader.toLowerCase(), expectedHmac.toLowerCase()));

      if (!authorized) {
        res.status(401).json({ error: 'Signature webhook pembayaran tidak valid.' });
        return;
      }

      const parsed = paymentWebhookSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const order = parsed.data.orderId
        ? await repo.getOrderById(parsed.data.orderId)
        : parsed.data.orderCode
          ? await repo.getOrderByCode(parsed.data.orderCode)
          : null;

      if (!order) {
        res.status(404).json({ error: 'Order pembayaran tidak ditemukan.' });
        return;
      }

      const statusMap: Record<string, PaymentStatus> = {
        menunggu: 'menunggu',
        dibayar: 'dibayar',
        settlement: 'dibayar',
        paid: 'dibayar',
        gagal: 'gagal',
        failed: 'gagal',
        cancel: 'gagal',
        kedaluwarsa: 'kedaluwarsa',
        expire: 'kedaluwarsa',
        refund: 'refund',
      };
      const nextStatus = statusMap[parsed.data.transactionStatus] || 'menunggu';

      const payment = await repo.updatePaymentStatus(order.id, {
        status: nextStatus,
        provider: parsed.data.provider || config.payment.providerName,
        providerReference: parsed.data.providerReference ?? undefined,
      });

      hub.publish(order.id, 'payment', { orderId: order.id, status: nextStatus, payment });
      const notif = await repo.createNotification({
        userId: order.customer_id,
        title: `Pembayaran ${order.order_code}`,
        body: `Status pembayaran diperbarui menjadi "${nextStatus}".`,
        kind: 'payment',
        orderId: order.id,
      });
      hub.publishToUser(order.customer_id, 'notification:new', notif);

      res.json({ ok: true, payment });
    })
  );

  // --- 8. DRIVER ROUTES (role === 'driver') + PUBLIC NEARBY DISCOVERY ---
  app.get(
    '/api/drivers/nearby',
    asyncHandler(async (req, res) => {
      const lat = latSchema.safeParse(Number(req.query.lat));
      const lng = lngSchema.safeParse(Number(req.query.lng));
      if (!lat.success || !lng.success) {
        res.status(400).json({ error: 'Koordinat lat/lng tidak valid.' });
        return;
      }
      const radiusKm = Math.min(30, Math.max(0.5, Number(req.query.radiusKm) || 8));
      const rawVehicle = typeof req.query.vehicleType === 'string' ? req.query.vehicleType : undefined;
      const vehicleType: DriverVehicleType | undefined =
        rawVehicle === 'motor' || rawVehicle === 'mobil' || rawVehicle === 'kurir'
          ? rawVehicle
          : undefined;

      const drivers = await repo.listNearbyDrivers({
        lat: lat.data,
        lng: lng.data,
        radiusKm,
        vehicleType,
      });
      res.json({ drivers });
    })
  );

  app.get(
    '/api/driver/profile',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const profile = await repo.getDriverProfile(req.auth!.sub);
      if (!profile) {
        res.status(404).json({ error: 'Profil driver tidak ditemukan.' });
        return;
      }
      res.json({ driverProfile: profile });
    })
  );

  app.patch(
    '/api/driver/status',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const parsed = driverStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const currentProfile = await repo.getDriverProfile(req.auth!.sub);
      if (!currentProfile) {
        res.status(404).json({ error: 'Profil driver tidak ditemukan.' });
        return;
      }
      const apps = await repo.listDriverApplications({ userId: req.auth!.sub });
      if (apps.length > 0 && (!currentProfile.verified_by_admin || apps[0].status !== 'disetujui')) {
        res.status(403).json({ error: 'Akun Driver/Kurir menunggu verifikasi Admin sebelum dapat Online.' });
        return;
      }
      const updated = await repo.updateDriverStatus(req.auth!.sub, parsed.data);
      res.json({ driverProfile: updated });
    })
  );

  app.patch(
    '/api/driver/location',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const parsed = driverLocationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const updated = await repo.updateDriverLocation(req.auth!.sub, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Profil driver tidak ditemukan.' });
        return;
      }

      const activeOrders = await repo.listOrdersForDriver(req.auth!.sub);
      for (const order of activeOrders) {
        if (
          order.status === 'diterima' ||
          order.status === 'menuju_jemput' ||
          order.status === 'berjalan'
        ) {
          hub.publish(order.id, 'driver:location', {
            orderId: order.id,
            driverId: req.auth!.sub,
            lat: updated.last_lat,
            lng: updated.last_lng,
            updatedAt: updated.location_updated_at,
          });
        }
      }

      res.json({ driverProfile: updated });
    })
  );

  app.get(
    '/api/driver/orders/available',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const profile = await repo.getDriverProfile(req.auth!.sub);
      if (!profile) {
        res.status(404).json({ error: 'Profil driver tidak ditemukan.' });
        return;
      }
      if (profile.status !== 'online') {
        res.json({
          orders: [],
          message: 'Aktifkan status Online untuk melihat order masuk.',
        });
        return;
      }
      const orders = await repo.listAvailableOrdersForDriver(profile.vehicle_type);
      res.json({ orders });
    })
  );

  app.post(
    '/api/driver/orders/:id/accept',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID order tidak valid.' });
        return;
      }
      const profile = await repo.getDriverProfile(req.auth!.sub);
      const apps = await repo.listDriverApplications({ userId: req.auth!.sub });
      if (apps.length > 0 && (!profile?.verified_by_admin || apps[0].status !== 'disetujui')) {
        res.status(403).json({ error: 'Akun Driver/Kurir belum diverifikasi Admin.' });
        return;
      }
      const result = await repo.claimOrderAtomic(idCheck.data, req.auth!.sub);
      if (!result.ok) {
        const messageMap: Record<NonNullable<typeof result.reason>, [number, string]> = {
          not_found: [404, 'Order tidak ditemukan.'],
          already_claimed: [409, 'Order sudah diambil driver lain.'],
          wrong_status: [409, 'Order sudah tidak tersedia.'],
          wrong_vehicle: [403, 'Jenis kendaraan tidak sesuai dengan order ini.'],
          driver_unavailable: [400, 'Status driver harus Online sebelum menerima order.'],
        };
        const [statusCode, msg] = messageMap[result.reason || 'wrong_status'];
        res.status(statusCode).json({ error: msg });
        return;
      }

      const order = result.order!;
      hub.publish(order.id, 'status', {
        orderId: order.id,
        status: order.status,
        driverId: order.driver_id,
        updatedAt: order.updated_at,
      });

      await notifyOrderParticipants(
        order,
        `Driver Menuju Lokasi (${order.order_code})`,
        'Order Anda telah diterima oleh driver KamOjek.',
        'order',
        req.auth!.sub
      );

      res.json({ order });
    })
  );

  app.post(
    '/api/driver/orders/:id/reject',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID order tidak valid.' });
        return;
      }
      res.json({ ok: true, orderId: idCheck.data, message: 'Order dilewati.' });
    })
  );

  // --- 9. IN-APP NOTIFICATIONS & WEB PUSH SUBSCRIPTIONS ---
  app.get(
    '/api/notifications',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
      const notifications = await repo.listNotifications(req.auth!.sub, limit);
      const unreadCount = notifications.filter((n) => !n.is_read).length;
      res.json({ notifications, unreadCount });
    })
  );

  app.get(
    '/api/notifications/stream',
    authMiddleware,
    asyncHandler(async (req, res) => {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      res.write(`event: connected\ndata: ${JSON.stringify({ userId: req.auth!.sub })}\n\n`);

      const unsubscribe = hub.subscribeUser(req.auth!.sub, res);
      req.on('close', () => {
        unsubscribe();
      });
    })
  );

  app.patch(
    '/api/notifications/:id/read',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID notifikasi tidak valid.' });
        return;
      }
      const ok = await repo.markNotificationRead(idCheck.data, req.auth!.sub);
      if (!ok) {
        res.status(404).json({ error: 'Notifikasi tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  app.post(
    '/api/notifications/read-all',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const marked = await repo.markAllNotificationsRead(req.auth!.sub);
      res.json({ ok: true, marked });
    })
  );

  app.get('/api/notifications/push/config', (_req, res) => {
    res.json({
      webPushConfigured: Boolean(config.webPush?.configured),
      publicKey: config.webPush?.configured ? config.webPush.publicKey : null,
    });
  });

  app.post(
    '/api/notifications/push/subscribe',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const parsed = pushSubscribeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const subscription = await repo.savePushSubscription({
        userId: req.auth!.sub,
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        userAgent: req.header('user-agent') || null,
      });
      res.status(201).json({
        subscription,
        webPushConfigured: Boolean(config.webPush?.configured),
      });
    })
  );

  app.delete(
    '/api/notifications/push/subscribe',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
      if (!endpoint) {
        res.status(400).json({ error: 'Endpoint push wajib diisi.' });
        return;
      }
      const removed = await repo.deletePushSubscription(req.auth!.sub, endpoint);
      res.json({ ok: removed });
    })
  );

  const localOnlyAppStateKeys = new Set([
    'kamoj_theme',
    'kamoj_token',
    'token',
    'kamoj_v3_admin_logged_in',
    'kamoj_v3_logged_out_gate',
  ]);

  app.get(
    '/api/app-state',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const state = await repo.getAppState(req.auth!.sub);
      res.json({ state });
    })
  );

  app.post(
    '/api/app-state/migrate',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const entries = req.body?.entries;
      if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
        res.status(400).json({ error: 'Data migrasi aplikasi tidak valid.' });
        return;
      }
      const filtered = Object.fromEntries(
        Object.entries(entries).filter(
          ([key, value]) =>
            key.length > 0 &&
            key.length <= 160 &&
            value !== undefined &&
            !localOnlyAppStateKeys.has(key)
        )
      );
      if (Object.keys(filtered).length > 100) {
        res.status(400).json({ error: 'Terlalu banyak data migrasi aplikasi.' });
        return;
      }
      const forbiddenAdminData = Object.keys(filtered).some(
        (key) => key.startsWith('kamoj_v3_admin_') || key === 'kamoj_admin_config'
      );
      if (forbiddenAdminData && req.auth!.role !== 'admin') {
        res.status(403).json({ error: 'Data admin hanya dapat dimigrasikan oleh akun admin.' });
        return;
      }
      const state = await repo.migrateAppState(req.auth!.sub, filtered);
      res.json({ state });
    })
  );

  app.put(
    '/api/app-state/:key',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const key = String(req.params.key || '');
      if (
        !key ||
        key.length > 160 ||
        localOnlyAppStateKeys.has(key) ||
        !Object.hasOwn(req.body || {}, 'value')
      ) {
        res.status(400).json({ error: 'Kunci dan nilai data aplikasi wajib diisi.' });
        return;
      }
      if (
        (key.startsWith('kamoj_v3_admin_') || key === 'kamoj_admin_config') &&
        req.auth!.role !== 'admin'
      ) {
        res.status(403).json({ error: 'Data admin hanya dapat diubah oleh akun admin.' });
        return;
      }
      await repo.setAppState(req.auth!.sub, key, req.body.value);
      res.json({ ok: true });
    })
  );

  // --- 10. ADMIN ROUTES (role === 'admin') ---
  app.get(
    '/api/admin/overview',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const [users, drivers, driverApps, orders, payments] = await Promise.all([
        repo.listUsers(),
        repo.listDrivers(),
        repo.listDriverApplications(),
        repo.listAllOrders({ limit: 250 }),
        repo.listPayments(),
      ]);

      const revenuePaid = payments
        .filter((p) => p.status === 'dibayar')
        .reduce((acc, p) => acc + p.amount, 0);

      res.json({
        overview: {
          totalUsers: users.length,
          totalDrivers: drivers.length,
          onlineDrivers: drivers.filter((d) => d.status === 'online').length,
          pendingApplications: driverApps.filter((a) => a.status === 'menunggu').length,
          totalOrders: orders.length,
          activeOrders: orders.filter(
            (o) =>
              o.status === 'baru' ||
              o.status === 'diterima' ||
              o.status === 'menuju_jemput' ||
              o.status === 'berjalan'
          ).length,
          completedOrders: orders.filter((o) => o.status === 'selesai').length,
          revenuePaid,
        },
      });
    })
  );

  app.get(
    '/api/admin/users',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const role =
        req.query.role === 'customer' ||
        req.query.role === 'driver' ||
        req.query.role === 'admin'
          ? req.query.role
          : undefined;
      const users = await repo.listUsers({ role });
      res.json({ users: users.map(toPublicUser) });
    })
  );

  app.get('/api/admin/config', authMiddleware, requireRole('admin'), asyncHandler(async (_req,res)=>{const logs=await repo.listAuditLogs({limit:200});const hit=logs.find((x:any)=>x.targetType==='admin_config');let data=null;try{data=hit?JSON.parse(hit.detail):null;}catch{}res.json({data});}));
app.post('/api/admin/config', authMiddleware, requireRole('admin'), asyncHandler(async (req,res)=>{const data=(req.body&&req.body.data)||null;await recordAdminAudit(req,'sistem',String((req.body&&req.body.action)||'save'),JSON.stringify(data),'admin_config',String((req.body&&req.body.tab)||''));res.json({ok:true,data});}));
app.get('/api/admin/reviews', authMiddleware, requireRole('admin'), asyncHandler(async (_req, res) => { const reviews = await (repo as any).listReviews ? await (repo as any).listReviews() : []; res.json({ reviews }); }));
  app.get('/api/admin/archived', authMiddleware, requireRole('admin'), asyncHandler(async (_req, res) => { const archived = await (repo as any).listArchived ? await (repo as any).listArchived() : []; res.json({ archived }); }));
  app.post('/api/admin/archive', authMiddleware, requireRole('admin'), asyncHandler(async (req, res) => { const entityType = String(req.body?.entityType || ''); const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [String(req.body?.id || '')].filter(Boolean); if (entityType === '' || ids.length === 0) { res.status(400).json({ error: 'entityType dan id wajib diisi.' }); return; } const archived = await (repo as any).archiveEntities(entityType, ids); res.json({ ok: true, archived, softDelete: true }); }));
  // Hasil simulasi dari web resmi masuk database berlabel Simulasi
  // (tab Simulasi admin), terpisah dari data asli. Bukan order asli.
  app.post(
    '/api/simulation/records',
    authRateLimit,
    asyncHandler(async (req, res) => {
      const feature = String(req.body?.feature || '');
      const role = String(req.body?.role || 'penumpang');
      const payload = req.body?.payload;
      if (!['order', 'daftar', 'dukungan', 'rating'].includes(feature)) {
        res.status(400).json({ error: 'Jenis simulasi tidak dikenal.' });
        return;
      }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        res.status(400).json({ error: 'Data simulasi wajib berupa objek.' });
        return;
      }
      if (JSON.stringify(payload).length > 4000) {
        res.status(400).json({ error: 'Data simulasi terlalu besar.' });
        return;
      }
      const item = await (repo as any).runSimulation(
        feature,
        ['penumpang', 'driver', 'kurir', 'admin'].includes(role) ? role : 'penumpang',
        payload
      );
      res.status(201).json({ item });
    })
  );

  app.get('/api/admin/simulation', authMiddleware, requireRole('admin'), asyncHandler(async (_req,res)=>{ const items=await (repo as any).listSimulation(); res.json({items}); }));  app.post('/api/admin/simulation/run', authMiddleware, requireRole('admin'), asyncHandler(async (req,res)=>{ const item=await (repo as any).runSimulation(String(req.body?.feature||'simulasi'),String(req.body?.role||'admin'),req.body?.payload||{}); res.json({item}); }));  app.post('/api/admin/simulation/reset', authMiddleware, requireRole('admin'), asyncHandler(async (_req,res)=>{ const archived=await (repo as any).resetSimulation(); res.json({ok:true,archived,softDelete:true}); }));  app.patch('/api/admin/reviews/:id', authMiddleware, requireRole('admin'), asyncHandler(async (req,res)=>{ const rating=Math.min(5,Math.max(1,Number(req.body?.rating)||5)); const review=await (repo as any).updateReview(String(req.params.id),rating,String(req.body?.comment||''),String((req as any).user?.id||'admin')); if(review===null){res.status(404).json({error:'Ulasan tidak ditemukan.'});return;} res.json({review}); }));  app.patch(
    '/api/admin/users/:userId',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.userId);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID user tidak valid.' });
        return;
      }
      const parsed = adminUserUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const user = await repo.adminUpdateUser(idCheck.data, parsed.data);
      if (!user) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      await recordAdminAudit(
        req,
        'pelanggan',
        'Update Pengguna',
        `Pengguna ${user.email} (${user.role}): aktif=${user.is_active ? 'ya' : 'suspend'}`,
        'user',
        user.id
      );
      res.json({ user: toPublicUser(user) });
    })
  );

  app.get(
    '/api/admin/team',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const actor = await repo.findUserById(req.auth!.sub);
      if (!actor || actor.role !== 'admin' || !actor.is_active) {
        res.status(403).json({ error: 'Akses admin tidak aktif.' });
        return;
      }
      const admins = await repo.listAdmins();
      res.json({ admins: admins.map(toPublicAdminUser) });
    })
  );

  app.post(
    '/api/admin/team',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const actor = await repo.findUserById(req.auth!.sub);
      if (
        !actor ||
        actor.role !== 'admin' ||
        !actor.is_active ||
        (actor.email.toLowerCase() !== PRIMARY_SUPER_ADMIN_EMAIL &&
          actor.admin_role !== 'Super Admin')
      ) {
        res.status(403).json({ error: 'Hanya Super Admin aktif yang dapat mengelola tim admin.' });
        return;
      }
      const parsed = createAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      if (await repo.findUserByEmail(parsed.data.email)) {
        res.status(409).json({ error: 'Email sudah terdaftar. Gunakan email admin lain.' });
        return;
      }

      const { user } = await repo.createUser({
        email: parsed.data.email,
        fullName: parsed.data.fullName,
        passwordHash: await hashPassword(parsed.data.password),
        role: 'admin',
        adminRole: parsed.data.adminRole,
      });
      logInfo('Admin team member added', {
        createdBy: actor.id,
        newAdminId: user.id,
        adminRole: user.admin_role,
      });
      res.status(201).json({ admin: toPublicAdminUser(user) });
    })
  );

  app.patch(
    '/api/admin/team/:id',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const actor = await repo.findUserById(req.auth!.sub);
      if (
        !actor ||
        actor.role !== 'admin' ||
        !actor.is_active ||
        (actor.email.toLowerCase() !== PRIMARY_SUPER_ADMIN_EMAIL &&
          actor.admin_role !== 'Super Admin')
      ) {
        res.status(403).json({ error: 'Hanya Super Admin aktif yang dapat mengelola tim admin.' });
        return;
      }
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID admin tidak valid.' });
        return;
      }
      const parsed = updateAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const target = await repo.findUserById(idCheck.data);
      if (!target || target.role !== 'admin') {
        res.status(404).json({ error: 'Akun admin tidak ditemukan.' });
        return;
      }
      if (target.email.toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL) {
        res.status(403).json({ error: 'Admin utama tidak dapat diubah atau dinonaktifkan.' });
        return;
      }
      const admin = await repo.updateAdminMember(target.id, parsed.data);
      if (!admin) {
        res.status(404).json({ error: 'Akun admin tidak ditemukan.' });
        return;
      }
      res.json({ admin: toPublicAdminUser(admin) });
    })
  );

  app.delete(
    '/api/admin/team/:id',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const actor = await repo.findUserById(req.auth!.sub);
      if (
        !actor ||
        actor.role !== 'admin' ||
        !actor.is_active ||
        (actor.email.toLowerCase() !== PRIMARY_SUPER_ADMIN_EMAIL &&
          actor.admin_role !== 'Super Admin')
      ) {
        res.status(403).json({ error: 'Hanya Super Admin aktif yang dapat mengelola tim admin.' });
        return;
      }
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID admin tidak valid.' });
        return;
      }
      const target = await repo.findUserById(idCheck.data);
      if (!target || target.role !== 'admin') {
        res.status(404).json({ error: 'Akun admin tidak ditemukan.' });
        return;
      }
      if (
        target.email.toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL ||
        target.id === actor.id
      ) {
        res.status(403).json({ error: 'Admin utama atau akun yang sedang digunakan tidak dapat dihapus.' });
        return;
      }
      if (!(await repo.deleteAdminMember(target.id))) {
        res.status(404).json({ error: 'Akun admin tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/admin/driver-applications',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const status =
        req.query.status === 'menunggu' ||
        req.query.status === 'disetujui' ||
        req.query.status === 'ditolak'
          ? req.query.status
          : undefined;
      const applications = await repo.listDriverApplications({ status });
      res.json({ applications });
    })
  );

  app.patch(
    '/api/admin/driver-applications/:id',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID pendaftaran driver tidak valid.' });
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
        reviewedBy: req.auth!.sub,
      });
      if (!application) {
        res.status(404).json({ error: 'Pendaftaran driver tidak ditemukan.' });
        return;
      }

      if (application.user_id) {
        const notif = await repo.createNotification({
          userId: application.user_id,
          title:
            application.status === 'disetujui'
              ? 'Pendaftaran Mitra Disetujui!'
              : 'Pendaftaran Mitra Ditolak',
          body:
            application.status === 'disetujui'
              ? 'Akun mitra KamOjek Anda sudah diverifikasi admin dan siap menerima order.'
              : application.admin_note || 'Silakan perbaiki data/dokumen pendaftaran Anda.',
          kind: 'driver_application',
        });
        hub.publishToUser(application.user_id, 'notification:new', notif);
      }

      await recordAdminAudit(
        req,
        'driver',
        application.status === 'disetujui' ? 'Setujui Mitra Driver/Kurir' : 'Tolak Mitra Driver/Kurir',
        `${application.full_name} (${application.service_type.toUpperCase()}) — ${application.status}`,
        'driver_application',
        application.id
      );

      res.json({ application });
    })
  );

  app.get(
    '/api/admin/payments',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const rawStatus = typeof req.query.status === 'string' ? req.query.status : undefined;
      const status: PaymentStatus | undefined =
        rawStatus === 'menunggu' ||
        rawStatus === 'dibayar' ||
        rawStatus === 'gagal' ||
        rawStatus === 'kedaluwarsa' ||
        rawStatus === 'refund'
          ? rawStatus
          : undefined;
      const payments = await repo.listPayments({ status });
      res.json({ payments });
    })
  );

  app.patch(
    '/api/admin/payments/:id',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID pembayaran tidak valid.' });
        return;
      }
      const parsed = adminPaymentUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const payment = await repo.updatePaymentById(idCheck.data, parsed.data);
      if (!payment) {
        res.status(404).json({ error: 'Data pembayaran tidak ditemukan.' });
        return;
      }
      const order = await repo.getOrderById(payment.order_id);
      if (order) {
        hub.publish(order.id, 'payment', { orderId: order.id, status: payment.status, payment });
        const notif = await repo.createNotification({
          userId: order.customer_id,
          title: `Pembayaran ${order.order_code}`,
          body: `Status pembayaran diperbarui admin menjadi "${payment.status}".`,
          kind: 'payment',
          orderId: order.id,
        });
        hub.publishToUser(order.customer_id, 'notification:new', notif);
      }
      await recordAdminAudit(
        req,
        'pembayaran',
        'Verifikasi Pembayaran',
        `Pembayaran ${payment.provider_reference || payment.id} diubah menjadi "${payment.status}".`,
        'payment',
        payment.id
      );
      res.json({ payment });
    })
  );

  app.get(
    '/api/admin/orders',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const rawService =
        typeof req.query.serviceType === 'string' ? req.query.serviceType : undefined;
      const rawStatus =
        typeof req.query.status === 'string' ? req.query.status : undefined;
      const orders = await repo.listAllOrders({
        serviceType: rawService as ServiceType | undefined,
        status: rawStatus as OrderStatus | undefined,
        limit: Math.min(200, Math.max(1, Number(req.query.limit) || 100)),
      });
      res.json({ orders });
    })
  );

  app.get(
    '/api/admin/drivers',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const actor = await repo.findUserById(req.auth!.sub);
      if (!actor || actor.role !== 'admin' || !actor.is_active) {
        res.status(403).json({ error: 'Akses admin tidak aktif.' });
        return;
      }
      const city = typeof req.query.city === 'string' ? req.query.city : undefined;
      const status =
        req.query.status === 'online' ||
        req.query.status === 'offline' ||
        req.query.status === 'sibuk'
          ? req.query.status
          : undefined;
      const drivers = await repo.listDrivers({ city, status });
      res.json({ drivers });
    })
  );

  app.patch(
    '/api/admin/drivers/:userId',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.userId);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID driver tidak valid.' });
        return;
      }
      const parsed = adminDriverUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const driver = await repo.adminUpdateDriver(idCheck.data, parsed.data);
      if (!driver) {
        res.status(404).json({ error: 'Driver tidak ditemukan.' });
        return;
      }
      await recordAdminAudit(
        req,
        'driver',
        parsed.data.isActive === false
          ? 'Suspend Akun Driver'
          : parsed.data.isActive === true
            ? 'Aktifkan Akun Driver'
            : 'Update Driver',
        `Driver ${driver.full_name} (${driver.plate_number}): aktif=${driver.is_active}, status=${driver.status}, verified=${driver.verified_by_admin}`,
        'driver',
        driver.user_id
      );
      res.json({ driverProfile: driver, driver });
    })
  );

  app.get(
    '/api/admin/products',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const products = await repo.listProducts({ includeInactive: true });
      res.json({ products });
    })
  );

  app.post(
    '/api/admin/products',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const parsed = upsertProductSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const product = await repo.upsertProduct({
        ...parsed.data,
        description: parsed.data.description || '',
      });
      await recordAdminAudit(
        req,
        'produk',
        'Tambah Produk',
        `${product.title} (${product.product_type}) Rp${product.price.toLocaleString('id-ID')}`,
        'product',
        product.id
      );
      res.status(201).json({ product });
    })
  );

  app.put(
    '/api/admin/products/:id',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID produk tidak valid.' });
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
        description: parsed.data.description || '',
      });
      await recordAdminAudit(
        req,
        'produk',
        'Edit Produk',
        `${product.title} (${product.product_type}) Rp${product.price.toLocaleString('id-ID')}`,
        'product',
        product.id
      );
      res.json({ product });
    })
  );

  app.delete(
    '/api/admin/products/:id',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID produk tidak valid.' });
        return;
      }
      const deleted = await repo.deleteProduct(idCheck.data);
      if (!deleted) {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }
      await recordAdminAudit(
        req,
        'produk',
        'Hapus Produk',
        `Produk ID ${idCheck.data} dihapus.`,
        'product',
        idCheck.data
      );
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/admin/promos',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const promos = await repo.listPromos({ includeInactive: true });
      res.json({ promos });
    })
  );

  app.post(
    '/api/admin/promos',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const parsed = upsertPromoSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const promo = await repo.upsertPromo(parsed.data);
      await recordAdminAudit(
        req,
        'promo',
        'Tambah Promo',
        `${promo.code} — diskon ${promo.discount_percent}%`,
        'promo',
        promo.id
      );
      res.status(201).json({ promo });
    })
  );

  app.put(
    '/api/admin/promos/:id',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID promo tidak valid.' });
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
        'promo',
        'Edit Promo',
        `${promo.code} — diskon ${promo.discount_percent}%, aktif=${promo.is_active}`,
        'promo',
        promo.id
      );
      res.json({ promo });
    })
  );

  app.delete(
    '/api/admin/promos/:id',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID promo tidak valid.' });
        return;
      }
      const deleted = await repo.deletePromo(idCheck.data);
      if (!deleted) {
        res.status(404).json({ error: 'Promo tidak ditemukan.' });
        return;
      }
      await recordAdminAudit(
        req,
        'promo',
        'Hapus Promo',
        `Promo ID ${idCheck.data} dihapus.`,
        'promo',
        idCheck.data
      );
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/admin/tariffs',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const tariffs = await repo.listTariffs();
      res.json({ tariffs });
    })
  );

  app.put(
    '/api/admin/tariffs',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const parsed = upsertTariffSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const tariff = await repo.upsertTariff(parsed.data);
      await recordAdminAudit(
        req,
        'tarif',
        'Simpan Tarif Layanan',
        `${tariff.region_name} (${tariff.service_type}): base Rp${tariff.base_fare}, /km Rp${tariff.per_km_rate}`,
        'tariff',
        tariff.id
      );
      res.json({ tariff });
    })
  );

  app.get(
    '/api/admin/audit-logs',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const rawCat = typeof req.query.category === 'string' ? req.query.category : undefined;
      const validCategories = new Set<AuditLogCategory>([
        'order',
        'driver',
        'tarif',
        'promo',
        'produk',
        'pembayaran',
        'pelanggan',
        'sistem',
      ]);
      const category =
        rawCat && validCategories.has(rawCat as AuditLogCategory)
          ? (rawCat as AuditLogCategory)
          : undefined;
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
      const logs = await repo.listAuditLogs({ category, limit });
      res.json({ logs });
    })
  );

  const csvCell = (val: unknown): string => {
    const raw = val === null || val === undefined ? '' : String(val);
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };

  app.get(
    '/api/admin/reports',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const rawFrom = typeof req.query.from === 'string' ? req.query.from.trim() : '';
      const rawTo = typeof req.query.to === 'string' ? req.query.to.trim() : '';
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;
      const fromDate = dateRe.test(rawFrom) ? rawFrom : '';
      const toDate = dateRe.test(rawTo) ? rawTo : '';
      const reportType =
        req.query.type === 'orders' ||
        req.query.type === 'drivers' ||
        req.query.type === 'payments'
          ? req.query.type
          : 'summary';
      const format = req.query.format === 'csv' ? 'csv' : 'json';

      const inRange = (iso: string): boolean => {
        const day = iso.slice(0, 10);
        if (fromDate && day < fromDate) return false;
        if (toDate && day > toDate) return false;
        return true;
      };

      const [ordersAll, driversAll, paymentsAll] = await Promise.all([
        repo.listAllOrders({ limit: 500 }),
        repo.listDrivers(),
        repo.listPayments(),
      ]);

      const orders = ordersAll.filter((o) => inRange(o.created_at));
      const payments = paymentsAll.filter((p) => inRange(p.created_at));
      const drivers = driversAll.filter((d) => inRange(d.created_at));

      const revenuePaid = payments
        .filter((p) => p.status === 'dibayar')
        .reduce((acc, p) => acc + p.amount, 0);
      const revenuePending = payments
        .filter((p) => p.status === 'menunggu')
        .reduce((acc, p) => acc + p.amount, 0);

      const summary = {
        from: fromDate || null,
        to: toDate || null,
        totalOrders: orders.length,
        completedOrders: orders.filter((o) => o.status === 'selesai').length,
        cancelledOrders: orders.filter((o) => o.status === 'dibatalkan').length,
        activeOrders: orders.filter(
          (o) =>
            o.status === 'baru' ||
            o.status === 'diterima' ||
            o.status === 'menuju_jemput' ||
            o.status === 'berjalan'
        ).length,
        totalDrivers: drivers.length,
        verifiedDrivers: drivers.filter((d) => d.verified_by_admin).length,
        suspendedDrivers: drivers.filter((d) => !d.is_active).length,
        revenuePaid,
        revenuePending,
        totalPayments: payments.length,
        paidPayments: payments.filter((p) => p.status === 'dibayar').length,
      };

      if (format === 'csv') {
        let lines: string[] = [];
        if (reportType === 'drivers') {
          lines = [
            ['ID', 'Nama', 'Email', 'HP', 'Layanan', 'Kendaraan', 'Plat', 'Kota', 'Status', 'Verifikasi', 'Aktif', 'Trip', 'Rating', 'Terdaftar'].map(csvCell).join(','),
            ...drivers.map((d) =>
              [
                d.user_id,
                d.full_name,
                d.email,
                d.phone || '',
                d.vehicle_type,
                d.vehicle_model,
                d.plate_number,
                d.city,
                d.status,
                d.verified_by_admin ? 'disetujui' : 'menunggu',
                d.is_active ? 'aktif' : 'suspend',
                d.total_trips,
                d.rating,
                d.created_at,
              ]
                .map(csvCell)
                .join(',')
            ),
          ];
        } else if (reportType === 'payments') {
          lines = [
            ['ID Pembayaran', 'ID Order', 'Metode', 'Jumlah', 'Status', 'Provider', 'Referensi', 'Dibayar Pada', 'Dibuat'].map(csvCell).join(','),
            ...payments.map((p) =>
              [
                p.id,
                p.order_id,
                p.method,
                p.amount,
                p.status,
                p.provider || 'manual',
                p.provider_reference || '',
                p.paid_at || '',
                p.created_at,
              ]
                .map(csvCell)
                .join(',')
            ),
          ];
        } else {
          lines = [
            ['Kode Order', 'Layanan', 'Status', 'Metode Bayar', 'Jarak (km)', 'Subtotal', 'Biaya Layanan', 'Diskon', 'Total', 'Promo', 'Jemput', 'Tujuan', 'Dibuat'].map(csvCell).join(','),
            ...orders.map((o) =>
              [
                o.order_code,
                o.service_type,
                o.status,
                o.payment_method,
                o.distance_km,
                o.subtotal_amount,
                o.service_fee,
                o.discount_amount,
                o.total_amount,
                o.promo_code || '',
                o.pickup_address || o.pickup_name || '',
                o.destination_address || o.destination_name || '',
                o.created_at,
              ]
                .map(csvCell)
                .join(',')
            ),
          ];
        }
        const filename = `kamojek-laporan-${reportType}-${fromDate || 'awal'}-${toDate || 'sekarang'}.csv`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send('\uFEFF' + lines.join('\n'));
        return;
      }

      res.json({ summary, orders, drivers, payments });
    })
  );

  // --- 14. DRIVER/KURIR WALLET: DEPOSIT, WITHDRAW (WD) & LEDGER ---
  const getWalletLimits = () => ({
    minDeposit: config.wallet?.minDeposit ?? 10000,
    maxDeposit: config.wallet?.maxDeposit ?? 10_000_000,
    minWithdrawal: config.wallet?.minWithdrawal ?? 20000,
    maxWithdrawal: config.wallet?.maxWithdrawal ?? 10_000_000,
    withdrawFee: config.wallet?.withdrawFee ?? 0,
    gatewayActive: Boolean(config.payment?.configured),
    provider: config.payment?.providerName || 'manual',
  });

  const generateWalletRef = (prefix: 'DEP' | 'WD') => {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `${prefix}-${datePart}-${randPart}`;
  };

  app.get(
    '/api/driver/wallet',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const driverId = req.auth!.sub;
      const [wallet, deposits, withdrawals, ledger] = await Promise.all([
        repo.getDriverWallet(driverId),
        repo.listWalletDeposits({ driverId, limit: 30 }),
        repo.listWalletWithdrawals({ driverId, limit: 30 }),
        repo.listWalletLedger({ driverId, limit: 50 }),
      ]);
      res.json({
        wallet,
        config: getWalletLimits(),
        deposits,
        withdrawals,
        ledger,
      });
    })
  );

  app.get(
    '/api/driver/wallet/ledger',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
      const ledger = await repo.listWalletLedger({ driverId: req.auth!.sub, limit });
      res.json({ ledger });
    })
  );

  app.get(
    '/api/driver/wallet/deposits',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
      const rawStatus = typeof req.query.status === 'string' ? req.query.status : '';
      const allowed: WalletDepositStatus[] = ['menunggu', 'dibayar', 'gagal', 'kedaluwarsa'];
      const status = allowed.includes(rawStatus as WalletDepositStatus)
        ? (rawStatus as WalletDepositStatus)
        : undefined;
      const deposits = await repo.listWalletDeposits({ driverId: req.auth!.sub, status, limit });
      res.json({ deposits });
    })
  );

  app.post(
    '/api/driver/wallet/deposits',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const parsed = createDepositSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const limits = getWalletLimits();
      if (parsed.data.amount < limits.minDeposit) {
        res.status(400).json({
          error: `Nominal deposit minimal Rp${limits.minDeposit.toLocaleString('id-ID')}.`,
        });
        return;
      }
      if (parsed.data.amount > limits.maxDeposit) {
        res.status(400).json({
          error: `Nominal deposit maksimal Rp${limits.maxDeposit.toLocaleString('id-ID')}.`,
        });
        return;
      }

      const referenceCode = generateWalletRef('DEP');
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const instructions: Record<string, unknown> = {
        mode: parsed.data.method,
        reference: referenceCode,
        amount: parsed.data.amount,
        gatewayActive: limits.gatewayActive,
        note: limits.gatewayActive
          ? `Selesaikan pembayaran deposit melalui ${limits.provider} dengan kode referensi ${referenceCode}.`
          : 'Permintaan deposit tercatat. Konfirmasi pembayaran akan diproses oleh admin (atau otomatis jika gateway pembayaran dikonfigurasi).',
      };

      const deposit = await repo.createWalletDeposit({
        referenceCode,
        driverId: req.auth!.sub,
        amount: parsed.data.amount,
        method: parsed.data.method,
        provider: limits.provider,
        note: parsed.data.note ?? null,
        instructions,
        expiresAt,
      });

      await repo.createAuditLog({
        actorUserId: req.auth!.sub,
        actorEmail: req.auth!.email,
        category: 'pembayaran',
        action: 'deposit_request',
        detail: `Driver mengajukan deposit ${referenceCode} sebesar Rp${deposit.amount.toLocaleString('id-ID')} (${deposit.method.toUpperCase()}).`,
        targetType: 'wallet_deposit',
        targetId: deposit.id,
      });

      res.status(201).json({ deposit, config: limits });
    })
  );

  app.get(
    '/api/driver/wallet/withdrawals',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
      const rawStatus = typeof req.query.status === 'string' ? req.query.status : '';
      const allowed: WalletWithdrawalStatus[] = ['menunggu', 'disetujui', 'ditolak', 'dibayar'];
      const status = allowed.includes(rawStatus as WalletWithdrawalStatus)
        ? (rawStatus as WalletWithdrawalStatus)
        : undefined;
      const withdrawals = await repo.listWalletWithdrawals({
        driverId: req.auth!.sub,
        status,
        limit,
      });
      res.json({ withdrawals });
    })
  );

  app.post(
    '/api/driver/wallet/withdrawals',
    authMiddleware,
    requireRole('driver'),
    asyncHandler(async (req, res) => {
      const parsed = createWithdrawalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const limits = getWalletLimits();
      if (parsed.data.amount < limits.minWithdrawal) {
        res.status(400).json({
          error: `Nominal penarikan minimal Rp${limits.minWithdrawal.toLocaleString('id-ID')}.`,
        });
        return;
      }
      if (parsed.data.amount > limits.maxWithdrawal) {
        res.status(400).json({
          error: `Nominal penarikan maksimal Rp${limits.maxWithdrawal.toLocaleString('id-ID')}.`,
        });
        return;
      }

      const referenceCode = generateWalletRef('WD');
      const result = await repo.createWalletWithdrawalAtomic({
        referenceCode,
        driverId: req.auth!.sub,
        amount: parsed.data.amount,
        fee: limits.withdrawFee,
        destinationType: parsed.data.destinationType,
        destinationChannel: parsed.data.destinationChannel,
        destinationAccount: parsed.data.destinationAccount,
        destinationName: parsed.data.destinationName,
        note: parsed.data.note ?? null,
      });

      if (!result.ok) {
        res.status(400).json({
          error: `Saldo tidak mencukupi. Saldo tersedia: Rp${result.availableBalance.toLocaleString('id-ID')} (termasuk biaya admin Rp${limits.withdrawFee.toLocaleString('id-ID')}).`,
          availableBalance: result.availableBalance,
        });
        return;
      }

      await repo.createAuditLog({
        actorUserId: req.auth!.sub,
        actorEmail: req.auth!.email,
        category: 'pembayaran',
        action: 'withdrawal_request',
        detail: `Driver mengajukan WD ${referenceCode} Rp${result.withdrawal.amount.toLocaleString('id-ID')} (biaya Rp${result.withdrawal.fee.toLocaleString('id-ID')}) ke ${result.withdrawal.destination_channel} ${result.withdrawal.destination_account}.`,
        targetType: 'wallet_withdrawal',
        targetId: result.withdrawal.id,
      });

      res.status(201).json({
        withdrawal: result.withdrawal,
        wallet: result.wallet,
        ledger: result.ledger,
      });
    })
  );

  // Gateway webhook for automatic driver deposit confirmation (requires PAYMENT_WEBHOOK_SECRET)
  app.post(
    '/api/webhooks/wallet-deposit',
    asyncHandler(async (req, res) => {
      if (!config.payment?.webhookSecret) {
        res.status(503).json({
          error:
            'Webhook deposit belum dikonfigurasi pada server. Isi PAYMENT_WEBHOOK_SECRET terlebih dahulu.',
        });
        return;
      }

      const headerSecret = (req.header('x-webhook-secret') || '').trim();
      const sigHeader = (req.header('x-signature') || '').trim();
      const rawBody = JSON.stringify(req.body || {});
      const expectedHmac = crypto
        .createHmac('sha256', config.payment.webhookSecret)
        .update(rawBody)
        .digest('hex');

      const authorized =
        (headerSecret && timingSafeCompare(headerSecret, config.payment.webhookSecret)) ||
        (sigHeader && timingSafeCompare(sigHeader.toLowerCase(), expectedHmac.toLowerCase()));

      if (!authorized) {
        res.status(401).json({ error: 'Signature webhook deposit tidak valid.' });
        return;
      }

      const parsed = walletDepositWebhookSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const deposit = parsed.data.depositId
        ? await repo.getWalletDepositById(parsed.data.depositId)
        : parsed.data.referenceCode
          ? await repo.getWalletDepositByRef(parsed.data.referenceCode)
          : null;

      if (!deposit) {
        res.status(404).json({ error: 'Data deposit tidak ditemukan.' });
        return;
      }

      const statusMap: Record<string, 'menunggu' | 'dibayar' | 'gagal' | 'kedaluwarsa'> = {
        menunggu: 'menunggu',
        dibayar: 'dibayar',
        settlement: 'dibayar',
        paid: 'dibayar',
        gagal: 'gagal',
        failed: 'gagal',
        cancel: 'gagal',
        kedaluwarsa: 'kedaluwarsa',
        expire: 'kedaluwarsa',
      };
      const nextStatus = statusMap[parsed.data.transactionStatus] || 'menunggu';

      if (nextStatus === 'menunggu') {
        res.json({ ok: true, idempotent: true, deposit });
        return;
      }

      const result = await repo.confirmWalletDepositAtomic({
        depositId: deposit.id,
        status: nextStatus,
        provider: parsed.data.provider || config.payment.providerName,
        providerReference: parsed.data.providerReference ?? undefined,
      });

      if (!result.ok) {
        if (result.reason === 'already_processed') {
          res.json({ ok: true, idempotent: true, deposit: result.deposit });
          return;
        }
        res.status(404).json({ error: 'Data deposit tidak ditemukan.' });
        return;
      }

      const notif = await repo.createNotification({
        userId: result.deposit.driver_id,
        title: `Deposit ${result.deposit.reference_code}`,
        body:
          result.deposit.status === 'dibayar'
            ? `Saldo Rp${result.deposit.amount.toLocaleString('id-ID')} berhasil masuk ke dompet Anda.`
            : `Status deposit diperbarui menjadi "${result.deposit.status}".`,
        kind: 'wallet',
      });
      hub.publishToUser(result.deposit.driver_id, 'notification', notif);

      await repo.createAuditLog({
        actorUserId: null,
        actorEmail: 'webhook@kamoj.system',
        category: 'pembayaran',
        action: `deposit_webhook_${result.deposit.status}`,
        detail: `Webhook mengonfirmasi deposit ${result.deposit.reference_code} menjadi ${result.deposit.status}.`,
        targetType: 'wallet_deposit',
        targetId: result.deposit.id,
      });

      res.json({
        ok: true,
        deposit: result.deposit,
        wallet: result.wallet,
        ledger: result.ledger ?? null,
      });
    })
  );

  // Admin Wallet Management
  app.get(
    '/api/admin/wallet/summary',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const summary = await repo.getAdminWalletSummary();
      res.json({ summary, config: getWalletLimits() });
    })
  );

  app.get(
    '/api/admin/wallet/wallets',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const wallets = await repo.listDriverWallets();
      res.json({ wallets });
    })
  );

  app.get(
    '/api/admin/wallet/deposits',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
      const rawStatus = typeof req.query.status === 'string' ? req.query.status : '';
      const allowed: WalletDepositStatus[] = ['menunggu', 'dibayar', 'gagal', 'kedaluwarsa'];
      const status = allowed.includes(rawStatus as WalletDepositStatus)
        ? (rawStatus as WalletDepositStatus)
        : undefined;
      const driverId =
        typeof req.query.driverId === 'string' && uuidSchema.safeParse(req.query.driverId).success
          ? req.query.driverId
          : undefined;
      const deposits = await repo.listWalletDeposits({ driverId, status, limit });
      res.json({ deposits });
    })
  );

  app.post(
    '/api/admin/wallet/deposits/:id/confirm',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID deposit tidak valid.' });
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
        actorId: req.auth!.sub,
        providerReference: parsed.data.providerReference ?? undefined,
        note: parsed.data.note ?? undefined,
      });

      if (!result.ok) {
        if (result.reason === 'not_found') {
          res.status(404).json({ error: 'Data deposit tidak ditemukan.' });
          return;
        }
        res.status(409).json({
          error: `Deposit sudah pernah diproses dengan status "${result.deposit?.status}". Tidak dapat diproses ulang.`,
          deposit: result.deposit,
        });
        return;
      }

      const notif = await repo.createNotification({
        userId: result.deposit.driver_id,
        title: `Deposit ${result.deposit.reference_code}`,
        body:
          result.deposit.status === 'dibayar'
            ? `Deposit Rp${result.deposit.amount.toLocaleString('id-ID')} dikonfirmasi. Saldo dompet telah bertambah.`
            : `Deposit Anda ditandai "${result.deposit.status}".`,
        kind: 'wallet',
      });
      hub.publishToUser(result.deposit.driver_id, 'notification', notif);

      await repo.createAuditLog({
        actorUserId: req.auth!.sub,
        actorEmail: req.auth!.email,
        category: 'pembayaran',
        action: `admin_deposit_${result.deposit.status}`,
        detail: `Admin memproses deposit ${result.deposit.reference_code} (Rp${result.deposit.amount.toLocaleString('id-ID')}) menjadi "${result.deposit.status}".`,
        targetType: 'wallet_deposit',
        targetId: result.deposit.id,
      });

      res.json({
        deposit: result.deposit,
        wallet: result.wallet,
        ledger: result.ledger ?? null,
      });
    })
  );

  app.get(
    '/api/admin/wallet/withdrawals',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
      const rawStatus = typeof req.query.status === 'string' ? req.query.status : '';
      const allowed: WalletWithdrawalStatus[] = ['menunggu', 'disetujui', 'ditolak', 'dibayar'];
      const status = allowed.includes(rawStatus as WalletWithdrawalStatus)
        ? (rawStatus as WalletWithdrawalStatus)
        : undefined;
      const driverId =
        typeof req.query.driverId === 'string' && uuidSchema.safeParse(req.query.driverId).success
          ? req.query.driverId
          : undefined;
      const withdrawals = await repo.listWalletWithdrawals({ driverId, status, limit });
      res.json({ withdrawals });
    })
  );

  app.post(
    '/api/admin/wallet/withdrawals/:id/review',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const idCheck = uuidSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'ID penarikan tidak valid.' });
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
        reviewedBy: req.auth!.sub,
        adminNote: parsed.data.adminNote ?? undefined,
        proofReference: parsed.data.proofReference ?? undefined,
      });

      if (!result.ok) {
        if (result.reason === 'not_found') {
          res.status(404).json({ error: 'Data penarikan tidak ditemukan.' });
          return;
        }
        res.status(409).json({
          error: `Penarikan sudah diproses dengan status "${result.withdrawal?.status}" dan tidak dapat diubah lagi.`,
          withdrawal: result.withdrawal,
        });
        return;
      }

      const msgByStatus = {
        disetujui: `Pengajuan WD ${result.withdrawal.reference_code} sebesar Rp${result.withdrawal.amount.toLocaleString('id-ID')} telah disetujui admin dan sedang diproses transfer.`,
        ditolak: `Pengajuan WD ${result.withdrawal.reference_code} ditolak. Saldo sebesar Rp${result.withdrawal.total_deducted.toLocaleString('id-ID')} telah dikembalikan ke dompet Anda.`,
        dibayar: `WD ${result.withdrawal.reference_code} sebesar Rp${result.withdrawal.amount.toLocaleString('id-ID')} telah ditransfer ke ${result.withdrawal.destination_channel} ${result.withdrawal.destination_account}.`,
      };

      const notif = await repo.createNotification({
        userId: result.withdrawal.driver_id,
        title: `Penarikan Saldo ${result.withdrawal.reference_code}`,
        body: msgByStatus[result.withdrawal.status as 'disetujui' | 'ditolak' | 'dibayar'],
        kind: 'wallet',
      });
      hub.publishToUser(result.withdrawal.driver_id, 'notification', notif);

      await repo.createAuditLog({
        actorUserId: req.auth!.sub,
        actorEmail: req.auth!.email,
        category: 'pembayaran',
        action: `admin_withdrawal_${result.withdrawal.status}`,
        detail: `Admin memperbarui WD ${result.withdrawal.reference_code} (Rp${result.withdrawal.amount.toLocaleString('id-ID')}) menjadi "${result.withdrawal.status}"${parsed.data.proofReference ? ` (Ref: ${parsed.data.proofReference})` : ''}.`,
        targetType: 'wallet_withdrawal',
        targetId: result.withdrawal.id,
      });

      res.json({
        withdrawal: result.withdrawal,
        wallet: result.wallet,
        ledger: result.ledger ?? null,
      });
    })
  );

  app.get(
    '/api/admin/wallet/ledger',
    authMiddleware,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const limit = Math.min(300, Math.max(1, Number(req.query.limit) || 150));
      const driverId =
        typeof req.query.driverId === 'string' && uuidSchema.safeParse(req.query.driverId).success
          ? req.query.driverId
          : undefined;
      const ledger = await repo.listWalletLedger({ driverId, limit });
      res.json({ ledger });
    })
  );

  // Unknown /api/* routes always return 404 JSON in Bahasa Indonesia
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  });

  // Serve built frontend static assets (single-service deployment: web + API)
  if (hasWebDist) {
    app.use(
      express.static(resolvedStaticDir, {
        index: false,
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
  }

  // Root & SPA fallback for non-API GET/HEAD routes
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      next();
      return;
    }

    if (hasWebDist) {
      if (req.path !== '/' && STATIC_ASSET_EXT_RE.test(req.path)) {
        res.status(404).json({ error: 'File statis tidak ditemukan.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtmlPath);
      return;
    }

    if (req.path === '/') {
      res.status(200).json({
        status: 'ok',
        nama: 'KamOjek',
        versi: config.appVersion || '1.0.0',
        database: databaseConfigured === false ? 'belum_terhubung' : 'terhubung',
        pesan: 'Server KamOjek aktif. Jalankan build web (npm run build) untuk menampilkan antarmuka.',
        health: '/health',
        apiHealth: '/api/health',
        waktu: new Date().toISOString(),
      });
      return;
    }

    next();
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  });

  app.use(
    (
      err: Error & { code?: string; status?: number },
      _req: Request,
      res: Response,
      _next: NextFunction
    ) => {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'Ukuran file melebihi batas maksimal 2 MB.' });
        return;
      }
      if (err.message === 'Origin tidak diizinkan oleh CORS.') {
        res.status(403).json({ error: err.message });
        return;
      }
      if (err.code === '23505') {
        res.status(409).json({ error: 'Email atau nomor plat sudah terdaftar. Gunakan data lain atau masuk dengan akun yang sudah ada.' });
        return;
      }
      if (
        err.message.includes('Format file') ||
        err.message.includes('Isi file') ||
        err.message.includes('File upload')
      ) {
        res.status(400).json({ error: err.message });
        return;
      }
      logError('Unhandled API error', { message: err.message, code: err.code });
      res.status(err.status || 500).json({ error: 'Terjadi kesalahan pada server.' });
    }
  );

  return app;
}
