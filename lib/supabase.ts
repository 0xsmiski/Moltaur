import { createClient } from '@supabase/supabase-js';
import type { LeaderboardEntry } from '../types';

// Supabase client configuration
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Debug: Log configuration on initialization (remove in production)
console.log('🔍 Supabase Configuration Check:');
console.log('  URL:', supabaseUrl || '❌ MISSING');
console.log('  Key exists:', !!supabaseAnonKey);
console.log('  Key format:', supabaseAnonKey ? (supabaseAnonKey.startsWith('eyJ') ? '✅ Valid JWT' : '❌ Invalid format (should start with eyJ)') : '❌ MISSING');
console.log('  Key length:', supabaseAnonKey?.length || 0, 'chars (should be 200+)');

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('⚠️ SUPABASE NOT CONFIGURED! Check .env.local file');
  console.error('Required: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY');
}

if (supabaseAnonKey && !supabaseAnonKey.startsWith('eyJ')) {
  console.error('⚠️ WRONG SUPABASE KEY FORMAT!');
  console.error('Your key starts with:', supabaseAnonKey.substring(0, 20));
  console.error('It should start with: eyJhbGciOiJIUzI1NiIs...');
  console.error('Get the correct "anon public" key from: Settings → API in Supabase Dashboard');
}

// Create Supabase client
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false, // We don't need auth persistence for this game
    autoRefreshToken: false,
  },
});

// Table names for different game modes
const LEADERBOARD_TABLES = {
  player: 'leaderboard_player',
  moltbot: 'leaderboard_moltbot',
} as const;

type GameMode = 'player' | 'moltbot';

