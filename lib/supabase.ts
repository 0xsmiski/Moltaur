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

// Game mode type
export type GameMode = 'player' | 'moltbot';

// Get table name based on game mode
function getTableName(mode: GameMode): string {
  return mode === 'moltbot' ? 'moltbot_leaderboard' : 'player_leaderboard';
}

// Leaderboard API functions
export const leaderboardAPI = {
  /**
   * Submit a score to the leaderboard (high score system)
   * - If wallet doesn't exist: INSERT new entry
   * - If wallet exists and score > existing high score: UPDATE entry
   * - If wallet exists and score <= existing high score: Do nothing (ignore)
   * 
   * @param mode - 'player' for manual play, 'moltbot' for AI-controlled
   */
  async submitScore(
    walletAddress: string,
    score: number,
    levelReached: number,
    timeSurvived: number,
    mode: GameMode = 'player',
    strategyInfo?: { name: string; style: string }
  ): Promise<{ success: boolean; isNewHighScore: boolean; error?: string }> {
    const tableName = getTableName(mode);
    
    try {
      // First, check if this wallet already has an entry
      const { data: existingEntry, error: fetchError } = await supabase
        .from(tableName)
        .select('id, score, level_reached, time_survived')
        .eq('wallet_address', walletAddress)
        .single();

      if (fetchError && fetchError.code !== 'PGRST116') {
        // PGRST116 = "no rows returned" which is expected for new players
        console.error('Error checking existing score:', fetchError);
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

        // Add strategy info for moltbot mode
        if (mode === 'moltbot' && strategyInfo) {
          insertData.strategy_name = strategyInfo.name;
          insertData.strategy_style = strategyInfo.style;
        }

        const { error: insertError } = await supabase.from(tableName).insert(insertData);

        if (insertError) {
          console.error('Error inserting new score:', insertError);
          return { success: false, isNewHighScore: false, error: insertError.message };
        }

        console.log(`✅ New ${mode} entry created with score:`, score);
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

        // Update strategy info for moltbot mode if it was a winning run
        if (mode === 'moltbot' && strategyInfo) {
          updateData.strategy_name = strategyInfo.name;
          updateData.strategy_style = strategyInfo.style;
        }

        const { error: updateError } = await supabase
          .from(tableName)
          .update(updateData)
          .eq('id', existingEntry.id);

        if (updateError) {
          console.error('Error updating high score:', updateError);
          return { success: false, isNewHighScore: false, error: updateError.message };
        }

        console.log(`✅ New ${mode} high score! Updated from`, existingEntry.score, 'to', score);
        return { success: true, isNewHighScore: true };
      }

      // Case 3: Current score <= existing high score - do nothing
      console.log(`ℹ️ ${mode} score`, score, 'does not beat high score', existingEntry.score, '- not updating');
      return { success: true, isNewHighScore: false };

    } catch (err) {
      console.error('Error submitting score:', err);
      return { success: false, isNewHighScore: false, error: 'Failed to submit score' };
    }
  },

  /**
   * Get top 10 entries from leaderboard
   * Each wallet has only 1 entry (their best score)
   * Sorted by: score DESC, time_survived ASC (lower time wins on ties)
   * 
   * @param mode - 'player' for manual play, 'moltbot' for AI-controlled
   */
  async getTopLeaderboard(limit: number = 10, mode: GameMode = 'player'): Promise<LeaderboardEntry[]> {
    const functionName = mode === 'moltbot' ? 'get_top_moltbot_leaderboard' : 'get_top_player_leaderboard';
    
    try {
      const { data, error } = await supabase.rpc(functionName, {
        entry_limit: limit,
      });

      if (error) {
        console.error(`Error fetching ${mode} leaderboard:`, error);
        // Fallback to direct query if RPC function doesn't exist
        return this.getTopLeaderboardFallback(limit, mode);
      }

      return data || [];
    } catch (err) {
      console.error(`Error fetching ${mode} leaderboard:`, err);
      return [];
    }
  },

  /**
   * Fallback method if RPC functions aren't set up yet
   */
  async getTopLeaderboardFallback(limit: number = 10, mode: GameMode = 'player'): Promise<LeaderboardEntry[]> {
    const tableName = getTableName(mode);
    
    try {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .order('score', { ascending: false })
        .order('time_survived', { ascending: true })
        .limit(limit);

      if (error) {
        console.error(`Error in fallback ${mode} leaderboard:`, error);
        return [];
      }

      return data || [];
    } catch (err) {
      console.error(`Error in fallback ${mode} leaderboard:`, err);
      return [];
    }
  },

  /**
   * Get a specific player's best score and their rank
   * 
   * @param mode - 'player' for manual play, 'moltbot' for AI-controlled
   */
  async getPlayerBestScore(
    walletAddress: string,
    mode: GameMode = 'player'
  ): Promise<LeaderboardEntry | null> {
    const functionName = mode === 'moltbot' ? 'get_moltbot_best_score' : 'get_player_best_score';
    
    try {
      const { data, error } = await supabase.rpc(functionName, {
        player_wallet: walletAddress,
      });

      if (error) {
        console.error(`Error fetching ${mode} player score:`, error);
        // Fallback to direct query
        return this.getPlayerBestScoreFallback(walletAddress, mode);
      }

      return data && data.length > 0 ? data[0] : null;
    } catch (err) {
      console.error(`Error fetching ${mode} player score:`, err);
      return null;
    }
  },

  /**
   * Fallback method if RPC functions aren't set up yet
   */
  async getPlayerBestScoreFallback(
    walletAddress: string,
    mode: GameMode = 'player'
  ): Promise<LeaderboardEntry | null> {
    const tableName = getTableName(mode);
    
    try {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq('wallet_address', walletAddress)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // No entry found
        console.error(`Error in fallback ${mode} player score:`, error);
        return null;
      }

      return data || null;
    } catch (err) {
      console.error(`Error in fallback ${mode} player score:`, err);
      return null;
    }
  },

  /**
   * Get leaderboard statistics
   * 
   * @param mode - 'player' for manual play, 'moltbot' for AI-controlled
   */
  async getStats(mode: GameMode = 'player'): Promise<{
    totalPlayers: number;
    highestScore: number;
    averageScore: number;
  }> {
    const tableName = getTableName(mode);
    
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
      console.error(`Error fetching ${mode} stats:`, err);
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
