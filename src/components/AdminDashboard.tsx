import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  Briefcase,
  BookOpen,
  Film,
  Clapperboard,
  SlidersHorizontal,
  Tag,
  LogOut,
  Menu,
  X,
  Plus,
  Pencil,
  Trash2,
  Search,
  Info,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Sun,
  Moon,
  Star,
  Eye,
  EyeOff,
  FileCheck2,
  AlertTriangle,
  Clock,
  XCircle,
  ZoomIn,
  Mail,
  UserCheck,
  UserPlus,
  KeyRound,
  History,
  CreditCard,
  FileBarChart2,
  Download,
  RefreshCw,
  Ban,
  Wallet,
} from 'lucide-react';
import { AdminWalletPanel } from './AdminWalletPanel';
import { AppTheme } from '../hooks/useTheme';
import {
  ADMIN_AUDIT_CATEGORY_LABELS,
  ADMIN_ORDER_STATUS_META,
  ADMIN_ROLE_META,
  ADMIN_SERVICE_LABELS,
  DEFAULT_APP_COMMISSION_PERCENT,
  DEFAULT_SAMPLE_CUSTOMERS,
  DRIVER_DOC_META,
  calculateDriverCommission,
  getDriverDisplayedRating,
  getDriverReviewStats,
} from '../data/admin';
import { DEFAULT_INDONESIA_TARIFFS, VEHICLE_OPTIONS } from '../data/indonesia';
import {
  AdminAccount,
  AdminAccountStatus,
  AdminAuditCategory,
  AdminAuditLogEntry,
  AdminDriver,
  AdminDriverStatus,
  AdminOrderService,
  AdminPromo,
  AdminRole,
  AdminSeedOrder,
  AdminTab,
  AdminUnifiedOrderStatus,
  DesignItem,
  DesignOrder,
  DesignServicePackage,
  DigitalDeliveryRecord,
  DriverApplication,
  DriverApplicationStatus,
  DriverDocKey,
  DriverReview,
  EbookItem,
  FareBidSteps,
  FoodOrder,
  RegionTariffTable,
  RideOrder,
  VehicleId,
  VehicleTariff,
  VideoItem,
  VideoServicePackage,
} from '../types';
import { formatRupiah, formatShortDate } from '../utils/format';
import { formatBytesLabel } from '../utils/digitalDelivery';
import { KamOjekLogo, ServiceLineIcon } from './Icons';
import {
  ConfirmDeleteModal,
  AdminAccountFormModal,
  CustomerDetailModal,
  CustomerDirectoryRow,
  DesignItemFormModal,
  DriverFormModal,
  EbookFormModal,
  PromoFormModal,
  ReviewFormModal,
  ServiceFormModal,
  VideoItemFormModal,
  VideoServiceFormModal,
} from './AdminModals';
import { DesignArtworkPreview } from './DesignArtworks';
import { EbookCoverPreview } from './EbookArtworks';
import { VideoArtworkPreview } from './VideoArtworks';
import { PromoPriceBlock, ServicePromoRange } from './PromoPrice';
import {
  ApiAdminDriver,
  ApiAdminMember,
  ApiAdminSubRole,
  ApiAuditLog,
  ApiDriverApplication,
  ApiOrder,
  ApiPayment,
  ApiProduct,
  ApiPromo,
  ApiReportSummary,
  ApiTariff,
  ApiUser,
  detectBackendAvailable,
  getAuthToken,
  isBackendConfigured,
  kamojekApi,
  setAuthToken,
} from '../lib/api';

interface AdminDashboardProps {
  adminLoggedIn: boolean;
  adminName: string;
  theme?: AppTheme;
  onToggleTheme?: () => void;
  onAdminLogin: (name: string, accountId?: string) => void;
  onAdminLogout: () => void;

  // Admin Team (Super Admin Admin 1 + Tim) & Audit Log
  adminAccounts: AdminAccount[];
  currentAdminId: string;
  onSelectActiveAdmin?: (accountId: string) => void;
  onSaveAdminAccount: (payload: {
    id?: string;
    name: string;
    email: string;
    role: AdminRole;
    status: AdminAccountStatus;
  }) => void;
  onDeleteAdminAccount: (accountId: string) => void;
  onResetAdminAccess: (accountId: string) => AdminAccount | null;
  auditLogs: AdminAuditLogEntry[];
  onLogAdminAction: (category: AdminAuditCategory, action: string, detail: string) => void;
  onClearAuditLogs?: () => void;
  currentUserProfile?: { name: string; phone: string; email: string; city: string };

  // Live user orders (read + status update)
  rideOrders: RideOrder[];
  foodOrders: FoodOrder[];
  designOrders: DesignOrder[];
  onUpdateRideOrderStatus: (id: string, status: AdminUnifiedOrderStatus) => void;
  onUpdateFoodOrderStatus: (id: string, status: AdminUnifiedOrderStatus) => void;
  onUpdateDesignOrderStatus: (id: string, status: AdminUnifiedOrderStatus) => void;

  // Admin-managed localStorage collections
  seedOrders: AdminSeedOrder[];
  onUpdateSeedOrderStatus: (id: string, status: AdminUnifiedOrderStatus) => void;

  drivers: AdminDriver[];
  onDriversChange: (next: AdminDriver[]) => void;

  reviews: DriverReview[];
  onReviewsChange: (next: DriverReview[]) => void;

  designCatalog: DesignItem[];
  onDesignCatalogChange: (next: DesignItem[]) => void;

  designServices: DesignServicePackage[];
  onDesignServicesChange: (next: DesignServicePackage[]) => void;

  ebookCatalog: EbookItem[];
  onEbookCatalogChange: (next: EbookItem[]) => void;

  videoCatalog: VideoItem[];
  onVideoCatalogChange: (next: VideoItem[]) => void;

  videoServices: VideoServicePackage[];
  onVideoServicesChange: (next: VideoServicePackage[]) => void;

  defaultTariffs: RegionTariffTable;
  foodServiceFee: number;
  fareBidSteps: FareBidSteps;
  appCommissionPercent: number;
  onSaveDefaultTariffs: (
    table: RegionTariffTable,
    foodServiceFee: number,
    fareBidSteps: FareBidSteps,
    appCommissionPercent: number
  ) => void;
  onResetDefaultTariffs: () => void;

  driverApplications: DriverApplication[];
  onReviewDriverApplication: (
    appId: string,
    decision: 'disetujui' | 'ditolak',
    adminNote?: string
  ) => void;
  onDeleteDriverApplication?: (appId: string) => void;

  promos: AdminPromo[];
  onPromosChange: (next: AdminPromo[]) => void;
}

type UnifiedOrderRow = {
  id: string;
  source: 'seed' | 'ride' | 'food' | 'design';
  service: AdminOrderService;
  customerName: string;
  cityOrMeta: string;
  detail: string;
  amountLabel: string;
  numericAmount: number;
  paymentLabel: string;
  status: AdminUnifiedOrderStatus;
  createdAt: string;
  driverName?: string;
  notes?: string;
  buyerEmail?: string;
  digitalDelivery?: DigitalDeliveryRecord;
};

const ADMIN_TABS: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
  { id: 'ringkasan', label: 'Ringkasan', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'order', label: 'Order & Email', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'pembayaran', label: 'Pembayaran', icon: <CreditCard className="w-4 h-4" /> },
  { id: 'wallet', label: 'Dompet Driver', icon: <Wallet className="w-4 h-4" /> },
  { id: 'driver', label: 'Driver', icon: <Users className="w-4 h-4" /> },
  { id: 'pelanggan', label: 'Pelanggan', icon: <UserCheck className="w-4 h-4" /> },
  { id: 'rating', label: 'Rating & Ulasan', icon: <Star className="w-4 h-4" /> },
  { id: 'katalog', label: 'Katalog Backend', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'video', label: 'Produk Video', icon: <Film className="w-4 h-4" /> },
  { id: 'jasa_video', label: 'Jasa Video', icon: <Clapperboard className="w-4 h-4" /> },
  { id: 'tarif', label: 'Tarif & Potongan', icon: <SlidersHorizontal className="w-4 h-4" /> },
  { id: 'promo', label: 'Promo', icon: <Tag className="w-4 h-4" /> },
  { id: 'laporan', label: 'Laporan & CSV', icon: <FileBarChart2 className="w-4 h-4" /> },
  { id: 'admin_team', label: 'Tim Admin', icon: <ShieldCheck className="w-4 h-4" /> },
  { id: 'aktivitas', label: 'Audit Log', icon: <History className="w-4 h-4" /> },
];

function mapRideStatus(status: RideOrder['status']): AdminUnifiedOrderStatus {
  if (status === 'selesai') return 'selesai';
  if (status === 'dibatalkan') return 'dibatalkan';
  if (status === 'mencari') return 'baru';
  return 'diproses';
}

function mapFoodStatus(status: FoodOrder['status']): AdminUnifiedOrderStatus {
  if (status === 'selesai') return 'selesai';
  if (status === 'dibatalkan') return 'dibatalkan';
  if (status === 'diterima') return 'baru';
  return 'diproses';
}

function mapDesignStatus(status: DesignOrder['status']): AdminUnifiedOrderStatus {
  if (status === 'selesai') return 'selesai';
  if (status === 'dibatalkan') return 'dibatalkan';
  if (status === 'menunggu_konfirmasi') return 'baru';
  return 'diproses';
}

