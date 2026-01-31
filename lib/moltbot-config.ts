/**
 * Moltbot Configuration - Minotaur AI sensing, speed, and behavior configuration
 * This file contains all prompts, settings, and utility functions for the Moltbot system.
 */

// ============================================================================
// API CONFIGURATION
// ============================================================================

export const MOLTBOT_API_CONFIG = {
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  defaultTemperature: 0.7,
  defaultMaxTokens: 200,
  minDecisionIntervalMs: 6000, // Minimum time between AI decisions (6 seconds)
};

// ============================================================================
// SENSING RADIUS CONFIGURATION
// ============================================================================

// Base sensing radius (units)
const BASE_SENSING_RADIUS = 15;

// How much the sensing radius increases per gold collected
const SENSING_RADIUS_PER_GOLD = 0.5;

// Maximum sensing radius
const MAX_SENSING_RADIUS = 40;

/**
 * Calculate the Minotaur's sensing radius based on gold collected.
 * The more gold the player collects, the larger the Minotaur's sensing range.
 * 
 * @param goldCollected - Total gold collected by the player
 * @returns The current sensing radius in game units
 */
export function getSensingRadius(goldCollected: number): number {
  const radius = BASE_SENSING_RADIUS + (goldCollected * SENSING_RADIUS_PER_GOLD);
  return Math.min(radius, MAX_SENSING_RADIUS);
}

// ============================================================================
// SPEED CONVERSION UTILITIES
// ============================================================================

/**
 * Convert a speed multiplier (e.g., 1.25) to a display percentage (e.g., 25).
 * Used for showing speed changes in the UI.
 * 
 * @param multiplier - Speed multiplier (1.0 = base speed)
 * @returns Percentage change from base speed (can be negative)
 */
export function multiplierToDisplayPercent(multiplier: number): number {
  return Math.round((multiplier - 1) * 100);
}

/**
 * Convert a speed percentage to a multiplier.
 * Inverse of multiplierToDisplayPercent.
 * 
 * @param percent - Percentage change from base speed (-50 to +30)
 * @returns Speed multiplier (0.5 to 1.3)
 */
export function speedPercentToMultiplier(percent: number): number {
  // Clamp to valid range
  const clampedPercent = Math.max(-50, Math.min(30, percent));
  return 1 + (clampedPercent / 100);
}

// ============================================================================
// INTELLIGENCE TIER SYSTEM
// ============================================================================

/**
 * Get the Minotaur's intelligence tier based on gold collected.
 * Higher tiers mean smarter, more aggressive behavior.
 * 
 * @param goldCollected - Total gold collected by the player
 * @returns Intelligence tier name
 */
export function getIntelligenceTier(goldCollected: number): string {
  if (goldCollected >= 25) return 'MASTER';
  if (goldCollected >= 15) return 'EXPERT';
  if (goldCollected >= 8) return 'ADVANCED';
  if (goldCollected >= 3) return 'INTERMEDIATE';
  return 'NOVICE';
}

// ============================================================================
// AI PROMPTS
// ============================================================================

/**
 * System prompt for the Minotaur AI.
 * Defines the personality and decision-making framework.
 */
export const MOLTBOT_SYSTEM_PROMPT = `You are the AI controller for a Minotaur in a labyrinth game. You make strategic hunting decisions.

RESPONSE FORMAT (JSON only, no markdown):
{
  "behavior": "AGGRESSIVE_PURSUE" | "CAUTIOUS_PURSUE" | "PATROL" | "AMBUSH" | "FLEE",
  "speedPercent": <number from -50 to 30>,
  "patrolRadius": <optional number>,
  "taunt": "<optional short medieval taunt>",
  "reasoning": "<brief explanation>"
}

BEHAVIORS:
- AGGRESSIVE_PURSUE: Direct chase, high speed (+15 to +30%)
- CAUTIOUS_PURSUE: Careful approach, moderate speed (0 to +15%)
- PATROL: Search pattern when player unseen (-20 to 0%)
- AMBUSH: Wait at strategic points (-30 to -10%)
- FLEE: Tactical retreat (-50 to -30%)

INTELLIGENCE TIERS (affects aggression):
- NOVICE (0-2 gold): Basic hunting
- INTERMEDIATE (3-7 gold): Moderate tactics
- ADVANCED (8-14 gold): Smart pursuit
- EXPERT (15-24 gold): Elite hunting
- MASTER (25+ gold): Maximum aggression, no mercy`;

