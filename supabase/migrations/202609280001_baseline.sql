-- Fresh installations only. Existing installations should baseline this version.
DO $base$
BEGIN
  IF to_regclass('public.oaths') IS NOT NULL THEN RETURN; END IF;
-- ============================================================
-- ENUMS
-- ============================================================

CREATE TYPE oath_type AS ENUM ('solo', 'duo', 'squad');
CREATE TYPE oath_status AS ENUM ('pending', 'active', 'completed', 'failed', 'disputed', 'cancelled');
CREATE TYPE verification_method AS ENUM ('nominee', 'peer', 'quorum', 'solo_lonely', 'app_blocking');
CREATE TYPE consequence_type AS ENUM (
  'anti_charity',
  'public_shame',
  'shared_oath',
  'physical_debt',
  'mutual_destruction',
  'deadweight_tag',
  'bounty_split',
  'squad_lockdown',
  'fiat',
  'social_ransom',
  'app_blocking',
  'combined'
);
CREATE TYPE proof_status AS ENUM ('pending_review', 'verified', 'rejected', 'disputed');
CREATE TYPE transaction_type AS ENUM ('deposit', 'withdrawal', 'escrow_lock', 'escrow_release', 'penalty', 'reward', 'house_cut');
CREATE TYPE wall_type AS ENUM ('shame', 'honor');

-- ============================================================
-- PROFILES (extends Supabase auth.users)
-- ============================================================

CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  phone TEXT,
  oaths_created INTEGER DEFAULT 0,
  oaths_completed INTEGER DEFAULT 0,
  oaths_failed INTEGER DEFAULT 0,
  total_staked NUMERIC(12,2) DEFAULT 0,
  total_lost NUMERIC(12,2) DEFAULT 0,
  total_won NUMERIC(12,2) DEFAULT 0,
  reputation_score INTEGER DEFAULT 100,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- WALLETS (Simulated Fiat Ledger)
-- ============================================================

CREATE TABLE wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  balance NUMERIC(12,2) DEFAULT 0 CHECK (balance >= 0),
  escrow_locked NUMERIC(12,2) DEFAULT 0 CHECK (escrow_locked >= 0),
  total_deposited NUMERIC(12,2) DEFAULT 0,
  total_withdrawn NUMERIC(12,2) DEFAULT 0,
  total_won NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_lost NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- ============================================================
-- TRANSACTIONS (Ledger entries)
-- ============================================================

CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  oath_id UUID, -- linked later via FK
  type transaction_type NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- OATHS (Core entity)
-- ============================================================

CREATE TABLE oaths (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,

  -- The oath itself
  oath_statement TEXT NOT NULL,        -- "I swear to..."
  deadline TIMESTAMPTZ NOT NULL,       -- "...by [date]"

  -- Type & mechanics
  oath_type oath_type NOT NULL DEFAULT 'solo',
  verification_method verification_method NOT NULL DEFAULT 'solo_lonely',
  consequence_type consequence_type NOT NULL DEFAULT 'fiat',

  -- Stakes
  stake_amount NUMERIC(12,2) DEFAULT 0,
  house_cut_percent NUMERIC(4,2) DEFAULT 10.00 CHECK (house_cut_percent >= 5 AND house_cut_percent <= 15),

  -- Social ransom & Nominee
  social_ransom_phone TEXT,
  social_ransom_message TEXT,
  nominee_email TEXT,

  -- Status
  status oath_status NOT NULL DEFAULT 'pending',

  -- Squad config
  min_players INTEGER DEFAULT 1,
  max_players INTEGER DEFAULT 1,

  -- Opponent (duo)
  opponent_id UUID REFERENCES profiles(id),

  -- Result
  completed_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  failure_excuse TEXT,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add FK from transactions to oaths
ALTER TABLE transactions ADD CONSTRAINT fk_transactions_oath
  FOREIGN KEY (oath_id) REFERENCES oaths(id) ON DELETE SET NULL;

-- ============================================================
-- NOMINEES (Third-party verifiers)
-- ============================================================

CREATE TABLE nominees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  oath_id UUID NOT NULL REFERENCES oaths(id) ON DELETE CASCADE,
  name TEXT,
  email TEXT,
  phone TEXT,
  verification_token UUID DEFAULT gen_random_uuid(),
  verified BOOLEAN DEFAULT FALSE,
  verdict TEXT, -- 'success' or 'penalty'
  verdict_note TEXT,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- GROUP MEMBERS (Squad pools)
-- ============================================================

CREATE TABLE group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  oath_id UUID NOT NULL REFERENCES oaths(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  stake_amount NUMERIC(12,2) DEFAULT 0,
  status TEXT DEFAULT 'joined' CHECK (status IN ('invited', 'joined', 'completed', 'failed', 'eliminated')),
  proof_submitted BOOLEAN DEFAULT FALSE,
  votes_received INTEGER DEFAULT 0,
  votes_needed INTEGER DEFAULT 0,
  is_winner BOOLEAN DEFAULT FALSE,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(oath_id, user_id)
);

-- ============================================================
-- PROOFS (Evidence uploads)
-- ============================================================

CREATE TABLE proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  oath_id UUID NOT NULL REFERENCES oaths(id) ON DELETE CASCADE,
  submitted_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  proof_type TEXT NOT NULL CHECK (proof_type IN ('photo', 'video', 'screenshot', 'link', 'text')),
  proof_url TEXT,
  proof_text TEXT,
  status proof_status DEFAULT 'pending_review',
  reviewer_id UUID REFERENCES profiles(id),
  review_note TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- VOTES (Quorum voting for squads)
-- ============================================================

CREATE TABLE votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proof_id UUID NOT NULL REFERENCES proofs(id) ON DELETE CASCADE,
  voter_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  oath_id UUID NOT NULL REFERENCES oaths(id) ON DELETE CASCADE,
  vote BOOLEAN NOT NULL, -- true = verify, false = reject
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(proof_id, voter_id)
);

-- ============================================================
-- WALL OF SHAME / HONOR
-- ============================================================

CREATE TABLE wall_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  oath_id UUID NOT NULL REFERENCES oaths(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  wall_type wall_type NOT NULL,
  oath_statement TEXT NOT NULL,
  stake_amount NUMERIC(12,2) DEFAULT 0,
  excuse TEXT,
  username TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX idx_oaths_creator ON oaths(creator_id);
CREATE INDEX idx_oaths_status ON oaths(status);
CREATE INDEX idx_oaths_type ON oaths(oath_type);
CREATE INDEX idx_oaths_deadline ON oaths(deadline);
CREATE INDEX idx_transactions_wallet ON transactions(wallet_id);
CREATE INDEX idx_proofs_oath ON proofs(oath_id);
CREATE INDEX idx_group_members_oath ON group_members(oath_id);
CREATE INDEX idx_group_members_user ON group_members(user_id);
CREATE INDEX idx_wall_entries_type ON wall_entries(wall_type);
CREATE INDEX idx_wall_entries_created ON wall_entries(created_at DESC);
CREATE INDEX idx_nominees_token ON nominees(verification_token);
END
$base$;
    CREATE OR REPLACE FUNCTION create_wallet_for_user() RETURNS TRIGGER AS $$
    BEGIN
      INSERT INTO public.wallets (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql SECURITY DEFINER;
DROP TRIGGER IF EXISTS on_profile_created ON public.profiles;
CREATE TRIGGER on_profile_created AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION create_wallet_for_user();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oaths ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nominees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wall_entries ENABLE ROW LEVEL SECURITY;