// Leaderboard API functions
export const leaderboardAPI = {
  /**
   * Submit a score to the leaderboard (high score system)
   * - If wallet doesn't exist: INSERT new entry
   * - If wallet exists and score > existing high score: UPDATE entry
   * - If wallet exists and score <= existing high score: Do nothing (ignore)
   * 
   * @param walletAddress - Player's wallet address
   * @param score - Current game score
   * @param levelReached - Level reached in this game
   * @param timeSurvived - Time survived in seconds
   * @param mode - Game mode: 'player' or 'moltbot'
   * @param strategyName - (Optional) Moltbot strategy name for moltbot mode
   */
  async submitScore(
    walletAddress: string,
    score: number,
    levelReached: number,
    timeSurvived: number,
    mode: GameMode = 'player',
    strategyName?: string
  ): Promise<{ success: boolean; isNewHighScore: boolean; error?: string }> {
    const tableName = LEADERBOARD_TABLES[mode];
    
    try {
      // First, check if this wallet already has an entry
      const { data: existingEntry, error: fetchError } = await supabase
        .from(tableName)
        .select('id, score, level_reached, time_survived')
        .eq('wallet_address', walletAddress)
        .single();

      if (fetchError && fetchError.code !== 'PGRST116') {
        // PGRST116 = "no rows returned" which is expected for new players
        console.error(`Error checking existing score in ${tableName}:`, fetchError);
        return { success: false, isNewHighScore: false, error: fetchError.message };
      }

      // Case 1: No existing entry - INSERT new entry
      if (!existingEntry) {
        const insertData: Record<string, unknown> = {
          wallet_address: walletAddress,
          score: score,
          level_reached: levelReached,
          time_survived: timeSurvived,
        };
        
        // Add strategy name for moltbot mode
        if (mode === 'moltbot' && strategyName) {
          insertData.strategy_name = strategyName;
        }
        
        const { error: insertError } = await supabase.from(tableName).insert(insertData);

        if (insertError) {
          console.error(`Error inserting new score into ${tableName}:`, insertError);
          return { success: false, isNewHighScore: false, error: insertError.message };
        }

        console.log(`✅ [${mode.toUpperCase()}] New player entry created with score:`, score);
        return { success: true, isNewHighScore: true };
      }

      // Case 2: Existing entry - check if current score beats high score
      if (score > existingEntry.score) {
        const updateData: Record<string, unknown> = {
          score: score,
          level_reached: levelReached,
          time_survived: timeSurvived,
          updated_at: new Date().toISOString(),
        };
        
        // Update strategy name for moltbot mode if provided
        if (mode === 'moltbot' && strategyName) {
          updateData.strategy_name = strategyName;
        }
        
        const { error: updateError } = await supabase
          .from(tableName)
          .update(updateData)
          .eq('id', existingEntry.id);

        if (updateError) {
          console.error(`Error updating high score in ${tableName}:`, updateError);
          return { success: false, isNewHighScore: false, error: updateError.message };
        }

        console.log(`✅ [${mode.toUpperCase()}] New high score! Updated from`, existingEntry.score, 'to', score);
        return { success: true, isNewHighScore: true };
      }

      // Case 3: Current score <= existing high score - do nothing
      console.log(`ℹ️ [${mode.toUpperCase()}] Score`, score, 'does not beat high score', existingEntry.score, '- not updating');
      return { success: true, isNewHighScore: false };

    } catch (err) {
      console.error(`Error submitting score to ${tableName}:`, err);
      return { success: false, isNewHighScore: false, error: 'Failed to submit score' };
    }
  },

  /**
   * Get top 10 entries from leaderboard
   * Sorted by: score DESC, time_survived ASC (lower time wins on ties)
   * Each player appears only once (their high score)
   * 
   * @param mode - Game mode: 'player' or 'moltbot'
   */
  async getTopLeaderboard(mode: GameMode = 'player'): Promise<LeaderboardEntry[]> {
    const rpcFunction = mode === 'player' ? 'get_top_leaderboard_player' : 'get_top_leaderboard_moltbot';
    
    try {
      const { data, error } = await supabase.rpc(rpcFunction, {
        entry_limit: 10,
      });

      if (error) {
        console.error(`Error fetching ${mode} leaderboard:`, error);
        // Fallback to direct query if RPC function doesn't exist yet
        return this.getTopLeaderboardFallback(mode);
      }

      return data || [];
    } catch (err) {
      console.error(`Error fetching ${mode} leaderboard:`, err);
      return this.getTopLeaderboardFallback(mode);
    }
  },

  /**
   * Fallback method to get top 10 directly from table
   */
  async getTopLeaderboardFallback(mode: GameMode = 'player'): Promise<LeaderboardEntry[]> {
    const tableName = LEADERBOARD_TABLES[mode];
    
    try {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .order('score', { ascending: false })
        .order('time_survived', { ascending: true })
        .limit(10);

      if (error) {
        console.error(`Error in fallback leaderboard query for ${tableName}:`, error);
        return [];
      }

      return data || [];
    } catch (err) {
      console.error(`Error in fallback leaderboard query:`, err);
      return [];
    }
  },

  /**
   * Get a specific player's best score
   * 
   * @param walletAddress - Player's wallet address
   * @param mode - Game mode: 'player' or 'moltbot'
   */
  async getPlayerBestScore(
    walletAddress: string,
    mode: GameMode = 'player'
  ): Promise<LeaderboardEntry | null> {
    const tableName = LEADERBOARD_TABLES[mode];
    
    try {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq('wallet_address', walletAddress)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No entry found - not an error
          return null;
        }
        console.error(`Error fetching player score from ${tableName}:`, error);
        return null;
      }

      return data || null;
    } catch (err) {
      console.error(`Error fetching player score:`, err);
      return null;
    }
  },

  /**
   * Get leaderboard statistics for a specific mode
   */
  async getStats(mode: GameMode = 'player'): Promise<{
    totalPlayers: number;
    highestScore: number;
    averageScore: number;
  }> {
    const tableName = LEADERBOARD_TABLES[mode];
    
    try {
      const { data, error } = await supabase
        .from(tableName)
        .select('score');

      if (error || !data) {
        return { totalPlayers: 0, highestScore: 0, averageScore: 0 };
      }

      const scores = data.map((entry) => entry.score);
      const totalPlayers = scores.length;
      const highestScore = Math.max(...scores, 0);
      const averageScore =
        totalPlayers > 0
          ? scores.reduce((a, b) => a + b, 0) / totalPlayers
          : 0;

      return { totalPlayers, highestScore, averageScore: Math.round(averageScore) };
    } catch (err) {
      console.error(`Error fetching stats for ${mode}:`, err);
      return { totalPlayers: 0, highestScore: 0, averageScore: 0 };
    }
  },
};

// Helper function to format wallet address (shortened)
export function formatWalletAddress(address: string): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

// Helper function to format time (seconds to readable format)
export function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
