import { openaiAPI } from './moltbot-api';
import { 
  MOLTBOT_SYSTEM_PROMPT, 
  getMinotaurDecisionPrompt, 
  getTauntPrompt,
  getRandomFallbackTaunt,
  MOLTBOT_API_CONFIG,
  speedPercentToMultiplier,
  getSensingRadius,
  getIntelligenceTier
} from './moltbot-config';

/**
 * MOLTBOT MINOTAUR CONTROLLER
 * ===========================
 * Moltbot-powered Minotaur behavior system.
 * Uses Moltbot to make intelligent hunting decisions.
 */

export interface GameState {
  playerHealth: number;
  goldCollected: number;
  level: number;
  distanceToPlayer: number;
  hasLineOfSight: boolean;
  timeSurvived: number;
  currentSpeed: number;
  trapCount: number;
  sensingRadius?: number; // Auto-calculated if not provided
}

export interface MinotaurDecision {
  behavior: 'AGGRESSIVE_PURSUE' | 'CAUTIOUS_PURSUE' | 'PATROL' | 'AMBUSH' | 'FLEE';
  speedMultiplier: number; // Final multiplier (converted from percentage)
  speedPercent: number; // Raw percentage from AI (-50 to +30)
  patrolRadius?: number;
  taunt?: string;
  reasoning: string;
  intelligenceTier: string;
  sensingRadius: number;
}

/**
 * Get decision for Minotaur behavior based on current game state
 * Powered by Moltbot
 */
export async function getMinotaurAIDecision(gameState: GameState): Promise<MinotaurDecision> {
  // Calculate sensing radius based on gold collected
  const sensingRadius = gameState.sensingRadius ?? getSensingRadius(gameState.goldCollected);
  const intelligenceTier = getIntelligenceTier(gameState.goldCollected);
  
  try {
    console.log('🤖 Moltbot: Requesting decision...', { gold: gameState.goldCollected, tier: intelligenceTier });
    
    const prompt = getMinotaurDecisionPrompt({
      ...gameState,
      sensingRadius
    });
    
    const response = await openaiAPI.chat([
      {
        role: 'system',
        content: MOLTBOT_SYSTEM_PROMPT
      },
      {
        role: 'user',
        content: prompt
      }
    ], {
      temperature: 0.7,
      max_tokens: 200
    });

    console.log('🤖 Moltbot: Response received:', response);

    // Parse AI response
    const rawDecision = JSON.parse(response);
    
    // Validate behavior type
    if (!['AGGRESSIVE_PURSUE', 'CAUTIOUS_PURSUE', 'PATROL', 'AMBUSH', 'FLEE'].includes(rawDecision.behavior)) {
      throw new Error('Invalid behavior type');
    }
    
    // Handle both speedPercent (new) and speedMultiplier (legacy) formats
    let speedPercent = rawDecision.speedPercent ?? 0;
    if (rawDecision.speedMultiplier && !rawDecision.speedPercent) {
      // Convert legacy multiplier to percentage
      speedPercent = (rawDecision.speedMultiplier - 1) * 100;
    }
    
    // Clamp speed percentage to valid range (-50% to +30%)
    speedPercent = Math.max(-50, Math.min(30, speedPercent));
    
    const decision: MinotaurDecision = {
      behavior: rawDecision.behavior,
      speedPercent,
      speedMultiplier: speedPercentToMultiplier(speedPercent),
      patrolRadius: rawDecision.patrolRadius,
      taunt: rawDecision.taunt,
      reasoning: rawDecision.reasoning || 'Strategic decision',
      intelligenceTier,
      sensingRadius
    };
    
    return decision;
    
  } catch (error) {
    // Fallback to rule-based behavior
    console.warn('🤖 Moltbot: API call failed, using fallback:', error);
    return getFallbackDecision(gameState, sensingRadius, intelligenceTier);
  }
}

/**
 * Fallback rule-based behavior if Moltbot is unavailable
 */
