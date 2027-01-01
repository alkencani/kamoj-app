/**
 * KamOjek Backend API Client.
 * Connects to VITE_API_URL (when set) OR automatically detects a same-origin Express backend
 * via GET /api/health (`service === 'kamojek-api'`).
 * When deployed as static-only hosting (no backend API), gracefully stays in local fallback mode.
 *
 * Security note: JWT bearer tokens are kept strictly in JavaScript memory (never localStorage).
 */

export type ApiUserRole = 'customer' | 'driver' | 'admin';
export type ApiAdminSubRole =
  | 'Super Admin'
  | 'Admin Operasional'
  | 'Admin Keuangan'
  | 'Admin Support';

export interface ApiUser {
  id: string;
  email: string;
  phone: string | null;
  full_name: string;
  avatar_url?: string | null;
  role: ApiUserRole;
  admin_role?: ApiAdminSubRole | null;
  is_active: boolean;
  created_at: string;
}

export interface ApiDriverProfile {
  user_id: string;
  vehicle_type: 'motor' | 'mobil' | 'kurir';
  vehicle_model: string;
  plate_number: string;
  city: string;
  status: 'online' | 'offline' | 'sibuk';
  verified_by_admin: boolean;
  rating_avg: number;
  last_lat: number | null;
  last_lng: number | null;
  location_updated_at: string | null;
}

export interface ApiNearbyDriver {
  userId: string;
  fullName: string;
  vehicleType: 'motor' | 'mobil' | 'kurir';
  vehicleModel: string;
  plateNumber: string;
  ratingAvg: number;
  lat: number;
  lng: number;
  distanceKm: number;
}

