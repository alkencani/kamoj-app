import { z } from 'zod';
import { sanitizePlainText } from './domain.ts';

// Indonesia geographic bounding box
export const latSchema = z
  .number({ message: 'Latitude harus berupa angka.' })
  .finite('Latitude tidak valid.')
  .min(-11.5, 'Latitude berada di luar wilayah Indonesia.')
  .max(6.5, 'Latitude berada di luar wilayah Indonesia.');

export const lngSchema = z
  .number({ message: 'Longitude harus berupa angka.' })
  .finite('Longitude tidak valid.')
  .min(94.5, 'Longitude berada di luar wilayah Indonesia.')
  .max(141.5, 'Longitude berada di luar wilayah Indonesia.');

export const uuidSchema = z.string().uuid('Format ID tidak valid.');

const safeString = (min: number, max: number, label: string) =>
  z
    .string({ message: `${label} wajib diisi.` })
    .transform((v) => sanitizePlainText(v))
    .refine((v) => v.length >= min, `${label} minimal ${min} karakter.`)
    .refine((v) => v.length <= max, `${label} maksimal ${max} karakter.`);

const optionalSafeString = (max: number) =>
  z
    .string()
    .transform((v) => sanitizePlainText(v))
    .refine((v) => v.length <= max, `Teks maksimal ${max} karakter.`)
    .optional();

const safeAssetUrlSchema = z
  .string()
  .trim()
  .max(512, 'URL terlalu panjang.')
  .refine(
    (v) => v.startsWith('/uploads/') || /^https:\/\//i.test(v),
    'URL file harus berasal dari /uploads/ atau HTTPS yang valid.'
  );

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(120),
    password: z
      .string()
      .min(8, 'Password minimal 8 karakter.')
      .max(100, 'Password maksimal 100 karakter.'),
    fullName: safeString(2, 80, 'Nama lengkap'),
    phone: optionalSafeString(24),
    role: z.enum(['customer', 'driver']).default('customer'),
    // Required when role === 'driver'
    vehicleType: z.enum(['motor', 'mobil', 'kurir']).optional(),
    vehicleModel: optionalSafeString(60),
    plateNumber: optionalSafeString(20),
    city: optionalSafeString(60),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'driver') {
      if (!data.vehicleType) {
        ctx.addIssue({
          code: 'custom',
          path: ['vehicleType'],
          message: 'Jenis kendaraan (motor, mobil, atau kurir) wajib diisi untuk driver.',
        });
      }
      if (!data.vehicleModel) {
        ctx.addIssue({
          code: 'custom',
          path: ['vehicleModel'],
          message: 'Model kendaraan wajib diisi untuk driver.',
        });
      }
      if (!data.plateNumber) {
        ctx.addIssue({
          code: 'custom',
          path: ['plateNumber'],
          message: 'Nomor plat kendaraan wajib diisi untuk driver.',
        });
      }
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(120),
  password: z.string().min(1, 'Password wajib diisi.').max(100),
});

export const updateProfileSchema = z.object({
  fullName: safeString(2, 80, 'Nama lengkap').optional(),
  phone: optionalSafeString(24).nullable().optional(),
  avatarUrl: safeAssetUrlSchema.nullable().optional(),
});