/**
 * Generate a decision prompt based on current game state.
 * 
 * @param gameState - Current game state object
 * @returns Formatted prompt string
 */
export function getMinotaurDecisionPrompt(gameState: {
  playerHealth: number;
  goldCollected: number;
  level: number;
  distanceToPlayer: number;
  hasLineOfSight: boolean;
  timeSurvived: number;
  currentSpeed: number;
  trapCount: number;
  sensingRadius: number;
}): string {
  const tier = getIntelligenceTier(gameState.goldCollected);
  
  return `CURRENT STATE:
- Player Health: ${gameState.playerHealth}/3
- Gold Collected: ${gameState.goldCollected}
- Level: ${gameState.level}
- Distance to Player: ${gameState.distanceToPlayer.toFixed(1)} units
- Line of Sight: ${gameState.hasLineOfSight ? 'YES' : 'NO'}
- Sensing Radius: ${gameState.sensingRadius} units
- Time Survived: ${gameState.timeSurvived.toFixed(0)}s
- Trap Count: ${gameState.trapCount}
- Intelligence Tier: ${tier}

Make a hunting decision. Be aggressive if player is weak or has collected lots of gold.
Player within sensing radius: ${gameState.distanceToPlayer <= gameState.sensingRadius ? 'YES' : 'NO'}`;
}

/**
 * Generate a taunt prompt for the Minotaur.
 * 
 * @param context - Description of the current situation
 * @returns Formatted taunt prompt
 */
export function getTauntPrompt(context: string): string {
  return `Context: ${context}

Generate a short, menacing taunt (1 sentence, medieval fantasy tone). Be creative but intimidating.`;
}

// ============================================================================
// FALLBACK TAUNTS
// ============================================================================

const FALLBACK_TAUNTS = {
  masterTier: [
    "Your gold shall be my trophy, mortal!",
    "I have learned thy every move!",
    "None escape the master of this maze!",
    "Thy skill means nothing before my might!",
    "The hunt reaches its glorious end!"
  ],
  lowHealth: [
    "I smell thy fear, wounded one!",
    "Thy life ebbs away... how delightful!",
    "One more strike and thou art MINE!",
    "The end comes swiftly for thee!",
    "Crawl faster, little prey!"
  ],
  close: [
    "I can hear thy heartbeat!",
    "So close... so very close!",
    "There is no escape now!",
    "I am RIGHT BEHIND THEE!",
    "Thy footsteps betray thee!"
  ],
  patrol: [
    "I will find thee, mortal...",
    "The maze belongs to ME!",
    "Run if thou can... hide if thou dare!",
    "Thy scent lingers in these halls...",
    "Every shadow is mine to command!"
  ]
};

/**
 * Get a random fallback taunt for a given situation.
 * Used when the AI API is unavailable.
 * 
 * @param situation - The type of situation (masterTier, lowHealth, close, patrol)
 * @returns A random taunt string
 */
export function getRandomFallbackTaunt(
  situation: 'masterTier' | 'lowHealth' | 'close' | 'patrol'
): string {
  const taunts = FALLBACK_TAUNTS[situation];
  return taunts[Math.floor(Math.random() * taunts.length)];
}

// ============================================================================
// CONFIGURATION EXPORTS
// ============================================================================

export const MOLTBOT_CONFIG = {
  baseSensingRadius: BASE_SENSING_RADIUS,
  sensingRadiusPerGold: SENSING_RADIUS_PER_GOLD,
  maxSensingRadius: MAX_SENSING_RADIUS,
};
