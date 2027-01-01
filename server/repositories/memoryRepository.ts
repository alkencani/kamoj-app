import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { haversineKm } from '../domain.ts';
import {
  AdminSubRole,
  AuditLogCategory,
  AuditLogRecord,
  CartItemRecord,
  ChatMessageRecord,
  DriverApplicationRecord,
  DriverApplicationStatus,
  DriverDocumentMeta,
  DriverProfileRecord,
  DriverStatus,
  DriverVehicleType,
  DriverWalletRecord,
  DriverWalletWithUser,
  DriverWithUser,
  NearbyDriverResult,
  NotificationRecord,
  OrderRatingRecord,
  OrderRecord,
  OrderStatus,
  OrderStatusHistoryRecord,
  PasswordResetRecord,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  ProductRecord,
  ProductType,
  PromoRecord,
  PushSubscriptionRecord,
  TariffRecord,
  TariffServiceType,
  UploadCategory,
  UploadRecord,
  UserRecord,
  UserRole,
  WalletDepositMethod,
  WalletDepositRecord,
  WalletDepositStatus,
  WalletLedgerRecord,
  WalletWithdrawalDestType,
  WalletWithdrawalRecord,
  WalletWithdrawalStatus,
} from '../types.ts';
import {
  AdminWalletSummary,
  ClaimOrderResult,
  ConfirmDepositResult,
  CreateOrderInput,
  CreateUserInput,
  CreateWithdrawalResult,
  DataRepository,
  OrderFilter,
  ReviewWithdrawalResult,
} from './types.ts';

function nowIso(): string {
  return new Date().toISOString();
}

interface PersistedSnapshot {
  users: Array<[string, UserRecord]>;
  drivers: Array<[string, DriverProfileRecord]>;
  driverApplications: Array<[string, DriverApplicationRecord]>;
  tariffs: Array<[string, TariffRecord]>;
  products: Array<[string, ProductRecord]>;
  promos: Array<[string, PromoRecord]>;
  cartItems: Array<[string, CartItemRecord]>;
  orders: Array<[string, OrderRecord]>;
  history: OrderStatusHistoryRecord[];
  ratings: Array<[string, OrderRatingRecord]>;
  payments: Array<[string, PaymentRecord]>;
  uploads: Array<[string, UploadRecord]>;
  chats: ChatMessageRecord[];
  notifications: Array<[string, NotificationRecord]>;
  pushSubscriptions: Array<[string, PushSubscriptionRecord]>;
  passwordResets: Array<[string, PasswordResetRecord]>;
  auditLogs?: AuditLogRecord[];
  driverWallets?: Array<[string, DriverWalletRecord]>;
  walletDeposits?: Array<[string, WalletDepositRecord]>;
  walletWithdrawals?: Array<[string, WalletWithdrawalRecord]>;
  walletLedger?: WalletLedgerRecord[];
  appState?: Array<[string, unknown]>;
}

export class MemoryRepository implements DataRepository {
  private users = new Map<string, UserRecord>();
  private drivers = new Map<string, DriverProfileRecord>();
  private driverApplications = new Map<string, DriverApplicationRecord>();
  private tariffs = new Map<string, TariffRecord>();
  private products = new Map<string, ProductRecord>();
  private promos = new Map<string, PromoRecord>();
  private cartItems = new Map<string, CartItemRecord>();
  private orders = new Map<string, OrderRecord>();
  private history: OrderStatusHistoryRecord[] = [];
  private ratings = new Map<string, OrderRatingRecord>();
  private payments = new Map<string, PaymentRecord>();
  private uploads = new Map<string, UploadRecord>();
  private chats: ChatMessageRecord[] = [];
  private notifications = new Map<string, NotificationRecord>();
  private pushSubscriptions = new Map<string, PushSubscriptionRecord>();
  private passwordResets = new Map<string, PasswordResetRecord>();
  private auditLogs: AuditLogRecord[] = [];
  private driverWallets = new Map<string, DriverWalletRecord>();
  private walletDeposits = new Map<string, WalletDepositRecord>();
  private walletWithdrawals = new Map<string, WalletWithdrawalRecord>();
  private walletLedger: WalletLedgerRecord[] = [];
  private appState = new Map<string, unknown>();
  private simulationItems: Array<Record<string, unknown>> = [];
  private archivedEntities = new Set<string>();
  private persistFilePath: string | null;

  constructor(options?: { persistFilePath?: string }) {
    this.persistFilePath = options?.persistFilePath
      ? path.resolve(options.persistFilePath)
      : null;

    if (this.persistFilePath && this.loadFromFile(this.persistFilePath)) {
      return;
    }

    this.seedDefaults();
    this.flushToFile();
  }

  private loadFromFile(filePath: string): boolean {
    try {
      if (!fs.existsSync(filePath)) return false;
      const raw = fs.readFileSync(filePath, 'utf8');
      if (!raw.trim()) return false;
      const parsed = JSON.parse(raw) as Partial<PersistedSnapshot>;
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
      if (Array.isArray(parsed.appState)) this.appState = new Map(parsed.appState);
      if (this.tariffs.size === 0 || this.products.size === 0 || this.promos.size === 0) {
        this.seedDefaults();
        this.flushToFile();
      }
      return true;
    } catch {
      return false;
    }
  }

