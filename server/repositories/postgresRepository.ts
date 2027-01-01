import { runMigrations } from '../runMigrations';
import pg from 'pg';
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

const { Pool } = pg;

function mapOrder(row: Record<string, unknown>): OrderRecord {
  return {
    ...(row as unknown as OrderRecord),
    distance_km: Number(row.distance_km || 0),
    subtotal_amount: Number(row.subtotal_amount || 0),
    service_fee: Number(row.service_fee || 0),
    discount_amount: Number(row.discount_amount || 0),
    total_amount: Number(row.total_amount || 0),
    metadata: (row.metadata as Record<string, unknown>) || {},
  };
}

function mapTariff(row: Record<string, unknown>): TariffRecord {
  return {
    ...(row as unknown as TariffRecord),
    base_fare: Number(row.base_fare || 0),
    per_km_rate: Number(row.per_km_rate || 0),
    min_fare: Number(row.min_fare || 0),
    service_fee: Number(row.service_fee || 0),
  };
}

function mapProduct(row: Record<string, unknown>): ProductRecord {
  return {
    ...(row as unknown as ProductRecord),
    price: Number(row.price || 0),
    price_max: row.price_max === null || row.price_max === undefined ? null : Number(row.price_max),
    image_url: (row.image_url as string | null) ?? null,
    stock: row.stock === null || row.stock === undefined ? null : Number(row.stock),
  };
}

function mapPromo(row: Record<string, unknown>): PromoRecord {
  return {
    ...(row as unknown as PromoRecord),
    discount_percent: Number(row.discount_percent || 0),
    max_discount:
      row.max_discount === null || row.max_discount === undefined ? null : Number(row.max_discount),
    min_order_amount: Number(row.min_order_amount || 0),
    max_quota:
      row.max_quota === null || row.max_quota === undefined ? null : Number(row.max_quota),
    used_count: Number(row.used_count || 0),
    valid_until:
      row.valid_until instanceof Date
        ? row.valid_until.toISOString().slice(0, 10)
        : String(row.valid_until).slice(0, 10),
  };
}

function mapPayment(row: Record<string, unknown>): PaymentRecord {
  return {
    ...(row as unknown as PaymentRecord),
    amount: Number(row.amount || 0),
    instructions: (row.instructions as Record<string, unknown>) || {},
    expires_at: row.expires_at ? String(row.expires_at) : null,
  };
}

function mapDriverProfile(row: Record<string, unknown>): DriverProfileRecord {
  return {
    ...(row as unknown as DriverProfileRecord),
    rating: Number(row.rating || 5),
    total_trips: Number(row.total_trips || 0),
    last_lat: row.last_lat === null || row.last_lat === undefined ? null : Number(row.last_lat),
    last_lng: row.last_lng === null || row.last_lng === undefined ? null : Number(row.last_lng),
  };
}

function mapDriverApplication(row: Record<string, unknown>): DriverApplicationRecord {
  return {
    ...(row as unknown as DriverApplicationRecord),
    documents: (row.documents as Record<string, DriverDocumentMeta | null>) || {},
  };
}

