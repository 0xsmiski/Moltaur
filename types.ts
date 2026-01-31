export type CameraMode = 'FIRST_PERSON' | 'THIRD_PERSON' | 'TOP_DOWN';
export type ViewMode = 'DEFAULT' | 'HEATMAP' | 'MINOTAUR_VIEW';

export interface LeaderboardEntry {
  // Supabase fields (primary)
  id?: number | string;
  wallet_address?: string;
  score?: number;
  level_reached?: number;
  time_survived?: number;
  created_at?: string;
  updated_at?: string;
  rank?: number;
  strategy_name?: string; // For moltbot mode - which strategy was used
  
  // Legacy localStorage fields (backwards compatibility)
  name?: string;
  wallet?: string;
  gold?: number;
  time?: number;
  level?: number;
  date?: string;
}

export interface PlayerStats {
  health: number;
  maxHealth: number;
  goldLevel: number; // 0-7
  goldTotal: number;
  level: number;
  timeSurvived: number;
  isInvulnerable: boolean;
}

export interface Position {
  x: number;
  y: number;
  z: number;
}

export interface Trap {
  id: string;
  type: 'SPIKE' | 'PIT' | 'SLOW' | 'DART';
  position: Position;
  triggered: boolean;
}

export interface MinotaurState {
  position: Position;
  state: 'IDLE' | 'PURSUING' | 'ATTACKING';
  distanceToPlayer: number;
  hasLineOfSight: boolean;
  attackCooldown: number;
  speed: number;
}

export interface GameConfig {
  playerName: string;
  walletAddress: string;
}