  private flushToFile(): void {
    if (!this.persistFilePath) return;
    try {
      const dir = path.dirname(this.persistFilePath);
      fs.mkdirSync(dir, { recursive: true });
      const snapshot: PersistedSnapshot = {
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
        walletLedger: this.walletLedger,
        appState: Array.from(this.appState.entries()),
      };
      const tmpPath = `${this.persistFilePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(snapshot), 'utf8');
      fs.renameSync(tmpPath, this.persistFilePath);
    } catch {
      // Keep running in memory if host filesystem is read-only
    }
  }

  private seedDefaults() {
    const ts = nowIso();
    const baseTariffs: Array<[string, string, TariffServiceType, number, number, number, number]> = [
      ['default', 'Default Indonesia', 'motor', 5000, 2400, 8000, 0],
      ['default', 'Default Indonesia', 'mobil', 10000, 4500, 15000, 0],
      ['default', 'Default Indonesia', 'kurir', 7000, 2500, 9000, 0],
      ['default', 'Default Indonesia', 'food', 5000, 2200, 7000, 2000],
      ['jakarta', 'Jakarta', 'motor', 6000, 2800, 10000, 0],
      ['jakarta', 'Jakarta', 'mobil', 12000, 5000, 18000, 0],
      ['jakarta', 'Jakarta', 'kurir', 8000, 2900, 12000, 0],
      ['jakarta', 'Jakarta', 'food', 6000, 2500, 8000, 2000],
    ];
    for (const [regionCode, regionName, serviceType, baseFare, perKmRate, minFare, serviceFee] of baseTariffs) {
      const key = `${regionCode}:${serviceType}`;
      if (!this.tariffs.has(key)) {
        this.tariffs.set(key, {
          id: crypto.randomUUID(),
          region_code: regionCode,
          region_name: regionName,
          service_type: serviceType,
          base_fare: baseFare,
          per_km_rate: perKmRate,
          min_fare: minFare,
          service_fee: serviceFee,
          is_active: true,
          created_at: ts,
          updated_at: ts,
        });
      }
    }

    if (this.products.size === 0) {
      const seedProducts: Array<Omit<ProductRecord, 'id' | 'created_at' | 'updated_at'>> = [
        {
          slug: 'wpap-potret-merah',
          product_type: 'desain',
          category: 'WPAP',
          title: 'WPAP Potret Kontras Merah (Contoh)',
          description: 'Desain contoh bergaya hitam-putih-merah KamOj.',
          price: 85000,
          price_max: null,
          file_format: 'PNG, PDF, AI',
          page_count: null,
          estimated_days: '2-3 hari',
          image_url: null,
          stock: null,
          is_sample: true,
          is_active: true,
        },
        {
          slug: 'paket-brand-logo-umkm',
          product_type: 'jasa',
          category: 'Logo UMKM',
          title: 'Paket Logo & Identitas Brand',
          description: 'Jasa pembuatan logo profesional + panduan warna & file vektor.',
          price: 150000,
          price_max: 350000,
          file_format: 'AI, SVG, PNG',
          page_count: null,
          estimated_days: '2-4 hari',
          image_url: null,
          stock: null,
          is_sample: true,
          is_active: true,
        },
        {
          slug: 'ebook-grid-swiss',
          product_type: 'ebook',
          category: 'Desain',
          title: 'Panduan Tata Letak Grid Modern',
          description: 'E-book panduan praktis tata letak poster dan aplikasi.',
          price: 49000,
          price_max: null,
          file_format: 'PDF',
          page_count: 68,
          estimated_days: null,
          image_url: null,
          stock: null,
          is_sample: true,
          is_active: true,
        },
        {
          slug: 'food-ayam-geprek-nusantara',
          product_type: 'food',
          category: 'Ayam',
          title: 'Ayam Geprek Sambal Korek + Nasi',
          description: 'Paket menu populer restoran mitra KamOjek Food.',
          price: 22000,
          price_max: null,
          file_format: null,
          page_count: null,
          estimated_days: '20 mnt',
          image_url: null,
          stock: 100,
          is_sample: true,
          is_active: true,
        },
        {
          slug: 'kurir-paket-kilat-sameday',
          product_type: 'kurir',
          category: 'Paket',
          title: 'KamOjek Kurir Sameday Dalam Kota',
          description: 'Layanan kirim dokumen & paket ukuran S/M/L dalam kota.',
          price: 12000,
          price_max: 25000,
          file_format: null,
          page_count: null,
          estimated_days: '1-2 jam',
          image_url: null,
          stock: null,
          is_sample: true,
          is_active: true,
        },
      ];
      for (const p of seedProducts) {
        const id = crypto.randomUUID();
        this.products.set(id, { ...p, id, created_at: ts, updated_at: ts });
      }
    }

    if (this.promos.size === 0) {
      const promo: PromoRecord = {
        id: crypto.randomUUID(),
        code: 'KAMOJBARU',
        title: 'Diskon Pengguna Baru 20%',
        discount_percent: 20,
        max_discount: 10000,
        min_order_amount: 10000,
        service_scope: 'semua',
        valid_until: '2099-12-31',
        max_quota: 500,
        used_count: 0,
        is_active: true,
        created_at: ts,
        updated_at: ts,
      };
      this.promos.set(promo.id, promo);
    }
  }

  async getAppState(userId: string): Promise<Record<string, unknown>> {
    const prefix = `${userId}\u0000`;
    const entries: Record<string, unknown> = {};
    for (const [storedKey, value] of this.appState) {
      if (storedKey.startsWith(prefix)) {
        entries[storedKey.slice(prefix.length)] = JSON.parse(JSON.stringify(value));
      }
    }
    return entries;
  }

  async migrateAppState(
    userId: string,
    entries: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    for (const [key, value] of Object.entries(entries)) {
      const storedKey = `${userId}\u0000${key}`;
      if (!this.appState.has(storedKey)) {
        this.appState.set(storedKey, JSON.parse(JSON.stringify(value)));
      }
    }
    this.flushToFile();
    return this.getAppState(userId);
  }

  async setAppState(userId: string, key: string, value: unknown): Promise<void> {
    this.appState.set(`${userId}\u0000${key}`, JSON.parse(JSON.stringify(value)));
    this.flushToFile();
  }

  async listSimulation() {
    return this.simulationItems.filter((i) => !i.archived_at);
  }
  async runSimulation(feature: string, role: string, payload: unknown) {
    const item = {
      id: 'sim-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
      feature,
      role,
      label: 'Simulasi',
      payload: payload || {},
      archived_at: null,
      created_at: nowIso(),
    };
    this.simulationItems.unshift(item);
    return item;
  }
  async resetSimulation() {
    let count = 0;
    for (const item of this.simulationItems) {
      if (!item.archived_at) {
        item.archived_at = nowIso();
        count++;
      }
    }
    return count;
  }
  async listArchived() {
    return [...this.archivedEntities].map((key) => {
      const [entity_type, ...rest] = key.split(':');
      return { entity_type, entity_id: rest.join(':') };
    });
  }
  async archiveEntities(entityType: string, ids: string[]) {
    for (const id of ids) this.archivedEntities.add(`${entityType}:${id}`);
    return ids.length;
  }
  async listReviews() {
    return [...this.ratings.values()]
      .filter((r) => !this.archivedEntities.has(`review:${r.id}`))
      .map((r) => ({
        id: r.id,
        order_id: r.order_id,
        rating: r.rating,
        comment: r.comment,
        created_at: r.created_at,
        passenger_name: this.users.get(r.customer_id)?.full_name || null,
        driver_name: r.driver_id ? this.users.get(r.driver_id)?.full_name || null : null,
      }));
  }

  async ping(): Promise<boolean> {
    return true;
  }

  async close(): Promise<void> {
    this.flushToFile();
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const target = email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === target) return { ...u };
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const u = this.users.get(id);
    return u ? { ...u } : null;
  }

  async createUser(
    input: CreateUserInput
  ): Promise<{ user: UserRecord; driverProfile?: DriverProfileRecord }> {
    const existing = await this.findUserByEmail(input.email);
    if (existing) {
      throw Object.assign(new Error('Email sudah terdaftar.'), { code: '23505' });
    }
    if (input.driverProfile) {
      const plateUpper = input.driverProfile.plateNumber.toUpperCase();
      for (const d of this.drivers.values()) {
        if (d.plate_number.toUpperCase() === plateUpper) {
          throw Object.assign(new Error('Nomor plat sudah terdaftar.'), { code: '23505' });
        }
      }
    }

    const ts = nowIso();
    const user: UserRecord = {
      id: crypto.randomUUID(),
      email: input.email.toLowerCase(),
      phone: input.phone || null,
      full_name: input.fullName,
      avatar_url: null,
      password_hash: input.passwordHash,
      role: input.role,
      admin_role: input.role === 'admin' ? input.adminRole || 'Admin Operasional' : null,
      is_active: true,
      created_at: ts,
      updated_at: ts,
    };
    this.users.set(user.id, user);

    let driverProfile: DriverProfileRecord | undefined;
    if (input.role === 'driver' && input.driverProfile) {
      driverProfile = {
        user_id: user.id,
        vehicle_type: input.driverProfile.vehicleType,
        vehicle_model: input.driverProfile.vehicleModel,
        plate_number: input.driverProfile.plateNumber.toUpperCase(),
        city: input.driverProfile.city || 'Jakarta',
        status: 'offline',
        rating: 5.0,
        total_trips: 0,
        last_lat: null,
        last_lng: null,
        location_updated_at: null,
        verified_by_admin: false,
        created_at: ts,
        updated_at: ts,
      };
      this.drivers.set(user.id, driverProfile);
    }

    this.flushToFile();
    return {
      user: { ...user },
      driverProfile: driverProfile ? { ...driverProfile } : undefined,
    };
  }

  async updateUserProfile(
    userId: string,
    patch: { fullName?: string; phone?: string | null; avatarUrl?: string | null }
  ): Promise<UserRecord | null> {
    const u = this.users.get(userId);
    if (!u) return null;
    if (patch.fullName !== undefined) u.full_name = patch.fullName;
    if (patch.phone !== undefined) u.phone = patch.phone;
    if (patch.avatarUrl !== undefined) u.avatar_url = patch.avatarUrl;
    u.updated_at = nowIso();
    this.flushToFile();
    return { ...u };
  }

  async listUsers(filter?: { role?: UserRole }): Promise<UserRecord[]> {
    return Array.from(this.users.values())
      .filter((u) => (!filter?.role ? true : u.role === filter.role))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((u) => ({ ...u }));
  }

  async listAdmins(): Promise<UserRecord[]> {
    return (await this.listUsers({ role: 'admin' })).map((user) => ({
      ...user,
      admin_role: user.email.toLowerCase() === 'alkencanistore@gmail.com'
        ? 'Super Admin'
        : user.admin_role || 'Admin Operasional',
    }));
  }

  async updateAdminMember(
    id: string,
    patch: { adminRole?: AdminSubRole; isActive?: boolean }
  ): Promise<UserRecord | null> {
    const user = this.users.get(id);
    if (!user || user.role !== 'admin') return null;
    if (patch.adminRole !== undefined) user.admin_role = patch.adminRole;
    if (patch.isActive !== undefined) user.is_active = patch.isActive;
    user.updated_at = nowIso();
    this.flushToFile();
    return { ...user };
  }

  async syncAdminCredential(
    id: string,
    patch: {
      role?: UserRole;
      adminRole?: AdminSubRole;
      isActive?: boolean;
      passwordHash?: string;
      fullName?: string;
    }
  ): Promise<UserRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    if (patch.role !== undefined) user.role = patch.role;
    if (patch.adminRole !== undefined) user.admin_role = patch.adminRole;
    if (patch.isActive !== undefined) user.is_active = patch.isActive;
    if (patch.passwordHash !== undefined) user.password_hash = patch.passwordHash;
    if (patch.fullName !== undefined) user.full_name = patch.fullName;
    user.updated_at = nowIso();
    this.flushToFile();
    return { ...user };
  }

  async deleteAdminMember(id: string): Promise<boolean> {
    const user = this.users.get(id);
    if (!user || user.role !== 'admin') return false;
    this.users.delete(id);
    this.flushToFile();
    return true;
  }

  async adminUpdateUser(
    userId: string,
    patch: { isActive?: boolean; role?: UserRole; fullName?: string }
  ): Promise<UserRecord | null> {
    const u = this.users.get(userId);
    if (!u) return null;
    if (patch.isActive !== undefined) u.is_active = patch.isActive;
    if (patch.role !== undefined) u.role = patch.role;
    if (patch.fullName !== undefined) u.full_name = patch.fullName;
    u.updated_at = nowIso();
    this.flushToFile();
    return { ...u };
  }

  async getDriverProfile(userId: string): Promise<DriverProfileRecord | null> {
    const d = this.drivers.get(userId);
    return d ? { ...d } : null;
  }

  async updateDriverStatus(
    userId: string,
    patch: { status: DriverStatus; lat?: number; lng?: number; city?: string }
  ): Promise<DriverProfileRecord | null> {
    const d = this.drivers.get(userId);
    if (!d) return null;
    const ts = nowIso();
    d.status = patch.status;
    if (patch.lat !== undefined && patch.lng !== undefined) {
      d.last_lat = patch.lat;
      d.last_lng = patch.lng;
      d.location_updated_at = ts;
    }
    if (patch.city) d.city = patch.city;
    d.updated_at = ts;
    this.flushToFile();
    return { ...d };
  }

  async updateDriverLocation(
    userId: string,
    coords: { lat: number; lng: number; city?: string }
  ): Promise<DriverProfileRecord | null> {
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

  async listNearbyDrivers(params: {
    lat: number;
    lng: number;
    radiusKm: number;
    vehicleType?: DriverVehicleType;
  }): Promise<NearbyDriverResult[]> {
    const out: NearbyDriverResult[] = [];
    for (const d of this.drivers.values()) {
      if (d.status !== 'online') continue;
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
          location_updated_at: d.location_updated_at,
        });
      }
    }
    return out.sort((a, b) => a.distance_km - b.distance_km).slice(0, 30);
  }

  async listDrivers(filter?: { city?: string; status?: DriverStatus }): Promise<DriverWithUser[]> {
    const out: DriverWithUser[] = [];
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
        is_active: u.is_active,
      });
    }
    return out;
  }

  async adminUpdateDriver(
    userId: string,
    patch: {
      status?: DriverStatus;
      verifiedByAdmin?: boolean;
      isActive?: boolean;
      city?: string;
      vehicleModel?: string;
    }
  ): Promise<DriverWithUser | null> {
    const d = this.drivers.get(userId);
    const u = this.users.get(userId);
    if (!d || !u) return null;
    const ts = nowIso();
    if (patch.status !== undefined) d.status = patch.status;
    if (patch.verifiedByAdmin !== undefined) d.verified_by_admin = patch.verifiedByAdmin;
    if (patch.city !== undefined) d.city = patch.city;
    if (patch.vehicleModel !== undefined) d.vehicle_model = patch.vehicleModel;
    if (patch.isActive !== undefined) {
      u.is_active = patch.isActive;
      u.updated_at = ts;
      if (!patch.isActive) {
        d.status = 'offline';
      }
    }
    d.updated_at = ts;
    this.flushToFile();
    return {
      ...d,
      full_name: u.full_name,
      email: u.email,
      phone: u.phone,
      is_active: u.is_active,
    };
  }

  async submitDriverApplication(input: {
    userId?: string | null;
    fullName: string;
    nik: string;
    phone: string;
    email: string;
    passwordHash: string;
    city: string;
    address: string;
    serviceType: 'motor' | 'mobil' | 'kurir';
    vehicleModel: string;
    vehicleYear: string;
    vehicleColor: string;
    plateNumber: string;
    documents: Record<string, DriverDocumentMeta | null>;
  }): Promise<{
    application: DriverApplicationRecord;
    user: UserRecord;
    driverProfile: DriverProfileRecord;
  }> {
    const existing = await this.findUserByEmail(input.email);
    if (existing && existing.id !== input.userId) {
      throw Object.assign(new Error('Email sudah terdaftar.'), { code: '23505' });
    }
    const plateUpper = input.plateNumber.toUpperCase();
    for (const d of this.drivers.values()) {
      if (d.user_id !== input.userId && d.plate_number.toUpperCase() === plateUpper) {
        throw Object.assign(new Error('Nomor plat sudah terdaftar.'), { code: '23505' });
      }
    }

    const ts = nowIso();
    const user: UserRecord = existing
      ? {
          ...existing,
          phone: input.phone,
          full_name: input.fullName,
          avatar_url: input.documents?.fotoDiri?.url ?? existing.avatar_url,
          password_hash: input.passwordHash,
          role: 'driver',
          is_active: true,
          updated_at: ts,
        }
      : {
      id: crypto.randomUUID(),
      email: input.email.toLowerCase(),
      phone: input.phone,
      full_name: input.fullName,
      avatar_url: input.documents?.fotoDiri?.url ?? null,
      password_hash: input.passwordHash,
      role: 'driver',
      is_active: true,
      created_at: ts,
      updated_at: ts,
    };
    this.users.set(user.id, user);

    const driverProfile: DriverProfileRecord = {
      user_id: user.id,
      vehicle_type: input.serviceType,
      vehicle_model: input.vehicleModel,
      plate_number: plateUpper,
      city: input.city,
      status: 'offline',
      rating: 5.0,
      total_trips: 0,
      last_lat: null,
      last_lng: null,
      location_updated_at: null,
      verified_by_admin: false,
      created_at: ts,
      updated_at: ts,
    };
    this.drivers.set(user.id, driverProfile);

    const record: DriverApplicationRecord = {
      id: crypto.randomUUID(),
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
      status: 'menunggu',
      admin_note: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: ts,
      updated_at: ts,
    };
    this.driverApplications.set(record.id, record);
    this.flushToFile();
    return {
      application: { ...record },
      user: { ...user },
      driverProfile: { ...driverProfile },
    };
  }

  async createPasswordReset(input: {
    userId: string;
    email: string;
    tokenHash: string;
    expiresAt: string;
  }): Promise<PasswordResetRecord> {
    const rec: PasswordResetRecord = {
      id: crypto.randomUUID(),
      user_id: input.userId,
      email: input.email.toLowerCase(),
      token_hash: input.tokenHash,
      expires_at: input.expiresAt,
      used_at: null,
      created_at: nowIso(),
    };
    this.passwordResets.set(rec.id, rec);
    this.flushToFile();
    return { ...rec };
  }

  async consumePasswordReset(input: {
    email: string;
    tokenHash: string;
    newPasswordHash: string;
  }): Promise<boolean> {
    const emailLower = input.email.toLowerCase();
    const now = new Date().toISOString();
    let matched: PasswordResetRecord | null = null;
    for (const r of this.passwordResets.values()) {
      if (
        r.email === emailLower &&
        r.token_hash === input.tokenHash &&
        r.used_at === null &&
        r.expires_at > now
      ) {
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

  async listDriverApplications(filter?: {
    userId?: string;
    status?: DriverApplicationStatus;
  }): Promise<DriverApplicationRecord[]> {
    return Array.from(this.driverApplications.values())
      .filter((a) => {
        if (filter?.userId && a.user_id !== filter.userId) return false;
        if (filter?.status && a.status !== filter.status) return false;
        return true;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((a) => ({ ...a }));
  }

  async reviewDriverApplication(
    appId: string,
    decision: { status: 'disetujui' | 'ditolak'; adminNote?: string; reviewedBy: string }
  ): Promise<DriverApplicationRecord | null> {
    const app = this.driverApplications.get(appId);
    if (!app) return null;
    const ts = nowIso();
    app.status = decision.status;
    app.admin_note = decision.adminNote ?? null;
    app.reviewed_by = decision.reviewedBy;
    app.reviewed_at = ts;
    app.updated_at = ts;

    if (decision.status === 'disetujui') {
      const linkedUser =
        (app.user_id ? this.users.get(app.user_id) : undefined) ||
        Array.from(this.users.values()).find((u) => u.email.toLowerCase() === app.email.toLowerCase());

      if (linkedUser) {
        if (linkedUser.role === 'customer') {
          linkedUser.role = 'driver';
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
            status: 'offline',
            rating: 5.0,
            total_trips: 0,
            last_lat: null,
            last_lng: null,
            location_updated_at: null,
            verified_by_admin: true,
            created_at: ts,
            updated_at: ts,
          });
        }
      }
    }

    this.flushToFile();
    return { ...app };
  }

  async listTariffs(regionCode?: string): Promise<TariffRecord[]> {
    const out: TariffRecord[] = [];
    for (const t of this.tariffs.values()) {
      if (!regionCode || t.region_code === regionCode.toLowerCase()) {
        out.push({ ...t });
      }
    }
    return out;
  }

  async getTariff(regionCode: string, serviceType: TariffServiceType): Promise<TariffRecord | null> {
    const direct = this.tariffs.get(`${regionCode.toLowerCase()}:${serviceType}`);
    if (direct && direct.is_active) return { ...direct };
    const fallback = this.tariffs.get(`default:${serviceType}`);
    return fallback && fallback.is_active ? { ...fallback } : null;
  }

  async upsertTariff(input: {
    regionCode: string;
    regionName: string;
    serviceType: TariffServiceType;
    baseFare: number;
    perKmRate: number;
    minFare: number;
    serviceFee: number;
    isActive: boolean;
  }): Promise<TariffRecord> {
    const key = `${input.regionCode.toLowerCase()}:${input.serviceType}`;
    const existing = this.tariffs.get(key);
    const ts = nowIso();
    const record: TariffRecord = {
      id: existing?.id || crypto.randomUUID(),
      region_code: input.regionCode.toLowerCase(),
      region_name: input.regionName,
      service_type: input.serviceType,
      base_fare: input.baseFare,
      per_km_rate: input.perKmRate,
      min_fare: input.minFare,
      service_fee: input.serviceFee,
      is_active: input.isActive,
      created_at: existing?.created_at || ts,
      updated_at: ts,
    };
    this.tariffs.set(key, record);
    this.flushToFile();
    return { ...record };
  }

  async listProducts(filter?: {
    productType?: ProductType;
    includeInactive?: boolean;
  }): Promise<ProductRecord[]> {
    return Array.from(this.products.values())
      .filter((p) => {
        if (!filter?.includeInactive && !p.is_active) return false;
        if (filter?.productType && p.product_type !== filter.productType) return false;
        return true;
      })
      .map((p) => ({ ...p }));
  }

  async getProductById(id: string): Promise<ProductRecord | null> {
    const p = this.products.get(id);
    return p ? { ...p } : null;
  }

  async upsertProduct(input: {
    id?: string;
    slug?: string;
    productType: ProductType;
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
    isSample: boolean;
    isActive: boolean;
  }): Promise<ProductRecord> {
    const ts = nowIso();
    const id = input.id || crypto.randomUUID();
    const existing = this.products.get(id);
    const record: ProductRecord = {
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
      updated_at: ts,
    };
    this.products.set(id, record);
    this.flushToFile();
    return { ...record };
  }

  async deleteProduct(id: string): Promise<boolean> {
    const deleted = this.products.delete(id);
    if (deleted) this.flushToFile();
    return deleted;
  }

  async listPromos(filter?: { includeInactive?: boolean }): Promise<PromoRecord[]> {
    const today = new Date().toISOString().slice(0, 10);
    return Array.from(this.promos.values())
      .filter((p) => {
        if (!filter?.includeInactive) {
          const hasQuota =
            p.max_quota === null ||
            p.max_quota === undefined ||
            (p.used_count || 0) < p.max_quota;
          return p.is_active && p.valid_until >= today && hasQuota;
        }
        return true;
      })
      .map((p) => ({ ...p }));
  }

  async findActivePromoByCode(code: string): Promise<PromoRecord | null> {
    const target = code.trim().toUpperCase();
    const today = new Date().toISOString().slice(0, 10);
    for (const p of this.promos.values()) {
      if (p.code.toUpperCase() === target && p.is_active && p.valid_until >= today) {
        if (
          p.max_quota !== null &&
          p.max_quota !== undefined &&
          (p.used_count || 0) >= p.max_quota
        ) {
          return null;
        }
        return { ...p };
      }
    }
    return null;
  }

  async incrementPromoUsage(code: string): Promise<boolean> {
    const target = code.trim().toUpperCase();
    for (const p of this.promos.values()) {
      if (p.code.toUpperCase() === target) {
        if (
          p.max_quota !== null &&
          p.max_quota !== undefined &&
          (p.used_count || 0) >= p.max_quota
        ) {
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

  async upsertPromo(input: {
    id?: string;
    code: string;
    title: string;
    discountPercent: number;
    maxDiscount?: number | null;
    minOrderAmount: number;
    serviceScope: 'semua' | OrderRecord['service_type'];
    validUntil: string;
    maxQuota?: number | null;
    isActive: boolean;
  }): Promise<PromoRecord> {
    const ts = nowIso();
    const id = input.id || crypto.randomUUID();
    const existing = this.promos.get(id);
    const record: PromoRecord = {
      id,
      code: input.code.toUpperCase(),
      title: input.title,
      discount_percent: input.discountPercent,
      max_discount: input.maxDiscount ?? null,
      min_order_amount: input.minOrderAmount,
      service_scope: input.serviceScope,
      valid_until: input.validUntil,
      max_quota: input.maxQuota !== undefined ? input.maxQuota : existing?.max_quota ?? null,
      used_count: existing?.used_count || 0,
      is_active: input.isActive,
      created_at: existing?.created_at || ts,
      updated_at: ts,
    };
    this.promos.set(id, record);
    this.flushToFile();
    return { ...record };
  }

  async deletePromo(id: string): Promise<boolean> {
    const deleted = this.promos.delete(id);
    if (deleted) this.flushToFile();
    return deleted;
  }

  async listCartItems(
    userId: string
  ): Promise<Array<CartItemRecord & { product: ProductRecord }>> {
    const out: Array<CartItemRecord & { product: ProductRecord }> = [];
    for (const item of this.cartItems.values()) {
      if (item.user_id !== userId) continue;
      const product = this.products.get(item.product_id);
      if (!product || !product.is_active) continue;
      out.push({ ...item, product: { ...product } });
    }
    return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async addCartItem(input: {
    userId: string;
    productId: string;
    quantity: number;
    variantLabel?: string;
    notes?: string;
  }): Promise<CartItemRecord> {
    const ts = nowIso();
    for (const existing of this.cartItems.values()) {
      if (
        existing.user_id === input.userId &&
        existing.product_id === input.productId &&
        (existing.variant_label || null) === (input.variantLabel || null)
      ) {
        existing.quantity = Math.min(50, existing.quantity + input.quantity);
        if (input.notes) existing.notes = input.notes;
        existing.updated_at = ts;
        this.flushToFile();
        return { ...existing };
      }
    }
    const record: CartItemRecord = {
      id: crypto.randomUUID(),
      user_id: input.userId,
      product_id: input.productId,
      quantity: input.quantity,
      variant_label: input.variantLabel ?? null,
      notes: input.notes ?? null,
      created_at: ts,
      updated_at: ts,
    };
    this.cartItems.set(record.id, record);
    this.flushToFile();
    return { ...record };
  }

  async updateCartItemQuantity(
    itemId: string,
    userId: string,
    quantity: number
  ): Promise<CartItemRecord | null> {
    const item = this.cartItems.get(itemId);
    if (!item || item.user_id !== userId) return null;
    item.quantity = quantity;
    item.updated_at = nowIso();
    this.flushToFile();
    return { ...item };
  }

  async removeCartItem(itemId: string, userId: string): Promise<boolean> {
    const item = this.cartItems.get(itemId);
    if (!item || item.user_id !== userId) return false;
    this.cartItems.delete(itemId);
    this.flushToFile();
    return true;
  }

  async clearCart(userId: string): Promise<void> {
    for (const [id, item] of this.cartItems.entries()) {
      if (item.user_id === userId) this.cartItems.delete(id);
    }
    this.flushToFile();
  }

  async createOrder(
    input: CreateOrderInput
  ): Promise<{ order: OrderRecord; payment: PaymentRecord }> {
    const ts = nowIso();
    const order: OrderRecord = {
      id: crypto.randomUUID(),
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
      status: 'baru',
      notes: input.notes ?? null,
      metadata: input.metadata || {},
      accepted_at: null,
      completed_at: null,
      cancelled_at: null,
      created_at: ts,
      updated_at: ts,
    };
    this.orders.set(order.id, order);

    this.history.push({
      id: crypto.randomUUID(),
      order_id: order.id,
      from_status: null,
      to_status: 'baru',
      changed_by: input.customerId,
      changed_by_role: 'customer',
      note: 'Pesanan dibuat.',
      created_at: ts,
    });

    const payment: PaymentRecord = {
      id: crypto.randomUUID(),
      order_id: order.id,
      method: input.paymentMethod,
      amount: input.totalAmount,
      status: 'menunggu',
      provider: null,
      provider_reference: null,
      instructions: {},
      expires_at:
        input.paymentMethod === 'qris' || input.paymentMethod === 'transfer'
          ? new Date(Date.now() + 30 * 60 * 1000).toISOString()
          : null,
      paid_at: null,
      created_at: ts,
      updated_at: ts,
    };
    this.payments.set(order.id, payment);
    this.flushToFile();

    return { order: { ...order }, payment: { ...payment } };
  }

  async getOrderById(id: string): Promise<OrderRecord | null> {
    const o = this.orders.get(id);
    return o ? { ...o } : null;
  }

  async getOrderByCode(orderCode: string): Promise<OrderRecord | null> {
    const target = orderCode.trim().toUpperCase();
    for (const o of this.orders.values()) {
      if (o.order_code.toUpperCase() === target) return { ...o };
    }
    return null;
  }

  async listOrdersForCustomer(customerId: string): Promise<OrderRecord[]> {
    return Array.from(this.orders.values())
      .filter((o) => o.customer_id === customerId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((o) => ({ ...o }));
  }

  async listOrdersForDriver(driverId: string): Promise<OrderRecord[]> {
    return Array.from(this.orders.values())
      .filter((o) => o.driver_id === driverId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((o) => ({ ...o }));
  }

  async listAvailableOrdersForDriver(vehicleType: DriverVehicleType): Promise<OrderRecord[]> {
    const allowedServices =
      vehicleType === 'mobil'
        ? ['mobil']
        : vehicleType === 'kurir'
          ? ['kurir', 'food']
          : ['motor', 'kurir', 'food'];
    return Array.from(this.orders.values())
      .filter(
        (o) =>
          o.status === 'baru' &&
          o.driver_id === null &&
          allowedServices.includes(o.service_type)
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((o) => ({ ...o }));
  }

  async listAllOrders(filter?: OrderFilter): Promise<OrderRecord[]> {
    return Array.from(this.orders.values())
      .filter((o) => {
        if (filter?.serviceType && o.service_type !== filter.serviceType) return false;
        if (filter?.status && o.status !== filter.status) return false;
        return true;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, filter?.limit || 100)
      .map((o) => ({ ...o }));
  }

  // Single-threaded atomic claim mirroring PostgreSQL UPDATE ... WHERE status='baru' AND driver_id IS NULL
  async claimOrderAtomic(orderId: string, driverId: string): Promise<ClaimOrderResult> {
    const driver = this.drivers.get(driverId);
    if (!driver || driver.status !== 'online') {
      return { ok: false, reason: 'driver_unavailable' };
    }
    const order = this.orders.get(orderId);
    if (!order) return { ok: false, reason: 'not_found' };
    if (order.driver_id !== null) return { ok: false, reason: 'already_claimed' };
    if (order.status !== 'baru') return { ok: false, reason: 'wrong_status' };

    const compatible =
      driver.vehicle_type === 'mobil'
        ? order.service_type === 'mobil'
        : driver.vehicle_type === 'kurir'
          ? order.service_type === 'kurir' || order.service_type === 'food'
          : order.service_type === 'motor' ||
            order.service_type === 'kurir' ||
            order.service_type === 'food';
    if (!compatible) return { ok: false, reason: 'wrong_vehicle' };

    const ts = nowIso();
    order.driver_id = driverId;
    order.status = 'diterima';
    order.accepted_at = ts;
    order.updated_at = ts;
    driver.status = 'sibuk';
    driver.updated_at = ts;

    this.history.push({
      id: crypto.randomUUID(),
      order_id: order.id,
      from_status: 'baru',
      to_status: 'diterima',
      changed_by: driverId,
      changed_by_role: 'driver',
      note: 'Order diterima oleh driver.',
      created_at: ts,
    });

    this.flushToFile();
    return { ok: true, order: { ...order } };
  }

  async updateOrderStatus(
    orderId: string,
    toStatus: OrderStatus,
    changedBy: string,
    changedByRole: UserRecord['role'] | 'system',
    note?: string
  ): Promise<OrderRecord | null> {
    const order = this.orders.get(orderId);
    if (!order) return null;
    const fromStatus = order.status;
    const ts = nowIso();
    order.status = toStatus;
    order.updated_at = ts;
    if (toStatus === 'selesai') {
      order.completed_at = ts;
      const payment = this.payments.get(orderId);
      if (payment && payment.method === 'tunai') {
        payment.status = 'dibayar';
        payment.paid_at = ts;
        payment.updated_at = ts;
      }
      if (order.driver_id) {
        const d = this.drivers.get(order.driver_id);
        if (d) {
          d.status = 'online';
          d.total_trips += 1;
          d.updated_at = ts;
        }
      }
    }
    if (toStatus === 'dibatalkan') {
      order.cancelled_at = ts;
      if (order.driver_id) {
        const d = this.drivers.get(order.driver_id);
        if (d && d.status === 'sibuk') {
          d.status = 'online';
          d.updated_at = ts;
        }
      }
    }

    this.history.push({
      id: crypto.randomUUID(),
      order_id: orderId,
      from_status: fromStatus,
      to_status: toStatus,
      changed_by: changedBy,
      changed_by_role: changedByRole,
      note: note || null,
      created_at: ts,
    });

    this.flushToFile();
    return { ...order };
  }

  async listOrderHistory(orderId: string): Promise<OrderStatusHistoryRecord[]> {
    return this.history
      .filter((h) => h.order_id === orderId)
      .map((h) => ({ ...h }));
  }

  async upsertOrderRating(input: {
    orderId: string;
    customerId: string;
    driverId: string | null;
    rating: number;
    tags: string[];
    comment: string;
  }): Promise<OrderRatingRecord> {
    const existing = this.ratings.get(input.orderId);
    const record: OrderRatingRecord = {
      id: existing?.id || crypto.randomUUID(),
      order_id: input.orderId,
      customer_id: input.customerId,
      driver_id: input.driverId,
      rating: input.rating,
      tags: input.tags,
      comment: input.comment,
      created_at: existing?.created_at || nowIso(),
    };
    this.ratings.set(input.orderId, record);

    if (input.driverId) {
      const driver = this.drivers.get(input.driverId);
      if (driver) {
        const driverRatings = Array.from(this.ratings.values()).filter(
          (r) => r.driver_id === input.driverId
        );
        const avg =
          driverRatings.reduce((acc, r) => acc + r.rating, 0) /
          Math.max(1, driverRatings.length);
        driver.rating = Number(avg.toFixed(2));
        driver.updated_at = nowIso();
      }
    }

    this.flushToFile();
    return { ...record };
  }

  async getOrderRating(orderId: string): Promise<OrderRatingRecord | null> {
    const r = this.ratings.get(orderId);
    return r ? { ...r } : null;
  }

  async getPaymentByOrderId(orderId: string): Promise<PaymentRecord | null> {
    const p = this.payments.get(orderId);
    return p ? { ...p } : null;
  }

  async listPayments(filter?: { status?: PaymentStatus }): Promise<PaymentRecord[]> {
    return Array.from(this.payments.values())
      .filter((p) => (!filter?.status ? true : p.status === filter.status))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((p) => ({ ...p }));
  }

  async updatePaymentStatus(
    orderId: string,
    patch: {
      status?: PaymentStatus;
      method?: PaymentMethod;
      provider?: string | null;
      providerReference?: string | null;
      instructions?: Record<string, unknown>;
      expiresAt?: string | null;
    }
  ): Promise<PaymentRecord | null> {
    const p = this.payments.get(orderId);
    if (!p) return null;
    const ts = nowIso();
    if (patch.status !== undefined) {
      p.status = patch.status;
      if (patch.status === 'dibayar' && !p.paid_at) {
        p.paid_at = ts;
      }
    }
    if (patch.method !== undefined) p.method = patch.method;
    if (patch.provider !== undefined) p.provider = patch.provider;
    if (patch.providerReference !== undefined) p.provider_reference = patch.providerReference;
    if (patch.instructions !== undefined) p.instructions = patch.instructions;
    if (patch.expiresAt !== undefined) p.expires_at = patch.expiresAt;
    p.updated_at = ts;
    this.flushToFile();
    return { ...p };
  }

  async updatePaymentById(
    paymentId: string,
    patch: { status: PaymentStatus; providerReference?: string | null }
  ): Promise<PaymentRecord | null> {
    for (const p of this.payments.values()) {
      if (p.id === paymentId) {
        const ts = nowIso();
        p.status = patch.status;
        if (patch.status === 'dibayar' && !p.paid_at) p.paid_at = ts;
        if (patch.providerReference !== undefined) p.provider_reference = patch.providerReference;
        p.updated_at = ts;
        this.flushToFile();
        return { ...p };
      }
    }
    return null;
  }

  async createUploadRecord(input: {
    userId: string | null;
    category: UploadCategory;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageDriver: 'local' | 's3';
    storageKey: string;
    publicUrl: string;
  }): Promise<UploadRecord> {
    const rec: UploadRecord = {
      id: crypto.randomUUID(),
      user_id: input.userId,
      category: input.category,
      file_name: input.fileName,
      mime_type: input.mimeType,
      size_bytes: input.sizeBytes,
      storage_driver: input.storageDriver,
      storage_key: input.storageKey,
      public_url: input.publicUrl,
      created_at: nowIso(),
    };
    this.uploads.set(rec.id, rec);
    this.flushToFile();
    return { ...rec };
  }

  async listUploadsByUser(userId: string): Promise<UploadRecord[]> {
    return Array.from(this.uploads.values())
      .filter((u) => u.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((u) => ({ ...u }));
  }

  async listChatMessages(orderId: string): Promise<ChatMessageRecord[]> {
    return this.chats
      .filter((c) => c.order_id === orderId)
      .map((c) => ({ ...c }));
  }

  async addChatMessage(input: {
    orderId: string;
    senderId: string;
    senderRole: UserRecord['role'];
    body: string;
  }): Promise<ChatMessageRecord> {
    const msg: ChatMessageRecord = {
      id: crypto.randomUUID(),
      order_id: input.orderId,
      sender_id: input.senderId,
      sender_role: input.senderRole,
      body: input.body,
      created_at: nowIso(),
    };
    this.chats.push(msg);
    this.flushToFile();
    return { ...msg };
  }

  async createNotification(input: {
    userId: string;
    title: string;
    body: string;
    kind: string;
    orderId?: string | null;
  }): Promise<NotificationRecord> {
    const rec: NotificationRecord = {
      id: crypto.randomUUID(),
      user_id: input.userId,
      title: input.title,
      body: input.body,
      kind: input.kind,
      order_id: input.orderId ?? null,
      is_read: false,
      created_at: nowIso(),
    };
    this.notifications.set(rec.id, rec);
    this.flushToFile();
    return { ...rec };
  }

  async listNotifications(userId: string, limit = 50): Promise<NotificationRecord[]> {
    return Array.from(this.notifications.values())
      .filter((n) => n.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit)
      .map((n) => ({ ...n }));
  }

  async markNotificationRead(notificationId: string, userId: string): Promise<boolean> {
    const n = this.notifications.get(notificationId);
    if (!n || n.user_id !== userId) return false;
    n.is_read = true;
    this.flushToFile();
    return true;
  }

  async markAllNotificationsRead(userId: string): Promise<number> {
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

  async savePushSubscription(input: {
    userId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent?: string | null;
  }): Promise<PushSubscriptionRecord> {
    const rec: PushSubscriptionRecord = {
      id: crypto.randomUUID(),
      user_id: input.userId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      user_agent: input.userAgent ?? null,
      created_at: nowIso(),
    };
    this.pushSubscriptions.set(input.endpoint, rec);
    this.flushToFile();
    return { ...rec };
  }

  async deletePushSubscription(userId: string, endpoint: string): Promise<boolean> {
    const sub = this.pushSubscriptions.get(endpoint);
    if (!sub || sub.user_id !== userId) return false;
    this.pushSubscriptions.delete(endpoint);
    this.flushToFile();
    return true;
  }

  async createAuditLog(input: {
    actorUserId: string | null;
    actorEmail: string;
    category: AuditLogCategory;
    action: string;
    detail: string;
    targetType?: string | null;
    targetId?: string | null;
  }): Promise<AuditLogRecord> {
    const rec: AuditLogRecord = {
      id: crypto.randomUUID(),
      actor_user_id: input.actorUserId,
      actor_email: input.actorEmail,
      category: input.category,
      action: input.action,
      detail: input.detail,
      target_type: input.targetType ?? null,
      target_id: input.targetId ?? null,
      created_at: nowIso(),
    };
    this.auditLogs.unshift(rec);
    if (this.auditLogs.length > 500) {
      this.auditLogs = this.auditLogs.slice(0, 500);
    }
    this.flushToFile();
    return { ...rec };
  }

  async listAuditLogs(filter?: {
    category?: AuditLogCategory;
    limit?: number;
  }): Promise<AuditLogRecord[]> {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    return this.auditLogs
      .filter((a) => (!filter?.category ? true : a.category === filter.category))
      .slice(0, limit)
      .map((a) => ({ ...a }));
  }

  private enrichDeposit(d: WalletDepositRecord): WalletDepositRecord {
    const user = this.users.get(d.driver_id);
    return {
      ...d,
      instructions: { ...d.instructions },
      driver_name: user?.full_name,
      driver_email: user?.email,
    };
  }

  private enrichWithdrawal(w: WalletWithdrawalRecord): WalletWithdrawalRecord {
    const user = this.users.get(w.driver_id);
    return {
      ...w,
      driver_name: user?.full_name,
      driver_email: user?.email,
    };
  }

  private enrichLedger(l: WalletLedgerRecord): WalletLedgerRecord {
    const user = this.users.get(l.driver_id);
    return {
      ...l,
      driver_name: user?.full_name,
      driver_email: user?.email,
    };
  }

  async ensureDriverWallet(driverId: string): Promise<DriverWalletRecord> {
    let wallet = this.driverWallets.get(driverId);
    if (!wallet) {
      wallet = {
        user_id: driverId,
        balance: 0,
        held_balance: 0,
        updated_at: nowIso(),
      };
      this.driverWallets.set(driverId, wallet);
      this.flushToFile();
    }
    return { ...wallet };
  }

  async getDriverWallet(driverId: string): Promise<DriverWalletRecord> {
    return this.ensureDriverWallet(driverId);
  }

  async listDriverWallets(): Promise<DriverWalletWithUser[]> {
    const result: DriverWalletWithUser[] = [];
    for (const user of this.users.values()) {
      if (user.role !== 'driver') continue;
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
        plate_number: profile?.plate_number ?? null,
      });
    }
    return result.sort((a, b) => b.balance - a.balance || a.full_name.localeCompare(b.full_name));
  }

  async createWalletDeposit(input: {
    referenceCode: string;
    driverId: string;
    amount: number;
    method: WalletDepositMethod;
    provider: string;
    providerReference?: string | null;
    note?: string | null;
    instructions?: Record<string, unknown>;
    expiresAt?: string | null;
  }): Promise<WalletDepositRecord> {
    await this.ensureDriverWallet(input.driverId);
    const ts = nowIso();
    const rec: WalletDepositRecord = {
      id: crypto.randomUUID(),
      reference_code: input.referenceCode,
      driver_id: input.driverId,
      amount: Math.round(input.amount),
      method: input.method,
      status: 'menunggu',
      provider: input.provider,
      provider_reference: input.providerReference ?? null,
      note: input.note ?? null,
      instructions: input.instructions ? { ...input.instructions } : {},
      expires_at: input.expiresAt ?? null,
      confirmed_by: null,
      paid_at: null,
      created_at: ts,
      updated_at: ts,
    };
    this.walletDeposits.set(rec.id, rec);
    this.flushToFile();
    return this.enrichDeposit(rec);
  }

  async getWalletDepositById(id: string): Promise<WalletDepositRecord | null> {
    const rec = this.walletDeposits.get(id);
    return rec ? this.enrichDeposit(rec) : null;
  }

  async getWalletDepositByRef(referenceCode: string): Promise<WalletDepositRecord | null> {
    for (const rec of this.walletDeposits.values()) {
      if (rec.reference_code === referenceCode) {
        return this.enrichDeposit(rec);
      }
    }
    return null;
  }

  async listWalletDeposits(filter?: {
    driverId?: string;
    status?: WalletDepositStatus;
    limit?: number;
  }): Promise<WalletDepositRecord[]> {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    return Array.from(this.walletDeposits.values())
      .filter((d) => (!filter?.driverId ? true : d.driver_id === filter.driverId))
      .filter((d) => (!filter?.status ? true : d.status === filter.status))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit)
      .map((d) => this.enrichDeposit(d));
  }

  async confirmWalletDepositAtomic(input: {
    depositId: string;
    status: 'dibayar' | 'gagal' | 'kedaluwarsa';
    actorId?: string | null;
    provider?: string | null;
    providerReference?: string | null;
    note?: string | null;
  }): Promise<ConfirmDepositResult> {
    const deposit = this.walletDeposits.get(input.depositId);
    if (!deposit) return { ok: false, reason: 'not_found' };
    if (deposit.status !== 'menunggu') {
      return {
        ok: false,
        reason: 'already_processed',
        deposit: this.enrichDeposit(deposit),
      };
    }

    let wallet = this.driverWallets.get(deposit.driver_id);
    if (!wallet) {
      wallet = {
        user_id: deposit.driver_id,
        balance: 0,
        held_balance: 0,
        updated_at: nowIso(),
      };
      this.driverWallets.set(deposit.driver_id, wallet);
    }

    const ts = nowIso();
    deposit.status = input.status;
    deposit.confirmed_by = input.actorId ?? deposit.confirmed_by;
    if (input.provider) deposit.provider = input.provider;
    if (input.providerReference !== undefined) {
      deposit.provider_reference = input.providerReference ?? deposit.provider_reference;
    }
    if (input.note !== undefined && input.note !== null) {
      deposit.note = input.note;
    }
    deposit.updated_at = ts;

    let ledger: WalletLedgerRecord | undefined;
    if (input.status === 'dibayar') {
      const balanceBefore = wallet.balance;
      const balanceAfter = balanceBefore + deposit.amount;
      wallet.balance = balanceAfter;
      wallet.updated_at = ts;
      deposit.paid_at = ts;

      ledger = {
        id: crypto.randomUUID(),
        driver_id: deposit.driver_id,
        entry_type: 'deposit_credit',
        direction: 'credit',
        amount: deposit.amount,
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        held_before: wallet.held_balance,
        held_after: wallet.held_balance,
        reference_type: 'deposit',
        reference_id: deposit.id,
        reference_code: deposit.reference_code,
        description: `Deposit saldo masuk (${deposit.method.toUpperCase()}) ${deposit.reference_code}`,
        actor_id: input.actorId ?? null,
        created_at: ts,
      };
      this.walletLedger.unshift(ledger);
    }

    this.flushToFile();
    return {
      ok: true,
      deposit: this.enrichDeposit(deposit),
      wallet: { ...wallet },
      ...(ledger ? { ledger: this.enrichLedger(ledger) } : {}),
    };
  }

  async createWalletWithdrawalAtomic(input: {
    referenceCode: string;
    driverId: string;
    amount: number;
    fee: number;
    destinationType: WalletWithdrawalDestType;
    destinationChannel: string;
    destinationAccount: string;
    destinationName: string;
    note?: string | null;
  }): Promise<CreateWithdrawalResult> {
    let wallet = this.driverWallets.get(input.driverId);
    if (!wallet) {
      wallet = {
        user_id: input.driverId,
        balance: 0,
        held_balance: 0,
        updated_at: nowIso(),
      };
      this.driverWallets.set(input.driverId, wallet);
    }

    const amount = Math.round(input.amount);
    const fee = Math.max(0, Math.round(input.fee));
    const totalDeducted = amount + fee;

    if (wallet.balance < totalDeducted) {
      return {
        ok: false,
        reason: 'insufficient_balance',
        availableBalance: wallet.balance,
      };
    }

    const ts = nowIso();
    const balanceBefore = wallet.balance;
    const heldBefore = wallet.held_balance;
    wallet.balance = balanceBefore - totalDeducted;
    wallet.held_balance = heldBefore + totalDeducted;
    wallet.updated_at = ts;

    const withdrawal: WalletWithdrawalRecord = {
      id: crypto.randomUUID(),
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
      status: 'menunggu',
      note: input.note ?? null,
      admin_note: null,
      proof_reference: null,
      reviewed_by: null,
      reviewed_at: null,
      paid_at: null,
      created_at: ts,
      updated_at: ts,
    };
    this.walletWithdrawals.set(withdrawal.id, withdrawal);

    const ledger: WalletLedgerRecord = {
      id: crypto.randomUUID(),
      driver_id: input.driverId,
      entry_type: 'withdraw_hold',
      direction: 'debit',
      amount: totalDeducted,
      balance_before: balanceBefore,
      balance_after: wallet.balance,
      held_before: heldBefore,
      held_after: wallet.held_balance,
      reference_type: 'withdrawal',
      reference_id: withdrawal.id,
      reference_code: withdrawal.reference_code,
      description: `Saldo ditahan untuk WD ${input.destinationChannel} ${input.destinationAccount}${fee > 0 ? ` (termasuk biaya Rp${fee.toLocaleString('id-ID')})` : ''}`,
      actor_id: input.driverId,
      created_at: ts,
    };
    this.walletLedger.unshift(ledger);

    this.flushToFile();
    return {
      ok: true,
      withdrawal: this.enrichWithdrawal(withdrawal),
      wallet: { ...wallet },
      ledger: this.enrichLedger(ledger),
    };
  }

  async getWalletWithdrawalById(id: string): Promise<WalletWithdrawalRecord | null> {
    const rec = this.walletWithdrawals.get(id);
    return rec ? this.enrichWithdrawal(rec) : null;
  }

  async listWalletWithdrawals(filter?: {
    driverId?: string;
    status?: WalletWithdrawalStatus;
    limit?: number;
  }): Promise<WalletWithdrawalRecord[]> {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    return Array.from(this.walletWithdrawals.values())
      .filter((w) => (!filter?.driverId ? true : w.driver_id === filter.driverId))
      .filter((w) => (!filter?.status ? true : w.status === filter.status))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit)
      .map((w) => this.enrichWithdrawal(w));
  }

  async reviewWalletWithdrawalAtomic(input: {
    withdrawalId: string;
    status: 'disetujui' | 'ditolak' | 'dibayar';
    reviewedBy: string;
    adminNote?: string | null;
    proofReference?: string | null;
  }): Promise<ReviewWithdrawalResult> {
    const withdrawal = this.walletWithdrawals.get(input.withdrawalId);
    if (!withdrawal) return { ok: false, reason: 'not_found' };

    if (withdrawal.status === 'ditolak' || withdrawal.status === 'dibayar') {
      return {
        ok: false,
        reason: 'already_processed',
        withdrawal: this.enrichWithdrawal(withdrawal),
      };
    }

    if (withdrawal.status === 'disetujui' && input.status === 'disetujui') {
      return {
        ok: false,
        reason: 'already_processed',
        withdrawal: this.enrichWithdrawal(withdrawal),
      };
    }

    let wallet = this.driverWallets.get(withdrawal.driver_id);
    if (!wallet) {
      wallet = {
        user_id: withdrawal.driver_id,
        balance: 0,
        held_balance: 0,
        updated_at: nowIso(),
      };
      this.driverWallets.set(withdrawal.driver_id, wallet);
    }

    const ts = nowIso();
    let ledger: WalletLedgerRecord | undefined;

    if (input.status === 'ditolak') {
      const balanceBefore = wallet.balance;
      const heldBefore = wallet.held_balance;
      if (heldBefore < withdrawal.total_deducted) {
        return {
          ok: false,
          reason: 'invalid_transition',
          withdrawal: this.enrichWithdrawal(withdrawal),
        };
      }
      wallet.balance = balanceBefore + withdrawal.total_deducted;
      wallet.held_balance = heldBefore - withdrawal.total_deducted;
      wallet.updated_at = ts;

      ledger = {
        id: crypto.randomUUID(),
        driver_id: withdrawal.driver_id,
        entry_type: 'withdraw_refund',
        direction: 'credit',
        amount: withdrawal.total_deducted,
        balance_before: balanceBefore,
        balance_after: wallet.balance,
        held_before: heldBefore,
        held_after: wallet.held_balance,
        reference_type: 'withdrawal',
        reference_id: withdrawal.id,
        reference_code: withdrawal.reference_code,
        description: `Pengembalian saldo WD ditolak (${withdrawal.reference_code})${input.adminNote ? `: ${input.adminNote}` : ''}`,
        actor_id: input.reviewedBy,
        created_at: ts,
      };
      this.walletLedger.unshift(ledger);
    } else if (input.status === 'dibayar') {
      const heldBefore = wallet.held_balance;
      if (heldBefore < withdrawal.total_deducted) {
        return {
          ok: false,
          reason: 'invalid_transition',
          withdrawal: this.enrichWithdrawal(withdrawal),
        };
      }
      wallet.held_balance = heldBefore - withdrawal.total_deducted;
      wallet.updated_at = ts;
      withdrawal.paid_at = ts;

      ledger = {
        id: crypto.randomUUID(),
        driver_id: withdrawal.driver_id,
        entry_type: 'withdraw_payout',
        direction: 'info',
        amount: withdrawal.total_deducted,
        balance_before: wallet.balance,
        balance_after: wallet.balance,
        held_before: heldBefore,
        held_after: wallet.held_balance,
        reference_type: 'withdrawal',
        reference_id: withdrawal.id,
        reference_code: withdrawal.reference_code,
        description: `WD dicairkan ke ${withdrawal.destination_channel} ${withdrawal.destination_account}${input.proofReference ? ` (Ref: ${input.proofReference})` : ''}`,
        actor_id: input.reviewedBy,
        created_at: ts,
      };
      this.walletLedger.unshift(ledger);
    }

    withdrawal.status = input.status;
    withdrawal.reviewed_by = input.reviewedBy;
    withdrawal.reviewed_at = ts;
    if (input.adminNote !== undefined) withdrawal.admin_note = input.adminNote;
    if (input.proofReference !== undefined) withdrawal.proof_reference = input.proofReference;
    withdrawal.updated_at = ts;

    this.flushToFile();
    return {
      ok: true,
      withdrawal: this.enrichWithdrawal(withdrawal),
      wallet: { ...wallet },
      ...(ledger ? { ledger: this.enrichLedger(ledger) } : {}),
    };
  }

  async listWalletLedger(filter?: {
    driverId?: string;
    limit?: number;
  }): Promise<WalletLedgerRecord[]> {
    const limit = Math.min(300, Math.max(1, filter?.limit || 100));
    return this.walletLedger
      .filter((l) => (!filter?.driverId ? true : l.driver_id === filter.driverId))
      .slice(0, limit)
      .map((l) => this.enrichLedger(l));
  }

  async getAdminWalletSummary(): Promise<AdminWalletSummary> {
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
      if (d.status === 'menunggu') {
        pendingDepositsCount += 1;
        pendingDepositsAmount += d.amount;
      } else if (d.status === 'dibayar') {
        paidDepositsAmount += d.amount;
      }
    }

    let pendingWithdrawalsCount = 0;
    let pendingWithdrawalsAmount = 0;
    let approvedWithdrawalsCount = 0;
    let paidWithdrawalsAmount = 0;
    for (const w of this.walletWithdrawals.values()) {
      if (w.status === 'menunggu') {
        pendingWithdrawalsCount += 1;
        pendingWithdrawalsAmount += w.amount;
      } else if (w.status === 'disetujui') {
        approvedWithdrawalsCount += 1;
      } else if (w.status === 'dibayar') {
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
      paidWithdrawalsAmount,
    };
  }
}
