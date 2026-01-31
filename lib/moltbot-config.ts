/**
 * Moltbot Configuration - Minotaur AI sensing and speed configuration
 */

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
 * Convert a display percentage to a multiplier.
 * Inverse of multiplierToDisplayPercent.
 * 
 * @param percent - Percentage change from base speed
 * @returns Speed multiplier
 */
export function displayPercentToMultiplier(percent: number): number {
  return 1 + (percent / 100);
}

// Configuration exports for external use
export const MOLTBOT_CONFIG = {
  baseSensingRadius: BASE_SENSING_RADIUS,
  sensingRadiusPerGold: SENSING_RADIUS_PER_GOLD,
  maxSensingRadius: MAX_SENSING_RADIUS,
};