export const createOrderSchema = z
  .object({
    serviceType: z.enum([
      'motor',
      'mobil',
      'kurir',
      'food',
      'desain',
      'jasa',
      'ebook',
      'video',
      'jasa_video',
    ]),
    regionCode: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_-]{2,40}$/, 'Kode wilayah tidak valid.')
      .default('default'),
    paymentMethod: z.enum(['tunai', 'qris', 'saldo', 'transfer']).default('tunai'),
    pickup: z
      .object({
        name: safeString(1, 120, 'Nama titik jemput'),
        address: safeString(1, 220, 'Alamat jemput'),
        lat: latSchema,
        lng: lngSchema,
      })
      .optional(),
    destination: z
      .object({
        name: safeString(1, 120, 'Nama tujuan'),
        address: safeString(1, 220, 'Alamat tujuan'),
        lat: latSchema,
        lng: lngSchema,
      })
      .optional(),
    productId: z.string().uuid('Format productId tidak valid.').optional(),
    promoCode: z
      .string()
      .trim()
      .toUpperCase()
      .max(32)
      .optional(),
    foodItems: z
      .array(
        z.object({
          name: safeString(1, 80, 'Nama menu'),
          unitPrice: z.number().finite().min(1000).max(5_000_000),
          quantity: z.number().int().min(1).max(50),
        })
      )
      .max(30)
      .optional(),
    parcelSize: z.enum(['S', 'M', 'L']).optional(),
    notes: optionalSafeString(400),
  })
  .superRefine((data, ctx) => {
    const needsRoute =
      data.serviceType === 'motor' ||
      data.serviceType === 'mobil' ||
      data.serviceType === 'kurir' ||
      data.serviceType === 'food';

    if (needsRoute) {
      if (!data.pickup) {
        ctx.addIssue({
          code: 'custom',
          path: ['pickup'],
          message: 'Titik jemput wajib diisi untuk layanan ini.',
        });
      }
      if (!data.destination) {
        ctx.addIssue({
          code: 'custom',
          path: ['destination'],
          message: 'Titik tujuan wajib diisi untuk layanan ini.',
        });
      }
    }

    if (
      data.serviceType === 'desain' ||
      data.serviceType === 'jasa' ||
      data.serviceType === 'ebook' ||
      data.serviceType === 'video' ||
      data.serviceType === 'jasa_video'
    ) {
      if (!data.productId) {
        ctx.addIssue({
          code: 'custom',
          path: ['productId'],
          message: 'ID produk wajib diisi untuk pesanan produk/jasa digital.',
        });
      }
    }

    if (data.serviceType === 'food' && (!data.foodItems || data.foodItems.length === 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['foodItems'],
        message: 'Keranjang makanan minimal berisi 1 item.',
      });
    }
  });

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    'baru',
    'diterima',
    'menuju_jemput',
    'berjalan',
    'selesai',
    'dibatalkan',
  ]),
  note: optionalSafeString(250),
});

export const driverStatusSchema = z.object({
  status: z.enum(['online', 'offline', 'sibuk']),
  lat: latSchema.optional(),
  lng: lngSchema.optional(),
  city: optionalSafeString(60),
});

export const driverLocationSchema = z.object({
  lat: latSchema,
  lng: lngSchema,
  city: optionalSafeString(60),
});

export function normalizeIndonesiaPhone(raw: string): string {
  const cleaned = raw.replace(/[\s().-]/g, '');
  if (cleaned.startsWith('+62')) return `0${cleaned.slice(3)}`;
  if (cleaned.startsWith('62')) return `0${cleaned.slice(2)}`;
  return cleaned;
}

export function isValidIndonesiaPhone(raw: string): boolean {
  const normalized = normalizeIndonesiaPhone(raw);
  return /^08[1-9][0-9]{7,11}$/.test(normalized);
}

export const indonesiaPhoneSchema = z
  .string({ message: 'Nomor HP wajib diisi.' })
  .transform((v) => normalizeIndonesiaPhone(sanitizePlainText(v)))
  .refine(
    (v) => /^08[1-9][0-9]{7,11}$/.test(v),
    'Nomor HP wajib format Indonesia yang valid (mis. 081234567890 atau +6281234567890).'
  );

export const strongPasswordSchema = z
  .string({ message: 'Kata sandi wajib diisi.' })
  .min(8, 'Kata sandi minimal 8 karakter.')
  .max(100, 'Kata sandi maksimal 100 karakter.')
  .refine((v) => /[A-Z]/.test(v), 'Kata sandi harus mengandung minimal 1 huruf besar.')
  .refine((v) => /[a-z]/.test(v), 'Kata sandi harus mengandung minimal 1 huruf kecil.')
  .refine((v) => /[0-9]/.test(v), 'Kata sandi harus mengandung minimal 1 angka.');

export const forgotPasswordSchema = z.object({
  email: z
    .string({ message: 'Email wajib diisi.' })
    .trim()
    .toLowerCase()
    .email('Format email tidak valid.')
    .max(120),
});

export const resetPasswordSchema = z
  .object({
    email: z
      .string({ message: 'Email wajib diisi.' })
      .trim()
      .toLowerCase()
      .email('Format email tidak valid.')
      .max(120),
    code: z
      .string({ message: 'Kode reset wajib diisi.' })
      .trim()
      .min(6, 'Kode reset minimal 6 karakter.')
      .max(64),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string({ message: 'Konfirmasi kata sandi wajib diisi.' }),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Konfirmasi kata sandi tidak cocok.',
  });

const SAMPLE_DOC_PATTERN = /(?:contoh|simulasi|dummy|placeholder|sample)/i;

