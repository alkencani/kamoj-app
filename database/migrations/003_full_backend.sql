-- KamOjek PostgreSQL Full Backend Migration (Idempotent on existing 001_init.sql DBs)
-- Run via: npm run db:migrate

ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- Allow kurir in driver_profiles vehicle_type alongside motor & mobil
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'driver_profiles_vehicle_type_check'
  ) THEN
    ALTER TABLE driver_profiles DROP CONSTRAINT driver_profiles_vehicle_type_check;
  END IF;
  ALTER TABLE driver_profiles
    ADD CONSTRAINT driver_profiles_vehicle_type_check
    CHECK (vehicle_type IN ('motor', 'mobil', 'kurir'));
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

-- Expand products for Food, Kurir, Video, Jasa Video alongside Desain, Jasa, Ebook
ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS stock INTEGER CHECK (stock IS NULL OR stock >= 0);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_product_type_check'
  ) THEN
    ALTER TABLE products DROP CONSTRAINT products_product_type_check;
  END IF;
  ALTER TABLE products
    ADD CONSTRAINT products_product_type_check
    CHECK (product_type IN ('desain', 'jasa', 'ebook', 'food', 'kurir', 'video', 'jasa_video'));
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

-- Expand promos with optional quota & usage counter
ALTER TABLE promos ADD COLUMN IF NOT EXISTS max_quota INTEGER CHECK (max_quota IS NULL OR max_quota > 0);
ALTER TABLE promos ADD COLUMN IF NOT EXISTS used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'promos_service_scope_check'
  ) THEN
    ALTER TABLE promos DROP CONSTRAINT promos_service_scope_check;
  END IF;
  ALTER TABLE promos
    ADD CONSTRAINT promos_service_scope_check
    CHECK (service_scope IN ('semua', 'motor', 'mobil', 'kurir', 'food', 'desain', 'jasa', 'ebook', 'video', 'jasa_video'));
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

-- Expand orders service_type for video & jasa_video
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_service_type_check'
  ) THEN
    ALTER TABLE orders DROP CONSTRAINT orders_service_type_check;
  END IF;
  ALTER TABLE orders
    ADD CONSTRAINT orders_service_type_check
    CHECK (service_type IN ('motor', 'mobil', 'kurir', 'food', 'desain', 'jasa', 'ebook', 'video', 'jasa_video'));
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

-- Expand payments status to include 'kedaluwarsa' + payment instructions & expiry
ALTER TABLE payments ADD COLUMN IF NOT EXISTS instructions JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'payments_status_check'
  ) THEN
    ALTER TABLE payments DROP CONSTRAINT payments_status_check;
  END IF;
  ALTER TABLE payments
    ADD CONSTRAINT payments_status_check
    CHECK (status IN ('menunggu', 'dibayar', 'gagal', 'kedaluwarsa', 'refund'));
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

-- 10. DRIVER / KURIR APPLICATIONS (for registration + document upload + admin review)
CREATE TABLE IF NOT EXISTS driver_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  nik TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Jakarta',
  address TEXT NOT NULL,
  service_type TEXT NOT NULL CHECK (service_type IN ('motor', 'mobil', 'kurir')),
  vehicle_model TEXT NOT NULL,
  vehicle_year TEXT NOT NULL,
  vehicle_color TEXT NOT NULL,
  plate_number TEXT NOT NULL,
  documents JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'disetujui', 'ditolak')),
  admin_note TEXT,
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_driver_applications_status ON driver_applications (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_driver_applications_user ON driver_applications (user_id);

DROP TRIGGER IF EXISTS trg_driver_applications_updated_at ON driver_applications;
CREATE TRIGGER trg_driver_applications_updated_at
  BEFORE UPDATE ON driver_applications
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 11. CART ITEMS (Design / Food / Kurir products checkout)
CREATE TABLE IF NOT EXISTS cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1 AND quantity <= 99),
  variant_label TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cart_items_user ON cart_items (user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_cart_items_updated_at ON cart_items;
CREATE TRIGGER trg_cart_items_updated_at
  BEFORE UPDATE ON cart_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 12. UPLOADED FILES METADATA (local server storage or S3-compatible URLs)
CREATE TABLE IF NOT EXISTS uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('avatar', 'driver_doc', 'product', 'general')),
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  storage_driver TEXT NOT NULL CHECK (storage_driver IN ('local', 's3')),
  storage_key TEXT NOT NULL,
  public_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_uploads_user ON uploads (user_id, created_at DESC);

-- 13. IN-APP NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'sistem',
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, is_read, created_at DESC);

-- 14. WEB PUSH SUBSCRIPTIONS (VAPID ready)
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions (user_id);

-- 15. ORDER RATINGS
CREATE TABLE IF NOT EXISTS order_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  driver_id UUID REFERENCES users(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. PASSWORD RESETS (hashed token, expires in 15 minutes)
CREATE TABLE IF NOT EXISTS password_resets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_resets_email ON password_resets (LOWER(email), created_at DESC);

-- 17. ADMIN AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('order', 'driver', 'tarif', 'promo', 'produk', 'pembayaran', 'pelanggan', 'sistem')),
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_category ON audit_logs (category, created_at DESC);