function getFallbackDecision(
  gameState: GameState, 
  sensingRadius: number, 
  intelligenceTier: string
): MinotaurDecision {
  const { playerHealth, distanceToPlayer, hasLineOfSight, goldCollected } = gameState;
  
  // Master tier - more aggressive tactics
  if (intelligenceTier === 'MASTER') {
    return {
      behavior: 'AGGRESSIVE_PURSUE',
      speedPercent: 25,
      speedMultiplier: 1.25,
      taunt: getRandomFallbackTaunt('masterTier'),
      reasoning: 'Master tier: Optimal hunting mode',
      intelligenceTier,
      sensingRadius
    };
  }
  
  // Low health player - aggressive
  if (playerHealth <= 1) {
    return {
      behavior: 'AGGRESSIVE_PURSUE',
      speedPercent: 20,
      speedMultiplier: 1.2,
      taunt: getRandomFallbackTaunt('lowHealth'),
      reasoning: 'Low player health - aggressive pursuit',
      intelligenceTier,
      sensingRadius
    };
  }
  
  // Player within sensing range and close with line of sight
  if (distanceToPlayer <= sensingRadius && hasLineOfSight && distanceToPlayer < 15) {
    const isHighGold = goldCollected > 10;
    return {
      behavior: isHighGold ? 'CAUTIOUS_PURSUE' : 'AGGRESSIVE_PURSUE',
      speedPercent: isHighGold ? 0 : 15,
      speedMultiplier: isHighGold ? 1.0 : 1.15,
      taunt: getRandomFallbackTaunt('close'),
      reasoning: 'Target in sight - pursuit mode',
      intelligenceTier,
      sensingRadius
    };
  }
  
  // Player outside sensing range or no sight - patrol
  return {
    behavior: 'PATROL',
    speedPercent: -20,
    speedMultiplier: 0.8,
    patrolRadius: 15,
    taunt: getRandomFallbackTaunt('patrol'),
    reasoning: 'Searching for target',
    intelligenceTier,
    sensingRadius
  };
}

/**
 * Generate a Minotaur taunt based on game state
 */
export async function generateMinotaurTaunt(gameState: GameState): Promise<string> {
  try {
    const intelligenceTier = getIntelligenceTier(gameState.goldCollected);
    
    const context = gameState.playerHealth <= 1 
      ? 'The player is nearly dead. Be menacing and confident.'
      : gameState.distanceToPlayer < 5
      ? 'The player is very close. Be threatening and immediate.'
      : intelligenceTier === 'MASTER'
      ? 'You are at master intelligence. Be supremely confident and knowing.'
      : gameState.goldCollected > 15
      ? 'The player has collected lots of gold. Be respectful but determined.'
      : 'Generic pursuit. Be intimidating.';

    const response = await openaiAPI.chat([
      {
        role: 'system',
        content: 'You are a fearsome Minotaur. Generate a short, menacing taunt (1 sentence, medieval tone).'
      },
      {
        role: 'user',
        content: getTauntPrompt(context)
      }
    ], {
      temperature: 0.9,
      max_tokens: 50
    });

    return response.trim();
  } catch (error) {
    const intelligenceTier = getIntelligenceTier(gameState.goldCollected);
    
    if (intelligenceTier === 'MASTER') {
      return getRandomFallbackTaunt('masterTier');
    } else if (gameState.playerHealth <= 1) {
      return getRandomFallbackTaunt('lowHealth');
    } else if (gameState.distanceToPlayer < 10) {
      return getRandomFallbackTaunt('close');
    }
    return getRandomFallbackTaunt('patrol');
  }
}

/**
 * Moltbot Decision Manager
 * Manages cooldowns and caching for decisions
 */
export class AIDecisionManager {
  private lastDecisionTime = 0;
  private lastDecision: MinotaurDecision | null = null;
  private cooldownMs: number;

  constructor(cooldownMs = MOLTBOT_API_CONFIG.minDecisionIntervalMs) {
    this.cooldownMs = cooldownMs;
  }

  async getDecision(gameState: GameState): Promise<MinotaurDecision> {
    const now = Date.now();
    
    // If within cooldown, return last decision
    if (this.lastDecision && (now - this.lastDecisionTime) < this.cooldownMs) {
      return this.lastDecision;
    }
    
    // Request new decision from Moltbot
    this.lastDecision = await getMinotaurAIDecision(gameState);
    this.lastDecisionTime = now;
    
    return this.lastDecision;
  }

  /**
   * Check if decision has changed from previous
   */
  hasDecisionChanged(newDecision: MinotaurDecision): boolean {
    if (!this.lastDecision) return true;
    return this.lastDecision.behavior !== newDecision.behavior;
  }

  reset() {
    this.lastDecision = null;
    this.lastDecisionTime = 0;
  }
}