const driverDocumentUrlSchema = z
  .string()
  .trim()
  .max(512, 'URL terlalu panjang.')
  .refine(
    (v) =>
      /^\/uploads\/driver_doc-[a-z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i.test(v) ||
      (/^https:\/\/.+\.(?:jpg|jpeg|png|webp)(?:\?.*)?$/i.test(v) && !SAMPLE_DOC_PATTERN.test(v)),
    'Dokumen wajib diupload sebagai foto asli JPG, PNG, atau WebP.'
  )
  .refine(
    (v) => !v.startsWith('data:') && !/\.svg(?:\?|$)/i.test(v) && !SAMPLE_DOC_PATTERN.test(v),
    'Gambar contoh atau placeholder tidak diizinkan. Upload foto asli dari perangkat.'
  );

const driverDocumentMetaSchema = z.object({
  url: driverDocumentUrlSchema,
  fileName: safeString(1, 140, 'Nama file')
    .refine((v) => !/\.svg$/i.test(v), 'File SVG tidak diizinkan. Gunakan foto JPG, PNG, atau WebP.')
    .refine(
      (v) => !SAMPLE_DOC_PATTERN.test(v),
      'File contoh/simulasi tidak diizinkan. Upload foto asli dari perangkat.'
    ),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp'], {
    message: 'Format dokumen wajib JPG, PNG, atau WebP.',
  }),
  sizeBytes: z
    .number({ message: 'Ukuran file dokumen tidak valid.' })
    .int()
    .min(1, 'File dokumen tidak boleh kosong.')
    .max(2 * 1024 * 1024, 'Ukuran file dokumen maksimal 2 MB.'),
});

export const driverApplicationSchema = z
  .object({
    fullName: safeString(2, 80, 'Nama lengkap'),
    nik: z
      .string()
      .transform((v) => v.replace(/\D/g, ''))
      .refine((v) => v.length === 16, 'NIK harus 16 digit angka.'),
    phone: indonesiaPhoneSchema,
    email: z
      .string({ message: 'Email wajib diisi.' })
      .trim()
      .toLowerCase()
      .email('Format email tidak valid.')
      .max(120),
    password: strongPasswordSchema,
    confirmPassword: z.string({ message: 'Konfirmasi kata sandi wajib diisi.' }),
    city: safeString(2, 60, 'Kota'),
    address: safeString(4, 240, 'Alamat'),
    serviceType: z.enum(['motor', 'mobil', 'kurir']),
    vehicleModel: safeString(2, 80, 'Model kendaraan'),
    vehicleYear: z.string().regex(/^(199\d|20[0-2]\d)$/, 'Tahun kendaraan tidak valid.'),
    vehicleColor: safeString(2, 40, 'Warna kendaraan'),
    plateNumber: safeString(3, 20, 'Nomor plat'),
    documents: z.object({
      fotoDiri: driverDocumentMetaSchema,
      ktp: driverDocumentMetaSchema,
      sim: driverDocumentMetaSchema,
      stnk: driverDocumentMetaSchema,
      skck: driverDocumentMetaSchema,
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Konfirmasi kata sandi tidak cocok.',
  });

export const reviewDriverApplicationSchema = z.object({
  status: z.enum(['disetujui', 'ditolak']),
  adminNote: optionalSafeString(300),
});

export const chatMessageSchema = z.object({
  body: safeString(1, 1000, 'Pesan chat'),
});

export const orderRatingSchema = z.object({
  rating: z.number().int().min(1).max(5),
  tags: z.array(safeString(1, 30, 'Tag')).max(6).default([]),
  comment: optionalSafeString(400).default(''),
});

export const upsertProductSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,80}$/, 'Slug hanya boleh huruf kecil, angka, dan tanda hubung.')
    .optional(),
  productType: z.enum(['desain', 'jasa', 'ebook', 'food', 'kurir', 'video', 'jasa_video']),
  category: safeString(2, 40, 'Kategori'),
  title: safeString(3, 120, 'Judul'),
  description: optionalSafeString(600).default(''),
  price: z.number().finite().min(0, 'Harga minimal Rp0.').max(100_000_000),
  priceMax: z.number().finite().min(0).max(100_000_000).nullable().optional(),
  fileFormat: optionalSafeString(60),
  pageCount: z.number().int().min(1).max(5000).nullable().optional(),
  estimatedDays: optionalSafeString(40),
  imageUrl: safeAssetUrlSchema.nullable().optional(),
  stock: z.number().int().min(0).max(100_000).nullable().optional(),
  isSample: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});

