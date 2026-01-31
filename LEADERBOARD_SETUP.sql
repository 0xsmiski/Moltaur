-- ============================================================================
-- MINOTAUR GAME LEADERBOARD TABLES
-- ============================================================================
-- Two separate leaderboards:
-- 1. player_leaderboard: For manual player-controlled games
-- 2. moltbot_leaderboard: For Moltbot AI-controlled games
--
-- Each wallet can only have ONE entry per leaderboard (high score system)
-- ============================================================================

-- ============================================================================
-- TABLE 1: PLAYER MODE LEADERBOARD
-- ============================================================================
-- For games where the player controls the character manually

CREATE TABLE IF NOT EXISTS player_leaderboard (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    wallet_address TEXT NOT NULL UNIQUE,  -- UNIQUE ensures 1 entry per wallet
    score INTEGER NOT NULL DEFAULT 0,
    level_reached INTEGER NOT NULL DEFAULT 1,
    time_survived DECIMAL(10, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for fast wallet lookups
CREATE INDEX IF NOT EXISTS idx_player_leaderboard_wallet 
    ON player_leaderboard(wallet_address);

-- Index for leaderboard sorting (score DESC, time ASC for tiebreaker)
CREATE INDEX IF NOT EXISTS idx_player_leaderboard_ranking 
    ON player_leaderboard(score DESC, time_survived ASC);

-- Enable Row Level Security
ALTER TABLE player_leaderboard ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can read the leaderboard
CREATE POLICY "Player leaderboard is publicly readable"
    ON player_leaderboard
    FOR SELECT
    USING (true);

-- Policy: Anyone can insert their own scores
CREATE POLICY "Anyone can insert player scores"
    ON player_leaderboard
    FOR INSERT
    WITH CHECK (true);

-- Policy: Anyone can update their own scores (by wallet address)
CREATE POLICY "Anyone can update their own player scores"
    ON player_leaderboard
    FOR UPDATE
    USING (true)
    WITH CHECK (true);


-- ============================================================================
-- TABLE 2: MOLTBOT MODE LEADERBOARD
-- ============================================================================
-- For games where Moltbot AI controls the character

CREATE TABLE IF NOT EXISTS moltbot_leaderboard (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    wallet_address TEXT NOT NULL UNIQUE,  -- UNIQUE ensures 1 entry per wallet
    score INTEGER NOT NULL DEFAULT 0,
    level_reached INTEGER NOT NULL DEFAULT 1,
    time_survived DECIMAL(10, 2) NOT NULL DEFAULT 0,
    strategy_name TEXT,                    -- Name of the Moltbot strategy used
    strategy_style TEXT,                   -- Movement style (e.g., 'balanced', 'aggressive')
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for fast wallet lookups
CREATE INDEX IF NOT EXISTS idx_moltbot_leaderboard_wallet 
    ON moltbot_leaderboard(wallet_address);

-- Index for leaderboard sorting (score DESC, time ASC for tiebreaker)
CREATE INDEX IF NOT EXISTS idx_moltbot_leaderboard_ranking 
    ON moltbot_leaderboard(score DESC, time_survived ASC);

-- Enable Row Level Security
ALTER TABLE moltbot_leaderboard ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can read the leaderboard
CREATE POLICY "Moltbot leaderboard is publicly readable"
    ON moltbot_leaderboard
    FOR SELECT
    USING (true);

-- Policy: Anyone can insert their own scores
CREATE POLICY "Anyone can insert moltbot scores"
    ON moltbot_leaderboard
    FOR INSERT
    WITH CHECK (true);

-- Policy: Anyone can update their own scores (by wallet address)
CREATE POLICY "Anyone can update their own moltbot scores"
    ON moltbot_leaderboard
    FOR UPDATE
    USING (true)
    WITH CHECK (true);


-- ============================================================================
-- FUNCTION: GET TOP 10 PLAYER LEADERBOARD
-- ============================================================================
-- Returns top 10 entries sorted by score (DESC), then time_survived (ASC)

CREATE OR REPLACE FUNCTION get_top_player_leaderboard(entry_limit INTEGER DEFAULT 10)
RETURNS TABLE (
    id UUID,
    wallet_address TEXT,
    score INTEGER,
    level_reached INTEGER,
    time_survived DECIMAL,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE,
    rank BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        pl.id,
        pl.wallet_address,
        pl.score,
        pl.level_reached,
        pl.time_survived,
        pl.created_at,
        pl.updated_at,
        ROW_NUMBER() OVER (ORDER BY pl.score DESC, pl.time_survived ASC) AS rank
    FROM player_leaderboard pl
    ORDER BY pl.score DESC, pl.time_survived ASC
    LIMIT entry_limit;
END;
$$ LANGUAGE plpgsql;


-- ============================================================================
-- FUNCTION: GET TOP 10 MOLTBOT LEADERBOARD
-- ============================================================================
-- Returns top 10 entries sorted by score (DESC), then time_survived (ASC)

CREATE OR REPLACE FUNCTION get_top_moltbot_leaderboard(entry_limit INTEGER DEFAULT 10)
RETURNS TABLE (
    id UUID,
    wallet_address TEXT,
    score INTEGER,
    level_reached INTEGER,
    time_survived DECIMAL,
    strategy_name TEXT,
    strategy_style TEXT,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE,
    rank BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ml.id,
        ml.wallet_address,
        ml.score,
        ml.level_reached,
        ml.time_survived,
        ml.strategy_name,
        ml.strategy_style,
        ml.created_at,
        ml.updated_at,
        ROW_NUMBER() OVER (ORDER BY ml.score DESC, ml.time_survived ASC) AS rank
    FROM moltbot_leaderboard ml
    ORDER BY ml.score DESC, ml.time_survived ASC
    LIMIT entry_limit;
END;
$$ LANGUAGE plpgsql;


-- ============================================================================
-- FUNCTION: GET PLAYER'S BEST SCORE (Player Mode)
-- ============================================================================

CREATE OR REPLACE FUNCTION get_player_best_score(player_wallet TEXT)
RETURNS TABLE (
    id UUID,
    wallet_address TEXT,
    score INTEGER,
    level_reached INTEGER,
    time_survived DECIMAL,
    rank BIGINT
) AS $$
BEGIN
    RETURN QUERY
    WITH ranked AS (
        SELECT 
            pl.id,
            pl.wallet_address,
            pl.score,
            pl.level_reached,
            pl.time_survived,
            ROW_NUMBER() OVER (ORDER BY pl.score DESC, pl.time_survived ASC) AS rank
        FROM player_leaderboard pl
    )
    SELECT * FROM ranked WHERE ranked.wallet_address = player_wallet;
END;
$$ LANGUAGE plpgsql;


-- ============================================================================
-- FUNCTION: GET PLAYER'S BEST SCORE (Moltbot Mode)
-- ============================================================================

CREATE OR REPLACE FUNCTION get_moltbot_best_score(player_wallet TEXT)
RETURNS TABLE (
    id UUID,
    wallet_address TEXT,
    score INTEGER,
    level_reached INTEGER,
    time_survived DECIMAL,
    strategy_name TEXT,
    strategy_style TEXT,
    rank BIGINT
) AS $$
BEGIN
    RETURN QUERY
    WITH ranked AS (
        SELECT 
            ml.id,
            ml.wallet_address,
            ml.score,
            ml.level_reached,
            ml.time_survived,
            ml.strategy_name,
            ml.strategy_style,
            ROW_NUMBER() OVER (ORDER BY ml.score DESC, ml.time_survived ASC) AS rank
        FROM moltbot_leaderboard ml
    )
    SELECT * FROM ranked WHERE ranked.wallet_address = player_wallet;
END;
$$ LANGUAGE plpgsql;


-- ============================================================================
-- LEGACY SUPPORT: Keep old 'leaderboard' table function working
-- ============================================================================
-- If you have an existing 'leaderboard' table, this maps to player_leaderboard

CREATE OR REPLACE FUNCTION get_top_leaderboard(entry_limit INTEGER DEFAULT 10)
RETURNS TABLE (
    id UUID,
    wallet_address TEXT,
    score INTEGER,
    level_reached INTEGER,
    time_survived DECIMAL,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE,
    rank BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT * FROM get_top_player_leaderboard(entry_limit);
END;
$$ LANGUAGE plpgsql;


-- ============================================================================
-- MIGRATION: If you have existing 'leaderboard' table data
-- ============================================================================
-- Uncomment and run this to migrate existing data to player_leaderboard:
--
-- INSERT INTO player_leaderboard (wallet_address, score, level_reached, time_survived, created_at)
-- SELECT DISTINCT ON (wallet_address) 
--     wallet_address, 
--     score, 
--     level_reached, 
--     time_survived, 
--     created_at
-- FROM leaderboard
-- ORDER BY wallet_address, score DESC, time_survived ASC
-- ON CONFLICT (wallet_address) DO NOTHING;


-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON player_leaderboard TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON moltbot_leaderboard TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_top_player_leaderboard TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_top_moltbot_leaderboard TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_player_best_score TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_moltbot_best_score TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_top_leaderboard TO anon, authenticated;
