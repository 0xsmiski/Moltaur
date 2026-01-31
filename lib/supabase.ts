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

// Leaderboard API functions
export const leaderboardAPI = {
  /**
   * Submit a score to the leaderboard (high score system)
   * - If wallet doesn't exist: INSERT new entry
   * - If wallet exists and score > existing high score: UPDATE entry
   * - If wallet exists and score <= existing high score: Do nothing (ignore)
   */
  async submitScore(
    walletAddress: string,
    score: number,
    levelReached: number,
    timeSurvived: number
  ): Promise<{ success: boolean; isNewHighScore: boolean; error?: string }> {
    try {
      // First, check if this wallet already has an entry
      const { data: existingEntry, error: fetchError } = await supabase
        .from('leaderboard')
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
        const { error: insertError } = await supabase.from('leaderboard').insert({
          wallet_address: walletAddress,
          score: score,
          level_reached: levelReached,
          time_survived: timeSurvived,
        });

        if (insertError) {
          console.error('Error inserting new score:', insertError);
          return { success: false, isNewHighScore: false, error: insertError.message };
        }

        console.log('✅ New player entry created with score:', score);
        return { success: true, isNewHighScore: true };
      }

      // Case 2: Existing entry - check if current score beats high score
      if (score > existingEntry.score) {
        // Current score is higher - UPDATE the entry
        const { error: updateError } = await supabase
          .from('leaderboard')
          .update({
            score: score,
            level_reached: levelReached,
            time_survived: timeSurvived,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingEntry.id);

        if (updateError) {
          console.error('Error updating high score:', updateError);
          return { success: false, isNewHighScore: false, error: updateError.message };
        }

        console.log('✅ New high score! Updated from', existingEntry.score, 'to', score);
        return { success: true, isNewHighScore: true };
      }

      // Case 3: Current score <= existing high score - do nothing
      console.log('ℹ️ Score', score, 'does not beat high score', existingEntry.score, '- not updating');
      return { success: true, isNewHighScore: false };

    } catch (err) {
      console.error('Error submitting score:', err);
      return { success: false, isNewHighScore: false, error: 'Failed to submit score' };
    }
  },

  /**
   * Get top N entries from leaderboard
   * Sorted by: score DESC, time_survived ASC (lower time wins on ties)
   */
  async getTopLeaderboard(limit: number = 10): Promise<LeaderboardEntry[]> {
    try {
      const { data, error } = await supabase.rpc('get_top_leaderboard', {
        entry_limit: limit,
      });

      if (error) {
        console.error('Error fetching leaderboard:', error);
        return [];
      }

      return data || [];
    } catch (err) {
      console.error('Error fetching leaderboard:', err);
      return [];
    }
  },

  /**
   * Get a specific player's best score and their rank
   */
  async getPlayerBestScore(
    walletAddress: string
  ): Promise<LeaderboardEntry | null> {
    try {
      const { data, error } = await supabase.rpc('get_player_best_score', {
        player_wallet: walletAddress,
      });

      if (error) {
        console.error('Error fetching player score:', error);
        return null;
      }

      return data && data.length > 0 ? data[0] : null;
    } catch (err) {
      console.error('Error fetching player score:', err);
      return null;
    }
  },

  /**
   * Get all entries for a specific wallet address
   */
  async getPlayerScores(walletAddress: string): Promise<LeaderboardEntry[]> {
    try {
      const { data, error } = await supabase
        .from('leaderboard')
        .select('*')
        .eq('wallet_address', walletAddress)
        .order('score', { ascending: false })
        .order('time_survived', { ascending: true });

      if (error) {
        console.error('Error fetching player scores:', error);
        return [];
      }

      return data || [];
    } catch (err) {
      console.error('Error fetching player scores:', err);
      return [];
    }
  },

  /**
   * Get leaderboard statistics
   */
  async getStats(): Promise<{
    totalGames: number;
    highestScore: number;
    averageScore: number;
  }> {
    try {
      const { data, error } = await supabase
        .from('leaderboard')
        .select('score');

      if (error || !data) {
        return { totalGames: 0, highestScore: 0, averageScore: 0 };
      }

      const scores = data.map((entry) => entry.score);
      const totalGames = scores.length;
      const highestScore = Math.max(...scores, 0);
      const averageScore =
        totalGames > 0
          ? scores.reduce((a, b) => a + b, 0) / totalGames
          : 0;

      return { totalGames, highestScore, averageScore: Math.round(averageScore) };
    } catch (err) {
      console.error('Error fetching stats:', err);
      return { totalGames: 0, highestScore: 0, averageScore: 0 };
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