export const upsertPromoSchema = z.object({
  id: z.string().uuid().optional(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,32}$/, 'Kode promo harus 3-32 karakter huruf besar/angka.'),
  title: safeString(3, 120, 'Judul promo'),
  discountPercent: z.number().finite().min(0).max(100),
  maxDiscount: z.number().finite().min(0).max(10_000_000).nullable().optional(),
  minOrderAmount: z.number().finite().min(0).max(100_000_000).default(0),
  serviceScope: z
    .enum([
      'semua',
      'motor',
      'mobil',
      'kurir',
      'food',
      'desain',
      'jasa',
      'ebook',
      'video',
      'jasa_video',
    ])
    .default('semua'),
  validUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal berlaku harus YYYY-MM-DD.'),
  maxQuota: z.number().int().min(1).max(1_000_000).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const validatePromoSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(32),
  serviceType: z.enum([
    'motor',
    'mobil',
    'kurir',
    'food',
    'desain',
    'jasa',
    'ebook',
    'video',
    'jasa_video',
  ]),
  subtotal: z.number().finite().min(0).max(100_000_000),
});

export const tariffEstimateSchema = z.object({
  regionCode: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{2,40}$/, 'Kode wilayah tidak valid.')
    .default('default'),
  serviceType: z.enum(['motor', 'mobil', 'kurir', 'food']),
  pickup: z.object({ lat: latSchema, lng: lngSchema }),
  destination: z.object({ lat: latSchema, lng: lngSchema }),
  parcelSize: z.enum(['S', 'M', 'L']).optional(),
  promoCode: z.string().trim().toUpperCase().max(32).optional(),
});

export const upsertTariffSchema = z.object({
  regionCode: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{2,40}$/, 'Kode wilayah tidak valid.'),
  regionName: safeString(2, 80, 'Nama wilayah'),
  serviceType: z.enum(['motor', 'mobil', 'kurir', 'food']),
  baseFare: z.number().finite().min(0).max(5_000_000),
  perKmRate: z.number().finite().min(0).max(500_000),
  minFare: z.number().finite().min(0).max(5_000_000),
  serviceFee: z.number().finite().min(0).max(500_000).default(0),
  isActive: z.boolean().optional().default(true),
});

export const adminDriverUpdateSchema = z.object({
  status: z.enum(['online', 'offline', 'sibuk']).optional(),
  verifiedByAdmin: z.boolean().optional(),
  isActive: z.boolean().optional(),
  city: optionalSafeString(60),
  vehicleModel: optionalSafeString(60),
});

export const adminUserUpdateSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(['customer', 'driver', 'admin']).optional(),
  fullName: safeString(2, 80, 'Nama lengkap').optional(),
});

export const ADMIN_ROLE_OPTIONS = [
  'Super Admin',
  'Admin Operasional',
  'Admin Keuangan',
  'Admin Support',
] as const;

export const createAdminSchema = z.object({
  fullName: safeString(2, 80, 'Nama admin'),
  email: z.string().trim().toLowerCase().email('Format email admin tidak valid.').max(120),
  password: z
    .string({ message: 'Kata sandi wajib diisi.' })
    .min(8, 'Kata sandi minimal 8 karakter.')
    .max(100, 'Kata sandi maksimal 100 karakter.'),
  adminRole: z.enum(ADMIN_ROLE_OPTIONS, { message: 'Peran admin tidak valid.' }),
});

export const updateAdminSchema = z
  .object({
    adminRole: z.enum(ADMIN_ROLE_OPTIONS, { message: 'Peran admin tidak valid.' }).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => value.adminRole !== undefined || value.isActive !== undefined, {
    message: 'Minimal satu perubahan (peran atau status aktif) harus dikirim.',
  });

export const cartAddItemSchema = z.object({
  productId: z.string().uuid('Format productId tidak valid.'),
  quantity: z.number().int().min(1).max(50).default(1),
  variantLabel: optionalSafeString(60),
  notes: optionalSafeString(240),
});

export const cartUpdateItemSchema = z.object({
  quantity: z.number().int().min(1).max(50),
});

export const cartCheckoutSchema = z.object({
  paymentMethod: z.enum(['tunai', 'qris', 'saldo', 'transfer']).default('qris'),
  promoCode: z.string().trim().toUpperCase().max(32).optional(),
  regionCode: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{2,40}$/)
    .default('default'),
  pickup: z
    .object({
      name: safeString(1, 120, 'Nama titik jemput'),
      address: safeString(1, 220, 'Alamat jemput'),
      lat: latSchema,
      lng: lngSchema,
    })
    .optional(),
  destination: z
    .object({
      name: safeString(1, 120, 'Nama tujuan'),
      address: safeString(1, 220, 'Alamat tujuan'),
      lat: latSchema,
      lng: lngSchema,
    })
    .optional(),
  notes: optionalSafeString(400),
});