export interface ApiOrder {
  id: string;
  order_code: string;
  service_type:
    | 'motor'
    | 'mobil'
    | 'kurir'
    | 'food'
    | 'desain'
    | 'jasa'
    | 'ebook'
    | 'video'
    | 'jasa_video';
  customer_id: string;
  driver_id: string | null;
  status: 'baru' | 'diterima' | 'menuju_jemput' | 'berjalan' | 'selesai' | 'dibatalkan';
  pickup_name: string | null;
  pickup_address: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  destination_name: string | null;
  destination_address: string | null;
  destination_lat: number | null;
  destination_lng: number | null;
  distance_km: number;
  subtotal_amount: number;
  service_fee: number;
  discount_amount: number;
  total_amount: number;
  payment_method: 'tunai' | 'qris' | 'saldo' | 'transfer';
  notes: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ApiOrderStatusResponse {
  id: string;
  order_code: string;
  status: ApiOrder['status'];
  driver_id: string | null;
  updated_at: string;
  history: Array<{
    id: string;
    from_status: string | null;
    to_status: string;
    changed_by_role: string;
    note: string | null;
    created_at: string;
  }>;
}

export interface ApiNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  kind: string;
  order_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ApiHealthResponse {
  status: 'ok' | 'degraded';
  ok?: boolean;
  service: string;
  storageMode: 'postgres' | 'file' | 'memory';
  storageDriver?: 'local' | 's3';
  databaseConnected: boolean;
  paymentProvider?: string;
  paymentGatewayConfigured?: boolean;
  webPushConfigured?: boolean;
  realtimeWebSocket?: boolean;
  timestamp: string;
}

export interface ApiAdminDriver {
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  vehicle_type: 'motor' | 'mobil' | 'kurir';
  vehicle_model: string;
  plate_number: string;
  city: string;
  status: 'online' | 'offline' | 'sibuk';
  rating: number;
  total_trips: number;
  last_lat: number | null;
  last_lng: number | null;
  location_updated_at: string | null;
  verified_by_admin: boolean;
  created_at: string;
  updated_at: string;
}

export interface ApiAdminMember {
  id: string;
  email: string;
  full_name: string;
  role: 'admin';
  admin_role: ApiAdminSubRole;
  is_active: boolean;
  created_at: string;
  is_primary_super_admin: boolean;
}

export interface ApiDriverDocumentMeta {
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ApiDriverApplication {
  id: string;
  user_id: string | null;
  full_name: string;
  nik: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  service_type: 'motor' | 'mobil' | 'kurir';
  vehicle_model: string;
  vehicle_year: string;
  vehicle_color: string;
  plate_number: string;
  documents: Record<string, ApiDriverDocumentMeta | null>;
  status: 'menunggu' | 'disetujui' | 'ditolak';
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApiTariff {
  id: string;
  region_code: string;
  region_name: string;
  service_type: 'motor' | 'mobil' | 'kurir' | 'food';
  base_fare: number;
  per_km_rate: number;
  min_fare: number;
  service_fee: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ApiProduct {
  id: string;
  slug: string | null;
  product_type: 'desain' | 'jasa' | 'ebook' | 'food' | 'kurir' | 'video' | 'jasa_video';
  category: string;
  title: string;
  description: string;
  price: number;
  price_max: number | null;
  file_format: string | null;
  page_count: number | null;
  estimated_days: string | null;
  image_url: string | null;
  stock: number | null;
  is_sample: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ApiPromo {
  id: string;
  code: string;
  title: string;
  discount_percent: number;
  max_discount: number | null;
  min_order_amount: number;
  service_scope:
    | 'semua'
    | 'motor'
    | 'mobil'
    | 'kurir'
    | 'food'
    | 'desain'
    | 'jasa'
    | 'ebook'
    | 'video'
    | 'jasa_video';
  valid_until: string;
  max_quota: number | null;
  used_count: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ApiPayment {
  id: string;
  order_id: string;
  method: 'tunai' | 'qris' | 'saldo' | 'transfer';
  amount: number;
  status: 'menunggu' | 'dibayar' | 'gagal' | 'kedaluwarsa' | 'refund';
  provider: string | null;
  provider_reference: string | null;
  expires_at: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApiAuditLog {
  id: string;
  actor_user_id: string | null;
  actor_email: string;
  category: 'order' | 'driver' | 'tarif' | 'promo' | 'produk' | 'pembayaran' | 'pelanggan' | 'sistem';
  action: string;
  detail: string;
  target_type: string | null;
  target_id: string | null;
  created_at: string;
}

export interface ApiWalletLimits {
  minDeposit: number;
  maxDeposit: number;
  minWithdrawal: number;
  maxWithdrawal: number;
  withdrawFee: number;
  gatewayActive: boolean;
  provider: string;
}

export interface ApiDriverWallet {
  user_id: string;
  balance: number;
  held_balance: number;
  updated_at: string;
}

export interface ApiDriverWalletWithUser extends ApiDriverWallet {
  full_name: string;
  email: string;
  phone: string | null;
  vehicle_type: 'motor' | 'mobil' | 'kurir' | null;
  plate_number: string | null;
}

export interface ApiWalletDeposit {
  id: string;
  reference_code: string;
  driver_id: string;
  driver_name?: string;
  driver_email?: string;
  amount: number;
  method: 'qris' | 'transfer' | 'ewallet' | 'gateway';
  status: 'menunggu' | 'dibayar' | 'gagal' | 'kedaluwarsa';
  provider: string;
  provider_reference: string | null;
  note: string | null;
  instructions: Record<string, unknown>;
  expires_at: string | null;
  confirmed_by: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApiWalletWithdrawal {
  id: string;
  reference_code: string;
  driver_id: string;
  driver_name?: string;
  driver_email?: string;
  amount: number;
  fee: number;
  total_deducted: number;
  net_amount: number;
  destination_type: 'bank' | 'ewallet';
  destination_channel: string;
  destination_account: string;
  destination_name: string;
  status: 'menunggu' | 'disetujui' | 'ditolak' | 'dibayar';
  note: string | null;
  admin_note: string | null;
  proof_reference: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApiWalletLedger {
  id: string;
  driver_id: string;
  driver_name?: string;
  driver_email?: string;
  entry_type: 'deposit_credit' | 'withdraw_hold' | 'withdraw_refund' | 'withdraw_payout' | 'adjustment';
  direction: 'credit' | 'debit' | 'info';
  amount: number;
  balance_before: number;
  balance_after: number;
  held_before: number;
  held_after: number;
  reference_type: 'deposit' | 'withdrawal' | 'admin';
  reference_id: string;
  reference_code: string;
  description: string;
  actor_id: string | null;
  created_at: string;
}

export interface ApiAdminWalletSummary {
  totalWallets: number;
  totalBalance: number;
  totalHeldBalance: number;
  pendingDepositsCount: number;
  pendingDepositsAmount: number;
  paidDepositsAmount: number;
  pendingWithdrawalsCount: number;
  pendingWithdrawalsAmount: number;
  approvedWithdrawalsCount: number;
  paidWithdrawalsAmount: number;
}

export interface ApiReportSummary {
  from: string | null;
  to: string | null;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  activeOrders: number;
  totalDrivers: number;
  verifiedDrivers: number;
  suspendedDrivers: number;
  revenuePaid: number;
  revenuePending: number;
  totalPayments: number;
  paidPayments: number;
}

const RAW_BASE_URL = (
  typeof import.meta.env === 'undefined' ? '' : import.meta.env.VITE_API_URL || ''
)
  .trim()
  .replace(/\/+$/, '');

let probedSameOriginBackend: boolean | null = RAW_BASE_URL.length > 0 ? true : null;
let pendingProbe: Promise<boolean> | null = null;
let backendProbeFailedAt = 0;
const BACKEND_PROBE_FAILURE_TTL_MS = 3000;
const BACKEND_PROBE_ATTEMPTS = 3;
const BACKEND_PROBE_TIMEOUT_MS = 15000;

export function isBackendConfigured(): boolean {
  return RAW_BASE_URL.length > 0 || probedSameOriginBackend === true;
}

export function getApiBaseUrl(): string {
  return RAW_BASE_URL;
}

export async function detectBackendAvailable(options: { force?: boolean } = {}): Promise<boolean> {
  if (probedSameOriginBackend === true && !options.force) return true;
  if (
    probedSameOriginBackend === false &&
    !options.force &&
    Date.now() - backendProbeFailedAt < BACKEND_PROBE_FAILURE_TTL_MS
  ) {
    return false;
  }
  if (pendingProbe) return pendingProbe;

  pendingProbe = (async () => {
    for (let attempt = 0; attempt < BACKEND_PROBE_ATTEMPTS; attempt += 1) {
      const controller = new AbortController();
      const timer = globalThis.setTimeout(() => controller.abort(), BACKEND_PROBE_TIMEOUT_MS);
      try {
        const res = await fetch(`${RAW_BASE_URL}/api/health`, {
          method: 'GET',
          signal: controller.signal,
        });
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && ct.includes('application/json')) {
          const data = (await res.json().catch(() => null)) as Partial<ApiHealthResponse> | null;
          if (data && (data.service === 'kamojek-api' || data.ok === true || data.status === 'ok')) {
            probedSameOriginBackend = true;
            backendProbeFailedAt = 0;
            return true;
          }
        }
      } catch {
        // A failed attempt is retried below before reporting the backend as offline.
      } finally {
        globalThis.clearTimeout(timer);
      }

      if (attempt < BACKEND_PROBE_ATTEMPTS - 1) {
        await new Promise((resolve) => globalThis.setTimeout(resolve, 750 * 2 ** attempt));
      }
    }

    probedSameOriginBackend = false;
    backendProbeFailedAt = Date.now();
    return false;
  })();

  try {
    return await pendingProbe;
  } finally {
    pendingProbe = null;
  }
}

// Keep session token strictly in memory (never written to localStorage / sessionStorage)
let inMemoryToken: string | null = null;
const authTokenListeners = new Set<(token: string | null) => void>();

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  for (const listener of authTokenListeners) listener(token);
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function subscribeToAuthToken(listener: (token: string | null) => void): () => void {
  authTokenListeners.add(listener);
  return () => authTokenListeners.delete(listener);
}

export async function getAppState(): Promise<Record<string, unknown>> {
  const response = await apiRequest<{ state: Record<string, unknown> }>('/api/app-state');
  return response.state;
}

export async function migrateAppState(
  entries: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const response = await apiRequest<{ state: Record<string, unknown> }>('/api/app-state/migrate', {
    method: 'POST',
    body: JSON.stringify({ entries }),
  });
  return response.state;
}

export async function setAppState(key: string, value: unknown): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/app-state/${encodeURIComponent(key)}`, {
    method: 'PUT',
    body: JSON.stringify({ value }),
  });
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 7000
): Promise<T> {
  if (!isBackendConfigured()) {
    const detected = await detectBackendAvailable({ force: true });
    if (!detected) {
      throw new Error('Backend server belum aktif pada host ini.');
    }
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const headers = new Headers(options.headers || {});
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  try {
    const res = await fetch(`${RAW_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        (payload as { error?: string })?.error || `Permintaan API gagal (${res.status}).`
      );
    }
    return payload as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export function isValidIndonesiaPhoneClient(raw: string): boolean {
  const cleaned = raw.replace(/[\s().-]/g, '');
  const normalized = cleaned.startsWith('+62')
    ? `0${cleaned.slice(3)}`
    : cleaned.startsWith('62')
      ? `0${cleaned.slice(2)}`
      : cleaned;
  return /^08[1-9][0-9]{7,11}$/.test(normalized);
}

export function isStrongPasswordClient(password: string): string | null {
  if (password.length < 8) return 'Kata sandi minimal 8 karakter.';
  if (!/[A-Z]/.test(password)) return 'Kata sandi wajib mengandung minimal 1 huruf besar.';
  if (!/[a-z]/.test(password)) return 'Kata sandi wajib mengandung minimal 1 huruf kecil.';
  if (!/[0-9]/.test(password)) return 'Kata sandi wajib mengandung minimal 1 angka.';
  return null;
}

export const kamojekApi = {
  checkHealth(): Promise<ApiHealthResponse> {
    return apiRequest<ApiHealthResponse>('/api/health', { method: 'GET' }, 12000);
  },

  register(body: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    role: 'customer' | 'driver';
    vehicleType?: 'motor' | 'mobil' | 'kurir';
    vehicleModel?: string;
    plateNumber?: string;
    city?: string;
  }) {
    return apiRequest<{ token: string; user: ApiUser; driverProfile: ApiDriverProfile | null }>(
      '/api/auth/register',
      { method: 'POST', body: JSON.stringify(body) }
    );
  },

  login(email: string, password: string) {
    return apiRequest<{ token: string; user: ApiUser; driverProfile: ApiDriverProfile | null }>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) }
    );
  },

  adminLogin(email: string, password: string) {
    return apiRequest<{ token: string; user: ApiAdminMember }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  forgotPassword(email: string) {
    return apiRequest<{
      ok: boolean;
      mode: 'simulasi' | 'smtp' | 'webhook';
      simulationCode?: string;
      message: string;
    }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  resetPassword(body: {
    email: string;
    code: string;
    newPassword: string;
    confirmPassword: string;
  }) {
    return apiRequest<{ ok: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  me() {
    return apiRequest<{ user: ApiUser; driverProfile: ApiDriverProfile | null }>('/api/auth/me', {
      method: 'GET',
    });
  },

  updateProfile(body: { fullName?: string; phone?: string | null; avatarUrl?: string | null }) {
    return apiRequest<{ user: ApiUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  async uploadDriverDoc(file: File) {
    const form = new FormData();
    form.append('file', file);
    form.append('category', 'driver_doc');
    return apiRequest<{
      url: string;
      storageDriver: 'local' | 's3';
      upload: {
        id: string;
        file_name: string;
        mime_type: 'image/jpeg' | 'image/png' | 'image/webp';
        size_bytes: number;
        public_url: string;
      };
    }>('/api/uploads/driver-doc', { method: 'POST', body: form }, 15_000);
  },

  async uploadImage(file: File, category: 'avatar' | 'product' | 'general' = 'general') {
    const form = new FormData();
    form.append('file', file);
    form.append('category', category);
    return apiRequest<{
      url: string;
      storageDriver: 'local' | 's3';
      upload: {
        id: string;
        file_name: string;
        mime_type: 'image/jpeg' | 'image/png' | 'image/webp';
        size_bytes: number;
        public_url: string;
      };
    }>('/api/uploads', { method: 'POST', body: form }, 15_000);
  },

  submitDriverApplication(body: {
    fullName: string;
    nik: string;
    phone: string;
    email: string;
    password: string;
    confirmPassword: string;
    city: string;
    address: string;
    serviceType: 'motor' | 'mobil' | 'kurir';
    vehicleModel: string;
    vehicleYear: string;
    vehicleColor: string;
    plateNumber: string;
    documents: Record<
      'fotoDiri' | 'ktp' | 'sim' | 'stnk' | 'skck',
      {
        url: string;
        fileName: string;
        mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
        sizeBytes: number;
      }
    >;
  }) {
    return apiRequest<{
      application: ApiDriverApplication;
      user: ApiUser;
      driverProfile: ApiDriverProfile;
      verificationStatus: 'menunggu' | 'disetujui' | 'ditolak';
    }>(
      '/api/driver/applications',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      // OCR 4 dokumen di server: jangan putus di timeout bawaan 7 detik.
      120_000
    );
  },

  getTariffs(region?: string) {
    const q = region ? `?region=${encodeURIComponent(region)}` : '';
    return apiRequest<{ tariffs: unknown[] }>(`/api/tariffs${q}`, { method: 'GET' });
  },

  estimateTariff(body: {
    regionCode?: string;
    serviceType: 'motor' | 'mobil' | 'kurir' | 'food';
    pickup: { lat: number; lng: number };
    destination: { lat: number; lng: number };
    parcelSize?: 'S' | 'M' | 'L';
    promoCode?: string;
  }) {
    return apiRequest<{
      estimate: {
        distanceKm: number;
        subtotal: number;
        serviceFee: number;
        discountAmount: number;
        finalTotal: number;
        promoApplied: string | null;
      };
    }>('/api/tariffs/estimate', { method: 'POST', body: JSON.stringify(body) });
  },

  getProducts(type?: 'desain' | 'jasa' | 'ebook' | 'food' | 'kurir' | 'video' | 'jasa_video') {
    const q = type ? `?type=${encodeURIComponent(type)}` : '';
    return apiRequest<{ products: unknown[] }>(`/api/products${q}`, { method: 'GET' });
  },

  getPromos() {
    return apiRequest<{ promos: unknown[] }>('/api/promos', { method: 'GET' });
  },

  validatePromo(body: {
    code: string;
    serviceType:
      | 'motor'
      | 'mobil'
      | 'kurir'
      | 'food'
      | 'desain'
      | 'jasa'
      | 'ebook'
      | 'video'
      | 'jasa_video';
    subtotal: number;
  }) {
    return apiRequest<{ valid: boolean; promo: unknown; discountAmount: number }>(
      '/api/promos/validate',
      { method: 'POST', body: JSON.stringify(body) }
    );
  },

  getNearbyDrivers(lat: number, lng: number, vehicleType?: 'motor' | 'mobil' | 'kurir', radiusKm = 8) {
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      radiusKm: String(radiusKm),
    });
    if (vehicleType) params.set('vehicleType', vehicleType);
    return apiRequest<{ drivers: ApiNearbyDriver[] }>(`/api/drivers/nearby?${params.toString()}`, {
      method: 'GET',
    });
  },

  updateDriverStatus(status: 'online' | 'offline' | 'sibuk', coords?: { lat: number; lng: number; city?: string }) {
    return apiRequest<{ driverProfile: ApiDriverProfile }>('/api/driver/status', {
      method: 'PATCH',
      body: JSON.stringify({ status, ...coords }),
    });
  },

  updateDriverLocation(lat: number, lng: number, city?: string) {
    return apiRequest<{ driverProfile: ApiDriverProfile }>('/api/driver/location', {
      method: 'PATCH',
      body: JSON.stringify({ lat, lng, city }),
    });
  },

  getAvailableDriverOrders() {
    return apiRequest<{ orders: ApiOrder[] }>('/api/driver/orders/available', { method: 'GET' });
  },

  acceptDriverOrder(orderId: string) {
    return apiRequest<{ order: ApiOrder }>(
      `/api/driver/orders/${encodeURIComponent(orderId)}/accept`,
      { method: 'POST' }
    );
  },

  createOrder(body: {
    serviceType:
      | 'motor'
      | 'mobil'
      | 'kurir'
      | 'food'
      | 'desain'
      | 'jasa'
      | 'ebook'
      | 'video'
      | 'jasa_video';
    regionCode: string;
    paymentMethod: 'tunai' | 'qris' | 'saldo' | 'transfer';
    pickup?: { name: string; address: string; lat: number; lng: number };
    destination?: { name: string; address: string; lat: number; lng: number };
    productId?: string;
    promoCode?: string;
    parcelSize?: 'S' | 'M' | 'L';
    foodItems?: Array<{ name: string; unitPrice: number; quantity: number }>;
    notes?: string;
  }) {
    return apiRequest<{ order: ApiOrder; payment: unknown }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  listOrders() {
    return apiRequest<{ orders: ApiOrder[] }>('/api/orders', { method: 'GET' });
  },

  getOrderStatus(orderId: string) {
    return apiRequest<ApiOrderStatusResponse>(
      `/api/orders/${encodeURIComponent(orderId)}/status`,
      { method: 'GET' }
    );
  },

  updateOrderStatus(orderId: string, status: ApiOrder['status'], note?: string) {
    return apiRequest<{ order: ApiOrder }>(
      `/api/orders/${encodeURIComponent(orderId)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status, note }) }
    );
  },

  rateOrder(orderId: string, rating: number, tags: string[], comment?: string) {
    return apiRequest<{ rating: unknown }>(
      `/api/orders/${encodeURIComponent(orderId)}/rating`,
      { method: 'POST', body: JSON.stringify({ rating, tags, comment }) }
    );
  },

  getOrderMessages(orderId: string) {
    return apiRequest<{
      messages: Array<{
        id: string;
        order_id: string;
        sender_id: string;
        sender_role: ApiUserRole;
        body: string;
        created_at: string;
      }>;
    }>(`/api/orders/${encodeURIComponent(orderId)}/messages`, { method: 'GET' });
  },

  sendOrderMessage(orderId: string, body: string) {
    return apiRequest<{
      message: {
        id: string;
        order_id: string;
        sender_id: string;
        sender_role: ApiUserRole;
        body: string;
        created_at: string;
      };
    }>(`/api/orders/${encodeURIComponent(orderId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  },

  initiatePayment(orderId: string, method?: 'tunai' | 'qris' | 'saldo' | 'transfer') {
    return apiRequest<{ payment: unknown; gatewayActive: boolean; provider: string }>(
      `/api/payments/${encodeURIComponent(orderId)}/initiate`,
      { method: 'POST', body: JSON.stringify({ method }) }
    );
  },

  getNotifications() {
    return apiRequest<{ notifications: ApiNotification[]; unreadCount: number }>(
      '/api/notifications',
      { method: 'GET' }
    );
  },

  markNotificationRead(id: string) {
    return apiRequest<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    });
  },

  markAllNotificationsRead() {
    return apiRequest<{ ok: boolean; marked: number }>('/api/notifications/read-all', {
      method: 'POST',
    });
  },

  // Admin endpoints
  adminOverview() {
    return apiRequest<{ overview: Record<string, number> }>('/api/admin/overview', { method: 'GET' });
  },

  adminUsers(role?: ApiUserRole) {
    const q = role ? `?role=${encodeURIComponent(role)}` : '';
    return apiRequest<{ users: ApiUser[] }>(`/api/admin/users${q}`, { method: 'GET' });
  },

  recordSimulation(feature: 'order' | 'daftar' | 'dukungan' | 'rating', role: string, payload: Record<string, unknown>) {
    return apiRequest<{ item: { id: string } }>('/api/simulation/records', {
      method: 'POST',
      body: JSON.stringify({ feature, role, payload }),
    });
  },

  adminReviews() { return apiRequest<{ reviews: any[] }>('/api/admin/reviews', { method: 'GET' }); },
  adminArchived() { return apiRequest<{ archived: any[] }>('/api/admin/archived', { method: 'GET' }); },
  adminArchive(entityType: string, ids: string[]) { return apiRequest('/api/admin/archive', { method: 'POST', body: JSON.stringify({ entityType, ids }) }); },
  adminSimulation() { return apiRequest<{items:any[]}>('/api/admin/simulation',{method:'GET'}); },
  adminRunSimulation(feature:string,role:string,payload:any) { return apiRequest<{item:any}>('/api/admin/simulation/run',{method:'POST',body:JSON.stringify({feature,role,payload})}); },
  adminResetSimulation() { return apiRequest('/api/admin/simulation/reset',{method:'POST',body:JSON.stringify({})}); },
  adminEditReview(id:string,rating:number,comment:string) { return apiRequest('/api/admin/reviews/'+id,{method:'PATCH',body:JSON.stringify({rating,comment})}); },
  adminTeam() {
    return apiRequest<{ admins: ApiAdminMember[] }>('/api/admin/team', { method: 'GET' });
  },

  createAdminMember(body: {
    fullName: string;
    email: string;
    password: string;
    adminRole: ApiAdminSubRole;
  }) {
    return apiRequest<{ admin: ApiAdminMember }>('/api/admin/team', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  updateAdminMember(
    id: string,
    body: { adminRole?: ApiAdminSubRole; isActive?: boolean }
  ) {
    return apiRequest<{ admin: ApiAdminMember }>(`/api/admin/team/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  deleteAdminMember(id: string) {
    return apiRequest<{ ok: boolean }>(`/api/admin/team/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  adminUpdateUser(
    userId: string,
    patch: { isActive?: boolean; role?: ApiUserRole; fullName?: string }
  ) {
    return apiRequest<{ user: ApiUser }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  adminDrivers(filter?: { city?: string; status?: 'online' | 'offline' | 'sibuk' }) {
    const params = new URLSearchParams();
    if (filter?.city) params.set('city', filter.city);
    if (filter?.status) params.set('status', filter.status);
    const q = params.toString() ? `?${params.toString()}` : '';
    return apiRequest<{ drivers: ApiAdminDriver[] }>(`/api/admin/drivers${q}`, { method: 'GET' });
  },

  adminUpdateDriver(
    userId: string,
    patch: {
      status?: 'online' | 'offline' | 'sibuk';
      verifiedByAdmin?: boolean;
      isActive?: boolean;
      city?: string;
      vehicleModel?: string;
    }
  ) {
    return apiRequest<{ driverProfile: ApiAdminDriver; driver: ApiAdminDriver }>(
      `/api/admin/drivers/${encodeURIComponent(userId)}`,
      { method: 'PATCH', body: JSON.stringify(patch) }
    );
  },

  adminDriverApplications(status?: 'menunggu' | 'disetujui' | 'ditolak') {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<{ applications: ApiDriverApplication[] }>(
      `/api/admin/driver-applications${q}`,
      { method: 'GET' }
    );
  },

  adminReviewDriverApplication(id: string, status: 'disetujui' | 'ditolak', adminNote?: string) {
    return apiRequest<{ application: ApiDriverApplication }>(
      `/api/admin/driver-applications/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ status, adminNote }) }
    );
  },

  adminOrders(filter?: { serviceType?: string; status?: string; ok?: boolean; limit?: number }) {
    const params = new URLSearchParams();
    if (filter?.serviceType) params.set('serviceType', filter.serviceType);
    if (filter?.status) params.set('status', filter.status);
    if (filter?.limit) params.set('limit', String(filter.limit));
    const q = params.toString() ? `?${params.toString()}` : '';
    return apiRequest<{ orders: ApiOrder[] }>(`/api/admin/orders${q}`, { method: 'GET' });
  },

  adminTariffs() {
    return apiRequest<{ tariffs: ApiTariff[] }>('/api/admin/tariffs', { method: 'GET' });
  },

  adminSaveTariff(body: {
    regionCode: string;
    regionName: string;
    serviceType: 'motor' | 'mobil' | 'kurir' | 'food';
    baseFare: number;
    perKmRate: number;
    minFare: number;
    serviceFee: number;
    isActive?: boolean;
  }) {
    return apiRequest<{ tariff: ApiTariff }>('/api/admin/tariffs', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },

  adminProducts() {
    return apiRequest<{ products: ApiProduct[] }>('/api/admin/products', { method: 'GET' });
  },

  adminSaveProduct(body: {
    id?: string;
    productType: ApiProduct['product_type'];
    category: string;
    title: string;
    description: string;
    price: number;
    priceMax?: number | null;
    fileFormat?: string;
    pageCount?: number | null;
    estimatedDays?: string;
    imageUrl?: string | null;
    stock?: number | null;
    isSample?: boolean;
    isActive?: boolean;
  }) {
    if (body.id) {
      return apiRequest<{ product: ApiProduct }>(
        `/api/admin/products/${encodeURIComponent(body.id)}`,
        { method: 'PUT', body: JSON.stringify(body) }
      );
    }
    return apiRequest<{ product: ApiProduct }>('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  adminDeleteProduct(id: string) {
    return apiRequest<{ ok: boolean }>(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  adminPromos() {
    return apiRequest<{ promos: ApiPromo[] }>('/api/admin/promos', { method: 'GET' });
  },

  adminSavePromo(body: {
    id?: string;
    code: string;
    title: string;
    discountPercent: number;
    maxDiscount?: number | null;
    minOrderAmount?: number;
    serviceScope: ApiPromo['service_scope'];
    validUntil: string;
    maxQuota?: number | null;
    isActive?: boolean;
  }) {
    if (body.id) {
      return apiRequest<{ promo: ApiPromo }>(`/api/admin/promos/${encodeURIComponent(body.id)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
    }
    return apiRequest<{ promo: ApiPromo }>('/api/admin/promos', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  adminDeletePromo(id: string) {
    return apiRequest<{ ok: boolean }>(`/api/admin/promos/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  adminPayments(status?: ApiPayment['status']) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<{ payments: ApiPayment[] }>(`/api/admin/payments${q}`, { method: 'GET' });
  },

  adminUpdatePayment(
    id: string,
    status: ApiPayment['status'],
    providerReference?: string
  ) {
    return apiRequest<{ payment: ApiPayment }>(`/api/admin/payments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, providerReference }),
    });
  },

  adminAuditLogs(category?: ApiAuditLog['category'], limit = 100) {
    const params = new URLSearchParams({ limit: String(limit) });
    if (category) params.set('category', category);
    return apiRequest<{ logs: ApiAuditLog[] }>(`/api/admin/audit-logs?${params.toString()}`, {
      method: 'GET',
    });
  },

  adminGetReports(params: {
    from?: string;
    to?: string;
    type?: 'summary' | 'orders' | 'drivers' | 'payments';
  }) {
    const q = new URLSearchParams();
    if (params.from) q.set('from', params.from);
    if (params.to) q.set('to', params.to);
    if (params.type) q.set('type', params.type);
    return apiRequest<{
      summary: ApiReportSummary;
      orders: ApiOrder[];
      drivers: ApiAdminDriver[];
      payments: ApiPayment[];
    }>(`/api/admin/reports?${q.toString()}`, { method: 'GET' });
  },

  async adminDownloadReportCsv(params: {
    from?: string;
    to?: string;
    type: 'orders' | 'drivers' | 'payments';
  }) {
    const q = new URLSearchParams({ type: params.type, format: 'csv' });
    if (params.from) q.set('from', params.from);
    if (params.to) q.set('to', params.to);
    const headers: Record<string, string> = {};
    if (inMemoryToken) headers.Authorization = `Bearer ${inMemoryToken}`;
    const res = await fetch(`${RAW_BASE_URL}/api/admin/reports?${q.toString()}`, {
      method: 'GET',
      headers,
    });
    if (!res.ok) {
      throw new Error(`Gagal mengekspor CSV (${res.status}).`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kamojek-laporan-${params.type}-${params.from || 'awal'}-${params.to || 'sekarang'}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  getDigitalDeliveryStatus() {
    return apiRequest<{
      ok: boolean;
      providerMode: 'simulasi' | 'smtp' | 'webhook';
      configured: boolean;
      simulationActive: boolean;
      fromAddress: string;
      message: string;
    }>('/api/digital-delivery/status', { method: 'GET' });
  },

  sendDigitalDelivery(body: {
    orderId: string;
    productKind: 'jual_desain' | 'jual_ebook' | 'jual_video';
    productTitle: string;
    recipientEmail: string;
    fileName: string;
    paymentReference?: string;
  }) {
    return apiRequest<{
      ok: boolean;
      delivery: {
        deliveryId: string;
        orderId: string;
        productKind: 'jual_desain' | 'jual_ebook' | 'jual_video';
        productTitle: string;
        recipientEmail: string;
        fileName: string;
        status: 'terkirim_simulasi' | 'terjadwal_provider';
        mode: 'simulasi' | 'webhook' | 'smtp_ready';
        isSimulation: boolean;
        sentAt: string;
        message: string;
      };
    }>('/api/digital-delivery/send', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // --- Driver Wallet: Deposit, Withdraw (WD) & Ledger ---
  driverGetWallet() {
    return apiRequest<{
      wallet: ApiDriverWallet;
      config: ApiWalletLimits;
      deposits: ApiWalletDeposit[];
      withdrawals: ApiWalletWithdrawal[];
      ledger: ApiWalletLedger[];
    }>('/api/driver/wallet', { method: 'GET' });
  },

  driverCreateDeposit(body: {
    amount: number;
    method: 'qris' | 'transfer' | 'ewallet' | 'gateway';
    note?: string;
  }) {
    return apiRequest<{ deposit: ApiWalletDeposit; config: ApiWalletLimits }>(
      '/api/driver/wallet/deposits',
      { method: 'POST', body: JSON.stringify(body) }
    );
  },

  driverCreateWithdrawal(body: {
    amount: number;
    destinationType: 'bank' | 'ewallet';
    destinationChannel: string;
    destinationAccount: string;
    destinationName: string;
    note?: string;
  }) {
    return apiRequest<{
      withdrawal: ApiWalletWithdrawal;
      wallet: ApiDriverWallet;
      ledger: ApiWalletLedger;
    }>('/api/driver/wallet/withdrawals', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // --- Admin Wallet Management ---
  adminGetWalletSummary() {
    return apiRequest<{ summary: ApiAdminWalletSummary; config: ApiWalletLimits }>(
      '/api/admin/wallet/summary',
      { method: 'GET' }
    );
  },

  adminListDriverWallets() {
    return apiRequest<{ wallets: ApiDriverWalletWithUser[] }>('/api/admin/wallet/wallets', {
      method: 'GET',
    });
  },

  adminListWalletDeposits(status?: ApiWalletDeposit['status']) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<{ deposits: ApiWalletDeposit[] }>(`/api/admin/wallet/deposits${q}`, {
      method: 'GET',
    });
  },

  adminConfirmWalletDeposit(
    id: string,
    body: {
      status: 'dibayar' | 'gagal' | 'kedaluwarsa';
      providerReference?: string;
      note?: string;
    }
  ) {
    return apiRequest<{
      deposit: ApiWalletDeposit;
      wallet: ApiDriverWallet;
      ledger: ApiWalletLedger | null;
    }>(`/api/admin/wallet/deposits/${encodeURIComponent(id)}/confirm`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  adminListWalletWithdrawals(status?: ApiWalletWithdrawal['status']) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<{ withdrawals: ApiWalletWithdrawal[] }>(
      `/api/admin/wallet/withdrawals${q}`,
      { method: 'GET' }
    );
  },

  adminReviewWalletWithdrawal(
    id: string,
    body: {
      status: 'disetujui' | 'ditolak' | 'dibayar';
      adminNote?: string;
      proofReference?: string;
    }
  ) {
    return apiRequest<{
      withdrawal: ApiWalletWithdrawal;
      wallet: ApiDriverWallet;
      ledger: ApiWalletLedger | null;
    }>(`/api/admin/wallet/withdrawals/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  adminListWalletLedger(driverId?: string, limit = 150) {
    const params = new URLSearchParams({ limit: String(limit) });
    if (driverId) params.set('driverId', driverId);
    return apiRequest<{ ledger: ApiWalletLedger[] }>(
      `/api/admin/wallet/ledger?${params.toString()}`,
      { method: 'GET' }
    );
  },
};