function mapWallet(row: Record<string, unknown>): DriverWalletRecord {
  return {
    user_id: String(row.user_id),
    balance: Number(row.balance || 0),
    held_balance: Number(row.held_balance || 0),
    updated_at:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

function mapDeposit(row: Record<string, unknown>): WalletDepositRecord {
  return {
    ...(row as unknown as WalletDepositRecord),
    amount: Number(row.amount || 0),
    instructions: (row.instructions as Record<string, unknown>) || {},
    expires_at: row.expires_at ? String(row.expires_at) : null,
    paid_at: row.paid_at ? String(row.paid_at) : null,
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updated_at:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

function mapWithdrawal(row: Record<string, unknown>): WalletWithdrawalRecord {
  return {
    ...(row as unknown as WalletWithdrawalRecord),
    amount: Number(row.amount || 0),
    fee: Number(row.fee || 0),
    total_deducted: Number(row.total_deducted || 0),
    net_amount: Number(row.net_amount || 0),
    reviewed_at: row.reviewed_at ? String(row.reviewed_at) : null,
    paid_at: row.paid_at ? String(row.paid_at) : null,
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updated_at:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

function mapLedger(row: Record<string, unknown>): WalletLedgerRecord {
  return {
    ...(row as unknown as WalletLedgerRecord),
    amount: Number(row.amount || 0),
    balance_before: Number(row.balance_before || 0),
    balance_after: Number(row.balance_after || 0),
    held_before: Number(row.held_before || 0),
    held_after: Number(row.held_after || 0),
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

function servicesForVehicle(vehicleType: DriverVehicleType): string[] {
  if (vehicleType === 'mobil') return ['mobil'];
  if (vehicleType === 'kurir') return ['kurir', 'food'];
  return ['motor', 'kurir', 'food'];
}

export class PostgresRepository implements DataRepository {
  private pool: pg.Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
      ssl:
        connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
          ? undefined
          : { rejectUnauthorized: false },
    });
  }

  async migrate() { await runMigrations(this.pool); }
  async listArchived() { const r = await this.pool.query('SELECT entity_type, entity_id FROM admin_archived'); return r.rows; }  async archiveEntities(entityType: string, ids: string[]) { for (const id of ids) await this.pool.query('INSERT INTO admin_archived(entity_type, entity_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [entityType, String(id)]); return ids.length; }  async listReviews() { const r = await this.pool.query("SELECT o.id, o.order_id, o.rating, o.comment, o.created_at, u.full_name AS passenger_name, d.full_name AS driver_name FROM order_ratings o LEFT JOIN users u ON u.id=o.customer_id LEFT JOIN users d ON d.id=o.driver_id WHERE o.id::text NOT IN (SELECT entity_id FROM admin_archived WHERE entity_type='review') ORDER BY o.created_at DESC LIMIT 200"); return r.rows; }  async listSimulation() { const r=await this.pool.query("SELECT * FROM admin_simulation WHERE archived_at IS NULL ORDER BY created_at DESC LIMIT 500"); return r.rows; }  async runSimulation(feature:string, role:string, payload:any) { const id='sim-'+Date.now()+'-'+Math.random().toString(36).slice(2,8); const r=await this.pool.query("INSERT INTO admin_simulation(id,feature,role,label,payload) VALUES($1,$2,$3,'Simulasi',$4) RETURNING *",[id,feature,role,JSON.stringify(payload)]); return r.rows[0]; }  async resetSimulation() { const r=await this.pool.query("UPDATE admin_simulation SET archived_at=now() WHERE archived_at IS NULL"); return r.rowCount; }  async updateReview(id:string, rating:number, comment:string, adminId:string) { const old=await this.pool.query("SELECT * FROM order_ratings WHERE id=$1",[id]); if(old.rows.length===0) return null; const r=await this.pool.query("UPDATE order_ratings SET rating=$2, comment=$3 WHERE id=$1 RETURNING *",[id,rating,comment]); try{await this.pool.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,metadata) VALUES($1,'admin_edit_review','order_rating',$2,$3)",[adminId,id,JSON.stringify({before:old.rows[0],after:r.rows[0]})]);}catch{} return r.rows[0]; }  async ping(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const res = await this.pool.query(
      'SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [email]
    );
    return (res.rows[0] as UserRecord) || null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const res = await this.pool.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
    return (res.rows[0] as UserRecord) || null;
  }

  async createUser(
    input: CreateUserInput
  ): Promise<{ user: UserRecord; driverProfile?: DriverProfileRecord }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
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
          input.role === 'admin' ? input.adminRole || 'Admin Operasional' : 'Admin Operasional',
        ]
      );
      const user = userRes.rows[0] as UserRecord;
      let driverProfile: DriverProfileRecord | undefined;

      if (input.role === 'driver' && input.driverProfile) {
        const dpRes = await client.query(
          `INSERT INTO driver_profiles (user_id, vehicle_type, vehicle_model, plate_number, city, status)
           VALUES ($1, $2, $3, $4, $5, 'offline')
           RETURNING *`,
          [
            user.id,
            input.driverProfile.vehicleType,
            input.driverProfile.vehicleModel,
            input.driverProfile.plateNumber.toUpperCase(),
            input.driverProfile.city || 'Jakarta',
          ]
        );
        driverProfile = mapDriverProfile(dpRes.rows[0]);
      }

      await client.query('COMMIT');
      return { user, driverProfile };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async updateUserProfile(
    userId: string,
    patch: { fullName?: string; phone?: string | null; avatarUrl?: string | null }
  ): Promise<UserRecord | null> {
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
        patch.phone !== undefined,
        patch.phone ?? null,
        patch.avatarUrl !== undefined,
        patch.avatarUrl ?? null,
      ]
    );
    return (res.rows[0] as UserRecord) || null;
  }

  async listUsers(filter?: { role?: UserRole }): Promise<UserRecord[]> {
    const res = filter?.role
      ? await this.pool.query('SELECT * FROM users WHERE role = $1 ORDER BY created_at DESC', [
          filter.role,
        ])
      : await this.pool.query('SELECT * FROM users ORDER BY created_at DESC LIMIT 250');
    return res.rows as UserRecord[];
  }

  async listAdmins(): Promise<UserRecord[]> {
    const res = await this.pool.query(
      `SELECT * FROM users
       WHERE role = 'admin'
       ORDER BY created_at ASC`
    );
    return res.rows as UserRecord[];
  }

  async updateAdminMember(
    id: string,
    patch: { adminRole?: AdminSubRole; isActive?: boolean }
  ): Promise<UserRecord | null> {
    const res = await this.pool.query(
      `UPDATE users
       SET admin_role = COALESCE($2, admin_role),
           is_active = COALESCE($3, is_active),
           updated_at = NOW()
       WHERE id = $1 AND role = 'admin'
       RETURNING *`,
      [id, patch.adminRole ?? null, patch.isActive ?? null]
    );
    return (res.rows[0] as UserRecord) || null;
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
        patch.fullName ?? null,
      ]
    );
    return (res.rows[0] as UserRecord) || null;
  }

  async deleteAdminMember(id: string): Promise<boolean> {
    const res = await this.pool.query(
      `DELETE FROM users WHERE id = $1 AND role = 'admin'`,
      [id]
    );
    return (res.rowCount ?? 0) > 0;
  }

  async adminUpdateUser(
    userId: string,
    patch: { isActive?: boolean; role?: UserRole; fullName?: string }
  ): Promise<UserRecord | null> {
    const res = await this.pool.query(
      `UPDATE users
       SET is_active = COALESCE($2, is_active),
           role = COALESCE($3, role),
           full_name = COALESCE($4, full_name)
       WHERE id = $1
       RETURNING *`,
      [userId, patch.isActive ?? null, patch.role ?? null, patch.fullName ?? null]
    );
    return (res.rows[0] as UserRecord) || null;
  }

  async getDriverProfile(userId: string): Promise<DriverProfileRecord | null> {
    const res = await this.pool.query(
      'SELECT * FROM driver_profiles WHERE user_id = $1 LIMIT 1',
      [userId]
    );
    return res.rows[0] ? mapDriverProfile(res.rows[0]) : null;
  }

  async updateDriverStatus(
    userId: string,
    patch: { status: DriverStatus; lat?: number; lng?: number; city?: string }
  ): Promise<DriverProfileRecord | null> {
    const hasCoords = patch.lat !== undefined && patch.lng !== undefined;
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

  async updateDriverLocation(
    userId: string,
    coords: { lat: number; lng: number; city?: string }
  ): Promise<DriverProfileRecord | null> {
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

  async listNearbyDrivers(params: {
    lat: number;
    lng: number;
    radiusKm: number;
    vehicleType?: DriverVehicleType;
  }): Promise<NearbyDriverResult[]> {
    const clauses = [
      `dp.status = 'online'`,
      `dp.last_lat IS NOT NULL`,
      `dp.last_lng IS NOT NULL`,
      `u.is_active = TRUE`,
    ];
    const queryParams: unknown[] = [];
    if (params.vehicleType) {
      queryParams.push(params.vehicleType);
      clauses.push(`dp.vehicle_type = $${queryParams.length}`);
    }
    const res = await this.pool.query(
      `SELECT dp.*, u.full_name
       FROM driver_profiles dp
       INNER JOIN users u ON u.id = dp.user_id
       WHERE ${clauses.join(' AND ')}`,
      queryParams
    );

    const nearby: NearbyDriverResult[] = [];
    for (const row of res.rows) {
      const lat = Number(row.last_lat);
      const lng = Number(row.last_lng);
      const dist = haversineKm({ lat: params.lat, lng: params.lng }, { lat, lng });
      if (dist <= params.radiusKm) {
        nearby.push({
          user_id: String(row.user_id),
          full_name: String(row.full_name),
          vehicle_type: row.vehicle_type as DriverVehicleType,
          vehicle_model: String(row.vehicle_model),
          plate_number: String(row.plate_number),
          city: String(row.city),
          status: row.status as DriverStatus,
          rating: Number(row.rating || 5),
          lat,
          lng,
          distance_km: Number(dist.toFixed(2)),
          verified_by_admin: Boolean(row.verified_by_admin),
          location_updated_at: row.location_updated_at ? String(row.location_updated_at) : null,
        });
      }
    }
    return nearby.sort((a, b) => a.distance_km - b.distance_km).slice(0, 30);
  }

  async listDrivers(filter?: { city?: string; status?: DriverStatus }): Promise<DriverWithUser[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filter?.status) {
      params.push(filter.status);
      clauses.push(`dp.status = $${params.length}`);
    }
    if (filter?.city) {
      params.push(filter.city);
      clauses.push(`LOWER(dp.city) = LOWER($${params.length})`);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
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
      is_active: Boolean(r.is_active),
    }));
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
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      if (patch.isActive !== undefined) {
        await client.query(`UPDATE users SET is_active = $2 WHERE id = $1`, [
          userId,
          patch.isActive,
        ]);
      }
      const nextStatus = patch.isActive === false ? 'offline' : patch.status ?? null;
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
          patch.vehicleModel ?? null,
        ]
      );
      if (dpRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }
      const userRes = await client.query(
        `SELECT full_name, email, phone, is_active FROM users WHERE id = $1 LIMIT 1`,
        [userId]
      );
      if (userRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }
      await client.query('COMMIT');
      const u = userRes.rows[0];
      return {
        ...mapDriverProfile(dpRes.rows[0]),
        full_name: String(u.full_name),
        email: String(u.email),
        phone: u.phone ? String(u.phone) : null,
        is_active: Boolean(u.is_active),
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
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
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // Pelanggan yang sedang login dan daftar mitra dengan email yang sama
      // memakai ulang akunnya (dulu INSERT kedua -> tabrakan UNIQUE email).
      const userRes = input.userId
        ? await client.query(
            `UPDATE users
             SET phone = $2, full_name = $3,
                 avatar_url = COALESCE($4, avatar_url),
                 password_hash = $5, role = 'driver', is_active = TRUE
             WHERE id = $1 AND LOWER(email) = LOWER($6)
             RETURNING *`,
            [
              input.userId,
              input.phone,
              input.fullName,
              input.documents?.fotoDiri?.url ?? null,
              input.passwordHash,
              input.email,
            ]
          )
        : { rows: [] as UserRecord[] };
      const inserted =
        userRes.rows.length > 0
          ? userRes
          : await client.query(
              `INSERT INTO users (email, phone, full_name, avatar_url, password_hash, role)
               VALUES (LOWER($1), $2, $3, $4, $5, 'driver')
               RETURNING *`,
              [
                input.email,
                input.phone,
                input.fullName,
                input.documents?.fotoDiri?.url ?? null,
                input.passwordHash,
              ]
            );
      const user = inserted.rows[0] as UserRecord;
      // Daftar ulang sesudah ditolak: profil lama diganti data terbaru,
      // bukan INSERT kedua yang tabrakan primary key driver_profiles.
      await client.query(`DELETE FROM driver_profiles WHERE user_id = $1`, [user.id]);

      const dpRes = await client.query(
        `INSERT INTO driver_profiles (user_id, vehicle_type, vehicle_model, plate_number, city, status, verified_by_admin)
         VALUES ($1, $2, $3, $4, $5, 'offline', FALSE)
         RETURNING *`,
        [
          user.id,
          input.serviceType,
          input.vehicleModel,
          input.plateNumber.toUpperCase(),
          input.city,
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
          JSON.stringify(input.documents || {}),
        ]
      );
      const application = mapDriverApplication(appRes.rows[0]);

      await client.query('COMMIT');
      return { application, user, driverProfile };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async createPasswordReset(input: {
    userId: string;
    email: string;
    tokenHash: string;
    expiresAt: string;
  }): Promise<PasswordResetRecord> {
    const res = await this.pool.query(
      `INSERT INTO password_resets (user_id, email, token_hash, expires_at)
       VALUES ($1, LOWER($2), $3, $4)
       RETURNING *`,
      [input.userId, input.email, input.tokenHash, input.expiresAt]
    );
    return res.rows[0] as PasswordResetRecord;
  }

  async consumePasswordReset(input: {
    email: string;
    tokenHash: string;
    newPasswordHash: string;
  }): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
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
        await client.query('ROLLBACK');
        return false;
      }
      const resetRow = res.rows[0];
      await client.query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [
        resetRow.user_id,
        input.newPasswordHash,
      ]);
      await client.query(`UPDATE password_resets SET used_at = NOW() WHERE id = $1`, [
        resetRow.id,
      ]);
      await client.query('COMMIT');
      return true;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listDriverApplications(filter?: {
    userId?: string;
    status?: DriverApplicationStatus;
  }): Promise<DriverApplicationRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filter?.userId) {
      params.push(filter.userId);
      clauses.push(`user_id = $${params.length}`);
    }
    if (filter?.status) {
      params.push(filter.status);
      clauses.push(`status = $${params.length}`);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT * FROM driver_applications ${where} ORDER BY created_at DESC LIMIT 200`,
      params
    );
    return res.rows.map(mapDriverApplication);
  }

  async reviewDriverApplication(
    appId: string,
    decision: { status: 'disetujui' | 'ditolak'; adminNote?: string; reviewedBy: string }
  ): Promise<DriverApplicationRecord | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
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
        await client.query('ROLLBACK');
        return null;
      }
      const app = mapDriverApplication(res.rows[0]);

      if (decision.status === 'disetujui') {
        const userRes = app.user_id
          ? await client.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [app.user_id])
          : await client.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1', [
              app.email,
            ]);
        const linkedUser = userRes.rows[0] as UserRecord | undefined;
        if (linkedUser) {
          if (linkedUser.role === 'customer') {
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

      await client.query('COMMIT');
      return app;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listTariffs(regionCode?: string): Promise<TariffRecord[]> {
    const res = regionCode
      ? await this.pool.query(
          'SELECT * FROM tariffs WHERE region_code = LOWER($1) ORDER BY service_type ASC',
          [regionCode]
        )
      : await this.pool.query(
          'SELECT * FROM tariffs ORDER BY region_code ASC, service_type ASC'
        );
    return res.rows.map(mapTariff);
  }

  async getTariff(regionCode: string, serviceType: TariffServiceType): Promise<TariffRecord | null> {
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
        input.isActive,
      ]
    );
    return mapTariff(res.rows[0]);
  }

  async listProducts(filter?: {
    productType?: ProductType;
    includeInactive?: boolean;
  }): Promise<ProductRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (!filter?.includeInactive) {
      clauses.push('is_active = TRUE');
    }
    if (filter?.productType) {
      params.push(filter.productType);
      clauses.push(`product_type = $${params.length}`);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT * FROM products ${where} ORDER BY created_at DESC`,
      params
    );
    return res.rows.map(mapProduct);
  }

  async getProductById(id: string): Promise<ProductRecord | null> {
    const res = await this.pool.query('SELECT * FROM products WHERE id = $1 LIMIT 1', [id]);
    return res.rows[0] ? mapProduct(res.rows[0]) : null;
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
    if (input.id) {
      const res = await this.pool.query(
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
          input.isActive,
        ]
      );
      if (res.rows[0]) return mapProduct(res.rows[0]);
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
        input.isActive,
      ]
    );
    return mapProduct(res.rows[0]);
  }

  async deleteProduct(id: string): Promise<boolean> {
    const res = await this.pool.query('DELETE FROM products WHERE id = $1', [id]);
    return (res.rowCount || 0) > 0;
  }

  async listPromos(filter?: { includeInactive?: boolean }): Promise<PromoRecord[]> {
    const res = filter?.includeInactive
      ? await this.pool.query('SELECT * FROM promos ORDER BY created_at DESC')
      : await this.pool.query(
          `SELECT * FROM promos
           WHERE is_active = TRUE
             AND valid_until >= CURRENT_DATE
             AND (max_quota IS NULL OR used_count < max_quota)
           ORDER BY created_at DESC`
        );
    return res.rows.map(mapPromo);
  }

  async findActivePromoByCode(code: string): Promise<PromoRecord | null> {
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

  async incrementPromoUsage(code: string): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE promos
       SET used_count = used_count + 1
       WHERE UPPER(code) = UPPER($1)
         AND (max_quota IS NULL OR used_count < max_quota)`,
      [code]
    );
    return (res.rowCount || 0) > 0;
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
    if (input.id) {
      const res = await this.pool.query(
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
          input.isActive,
        ]
      );
      if (res.rows[0]) return mapPromo(res.rows[0]);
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
        input.isActive,
      ]
    );
    return mapPromo(res.rows[0]);
  }

  async deletePromo(id: string): Promise<boolean> {
    const res = await this.pool.query('DELETE FROM promos WHERE id = $1', [id]);
    return (res.rowCount || 0) > 0;
  }

  async listCartItems(
    userId: string
  ): Promise<Array<CartItemRecord & { product: ProductRecord }>> {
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
      product: mapProduct(row.product_json as Record<string, unknown>),
    }));
  }

  async addCartItem(input: {
    userId: string;
    productId: string;
    quantity: number;
    variantLabel?: string;
    notes?: string;
  }): Promise<CartItemRecord> {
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
      return upd.rows[0] as CartItemRecord;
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
        input.notes ?? null,
      ]
    );
    return res.rows[0] as CartItemRecord;
  }

  async updateCartItemQuantity(
    itemId: string,
    userId: string,
    quantity: number
  ): Promise<CartItemRecord | null> {
    const res = await this.pool.query(
      `UPDATE cart_items SET quantity = $3 WHERE id = $1 AND user_id = $2 RETURNING *`,
      [itemId, userId, quantity]
    );
    return (res.rows[0] as CartItemRecord) || null;
  }

  async removeCartItem(itemId: string, userId: string): Promise<boolean> {
    const res = await this.pool.query(
      `DELETE FROM cart_items WHERE id = $1 AND user_id = $2`,
      [itemId, userId]
    );
    return (res.rowCount || 0) > 0;
  }

  async clearCart(userId: string): Promise<void> {
    await this.pool.query(`DELETE FROM cart_items WHERE user_id = $1`, [userId]);
  }

  async createOrder(
    input: CreateOrderInput
  ): Promise<{ order: OrderRecord; payment: PaymentRecord }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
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
          JSON.stringify(input.metadata || {}),
        ]
      );
      const order = mapOrder(orderRes.rows[0]);

      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, changed_by_role, note)
         VALUES ($1, NULL, 'baru', $2, 'customer', 'Pesanan dibuat.')`,
        [order.id, input.customerId]
      );

      const expiresAt =
        input.paymentMethod === 'qris' || input.paymentMethod === 'transfer'
          ? new Date(Date.now() + 30 * 60 * 1000).toISOString()
          : null;

      const payRes = await client.query(
        `INSERT INTO payments (order_id, method, amount, status, instructions, expires_at)
         VALUES ($1, $2, $3, 'menunggu', '{}'::jsonb, $4)
         RETURNING *`,
        [order.id, input.paymentMethod, input.totalAmount, expiresAt]
      );
      const payment = mapPayment(payRes.rows[0]);

      await client.query('COMMIT');
      return { order, payment };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getOrderById(id: string): Promise<OrderRecord | null> {
    const res = await this.pool.query('SELECT * FROM orders WHERE id = $1 LIMIT 1', [id]);
    return res.rows[0] ? mapOrder(res.rows[0]) : null;
  }

  async getOrderByCode(orderCode: string): Promise<OrderRecord | null> {
    const res = await this.pool.query(
      'SELECT * FROM orders WHERE UPPER(order_code) = UPPER($1) LIMIT 1',
      [orderCode]
    );
    return res.rows[0] ? mapOrder(res.rows[0]) : null;
  }

  async listOrdersForCustomer(customerId: string): Promise<OrderRecord[]> {
    const res = await this.pool.query(
      'SELECT * FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 100',
      [customerId]
    );
    return res.rows.map(mapOrder);
  }

  async listOrdersForDriver(driverId: string): Promise<OrderRecord[]> {
    const res = await this.pool.query(
      'SELECT * FROM orders WHERE driver_id = $1 ORDER BY created_at DESC LIMIT 100',
      [driverId]
    );
    return res.rows.map(mapOrder);
  }

  async listAvailableOrdersForDriver(vehicleType: DriverVehicleType): Promise<OrderRecord[]> {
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

  async listAllOrders(filter?: OrderFilter): Promise<OrderRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filter?.serviceType) {
      params.push(filter.serviceType);
      clauses.push(`service_type = $${params.length}`);
    }
    if (filter?.status) {
      params.push(filter.status);
      clauses.push(`status = $${params.length}`);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    params.push(filter?.limit || 100);
    const res = await this.pool.query(
      `SELECT * FROM orders ${where} ORDER BY created_at DESC LIMIT $${params.length}`,
      params
    );
    return res.rows.map(mapOrder);
  }

  async claimOrderAtomic(orderId: string, driverId: string): Promise<ClaimOrderResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const dpRes = await client.query(
        'SELECT * FROM driver_profiles WHERE user_id = $1 FOR UPDATE',
        [driverId]
      );
      const driver = dpRes.rows[0] ? mapDriverProfile(dpRes.rows[0]) : undefined;
      if (!driver || driver.status !== 'online') {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'driver_unavailable' };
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
          'SELECT status, driver_id, service_type FROM orders WHERE id = $1',
          [orderId]
        );
        await client.query('ROLLBACK');
        if (checkRes.rows.length === 0) return { ok: false, reason: 'not_found' };
        const existing = checkRes.rows[0];
        if (existing.driver_id) return { ok: false, reason: 'already_claimed' };
        if (existing.status !== 'baru') return { ok: false, reason: 'wrong_status' };
        return { ok: false, reason: 'wrong_vehicle' };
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

      await client.query('COMMIT');
      return { ok: true, order };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async updateOrderStatus(
    orderId: string,
    toStatus: OrderStatus,
    changedBy: string,
    changedByRole: UserRole | 'system',
    note?: string
  ): Promise<OrderRecord | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const curRes = await client.query(
        'SELECT * FROM orders WHERE id = $1 FOR UPDATE',
        [orderId]
      );
      if (curRes.rows.length === 0) {
        await client.query('ROLLBACK');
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

      if (toStatus === 'selesai') {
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
      } else if (toStatus === 'dibatalkan' && updated.driver_id) {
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

      await client.query('COMMIT');
      return updated;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listOrderHistory(orderId: string): Promise<OrderStatusHistoryRecord[]> {
    const res = await this.pool.query(
      'SELECT * FROM order_status_history WHERE order_id = $1 ORDER BY created_at ASC',
      [orderId]
    );
    return res.rows as OrderStatusHistoryRecord[];
  }

  async upsertOrderRating(input: {
    orderId: string;
    customerId: string;
    driverId: string | null;
    rating: number;
    tags: string[];
    comment: string;
  }): Promise<OrderRatingRecord> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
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
          input.comment || '',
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
      await client.query('COMMIT');
      const row = res.rows[0];
      return {
        ...(row as OrderRatingRecord),
        rating: Number(row.rating),
        tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getOrderRating(orderId: string): Promise<OrderRatingRecord | null> {
    const res = await this.pool.query('SELECT * FROM order_ratings WHERE order_id = $1 LIMIT 1', [
      orderId,
    ]);
    if (!res.rows[0]) return null;
    const row = res.rows[0];
    return {
      ...(row as OrderRatingRecord),
      rating: Number(row.rating),
      tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    };
  }

  async getPaymentByOrderId(orderId: string): Promise<PaymentRecord | null> {
    const res = await this.pool.query(
      'SELECT * FROM payments WHERE order_id = $1 LIMIT 1',
      [orderId]
    );
    return res.rows[0] ? mapPayment(res.rows[0]) : null;
  }

  async listPayments(filter?: { status?: PaymentStatus }): Promise<PaymentRecord[]> {
    const res = filter?.status
      ? await this.pool.query(
          'SELECT * FROM payments WHERE status = $1 ORDER BY created_at DESC LIMIT 200',
          [filter.status]
        )
      : await this.pool.query('SELECT * FROM payments ORDER BY created_at DESC LIMIT 200');
    return res.rows.map(mapPayment);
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
        patch.provider !== undefined,
        patch.provider ?? null,
        patch.providerReference !== undefined,
        patch.providerReference ?? null,
        patch.instructions !== undefined ? JSON.stringify(patch.instructions) : null,
        patch.expiresAt !== undefined,
        patch.expiresAt ?? null,
      ]
    );
    return res.rows[0] ? mapPayment(res.rows[0]) : null;
  }

  async updatePaymentById(
    paymentId: string,
    patch: { status: PaymentStatus; providerReference?: string | null }
  ): Promise<PaymentRecord | null> {
    const res = await this.pool.query(
      `UPDATE payments
       SET status = $2,
           provider_reference = CASE WHEN $3 THEN $4 ELSE provider_reference END,
           paid_at = CASE WHEN $2 = 'dibayar' AND paid_at IS NULL THEN NOW() ELSE paid_at END
       WHERE id = $1
       RETURNING *`,
      [paymentId, patch.status, patch.providerReference !== undefined, patch.providerReference ?? null]
    );
    return res.rows[0] ? mapPayment(res.rows[0]) : null;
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
        input.publicUrl,
      ]
    );
    return res.rows[0] as UploadRecord;
  }

  async listUploadsByUser(userId: string): Promise<UploadRecord[]> {
    const res = await this.pool.query(
      'SELECT * FROM uploads WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100',
      [userId]
    );
    return res.rows as UploadRecord[];
  }

  async listChatMessages(orderId: string): Promise<ChatMessageRecord[]> {
    const res = await this.pool.query(
      'SELECT * FROM chat_messages WHERE order_id = $1 ORDER BY created_at ASC',
      [orderId]
    );
    return res.rows as ChatMessageRecord[];
  }

  async addChatMessage(input: {
    orderId: string;
    senderId: string;
    senderRole: UserRole;
    body: string;
  }): Promise<ChatMessageRecord> {
    const res = await this.pool.query(
      `INSERT INTO chat_messages (order_id, sender_id, sender_role, body)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [input.orderId, input.senderId, input.senderRole, input.body]
    );
    return res.rows[0] as ChatMessageRecord;
  }

  async createNotification(input: {
    userId: string;
    title: string;
    body: string;
    kind: string;
    orderId?: string | null;
  }): Promise<NotificationRecord> {
    const res = await this.pool.query(
      `INSERT INTO notifications (user_id, title, body, kind, order_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [input.userId, input.title, input.body, input.kind, input.orderId ?? null]
    );
    return res.rows[0] as NotificationRecord;
  }

  async listNotifications(userId: string, limit = 50): Promise<NotificationRecord[]> {
    const res = await this.pool.query(
      'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
      [userId, limit]
    );
    return res.rows as NotificationRecord[];
  }

  async markNotificationRead(notificationId: string, userId: string): Promise<boolean> {
    const res = await this.pool.query(
      'UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2',
      [notificationId, userId]
    );
    return (res.rowCount || 0) > 0;
  }

  async markAllNotificationsRead(userId: string): Promise<number> {
    const res = await this.pool.query(
      'UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE',
      [userId]
    );
    return res.rowCount || 0;
  }

  async savePushSubscription(input: {
    userId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent?: string | null;
  }): Promise<PushSubscriptionRecord> {
    const res = await this.pool.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (endpoint)
       DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent
       RETURNING *`,
      [input.userId, input.endpoint, input.p256dh, input.auth, input.userAgent ?? null]
    );
    return res.rows[0] as PushSubscriptionRecord;
  }

  async deletePushSubscription(userId: string, endpoint: string): Promise<boolean> {
    const res = await this.pool.query(
      'DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2',
      [userId, endpoint]
    );
    return (res.rowCount || 0) > 0;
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
        input.targetId ?? null,
      ]
    );
    return res.rows[0] as AuditLogRecord;
  }

  async listAuditLogs(filter?: {
    category?: AuditLogCategory;
    limit?: number;
  }): Promise<AuditLogRecord[]> {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    const res = filter?.category
      ? await this.pool.query(
          `SELECT * FROM audit_logs WHERE category = $1 ORDER BY created_at DESC LIMIT $2`,
          [filter.category, limit]
        )
      : await this.pool.query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1`, [
          limit,
        ]);
    return res.rows as AuditLogRecord[];
  }

  async getAppState(userId: string): Promise<Record<string, unknown>> {
    const res = await this.pool.query(
      'SELECT state_key, state_value FROM user_app_state WHERE user_id = $1',
      [userId]
    );
    return Object.fromEntries(
      res.rows.map((row: { state_key: string; state_value: unknown }) => [
        row.state_key,
        row.state_value,
      ])
    );
  }

  async migrateAppState(
    userId: string,
    entries: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const [key, value] of Object.entries(entries)) {
        await client.query(
          `INSERT INTO user_app_state (user_id, state_key, state_value)
           VALUES ($1, $2, $3::jsonb)
           ON CONFLICT (user_id, state_key) DO NOTHING`,
          [userId, key, JSON.stringify(value)]
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return this.getAppState(userId);
  }

  async setAppState(userId: string, key: string, value: unknown): Promise<void> {
    await this.pool.query(
      `INSERT INTO user_app_state (user_id, state_key, state_value)
       VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (user_id, state_key)
       DO UPDATE SET state_value = EXCLUDED.state_value, updated_at = now()`,
      [userId, key, JSON.stringify(value)]
    );
  }

  async ensureDriverWallet(driverId: string): Promise<DriverWalletRecord> {
    await this.pool.query(
      `INSERT INTO driver_wallets (user_id, balance, held_balance)
       VALUES ($1, 0, 0)
       ON CONFLICT (user_id) DO NOTHING`,
      [driverId]
    );
    const res = await this.pool.query(`SELECT * FROM driver_wallets WHERE user_id = $1`, [
      driverId,
    ]);
    return mapWallet(res.rows[0]);
  }

  async getDriverWallet(driverId: string): Promise<DriverWalletRecord> {
    return this.ensureDriverWallet(driverId);
  }

  async listDriverWallets(): Promise<DriverWalletWithUser[]> {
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
      vehicle_type: (row.vehicle_type as DriverVehicleType | null) ?? null,
      plate_number: row.plate_number ? String(row.plate_number) : null,
    }));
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
        input.expiresAt ?? null,
      ]
    );
    return mapDeposit(res.rows[0]);
  }

  async getWalletDepositById(id: string): Promise<WalletDepositRecord | null> {
    const res = await this.pool.query(
      `SELECT d.*, u.full_name AS driver_name, u.email AS driver_email
       FROM wallet_deposits d
       LEFT JOIN users u ON u.id = d.driver_id
       WHERE d.id = $1`,
      [id]
    );
    return res.rows.length > 0 ? mapDeposit(res.rows[0]) : null;
  }

  async getWalletDepositByRef(referenceCode: string): Promise<WalletDepositRecord | null> {
    const res = await this.pool.query(
      `SELECT d.*, u.full_name AS driver_name, u.email AS driver_email
       FROM wallet_deposits d
       LEFT JOIN users u ON u.id = d.driver_id
       WHERE d.reference_code = $1`,
      [referenceCode]
    );
    return res.rows.length > 0 ? mapDeposit(res.rows[0]) : null;
  }

  async listWalletDeposits(filter?: {
    driverId?: string;
    status?: WalletDepositStatus;
    limit?: number;
  }): Promise<WalletDepositRecord[]> {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter?.driverId) {
      params.push(filter.driverId);
      conditions.push(`d.driver_id = $${params.length}`);
    }
    if (filter?.status) {
      params.push(filter.status);
      conditions.push(`d.status = $${params.length}`);
    }
    params.push(limit);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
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

  async confirmWalletDepositAtomic(input: {
    depositId: string;
    status: 'dibayar' | 'gagal' | 'kedaluwarsa';
    actorId?: string | null;
    provider?: string | null;
    providerReference?: string | null;
    note?: string | null;
  }): Promise<ConfirmDepositResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const depRes = await client.query(
        `SELECT * FROM wallet_deposits WHERE id = $1 FOR UPDATE`,
        [input.depositId]
      );
      if (depRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'not_found' };
      }
      const existing = mapDeposit(depRes.rows[0]);
      if (existing.status !== 'menunggu') {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'already_processed', deposit: existing };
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
          input.note ?? null,
        ]
      );
      const deposit = mapDeposit(updDepRes.rows[0]);

      let wallet = walletBefore;
      let ledger: WalletLedgerRecord | undefined;

      if (input.status === 'dibayar') {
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
            input.actorId ?? null,
          ]
        );
        ledger = mapLedger(ledRes.rows[0]);
      }

      await client.query('COMMIT');
      return { ok: true, deposit, wallet, ...(ledger ? { ledger } : {}) };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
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
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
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
        await client.query('ROLLBACK');
        return {
          ok: false,
          reason: 'insufficient_balance',
          availableBalance: walletBefore.balance,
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
        await client.query('ROLLBACK');
        return {
          ok: false,
          reason: 'insufficient_balance',
          availableBalance: walletBefore.balance,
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
          input.note ?? null,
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
          `Saldo ditahan untuk WD ${input.destinationChannel} ${input.destinationAccount}${fee > 0 ? ` (termasuk biaya Rp${fee.toLocaleString('id-ID')})` : ''}`,
        ]
      );
      const ledger = mapLedger(ledRes.rows[0]);

      await client.query('COMMIT');
      return { ok: true, withdrawal, wallet, ledger };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getWalletWithdrawalById(id: string): Promise<WalletWithdrawalRecord | null> {
    const res = await this.pool.query(
      `SELECT w.*, u.full_name AS driver_name, u.email AS driver_email
       FROM wallet_withdrawals w
       LEFT JOIN users u ON u.id = w.driver_id
       WHERE w.id = $1`,
      [id]
    );
    return res.rows.length > 0 ? mapWithdrawal(res.rows[0]) : null;
  }

  async listWalletWithdrawals(filter?: {
    driverId?: string;
    status?: WalletWithdrawalStatus;
    limit?: number;
  }): Promise<WalletWithdrawalRecord[]> {
    const limit = Math.min(200, Math.max(1, filter?.limit || 100));
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filter?.driverId) {
      params.push(filter.driverId);
      conditions.push(`w.driver_id = $${params.length}`);
    }
    if (filter?.status) {
      params.push(filter.status);
      conditions.push(`w.status = $${params.length}`);
    }
    params.push(limit);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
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

  async reviewWalletWithdrawalAtomic(input: {
    withdrawalId: string;
    status: 'disetujui' | 'ditolak' | 'dibayar';
    reviewedBy: string;
    adminNote?: string | null;
    proofReference?: string | null;
  }): Promise<ReviewWithdrawalResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const wdRes = await client.query(
        `SELECT * FROM wallet_withdrawals WHERE id = $1 FOR UPDATE`,
        [input.withdrawalId]
      );
      if (wdRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'not_found' };
      }
      const existing = mapWithdrawal(wdRes.rows[0]);
      if (existing.status === 'ditolak' || existing.status === 'dibayar') {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'already_processed', withdrawal: existing };
      }
      if (existing.status === 'disetujui' && input.status === 'disetujui') {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'already_processed', withdrawal: existing };
      }

      const walletRes = await client.query(
        `SELECT * FROM driver_wallets WHERE user_id = $1 FOR UPDATE`,
        [existing.driver_id]
      );
      if (walletRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'invalid_transition', withdrawal: existing };
      }
      const walletBefore = mapWallet(walletRes.rows[0]);
      let wallet = walletBefore;
      let ledger: WalletLedgerRecord | undefined;

      if (input.status === 'ditolak') {
        if (walletBefore.held_balance < existing.total_deducted) {
          await client.query('ROLLBACK');
          return { ok: false, reason: 'invalid_transition', withdrawal: existing };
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
            `Pengembalian saldo WD ditolak (${existing.reference_code})${input.adminNote ? `: ${input.adminNote}` : ''}`,
            input.reviewedBy,
          ]
        );
        ledger = mapLedger(ledRes.rows[0]);
      } else if (input.status === 'dibayar') {
        if (walletBefore.held_balance < existing.total_deducted) {
          await client.query('ROLLBACK');
          return { ok: false, reason: 'invalid_transition', withdrawal: existing };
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
            `WD dicairkan ke ${existing.destination_channel} ${existing.destination_account}${input.proofReference ? ` (Ref: ${input.proofReference})` : ''}`,
            input.reviewedBy,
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
          input.proofReference ?? null,
        ]
      );
      const withdrawal = mapWithdrawal(updWdRes.rows[0]);

      await client.query('COMMIT');
      return { ok: true, withdrawal, wallet, ...(ledger ? { ledger } : {}) };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listWalletLedger(filter?: {
    driverId?: string;
    limit?: number;
  }): Promise<WalletLedgerRecord[]> {
    const limit = Math.min(300, Math.max(1, filter?.limit || 100));
    const res = filter?.driverId
      ? await this.pool.query(
          `SELECT l.*, u.full_name AS driver_name, u.email AS driver_email
           FROM wallet_ledger l
           LEFT JOIN users u ON u.id = l.driver_id
           WHERE l.driver_id = $1
           ORDER BY l.created_at DESC
           LIMIT $2`,
          [filter.driverId, limit]
        )
      : await this.pool.query(
          `SELECT l.*, u.full_name AS driver_name, u.email AS driver_email
           FROM wallet_ledger l
           LEFT JOIN users u ON u.id = l.driver_id
           ORDER BY l.created_at DESC
           LIMIT $1`,
          [limit]
        );
    return res.rows.map(mapLedger);
  }

  async getAdminWalletSummary(): Promise<AdminWalletSummary> {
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
      ),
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
      paidWithdrawalsAmount: Number(wdRes.rows[0].paid_amount || 0),
    };
  }
}
