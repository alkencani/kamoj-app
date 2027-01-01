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
  ServiceType,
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

export interface CreateUserInput {
  email: string;
  phone?: string;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  adminRole?: AdminSubRole;
  driverProfile?: {
    vehicleType: DriverVehicleType;
    vehicleModel: string;
    plateNumber: string;
    city: string;
  };
}

export interface CreateOrderInput {
  orderCode: string;
  serviceType: ServiceType;
  customerId: string;
  productId?: string | null;
  regionCode: string;
  pickupName?: string | null;
  pickupAddress?: string | null;
  pickupLat?: number | null;
  pickupLng?: number | null;
  destinationName?: string | null;
  destinationAddress?: string | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
  distanceKm: number;
  subtotalAmount: number;
  serviceFee: number;
  discountAmount: number;
  totalAmount: number;
  promoCode?: string | null;
  paymentMethod: PaymentMethod;
  notes?: string | null;
  metadata?: Record<string, unknown>;
}

export interface OrderFilter {
  serviceType?: ServiceType;
  status?: OrderStatus;
  limit?: number;
}

export interface ClaimOrderResult {
  ok: boolean;
  reason?: 'not_found' | 'already_claimed' | 'wrong_status' | 'wrong_vehicle' | 'driver_unavailable';
  order?: OrderRecord;
}

export interface AdminWalletSummary {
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

export type ConfirmDepositResult =
  | {
      ok: true;
      deposit: WalletDepositRecord;
      wallet: DriverWalletRecord;
      ledger?: WalletLedgerRecord;
    }
  | {
      ok: false;
      reason: 'not_found' | 'already_processed';
      deposit?: WalletDepositRecord;
    };

export type CreateWithdrawalResult =
  | {
      ok: true;
      withdrawal: WalletWithdrawalRecord;
      wallet: DriverWalletRecord;
      ledger: WalletLedgerRecord;
    }
  | {
      ok: false;
      reason: 'insufficient_balance';
      availableBalance: number;
    };

export type ReviewWithdrawalResult =
  | {
      ok: true;
      withdrawal: WalletWithdrawalRecord;
      wallet: DriverWalletRecord;
      ledger?: WalletLedgerRecord;
    }
  | {
      ok: false;
      reason: 'not_found' | 'already_processed' | 'invalid_transition';
      withdrawal?: WalletWithdrawalRecord;
    };

export interface DataRepository {
  ping(): Promise<boolean>;
  close(): Promise<void>;
  getAppState(userId: string): Promise<Record<string, unknown>>;
  migrateAppState(
    userId: string,
    entries: Record<string, unknown>
  ): Promise<Record<string, unknown>>;
  setAppState(userId: string, key: string, value: unknown): Promise<void>;

  // Users & profiles
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  createUser(input: CreateUserInput): Promise<{ user: UserRecord; driverProfile?: DriverProfileRecord }>;
  listAdmins(): Promise<UserRecord[]>;
  updateAdminMember(
    id: string,
    patch: { adminRole?: AdminSubRole; isActive?: boolean }
  ): Promise<UserRecord | null>;
  syncAdminCredential(
    id: string,
    patch: {
      role?: UserRole;
      adminRole?: AdminSubRole;
      isActive?: boolean;
      passwordHash?: string;
      fullName?: string;
    }
  ): Promise<UserRecord | null>;
  deleteAdminMember(id: string): Promise<boolean>;
  updateUserProfile(
    userId: string,
    patch: { fullName?: string; phone?: string | null; avatarUrl?: string | null }
  ): Promise<UserRecord | null>;
  listUsers(filter?: { role?: UserRole }): Promise<UserRecord[]>;
  adminUpdateUser(
    userId: string,
    patch: { isActive?: boolean; role?: UserRole; fullName?: string }
  ): Promise<UserRecord | null>;

  // Drivers & applications
  getDriverProfile(userId: string): Promise<DriverProfileRecord | null>;
  updateDriverStatus(
    userId: string,
    patch: { status: DriverStatus; lat?: number; lng?: number; city?: string }
  ): Promise<DriverProfileRecord | null>;
  updateDriverLocation(
    userId: string,
    coords: { lat: number; lng: number; city?: string }
  ): Promise<DriverProfileRecord | null>;
  listNearbyDrivers(params: {
    lat: number;
    lng: number;
    radiusKm: number;
    vehicleType?: DriverVehicleType;
  }): Promise<NearbyDriverResult[]>;
  listDrivers(filter?: { city?: string; status?: DriverStatus }): Promise<DriverWithUser[]>;
  adminUpdateDriver(
    userId: string,
    patch: {
      status?: DriverStatus;
      verifiedByAdmin?: boolean;
      isActive?: boolean;
      city?: string;
      vehicleModel?: string;
    }
  ): Promise<DriverWithUser | null>;