export const initiatePaymentSchema = z.object({
  method: z.enum(['tunai', 'qris', 'saldo', 'transfer']).optional(),
});

export const adminPaymentUpdateSchema = z.object({
  status: z.enum(['menunggu', 'dibayar', 'gagal', 'kedaluwarsa', 'refund']),
  providerReference: optionalSafeString(100),
});

export const paymentWebhookSchema = z.object({
  orderId: z.string().uuid().optional(),
  orderCode: optionalSafeString(40),
  transactionStatus: z.enum(['menunggu', 'dibayar', 'gagal', 'kedaluwarsa', 'refund', 'settlement', 'paid', 'expire', 'failed', 'cancel']),
  provider: optionalSafeString(40),
  providerReference: optionalSafeString(120),
});

export const pushSubscribeSchema = z.object({
  endpoint: z.string().trim().url('Endpoint push tidak valid.').max(500),
  keys: z.object({
    p256dh: z.string().trim().min(10).max(300),
    auth: z.string().trim().min(6).max(120),
  }),
});

export const digitalDeliverySchema = z.object({
  orderId: safeString(2, 64, 'Kode pesanan'),
  productKind: z.enum(['jual_desain', 'jual_ebook', 'jual_video']),
  productTitle: safeString(2, 160, 'Judul produk'),
  recipientEmail: z
    .string({ message: 'Email pembeli wajib diisi.' })
    .trim()
    .toLowerCase()
    .email('Format email pembeli tidak valid.')
    .max(160, 'Email pembeli maksimal 160 karakter.'),
  fileName: safeString(3, 160, 'Nama file'),
  paymentReference: optionalSafeString(80),
});

export const createDepositSchema = z.object({
  amount: z
    .number({ message: 'Nominal deposit harus berupa angka.' })
    .int('Nominal deposit harus bilangan bulat (Rupiah).')
    .min(1000, 'Nominal deposit tidak valid.')
    .max(10_000_000, 'Nominal deposit maksimal Rp10.000.000.'),
  method: z.enum(['qris', 'transfer', 'ewallet', 'gateway']).default('qris'),
  note: optionalSafeString(200),
});

export const confirmDepositSchema = z.object({
  status: z.enum(['dibayar', 'gagal', 'kedaluwarsa']),
  providerReference: optionalSafeString(120),
  note: optionalSafeString(240),
});

export const walletDepositWebhookSchema = z.object({
  depositId: z.string().uuid().optional(),
  referenceCode: optionalSafeString(40),
  transactionStatus: z.enum([
    'menunggu',
    'dibayar',
    'gagal',
    'kedaluwarsa',
    'settlement',
    'paid',
    'expire',
    'failed',
    'cancel',
  ]),
  provider: optionalSafeString(40),
  providerReference: optionalSafeString(120),
});

export const createWithdrawalSchema = z.object({
  amount: z
    .number({ message: 'Nominal penarikan harus berupa angka.' })
    .int('Nominal penarikan harus bilangan bulat (Rupiah).')
    .min(1000, 'Nominal penarikan tidak valid.')
    .max(10_000_000, 'Nominal penarikan maksimal Rp10.000.000.'),
  destinationType: z.enum(['bank', 'ewallet']),
  destinationChannel: safeString(2, 40, 'Nama bank / e-wallet'),
  destinationAccount: safeString(5, 40, 'Nomor rekening / e-wallet').refine(
    (v) => /^[0-9+\-\s]{5,40}$/.test(v),
    'Nomor rekening / e-wallet hanya boleh berisi angka.'
  ),
  destinationName: safeString(2, 80, 'Nama pemilik rekening / e-wallet'),
  note: optionalSafeString(200),
});

export const reviewWithdrawalSchema = z.object({
  status: z.enum(['disetujui', 'ditolak', 'dibayar']),
  adminNote: optionalSafeString(240),
  proofReference: optionalSafeString(120),
});
