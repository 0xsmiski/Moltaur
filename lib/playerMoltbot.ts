/**
 * PLAYER MOLTBOT INTEGRATION
 * ==========================
 * Allows players to connect their own AI agent (Moltbot) to assist with gameplay.
 * The player provides their Moltbot endpoint URL.
 */

export interface PlayerGameState {
  playerPosition: { x: number; z: number };
  minotaurDistance: number;
  minotaurDirection: string; // 'north', 'south', 'east', 'west', 'northeast', etc.
  hasLineOfSight: boolean;
  health: number;
  maxHealth: number;
  goldCollected: number;
  nearbyTraps: Array<{ x: number; z: number; distance: number }>;
  nearestGold: { x: number; z: number; distance: number } | null;
  level: number;
  timeSurvived: number;
}

export interface MoltbotResponse {
  message: string; // The advice/hint to show the player
  navigation?: {
    suggestedDirection: string; // 'north', 'south', 'east', 'west', etc.
    reason?: string;
  };
  urgency?: 'low' | 'medium' | 'high' | 'critical';
}

// Storage key for player's Moltbot config
const MOLTBOT_CONFIG_KEY = 'player_moltbot_config';

export interface PlayerMoltbotConfig {
  endpointUrl: string;
  enabled: boolean;
  lastTested?: number;
  testSuccess?: boolean;
}

/**
 * Save player's Moltbot configuration
 */
export function savePlayerMoltbotConfig(config: PlayerMoltbotConfig): void {
  localStorage.setItem(MOLTBOT_CONFIG_KEY, JSON.stringify(config));
}

/**
 * Load player's Moltbot configuration
 */
export function loadPlayerMoltbotConfig(): PlayerMoltbotConfig | null {
  const stored = localStorage.getItem(MOLTBOT_CONFIG_KEY);
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

/**
 * Clear player's Moltbot configuration
 */
export function clearPlayerMoltbotConfig(): void {
  localStorage.removeItem(MOLTBOT_CONFIG_KEY);
}

/**
 * Check if player has Moltbot enabled
 */
export function isPlayerMoltbotEnabled(): boolean {
  const config = loadPlayerMoltbotConfig();
  return config?.enabled === true && !!config?.endpointUrl;
}

/**
 * Calculate direction from player to target
 */
function getDirectionTo(from: { x: number; z: number }, to: { x: number; z: number }): string {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  
  const angle = Math.atan2(dx, -dz) * (180 / Math.PI); // Convert to degrees, -z is north
  
  if (angle >= -22.5 && angle < 22.5) return 'north';
  if (angle >= 22.5 && angle < 67.5) return 'northeast';
  if (angle >= 67.5 && angle < 112.5) return 'east';
  if (angle >= 112.5 && angle < 157.5) return 'southeast';
  if (angle >= 157.5 || angle < -157.5) return 'south';
  if (angle >= -157.5 && angle < -112.5) return 'southwest';
  if (angle >= -112.5 && angle < -67.5) return 'west';
  if (angle >= -67.5 && angle < -22.5) return 'northwest';
  
  return 'unknown';
}

/**
 * Build game state for the Moltbot API
 */
export function buildPlayerGameState(
  playerPos: { x: number; z: number },
  minotaurPos: { x: number; z: number },
  health: number,
  maxHealth: number,
  goldCollected: number,
  goldPosition: { x: number; z: number } | null,
  traps: Array<{ position: { x: number; z: number }; triggered: boolean }>,
  level: number,
  timeSurvived: number,
  hasLineOfSight: boolean
): PlayerGameState {
  const dx = minotaurPos.x - playerPos.x;
  const dz = minotaurPos.z - playerPos.z;
  const minotaurDistance = Math.sqrt(dx * dx + dz * dz);
  const minotaurDirection = getDirectionTo(playerPos, minotaurPos);
  
  // Find nearby active traps (within 10 units)
  const nearbyTraps = traps
    .filter(t => !t.triggered)
    .map(t => {
      const tdx = t.position.x - playerPos.x;
      const tdz = t.position.z - playerPos.z;
      return {
        x: t.position.x,
        z: t.position.z,
        distance: Math.sqrt(tdx * tdx + tdz * tdz)
      };
    })
    .filter(t => t.distance <= 10)
    .sort((a, b) => a.distance - b.distance);
  
  // Calculate gold info
  let nearestGold: { x: number; z: number; distance: number } | null = null;
  if (goldPosition) {
    const gdx = goldPosition.x - playerPos.x;
    const gdz = goldPosition.z - playerPos.z;
    nearestGold = {
      x: goldPosition.x,
      z: goldPosition.z,
      distance: Math.sqrt(gdx * gdx + gdz * gdz)
    };
  }
  
  return {
    playerPosition: { x: playerPos.x, z: playerPos.z },
    minotaurDistance,
    minotaurDirection,
    hasLineOfSight,
    health,
    maxHealth,
    goldCollected,
    nearbyTraps,
    nearestGold,
    level,
    timeSurvived
  };
}

/**
 * Call the player's Moltbot endpoint for assistance
 */
export async function getPlayerMoltbotAdvice(
  gameState: PlayerGameState
): Promise<MoltbotResponse | null> {
  const config = loadPlayerMoltbotConfig();
  
  if (!config?.enabled || !config?.endpointUrl) {
    return null;
  }
  
  try {
    const response = await fetch(config.endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ gameState }),
    });
    
    if (!response.ok) {
      console.warn('Player Moltbot returned error:', response.status);
      return null;
    }
    
    const data = await response.json();
    
    // Validate response structure
    if (typeof data.message !== 'string') {
      console.warn('Player Moltbot response missing message field');
      return null;
    }
    
    return {
      message: data.message,
      navigation: data.navigation,
      urgency: data.urgency || 'low'
    };
  } catch (error) {
    console.warn('Player Moltbot connection error:', error);
    return null;
  }
}