export function AdminDashboard({
  adminLoggedIn,
  adminName,
  onAdminLogin,
  onAdminLogout,
  adminAccounts,
  currentAdminId,
  onSelectActiveAdmin,
  onSaveAdminAccount,
  onDeleteAdminAccount,
  onResetAdminAccess,
  auditLogs,
  onLogAdminAction,
  onClearAuditLogs,
  currentUserProfile,
  rideOrders,
  foodOrders,
  designOrders,
  onUpdateRideOrderStatus,
  onUpdateFoodOrderStatus,
  onUpdateDesignOrderStatus,
  seedOrders,
  onUpdateSeedOrderStatus,
  drivers,
  onDriversChange,
  reviews,
  onReviewsChange,
  designCatalog,
  onDesignCatalogChange,
  designServices,
  onDesignServicesChange,
  ebookCatalog,
  onEbookCatalogChange,
  videoCatalog,
  onVideoCatalogChange,
  videoServices,
  onVideoServicesChange,
  defaultTariffs,
  foodServiceFee,
  fareBidSteps,
  appCommissionPercent,
  onSaveDefaultTariffs,
  onResetDefaultTariffs,
  driverApplications,
  onReviewDriverApplication,
  onDeleteDriverApplication,
  promos,
  onPromosChange,
  theme = 'dark',
  onToggleTheme,
}: AdminDashboardProps) {
  const [backendEnabled, setBackendEnabled] = useState<boolean>(() => isBackendConfigured());
  const activeAdminAccount = useMemo(
    () =>
      adminAccounts.find((a) => a.id === currentAdminId) ||
      adminAccounts.find((a) => a.isPrimarySuperAdmin) ||
      adminAccounts[0],
    [adminAccounts, currentAdminId]
  );
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggedAdminEmail, setLoggedAdminEmail] = useState('');
  const [loggedAdminRole, setLoggedAdminRole] = useState<ApiAdminSubRole | null>(null);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const activeAdminRole: AdminRole =
    loggedAdminRole === 'Super Admin'
      ? 'super_admin'
      : loggedAdminRole === 'Admin Support'
        ? 'operator'
        : 'admin';
  const isSuperAdmin =
    loggedAdminRole === 'Super Admin' ||
    loggedAdminEmail.toLowerCase() === 'alkencanistore@gmail.com';

  // Live Backend Admin State (when logged in with real backend JWT)
  const hasBackendJwt = adminLoggedIn && Boolean(getAuthToken());
  const [apiBusy, setApiBusy] = useState(false);
  const [apiOverview, setApiOverview] = useState<Record<string, number> | null>(null);
  const [apiUsers, setApiUsers] = useState<ApiUser[]>([]);
  const [apiAdminTeam, setApiAdminTeam] = useState<ApiAdminMember[]>([]);
  const [apiDrivers, setApiDrivers] = useState<ApiAdminDriver[]>([]);
  const [apiApplications, setApiApplications] = useState<ApiDriverApplication[]>([]);
  const [apiOrders, setApiOrders] = useState<ApiOrder[]>([]);
  const [apiTariffs, setApiTariffs] = useState<ApiTariff[]>([]);
  const [apiProducts, setApiProducts] = useState<ApiProduct[]>([]);
  const [apiPromos, setApiPromos] = useState<ApiPromo[]>([]);
  const [apiPayments, setApiPayments] = useState<ApiPayment[]>([]);
  const [apiAuditLogs, setApiAuditLogs] = useState<ApiAuditLog[]>([]);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'semua' | ApiPayment['status']>('semua');
  const [paymentRefDrafts, setPaymentRefDrafts] = useState<Record<string, string>>({});

  // Regional backend tariff editor state
  const [newTariffRegionCode, setNewTariffRegionCode] = useState('jakarta');
  const [newTariffRegionName, setNewTariffRegionName] = useState('Jakarta');
  const [newTariffService, setNewTariffService] = useState<'motor' | 'mobil' | 'kurir' | 'food'>('motor');
  const [newTariffBase, setNewTariffBase] = useState('6000');
  const [newTariffPerKm, setNewTariffPerKm] = useState('2800');
  const [newTariffMin, setNewTariffMin] = useState('10000');
  const [newTariffFee, setNewTariffFee] = useState('0');

  // Backend product creator/editor (supports Desain / Food / Kurir / Ebook / Video)
  const [apiProductForm, setApiProductForm] = useState<{
    id?: string;
    productType: ApiProduct['product_type'];
    category: string;
    title: string;
    description: string;
    price: string;
    stock: string;
    isActive: boolean;
  } | null>(null);

  // Reports & CSV export state
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [reportType, setReportType] = useState<'orders' | 'drivers' | 'payments'>('orders');
  const [reportSummary, setReportSummary] = useState<ApiReportSummary | null>(null);
  const [reportOrders, setReportOrders] = useState<ApiOrder[]>([]);
  const [reportDrivers, setReportDrivers] = useState<ApiAdminDriver[]>([]);
  const [reportPayments, setReportPayments] = useState<ApiPayment[]>([]);
  const [reportLoading, setReportLoading] = useState(false);

  // Additional backend helper states
  const [selectedApiOrderId, setSelectedApiOrderId] = useState<string | null>(null);
  const [apiPromoForm, setApiPromoForm] = useState<{
    id?: string;
    code: string;
    title: string;
    discountPercent: string;
    maxDiscount: string;
    minOrderAmount: string;
    serviceScope: ApiPromo['service_scope'];
    validUntil: string;
    maxQuota: string;
    isActive: boolean;
  } | null>(null);

  const [tab, setTab] = useState<AdminTab>('ringkasan');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Order filters & detail modal
  const [orderSearch, setOrderSearch] = useState('');
  const [orderServiceFilter, setOrderServiceFilter] = useState<'semua' | AdminOrderService>('semua');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'semua' | AdminUnifiedOrderStatus>('semua');
  const [digitalDeliveryOnlyFilter, setDigitalDeliveryOnlyFilter] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<UnifiedOrderRow | null>(null);

  // Driver filters & modal
  const [driverSubTab, setDriverSubTab] = useState<'daftar' | 'pendaftaran'>('daftar');
  const [driverSearch, setDriverSearch] = useState('');
  const [driverCityFilter, setDriverCityFilter] = useState('semua');
  const [driverStatusFilter, setDriverStatusFilter] = useState<'semua' | AdminDriverStatus>('semua');
  const [editingDriver, setEditingDriver] = useState<AdminDriver | null>(null);
  const [driverModalOpen, setDriverModalOpen] = useState(false);

  // Driver applications (simulasi verifikasi)
  const [appStatusFilter, setAppStatusFilter] = useState<'semua' | DriverApplicationStatus>('semua');
  const [appAdminNotes, setAppAdminNotes] = useState<Record<string, string>>({});
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    dataUrl: string;
    applicantName: string;
    fileName: string;
  } | null>(null);

  // Rating & review moderation state
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewServiceFilter, setReviewServiceFilter] = useState<'semua' | 'motor' | 'mobil' | 'kurir'>('semua');
  const [reviewVisFilter, setReviewVisFilter] = useState<'semua' | 'visible' | 'hidden'>('semua');
  const [editingReview, setEditingReview] = useState<DriverReview | null>(null);
  const [overrideDrafts, setOverrideDrafts] = useState<Record<string, string>>({});

  // Catalog modals
  const [editingDesign, setEditingDesign] = useState<DesignItem | null>(null);
  const [designModalOpen, setDesignModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<DesignServicePackage | null>(null);
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingEbook, setEditingEbook] = useState<EbookItem | null>(null);
  const [ebookModalOpen, setEbookModalOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<VideoItem | null>(null);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [editingVideoService, setEditingVideoService] = useState<VideoServicePackage | null>(null);
  const [videoServiceModalOpen, setVideoServiceModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<AdminPromo | null>(null);
  const [promoModalOpen, setPromoModalOpen] = useState(false);

  // Customer directory, Team Admin, & Audit Log states
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerDirectoryRow | null>(null);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<ApiAdminSubRole>('Admin Operasional');
  const [showNewAdminPassword, setShowNewAdminPassword] = useState(false);
  const [teamBusy, setTeamBusy] = useState(false);
  const [teamFormOpen, setTeamFormOpen] = useState(false);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [editingAdminAccount, setEditingAdminAccount] = useState<AdminAccount | null>(null);
  const [adminAccountModalOpen, setAdminAccountModalOpen] = useState(false);
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<'semua' | AdminAuditCategory>('semua');
  const [auditSearch, setAuditSearch] = useState('');

  // Tariff editor state
  const [draftTariffs, setDraftTariffs] = useState<RegionTariffTable>(defaultTariffs);
  const [draftFoodFee, setDraftFoodFee] = useState(String(foodServiceFee));
  const [draftFareStepMotor, setDraftFareStepMotor] = useState(String(fareBidSteps.motor));
  const [draftFareStepKurir, setDraftFareStepKurir] = useState(String(fareBidSteps.kurir));
  const [draftFareStepMobil, setDraftFareStepMobil] = useState(String(fareBidSteps.mobil));
  const [draftCommissionPercent, setDraftCommissionPercent] = useState(String(appCommissionPercent));
  const [fareStepError, setFareStepError] = useState<string | null>(null);
  const [commissionError, setCommissionError] = useState<string | null>(null);

  React.useEffect(() => {
    setDraftTariffs(defaultTariffs);
    setDraftFoodFee(String(foodServiceFee));
    setDraftFareStepMotor(String(fareBidSteps.motor));
    setDraftFareStepKurir(String(fareBidSteps.kurir));
    setDraftFareStepMobil(String(fareBidSteps.mobil));
    setDraftCommissionPercent(String(appCommissionPercent));
  }, [defaultTariffs, foodServiceFee, fareBidSteps, appCommissionPercent]);

  const pendingApplicationsCount = useMemo(
    () => apiApplications.filter((a) => a.status === 'menunggu').length,
    [apiApplications]
  );

  const filteredApplications = useMemo(
    () =>
      driverApplications.filter((app) =>
        appStatusFilter === 'semua' ? true : app.status === appStatusFilter
      ),
    [driverApplications, appStatusFilter]
  );

  // Reusable confirm delete dialog
  const [deleteTarget, setDeleteTarget] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  React.useEffect(() => {
    detectBackendAvailable().then(setBackendEnabled);
  }, []);

  const refreshBackendAdminData = React.useCallback(async () => {
    if (!adminLoggedIn || !getAuthToken()) return;
    setApiBusy(true);
    try {
      const [ov, us, team, dr, ap, or, tr, pr, pm, py, al] = await Promise.all([
        kamojekApi.adminOverview(),
        kamojekApi.adminUsers(),
        kamojekApi.adminTeam(),
        kamojekApi.adminDrivers(),
        kamojekApi.adminDriverApplications(),
        kamojekApi.adminOrders({ limit: 150 }),
        kamojekApi.adminTariffs(),
        kamojekApi.adminProducts(),
        kamojekApi.adminPromos(),
        kamojekApi.adminPayments(),
        kamojekApi.adminAuditLogs(undefined, 120),
      ]);
      setApiOverview(ov.overview);
      setApiUsers(us.users);
      setApiAdminTeam(team.admins);
      setApiDrivers(dr.drivers);
      setApiApplications(ap.applications);
      setApiOrders(or.orders);
      setApiTariffs(tr.tariffs);
      setApiProducts(pr.products);
      setApiPromos(pm.promos);
      setApiPayments(py.payments);
      setApiAuditLogs(al.logs);
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Gagal memuat data admin dari backend.');
    } finally {
      setApiBusy(false);
    }
  }, [adminLoggedIn]);

  const loadBackendReports = React.useCallback(async () => {
    if (!adminLoggedIn || !getAuthToken()) return;
    setReportLoading(true);
    try {
      const res = await kamojekApi.adminGetReports({
        from: reportFrom || undefined,
        to: reportTo || undefined,
        type: reportType,
      });
      setReportSummary(res.summary);
      setReportOrders(res.orders);
      setReportDrivers(res.drivers);
      setReportPayments(res.payments);
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Gagal memuat laporan.');
    } finally {
      setReportLoading(false);
    }
  }, [adminLoggedIn, reportFrom, reportTo, reportType]);

  React.useEffect(() => {
    if (adminLoggedIn && getAuthToken()) {
      void refreshBackendAdminData();
    }
  }, [adminLoggedIn, refreshBackendAdminData]);

  React.useEffect(() => {
    if (adminLoggedIn && getAuthToken() && tab === 'laporan') {
      void loadBackendReports();
    }
  }, [adminLoggedIn, tab, loadBackendReports]);

  // Unified order list (seed + real local user orders)
  const unifiedOrders = useMemo<UnifiedOrderRow[]>(() => {
    const fromRides: UnifiedOrderRow[] = rideOrders.map((r) => ({
      id: r.id,
      source: 'ride',
      service: r.vehicleId === 'kurir' ? 'kurir' : r.vehicleId === 'mobil' ? 'mobil' : 'motor',
      customerName: 'Pengguna Aplikasi',
      cityOrMeta: `${r.regionName || 'Indonesia'} · Order lokal`,
      detail: `${r.pickup.name} → ${r.destination.name}`,
      amountLabel: formatRupiah(r.fareOffered),
      numericAmount: r.fareOffered,
      paymentLabel: r.paymentMethod.toUpperCase(),
      status: mapRideStatus(r.status),
      createdAt: r.createdAt,
      driverName: r.driverName,
      notes: r.cancelReason,
    }));

    const fromFood: UnifiedOrderRow[] = foodOrders.map((f) => ({
      id: f.id,
      source: 'food',
      service: 'food',
      customerName: 'Pengguna Aplikasi',
      cityOrMeta: `${f.regionName} · Order lokal`,
      detail: `${f.restaurantName} · ${f.items.reduce((s, i) => s + i.quantity, 0)} item`,
      amountLabel: formatRupiah(f.total),
      numericAmount: f.total,
      paymentLabel: f.paymentMethod.toUpperCase(),
      status: mapFoodStatus(f.status),
      createdAt: f.createdAt,
      driverName: f.driverName,
      notes: f.note,
    }));

    const fromDesign: UnifiedOrderRow[] = designOrders.map((d) => ({
      id: d.id,
      source: 'design',
      service: d.kind,
      customerName: d.customerName,
      cityOrMeta: `${d.categoryLabel} · Order lokal`,
      detail: d.title,
      amountLabel: d.priceLabel,
      numericAmount: d.numericPrice || 0,
      paymentLabel:
        d.paymentStatus === 'paid_simulasi'
          ? 'QRIS (SIMULASI)'
          : d.paymentMethod === 'tunai'
            ? 'TUNAI (SIMULASI)'
            : 'SIMULASI',
      status: mapDesignStatus(d.status),
      createdAt: d.createdAt,
      notes: d.notes || (d.deadline ? `Deadline: ${d.deadline}` : ''),
      buyerEmail: d.buyerEmail,
      digitalDelivery: d.digitalDelivery,
    }));

    const fromSeed: UnifiedOrderRow[] = seedOrders.map((s) => ({
      id: s.id,
      source: 'seed',
      service: s.service,
      customerName: s.customerName,
      cityOrMeta: `${s.city} · Data contoh`,
      detail: s.routeOrItem,
      amountLabel: formatRupiah(s.amount),
      numericAmount: s.amount,
      paymentLabel: s.paymentMethod,
      status: s.status,
      createdAt: s.createdAt,
      driverName: s.driverName,
      notes: s.notes,
    }));

    return [...fromRides, ...fromFood, ...fromDesign, ...fromSeed].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [rideOrders, foodOrders, designOrders, seedOrders]);

  const digitalDeliveryStats = useMemo(() => {
    const withDelivery = designOrders.filter((d) => Boolean(d.digitalDelivery));
    const sentCount = withDelivery.filter(
      (d) => d.digitalDelivery?.status === 'terkirim_simulasi'
    ).length;
    const waitingCount = withDelivery.length - sentCount;
    const totalDownloads = withDelivery.reduce(
      (sum, d) => sum + (d.digitalDelivery?.downloadCount || 0),
      0
    );
    return {
      totalDigital: withDelivery.length,
      sentCount,
      waitingCount,
      totalDownloads,
    };
  }, [designOrders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return unifiedOrders.filter((o) => {
      if (digitalDeliveryOnlyFilter && !o.digitalDelivery) return false;
      if (orderServiceFilter !== 'semua' && o.service !== orderServiceFilter) return false;
      if (orderStatusFilter !== 'semua' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.detail.toLowerCase().includes(q) ||
        (o.buyerEmail && o.buyerEmail.toLowerCase().includes(q)) ||
        (o.digitalDelivery?.recipientEmail.toLowerCase().includes(q) ?? false) ||
        (o.digitalDelivery?.fileName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [
    unifiedOrders,
    orderSearch,
    orderServiceFilter,
    orderStatusFilter,
    digitalDeliveryOnlyFilter,
  ]);

  const driverCities = useMemo(() => {
    const set = new Set(drivers.map((d) => d.city));
    return ['semua', ...Array.from(set).sort()];
  }, [drivers]);

  const filteredDrivers = useMemo(() => {
    const q = driverSearch.trim().toLowerCase();
    return drivers.filter((d) => {
      if (driverCityFilter !== 'semua' && d.city !== driverCityFilter) return false;
      if (driverStatusFilter !== 'semua' && d.status !== driverStatusFilter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.plate.toLowerCase().includes(q) ||
        d.vehicle.toLowerCase().includes(q)
      );
    });
  }, [drivers, driverSearch, driverCityFilter, driverStatusFilter]);

  const filteredReviews = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    return [...reviews]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .filter((r) => {
        if (reviewServiceFilter !== 'semua' && r.service !== reviewServiceFilter) return false;
        if (reviewVisFilter === 'visible' && r.hidden) return false;
        if (reviewVisFilter === 'hidden' && !r.hidden) return false;
        if (!q) return true;
        return (
          r.driverName.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.orderId.toLowerCase().includes(q) ||
          r.comment.toLowerCase().includes(q) ||
          r.tags.some((t) => t.toLowerCase().includes(q))
        );
      });
  }, [reviews, reviewSearch, reviewServiceFilter, reviewVisFilter]);

  const ratingMetrics = useMemo(() => {
    const visibleCount = reviews.filter((r) => !r.hidden).length;
    const hiddenCount = reviews.filter((r) => r.hidden).length;
    const overrideCount = drivers.filter(
      (d) => typeof d.ratingOverride === 'number' && !Number.isNaN(d.ratingOverride)
    ).length;
    return {
      total: reviews.length,
      visibleCount,
      hiddenCount,
      overrideCount,
    };
  }, [reviews, drivers]);

  // Customer directory aggregation (sample defaults + live customer orders)
  const customerDirectory = useMemo<CustomerDirectoryRow[]>(() => {
    const map = new Map<string, CustomerDirectoryRow>();

    for (const sc of DEFAULT_SAMPLE_CUSTOMERS) {
      const k = sc.email.toLowerCase();
      map.set(k, {
        key: k,
        name: sc.name,
        email: sc.email,
        phone: sc.phone,
        city: sc.city,
        totalOrders: 0,
        totalSpend: 0,
        lastServiceLabel: 'Pelanggan contoh',
        sourceLabel: 'Data Contoh',
        notes: sc.notes,
        orders: [],
      });
    }

    if (currentUserProfile && (currentUserProfile.name || currentUserProfile.email)) {
      const k = (currentUserProfile.email || currentUserProfile.phone || 'pengguna-aktif')
        .trim()
        .toLowerCase();
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          name: currentUserProfile.name || 'Pengguna Aplikasi',
          email: currentUserProfile.email || '-',
          phone: currentUserProfile.phone || '-',
          city: currentUserProfile.city || 'Indonesia',
          totalOrders: 0,
          totalSpend: 0,
          lastServiceLabel: 'Akun Lokal Aplikasi',
          sourceLabel: 'Pengguna Lokal',
          notes: 'Profil pelanggan aktif di browser ini (simulasi).',
          orders: [],
        });
      }
    }

    const pushOrderToCustomer = (
      custName: string,
      email: string,
      phone: string,
      city: string,
      sourceLabel: string,
      row: UnifiedOrderRow
    ) => {
      const normName = custName.replace(/\s*\(Contoh\)$/i, '').trim().toLowerCase();
      let matchedKey: string | undefined;
      for (const [k, existing] of map.entries()) {
        const existingNorm = existing.name.replace(/\s*\(Contoh\)$/i, '').trim().toLowerCase();
        if (
          (email && existing.email.toLowerCase() === email.toLowerCase()) ||
          (normName && existingNorm === normName)
        ) {
          matchedKey = k;
          break;
        }
      }
      const key =
        matchedKey || (email ? email.toLowerCase() : `cust-${normName || 'guest'}`);
      const existing = map.get(key) || {
        key,
        name: custName || 'Pelanggan KamOjek',
        email: email || '-',
        phone: phone || '-',
        city: city || 'Indonesia',
        totalOrders: 0,
        totalSpend: 0,
        lastServiceLabel: ADMIN_SERVICE_LABELS[row.service],
        sourceLabel,
        orders: [],
      };

      const validSpend = row.status !== 'dibatalkan' ? row.numericAmount : 0;
      const nextOrders = [
        {
          id: row.id,
          serviceLabel: ADMIN_SERVICE_LABELS[row.service],
          detail: row.detail,
          amountLabel: row.amountLabel,
          statusLabel: ADMIN_ORDER_STATUS_META[row.status].label,
          createdAt: row.createdAt,
          digitalDelivery: row.digitalDelivery,
        },
        ...existing.orders,
      ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      map.set(key, {
        ...existing,
        email: existing.email !== '-' ? existing.email : email || '-',
        phone: existing.phone !== '-' ? existing.phone : phone || '-',
        totalOrders: existing.totalOrders + 1,
        totalSpend: existing.totalSpend + validSpend,
        lastOrderAt: nextOrders[0]?.createdAt || existing.lastOrderAt,
        lastServiceLabel: nextOrders[0]?.serviceLabel || existing.lastServiceLabel,
        orders: nextOrders,
      });
    };

    for (const o of unifiedOrders) {
      const designMatch = o.source === 'design' ? designOrders.find((d) => d.id === o.id) : undefined;
      const custEmail =
        o.digitalDelivery?.recipientEmail ||
        o.buyerEmail ||
        (o.source === 'ride' || o.source === 'food' ? currentUserProfile?.email || '' : '');
      const custPhone =
        designMatch?.contact ||
        (o.source === 'ride' || o.source === 'food' ? currentUserProfile?.phone || '' : '');
      const custName =
        (o.source === 'ride' || o.source === 'food') && currentUserProfile?.name
          ? currentUserProfile.name
          : o.customerName;
      pushOrderToCustomer(
        custName,
        custEmail,
        custPhone,
        o.cityOrMeta.split('·')[0].trim(),
        o.source === 'seed' ? 'Data Contoh' : 'Pelanggan Lokal',
        o
      );
    }

    return Array.from(map.values()).sort((a, b) => b.totalSpend - a.totalSpend);
  }, [unifiedOrders, designOrders, currentUserProfile]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customerDirectory;
    return customerDirectory.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
    );
  }, [customerDirectory, customerSearch]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (auditCategoryFilter !== 'semua' && entry.category !== auditCategoryFilter) return false;
      if (!q) return true;
      return (
        entry.actorName.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.detail.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditCategoryFilter, auditSearch]);

  const serviceBreakdown = useMemo(() => {
    const totals = new Map<AdminOrderService, { count: number; revenue: number }>();
    for (const svc of Object.keys(ADMIN_SERVICE_LABELS) as AdminOrderService[]) {
      totals.set(svc, { count: 0, revenue: 0 });
    }
    for (const o of unifiedOrders) {
      if (o.status === 'dibatalkan') continue;
      const cur = totals.get(o.service) || { count: 0, revenue: 0 };
      totals.set(o.service, {
        count: cur.count + 1,
        revenue: cur.revenue + o.numericAmount,
      });
    }
    const list = Array.from(totals.entries())
      .map(([service, stats]) => ({
        service,
        label: ADMIN_SERVICE_LABELS[service],
        count: stats.count,
        revenue: stats.revenue,
      }))
      .sort((a, b) => b.revenue - a.revenue);
    const maxRevenue = Math.max(1, ...list.map((i) => i.revenue));
    return { list, maxRevenue };
  }, [unifiedOrders]);

  // Dashboard metrics (simulation)
  const metrics = useMemo(() => {
    const activeOrders = unifiedOrders.filter(
      (o) => o.status === 'baru' || o.status === 'diproses'
    ).length;
    const onlineDrivers = drivers.filter((d) => d.status === 'online').length;
    const simulatedRevenue = unifiedOrders
      .filter((o) => o.status !== 'dibatalkan')
      .reduce((sum, o) => sum + o.numericAmount, 0);
    const activeProducts =
      designCatalog.filter((d) => d.active !== false).length +
      ebookCatalog.filter((e) => e.active !== false).length +
      videoCatalog.filter((v) => v.active !== false).length;
    const outOfStockCount =
      designCatalog.filter((d) => d.stock === 0).length +
      ebookCatalog.filter((e) => e.stock === 0).length +
      videoCatalog.filter((v) => v.stock === 0).length;
    const activePromos = promos.filter((p) => p.active).length;
    const activeAdmins = apiAdminTeam.filter((a) => a.is_active).length;

    return {
      totalOrders: unifiedOrders.length,
      activeOrders,
      onlineDrivers,
      simulatedRevenue,
      activeProducts,
      outOfStockCount,
      activePromos,
      activeAdmins,
    };
  }, [unifiedOrders, drivers, designCatalog, ebookCatalog, videoCatalog, promos, apiAdminTeam]);

  const handleChangeOrderStatus = (row: UnifiedOrderRow, nextStatus: AdminUnifiedOrderStatus) => {
    if (row.source === 'seed') {
      onUpdateSeedOrderStatus(row.id, nextStatus);
    } else if (row.source === 'ride') {
      onUpdateRideOrderStatus(row.id, nextStatus);
    } else if (row.source === 'food') {
      onUpdateFoodOrderStatus(row.id, nextStatus);
    } else {
      onUpdateDesignOrderStatus(row.id, nextStatus);
    }
    setSelectedOrder((prev) => (prev && prev.id === row.id ? { ...prev, status: nextStatus } : prev));
    onLogAdminAction(
      'order',
      `Ubah status order ${row.id}`,
      `${ADMIN_SERVICE_LABELS[row.service]} -> ${ADMIN_ORDER_STATUS_META[nextStatus].label}`
    );
    flashNotice(`Status ${row.id} diubah menjadi ${ADMIN_ORDER_STATUS_META[nextStatus].label}.`);
  };

  const handleUpdateTariffField = (
    vid: VehicleId,
    field: keyof VehicleTariff,
    raw: string
  ) => {
    const num = Math.max(0, parseInt(raw.replace(/\D/g, ''), 10) || 0);
    setDraftTariffs((prev) => ({
      ...prev,
      [vid]: { ...prev[vid], [field]: num },
    }));
  };

  const handleBackendAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const trimmedEmail = loginEmail.trim().toLowerCase();
    if (!trimmedEmail || !loginPassword) {
      setLoginError('Masukkan email dan kata sandi admin.');
      return;
    }
    setLoginBusy(true);
    try {
      const available = await detectBackendAvailable();
      setBackendEnabled(available);
      if (!available) {
        setLoginError(
          'Server backend KamOjek belum aktif/terjangkau. Login Admin wajib terhubung ke backend asli.'
        );
        return;
      }
      const res = await kamojekApi.adminLogin(trimmedEmail, loginPassword);
      setAuthToken(res.token);
      setLoggedAdminEmail(res.user.email);
      setLoggedAdminRole(res.user.admin_role);
      setLoginPassword('');
      onAdminLogin(res.user.full_name || res.user.email || 'Admin KamOjek');
    } catch (err) {
      setAuthToken(null);
      setLoginError(
        err instanceof Error ? err.message : 'Login gagal. Periksa email, kata sandi, dan server backend.'
      );
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdminLogout = () => {
    setAuthToken(null);
    setLoggedAdminRole(null);
    setLoggedAdminEmail('');
    onAdminLogout();
  };

  const handleCreateAdminMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeamError(null);
    if (newAdminPassword.length < 8) {
      setTeamError('Kata sandi minimal 8 karakter.');
      return;
    }
    setTeamBusy(true);
    try {
      await kamojekApi.createAdminMember({
        fullName: newAdminName.trim(),
        email: newAdminEmail.trim().toLowerCase(),
        password: newAdminPassword,
        adminRole: newAdminRole,
      });
      setNewAdminName('');
      setNewAdminEmail('');
      setNewAdminPassword('');
      setTeamFormOpen(false);
      await refreshBackendAdminData();
      flashNotice('Admin baru tersimpan di database dan dapat login.');
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Gagal menyimpan admin.');
    } finally {
      setTeamBusy(false);
    }
  };

  const handleUpdateAdminMember = async (
    admin: ApiAdminMember,
    patch: { adminRole?: ApiAdminSubRole; isActive?: boolean }
  ) => {
    setTeamBusy(true);
    try {
      await kamojekApi.updateAdminMember(admin.id, patch);
      await refreshBackendAdminData();
      flashNotice(`Akun admin ${admin.full_name} diperbarui.`);
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Gagal memperbarui akun admin.');
    } finally {
      setTeamBusy(false);
    }
  };

  const handleDeleteAdminMember = async (admin: ApiAdminMember) => {
    setTeamBusy(true);
    try {
      await kamojekApi.deleteAdminMember(admin.id);
      await refreshBackendAdminData();
      flashNotice(`Akun admin ${admin.full_name} dihapus.`);
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Gagal menghapus akun admin.');
    } finally {
      setTeamBusy(false);
    }
  };

  // SEPARATE DEDICATED ADMIN LOGIN SCREEN (/admin) — backend email + password only, zero password hints or bypass
  if (!adminLoggedIn || !getAuthToken()) {
    return (
      <div className="fixed inset-0 z-[1100] bg-[#111111] text-white flex flex-col items-center justify-center p-5 overflow-y-auto animate-fade-in">
        <div className="w-full max-w-[440px] space-y-5">
          <div className="flex items-center justify-between gap-2">
            <KamOjekLogo size="sm" />
            <div className="flex items-center gap-2">
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={theme === 'dark' ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
                  className="min-h-[40px] px-3 rounded-xl bg-[#1F1F1F] hover:bg-[#2B2B2B] border border-white/10 text-xs font-bold text-white flex items-center gap-1.5"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-[#E51E2B]" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#E51E2B]" />
                  )}
                  <span>{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
                </button>
              )}
            </div>
          </div>

          <form
            onSubmit={handleBackendAdminSubmit}
            className="rounded-3xl bg-[#1A1A1A] border border-white/10 p-6 space-y-5"
          >
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#FF6B74]">
                Portal Web Admin · Rute Terpisah (/admin)
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white">
                Login Admin KamOjek
              </h1>
              <p className="text-xs text-white/60 leading-relaxed">
                Masuk menggunakan email dan kata sandi akun <strong className="text-white">Admin</strong> yang terdaftar di server backend.
              </p>
            </div>

            {!backendEnabled && (
              <div className="rounded-2xl bg-[#2A1E14] border border-amber-500/40 p-3 text-xs text-amber-200 leading-relaxed">
                Backend API belum terdeteksi di origin ini. Pastikan server Node/Express aktif dan variabel <code className="font-mono text-white">ADMIN_EMAIL</code> &amp; <code className="font-mono text-white">ADMIN_PASSWORD</code> terisi di server.
              </div>
            )}

            {loginError && (
              <div className="rounded-2xl bg-[#2A1719] border border-[#E51E2B]/50 p-3.5 flex items-start gap-2.5 text-xs text-[#FCA5A5] leading-relaxed">
                <ShieldAlert className="w-4 h-4 text-[#E51E2B] shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label htmlFor="adm-login-email" className="block text-xs font-semibold text-white/75 mb-1">
                  Email admin
                </label>
                <input
                  id="adm-login-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="admin@domain-anda.com"
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#262626] border border-white/[0.08] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#E51E2B]"
                />
              </div>
              <div>
                <label htmlFor="adm-login-password" className="block text-xs font-semibold text-white/75 mb-1">
                  Kata sandi admin
                </label>
                <div className="relative">
                  <input
                    id="adm-login-password"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full min-h-[46px] px-4 pr-12 rounded-xl bg-[#262626] border border-white/[0.08] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#E51E2B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((visible) => !visible)}
                    aria-label={showLoginPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="absolute inset-y-0 right-2 px-2 text-white/60 hover:text-white"
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full min-h-[52px] rounded-2xl bg-[#E51E2B] hover:bg-[#C81823] disabled:opacity-60 text-sm font-extrabold text-white transition-colors active:scale-[0.99]"
            >
              {loginBusy ? 'Memverifikasi Kredensial...' : 'Masuk ke Panel Admin'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeTabLabel = ADMIN_TABS.find((t) => t.id === tab)?.label || 'Ringkasan';
  const activeRoleMeta = ADMIN_ROLE_META[activeAdminRole];

  return (
    <div className="fixed inset-0 z-[1100] bg-[#121212] text-white flex overflow-hidden animate-fade-in">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden lg:flex w-[256px] shrink-0 bg-[#181818] border-r border-white/[0.08] flex-col justify-between">
        <div className="min-h-0 flex flex-col flex-1">
          <div className="px-5 py-4 border-b border-white/[0.07] shrink-0">
            <KamOjekLogo size="sm" />
            <div className="text-[11px] font-medium text-white/50 mt-2">
              Ruang Admin KamOjek
            </div>
          </div>

          <nav className="p-3 space-y-1 overflow-y-auto flex-1" aria-label="Menu Admin">
            {ADMIN_TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`w-full min-h-[40px] px-3.5 rounded-xl flex items-center gap-3 text-xs sm:text-sm font-semibold transition-colors text-left ${
                    active
                      ? 'bg-[#E51E2B] text-white'
                      : 'text-white/75 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  {t.icon}
                  <span className="truncate flex-1">{t.label}</span>
                  {t.id === 'driver' && pendingApplicationsCount > 0 && (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-md text-[10px] font-extrabold flex items-center justify-center tabular-nums ${
                        active ? 'bg-white text-[#E51E2B]' : 'bg-[#F59E0B]/20 text-amber-300'
                      }`}
                    >
                      {pendingApplicationsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/[0.07] space-y-2.5 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-white truncate">
                {adminName || activeAdminAccount?.name}
              </span>
              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${activeRoleMeta.badgeClass}`}>
                Admin Backend
              </span>
            </div>
            <div className="text-[11px] text-white/50 truncate">
              {loggedAdminEmail || activeAdminAccount?.email || 'Terverifikasi JWT'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleAdminLogout}
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#2F1A1C] hover:bg-[#3D2225] text-xs font-bold text-[#FCA5A5] flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar Admin</span>
          </button>
        </div>
      </aside>

      {/* MOBILE DRAWER NAV */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-[1150] flex lg:hidden animate-fade-in">
          <div
            className="fixed inset-0 bg-black/65"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[min(270px,82vw)] h-full bg-[#181818] border-r border-white/10 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between px-4 py-4 border-b border-white/[0.08]">
                <KamOjekLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Tutup menu"
                  className="w-9 h-9 rounded-full bg-[#2A2A2A] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="p-3 space-y-1">
                {ADMIN_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTab(t.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold text-left ${
                      tab === t.id
                        ? 'bg-[#E51E2B] text-white'
                        : 'text-white/80 hover:bg-white/[0.06]'
                    }`}
                  >
                    {t.icon}
                    <span className="flex-1 truncate">{t.label}</span>
                    {t.id === 'driver' && pendingApplicationsCount > 0 && (
                      <span
                        className={`min-w-[20px] h-5 px-1.5 rounded-md text-[10px] font-extrabold flex items-center justify-center tabular-nums ${
                          tab === t.id ? 'bg-white text-[#E51E2B]' : 'bg-[#F59E0B]/20 text-amber-300'
                        }`}
                      >
                        {pendingApplicationsCount}
                      </span>
                    )}
                  </button>
                ))}
              </nav>
            </div>
            <div className="p-4 border-t border-white/[0.08] space-y-2.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-white truncate">
                    {activeAdminAccount?.name || adminName}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${activeRoleMeta.badgeClass}`}>
                    {activeRoleMeta.label}
                  </span>
                </div>
                <div className="text-[11px] text-white/50 truncate">
                  {activeAdminAccount?.email || 'simulasi@kamojek.contoh'}
                </div>
              </div>
              <button
                type="button"
                onClick={handleAdminLogout}
                className="w-full min-h-[44px] rounded-xl bg-[#2F1A1C] text-xs font-bold text-[#FCA5A5]"
              >
                Keluar Admin
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* MAIN WORKSPACE */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* TOP HEADER */}
        <header className="shrink-0 h-14 px-4 lg:px-6 bg-[#161616] border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu Admin"
              className="lg:hidden w-10 h-10 -ml-1 rounded-xl bg-[#242424] flex items-center justify-center text-white shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 truncate text-sm sm:text-base font-extrabold text-white">
              <span className="text-white/50 font-semibold">Admin / </span>
              <span>{activeTabLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasBackendJwt && (
              <button
                type="button"
                onClick={() => void refreshBackendAdminData()}
                disabled={apiBusy}
                className="min-h-[38px] px-3 rounded-xl bg-[#242424] hover:bg-[#303030] border border-white/10 text-xs font-bold text-white whitespace-nowrap flex items-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${apiBusy ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Segarkan</span>
              </button>
            )}
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
                className="min-h-[38px] px-3 rounded-xl bg-[#242424] hover:bg-[#303030] border border-white/10 text-xs font-bold text-white whitespace-nowrap flex items-center gap-1.5"
              >
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-[#E51E2B]" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-[#E51E2B]" />
                )}
                <span className="hidden sm:inline">
                  {theme === 'dark' ? 'Terang' : 'Gelap'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleAdminLogout}
              className="min-h-[38px] px-3 rounded-xl bg-[#2F1A1C] hover:bg-[#3D2225] text-xs font-bold text-[#FCA5A5] whitespace-nowrap flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        {/* MOBILE QUICK TAB STRIP */}
        <div className="lg:hidden shrink-0 px-3 py-2 bg-[#141414] border-b border-white/[0.06] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {ADMIN_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-[#E51E2B] text-white'
                  : 'bg-[#1F1F1F] text-white/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* SUCCESS TOAST INSIDE ADMIN */}
        {notice && (
          <div className="fixed bottom-5 right-5 z-[1300] max-w-[340px] rounded-2xl bg-[#232323] border border-emerald-500/40 px-4 py-3 shadow-2xl flex items-center gap-2.5 text-xs font-semibold text-white animate-toast-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* SCROLLABLE BODY */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <div className="max-w-6xl mx-auto space-y-5">
            {/* GLOBAL BACKEND STATUS BANNER */}
            <div className="rounded-2xl bg-[#1A1A1A] border border-emerald-500/25 p-3.5 flex items-start gap-2.5 text-xs text-white/75 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <p>
                <strong className="text-white">Panel Admin Terhubung Backend Asli (JWT Peran Admin).</strong> Semua aksi verifikasi driver, suspend akun, status order, tarif, promo, produk, pembayaran, dan laporan ekspor CSV divalidasi backend dan tercatat di Audit Log.
              </p>
            </div>

            {/* 1. RINGKASAN */}
            {tab === 'ringkasan' && (
              <div className="space-y-5">
                {apiOverview && (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {[
                      {
                        label: 'Pendapatan Dibayar (Backend)',
                        value: formatRupiah(apiOverview.revenuePaid || 0),
                        sub: `${apiOverview.totalOrders || 0} order (${apiOverview.activeOrders || 0} aktif)`,
                      },
                      {
                        label: 'Mitra Driver / Kurir',
                        value: `${apiOverview.onlineDrivers || 0} online / ${apiOverview.totalDrivers || 0}`,
                        sub: `${apiOverview.pendingApplications || 0} pendaftar menunggu`,
                      },
                      {
                        label: 'Total Pengguna Terdaftar',
                        value: String(apiOverview.totalUsers || 0),
                        sub: `${apiOverview.completedOrders || 0} order selesai`,
                      },
                      {
                        label: 'Pembayaran & Audit Log',
                        value: `${apiPayments.filter((p) => p.status === 'menunggu').length} menunggu`,
                        sub: `${apiAuditLogs.length} catatan audit backend`,
                      },
                    ].map((card) => (
                      <div
                        key={card.label}
                        className="rounded-2xl bg-[#1A1A1A] border border-emerald-500/20 p-4 space-y-1"
                      >
                        <div className="text-xs text-emerald-300/80 truncate">{card.label}</div>
                        <div className="text-lg sm:text-xl font-extrabold text-white tabular-nums truncate">
                          {card.value}
                        </div>
                        <div className="text-[11px] text-white/50 truncate tabular-nums">{card.sub}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {[
                    {
                      label: 'Pendapatan Simulasi Lokal',
                      value: formatRupiah(metrics.simulatedRevenue),
                      sub: `${metrics.totalOrders} order (${metrics.activeOrders} aktif)`,
                    },
                    {
                      label: 'Driver & Pendaftar Lokal',
                      value: `${metrics.onlineDrivers} / ${drivers.length}`,
                      sub: `${pendingApplicationsCount} pendaftar menunggu`,
                    },
                    {
                      label: 'Pelanggan Tercatat',
                      value: String(customerDirectory.length),
                      sub: 'Riwayat transaksi',
                    },
                    {
                      label: 'Katalog Digital Aktif',
                      value: String(apiProducts.length || metrics.activeProducts),
                      sub: `${apiPromos.length || metrics.activePromos} promo · komisi ${appCommissionPercent}%`,
                    },
                  ].map((card) => (
                    <div
                      key={card.label}
                      className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4 space-y-1"
                    >
                      <div className="text-xs text-white/55 truncate">{card.label}</div>
                      <div className="text-lg sm:text-xl font-extrabold text-white tabular-nums truncate">
                        {card.value}
                      </div>
                      <div className="text-[11px] text-white/45 truncate tabular-nums">{card.sub}</div>
                    </div>
                  ))}
                </div>

                {/* Revenue & Order breakdown per service */}
                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-extrabold text-white">
                        Ringkasan Pendapatan &amp; Order per Layanan (Simulasi)
                      </h2>
                      <p className="text-[11px] text-white/50">
                        Menghitung order berstatus non-dibatalkan dari seluruh layanan KamOjek.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('order')}
                      className="text-xs font-bold text-[#FF6B74] hover:underline"
                    >
                      Kelola order →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {serviceBreakdown.list.map((row) => {
                      const pct = Math.max(4, Math.round((row.revenue / serviceBreakdown.maxRevenue) * 100));
                      return (
                        <div
                          key={row.service}
                          className="rounded-xl bg-[#222222] border border-white/[0.06] p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-white truncate">{row.label}</span>
                            <span className="text-white/55 tabular-nums shrink-0">{row.count} order</span>
                          </div>
                          <div className="text-sm font-extrabold text-emerald-400 tabular-nums">
                            {formatRupiah(row.revenue)}
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#E51E2B]"
                              style={{ width: row.revenue > 0 ? `${pct}%` : '0%' }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden">
                    <div className="px-4 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-2">
                      <h2 className="text-sm font-extrabold text-white">Order terbaru (data contoh &amp; lokal)</h2>
                      <button
                        type="button"
                        onClick={() => setTab('order')}
                        className="text-xs font-bold text-[#FF6B74] hover:underline whitespace-nowrap"
                      >
                        Lihat semua
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-white/50 border-b border-white/[0.06]">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Kode</th>
                            <th className="py-2.5 px-4 font-semibold">Layanan</th>
                            <th className="py-2.5 px-4 font-semibold">Pelanggan / Detail</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Nominal</th>
                            <th className="py-2.5 px-4 font-semibold">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {unifiedOrders.slice(0, 6).map((o) => (
                            <tr
                              key={`${o.source}-${o.id}`}
                              onClick={() => setSelectedOrder(o)}
                              className="hover:bg-white/[0.03] cursor-pointer"
                            >
                              <td className="py-3 px-4 font-mono tabular-nums text-white whitespace-nowrap">{o.id}</td>
                              <td className="py-3 px-4 text-white/80 whitespace-nowrap">{ADMIN_SERVICE_LABELS[o.service]}</td>
                              <td className="py-3 px-4 min-w-[160px]">
                                <div className="font-semibold text-white truncate max-w-[220px]">{o.customerName}</div>
                                <div className="text-white/50 truncate max-w-[220px]">{o.detail}</div>
                              </td>
                              <td className="py-3 px-4 text-right font-bold tabular-nums text-white whitespace-nowrap">{o.amountLabel}</td>
                              <td className={`py-3 px-4 font-bold whitespace-nowrap ${ADMIN_ORDER_STATUS_META[o.status].className}`}>
                                {ADMIN_ORDER_STATUS_META[o.status].label}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="lg:col-span-5 rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden flex flex-col">
                    <div className="px-4 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-2">
                      <h2 className="text-sm font-extrabold text-white">Riwayat Aktivitas Admin</h2>
                      <button
                        type="button"
                        onClick={() => setTab('aktivitas')}
                        className="text-xs font-bold text-[#FF6B74] hover:underline whitespace-nowrap"
                      >
                        Lihat log ({auditLogs.length})
                      </button>
                    </div>
                    <div className="divide-y divide-white/[0.06] flex-1">
                      {auditLogs.slice(0, 5).map((log) => (
                        <div key={log.id} className="px-4 py-3 space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white truncate">{log.action}</span>
                            <span className="text-[10px] text-white/45 tabular-nums shrink-0">
                              {formatShortDate(log.timestamp)}
                            </span>
                          </div>
                          <div className="text-[11px] text-white/60 truncate">{log.detail}</div>
                          <div className="text-[10px] text-white/45">
                            Oleh: <strong className="text-white/75">{log.actorName}</strong> ·{' '}
                            {ADMIN_AUDIT_CATEGORY_LABELS[log.category]}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. ORDER */}
            {tab === 'order' && (
              <div className="space-y-4">
                {hasBackendJwt && (
                  <div className="rounded-2xl bg-[#1A1A1A] border border-emerald-500/25 overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-extrabold text-white">
                          Order Semua Layanan (Backend Live · {apiOrders.length})
                        </h2>
                        <p className="text-[11px] text-white/55">
                          Motor, Mobil, Kurir, Food, Desain &amp; Produk. Ubah status langsung tersimpan di database &amp; audit log.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void refreshBackendAdminData()}
                        className="min-h-[34px] px-3 rounded-lg bg-[#262626] hover:bg-[#333333] text-xs font-bold text-white flex items-center gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${apiBusy ? 'animate-spin' : ''}`} />
                        <span>Muat Ulang</span>
                      </button>
                    </div>
                    {apiOrders.length === 0 ? (
                      <div className="p-6 text-center text-xs text-white/55">
                        Belum ada order tercatat di backend saat ini.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="text-white/50 border-b border-white/[0.06]">
                            <tr>
                              <th className="py-2.5 px-4 font-semibold">Kode / Waktu</th>
                              <th className="py-2.5 px-4 font-semibold">Layanan</th>
                              <th className="py-2.5 px-4 font-semibold">Rute / Detail</th>
                              <th className="py-2.5 px-4 font-semibold text-right">Total</th>
                              <th className="py-2.5 px-4 font-semibold">Status Backend</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.05]">
                            {apiOrders
                              .filter((o) => {
                                const q = orderSearch.trim().toLowerCase();
                                if (orderServiceFilter !== 'semua' && o.service_type !== orderServiceFilter) return false;
                                if (!q) return true;
                                return (
                                  o.order_code.toLowerCase().includes(q) ||
                                  (o.pickup_name || '').toLowerCase().includes(q) ||
                                  (o.destination_name || '').toLowerCase().includes(q) ||
                                  (o.notes || '').toLowerCase().includes(q)
                                );
                              })
                              .map((o) => (
                                <React.Fragment key={o.id}>
                                  <tr
                                    onClick={() =>
                                      setSelectedApiOrderId((prev) => (prev === o.id ? null : o.id))
                                    }
                                    className="hover:bg-white/[0.03] cursor-pointer"
                                  >
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <div className="font-mono font-bold text-white">{o.order_code}</div>
                                      <div className="text-[11px] text-white/45 tabular-nums">
                                        {formatShortDate(o.created_at)}
                                      </div>
                                    </td>
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <span className="px-2 py-0.5 rounded bg-white/[0.07] font-bold uppercase text-[10px] text-white">
                                        {o.service_type}
                                      </span>
                                      <div className="text-[11px] text-white/50 mt-0.5 uppercase">
                                        {o.payment_method}
                                      </div>
                                    </td>
                                    <td className="py-3 px-4 min-w-[200px]">
                                      <div className="text-white font-semibold truncate max-w-[280px]">
                                        {o.pickup_name || o.destination_name
                                          ? `${o.pickup_name || '-'} → ${o.destination_name || '-'}`
                                          : o.notes || `Order ${o.service_type}`}
                                      </div>
                                      <div className="text-[11px] text-white/50 truncate max-w-[280px]">
                                        Jarak: {Number(o.distance_km || 0).toFixed(1)} km · Customer: {o.customer_id.slice(0, 8)}
                                      </div>
                                    </td>
                                    <td className="py-3 px-4 text-right font-extrabold tabular-nums text-emerald-400 whitespace-nowrap">
                                      {formatRupiah(o.total_amount)}
                                    </td>
                                    <td className="py-3 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                      <select
                                        aria-label={`Status order backend ${o.order_code}`}
                                        value={o.status}
                                        onChange={async (e) => {
                                          const nextStatus = e.target.value as ApiOrder['status'];
                                          try {
                                            await kamojekApi.updateOrderStatus(o.id, nextStatus, 'Diubah via Web Admin');
                                            flashNotice(`Order ${o.order_code} diubah ke ${nextStatus}.`);
                                            void refreshBackendAdminData();
                                          } catch (err) {
                                            flashNotice(err instanceof Error ? err.message : 'Gagal memperbarui status order.');
                                          }
                                        }}
                                        className="min-h-[34px] px-2.5 rounded-lg bg-[#242424] border border-white/10 text-xs font-bold text-white focus:outline-none focus:border-[#E51E2B]"
                                      >
                                        <option value="baru" className="bg-[#1A1A1A]">Baru</option>
                                        <option value="diterima" className="bg-[#1A1A1A]">Diterima</option>
                                        <option value="menuju_jemput" className="bg-[#1A1A1A]">Menuju Jemput</option>
                                        <option value="berjalan" className="bg-[#1A1A1A]">Berjalan</option>
                                        <option value="selesai" className="bg-[#1A1A1A]">Selesai</option>
                                        <option value="dibatalkan" className="bg-[#1A1A1A]">Dibatalkan</option>
                                      </select>
                                    </td>
                                  </tr>
                                  {selectedApiOrderId === o.id && (
                                    <tr className="bg-[#141414]">
                                      <td colSpan={5} className="px-4 py-3 text-[11px] text-white/75 space-y-1">
                                        <div>
                                          <strong className="text-white">Detail Backend:</strong> ID {o.id} · Jemput: {o.pickup_address || '-'} · Tujuan: {o.destination_address || '-'}
                                        </div>
                                        <div className="tabular-nums">
                                          Subtotal: {formatRupiah(o.subtotal_amount)} · Biaya layanan: {formatRupiah(o.service_fee)} · Diskon: -{formatRupiah(o.discount_amount)} · <strong className="text-emerald-400">Total: {formatRupiah(o.total_amount)}</strong>
                                        </div>
                                        {o.notes && <div>Catatan: {o.notes}</div>}
                                      </td>
                                    </tr>
                                  )}
                                </React.Fragment>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* Digital Email Delivery Summary Card */}
                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.08] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                      <Mail className="w-4 h-4 text-[#E51E2B]" />
                      <span>Riwayat Pengiriman File Email Digital (Simulasi)</span>
                    </div>
                    <p className="text-[11px] text-white/60 leading-relaxed">
                      Tercatat <strong className="text-emerald-400 tabular-nums">{digitalDeliveryStats.sentCount}</strong> terkirim (simulasi),{' '}
                      <strong className="text-amber-300 tabular-nums">{digitalDeliveryStats.waitingCount}</strong> menunggu bayar, dan{' '}
                      <strong className="text-white tabular-nums">{digitalDeliveryStats.totalDownloads}x</strong> unduh simulasi. Hook backend email siap (tanpa secret).
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl bg-[#242424] border border-white/[0.08] p-1 gap-1 shrink-0 self-start lg:self-auto">
                    <button
                      type="button"
                      onClick={() => setDigitalDeliveryOnlyFilter(false)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors ${
                        !digitalDeliveryOnlyFilter
                          ? 'bg-[#E51E2B] text-white'
                          : 'text-white/70 hover:text-white'
                      }`}
                    >
                      Semua Order ({unifiedOrders.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDigitalDeliveryOnlyFilter(true)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
                        digitalDeliveryOnlyFilter
                          ? 'bg-[#E51E2B] text-white'
                          : 'text-white/70 hover:text-white'
                      }`}
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Kirim File ({digitalDeliveryStats.totalDigital})</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="relative sm:col-span-1">
                    <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Cari kode / nama / email / file..."
                      className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-[#1F1F1F] border border-white/[0.08] text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-[#E51E2B]"
                    />
                  </div>
                  <select
                    value={orderServiceFilter}
                    onChange={(e) => setOrderServiceFilter(e.target.value as 'semua' | AdminOrderService)}
                    className="min-h-[42px] px-3 rounded-xl bg-[#1F1F1F] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-[#E51E2B]"
                  >
                    <option value="semua" className="bg-[#1A1A1A]">Semua layanan</option>
                    {(Object.keys(ADMIN_SERVICE_LABELS) as AdminOrderService[]).map((svc) => (
                      <option key={svc} value={svc} className="bg-[#1A1A1A]">
                        {ADMIN_SERVICE_LABELS[svc]}
                      </option>
                    ))}
                  </select>
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value as 'semua' | AdminUnifiedOrderStatus)}
                    className="min-h-[42px] px-3 rounded-xl bg-[#1F1F1F] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-[#E51E2B]"
                  >
                    <option value="semua" className="bg-[#1A1A1A]">Semua status</option>
                    {(Object.keys(ADMIN_ORDER_STATUS_META) as AdminUnifiedOrderStatus[]).map((st) => (
                      <option key={st} value={st} className="bg-[#1A1A1A]">
                        {ADMIN_ORDER_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden">
                  {filteredOrders.length === 0 ? (
                    <div className="p-10 text-center text-xs text-white/55">
                      {digitalDeliveryOnlyFilter
                        ? 'Belum ada riwayat pengiriman file digital simulasi.'
                        : 'Tidak ada order yang cocok dengan filter pencarian.'}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-white/50 border-b border-white/[0.06]">
                          <tr>
                            <th className="py-3 px-4 font-semibold">Kode / Waktu</th>
                            <th className="py-3 px-4 font-semibold">Layanan</th>
                            <th className="py-3 px-4 font-semibold">Pelanggan, Detail &amp; Pengiriman</th>
                            <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                            <th className="py-3 px-4 font-semibold">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {filteredOrders.map((o) => (
                            <tr
                              key={`${o.source}-${o.id}`}
                              onClick={() => setSelectedOrder(o)}
                              className="hover:bg-white/[0.03] cursor-pointer"
                            >
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="font-mono tabular-nums font-bold text-white">{o.id}</div>
                                <div className="text-white/45 tabular-nums">{formatShortDate(o.createdAt)}</div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="font-semibold text-white/90">{ADMIN_SERVICE_LABELS[o.service]}</div>
                                <div className="text-white/45">{o.source === 'seed' ? 'Contoh' : 'Lokal'}</div>
                              </td>
                              <td className="py-3 px-4 min-w-[220px]">
                                <div className="font-semibold text-white truncate max-w-[280px]">{o.customerName}</div>
                                <div className="text-white/55 truncate max-w-[280px]">{o.detail}</div>
                                {o.digitalDelivery && (
                                  <div className="mt-1 flex items-center gap-1.5 text-[11px] truncate max-w-[300px]">
                                    <Mail
                                      className={`w-3 h-3 shrink-0 ${
                                        o.digitalDelivery.status === 'terkirim_simulasi'
                                          ? 'text-emerald-400'
                                          : 'text-amber-300'
                                      }`}
                                    />
                                    <span
                                      className={
                                        o.digitalDelivery.status === 'terkirim_simulasi'
                                          ? 'text-emerald-400 font-bold'
                                          : 'text-amber-300 font-bold'
                                      }
                                    >
                                      {o.digitalDelivery.status === 'terkirim_simulasi'
                                        ? 'Terkirim (Simulasi)'
                                        : 'Menunggu bayar'}
                                    </span>
                                    <span className="text-white/55 truncate">
                                      · {o.digitalDelivery.recipientEmail} · {o.digitalDelivery.fileName}
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-bold tabular-nums text-white whitespace-nowrap">
                                {o.amountLabel}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                <select
                                  aria-label={`Ubah status ${o.id}`}
                                  value={o.status}
                                  onChange={(e) =>
                                    handleChangeOrderStatus(o, e.target.value as AdminUnifiedOrderStatus)
                                  }
                                  className={`min-h-[34px] px-2.5 rounded-lg bg-[#242424] border border-white/10 text-xs font-bold focus:outline-none focus:border-[#E51E2B] ${ADMIN_ORDER_STATUS_META[o.status].className}`}
                                >
                                  {(Object.keys(ADMIN_ORDER_STATUS_META) as AdminUnifiedOrderStatus[]).map((st) => (
                                    <option key={st} value={st} className="bg-[#1A1A1A] text-white">
                                      {ADMIN_ORDER_STATUS_META[st].label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 2B. PEMBAYARAN */}
            {tab === 'pembayaran' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h2 className="text-base font-extrabold text-white">
                      Transaksi &amp; Verifikasi Pembayaran (Backend)
                    </h2>
                    <p className="text-xs text-white/55">
                      Verifikasi manual transfer/QRIS/tunai atau pantau status webhook pembayaran. Setiap aksi tercatat ke Audit Log.
                    </p>
                  </div>
                  <select
                    value={paymentStatusFilter}
                    onChange={(e) =>
                      setPaymentStatusFilter(e.target.value as 'semua' | ApiPayment['status'])
                    }
                    className="min-h-[40px] px-3 rounded-xl bg-[#1F1F1F] border border-white/10 text-xs text-white"
                  >
                    <option value="semua" className="bg-[#1A1A1A]">Semua status ({apiPayments.length})</option>
                    <option value="menunggu" className="bg-[#1A1A1A]">Menunggu</option>
                    <option value="dibayar" className="bg-[#1A1A1A]">Dibayar</option>
                    <option value="gagal" className="bg-[#1A1A1A]">Gagal</option>
                    <option value="kedaluwarsa" className="bg-[#1A1A1A]">Kedaluwarsa</option>
                    <option value="refund" className="bg-[#1A1A1A]">Refund</option>
                  </select>
                </div>

                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden">
                  {apiPayments.filter((p) => paymentStatusFilter === 'semua' || p.status === paymentStatusFilter).length === 0 ? (
                    <div className="p-8 text-center text-xs text-white/55">
                      Belum ada transaksi pembayaran backend pada filter ini.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-white/50 border-b border-white/[0.06]">
                          <tr>
                            <th className="py-3 px-4 font-semibold">ID / Order</th>
                            <th className="py-3 px-4 font-semibold">Metode</th>
                            <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                            <th className="py-3 px-4 font-semibold">Referensi Provider</th>
                            <th className="py-3 px-4 font-semibold">Status &amp; Verifikasi Manual</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {apiPayments
                            .filter((p) => paymentStatusFilter === 'semua' || p.status === paymentStatusFilter)
                            .map((p) => {
                              const refDraft = paymentRefDrafts[p.id] ?? p.provider_reference ?? '';
                              return (
                                <tr key={p.id} className="hover:bg-white/[0.03]">
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <div className="font-mono font-bold text-white">{p.id.slice(0, 12)}</div>
                                    <div className="text-[11px] text-white/50">Order: {p.order_id.slice(0, 10)} · {formatShortDate(p.created_at)}</div>
                                  </td>
                                  <td className="py-3 px-4 whitespace-nowrap uppercase font-bold text-white/85">
                                    {p.method}
                                    <div className="text-[10px] text-white/45 normal-case">{p.provider || 'manual'}</div>
                                  </td>
                                  <td className="py-3 px-4 text-right font-extrabold tabular-nums text-white whitespace-nowrap">
                                    {formatRupiah(p.amount)}
                                  </td>
                                  <td className="py-3 px-4 min-w-[170px]">
                                    <input
                                      value={refDraft}
                                      onChange={(e) =>
                                        setPaymentRefDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                                      }
                                      placeholder="No. referensi transfer/QRIS..."
                                      className="w-full min-h-[34px] px-2.5 rounded-lg bg-[#242424] border border-white/10 text-xs text-white placeholder:text-white/35"
                                    />
                                  </td>
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={`px-2 py-1 rounded-md text-[10px] font-extrabold uppercase ${
                                          p.status === 'dibayar'
                                            ? 'bg-[#16A34A]/20 text-emerald-400'
                                            : p.status === 'gagal' || p.status === 'kedaluwarsa'
                                              ? 'bg-[#E51E2B]/20 text-red-400'
                                              : 'bg-amber-500/20 text-amber-300'
                                        }`}
                                      >
                                        {p.status}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            await kamojekApi.adminUpdatePayment(p.id, 'dibayar', refDraft.trim() || undefined);
                                            flashNotice(`Pembayaran ${p.id.slice(0, 8)} diverifikasi Dibayar.`);
                                            void refreshBackendAdminData();
                                          } catch (err) {
                                            flashNotice(err instanceof Error ? err.message : 'Gagal verifikasi pembayaran.');
                                          }
                                        }}
                                        className="min-h-[30px] px-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-[11px] font-bold text-white"
                                      >
                                        Verifikasi Dibayar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            await kamojekApi.adminUpdatePayment(p.id, 'gagal', refDraft.trim() || undefined);
                                            flashNotice(`Pembayaran ${p.id.slice(0, 8)} ditandai Gagal.`);
                                            void refreshBackendAdminData();
                                          } catch (err) {
                                            flashNotice(err instanceof Error ? err.message : 'Gagal memperbarui pembayaran.');
                                          }
                                        }}
                                        className="min-h-[30px] px-2.5 rounded-lg bg-[#331E20] hover:bg-[#46272A] text-[11px] font-bold text-[#FCA5A5]"
                                      >
                                        Tolak/Gagal
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 2B. DOMPET DRIVER (DEPOSIT, WD & LEDGER BACKEND) */}
            {tab === 'wallet' && <AdminWalletPanel onNotify={flashNotice} />}

            {/* 3. DRIVER */}
            {tab === 'driver' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="inline-flex rounded-xl bg-[#1A1A1A] border border-white/[0.08] p-1 gap-1">
                    <button
                      type="button"
                      onClick={() => setDriverSubTab('daftar')}
                      className={`min-h-[38px] px-3.5 rounded-lg text-xs font-extrabold transition-colors ${
                        driverSubTab === 'daftar'
                          ? 'bg-[#E51E2B] text-white'
                          : 'text-white/70 hover:text-white hover:bg-white/[0.05]'
                      }`}
                    >
                      Daftar Driver ({apiDrivers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDriverSubTab('pendaftaran')}
                      className={`min-h-[38px] px-3.5 rounded-lg text-xs font-extrabold transition-colors flex items-center gap-2 ${
                        driverSubTab === 'pendaftaran'
                          ? 'bg-[#E51E2B] text-white'
                          : 'text-white/70 hover:text-white hover:bg-white/[0.05]'
                      }`}
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>Verifikasi Pendaftar ({apiApplications.length})</span>
                      {pendingApplicationsCount > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                            driverSubTab === 'pendaftaran'
                              ? 'bg-white text-[#E51E2B]'
                              : 'bg-[#F59E0B]/20 text-amber-300'
                          }`}
                        >
                          {pendingApplicationsCount} menunggu
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                {driverSubTab === 'daftar' && (
                  <>
                    {hasBackendJwt && (
                      <div className="rounded-2xl bg-[#1A1A1A] border border-emerald-500/25 overflow-hidden">
                        <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-extrabold text-white">
                              Driver &amp; Kurir Terdaftar (Backend Live · {apiDrivers.length})
                            </h3>
                            <p className="text-[11px] text-white/55">
                              Admin dapat mengubah status online/offline dan melakukan Suspend / Aktifkan akun mitra.
                            </p>
                          </div>
                        </div>
                        {apiDrivers.length === 0 ? (
                          <div className="p-6 text-center text-xs text-white/55">
                            Belum ada driver terdaftar di backend.
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="text-white/50 border-b border-white/[0.06]">
                                <tr>
                                  <th className="py-2.5 px-4 font-semibold">Mitra &amp; Kontak</th>
                                  <th className="py-2.5 px-4 font-semibold">Layanan &amp; Kendaraan</th>
                                  <th className="py-2.5 px-4 font-semibold">Kota &amp; Verifikasi</th>
                                  <th className="py-2.5 px-4 font-semibold text-right">Rating</th>
                                  <th className="py-2.5 px-4 font-semibold">Status &amp; Akses</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/[0.05]">
                                {apiDrivers.map((d) => (
                                  <tr key={d.user_id} className="hover:bg-white/[0.03]">
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <div className="font-bold text-white">{d.full_name}</div>
                                      <div className="text-[11px] text-white/55">{d.email}</div>
                                      <div className="text-[11px] text-white/45 tabular-nums">{d.phone || '-'}</div>
                                    </td>
                                    <td className="py-3 px-4">
                                      <div className="font-semibold text-white uppercase text-[11px]">
                                        {d.vehicle_type} · {d.vehicle_model}
                                      </div>
                                      <div className="font-mono text-white/60">{d.plate_number}</div>
                                    </td>
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <div className="text-white/85">{d.city}</div>
                                      <div className="flex items-center gap-1.5 mt-1">
                                        <span
                                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                            d.verified_by_admin
                                              ? 'bg-[#16A34A]/20 text-emerald-400'
                                              : 'bg-amber-500/20 text-amber-300'
                                          }`}
                                        >
                                          {d.verified_by_admin ? 'Terverifikasi' : 'Menunggu'}
                                        </span>
                                        {!d.is_active && (
                                          <span className="px-2 py-0.5 rounded bg-[#E51E2B]/25 text-red-300 text-[10px] font-extrabold">
                                            SUSPEND
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-3 px-4 text-right font-bold tabular-nums text-white">
                                      {(d.rating || 0).toFixed(2)}
                                    </td>
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <div className="flex items-center gap-2">
                                        <select
                                          aria-label={`Status backend ${d.full_name}`}
                                          value={d.status}
                                          onChange={async (e) => {
                                            const next = e.target.value as 'online' | 'offline' | 'sibuk';
                                            try {
                                              await kamojekApi.adminUpdateDriver(d.user_id, { status: next });
                                              flashNotice(`Status ${d.full_name} diubah ke ${next}.`);
                                              void refreshBackendAdminData();
                                            } catch (err) {
                                              flashNotice(err instanceof Error ? err.message : 'Gagal mengubah status driver.');
                                            }
                                          }}
                                          className="min-h-[32px] px-2 rounded-lg bg-[#242424] border border-white/10 text-xs font-bold text-white"
                                        >
                                          <option value="online" className="bg-[#1A1A1A]">Online</option>
                                          <option value="sibuk" className="bg-[#1A1A1A]">Sibuk</option>
                                          <option value="offline" className="bg-[#1A1A1A]">Offline</option>
                                        </select>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            try {
                                              await kamojekApi.adminUpdateDriver(d.user_id, { isActive: !d.is_active });
                                              flashNotice(
                                                d.is_active
                                                  ? `Driver ${d.full_name} di-suspend.`
                                                  : `Driver ${d.full_name} diaktifkan kembali.`
                                              );
                                              void refreshBackendAdminData();
                                            } catch (err) {
                                              flashNotice(err instanceof Error ? err.message : 'Gagal memperbarui akses driver.');
                                            }
                                          }}
                                          className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                                            d.is_active
                                              ? 'bg-[#331E20] hover:bg-[#46272A] text-[#FCA5A5]'
                                              : 'bg-[#16A34A]/20 hover:bg-[#16A34A]/30 text-emerald-300'
                                          }`}
                                        >
                                          <Ban className="w-3 h-3" />
                                          <span>{d.is_active ? 'Suspend' : 'Aktifkan'}</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}

                    {drivers.length > 0 && (
                      <>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
                        <input
                          value={driverSearch}
                          onChange={(e) => setDriverSearch(e.target.value)}
                          placeholder="Cari driver / plat..."
                          className="min-h-[42px] px-3.5 rounded-xl bg-[#1F1F1F] border border-white/[0.08] text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-[#E51E2B]"
                        />
                        <select
                          value={driverCityFilter}
                          onChange={(e) => setDriverCityFilter(e.target.value)}
                          className="min-h-[42px] px-3 rounded-xl bg-[#1F1F1F] border border-white/[0.08] text-xs text-white focus:outline-none"
                        >
                          {driverCities.map((c) => (
                            <option key={c} value={c} className="bg-[#1A1A1A]">
                              {c === 'semua' ? 'Semua kota' : c}
                            </option>
                          ))}
                        </select>
                        <select
                          value={driverStatusFilter}
                          onChange={(e) => setDriverStatusFilter(e.target.value as 'semua' | AdminDriverStatus)}
                          className="min-h-[42px] px-3 rounded-xl bg-[#1F1F1F] border border-white/[0.08] text-xs text-white focus:outline-none"
                        >
                          <option value="semua" className="bg-[#1A1A1A]">Semua status</option>
                          <option value="online" className="bg-[#1A1A1A]">Online</option>
                          <option value="sibuk" className="bg-[#1A1A1A]">Sibuk</option>
                          <option value="offline" className="bg-[#1A1A1A]">Offline</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDriver(null);
                          setDriverModalOpen(true);
                        }}
                        className="min-h-[42px] px-4 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] text-xs font-extrabold text-white flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah Driver</span>
                      </button>
                    </div>

                    <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="text-white/50 border-b border-white/[0.06]">
                            <tr>
                              <th className="py-3 px-4 font-semibold">Nama</th>
                              <th className="py-3 px-4 font-semibold">Kendaraan & Plat</th>
                              <th className="py-3 px-4 font-semibold">Kota</th>
                              <th className="py-3 px-4 font-semibold text-right">Rating</th>
                              <th className="py-3 px-4 font-semibold">Status</th>
                              <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.05]">
                            {filteredDrivers.map((d) => (
                              <tr key={d.id} className="hover:bg-white/[0.03]">
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <div className="font-bold text-white">{d.name}</div>
                                  <div className="text-white/45 tabular-nums">{d.phone}</div>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="text-white/90">{d.vehicle}</div>
                                  <div className="text-white/45 font-mono">{d.plate}</div>
                                </td>
                                <td className="py-3 px-4 text-white/80 whitespace-nowrap">{d.city}</td>
                                <td className="py-3 px-4 text-right font-bold tabular-nums text-white">
                                  <div>{getDriverDisplayedRating(d, reviews).toFixed(2)}</div>
                                  {typeof d.ratingOverride === 'number' && (
                                    <div className="text-[10px] font-semibold text-[#F59E0B]">
                                      Override
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <select
                                    value={d.status}
                                      onChange={(e) => {
                                        const next = e.target.value as AdminDriverStatus;
                                        onDriversChange(
                                          drivers.map((item) =>
                                            item.id === d.id ? { ...item, status: next } : item
                                          )
                                        );
                                        onLogAdminAction('driver', `Ubah status driver ${d.name}`, `Status -> ${next}`);
                                        flashNotice(`Status ${d.name} diubah ke ${next}.`);
                                      }}
                                    className={`min-h-[34px] px-2.5 rounded-lg bg-[#242424] border border-white/10 text-xs font-bold ${
                                      d.status === 'online'
                                        ? 'text-emerald-400'
                                        : d.status === 'sibuk'
                                          ? 'text-amber-300'
                                          : 'text-white/50'
                                    }`}
                                  >
                                    <option value="online" className="bg-[#1A1A1A] text-white">Online</option>
                                    <option value="sibuk" className="bg-[#1A1A1A] text-white">Sibuk</option>
                                    <option value="offline" className="bg-[#1A1A1A] text-white">Offline</option>
                                  </select>
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      aria-label={`Edit ${d.name}`}
                                      onClick={() => {
                                        setEditingDriver(d);
                                        setDriverModalOpen(true);
                                      }}
                                      className="w-8 h-8 rounded-lg bg-[#262626] hover:bg-[#343434] flex items-center justify-center text-white"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Hapus ${d.name}`}
                                      onClick={() =>
                                        setDeleteTarget({
                                          title: 'Hapus driver?',
                                          message: `Data contoh driver "${d.name}" akan dihapus dari penyimpanan lokal.`,
                                          onConfirm: () => {
                                            onDriversChange(drivers.filter((item) => item.id !== d.id));
                                            onLogAdminAction('driver', `Hapus driver ${d.name}`, `${d.vehicle} (${d.plate})`);
                                            setDeleteTarget(null);
                                            flashNotice(`Driver ${d.name} dihapus.`);
                                          },
                                        })
                                      }
                                      className="w-8 h-8 rounded-lg bg-[#331E20] hover:bg-[#46272A] flex items-center justify-center text-[#FCA5A5]"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                      </>
                    )}
                  </>
                )}

                {driverSubTab === 'pendaftaran' && (
                  <div className="space-y-4">
                    {hasBackendJwt && (
                      <div className="space-y-3">
                        <div className="rounded-2xl bg-[#1A1A1A] border border-emerald-500/30 p-3.5 flex items-start gap-3">
                          <FileCheck2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <div className="text-xs text-white/80 leading-relaxed">
                            <strong className="text-white">Pendaftar Driver &amp; Kurir Asli (Backend · {apiApplications.length})</strong> — periksa foto profil &amp; 4 dokumen asli yang diunggah pendaftar sebelum menyetujui akses login Mode Driver.
                          </div>
                        </div>

                        {apiApplications.length === 0 ? (
                          <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-6 text-center text-xs text-white/55">
                            Belum ada pengajuan driver/kurir baru di backend.
                          </div>
                        ) : (
                          apiApplications.map((app) => {
                            const draftNote = appAdminNotes[app.id] ?? app.admin_note ?? '';
                            return (
                              <article
                                key={app.id}
                                className="rounded-2xl bg-[#1A1A1A] border border-emerald-500/20 p-4 space-y-4"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                      <span className="font-mono text-white/50">{app.id}</span>
                                      <span className="px-2 py-0.5 rounded bg-white/[0.08] font-bold uppercase text-white">
                                        {app.service_type}
                                      </span>
                                      <span className="text-white/45">{formatShortDate(app.created_at)}</span>
                                    </div>
                                    <h3 className="text-base font-extrabold text-white mt-1">{app.full_name}</h3>
                                    <p className="text-xs text-white/70">
                                      {app.city} · {app.phone} · {app.email}
                                    </p>
                                    <p className="text-[11px] text-white/55 mt-0.5">
                                      NIK: {app.nik} · {app.vehicle_model} ({app.vehicle_year}, {app.vehicle_color}) · Plat {app.plate_number}
                                    </p>
                                  </div>
                                  <span
                                    className={`px-3 py-1 rounded-xl text-xs font-extrabold border ${
                                      app.status === 'disetujui'
                                        ? 'bg-[#16A34A]/15 text-emerald-400 border-[#16A34A]/35'
                                        : app.status === 'ditolak'
                                          ? 'bg-[#E51E2B]/15 text-red-400 border-[#E51E2B]/35'
                                          : 'bg-[#F59E0B]/15 text-amber-300 border-[#F59E0B]/35'
                                    }`}
                                  >
                                    {app.status === 'disetujui'
                                      ? 'Disetujui'
                                      : app.status === 'ditolak'
                                        ? 'Ditolak'
                                        : 'Menunggu Verifikasi'}
                                  </span>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                                  {DRIVER_DOC_META.map((meta) => {
                                    const doc = app.documents?.[meta.key];
                                    return (
                                      <div
                                        key={meta.key}
                                        className="rounded-xl bg-[#222222] border border-white/[0.07] p-2 space-y-1.5"
                                      >
                                        <div className="text-[11px] font-bold text-white truncate">
                                          {meta.label}
                                        </div>
                                        {doc?.url ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setPreviewDoc({
                                                title: meta.label,
                                                dataUrl: doc.url,
                                                applicantName: app.full_name,
                                                fileName: doc.fileName,
                                              })
                                            }
                                            className="group relative w-full h-24 rounded-lg overflow-hidden bg-[#141414] border border-white/10 block"
                                          >
                                            <img
                                              src={doc.url}
                                              alt={`${meta.label} ${app.full_name}`}
                                              className="w-full h-full object-cover"
                                            />
                                            <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                              <ZoomIn className="w-4 h-4 text-white" />
                                            </span>
                                          </button>
                                        ) : (
                                          <div className="w-full h-24 rounded-lg bg-[#181818] border border-dashed border-white/10 flex items-center justify-center text-[10px] text-white/40">
                                            Kosong
                                          </div>
                                        )}
                                        <div className="text-[10px] text-white/50 truncate tabular-nums">
                                          {doc ? `${doc.fileName} (${Math.max(1, Math.round((doc.sizeBytes || 0) / 1024))} KB)` : '—'}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                <div className="pt-3 border-t border-white/[0.07] flex flex-col lg:flex-row lg:items-center gap-2.5">
                                  <input
                                    value={draftNote}
                                    onChange={(e) =>
                                      setAppAdminNotes((prev) => ({ ...prev, [app.id]: e.target.value }))
                                    }
                                    placeholder="Catatan verifikasi admin / alasan penolakan..."
                                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#222222] border border-white/[0.08] text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-[#E51E2B]"
                                  />
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await kamojekApi.adminReviewDriverApplication(
                                            app.id,
                                            'disetujui',
                                            draftNote.trim() || 'Dokumen terverifikasi admin.'
                                          );
                                          flashNotice(`Pendaftaran ${app.full_name} disetujui di backend.`);
                                          void refreshBackendAdminData();
                                        } catch (err) {
                                          flashNotice(err instanceof Error ? err.message : 'Gagal menyetujui pendaftaran.');
                                        }
                                      }}
                                      className="min-h-[40px] px-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold flex items-center gap-1.5"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Setujui Backend</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await kamojekApi.adminReviewDriverApplication(
                                            app.id,
                                            'ditolak',
                                            draftNote.trim() || 'Foto dokumen perlu diunggah ulang dengan jelas.'
                                          );
                                          flashNotice(`Pendaftaran ${app.full_name} ditolak di backend.`);
                                          void refreshBackendAdminData();
                                        } catch (err) {
                                          flashNotice(err instanceof Error ? err.message : 'Gagal menolak pendaftaran.');
                                        }
                                      }}
                                      className="min-h-[40px] px-3.5 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] text-white text-xs font-extrabold flex items-center gap-1.5"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                      <span>Tolak Backend</span>
                                    </button>
                                  </div>
                                </div>
                              </article>
                            );
                          })
                        )}
                      </div>
                    )}

                    {false && (
                    <>
                    <div className="rounded-2xl bg-[#1A1A1A] border border-amber-500/30 p-3.5 flex items-start gap-3">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div className="text-xs text-white/80 leading-relaxed">
                        <strong className="text-white">Verifikasi Pendaftar Lokal (Browser Fallback)</strong> —
                        daftar di bawah tersimpan di browser ini apabila pengguna mendaftar tanpa koneksi server backend.
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { id: 'semua', label: `Semua (${driverApplications.length})` },
                          {
                            id: 'menunggu',
                            label: `Menunggu (${driverApplications.filter((a) => a.status === 'menunggu').length})`,
                          },
                          {
                            id: 'disetujui',
                            label: `Disetujui (${driverApplications.filter((a) => a.status === 'disetujui').length})`,
                          },
                          {
                            id: 'ditolak',
                            label: `Ditolak (${driverApplications.filter((a) => a.status === 'ditolak').length})`,
                          },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setAppStatusFilter(f.id)}
                          className={`min-h-[36px] px-3 rounded-lg text-xs font-bold border transition-colors ${
                            appStatusFilter === f.id
                              ? 'bg-[#E51E2B] border-[#E51E2B] text-white'
                              : 'bg-[#1F1F1F] border-white/10 text-white/75 hover:bg-[#282828]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    {filteredApplications.length === 0 ? (
                      <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-8 text-center text-xs text-white/60">
                        Belum ada pendaftaran driver simulasi pada filter ini.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {filteredApplications.map((app) => {
                          const draftNote = appAdminNotes[app.id] ?? app.adminNote ?? '';
                          const statusBadge =
                            app.status === 'disetujui'
                              ? {
                                  label: 'Disetujui',
                                  cls: 'bg-[#16A34A]/15 text-emerald-400 border-[#16A34A]/35',
                                  icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                                }
                              : app.status === 'ditolak'
                                ? {
                                    label: 'Ditolak',
                                    cls: 'bg-[#E51E2B]/15 text-red-400 border-[#E51E2B]/35',
                                    icon: <XCircle className="w-3.5 h-3.5" />,
                                  }
                                : {
                                    label: 'Menunggu Verifikasi',
                                    cls: 'bg-[#F59E0B]/15 text-amber-300 border-[#F59E0B]/35',
                                    icon: <Clock className="w-3.5 h-3.5" />,
                                  };

                          return (
                            <article
                              key={app.id}
                              className="rounded-2xl bg-[#1A1A1A] border border-white/[0.08] p-4 sm:p-5 space-y-4"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[11px] font-mono text-white/50">
                                      {app.id}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-md bg-white/[0.07] text-[10px] font-bold text-white/80 uppercase">
                                      Simulasi · {app.serviceType}
                                    </span>
                                    <span className="text-[11px] text-white/45">
                                      {formatShortDate(app.createdAt)}
                                    </span>
                                  </div>
                                  <h3 className="text-base font-extrabold text-white mt-1">
                                    {app.fullName}
                                  </h3>
                                  <p className="text-xs text-white/65 mt-0.5">
                                    {app.city} · {app.phone} · {app.email}
                                  </p>
                                </div>

                                <span
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-extrabold ${statusBadge.cls}`}
                                >
                                  {statusBadge.icon}
                                  <span>{statusBadge.label}</span>
                                </span>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                <div className="rounded-xl bg-[#222222] border border-white/[0.06] p-3 space-y-1">
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                                    Data Diri (Contoh)
                                  </div>
                                  <div className="text-white/90">
                                    NIK Contoh: <span className="font-mono">{app.nik}</span>
                                  </div>
                                  <div className="text-white/75">Alamat: {app.address}</div>
                                </div>
                                <div className="rounded-xl bg-[#222222] border border-white/[0.06] p-3 space-y-1">
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                                    Data Kendaraan (Contoh)
                                  </div>
                                  <div className="font-bold text-white">
                                    {app.vehicleModel} ({app.vehicleYear}) · {app.vehicleColor}
                                  </div>
                                  <div className="font-mono text-white/75">Plat: {app.plateNumber}</div>
                                </div>
                              </div>

                              <div className="space-y-2">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-white/55">
                                  Pratinjau 5 Dokumen Simulasi (Ketuk untuk perbesar)
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                                  {DRIVER_DOC_META.map((meta) => {
                                    const doc = app.documents[meta.key as DriverDocKey];
                                    return (
                                      <div
                                        key={meta.key}
                                        className="rounded-xl bg-[#222222] border border-white/[0.07] p-2 space-y-1.5"
                                      >
                                        <div className="text-[11px] font-bold text-white truncate">
                                          {meta.label}
                                        </div>
                                        {doc?.dataUrl ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setPreviewDoc({
                                                title: meta.label,
                                                dataUrl: doc.dataUrl,
                                                applicantName: app.fullName,
                                                fileName: doc.fileName,
                                              })
                                            }
                                            className="group relative w-full h-24 rounded-lg overflow-hidden bg-[#141414] border border-white/10 block"
                                          >
                                            <img
                                              src={doc.dataUrl}
                                              alt={`${meta.label} ${app.fullName}`}
                                              className="w-full h-full object-cover"
                                            />
                                            <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                              <ZoomIn className="w-4 h-4 text-white" />
                                            </span>
                                          </button>
                                        ) : (
                                          <div className="w-full h-24 rounded-lg bg-[#181818] border border-dashed border-white/10 flex items-center justify-center text-[10px] text-white/40">
                                            Belum ada
                                          </div>
                                        )}
                                        <div className="text-[10px] text-white/50 truncate tabular-nums">
                                          {doc ? `${doc.fileName} (${Math.max(1, Math.round(doc.sizeBytes / 1024))} KB)` : '—'}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="pt-3 border-t border-white/[0.07] flex flex-col lg:flex-row lg:items-center gap-2.5">
                                <input
                                  value={draftNote}
                                  onChange={(e) =>
                                    setAppAdminNotes((prev) => ({
                                      ...prev,
                                      [app.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Catatan verifikasi admin / alasan penolakan (opsional)..."
                                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#222222] border border-white/[0.08] text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-[#E51E2B]"
                                />
                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onReviewDriverApplication(
                                          app.id,
                                          'disetujui',
                                          draftNote.trim() || 'Verifikasi simulasi disetujui admin.'
                                        );
                                        onLogAdminAction(
                                          'driver',
                                          `Setujui pendaftar driver ${app.id}`,
                                          `${app.fullName} (${app.city}) disetujui ke roster simulasi.`
                                        );
                                        flashNotice(`Pendaftaran ${app.fullName} disetujui.`);
                                      }}
                                      className="min-h-[40px] px-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold flex items-center gap-1.5"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Setujui</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onReviewDriverApplication(
                                          app.id,
                                          'ditolak',
                                          draftNote.trim() || 'Contoh berkas perlu dilengkapi ulang.'
                                        );
                                        onLogAdminAction(
                                          'driver',
                                          `Tolak pendaftar driver ${app.id}`,
                                          `${app.fullName} ditolak dengan catatan simulasi.`
                                        );
                                        flashNotice(`Pendaftaran ${app.fullName} ditolak.`);
                                      }}
                                      className="min-h-[40px] px-3.5 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] text-white text-xs font-extrabold flex items-center gap-1.5"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                      <span>Tolak</span>
                                    </button>
                                    {onDeleteDriverApplication && (
                                      <button
                                        type="button"
                                        aria-label={`Hapus pendaftar ${app.fullName}`}
                                        onClick={() =>
                                          setDeleteTarget({
                                            title: 'Hapus pendaftaran simulasi?',
                                            message: `Berkas pendaftaran simulasi "${app.fullName}" akan dihapus dari penyimpanan lokal.`,
                                            onConfirm: () => {
                                              onDeleteDriverApplication(app.id);
                                              onLogAdminAction(
                                                'driver',
                                                `Hapus pendaftar ${app.id}`,
                                                `Data pendaftaran ${app.fullName} dihapus.`
                                              );
                                              setDeleteTarget(null);
                                              flashNotice(`Pendaftaran ${app.fullName} dihapus.`);
                                            },
                                          })
                                        }
                                        className="w-10 h-10 rounded-xl bg-[#331E20] hover:bg-[#46272A] flex items-center justify-center text-[#FCA5A5]"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </>)}
                    </div>
                  )}
                </div>
              )}

            {/* 3A. PELANGGAN */}
            {tab === 'pelanggan' && (
              <div className="space-y-4">
                {hasBackendJwt && (
                  <div className="rounded-2xl bg-[#1A1A1A] border border-emerald-500/25 overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/[0.07]">
                      <h2 className="text-sm font-extrabold text-white">
                        Akun Customer Terdaftar (Backend Live · {apiUsers.filter((u) => u.role === 'customer').length})
                      </h2>
                      <p className="text-[11px] text-white/55">
                        Admin dapat memantau status akun dan menangguhkan (suspend) atau mengaktifkan customer.
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-white/50 border-b border-white/[0.06]">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Nama</th>
                            <th className="py-2.5 px-4 font-semibold">Email &amp; HP</th>
                            <th className="py-2.5 px-4 font-semibold">Terdaftar</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Status &amp; Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {apiUsers
                            .filter((u) => u.role === 'customer')
                            .filter((u) => {
                              const q = customerSearch.trim().toLowerCase();
                              if (!q) return true;
                              return (
                                u.full_name.toLowerCase().includes(q) ||
                                u.email.toLowerCase().includes(q) ||
                                (u.phone || '').toLowerCase().includes(q)
                              );
                            })
                            .map((u) => (
                              <tr key={u.id} className="hover:bg-white/[0.03]">
                                <td className="py-3 px-4 font-bold text-white whitespace-nowrap">{u.full_name}</td>
                                <td className="py-3 px-4">
                                  <div className="text-white/90">{u.email}</div>
                                  <div className="text-[11px] text-white/50 tabular-nums">{u.phone || '-'}</div>
                                </td>
                                <td className="py-3 px-4 text-white/55 tabular-nums whitespace-nowrap">
                                  {formatShortDate(u.created_at)}
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-2">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                        u.is_active
                                          ? 'bg-[#16A34A]/20 text-emerald-400'
                                          : 'bg-[#E51E2B]/25 text-red-300'
                                      }`}
                                    >
                                      {u.is_active ? 'Aktif' : 'Suspend'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await kamojekApi.adminUpdateUser(u.id, { isActive: !u.is_active });
                                          flashNotice(
                                            u.is_active
                                              ? `Customer ${u.full_name} di-suspend.`
                                              : `Customer ${u.full_name} diaktifkan kembali.`
                                          );
                                          void refreshBackendAdminData();
                                        } catch (err) {
                                          flashNotice(err instanceof Error ? err.message : 'Gagal memperbarui status user.');
                                        }
                                      }}
                                      className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold ${
                                        u.is_active
                                          ? 'bg-[#331E20] hover:bg-[#46272A] text-[#FCA5A5]'
                                          : 'bg-[#16A34A]/20 hover:bg-[#16A34A]/30 text-emerald-300'
                                      }`}
                                    >
                                      {u.is_active ? 'Suspend' : 'Aktifkan'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4">
                    <div className="text-[11px] font-semibold text-white/55">Total Pelanggan (Simulasi)</div>
                    <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
                      {customerDirectory.length}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4">
                    <div className="text-[11px] font-semibold text-white/55">Memiliki Email Digital</div>
                    <div className="text-xl font-extrabold text-emerald-400 mt-1 tabular-nums">
                      {customerDirectory.filter((c) => c.email && c.email !== '-').length}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4">
                    <div className="text-[11px] font-semibold text-white/55">Total Transaksi Tercatat</div>
                    <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
                      {formatRupiah(customerDirectory.reduce((s, c) => s + c.totalSpend, 0))}
                    </div>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Cari nama pelanggan, email, nomor HP, atau kota..."
                    className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-[#1F1F1F] border border-white/[0.08] text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-[#E51E2B]"
                  />
                </div>

                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden">
                  {filteredCustomers.length === 0 ? (
                    <div className="p-8 text-center text-xs text-white/55">
                      Tidak ada pelanggan yang sesuai pencarian.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-white/50 border-b border-white/[0.06]">
                          <tr>
                            <th className="py-3 px-4 font-semibold">Pelanggan</th>
                            <th className="py-3 px-4 font-semibold">Kontak &amp; Email</th>
                            <th className="py-3 px-4 font-semibold">Kota</th>
                            <th className="py-3 px-4 font-semibold text-right">Order</th>
                            <th className="py-3 px-4 font-semibold text-right">Total Transaksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {filteredCustomers.map((c) => (
                            <tr
                              key={c.key}
                              onClick={() => setSelectedCustomer(c)}
                              className="hover:bg-white/[0.03] cursor-pointer"
                            >
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="font-bold text-white">{c.name}</div>
                                <div className="text-[11px] text-white/45">{c.sourceLabel}</div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="text-white/90 truncate max-w-[220px]">{c.email}</div>
                                <div className="text-[11px] text-white/50 tabular-nums">{c.phone}</div>
                              </td>
                              <td className="py-3 px-4 text-white/80 whitespace-nowrap">{c.city}</td>
                              <td className="py-3 px-4 text-right font-bold tabular-nums text-white whitespace-nowrap">
                                {c.totalOrders}x
                              </td>
                              <td className="py-3 px-4 text-right font-extrabold tabular-nums text-emerald-400 whitespace-nowrap">
                                {formatRupiah(c.totalSpend)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 3B. RATING & ULASAN DRIVER */}
            {tab === 'rating' && (
              <div className="space-y-5">
                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4 flex items-start gap-3">
                  <Info className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  <p className="text-xs text-white/75 leading-relaxed">
                    <strong className="text-white">Data contoh &amp; simulasi lokal</strong> — atur rating tampil driver di belakang layar (override) dan moderasi ulasan pelanggan untuk layanan ojol Motor, Mobil, dan Kurir. Perubahan rating langsung tercermin di penawaran driver dan lacak order.
                  </p>
                </div>

                {/* Summary cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4">
                    <div className="text-[11px] font-semibold text-white/55">Total Ulasan (Simulasi)</div>
                    <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
                      {ratingMetrics.total}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4">
                    <div className="text-[11px] font-semibold text-white/55">Ditampilkan / Disembunyikan</div>
                    <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
                      {ratingMetrics.visibleCount}{' '}
                      <span className="text-sm font-bold text-white/50">
                        / {ratingMetrics.hiddenCount} disembunyikan
                      </span>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4">
                    <div className="text-[11px] font-semibold text-white/55">Override Rating Driver</div>
                    <div className="text-xl font-extrabold text-[#F59E0B] mt-1 tabular-nums">
                      {ratingMetrics.overrideCount} driver
                    </div>
                  </div>
                </div>

                {/* Section A: Driver Rating Override */}
                <section className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-white">
                      Pengaturan Rating Tampil Driver (Override)
                    </h3>
                    <p className="text-[11px] text-white/55 mt-0.5">
                      Set rating manual antara 1.00 sampai 5.00 untuk ditampilkan ke pelanggan, atau reset ke perhitungan otomatis dari ulasan.
                    </p>
                  </div>

                  <div className="divide-y divide-white/[0.06]">
                    {drivers.map((d) => {
                      const stats = getDriverReviewStats(d.name, reviews);
                      const displayed = getDriverDisplayedRating(d, reviews);
                      const hasOverride =
                        typeof d.ratingOverride === 'number' && !Number.isNaN(d.ratingOverride);
                      const draftVal =
                        overrideDrafts[d.id] ??
                        (hasOverride ? Number(d.ratingOverride).toFixed(2) : displayed.toFixed(2));

                      return (
                        <div
                          key={d.id}
                          className="py-3 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-white">{d.name}</span>
                              <span className="text-[11px] text-white/50">
                                {d.city} · {d.plate}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  hasOverride
                                    ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                                    : 'bg-white/[0.06] text-white/70'
                                }`}
                              >
                                {hasOverride ? 'Override Admin' : 'Otomatis'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-white/60">
                              <span className="inline-flex items-center gap-1 font-bold text-white tabular-nums">
                                <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                                Tampil: {displayed.toFixed(2)}
                              </span>
                              <span className="tabular-nums">
                                Basis contoh: {d.rating.toFixed(2)}
                              </span>
                              <span className="tabular-nums">
                                {stats.count > 0 && stats.average !== null
                                  ? `Rata-rata ulasan tampil: ${stats.average.toFixed(2)} (${stats.count} ulasan)`
                                  : 'Belum ada ulasan tampil'}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <label className="flex items-center gap-1.5 text-[11px] text-white/60">
                              <span>Rating:</span>
                              <input
                                type="number"
                                min="1"
                                max="5"
                                step="0.05"
                                value={draftVal}
                                onChange={(e) =>
                                  setOverrideDrafts((prev) => ({
                                    ...prev,
                                    [d.id]: e.target.value,
                                  }))
                                }
                                className="w-20 min-h-[36px] px-2.5 rounded-lg bg-[#242424] border border-white/10 text-xs font-bold text-white text-right tabular-nums focus:outline-none focus:border-[#E51E2B]"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const parsed = parseFloat(draftVal.replace(',', '.'));
                                if (Number.isNaN(parsed)) {
                                  flashNotice('Masukkan angka rating valid antara 1.00 dan 5.00.');
                                  return;
                                }
                                const clamped = Math.round(Math.min(5, Math.max(1, parsed)) * 100) / 100;
                                onDriversChange(
                                  drivers.map((item) =>
                                    item.id === d.id ? { ...item, ratingOverride: clamped } : item
                                  )
                                );
                                setOverrideDrafts((prev) => ({
                                  ...prev,
                                  [d.id]: clamped.toFixed(2),
                                }));
                                onLogAdminAction('rating', `Override rating ${d.name}`, `Rating tampil diatur ke ${clamped.toFixed(2)}`);
                                flashNotice(
                                  `Rating tampil ${d.name} diatur ke ${clamped.toFixed(2)} (simulasi).`
                                );
                              }}
                              className="min-h-[36px] px-3 rounded-lg bg-[#E51E2B] hover:bg-[#C81823] text-xs font-extrabold text-white"
                            >
                              Simpan Override
                            </button>
                            {hasOverride && (
                              <button
                                type="button"
                                onClick={() => {
                                  onDriversChange(
                                    drivers.map((item) =>
                                      item.id === d.id ? { ...item, ratingOverride: null } : item
                                    )
                                  );
                                  setOverrideDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[d.id];
                                    return next;
                                  });
                                  onLogAdminAction('rating', `Reset override rating ${d.name}`, 'Dikembalikan ke rata-rata otomatis');
                                  flashNotice(
                                    `Rating ${d.name} dikembalikan ke perhitungan otomatis.`
                                  );
                                }}
                                className="min-h-[36px] px-3 rounded-lg bg-[#262626] hover:bg-[#343434] text-xs font-bold text-white/85 flex items-center gap-1"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Section B: Customer Reviews List */}
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        value={reviewSearch}
                        onChange={(e) => setReviewSearch(e.target.value)}
                        placeholder="Cari driver, pelanggan, order ID, atau komentar..."
                        className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-[#1A1A1A] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-[#E51E2B]"
                      />
                    </div>
                    <select
                      value={reviewServiceFilter}
                      onChange={(e) =>
                        setReviewServiceFilter(e.target.value as 'semua' | 'motor' | 'mobil' | 'kurir')
                      }
                      className="min-h-[42px] px-3 rounded-xl bg-[#1A1A1A] border border-white/[0.08] text-xs text-white"
                    >
                      <option value="semua" className="bg-[#1A1A1A]">Semua layanan</option>
                      <option value="motor" className="bg-[#1A1A1A]">KamOjek Motor</option>
                      <option value="mobil" className="bg-[#1A1A1A]">KamOjek Mobil</option>
                      <option value="kurir" className="bg-[#1A1A1A]">KamOjek Kurir</option>
                    </select>
                    <select
                      value={reviewVisFilter}
                      onChange={(e) =>
                        setReviewVisFilter(e.target.value as 'semua' | 'visible' | 'hidden')
                      }
                      className="min-h-[42px] px-3 rounded-xl bg-[#1A1A1A] border border-white/[0.08] text-xs text-white"
                    >
                      <option value="semua" className="bg-[#1A1A1A]">Semua status tampil</option>
                      <option value="visible" className="bg-[#1A1A1A]">Ditampilkan</option>
                      <option value="hidden" className="bg-[#1A1A1A]">Disembunyikan</option>
                    </select>
                  </div>

                  {filteredReviews.length === 0 ? (
                    <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-8 text-center text-xs text-white/50">
                      Belum ada rating atau ulasan sesuai filter ini.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredReviews.map((rev) => (
                        <article
                          key={rev.id}
                          className={`rounded-2xl bg-[#1A1A1A] border p-4 space-y-2.5 ${
                            rev.hidden
                              ? 'border-white/[0.04] opacity-75'
                              : 'border-white/[0.07]'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="font-mono text-white/50">{rev.orderId}</span>
                                <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-white/80 font-semibold">
                                  {rev.service === 'motor'
                                    ? 'Motor'
                                    : rev.service === 'mobil'
                                      ? 'Mobil'
                                      : 'Kurir'}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-white/60 font-medium">
                                  {rev.isSample ? 'Data contoh / Simulasi' : 'Simulasi lokal'}
                                </span>
                                {rev.hidden && (
                                  <span className="px-2 py-0.5 rounded-md bg-[#331E20] text-[#FCA5A5] font-bold">
                                    Disembunyikan Admin
                                  </span>
                                )}
                              </div>
                              <div className="text-sm font-extrabold text-white">
                                Driver: {rev.driverName}{' '}
                                <span className="text-xs font-normal text-white/55">
                                  · oleh {rev.customerName}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`w-4 h-4 ${
                                    star <= rev.rating
                                      ? 'text-[#F59E0B] fill-[#F59E0B]'
                                      : 'text-white/20'
                                  }`}
                                />
                              ))}
                              <span className="ml-1 text-xs font-extrabold text-white tabular-nums">
                                {rev.rating.toFixed(1)}
                              </span>
                            </div>
                          </div>

                          {rev.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {rev.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="px-2.5 py-0.5 rounded-lg bg-[#242424] border border-white/[0.07] text-[11px] font-semibold text-white/80"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}

                          {rev.comment ? (
                            <p className="text-xs text-white/85 leading-relaxed">
                              &ldquo;{rev.comment}&rdquo;
                            </p>
                          ) : (
                            <p className="text-[11px] italic text-white/45">
                              Tanpa komentar tertulis.
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                            <span className="text-[11px] text-white/45">
                              {formatShortDate(rev.createdAt)}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingReview(rev)}
                                className="min-h-[34px] px-3 rounded-lg bg-[#262626] hover:bg-[#343434] text-xs font-bold text-white flex items-center gap-1.5"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onReviewsChange(
                                    reviews.map((item) =>
                                      item.id === rev.id
                                        ? { ...item, hidden: !item.hidden }
                                        : item
                                    )
                                  );
                                  onLogAdminAction(
                                    'rating',
                                    `${rev.hidden ? 'Tampilkan' : 'Sembunyikan'} ulasan ${rev.orderId}`,
                                    `Driver ${rev.driverName}`
                                  );
                                  flashNotice(
                                    rev.hidden
                                      ? `Ulasan ${rev.orderId} ditampilkan kembali.`
                                      : `Ulasan ${rev.orderId} disembunyikan.`
                                  );
                                }}
                                className="min-h-[34px] px-3 rounded-lg bg-[#262626] hover:bg-[#343434] text-xs font-bold text-white/85 flex items-center gap-1.5"
                              >
                                {rev.hidden ? (
                                  <>
                                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Tampilkan</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5 text-[#F59E0B]" />
                                    <span>Sembunyikan</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    title: 'Hapus ulasan pelanggan?',
                                    message: `Ulasan untuk driver "${rev.driverName}" (${rev.orderId}) akan dihapus dari daftar lokal.`,
                                    onConfirm: () => {
                                      onReviewsChange(
                                        reviews.filter((item) => item.id !== rev.id)
                                      );
                                      onLogAdminAction('rating', `Hapus ulasan ${rev.orderId}`, `Driver ${rev.driverName}`);
                                      setDeleteTarget(null);
                                      flashNotice(`Ulasan ${rev.orderId} dihapus.`);
                                    },
                                  })
                                }
                                className="min-h-[34px] px-3 rounded-lg bg-[#331E20] hover:bg-[#46272A] text-xs font-bold text-[#FCA5A5] flex items-center gap-1.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* 4. KATALOG BACKEND UNTUK FOOD / KURIR / VIDEO */}
            {tab === 'katalog' && (
              <div className="space-y-4">
                {hasBackendJwt && (
                  <div className="rounded-2xl bg-[#1A1A1A] border border-emerald-500/25 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-extrabold text-white">
                          Katalog Backend (Food, Kurir, Video &amp; Jasa Video)
                        </h2>
                        <p className="text-[11px] text-white/55">
                          Tambah/edit harga, stok, dan status aktif produk untuk checkout backend.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setApiProductForm({
                            productType: 'food',
                            category: 'Menu',
                            title: '',
                            description: '',
                            price: '50000',
                            stock: '20',
                            isActive: true,
                          })
                        }
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-xs font-extrabold text-white flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah Produk Backend</span>
                      </button>
                    </div>

                    {apiProductForm && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          try {
                            await kamojekApi.adminSaveProduct({
                              id: apiProductForm.id,
                              productType: apiProductForm.productType,
                              category: apiProductForm.category.trim() || 'Umum',
                              title: apiProductForm.title.trim(),
                              description: apiProductForm.description.trim() || apiProductForm.title.trim(),
                              price: Math.max(1000, Number(apiProductForm.price) || 10000),
                              stock: apiProductForm.stock.trim() === '' ? null : Math.max(0, Number(apiProductForm.stock) || 0),
                              isActive: apiProductForm.isActive,
                            });
                            flashNotice(`Produk "${apiProductForm.title}" disimpan ke backend.`);
                            setApiProductForm(null);
                            void refreshBackendAdminData();
                          } catch (err) {
                            flashNotice(err instanceof Error ? err.message : 'Gagal menyimpan produk backend.');
                          }
                        }}
                        className="rounded-xl bg-[#222222] border border-white/10 p-3.5 grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs"
                      >
                        <select
                          value={apiProductForm.productType}
                          onChange={(e) =>
                            setApiProductForm((p) =>
                              p ? { ...p, productType: e.target.value as ApiProduct['product_type'] } : p
                            )
                          }
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#2A2A2A] border border-white/10 text-white"
                        >
                          <option value="food">Food</option>
                          <option value="kurir">Kurir</option>
                          <option value="video">Video</option>
                          <option value="jasa_video">Jasa Video</option>
                        </select>
                        <input
                          required
                          value={apiProductForm.title}
                          onChange={(e) =>
                            setApiProductForm((p) => (p ? { ...p, title: e.target.value } : p))
                          }
                          placeholder="Nama produk / menu"
                          className="sm:col-span-2 min-h-[38px] px-3 rounded-lg bg-[#2A2A2A] border border-white/10 text-white"
                        />
                        <input
                          required
                          value={apiProductForm.category}
                          onChange={(e) =>
                            setApiProductForm((p) => (p ? { ...p, category: e.target.value } : p))
                          }
                          placeholder="Kategori"
                          className="min-h-[38px] px-3 rounded-lg bg-[#2A2A2A] border border-white/10 text-white"
                        />
                        <input
                          type="number"
                          min="100"
                          required
                          value={apiProductForm.price}
                          onChange={(e) =>
                            setApiProductForm((p) => (p ? { ...p, price: e.target.value } : p))
                          }
                          placeholder="Harga (Rp)"
                          className="min-h-[38px] px-3 rounded-lg bg-[#2A2A2A] border border-white/10 text-white tabular-nums"
                        />
                        <input
                          type="number"
                          min="0"
                          value={apiProductForm.stock}
                          onChange={(e) =>
                            setApiProductForm((p) => (p ? { ...p, stock: e.target.value } : p))
                          }
                          placeholder="Stok"
                          className="min-h-[38px] px-3 rounded-lg bg-[#2A2A2A] border border-white/10 text-white tabular-nums"
                        />
                        <input
                          value={apiProductForm.description}
                          onChange={(e) =>
                            setApiProductForm((p) => (p ? { ...p, description: e.target.value } : p))
                          }
                          placeholder="Deskripsi singkat produk..."
                          className="sm:col-span-4 min-h-[38px] px-3 rounded-lg bg-[#2A2A2A] border border-white/10 text-white"
                        />
                        <div className="sm:col-span-2 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setApiProductForm(null)}
                            className="min-h-[38px] px-3 rounded-lg bg-[#2E2E2E] text-white/80 font-bold"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            className="min-h-[38px] px-4 rounded-lg bg-[#E51E2B] hover:bg-[#C81823] text-white font-extrabold"
                          >
                            Simpan
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-white/50 border-b border-white/[0.06]">
                          <tr>
                            <th className="py-2 px-3 font-semibold">Tipe / Kategori</th>
                            <th className="py-2 px-3 font-semibold">Produk</th>
                            <th className="py-2 px-3 font-semibold text-right">Harga</th>
                            <th className="py-2 px-3 font-semibold text-right">Stok</th>
                            <th className="py-2 px-3 font-semibold text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {apiProducts
                            .filter((p) => !['desain', 'jasa', 'ebook'].includes(p.product_type))
                            .map((p) => (
                            <tr key={p.id} className="hover:bg-white/[0.03]">
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded bg-white/[0.08] uppercase text-[10px] font-bold text-white">
                                  {p.product_type}
                                </span>
                                <span className="ml-1.5 text-white/55">{p.category}</span>
                              </td>
                              <td className="py-2.5 px-3 min-w-[180px]">
                                <div className="font-bold text-white">{p.title}</div>
                                <div className="text-[11px] text-white/50 truncate max-w-[260px]">{p.description}</div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-extrabold text-emerald-400 tabular-nums whitespace-nowrap">
                                {formatRupiah(p.price)}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-white/80 whitespace-nowrap">
                                {p.stock === null ? '∞' : p.stock}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setApiProductForm({
                                        id: p.id,
                                        productType: p.product_type,
                                        category: p.category,
                                        title: p.title,
                                        description: p.description,
                                        price: String(p.price),
                                        stock: p.stock === null ? '' : String(p.stock),
                                        isActive: p.is_active,
                                      })
                                    }
                                    className="min-h-[30px] px-2.5 rounded-lg bg-[#262626] hover:bg-[#343434] text-white font-bold"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await kamojekApi.adminDeleteProduct(p.id);
                                        flashNotice(`Produk ${p.title} dihapus dari backend.`);
                                        void refreshBackendAdminData();
                                      } catch (err) {
                                        flashNotice(err instanceof Error ? err.message : 'Gagal menghapus produk.');
                                      }
                                    }}
                                    className="min-h-[30px] px-2.5 rounded-lg bg-[#331E20] hover:bg-[#46272A] text-[#FCA5A5] font-bold"
                                  >
                                    Hapus
                                  </button>
                                </div>
                              </td>
                            </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {false && (
                  <>
                    <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-white/60">
                    Kelola katalog <strong className="text-white">Jual Desain</strong> (tampilan aplikasi).
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDesign(null);
                      setDesignModalOpen(true);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] text-xs font-extrabold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Desain</span>
                  </button>
                </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {designCatalog.map((item) => {
                    const isActive = item.active !== false;
                    const stockLabel =
                      typeof item.stock === 'number'
                        ? item.stock === 0
                          ? 'Stok Habis'
                          : `Stok ${item.stock}`
                        : 'Stok Tak Terbatas';
                    return (
                      <article
                        key={item.id}
                        className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4 flex flex-col gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-16 h-20 rounded-xl overflow-hidden bg-[#141414] border border-white/10 shrink-0">
                            <DesignArtworkPreview item={item} className="w-full h-full" />
                          </div>
                          <div className="flex-1 min-w-0 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11px] text-white/50 truncate">
                                Contoh · {item.category} · {item.formats.join(' / ')}
                              </div>
                              <h3 className="text-sm font-extrabold text-white mt-0.5 truncate">
                                {item.title}
                              </h3>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span
                                  className={`px-2 py-0.5 rounded font-bold tabular-nums ${
                                    item.stock === 0
                                      ? 'bg-[#331E20] text-[#FCA5A5]'
                                      : 'bg-[#242424] text-white/75'
                                  }`}
                                >
                                  {stockLabel}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-[#242424] text-white/70 truncate max-w-[175px]">
                                  <Mail className="w-2.5 h-2.5 inline mr-1 text-emerald-400" />
                                  {item.deliveryFileName
                                    ? `${item.deliveryFileName}${
                                        item.deliveryFileSizeBytes
                                          ? ` (${formatBytesLabel(item.deliveryFileSizeBytes)})`
                                          : ''
                                      }`
                                    : 'Paket simulasi otomatis'}
                                </span>
                              </div>
                            </div>
                            <div className="shrink-0">
                              <PromoPriceBlock
                                price={item.price}
                                originalPrice={item.originalPrice}
                                promoPrice={item.promoPrice}
                                size="sm"
                                align="right"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                          <button
                            type="button"
                            onClick={() => {
                              onDesignCatalogChange(
                                designCatalog.map((d) =>
                                  d.id === item.id ? { ...d, active: !isActive } : d
                                )
                              );
                              onLogAdminAction(
                                'produk',
                                `${!isActive ? 'Aktifkan' : 'Nonaktifkan'} Desain`,
                                item.title
                              );
                              flashNotice(
                                `${item.title} ${!isActive ? 'diaktifkan' : 'dinonaktifkan'}.`
                              );
                            }}
                            className={`text-xs font-bold ${
                              isActive ? 'text-emerald-400' : 'text-white/45'
                            }`}
                          >
                            {isActive ? 'Aktif (tampil)' : 'Nonaktif (disembunyikan)'}
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDesign(item);
                                setDesignModalOpen(true);
                              }}
                              className="min-h-[36px] px-3 rounded-lg bg-[#262626] hover:bg-[#343434] text-xs font-bold text-white flex items-center gap-1"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  title: 'Hapus produk desain?',
                                  message: `Produk "${item.title}" akan dihapus dari katalog lokal.`,
                                  onConfirm: () => {
                                    onDesignCatalogChange(designCatalog.filter((d) => d.id !== item.id));
                                    onLogAdminAction('produk', 'Hapus Produk Desain', item.title);
                                    setDeleteTarget(null);
                                    flashNotice(`Produk "${item.title}" dihapus.`);
                                  },
                                })
                              }
                              className="w-9 h-9 rounded-lg bg-[#331E20] hover:bg-[#46272A] flex items-center justify-center text-[#FCA5A5]"
                              aria-label={`Hapus ${item.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 5. JASA DESAIN */}
            {tab === 'jasa' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-white/60">
                    Kelola paket <strong className="text-white">Jasa Desain</strong> (data contoh). Perubahan langsung muncul di form pengguna.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingService(null);
                      setServiceModalOpen(true);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] text-xs font-extrabold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Jasa</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {designServices.map((pkg) => {
                    const isActive = pkg.active !== false;
                    return (
                      <article
                        key={pkg.id}
                        className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] text-white/50">
                              Contoh · Estimasi {pkg.etaDays}
                            </div>
                            <h3 className="text-base font-extrabold text-white mt-0.5 truncate">
                              {pkg.title}
                            </h3>
                          </div>
                          <div className="shrink-0">
                            <ServicePromoRange
                              priceMin={pkg.priceMin}
                              priceMax={pkg.priceMax}
                              originalPriceMin={pkg.originalPriceMin}
                              originalPriceMax={pkg.originalPriceMax}
                            />
                          </div>
                        </div>
                        <p className="text-xs text-white/65 leading-relaxed">{pkg.description}</p>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                          <button
                            type="button"
                            onClick={() => {
                              onDesignServicesChange(
                                designServices.map((s) =>
                                  s.id === pkg.id ? { ...s, active: !isActive } : s
                                )
                              );
                              onLogAdminAction('produk', `${!isActive ? 'Aktifkan' : 'Nonaktifkan'} Jasa Desain`, pkg.title);
                              flashNotice(
                                `Paket ${pkg.title} ${!isActive ? 'diaktifkan' : 'dinonaktifkan'}.`
                              );
                            }}
                            className={`text-xs font-bold ${
                              isActive ? 'text-emerald-400' : 'text-white/45'
                            }`}
                          >
                            {isActive ? 'Aktif' : 'Nonaktif'}
                          </button>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingService(pkg);
                                setServiceModalOpen(true);
                              }}
                              className="min-h-[36px] px-3 rounded-lg bg-[#262626] hover:bg-[#343434] text-xs font-bold text-white flex items-center gap-1"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  title: 'Hapus paket jasa?',
                                  message: `Paket "${pkg.title}" akan dihapus dari daftar lokal.`,
                                  onConfirm: () => {
                                    onDesignServicesChange(designServices.filter((s) => s.id !== pkg.id));
                                    onLogAdminAction('produk', 'Hapus Jasa Desain', pkg.title);
                                    setDeleteTarget(null);
                                    flashNotice(`Paket "${pkg.title}" dihapus.`);
                                  },
                                })
                              }
                              className="w-9 h-9 rounded-lg bg-[#331E20] hover:bg-[#46272A] flex items-center justify-center text-[#FCA5A5]"
                              aria-label={`Hapus ${pkg.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 6. EBOOK */}
            {tab === 'ebook' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-white/60">
                    Kelola katalog <strong className="text-white">Jual Ebook</strong> (data contoh). Perubahan langsung tercermin di halaman pengguna.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEbook(null);
                      setEbookModalOpen(true);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] text-xs font-extrabold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Ebook</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {ebookCatalog.map((ebk) => {
                    const isActive = ebk.active !== false;
                    const stockLabel =
                      typeof ebk.stock === 'number'
                        ? ebk.stock === 0
                          ? 'Stok Habis'
                          : `Stok ${ebk.stock}`
                        : 'Stok Tak Terbatas';
                    return (
                      <article
                        key={ebk.id}
                        className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4 flex flex-col gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-16 h-20 rounded-xl overflow-hidden bg-[#141414] border border-white/10 shrink-0">
                            <EbookCoverPreview ebook={ebk} className="w-full h-full" />
                          </div>
                          <div className="flex-1 min-w-0 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11px] text-white/50 tabular-nums truncate">
                                Contoh · {ebk.category} · {ebk.pages} hal · {ebk.formats.join('/')}
                              </div>
                              <h3 className="text-sm font-extrabold text-white mt-0.5 truncate">
                                {ebk.title}
                              </h3>
                              <div className="text-xs text-white/55 truncate mt-0.5">{ebk.author}</div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span
                                  className={`px-2 py-0.5 rounded font-bold tabular-nums ${
                                    ebk.stock === 0
                                      ? 'bg-[#331E20] text-[#FCA5A5]'
                                      : 'bg-[#242424] text-white/75'
                                  }`}
                                >
                                  {stockLabel}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-[#242424] text-white/70 truncate max-w-[175px]">
                                  <Mail className="w-2.5 h-2.5 inline mr-1 text-emerald-400" />
                                  {ebk.deliveryFileName
                                    ? `${ebk.deliveryFileName}${
                                        ebk.deliveryFileSizeBytes
                                          ? ` (${formatBytesLabel(ebk.deliveryFileSizeBytes)})`
                                          : ''
                                      }`
                                    : 'PDF simulasi otomatis'}
                                </span>
                              </div>
                            </div>
                            <div className="shrink-0">
                              <PromoPriceBlock
                                price={ebk.price}
                                originalPrice={ebk.originalPrice}
                                promoPrice={ebk.promoPrice}
                                size="sm"
                                align="right"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                          <button
                            type="button"
                            onClick={() => {
                              onEbookCatalogChange(
                                ebookCatalog.map((e) =>
                                  e.id === ebk.id ? { ...e, active: !isActive } : e
                                )
                              );
                              onLogAdminAction(
                                'produk',
                                `${!isActive ? 'Aktifkan' : 'Nonaktifkan'} Ebook`,
                                ebk.title
                              );
                              flashNotice(
                                `${ebk.title} ${!isActive ? 'diaktifkan' : 'dinonaktifkan'}.`
                              );
                            }}
                            className={`text-xs font-bold ${
                              isActive ? 'text-emerald-400' : 'text-white/45'
                            }`}
                          >
                            {isActive ? 'Aktif (tampil)' : 'Nonaktif (disembunyikan)'}
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEbook(ebk);
                                setEbookModalOpen(true);
                              }}
                              className="min-h-[36px] px-3 rounded-lg bg-[#262626] hover:bg-[#343434] text-xs font-bold text-white flex items-center gap-1"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  title: 'Hapus ebook?',
                                  message: `Ebook "${ebk.title}" akan dihapus dari katalog lokal.`,
                                  onConfirm: () => {
                                    onEbookCatalogChange(ebookCatalog.filter((e) => e.id !== ebk.id));
                                    onLogAdminAction('produk', 'Hapus Ebook', ebk.title);
                                    setDeleteTarget(null);
                                    flashNotice(`Ebook "${ebk.title}" dihapus.`);
                                  },
                                })
                              }
                              className="w-9 h-9 rounded-lg bg-[#331E20] hover:bg-[#46272A] flex items-center justify-center text-[#FCA5A5]"
                              aria-label={`Hapus ${ebk.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 6B. PRODUK VIDEO */}
            {tab === 'video' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-white/60">
                    Kelola katalog <strong className="text-white">Jual Video</strong> (data contoh). Harga asli &amp; harga promo langsung tampil di halaman pengguna.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingVideo(null);
                      setVideoModalOpen(true);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] text-xs font-extrabold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Video</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {videoCatalog.map((vid) => {
                    const isActive = vid.active !== false;
                    const stockLabel =
                      typeof vid.stock === 'number'
                        ? vid.stock === 0
                          ? 'Stok Habis'
                          : `Stok ${vid.stock}`
                        : 'Stok Tak Terbatas';
                    return (
                      <article
                        key={vid.id}
                        className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4 flex flex-col gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-24 aspect-video rounded-xl overflow-hidden bg-[#141414] border border-white/10 shrink-0">
                            <VideoArtworkPreview video={vid} className="w-full h-full" />
                          </div>
                          <div className="flex-1 min-w-0 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11px] text-white/50 tabular-nums truncate">
                                Contoh · {vid.category} · {vid.duration} · {vid.formats.join('/')} {vid.resolution}
                              </div>
                              <h3 className="text-sm font-extrabold text-white mt-0.5 truncate">
                                {vid.title}
                              </h3>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span
                                  className={`px-2 py-0.5 rounded font-bold tabular-nums ${
                                    vid.stock === 0
                                      ? 'bg-[#331E20] text-[#FCA5A5]'
                                      : 'bg-[#242424] text-white/75'
                                  }`}
                                >
                                  {stockLabel}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-[#242424] text-white/70 truncate max-w-[165px]">
                                  <Mail className="w-2.5 h-2.5 inline mr-1 text-emerald-400" />
                                  {vid.deliveryFileName
                                    ? `${vid.deliveryFileName}${
                                        vid.deliveryFileSizeBytes
                                          ? ` (${formatBytesLabel(vid.deliveryFileSizeBytes)})`
                                          : ''
                                      }`
                                    : 'MP4 simulasi otomatis'}
                                </span>
                              </div>
                            </div>
                            <div className="shrink-0">
                              <PromoPriceBlock
                                price={vid.price}
                                originalPrice={vid.originalPrice}
                                promoPrice={vid.promoPrice}
                                size="sm"
                                align="right"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                          <button
                            type="button"
                            onClick={() => {
                              onVideoCatalogChange(
                                videoCatalog.map((v) =>
                                  v.id === vid.id ? { ...v, active: !isActive } : v
                                )
                              );
                              onLogAdminAction(
                                'produk',
                                `${!isActive ? 'Aktifkan' : 'Nonaktifkan'} Video`,
                                vid.title
                              );
                              flashNotice(
                                `${vid.title} ${!isActive ? 'diaktifkan' : 'dinonaktifkan'}.`
                              );
                            }}
                            className={`text-xs font-bold ${
                              isActive ? 'text-emerald-400' : 'text-white/45'
                            }`}
                          >
                            {isActive ? 'Aktif (tampil)' : 'Nonaktif (disembunyikan)'}
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingVideo(vid);
                                setVideoModalOpen(true);
                              }}
                              className="min-h-[36px] px-3 rounded-lg bg-[#262626] hover:bg-[#343434] text-xs font-bold text-white flex items-center gap-1"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  title: 'Hapus produk video?',
                                  message: `Video "${vid.title}" akan dihapus dari katalog lokal.`,
                                  onConfirm: () => {
                                    onVideoCatalogChange(videoCatalog.filter((v) => v.id !== vid.id));
                                    onLogAdminAction('produk', 'Hapus Produk Video', vid.title);
                                    setDeleteTarget(null);
                                    flashNotice(`Video "${vid.title}" dihapus.`);
                                  },
                                })
                              }
                              className="w-9 h-9 rounded-lg bg-[#331E20] hover:bg-[#46272A] flex items-center justify-center text-[#FCA5A5]"
                              aria-label={`Hapus ${vid.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 6C. JASA VIDEO */}
            {tab === 'jasa_video' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-white/60">
                    Kelola paket <strong className="text-white">Jasa Video</strong> (data contoh). Harga asli &amp; harga promo langsung muncul di form pengguna.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingVideoService(null);
                      setVideoServiceModalOpen(true);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] text-xs font-extrabold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Jasa Video</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {videoServices.map((pkg) => {
                    const isActive = pkg.active !== false;
                    return (
                      <article
                        key={pkg.id}
                        className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] text-white/50">
                              Contoh · Estimasi {pkg.etaDays}
                            </div>
                            <h3 className="text-base font-extrabold text-white mt-0.5 truncate">
                              {pkg.title}
                            </h3>
                          </div>
                          <div className="shrink-0">
                            <ServicePromoRange
                              priceMin={pkg.priceMin}
                              priceMax={pkg.priceMax}
                              originalPriceMin={pkg.originalPriceMin}
                              originalPriceMax={pkg.originalPriceMax}
                            />
                          </div>
                        </div>
                        <p className="text-xs text-white/65 leading-relaxed">{pkg.description}</p>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                          <button
                            type="button"
                            onClick={() => {
                              onVideoServicesChange(
                                videoServices.map((s) =>
                                  s.id === pkg.id ? { ...s, active: !isActive } : s
                                )
                              );
                              onLogAdminAction('produk', `${!isActive ? 'Aktifkan' : 'Nonaktifkan'} Jasa Video`, pkg.title);
                              flashNotice(
                                `Paket ${pkg.title} ${!isActive ? 'diaktifkan' : 'dinonaktifkan'}.`
                              );
                            }}
                            className={`text-xs font-bold ${
                              isActive ? 'text-emerald-400' : 'text-white/45'
                            }`}
                          >
                            {isActive ? 'Aktif' : 'Nonaktif'}
                          </button>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingVideoService(pkg);
                                setVideoServiceModalOpen(true);
                              }}
                              className="min-h-[36px] px-3 rounded-lg bg-[#262626] hover:bg-[#343434] text-xs font-bold text-white flex items-center gap-1"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  title: 'Hapus paket jasa video?',
                                  message: `Paket "${pkg.title}" akan dihapus dari daftar lokal.`,
                                  onConfirm: () => {
                                    onVideoServicesChange(videoServices.filter((s) => s.id !== pkg.id));
                                    onLogAdminAction('produk', 'Hapus Jasa Video', pkg.title);
                                    setDeleteTarget(null);
                                    flashNotice(`Paket "${pkg.title}" dihapus.`);
                                  },
                                })
                              }
                              className="w-9 h-9 rounded-lg bg-[#331E20] hover:bg-[#46272A] flex items-center justify-center text-[#FCA5A5]"
                              aria-label={`Hapus ${pkg.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 7. HARGA / TARIF */}
            {tab === 'tarif' && (
              <div className="space-y-5">
                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-extrabold text-white">
                        Tarif Default Indonesia (Lokal)
                      </h2>
                      <p className="text-xs text-white/55 mt-0.5">
                        Dipakai untuk Motor, Mobil, Kurir, dan Food bila kota belum punya tarif khusus. Belum terhubung backend.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftTariffs(DEFAULT_INDONESIA_TARIFFS);
                        setDraftFoodFee('2000');
                        setDraftFareStepMotor('1000');
                        setDraftFareStepKurir('1000');
                        setDraftFareStepMobil('2000');
                        setDraftCommissionPercent(String(DEFAULT_APP_COMMISSION_PERCENT));
                        setFareStepError(null);
                        setCommissionError(null);
                        onResetDefaultTariffs();
                        onLogAdminAction(
                          'tarif',
                          'Reset Tarif, Langkah Tawar & Potongan Driver',
                          `Default Indonesia, tawar Motor/Kurir Rp1.000, Mobil Rp2.000, potongan ${DEFAULT_APP_COMMISSION_PERCENT}%`
                        );
                        flashNotice(`Tarif, langkah tawar (Motor/Kurir Rp1.000, Mobil Rp2.000) & potongan (${DEFAULT_APP_COMMISSION_PERCENT}%) dikembalikan ke default.`);
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-[#262626] hover:bg-[#343434] text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Default</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {VEHICLE_OPTIONS.map((v) => {
                      const t = draftTariffs[v.id];
                      return (
                        <div
                          key={v.id}
                          className="rounded-xl bg-[#222222] border border-white/[0.06] p-3.5 space-y-2.5"
                        >
                          <div className="text-sm font-extrabold text-white">{v.name}</div>
                          <div className="grid grid-cols-3 gap-2">
                            {(['baseFare', 'perKmRate', 'minFare'] as (keyof VehicleTariff)[]).map(
                              (field) => (
                                <label key={field} className="block space-y-1">
                                  <span className="text-[11px] text-white/55">
                                    {field === 'baseFare'
                                      ? 'Dasar'
                                      : field === 'perKmRate'
                                        ? 'Per km'
                                        : 'Minimum'}
                                  </span>
                                  <input
                                    type="number"
                                    min="0"
                                    value={t[field]}
                                    onChange={(e) =>
                                      handleUpdateTariffField(v.id, field, e.target.value)
                                    }
                                    className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#2C2C2C] border border-white/[0.08] text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#E51E2B]"
                                  />
                                </label>
                              )
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-3 border-t border-white/[0.07]">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-white/80">
                          Biaya layanan Food (Rp)
                        </span>
                        <input
                          type="number"
                          min="0"
                          value={draftFoodFee}
                          onChange={(e) => setDraftFoodFee(e.target.value)}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#262626] border border-white/[0.08] text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#E51E2B]"
                        />
                      </label>

                      <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                        <div className="text-xs font-semibold text-white/80">
                          Langkah tawar +/- (Rp)
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <label className="block">
                            <span className="block text-[10px] font-bold text-white/60 mb-0.5">Motor</span>
                            <input
                              id="admin-fare-step-motor-input"
                              type="number"
                              min="1"
                              step="100"
                              value={draftFareStepMotor}
                              onChange={(e) => {
                                setDraftFareStepMotor(e.target.value);
                                setFareStepError(null);
                              }}
                              className="w-full min-h-[40px] px-2 rounded-xl bg-[#262626] border border-white/[0.08] text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#E51E2B]"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[10px] font-bold text-white/60 mb-0.5">Kurir</span>
                            <input
                              id="admin-fare-step-kurir-input"
                              type="number"
                              min="1"
                              step="100"
                              value={draftFareStepKurir}
                              onChange={(e) => {
                                setDraftFareStepKurir(e.target.value);
                                setFareStepError(null);
                              }}
                              className="w-full min-h-[40px] px-2 rounded-xl bg-[#262626] border border-white/[0.08] text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#E51E2B]"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[10px] font-bold text-white/60 mb-0.5">Mobil</span>
                            <input
                              id="admin-fare-step-mobil-input"
                              type="number"
                              min="1"
                              step="100"
                              value={draftFareStepMobil}
                              onChange={(e) => {
                                setDraftFareStepMobil(e.target.value);
                                setFareStepError(null);
                              }}
                              className="w-full min-h-[40px] px-2 rounded-xl bg-[#262626] border border-white/[0.08] text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#E51E2B]"
                            />
                          </label>
                        </div>
                        <p className="text-[11px] text-white/60">
                          Default: Motor/Kurir Rp1.000, Mobil Rp2.000.
                        </p>
                        {fareStepError && (
                          <p className="text-xs font-semibold text-[#FF6B74]">{fareStepError}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="admin-commission-percent-input" className="block text-xs font-semibold text-white/80">
                          Potongan Aplikasi Driver (%)
                        </label>
                        <input
                          id="admin-commission-percent-input"
                          type="number"
                          min="0"
                          max="50"
                          step="0.5"
                          value={draftCommissionPercent}
                          onChange={(e) => {
                            setDraftCommissionPercent(e.target.value);
                            setCommissionError(null);
                          }}
                          placeholder="Contoh: 15"
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#262626] border border-white/[0.08] text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#E51E2B]"
                        />
                        <p className="text-[11px] text-white/60">
                          Langsung memotong tarif kotor di Mode Driver (0–50%).
                        </p>
                        {commissionError && (
                          <p className="text-xs font-semibold text-[#FF6B74]">{commissionError}</p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const fee = Math.max(0, Number(draftFoodFee) || 0);
                        const parseStep = (raw: string) => {
                          const cleaned = raw.trim().replace(/[.,_\s]/g, '');
                          const val = cleaned ? Number(cleaned) : NaN;
                          return Number.isFinite(val) && val > 0 ? Math.max(1, Math.round(val)) : NaN;
                        };
                        const stepMotor = parseStep(draftFareStepMotor);
                        const stepKurir = parseStep(draftFareStepKurir);
                        const stepMobil = parseStep(draftFareStepMobil);
                        if (!Number.isFinite(stepMotor) || !Number.isFinite(stepKurir) || !Number.isFinite(stepMobil)) {
                          setFareStepError(
                            'Langkah tawar Motor, Kurir, dan Mobil harus angka positif lebih dari 0.'
                          );
                          return;
                        }
                        const parsedCommission = Number(draftCommissionPercent.replace(',', '.'));
                        if (!Number.isFinite(parsedCommission) || parsedCommission < 0 || parsedCommission > 50) {
                          setCommissionError('Potongan aplikasi harus antara 0% sampai 50%.');
                          return;
                        }
                        const nextSteps: FareBidSteps = {
                          motor: stepMotor,
                          kurir: stepKurir,
                          mobil: stepMobil,
                        };
                        const normalizedCommission = Math.round(parsedCommission * 10) / 10;
                        setFareStepError(null);
                        setCommissionError(null);
                        setDraftFareStepMotor(String(stepMotor));
                        setDraftFareStepKurir(String(stepKurir));
                        setDraftFareStepMobil(String(stepMobil));
                        setDraftCommissionPercent(String(normalizedCommission));
                        onSaveDefaultTariffs(
                          draftTariffs,
                          Math.round(fee),
                          nextSteps,
                          normalizedCommission
                        );
                        if (hasBackendJwt) {
                          void Promise.all([
                            ...(['motor', 'mobil', 'kurir'] as const).map((svc) =>
                              kamojekApi.adminSaveTariff({
                                regionCode: 'indonesia',
                                regionName: 'Indonesia (Default)',
                                serviceType: svc,
                                baseFare: draftTariffs[svc].baseFare,
                                perKmRate: draftTariffs[svc].perKmRate,
                                minFare: draftTariffs[svc].minFare,
                                serviceFee: 0,
                                isActive: true,
                              })
                            ),
                            kamojekApi.adminSaveTariff({
                              regionCode: 'indonesia',
                              regionName: 'Indonesia (Default)',
                              serviceType: 'food',
                              baseFare: draftTariffs.motor.baseFare,
                              perKmRate: draftTariffs.motor.perKmRate,
                              minFare: draftTariffs.motor.minFare,
                              serviceFee: Math.round(fee),
                              isActive: true,
                            }),
                          ]).then(() => void refreshBackendAdminData());
                        }
                        onLogAdminAction(
                          'tarif',
                          'Simpan Tarif, Langkah Tawar & Potongan',
                          `Food fee ${formatRupiah(Math.round(fee))} · Motor ${formatRupiah(stepMotor)} · Kurir ${formatRupiah(stepKurir)} · Mobil ${formatRupiah(stepMobil)} · Potongan ${normalizedCommission}%`
                        );
                        flashNotice(
                          `Tarif, langkah tawar (Motor ${formatRupiah(stepMotor)}, Kurir ${formatRupiah(stepKurir)}, Mobil ${formatRupiah(stepMobil)}) & potongan (${normalizedCommission}%) tersimpan.`
                        );
                      }}
                      className="min-h-[46px] px-6 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] text-sm font-extrabold text-white whitespace-nowrap shrink-0"
                    >
                      Simpan Tarif
                    </button>
                  </div>

                  {/* Preview kalkulasi potongan aplikasi */}
                  {(() => {
                    const previewPct = Math.min(
                      50,
                      Math.max(0, Number(draftCommissionPercent.replace(',', '.')) || 0)
                    );
                    const sample = calculateDriverCommission(20000, previewPct);
                    return (
                      <div className="rounded-xl bg-[#222222] border border-white/[0.06] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-white/70">
                          Simulasi order <strong className="text-white tabular-nums">{formatRupiah(sample.grossFare)}</strong>:
                        </span>
                        <div className="flex flex-wrap items-center gap-3 tabular-nums">
                          <span className="text-amber-300 font-bold">
                            Potongan {sample.commissionPercent}% (-{formatRupiah(sample.commissionAmount)})
                          </span>
                          <span className="text-emerald-400 font-extrabold">
                            Bersih Driver: {formatRupiah(sample.netEarnings)}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {hasBackendJwt && (
                  <div className="rounded-2xl bg-[#1A1A1A] border border-emerald-500/25 p-5 space-y-4">
                    <div>
                      <h3 className="text-sm font-extrabold text-white">
                        Tarif Wilayah / Kota &amp; Layanan (Backend Live · {apiTariffs.length})
                      </h3>
                      <p className="text-xs text-white/55 mt-0.5">
                        Atur tarif khusus per wilayah/kota di server backend (Motor, Mobil, Kurir, Food).
                      </p>
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          await kamojekApi.adminSaveTariff({
                            regionCode: newTariffRegionCode.trim().toLowerCase(),
                            regionName: newTariffRegionName.trim() || newTariffRegionCode.trim(),
                            serviceType: newTariffService,
                            baseFare: Math.max(0, Number(newTariffBase) || 0),
                            perKmRate: Math.max(0, Number(newTariffPerKm) || 0),
                            minFare: Math.max(0, Number(newTariffMin) || 0),
                            serviceFee: Math.max(0, Number(newTariffFee) || 0),
                            isActive: true,
                          });
                          flashNotice(`Tarif wilayah ${newTariffRegionName} (${newTariffService}) disimpan ke backend.`);
                          void refreshBackendAdminData();
                        } catch (err) {
                          flashNotice(err instanceof Error ? err.message : 'Gagal menyimpan tarif wilayah.');
                        }
                      }}
                      className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-xs items-end"
                    >
                      <label className="block space-y-1">
                        <span className="text-[11px] text-white/60">Kode Wilayah</span>
                        <input
                          required
                          value={newTariffRegionCode}
                          onChange={(e) => setNewTariffRegionCode(e.target.value)}
                          placeholder="jakarta"
                          className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#262626] border border-white/10 text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-white/60">Nama Kota</span>
                        <input
                          required
                          value={newTariffRegionName}
                          onChange={(e) => setNewTariffRegionName(e.target.value)}
                          placeholder="Jakarta"
                          className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#262626] border border-white/10 text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-white/60">Layanan</span>
                        <select
                          value={newTariffService}
                          onChange={(e) =>
                            setNewTariffService(e.target.value as 'motor' | 'mobil' | 'kurir' | 'food')
                          }
                          className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#262626] border border-white/10 text-white"
                        >
                          <option value="motor">Motor</option>
                          <option value="mobil">Mobil</option>
                          <option value="kurir">Kurir</option>
                          <option value="food">Food</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-white/60">Dasar</span>
                        <input
                          type="number"
                          min="0"
                          value={newTariffBase}
                          onChange={(e) => setNewTariffBase(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#262626] border border-white/10 text-white tabular-nums"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-white/60">Per km</span>
                        <input
                          type="number"
                          min="0"
                          value={newTariffPerKm}
                          onChange={(e) => setNewTariffPerKm(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#262626] border border-white/10 text-white tabular-nums"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-white/60">Minimum</span>
                        <input
                          type="number"
                          min="0"
                          value={newTariffMin}
                          onChange={(e) => setNewTariffMin(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#262626] border border-white/10 text-white tabular-nums"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-white/60">Fee</span>
                        <input
                          type="number"
                          min="0"
                          value={newTariffFee}
                          onChange={(e) => setNewTariffFee(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#262626] border border-white/10 text-white tabular-nums"
                        />
                      </label>
                      <button
                        type="submit"
                        className="min-h-[38px] px-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] font-extrabold text-white"
                      >
                        Simpan Wilayah
                      </button>
                    </form>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-white/50 border-b border-white/[0.06]">
                          <tr>
                            <th className="py-2 px-3 font-semibold">Wilayah</th>
                            <th className="py-2 px-3 font-semibold">Layanan</th>
                            <th className="py-2 px-3 font-semibold text-right">Dasar</th>
                            <th className="py-2 px-3 font-semibold text-right">Per Km</th>
                            <th className="py-2 px-3 font-semibold text-right">Minimum</th>
                            <th className="py-2 px-3 font-semibold text-right">Fee</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {apiTariffs.map((t) => (
                            <tr key={t.id} className="hover:bg-white/[0.03]">
                              <td className="py-2 px-3 font-bold text-white">
                                {t.region_name} <span className="text-white/45 font-mono">({t.region_code})</span>
                              </td>
                              <td className="py-2 px-3 uppercase font-semibold text-white/80">{t.service_type}</td>
                              <td className="py-2 px-3 text-right tabular-nums">{formatRupiah(t.base_fare)}</td>
                              <td className="py-2 px-3 text-right tabular-nums">{formatRupiah(t.per_km_rate)}</td>
                              <td className="py-2 px-3 text-right tabular-nums">{formatRupiah(t.min_fare)}</td>
                              <td className="py-2 px-3 text-right tabular-nums">{formatRupiah(t.service_fee)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Read-only summary for Desain / Jasa / Ebook / Video */}
                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-5 space-y-3">
                  <h3 className="text-sm font-extrabold text-white">
                    Ringkasan harga Desain, Jasa, Ebook &amp; Video (contoh)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setTab('desain')}
                      className="text-left rounded-xl bg-[#222222] hover:bg-[#2A2A2A] p-3.5 space-y-1 transition-colors"
                    >
                      <div className="text-white/55">Produk Desain ({designCatalog.length})</div>
                      <div className="font-extrabold text-white tabular-nums">
                        {formatRupiah(Math.min(...designCatalog.map((d) => d.price), 0))} –{' '}
                        {formatRupiah(Math.max(...designCatalog.map((d) => d.price), 0))}
                      </div>
                      <div className="text-[#FF6B74] font-semibold">Ubah harga/promo →</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('jasa')}
                      className="text-left rounded-xl bg-[#222222] hover:bg-[#2A2A2A] p-3.5 space-y-1 transition-colors"
                    >
                      <div className="text-white/55">Jasa Desain ({designServices.length})</div>
                      <div className="font-extrabold text-white tabular-nums">
                        {formatRupiah(Math.min(...designServices.map((s) => s.priceMin), 0))} –{' '}
                        {formatRupiah(Math.max(...designServices.map((s) => s.priceMax), 0))}
                      </div>
                      <div className="text-[#FF6B74] font-semibold">Ubah kisaran/promo →</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('ebook')}
                      className="text-left rounded-xl bg-[#222222] hover:bg-[#2A2A2A] p-3.5 space-y-1 transition-colors"
                    >
                      <div className="text-white/55">Jual Ebook ({ebookCatalog.length})</div>
                      <div className="font-extrabold text-white tabular-nums">
                        {formatRupiah(Math.min(...ebookCatalog.map((e) => e.price), 0))} –{' '}
                        {formatRupiah(Math.max(...ebookCatalog.map((e) => e.price), 0))}
                      </div>
                      <div className="text-[#FF6B74] font-semibold">Ubah harga/promo →</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('video')}
                      className="text-left rounded-xl bg-[#222222] hover:bg-[#2A2A2A] p-3.5 space-y-1 transition-colors"
                    >
                      <div className="text-white/55">Produk Video ({videoCatalog.length})</div>
                      <div className="font-extrabold text-white tabular-nums">
                        {formatRupiah(Math.min(...videoCatalog.map((v) => v.price), 0))} –{' '}
                        {formatRupiah(Math.max(...videoCatalog.map((v) => v.price), 0))}
                      </div>
                      <div className="text-[#FF6B74] font-semibold">Ubah harga/promo →</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('jasa_video')}
                      className="text-left rounded-xl bg-[#222222] hover:bg-[#2A2A2A] p-3.5 space-y-1 transition-colors"
                    >
                      <div className="text-white/55">Jasa Video ({videoServices.length})</div>
                      <div className="font-extrabold text-white tabular-nums">
                        {formatRupiah(Math.min(...videoServices.map((s) => s.priceMin), 0))} –{' '}
                        {formatRupiah(Math.max(...videoServices.map((s) => s.priceMax), 0))}
                      </div>
                      <div className="text-[#FF6B74] font-semibold">Ubah kisaran/promo →</div>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 8. PROMO */}
            {tab === 'promo' && (
              <div className="space-y-4">
                {hasBackendJwt && (
                  <div className="rounded-2xl bg-[#1A1A1A] border border-emerald-500/25 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-extrabold text-white">
                          Promo Aktif Backend (Validasi Checkout &amp; Kuota · {apiPromos.length})
                        </h2>
                        <p className="text-[11px] text-white/55">
                          Kelola kode promo resmi yang langsung divalidasi backend saat pelanggan checkout.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setApiPromoForm({
                            code: '',
                            title: '',
                            discountPercent: '15',
                            maxDiscount: '15000',
                            minOrderAmount: '20000',
                            serviceScope: 'semua',
                            validUntil: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
                            maxQuota: '100',
                            isActive: true,
                          })
                        }
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-xs font-extrabold text-white flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah Promo Backend</span>
                      </button>
                    </div>

                    {apiPromoForm && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          try {
                            await kamojekApi.adminSavePromo({
                              id: apiPromoForm.id,
                              code: apiPromoForm.code.trim().toUpperCase(),
                              title: apiPromoForm.title.trim(),
                              discountPercent: Math.min(90, Math.max(1, Number(apiPromoForm.discountPercent) || 10)),
                              maxDiscount: apiPromoForm.maxDiscount.trim() ? Number(apiPromoForm.maxDiscount) : null,
                              minOrderAmount: Math.max(0, Number(apiPromoForm.minOrderAmount) || 0),
                              serviceScope: apiPromoForm.serviceScope,
                              validUntil: new Date(`${apiPromoForm.validUntil}T23:59:59.000Z`).toISOString(),
                              maxQuota: apiPromoForm.maxQuota.trim() ? Number(apiPromoForm.maxQuota) : null,
                              isActive: apiPromoForm.isActive,
                            });
                            flashNotice(`Promo ${apiPromoForm.code.toUpperCase()} disimpan ke backend.`);
                            setApiPromoForm(null);
                            void refreshBackendAdminData();
                          } catch (err) {
                            flashNotice(err instanceof Error ? err.message : 'Gagal menyimpan promo.');
                          }
                        }}
                        className="rounded-xl bg-[#222222] border border-white/10 p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs"
                      >
                        <input
                          required
                          value={apiPromoForm.code}
                          onChange={(e) =>
                            setApiPromoForm((p) => (p ? { ...p, code: e.target.value.toUpperCase() } : p))
                          }
                          placeholder="KODEPROMO"
                          className="min-h-[38px] px-3 rounded-lg bg-[#2A2A2A] border border-white/10 text-white font-mono uppercase"
                        />
                        <input
                          required
                          value={apiPromoForm.title}
                          onChange={(e) =>
                            setApiPromoForm((p) => (p ? { ...p, title: e.target.value } : p))
                          }
                          placeholder="Judul promo"
                          className="sm:col-span-2 min-h-[38px] px-3 rounded-lg bg-[#2A2A2A] border border-white/10 text-white"
                        />
                        <select
                          value={apiPromoForm.serviceScope}
                          onChange={(e) =>
                            setApiPromoForm((p) =>
                              p ? { ...p, serviceScope: e.target.value as ApiPromo['service_scope'] } : p
                            )
                          }
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#2A2A2A] border border-white/10 text-white"
                        >
                          <option value="semua">Semua Layanan</option>
                          <option value="motor">Motor</option>
                          <option value="mobil">Mobil</option>
                          <option value="kurir">Kurir</option>
                          <option value="food">Food</option>
                          <option value="desain">Desain</option>
                        </select>
                        <input
                          type="number"
                          min="1"
                          max="90"
                          value={apiPromoForm.discountPercent}
                          onChange={(e) =>
                            setApiPromoForm((p) => (p ? { ...p, discountPercent: e.target.value } : p))
                          }
                          placeholder="Diskon (%)"
                          className="min-h-[38px] px-3 rounded-lg bg-[#2A2A2A] border border-white/10 text-white tabular-nums"
                        />
                        <input
                          type="number"
                          min="0"
                          value={apiPromoForm.maxDiscount}
                          onChange={(e) =>
                            setApiPromoForm((p) => (p ? { ...p, maxDiscount: e.target.value } : p))
                          }
                          placeholder="Maks diskon (Rp)"
                          className="min-h-[38px] px-3 rounded-lg bg-[#2A2A2A] border border-white/10 text-white tabular-nums"
                        />
                        <input
                          type="date"
                          value={apiPromoForm.validUntil}
                          onChange={(e) =>
                            setApiPromoForm((p) => (p ? { ...p, validUntil: e.target.value } : p))
                          }
                          className="min-h-[38px] px-3 rounded-lg bg-[#2A2A2A] border border-white/10 text-white"
                        />
                        <input
                          type="number"
                          min="1"
                          value={apiPromoForm.maxQuota}
                          onChange={(e) =>
                            setApiPromoForm((p) => (p ? { ...p, maxQuota: e.target.value } : p))
                          }
                          placeholder="Kuota maks"
                          className="min-h-[38px] px-3 rounded-lg bg-[#2A2A2A] border border-white/10 text-white tabular-nums"
                        />
                        <div className="sm:col-span-4 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setApiPromoForm(null)}
                            className="min-h-[36px] px-3 rounded-lg bg-[#2E2E2E] text-white/80 font-bold"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            className="min-h-[36px] px-4 rounded-lg bg-[#E51E2B] hover:bg-[#C81823] text-white font-extrabold"
                          >
                            Simpan Promo
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {apiPromos.map((p) => (
                        <article
                          key={p.id}
                          className="rounded-xl bg-[#222222] border border-white/[0.06] p-3.5 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="font-mono text-xs font-extrabold text-[#FF6B74]">
                              {p.code} · {p.discount_percent}% {p.max_discount ? `(maks ${formatRupiah(p.max_discount)})` : ''}
                            </div>
                            <div className="text-sm font-bold text-white truncate">{p.title}</div>
                            <div className="text-[11px] text-white/55">
                              Layanan: {p.service_scope} · Terpakai {p.used_count}/{p.max_quota ?? '∞'} · Hingga {formatShortDate(p.valid_until)}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await kamojekApi.adminSavePromo({
                                    id: p.id,
                                    code: p.code,
                                    title: p.title,
                                    discountPercent: p.discount_percent,
                                    maxDiscount: p.max_discount,
                                    minOrderAmount: p.min_order_amount,
                                    serviceScope: p.service_scope,
                                    validUntil: p.valid_until,
                                    maxQuota: p.max_quota,
                                    isActive: !p.is_active,
                                  });
                                  void refreshBackendAdminData();
                                } catch (err) {
                                  flashNotice(err instanceof Error ? err.message : 'Gagal mengubah status promo.');
                                }
                              }}
                              className={`text-[11px] font-bold ${p.is_active ? 'text-emerald-400' : 'text-white/45'}`}
                            >
                              {p.is_active ? 'Aktif' : 'Nonaktif'}
                            </button>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setApiPromoForm({
                                    id: p.id,
                                    code: p.code,
                                    title: p.title,
                                    discountPercent: String(p.discount_percent),
                                    maxDiscount: p.max_discount ? String(p.max_discount) : '',
                                    minOrderAmount: String(p.min_order_amount || 0),
                                    serviceScope: p.service_scope,
                                    validUntil: p.valid_until.slice(0, 10),
                                    maxQuota: p.max_quota ? String(p.max_quota) : '',
                                    isActive: p.is_active,
                                  })
                                }
                                className="min-h-[28px] px-2 rounded bg-[#2D2D2D] text-[11px] font-bold text-white"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await kamojekApi.adminDeletePromo(p.id);
                                    flashNotice(`Promo ${p.code} dihapus.`);
                                    void refreshBackendAdminData();
                                  } catch (err) {
                                    flashNotice(err instanceof Error ? err.message : 'Gagal menghapus promo.');
                                  }
                                }}
                                className="min-h-[28px] px-2 rounded bg-[#331E20] text-[11px] font-bold text-[#FCA5A5]"
                              >
                                Hapus
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-white/60">
                    Daftar promo cadangan lokal (tampilan offline).
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPromo(null);
                      setPromoModalOpen(true);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] text-xs font-extrabold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Promo</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {promos.map((p) => (
                    <article
                      key={p.id}
                      className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono font-bold text-[#FF6B74]">
                            {p.code} · Diskon {p.discountPercent}%
                          </div>
                          <h3 className="text-sm font-extrabold text-white mt-0.5 truncate">
                            {p.title}
                          </h3>
                          <div className="text-xs text-white/55 mt-1 truncate">
                            Berlaku: {p.services.map((s) => ADMIN_SERVICE_LABELS[s]).join(', ')}
                          </div>
                          <div className="text-[11px] text-white/45 mt-0.5 tabular-nums">
                            Hingga {p.validUntil} · Data contoh
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                        <button
                          type="button"
                          onClick={() => {
                            onPromosChange(
                              promos.map((item) =>
                                item.id === p.id ? { ...item, active: !item.active } : item
                              )
                            );
                            onLogAdminAction('promo', `${!p.active ? 'Aktifkan' : 'Nonaktifkan'} Promo ${p.code}`, p.title);
                            flashNotice(
                              `Promo ${p.code} ${!p.active ? 'diaktifkan' : 'dinonaktifkan'}.`
                            );
                          }}
                          className={`text-xs font-bold ${
                            p.active ? 'text-emerald-400' : 'text-white/45'
                          }`}
                        >
                          {p.active ? 'Aktif' : 'Nonaktif'}
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPromo(p);
                              setPromoModalOpen(true);
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-[#262626] hover:bg-[#343434] text-xs font-bold text-white flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                title: 'Hapus promo?',
                                message: `Kode promo "${p.code}" akan dihapus dari penyimpanan lokal.`,
                                onConfirm: () => {
                                  onPromosChange(promos.filter((item) => item.id !== p.id));
                                  onLogAdminAction('promo', `Hapus Promo ${p.code}`, p.title);
                                  setDeleteTarget(null);
                                  flashNotice(`Promo ${p.code} dihapus.`);
                                },
                              })
                            }
                            className="w-9 h-9 rounded-lg bg-[#331E20] hover:bg-[#46272A] flex items-center justify-center text-[#FCA5A5]"
                            aria-label={`Hapus promo ${p.code}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {/* 8B. LAPORAN & EKSPOR CSV */}
            {tab === 'laporan' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.08] p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 text-xs">
                    <label className="block space-y-1">
                      <span className="text-white/60 font-semibold">Dari Tanggal</span>
                      <input
                        type="date"
                        value={reportFrom}
                        onChange={(e) => setReportFrom(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#242424] border border-white/10 text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-white/60 font-semibold">Sampai Tanggal</span>
                      <input
                        type="date"
                        value={reportTo}
                        onChange={(e) => setReportTo(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#242424] border border-white/10 text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-white/60 font-semibold">Jenis Laporan</span>
                      <select
                        value={reportType}
                        onChange={(e) =>
                          setReportType(e.target.value as 'orders' | 'drivers' | 'payments')
                        }
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#242424] border border-white/10 text-white"
                      >
                        <option value="orders">Order &amp; Pendapatan</option>
                        <option value="drivers">Kinerja &amp; Status Driver</option>
                        <option value="payments">Transaksi Pembayaran</option>
                      </select>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={reportLoading}
                      onClick={() => void loadBackendReports()}
                      className="min-h-[40px] px-4 rounded-xl bg-[#262626] hover:bg-[#333333] text-xs font-extrabold text-white flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${reportLoading ? 'animate-spin' : ''}`} />
                      <span>Terapkan Filter</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await kamojekApi.adminDownloadReportCsv({
                            from: reportFrom || undefined,
                            to: reportTo || undefined,
                            type: reportType,
                          });
                          flashNotice(`Ekspor CSV laporan ${reportType} diunduh.`);
                        } catch (err) {
                          flashNotice(err instanceof Error ? err.message : 'Gagal ekspor CSV.');
                        }
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] text-xs font-extrabold text-white flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Ekspor CSV</span>
                    </button>
                  </div>
                </div>

                {reportSummary && (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4">
                      <div className="text-[11px] text-white/55">Total Order</div>
                      <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
                        {reportSummary.totalOrders}
                      </div>
                      <div className="text-[11px] text-white/45 mt-0.5 tabular-nums">
                        {reportSummary.completedOrders} selesai · {reportSummary.cancelledOrders} batal
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4">
                      <div className="text-[11px] text-white/55">Pendapatan Terbayar</div>
                      <div className="text-xl font-extrabold text-emerald-400 mt-1 tabular-nums">
                        {formatRupiah(reportSummary.revenuePaid)}
                      </div>
                      <div className="text-[11px] text-white/45 mt-0.5 tabular-nums">
                        Menunggu: {formatRupiah(reportSummary.revenuePending)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4">
                      <div className="text-[11px] text-white/55">Mitra Driver</div>
                      <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
                        {reportSummary.verifiedDrivers} / {reportSummary.totalDrivers}
                      </div>
                      <div className="text-[11px] text-white/45 mt-0.5 tabular-nums">
                        {reportSummary.suspendedDrivers} disuspend
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-4">
                      <div className="text-[11px] text-white/55">Pembayaran Berhasil</div>
                      <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
                        {reportSummary.paidPayments} / {reportSummary.totalPayments}
                      </div>
                      <div className="text-[11px] text-white/45 mt-0.5">
                        Rentang: {reportFrom || 'awal'} s/d {reportTo || 'sekarang'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden">
                  {reportType === 'orders' && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-white/50 border-b border-white/[0.06]">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Kode</th>
                            <th className="py-2.5 px-4 font-semibold">Layanan</th>
                            <th className="py-2.5 px-4 font-semibold">Status</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Total</th>
                            <th className="py-2.5 px-4 font-semibold">Tanggal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {reportOrders.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="p-6 text-center text-white/55">
                                Tidak ada data order pada rentang tanggal ini.
                              </td>
                            </tr>
                          ) : (
                            reportOrders.map((o) => (
                              <tr key={o.id}>
                                <td className="py-2.5 px-4 font-mono font-bold text-white">{o.order_code}</td>
                                <td className="py-2.5 px-4 uppercase">{o.service_type}</td>
                                <td className="py-2.5 px-4">{o.status}</td>
                                <td className="py-2.5 px-4 text-right font-bold tabular-nums text-emerald-400">
                                  {formatRupiah(o.total_amount)}
                                </td>
                                <td className="py-2.5 px-4 text-white/55 tabular-nums">{formatShortDate(o.created_at)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {reportType === 'drivers' && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-white/50 border-b border-white/[0.06]">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Nama</th>
                            <th className="py-2.5 px-4 font-semibold">Layanan / Plat</th>
                            <th className="py-2.5 px-4 font-semibold">Kota</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Trip</th>
                            <th className="py-2.5 px-4 font-semibold">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {reportDrivers.map((d) => (
                            <tr key={d.user_id}>
                              <td className="py-2.5 px-4 font-bold text-white">{d.full_name}</td>
                              <td className="py-2.5 px-4 uppercase">{d.vehicle_type} · {d.plate_number}</td>
                              <td className="py-2.5 px-4">{d.city}</td>
                              <td className="py-2.5 px-4 text-right tabular-nums">{d.total_trips}</td>
                              <td className="py-2.5 px-4">{d.is_active ? d.status : 'SUSPEND'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {reportType === 'payments' && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-white/50 border-b border-white/[0.06]">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">ID Pembayaran</th>
                            <th className="py-2.5 px-4 font-semibold">Metode</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Nominal</th>
                            <th className="py-2.5 px-4 font-semibold">Status</th>
                            <th className="py-2.5 px-4 font-semibold">Tanggal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {reportPayments.map((p) => (
                            <tr key={p.id}>
                              <td className="py-2.5 px-4 font-mono text-white">{p.id.slice(0, 12)}</td>
                              <td className="py-2.5 px-4 uppercase">{p.method}</td>
                              <td className="py-2.5 px-4 text-right font-bold tabular-nums">{formatRupiah(p.amount)}</td>
                              <td className="py-2.5 px-4 uppercase">{p.status}</td>
                              <td className="py-2.5 px-4 text-white/55 tabular-nums">{formatShortDate(p.created_at)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 9. TIM ADMIN (SUPER ADMIN) */}
            {false && tab === 'admin_team' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                      <ShieldCheck className="w-4 h-4 text-[#E51E2B]" />
                      <span>Manajemen Tim Web Admin · Admin 1 (Super Admin)</span>
                    </div>
                    <p className="text-[11px] text-white/60 leading-relaxed">
                      {isSuperAdmin
                        ? 'Anda masuk sebagai Super Admin. Anda dapat menambah admin baru, mengatur peran, menonaktifkan akses, dan membuat kode reset akses simulasi (tanpa password hardcoded).'
                        : `Anda masuk sebagai ${activeRoleMeta.label}. Hanya Super Admin (Admin 1) yang berhak menambah, mengubah peran, menghapus, atau mereset akses admin lain.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!isSuperAdmin}
                    onClick={() => {
                      setEditingAdminAccount(null);
                      setAdminAccountModalOpen(true);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#E51E2B] hover:bg-[#C81823] disabled:bg-[#2A2A2A] disabled:text-white/45 disabled:cursor-not-allowed text-xs font-extrabold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Tambah Admin</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {adminAccounts.map((acc) => {
                    const roleMeta = ADMIN_ROLE_META[acc.role];
                    const isCurrent = activeAdminAccount?.id === acc.id;
                    const isActive = acc.status === 'aktif';
                    return (
                      <article
                        key={acc.id}
                        className={`rounded-2xl bg-[#1A1A1A] border p-4 space-y-3 ${
                          isCurrent ? 'border-[#E51E2B]/60' : 'border-white/[0.07]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {acc.isPrimarySuperAdmin && (
                                <span className="px-2 py-0.5 rounded bg-[#E51E2B] text-white text-[10px] font-extrabold">
                                  Admin 1 Utama
                                </span>
                              )}
                              <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${roleMeta.badgeClass}`}>
                                {roleMeta.label}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  isActive
                                    ? 'bg-[#16A34A]/15 text-emerald-400'
                                    : 'bg-[#331E20] text-[#FCA5A5]'
                                }`}
                              >
                                {isActive ? 'Aktif' : 'Nonaktif'}
                              </span>
                              {isCurrent && (
                                <span className="px-2 py-0.5 rounded bg-white/10 text-white text-[10px] font-bold">
                                  Sesi Saat Ini
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-extrabold text-white truncate">{acc.name}</h3>
                            <div className="text-xs text-white/60 truncate">{acc.email}</div>
                            <div className="text-[11px] text-white/45 tabular-nums">
                              Dibuat: {formatShortDate(acc.createdAt)}
                              {acc.lastLoginAt ? ` · Masuk terakhir: ${formatShortDate(acc.lastLoginAt)}` : ''}
                            </div>
                          </div>
                        </div>

                        {acc.accessResetCodeSimulasi && (
                          <div className="rounded-xl bg-[#242424] border border-amber-500/35 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-amber-300 font-semibold">
                              Kode Reset Simulasi: <strong className="font-mono text-white">{acc.accessResetCodeSimulasi}</strong>
                            </span>
                            {acc.accessResetAt && (
                              <span className="text-white/50 tabular-nums shrink-0">
                                {formatShortDate(acc.accessResetAt)}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {onSelectActiveAdmin && isActive && !isCurrent && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectActiveAdmin(acc.id);
                                  flashNotice(`Beralih pratinjau sesi ke ${acc.name} (${roleMeta.label}).`);
                                }}
                                className="min-h-[34px] px-2.5 rounded-lg bg-[#262626] hover:bg-[#343434] text-[11px] font-bold text-white"
                              >
                                Pakai Sesi Ini
                              </button>
                            )}
                            {isSuperAdmin && !acc.isPrimarySuperAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextStatus: AdminAccountStatus = isActive ? 'nonaktif' : 'aktif';
                                  onSaveAdminAccount({
                                    id: acc.id,
                                    name: acc.name,
                                    email: acc.email,
                                    role: acc.role,
                                    status: nextStatus,
                                  });
                                  flashNotice(
                                    `Akun ${acc.name} ${nextStatus === 'aktif' ? 'diaktifkan' : 'dinonaktifkan'}.`
                                  );
                                }}
                                className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold ${
                                  isActive
                                    ? 'bg-[#262626] hover:bg-[#343434] text-amber-300'
                                    : 'bg-[#16A34A]/15 text-emerald-400'
                                }`}
                              >
                                {isActive ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = onResetAdminAccess(acc.id);
                                  if (updated?.accessResetCodeSimulasi) {
                                    flashNotice(
                                      `Kode reset simulasi dibuat untuk ${acc.name}: ${updated.accessResetCodeSimulasi}`
                                    );
                                  }
                                }}
                                title="Reset Akses Simulasi (tanpa password hardcoded)"
                                className="min-h-[34px] px-2.5 rounded-lg bg-[#262626] hover:bg-[#343434] text-[11px] font-bold text-white flex items-center gap-1"
                              >
                                <KeyRound className="w-3.5 h-3.5 text-[#E51E2B]" />
                                <span>Reset Akses</span>
                              </button>
                            )}
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAdminAccount(acc);
                                  setAdminAccountModalOpen(true);
                                }}
                                aria-label={`Edit admin ${acc.name}`}
                                className="min-h-[34px] px-2.5 rounded-lg bg-[#262626] hover:bg-[#343434] text-[11px] font-bold text-white flex items-center gap-1"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                            )}
                            {isSuperAdmin && !acc.isPrimarySuperAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    title: 'Hapus akun admin simulasi?',
                                    message: `Akun "${acc.name}" (${roleMeta.label}) akan dihapus dari daftar tim admin lokal.`,
                                    onConfirm: () => {
                                      onDeleteAdminAccount(acc.id);
                                      setDeleteTarget(null);
                                      flashNotice(`Akun admin ${acc.name} dihapus.`);
                                    },
                                  })
                                }
                                aria-label={`Hapus admin ${acc.name}`}
                                className="w-8 h-8 rounded-lg bg-[#331E20] hover:bg-[#46272A] flex items-center justify-center text-[#FCA5A5]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'admin_team' && (
              <section className="space-y-4">
                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-white">Tim Admin</h2>
                    <p className="mt-1 text-[11px] text-white/60">
                      Akun admin tersimpan di database; kata sandi di-hash di server dan tidak ditampilkan.
                    </p>
                  </div>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setTeamError(null);
                        setTeamFormOpen((open) => !open);
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-[#E51E2B] text-xs font-extrabold text-white"
                    >
                      {teamFormOpen ? 'Tutup Form' : 'Tambah Admin'}
                    </button>
                  )}
                </div>

                {teamFormOpen && isSuperAdmin && (
                  <form
                    onSubmit={handleCreateAdminMember}
                    className="rounded-2xl bg-[#1A1A1A] border border-white/[0.08] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
                  >
                    <label className="text-xs text-white/75">
                      Nama admin *
                      <input
                        required
                        minLength={2}
                        value={newAdminName}
                        onChange={(e) => setNewAdminName(e.target.value)}
                        className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#262626] border border-white/10 text-white"
                      />
                    </label>
                    <label className="text-xs text-white/75">
                      Email admin *
                      <input
                        required
                        type="email"
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#262626] border border-white/10 text-white"
                      />
                    </label>
                    <label className="text-xs text-white/75">
                      Kata sandi (minimal 8 karakter) *
                      <span className="relative mt-1 block">
                        <input
                          required
                          minLength={8}
                          type={showNewAdminPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={newAdminPassword}
                          onChange={(e) => setNewAdminPassword(e.target.value)}
                          className="w-full min-h-[42px] px-3 pr-11 rounded-xl bg-[#262626] border border-white/10 text-white"
                        />
                        <button
                          type="button"
                          aria-label={showNewAdminPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                          onClick={() => setShowNewAdminPassword((visible) => !visible)}
                          className="absolute inset-y-0 right-1 px-2 text-white/60 hover:text-white"
                        >
                          {showNewAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </span>
                    </label>
                    <label className="text-xs text-white/75">
                      Peran *
                      <select
                        value={newAdminRole}
                        onChange={(e) => setNewAdminRole(e.target.value as ApiAdminSubRole)}
                        className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#262626] border border-white/10 text-white"
                      >
                        <option>Admin Operasional</option>
                        <option>Admin Keuangan</option>
                        <option>Admin Support</option>
                        <option>Super Admin</option>
                      </select>
                    </label>
                    {teamError && (
                      <p role="alert" className="sm:col-span-2 text-xs text-red-300">{teamError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={teamBusy}
                      className="sm:col-span-2 min-h-[42px] rounded-xl bg-[#E51E2B] disabled:opacity-50 text-xs font-extrabold text-white"
                    >
                      {teamBusy ? 'Menyimpan...' : 'Simpan Admin'}
                    </button>
                  </form>
                )}

                {apiAdminTeam.length === 0 ? (
                  <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] p-6 text-center text-xs text-white/55">
                    Belum ada akun admin di backend.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {apiAdminTeam.map((admin) => (
                      <article key={admin.id} className="rounded-2xl bg-[#1A1A1A] border border-white/[0.08] p-4 space-y-3">
                        <div>
                          <div className="flex flex-wrap gap-1.5">
                            {admin.is_primary_super_admin && (
                              <span className="px-2 py-0.5 rounded bg-[#E51E2B] text-[10px] font-bold text-white">
                                Admin 1 · Super Admin
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold text-white/80">
                              {admin.is_active ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </div>
                          <h3 className="mt-2 text-sm font-bold text-white">{admin.full_name}</h3>
                          <p className="text-xs text-white/60">{admin.email}</p>
                          <p className="mt-1 text-[10px] text-white/40">Dibuat {formatShortDate(admin.created_at)}</p>
                        </div>
                        {!admin.is_primary_super_admin && isSuperAdmin && (
                          <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                            <select
                              aria-label={`Peran ${admin.full_name}`}
                              value={admin.admin_role}
                              disabled={teamBusy}
                              onChange={(e) => void handleUpdateAdminMember(admin, { adminRole: e.target.value as ApiAdminSubRole })}
                              className="min-h-[34px] flex-1 px-2 rounded-lg bg-[#242424] border border-white/10 text-xs text-white"
                            >
                              <option>Admin Operasional</option>
                              <option>Admin Keuangan</option>
                              <option>Admin Support</option>
                              <option>Super Admin</option>
                            </select>
                            <button
                              type="button"
                              disabled={teamBusy}
                              onClick={() => void handleUpdateAdminMember(admin, { isActive: !admin.is_active })}
                              className="min-h-[34px] px-3 rounded-lg bg-[#262626] text-[11px] font-bold text-white disabled:opacity-50"
                            >
                              {admin.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button
                              type="button"
                              disabled={teamBusy}
                              onClick={() =>
                                setDeleteTarget({
                                  title: 'Hapus akun admin?',
                                  message: `Akun ${admin.email} akan dihapus dari tim admin.`,
                                  onConfirm: () => {
                                    void handleDeleteAdminMember(admin);
                                    setDeleteTarget(null);
                                  },
                                })
                              }
                              className="min-h-[34px] px-3 rounded-lg bg-[#331E20] text-[11px] font-bold text-[#FCA5A5] disabled:opacity-50"
                            >
                              Hapus
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 10. RIWAYAT AKTIVITAS ADMIN */}
            {tab === 'aktivitas' && (
              <div className="space-y-4">
                {hasBackendJwt && (
                  <div className="rounded-2xl bg-[#1A1A1A] border border-emerald-500/25 overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/[0.07]">
                      <h2 className="text-sm font-extrabold text-white">
                        Audit Log Admin (Backend Server · {apiAuditLogs.length})
                      </h2>
                      <p className="text-[11px] text-white/55">
                        Seluruh mutasi admin di backend tercatat otomatis dengan ID aktor, kategori, detail, dan stempel waktu.
                      </p>
                    </div>
                    {apiAuditLogs.length === 0 ? (
                      <div className="p-6 text-center text-xs text-white/55">
                        Belum ada audit log tercatat di backend.
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.06] max-h-[380px] overflow-y-auto">
                        {apiAuditLogs
                          .filter((entry) =>
                            auditCategoryFilter === 'semua' ? true : entry.category === auditCategoryFilter
                          )
                          .map((entry) => (
                            <div
                              key={entry.id}
                              className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold uppercase">
                                    {entry.category}
                                  </span>
                                  <span className="text-[11px] text-white/60">{entry.actor_email}</span>
                                </div>
                                <div className="font-bold text-white">{entry.action}</div>
                                <div className="text-white/65">{entry.detail}</div>
                              </div>
                              <div className="text-[11px] text-white/45 tabular-nums whitespace-nowrap shrink-0">
                                {formatShortDate(entry.created_at)}
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
                    <div className="relative">
                      <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        value={auditSearch}
                        onChange={(e) => setAuditSearch(e.target.value)}
                        placeholder="Cari aktor, aksi, atau detail log..."
                        className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-[#1F1F1F] border border-white/[0.08] text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-[#E51E2B]"
                      />
                    </div>
                    <select
                      value={auditCategoryFilter}
                      onChange={(e) =>
                        setAuditCategoryFilter(e.target.value as 'semua' | AdminAuditCategory)
                      }
                      className="min-h-[42px] px-3 rounded-xl bg-[#1F1F1F] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-[#E51E2B]"
                    >
                      <option value="semua" className="bg-[#1A1A1A]">Semua kategori ({auditLogs.length})</option>
                      {(Object.keys(ADMIN_AUDIT_CATEGORY_LABELS) as AdminAuditCategory[]).map((cat) => (
                        <option key={cat} value={cat} className="bg-[#1A1A1A]">
                          {ADMIN_AUDIT_CATEGORY_LABELS[cat]}
                        </option>
                      ))}
                    </select>
                  </div>
                  {isSuperAdmin && onClearAuditLogs && auditLogs.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          title: 'Reset riwayat aktivitas simulasi?',
                          message: 'Log aktivitas lokal akan dikembalikan ke daftar contoh awal.',
                          onConfirm: () => {
                            onClearAuditLogs();
                            setDeleteTarget(null);
                            flashNotice('Riwayat aktivitas simulasi direset.');
                          },
                        })
                      }
                      className="min-h-[42px] px-3.5 rounded-xl bg-[#262626] hover:bg-[#343434] text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Log Contoh</span>
                    </button>
                  )}
                </div>

                <div className="rounded-2xl bg-[#1A1A1A] border border-white/[0.07] overflow-hidden">
                  {filteredAuditLogs.length === 0 ? (
                    <div className="p-8 text-center text-xs text-white/55">
                      Belum ada catatan aktivitas admin untuk filter ini.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {filteredAuditLogs.map((entry) => {
                        const roleMeta = ADMIN_ROLE_META[entry.actorRole];
                        return (
                          <div key={entry.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-[#242424] text-white/80 text-[10px] font-bold">
                                  {ADMIN_AUDIT_CATEGORY_LABELS[entry.category]}
                                </span>
                                <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${roleMeta.badgeClass}`}>
                                  {entry.actorName} · {roleMeta.label}
                                </span>
                              </div>
                              <div className="font-extrabold text-white">{entry.action}</div>
                              <div className="text-white/65">{entry.detail}</div>
                            </div>
                            <div className="text-[11px] text-white/45 tabular-nums whitespace-nowrap shrink-0">
                              {formatShortDate(entry.timestamp)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* ORDER DETAIL MODAL */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-[1200] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[460px] bg-[#1A1A1A] rounded-t-3xl sm:rounded-3xl border-t sm:border border-white/10 p-5 space-y-4 animate-slide-up">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-white/55">{selectedOrder.id}</div>
                <h3 className="text-base font-extrabold text-white truncate">
                  Detail Order · {ADMIN_SERVICE_LABELS[selectedOrder.service]}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="w-9 h-9 rounded-full bg-[#2A2A2A] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-2xl bg-[#222222] divide-y divide-white/[0.06] text-xs">
              <div className="flex justify-between px-4 py-2.5 gap-3">
                <span className="text-white/55">Pelanggan</span>
                <span className="font-semibold text-white">{selectedOrder.customerName}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5 gap-3">
                <span className="text-white/55">Sumber / Kota</span>
                <span className="text-white/85">{selectedOrder.cityOrMeta}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5 gap-3">
                <span className="text-white/55">Nominal</span>
                <span className="font-extrabold text-white tabular-nums">{selectedOrder.amountLabel}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5 gap-3">
                <span className="text-white/55">Pembayaran</span>
                <span className="font-semibold text-white">{selectedOrder.paymentLabel}</span>
              </div>
              {selectedOrder.driverName && (
                <div className="flex justify-between px-4 py-2.5 gap-3">
                  <span className="text-white/55">Driver</span>
                  <span className="font-semibold text-white">{selectedOrder.driverName}</span>
                </div>
              )}
              <div className="px-4 py-2.5 space-y-1">
                <div className="text-white/55">Detail</div>
                <div className="text-white/90">{selectedOrder.detail}</div>
              </div>
              {selectedOrder.notes && (
                <div className="px-4 py-2.5 space-y-1">
                  <div className="text-white/55">Catatan</div>
                  <div className="text-white/80">{selectedOrder.notes}</div>
                </div>
              )}
            </div>

            {selectedOrder.digitalDelivery && (
              <div
                className={`rounded-2xl border p-3.5 space-y-2 text-xs ${
                  selectedOrder.digitalDelivery.status === 'terkirim_simulasi'
                    ? 'bg-[#16A34A]/15 border-emerald-500/35'
                    : 'bg-[#F59E0B]/15 border-amber-500/35'
                }`}
              >
                <div
                  className={`flex items-center gap-2 font-extrabold ${
                    selectedOrder.digitalDelivery.status === 'terkirim_simulasi'
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }`}
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>
                    {selectedOrder.digitalDelivery.status === 'terkirim_simulasi'
                      ? 'File dikirim ke email pembeli (Simulasi)'
                      : 'Menunggu pembayaran untuk kirim file (Simulasi)'}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-white/60">Email</span>
                    <span className="font-bold text-white truncate">
                      {selectedOrder.digitalDelivery.recipientEmail}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-white/60">Nama file</span>
                    <span className="font-mono font-semibold text-white truncate">
                      {selectedOrder.digitalDelivery.fileName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-white/60">Mode &amp; unduhan</span>
                    <span className="text-white/85 tabular-nums">
                      {selectedOrder.digitalDelivery.providerMode === 'backend_simulasi'
                        ? 'Backend Hook (Simulasi)'
                        : 'Simulasi Lokal'}{' '}
                      · {selectedOrder.digitalDelivery.downloadCount || 0}x unduh
                    </span>
                  </div>
                  {selectedOrder.digitalDelivery.deliveredAt && (
                    <div className="flex justify-between gap-2">
                      <span className="text-white/60">Waktu kirim</span>
                      <span className="text-white/85 tabular-nums">
                        {formatShortDate(selectedOrder.digitalDelivery.deliveredAt)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(ADMIN_ORDER_STATUS_META) as AdminUnifiedOrderStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleChangeOrderStatus(selectedOrder, st)}
                  className={`min-h-[40px] rounded-xl text-xs font-bold border transition-colors ${
                    selectedOrder.status === st
                      ? 'bg-[#E51E2B] text-white border-[#E51E2B]'
                      : 'bg-[#262626] text-white/80 border-white/[0.08] hover:bg-[#323232]'
                  }`}
                >
                  {ADMIN_ORDER_STATUS_META[st].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CRUD MODALS */}
      {driverModalOpen && (
        <DriverFormModal
          initial={editingDriver}
          onClose={() => setDriverModalOpen(false)}
          onSave={(payload) => {
            if (payload.id) {
              onDriversChange(
                drivers.map((d) =>
                  d.id === payload.id ? { ...d, ...payload, id: d.id, isSample: true } : d
                )
              );
              onLogAdminAction('driver', `Perbarui driver ${payload.name}`, `${payload.vehicle} (${payload.city})`);
              flashNotice(`Driver ${payload.name} diperbarui.`);
            } else {
              onDriversChange([
                { ...payload, id: `drv-${Date.now()}`, isSample: true },
                ...drivers,
              ]);
              onLogAdminAction('driver', `Tambah driver ${payload.name}`, `${payload.vehicle} (${payload.city})`);
              flashNotice(`Driver ${payload.name} ditambahkan.`);
            }
            setDriverModalOpen(false);
          }}
        />
      )}

      {editingReview && (
        <ReviewFormModal
          initial={editingReview}
          onClose={() => setEditingReview(null)}
          onSave={(updated) => {
            onReviewsChange(
              reviews.map((item) => (item.id === updated.id ? updated : item))
            );
            onLogAdminAction('rating', `Edit ulasan ${updated.orderId}`, `Rating ${updated.rating}/5 · ${updated.hidden ? 'Disembunyikan' : 'Ditampilkan'}`);
            setEditingReview(null);
            flashNotice(`Ulasan ${updated.orderId} diperbarui.`);
          }}
        />
      )}

      {designModalOpen && (
        <DesignItemFormModal
          initial={editingDesign}
          onClose={() => setDesignModalOpen(false)}
          onSave={(item) => {
            const exists = designCatalog.some((d) => d.id === item.id);
            onDesignCatalogChange(
              exists
                ? designCatalog.map((d) => (d.id === item.id ? item : d))
                : [item, ...designCatalog]
            );
            onLogAdminAction('produk', exists ? `Edit Produk Desain` : `Tambah Produk Desain`, `${item.title} (${item.deliveryFileName || 'simulasi otomatis'})`);
            setDesignModalOpen(false);
            flashNotice(`Produk "${item.title}" disimpan.`);
          }}
        />
      )}

      {serviceModalOpen && (
        <ServiceFormModal
          initial={editingService}
          onClose={() => setServiceModalOpen(false)}
          onSave={(pkg) => {
            const exists = designServices.some((s) => s.id === pkg.id);
            onDesignServicesChange(
              exists
                ? designServices.map((s) => (s.id === pkg.id ? pkg : s))
                : [...designServices, pkg]
            );
            onLogAdminAction('produk', exists ? `Edit Jasa Desain` : `Tambah Jasa Desain`, pkg.title);
            setServiceModalOpen(false);
            flashNotice(`Paket "${pkg.title}" disimpan.`);
          }}
        />
      )}

      {ebookModalOpen && (
        <EbookFormModal
          initial={editingEbook}
          onClose={() => setEbookModalOpen(false)}
          onSave={(ebook) => {
            const exists = ebookCatalog.some((e) => e.id === ebook.id);
            onEbookCatalogChange(
              exists
                ? ebookCatalog.map((e) => (e.id === ebook.id ? ebook : e))
                : [ebook, ...ebookCatalog]
            );
            onLogAdminAction('produk', exists ? `Edit Ebook` : `Tambah Ebook`, `${ebook.title} (${ebook.deliveryFileName || 'PDF simulasi'})`);
            setEbookModalOpen(false);
            flashNotice(`Ebook "${ebook.title}" disimpan.`);
          }}
        />
      )}

      {videoModalOpen && (
        <VideoItemFormModal
          initial={editingVideo}
          onClose={() => setVideoModalOpen(false)}
          onSave={(video) => {
            const exists = videoCatalog.some((v) => v.id === video.id);
            onVideoCatalogChange(
              exists
                ? videoCatalog.map((v) => (v.id === video.id ? video : v))
                : [video, ...videoCatalog]
            );
            onLogAdminAction('produk', exists ? `Edit Produk Video` : `Tambah Produk Video`, `${video.title} (${video.deliveryFileName || 'MP4 simulasi'})`);
            setVideoModalOpen(false);
            flashNotice(`Video "${video.title}" disimpan.`);
          }}
        />
      )}

      {videoServiceModalOpen && (
        <VideoServiceFormModal
          initial={editingVideoService}
          onClose={() => setVideoServiceModalOpen(false)}
          onSave={(pkg) => {
            const exists = videoServices.some((s) => s.id === pkg.id);
            onVideoServicesChange(
              exists
                ? videoServices.map((s) => (s.id === pkg.id ? pkg : s))
                : [...videoServices, pkg]
            );
            onLogAdminAction('produk', exists ? `Edit Jasa Video` : `Tambah Jasa Video`, pkg.title);
            setVideoServiceModalOpen(false);
            flashNotice(`Paket jasa video "${pkg.title}" disimpan.`);
          }}
        />
      )}

      {promoModalOpen && (
        <PromoFormModal
          initial={editingPromo}
          onClose={() => setPromoModalOpen(false)}
          onSave={(promo) => {
            const exists = promos.some((p) => p.id === promo.id);
            onPromosChange(
              exists
                ? promos.map((p) => (p.id === promo.id ? promo : p))
                : [promo, ...promos]
            );
            onLogAdminAction('promo', exists ? `Edit Promo ${promo.code}` : `Tambah Promo ${promo.code}`, `${promo.title} (${promo.discountPercent}%)`);
            setPromoModalOpen(false);
            flashNotice(`Promo ${promo.code} disimpan.`);
          }}
        />
      )}

      {adminAccountModalOpen && (
        <AdminAccountFormModal
          initial={editingAdminAccount}
          existingEmails={adminAccounts.map((a) => a.email)}
          onClose={() => setAdminAccountModalOpen(false)}
          onSave={(payload) => {
            onSaveAdminAccount(payload);
            setAdminAccountModalOpen(false);
            flashNotice(
              payload.id
                ? `Akun admin ${payload.name} diperbarui.`
                : `Admin baru ${payload.name} ditambahkan.`
            );
          }}
        />
      )}

      {selectedCustomer && (
        <CustomerDetailModal
          customer={selectedCustomer}
          onClose={() => setSelectedCustomer(null)}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          title={deleteTarget.title}
          message={deleteTarget.message}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={deleteTarget.onConfirm}
        />
      )}

      {previewDoc && (
        <div
          className="fixed inset-0 z-[1300] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#1A1A1A] border border-white/15 p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-white truncate">
                  {previewDoc.title} · {previewDoc.applicantName}
                </div>
                <div className="text-[11px] text-white/55 truncate">
                  {previewDoc.fileName} · Foto dokumen asli pendaftar
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Tutup pratinjau"
                className="w-9 h-9 rounded-full bg-[#2A2A2A] hover:bg-[#363636] flex items-center justify-center text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-[#121212] border border-white/10 max-h-[65dvh] flex items-center justify-center">
              <img
                src={previewDoc.dataUrl}
                alt={previewDoc.title}
                className="max-w-full max-h-[64dvh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
