export const TILE_SIZE = 4;
export const WALL_HEIGHT = 4;
export const PLAYER_SPEED = 6;
export const PLAYER_RADIUS = 1.0; // Increased for larger 3D model (scale 2.5)
export const GOLD_GOAL_PER_LEVEL = [7, 7, Infinity]; // Level 1: 7, Level 2: 7, Level 3: Infinity
export const MAX_HEALTH = 3;
export const MAX_LEVELS = 3;

// Minotaur
export const MINOTAUR_BASE_SPEED = 3.5;
export const MINOTAUR_SPEED_INC_PER_LEVEL = 0.25;
export const MINOTAUR_BASE_ATTACK_CD = 1.0; // Display only - actual cooldown is 2s invulnerability
export const MINOTAUR_MIN_ATTACK_CD = 0.35; // Display only - actual cooldown is 2s invulnerability
export const MINOTAUR_RADIUS = 1.2; // Increased for larger 3D model (scale 3.0)
export const MINOTAUR_KILL_DISTANCE = 2.4; // Contact-only attack range (Player: 1.0 + Minotaur: 1.2 + Buffer: 0.2)

// Maze Generation
export const INITIAL_MAZE_SIZE = 15; // Width/Height in tiles
export const EXPANSION_SIZE = 10;

// Traps
export const TRAP_TYPES = ['SPIKE', 'PIT', 'SLOW', 'DART'] as const;

export const COLORS = {
  fog: '#050505',
  wall: '#3d3a36', // Earthy dark stone
  floor: '#1c1c1c',
  gold: '#ffd700',
  minotaur: '#8b0000',
  player: '#4a90e2',
  trapSign: '#a52a2a',
  uiBg: '#111',
  uiBorder: '#333',
  textMuted: '#888',
};
