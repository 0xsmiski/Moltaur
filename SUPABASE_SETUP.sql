-- ============================================================================
-- MOLTTAUR LEADERBOARD - SUPABASE SQL SCHEMA
-- ============================================================================
-- Run these SQL commands in your Supabase SQL Editor
-- Dashboard: https://supabase.com/dashboard/project/YOUR_PROJECT/editor
-- ============================================================================

-- Step 1: Create the leaderboard table
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.leaderboard (
    -- Primary key
    id BIGSERIAL PRIMARY KEY,
    
    -- Player identification
    wallet_address TEXT NOT NULL,
    
    -- Game stats
    score INTEGER NOT NULL DEFAULT 0,
    level_reached INTEGER NOT NULL DEFAULT 1,
    time_survived NUMERIC(10, 3) NOT NULL DEFAULT 0,
    
    -- Metadata
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT score_positive CHECK (score >= 0),
    CONSTRAINT level_positive CHECK (level_reached >= 1),
    CONSTRAINT time_positive CHECK (time_survived >= 0)
);

-- Step 2: Create indexes for performance
-- ============================================================================
-- Index for leaderboard queries (score DESC, time ASC for tiebreakers)
CREATE INDEX IF NOT EXISTS idx_leaderboard_ranking 
ON public.leaderboard (score DESC, time_survived ASC, created_at ASC);

-- Index for wallet lookups
CREATE INDEX IF NOT EXISTS idx_leaderboard_wallet 
ON public.leaderboard (wallet_address);

-- Index for recent entries
CREATE INDEX IF NOT EXISTS idx_leaderboard_created 
ON public.leaderboard (created_at DESC);

-- Step 3: Enable Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.leaderboard ENABLE ROW LEVEL SECURITY;

-- Step 4: Create RLS Policies
-- ============================================================================

-- Policy: Anyone can READ leaderboard data
CREATE POLICY "Anyone can view leaderboard"
ON public.leaderboard
FOR SELECT
TO public
USING (true);

-- Policy: Anyone can INSERT their score (anonymous allowed)
CREATE POLICY "Anyone can insert scores"
ON public.leaderboard
FOR INSERT
TO public
WITH CHECK (true);

-- Optional: Allow users to UPDATE only their own entries
-- Uncomment if you want to allow score updates
-- CREATE POLICY "Users can update own scores"
-- ON public.leaderboard
-- FOR UPDATE
-- TO public
-- USING (true)
-- WITH CHECK (true);

-- Step 5: Create function to get top 10 leaderboard
-- ============================================================================
CREATE OR REPLACE FUNCTION get_top_leaderboard(entry_limit INTEGER DEFAULT 10)
RETURNS TABLE (
    id BIGINT,
    wallet_address TEXT,
    score INTEGER,
    level_reached INTEGER,
    time_survived NUMERIC,
    created_at TIMESTAMPTZ,
    rank BIGINT
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        l.id,
        l.wallet_address,
        l.score,
        l.level_reached,
        l.time_survived,
        l.created_at,
        ROW_NUMBER() OVER (
            ORDER BY 
                l.score DESC, 
                l.time_survived ASC, 
                l.created_at ASC
        ) as rank
    FROM public.leaderboard l
    ORDER BY 
        l.score DESC,
        l.time_survived ASC,
        l.created_at ASC
    LIMIT entry_limit;
END;
$$;

-- Step 6: Create function to get player's best score
-- ============================================================================
CREATE OR REPLACE FUNCTION get_player_best_score(player_wallet TEXT)
RETURNS TABLE (
    id BIGINT,
    wallet_address TEXT,
    score INTEGER,
    level_reached INTEGER,
    time_survived NUMERIC,
    created_at TIMESTAMPTZ,
    global_rank BIGINT
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    WITH ranked_scores AS (
        SELECT 
            l.id,
            l.wallet_address,
            l.score,
            l.level_reached,
            l.time_survived,
            l.created_at,
            ROW_NUMBER() OVER (
                ORDER BY 
                    l.score DESC, 
                    l.time_survived ASC, 
                    l.created_at ASC
            ) as rank
        FROM public.leaderboard l
    )
    SELECT * FROM ranked_scores
    WHERE wallet_address = player_wallet
    ORDER BY score DESC, time_survived ASC
    LIMIT 1;
END;
$$;

-- Step 7: Create updated_at trigger
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_leaderboard_updated_at
    BEFORE UPDATE ON public.leaderboard
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Step 8: Grant permissions (if needed)
-- ============================================================================
-- Grant usage on schema
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Grant permissions on table
GRANT SELECT, INSERT ON public.leaderboard TO anon, authenticated;

-- Grant sequence permissions for id column
GRANT USAGE, SELECT ON SEQUENCE public.leaderboard_id_seq TO anon, authenticated;

-- Grant execute on functions
GRANT EXECUTE ON FUNCTION get_top_leaderboard(INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_player_best_score(TEXT) TO anon, authenticated;

-- ============================================================================
-- VERIFICATION QUERIES (Optional - run to test)
-- ============================================================================

-- Test 1: Insert sample data
-- INSERT INTO public.leaderboard (wallet_address, score, level_reached, time_survived)
-- VALUES 
--     ('0x1234567890abcdef1234567890abcdef12345678', 25, 3, 145.5),
--     ('0xabcdefabcdefabcdefabcdefabcdefabcdefabcd', 20, 2, 120.3),
--     ('0x9876543210987654321098765432109876543210', 25, 3, 150.2),
--     ('0x1111111111111111111111111111111111111111', 30, 3, 200.1),
--     ('0x2222222222222222222222222222222222222222', 15, 2, 90.5);

-- Test 2: Get top 10 leaderboard
-- SELECT * FROM get_top_leaderboard(10);

-- Test 3: Get specific player's best score
-- SELECT * FROM get_player_best_score('0x1234567890abcdef1234567890abcdef12345678');

-- Test 4: Verify ranking with ties
-- SELECT 
--     wallet_address,
--     score,
--     time_survived,
--     ROW_NUMBER() OVER (ORDER BY score DESC, time_survived ASC) as rank
-- FROM public.leaderboard
-- ORDER BY score DESC, time_survived ASC;

-- ============================================================================
-- CLEANUP (if you need to start over)
-- ============================================================================
-- WARNING: This will delete all data!
-- 
-- DROP FUNCTION IF EXISTS get_player_best_score(TEXT);
-- DROP FUNCTION IF EXISTS get_top_leaderboard(INTEGER);
-- DROP TRIGGER IF EXISTS update_leaderboard_updated_at ON public.leaderboard;
-- DROP FUNCTION IF EXISTS update_updated_at_column();
-- DROP TABLE IF EXISTS public.leaderboard CASCADE;