  submitDriverApplication(input: {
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
  }>;
  listDriverApplications(filter?: {
    userId?: string;
    status?: DriverApplicationStatus;
  }): Promise<DriverApplicationRecord[]>;
  reviewDriverApplication(
    appId: string,
    decision: { status: 'disetujui' | 'ditolak'; adminNote?: string; reviewedBy: string }
  ): Promise<DriverApplicationRecord | null>;

  // Password Resets
  createPasswordReset(input: {
    userId: string;
    email: string;
    tokenHash: string;
    expiresAt: string;
  }): Promise<PasswordResetRecord>;
  consumePasswordReset(input: {
    email: string;
    tokenHash: string;
    newPasswordHash: string;
  }): Promise<boolean>;

  // Catalogs (Tariffs, Products, Promos)
  listTariffs(regionCode?: string): Promise<TariffRecord[]>;
  getTariff(regionCode: string, serviceType: TariffServiceType): Promise<TariffRecord | null>;
  upsertTariff(input: {
    regionCode: string;
    regionName: string;
    serviceType: TariffServiceType;
    baseFare: number;
    perKmRate: number;
    minFare: number;
    serviceFee: number;
    isActive: boolean;
  }): Promise<TariffRecord>;

  listProducts(filter?: { productType?: ProductType; includeInactive?: boolean }): Promise<ProductRecord[]>;
  getProductById(id: string): Promise<ProductRecord | null>;
  upsertProduct(input: {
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
  }): Promise<ProductRecord>;
  deleteProduct(id: string): Promise<boolean>;

  listPromos(filter?: { includeInactive?: boolean }): Promise<PromoRecord[]>;
  findActivePromoByCode(code: string): Promise<PromoRecord | null>;
  incrementPromoUsage(code: string): Promise<boolean>;
  upsertPromo(input: {
    id?: string;
    code: string;
    title: string;
    discountPercent: number;
    maxDiscount?: number | null;
    minOrderAmount: number;
    serviceScope: 'semua' | ServiceType;
    validUntil: string;
    maxQuota?: number | null;
    isActive: boolean;
  }): Promise<PromoRecord>;
  deletePromo(id: string): Promise<boolean>;

  // Cart
  listCartItems(userId: string): Promise<Array<CartItemRecord & { product: ProductRecord }>>;
  addCartItem(input: {
    userId: string;
    productId: string;
    quantity: number;
    variantLabel?: string;
    notes?: string;
  }): Promise<CartItemRecord>;
  updateCartItemQuantity(itemId: string, userId: string, quantity: number): Promise<CartItemRecord | null>;
  removeCartItem(itemId: string, userId: string): Promise<boolean>;
  clearCart(userId: string): Promise<void>;

  // Orders, ratings & history
  createOrder(input: CreateOrderInput): Promise<{ order: OrderRecord; payment: PaymentRecord }>;
  getOrderById(id: string): Promise<OrderRecord | null>;
  getOrderByCode(orderCode: string): Promise<OrderRecord | null>;
  listOrdersForCustomer(customerId: string): Promise<OrderRecord[]>;
  listOrdersForDriver(driverId: string): Promise<OrderRecord[]>;
  listAvailableOrdersForDriver(vehicleType: DriverVehicleType): Promise<OrderRecord[]>;
  listAllOrders(filter?: OrderFilter): Promise<OrderRecord[]>;
  claimOrderAtomic(orderId: string, driverId: string): Promise<ClaimOrderResult>;
  updateOrderStatus(
    orderId: string,
    toStatus: OrderStatus,
    changedBy: string,
    changedByRole: UserRole | 'system',
    note?: string
  ): Promise<OrderRecord | null>;
  listOrderHistory(orderId: string): Promise<OrderStatusHistoryRecord[]>;
  upsertOrderRating(input: {
    orderId: string;
    customerId: string;
    driverId: string | null;
    rating: number;
    tags: string[];
    comment: string;
  }): Promise<OrderRatingRecord>;
  getOrderRating(orderId: string): Promise<OrderRatingRecord | null>;

  // Payments
  getPaymentByOrderId(orderId: string): Promise<PaymentRecord | null>;
  listPayments(filter?: { status?: PaymentStatus }): Promise<PaymentRecord[]>;
  updatePaymentStatus(
    orderId: string,
    patch: {
      status?: PaymentStatus;
      method?: PaymentMethod;
      provider?: string | null;
      providerReference?: string | null;
      instructions?: Record<string, unknown>;
      expiresAt?: string | null;
    }
  ): Promise<PaymentRecord | null>;
  updatePaymentById(
    paymentId: string,
    patch: {
      status: PaymentStatus;
      providerReference?: string | null;
    }
  ): Promise<PaymentRecord | null>;

  // Uploads
  createUploadRecord(input: {
    userId: string | null;
    category: UploadCategory;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageDriver: 'local' | 's3';
    storageKey: string;
    publicUrl: string;
  }): Promise<UploadRecord>;
  listUploadsByUser(userId: string): Promise<UploadRecord[]>;

  // Chat
  listChatMessages(orderId: string): Promise<ChatMessageRecord[]>;
  addChatMessage(input: {
    orderId: string;
    senderId: string;
    senderRole: UserRole;
    body: string;
  }): Promise<ChatMessageRecord>;

  // Notifications & Push Subscriptions
  createNotification(input: {
    userId: string;
    title: string;
    body: string;
    kind: string;
    orderId?: string | null;
  }): Promise<NotificationRecord>;
  listNotifications(userId: string, limit?: number): Promise<NotificationRecord[]>;
  markNotificationRead(notificationId: string, userId: string): Promise<boolean>;
  markAllNotificationsRead(userId: string): Promise<number>;
  savePushSubscription(input: {
    userId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent?: string | null;
  }): Promise<PushSubscriptionRecord>;
  deletePushSubscription(userId: string, endpoint: string): Promise<boolean>;

  // Admin Audit Logs
  createAuditLog(input: {
    actorUserId: string | null;
    actorEmail: string;
    category: AuditLogCategory;
    action: string;
    detail: string;
    targetType?: string | null;
    targetId?: string | null;
  }): Promise<AuditLogRecord>;
  listAuditLogs(filter?: { category?: AuditLogCategory; limit?: number }): Promise<AuditLogRecord[]>;

  // Driver/Kurir Wallet, Deposit, Withdrawal (WD) & Ledger
  ensureDriverWallet(driverId: string): Promise<DriverWalletRecord>;
  getDriverWallet(driverId: string): Promise<DriverWalletRecord>;
  listDriverWallets(): Promise<DriverWalletWithUser[]>;
  createWalletDeposit(input: {
    referenceCode: string;
    driverId: string;
    amount: number;
    method: WalletDepositMethod;
    provider: string;
    providerReference?: string | null;
    note?: string | null;
    instructions?: Record<string, unknown>;
    expiresAt?: string | null;
  }): Promise<WalletDepositRecord>;
  getWalletDepositById(id: string): Promise<WalletDepositRecord | null>;
  getWalletDepositByRef(referenceCode: string): Promise<WalletDepositRecord | null>;
  listWalletDeposits(filter?: {
    driverId?: string;
    status?: WalletDepositStatus;
    limit?: number;
  }): Promise<WalletDepositRecord[]>;
  confirmWalletDepositAtomic(input: {
    depositId: string;
    status: 'dibayar' | 'gagal' | 'kedaluwarsa';
    actorId?: string | null;
    provider?: string | null;
    providerReference?: string | null;
    note?: string | null;
  }): Promise<ConfirmDepositResult>;
  createWalletWithdrawalAtomic(input: {
    referenceCode: string;
    driverId: string;
    amount: number;
    fee: number;
    destinationType: WalletWithdrawalDestType;
    destinationChannel: string;
    destinationAccount: string;
    destinationName: string;
    note?: string | null;
  }): Promise<CreateWithdrawalResult>;
  getWalletWithdrawalById(id: string): Promise<WalletWithdrawalRecord | null>;
  listWalletWithdrawals(filter?: {
    driverId?: string;
    status?: WalletWithdrawalStatus;
    limit?: number;
  }): Promise<WalletWithdrawalRecord[]>;
  reviewWalletWithdrawalAtomic(input: {
    withdrawalId: string;
    status: 'disetujui' | 'ditolak' | 'dibayar';
    reviewedBy: string;
    adminNote?: string | null;
    proofReference?: string | null;
  }): Promise<ReviewWithdrawalResult>;
  listWalletLedger(filter?: { driverId?: string; limit?: number }): Promise<WalletLedgerRecord[]>;
  getAdminWalletSummary(): Promise<AdminWalletSummary>;
}
