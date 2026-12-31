-- KamOjek Driver/Kurir Wallet, Deposit, Withdrawal (WD), and Ledger Migration (Idempotent)
-- Run via: npm run db:migrate

CREATE TABLE IF NOT EXISTS driver_wallets (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
  held_balance BIGINT NOT NULL DEFAULT 0 CHECK (held_balance >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_deposits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT NOT NULL UNIQUE,
  driver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('qris', 'transfer', 'ewallet', 'gateway')),
  status TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'dibayar', 'gagal', 'kedaluwarsa')),
  provider TEXT NOT NULL DEFAULT 'manual',
  provider_reference TEXT,
  note TEXT,
  instructions JSONB NOT NULL DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ,
  confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_deposits_driver ON wallet_deposits (driver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_deposits_status ON wallet_deposits (status, created_at DESC);

DROP TRIGGER IF EXISTS trg_wallet_deposits_updated_at ON wallet_deposits;
CREATE TRIGGER trg_wallet_deposits_updated_at
  BEFORE UPDATE ON wallet_deposits
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS wallet_withdrawals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT NOT NULL UNIQUE,
  driver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL CHECK (amount > 0),
  fee BIGINT NOT NULL DEFAULT 0 CHECK (fee >= 0),
  total_deducted BIGINT NOT NULL CHECK (total_deducted >= amount),
  net_amount BIGINT NOT NULL CHECK (net_amount = amount),
  destination_type TEXT NOT NULL CHECK (destination_type IN ('bank', 'ewallet')),
  destination_channel TEXT NOT NULL,
  destination_account TEXT NOT NULL,
  destination_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'disetujui', 'ditolak', 'dibayar')),
  note TEXT,
  admin_note TEXT,
  proof_reference TEXT,
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_withdrawals_driver ON wallet_withdrawals (driver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_withdrawals_status ON wallet_withdrawals (status, created_at DESC);

DROP TRIGGER IF EXISTS trg_wallet_withdrawals_updated_at ON wallet_withdrawals;
CREATE TRIGGER trg_wallet_withdrawals_updated_at
  BEFORE UPDATE ON wallet_withdrawals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS wallet_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('deposit_credit', 'withdraw_hold', 'withdraw_refund', 'withdraw_payout', 'adjustment')),
  direction TEXT NOT NULL CHECK (direction IN ('credit', 'debit', 'info')),
  amount BIGINT NOT NULL CHECK (amount > 0),
  balance_before BIGINT NOT NULL CHECK (balance_before >= 0),
  balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
  held_before BIGINT NOT NULL CHECK (held_before >= 0),
  held_after BIGINT NOT NULL CHECK (held_after >= 0),
  reference_type TEXT NOT NULL CHECK (reference_type IN ('deposit', 'withdrawal', 'admin')),
  reference_id TEXT NOT NULL,
  reference_code TEXT NOT NULL,
  description TEXT NOT NULL,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_ledger_driver ON wallet_ledger (driver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_ref ON wallet_ledger (reference_type, reference_id);
