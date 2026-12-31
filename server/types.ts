export type UserRole = 'customer' | 'driver' | 'admin';
export type AdminSubRole =
  | 'Super Admin'
  | 'Admin Operasional'
  | 'Admin Keuangan'
  | 'Admin Support';
export const PRIMARY_SUPER_ADMIN_EMAIL = 'alkencanistore@gmail.com';
export type DriverVehicleType = 'motor' | 'mobil' | 'kurir';
export type DriverStatus = 'online' | 'offline' | 'sibuk';
export type ServiceType =
  | 'motor'
  | 'mobil'
  | 'kurir'
  | 'food'
  | 'desain'
  | 'jasa'
  | 'ebook'
  | 'video'
  | 'jasa_video';
export type TariffServiceType = 'motor' | 'mobil' | 'kurir' | 'food';
export type ProductType =
  | 'desain'
  | 'jasa'
  | 'ebook'
  | 'food'
  | 'kurir'
  | 'video'
  | 'jasa_video';
export type PaymentMethod = 'tunai' | 'qris' | 'saldo' | 'transfer';
export type PaymentStatus = 'menunggu' | 'dibayar' | 'gagal' | 'kedaluwarsa' | 'refund';
export type OrderStatus =
  | 'baru'
  | 'diterima'
  | 'menuju_jemput'
  | 'berjalan'
  | 'selesai'
  | 'dibatalkan';
export type DriverApplicationStatus = 'menunggu' | 'disetujui' | 'ditolak';
export type UploadCategory = 'avatar' | 'driver_doc' | 'product' | 'general';