/**
 * Test connection to player's Moltbot endpoint
 */
export async function testPlayerMoltbotConnection(endpointUrl: string): Promise<{
  success: boolean;
  message: string;
  responseTime?: number;
}> {
  const startTime = Date.now();
  
  // Create a test game state
  const testState: PlayerGameState = {
    playerPosition: { x: 10, z: 10 },
    minotaurDistance: 20,
    minotaurDirection: 'north',
    hasLineOfSight: false,
    health: 3,
    maxHealth: 3,
    goldCollected: 0,
    nearbyTraps: [],
    nearestGold: { x: 15, z: 15, distance: 7.07 },
    level: 1,
    timeSurvived: 0
  };
  
  try {
    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ gameState: testState, isTest: true }),
    });
    
    const responseTime = Date.now() - startTime;
    
    if (!response.ok) {
      return {
        success: false,
        message: `Server returned error: ${response.status} ${response.statusText}`,
        responseTime
      };
    }
    
    const data = await response.json();
    
    if (typeof data.message !== 'string') {
      return {
        success: false,
        message: 'Invalid response format: missing "message" field',
        responseTime
      };
    }
    
    return {
      success: true,
      message: `Connected! Response: "${data.message.substring(0, 50)}${data.message.length > 50 ? '...' : ''}"`,
      responseTime
    };
  } catch (error) {
    return {
      success: false,
      message: `Connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    };
  }
}

/**
 * Player Moltbot Manager
 * Handles cooldowns and caching for player AI advice
 */
export class PlayerMoltbotManager {
  private lastAdviceTime = 0;
  private lastAdvice: MoltbotResponse | null = null;
  private cooldownMs: number;
  private enabled: boolean = false;

  constructor(cooldownMs = 3000) { // Default 3 second cooldown
    this.cooldownMs = cooldownMs;
    this.enabled = isPlayerMoltbotEnabled();
  }

  /**
   * Refresh enabled state from config
   */
  refresh(): void {
    this.enabled = isPlayerMoltbotEnabled();
  }

  /**
   * Check if Moltbot is enabled
   */
  isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Get advice from player's Moltbot (with cooldown)
   */
  async getAdvice(gameState: PlayerGameState): Promise<MoltbotResponse | null> {
    if (!this.enabled) return null;
    
    const now = Date.now();
    
    // Return cached advice if within cooldown
    if (this.lastAdvice && (now - this.lastAdviceTime) < this.cooldownMs) {
      return this.lastAdvice;
    }
    
    // Request new advice
    const advice = await getPlayerMoltbotAdvice(gameState);
    
    if (advice) {
      this.lastAdvice = advice;
      this.lastAdviceTime = now;
    }
    
    return advice;
  }

  /**
   * Force immediate advice request (bypasses cooldown)
   */
  async forceGetAdvice(gameState: PlayerGameState): Promise<MoltbotResponse | null> {
    if (!this.enabled) return null;
    
    const advice = await getPlayerMoltbotAdvice(gameState);
    
    if (advice) {
      this.lastAdvice = advice;
      this.lastAdviceTime = Date.now();
    }
    
    return advice;
  }

  /**
   * Reset manager state
   */
  reset(): void {
    this.lastAdvice = null;
    this.lastAdviceTime = 0;
    this.refresh();
  }
}