export interface UserRecord {
  id: string;
  email: string;
  phone: string | null;
  full_name: string;
  avatar_url?: string | null;
  password_hash: string;
  role: UserRole;
  admin_role?: AdminSubRole | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PublicUser {
  id: string;
  email: string;
  phone: string | null;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  admin_role?: AdminSubRole | null;
  is_active: boolean;
  created_at: string;
}

export interface DriverProfileRecord {
  user_id: string;
  vehicle_type: DriverVehicleType;
  vehicle_model: string;
  plate_number: string;
  city: string;
  status: DriverStatus;
  rating: number;
  total_trips: number;
  last_lat: number | null;
  last_lng: number | null;
  location_updated_at: string | null;
  verified_by_admin: boolean;
  created_at: string;
  updated_at: string;
}

export interface DriverWithUser extends DriverProfileRecord {
  full_name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
}

export interface NearbyDriverResult {
  user_id: string;
  full_name: string;
  vehicle_type: DriverVehicleType;
  vehicle_model: string;
  plate_number: string;
  city: string;
  status: DriverStatus;
  rating: number;
  lat: number;
  lng: number;
  distance_km: number;
  verified_by_admin: boolean;
  location_updated_at: string | null;
}

export interface DriverDocumentMeta {
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface DriverApplicationRecord {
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
  documents: Record<string, DriverDocumentMeta | null>;
  status: DriverApplicationStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TariffRecord {
  id: string;
  region_code: string;
  region_name: string;
  service_type: TariffServiceType;
  base_fare: number;
  per_km_rate: number;
  min_fare: number;
  service_fee: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductRecord {
  id: string;
  slug: string | null;
  product_type: ProductType;
  category: string;
  title: string;
  description: string;
  price: number;
  price_max: number | null;
  file_format: string | null;
  page_count: number | null;
  estimated_days: string | null;
  image_url?: string | null;
  stock?: number | null;
  is_sample: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PromoRecord {
  id: string;
  code: string;
  title: string;
  discount_percent: number;
  max_discount: number | null;
  min_order_amount: number;
  service_scope: 'semua' | ServiceType;
  valid_until: string;
  max_quota?: number | null;
  used_count?: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CartItemRecord {
  id: string;
  user_id: string;
  product_id: string;
  quantity: number;
  variant_label: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderRecord {
  id: string;
  order_code: string;
  service_type: ServiceType;
  customer_id: string;
  driver_id: string | null;
  product_id: string | null;
  region_code: string;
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
  promo_code: string | null;
  payment_method: PaymentMethod;
  status: OrderStatus;
  notes: string | null;
  metadata: Record<string, unknown>;
  accepted_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderStatusHistoryRecord {
  id: string;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  changed_by: string | null;
  changed_by_role: UserRole | 'system';
  note: string | null;
  created_at: string;
}

export interface ChatMessageRecord {
  id: string;
  order_id: string;
  sender_id: string;
  sender_role: UserRole;
  body: string;
  created_at: string;
}

export interface PaymentRecord {
  id: string;
  order_id: string;
  method: PaymentMethod;
  amount: number;
  status: PaymentStatus;
  provider: string | null;
  provider_reference: string | null;
  instructions?: Record<string, unknown>;
  expires_at?: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UploadRecord {
  id: string;
  user_id: string | null;
  category: UploadCategory;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  storage_driver: 'local' | 's3';
  storage_key: string;
  public_url: string;
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  title: string;
  body: string;
  kind: string;
  order_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
}

export interface OrderRatingRecord {
  id: string;
  order_id: string;
  customer_id: string;
  driver_id: string | null;
  rating: number;
  tags: string[];
  comment: string;
  created_at: string;
}

export interface PasswordResetRecord {
  id: string;
  user_id: string;
  email: string;
  token_hash: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

export type AuditLogCategory =
  | 'order'
  | 'driver'
  | 'tarif'
  | 'promo'
  | 'produk'
  | 'pembayaran'
  | 'pelanggan'
  | 'sistem';

export interface AuditLogRecord {
  id: string;
  actor_user_id: string | null;
  actor_email: string;
  category: AuditLogCategory;
  action: string;
  detail: string;
  target_type: string | null;
  target_id: string | null;
  created_at: string;
}

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
  driverType?: DriverVehicleType | null;
  verifiedByAdmin?: boolean;
}

export type WalletDepositMethod = 'qris' | 'transfer' | 'ewallet' | 'gateway';
export type WalletDepositStatus = 'menunggu' | 'dibayar' | 'gagal' | 'kedaluwarsa';
export type WalletWithdrawalDestType = 'bank' | 'ewallet';
export type WalletWithdrawalStatus = 'menunggu' | 'disetujui' | 'ditolak' | 'dibayar';
export type WalletLedgerEntryType =
  | 'deposit_credit'
  | 'withdraw_hold'
  | 'withdraw_refund'
  | 'withdraw_payout'
  | 'adjustment';
export type WalletLedgerDirection = 'credit' | 'debit' | 'info';

export interface DriverWalletRecord {
  user_id: string;
  balance: number;
  held_balance: number;
  updated_at: string;
}

export interface DriverWalletWithUser extends DriverWalletRecord {
  full_name: string;
  email: string;
  phone: string | null;
  vehicle_type: DriverVehicleType | null;
  plate_number: string | null;
}

export interface WalletDepositRecord {
  id: string;
  reference_code: string;
  driver_id: string;
  driver_name?: string;
  driver_email?: string;
  amount: number;
  method: WalletDepositMethod;
  status: WalletDepositStatus;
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

export interface WalletWithdrawalRecord {
  id: string;
  reference_code: string;
  driver_id: string;
  driver_name?: string;
  driver_email?: string;
  amount: number;
  fee: number;
  total_deducted: number;
  net_amount: number;
  destination_type: WalletWithdrawalDestType;
  destination_channel: string;
  destination_account: string;
  destination_name: string;
  status: WalletWithdrawalStatus;
  note: string | null;
  admin_note: string | null;
  proof_reference: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WalletLedgerRecord {
  id: string;
  driver_id: string;
  driver_name?: string;
  driver_email?: string;
  entry_type: WalletLedgerEntryType;
  direction: WalletLedgerDirection;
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

export function toPublicUser(u: UserRecord): PublicUser {
  return {
    id: u.id,
    email: u.email,
    phone: u.phone,
    full_name: u.full_name,
    avatar_url: u.avatar_url ?? null,
    role: u.role,
    admin_role: u.role === 'admin' ? u.admin_role || 'Admin Operasional' : null,
    is_active: u.is_active,
    created_at: u.created_at,
  };
}

export interface PublicAdminUser {
  id: string;
  email: string;
  full_name: string;
  role: 'admin';
  admin_role: AdminSubRole;
  is_active: boolean;
  created_at: string;
  is_primary_super_admin: boolean;
}

export function toPublicAdminUser(u: UserRecord): PublicAdminUser {
  const isPrimary = u.email.toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL;
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: 'admin',
    admin_role: isPrimary ? 'Super Admin' : u.admin_role || 'Admin Operasional',
    is_active: u.is_active,
    created_at: u.created_at,
    is_primary_super_admin: isPrimary,
  };
}
