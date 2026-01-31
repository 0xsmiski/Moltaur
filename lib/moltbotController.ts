/**
 * MOLTBOT CONTROLLER
 * ==================
 * Autonomous AI agent controller for player movement.
 * The Moltbot receives game state and returns movement commands.
 * Player is fully AI-controlled in this mode.
 */

/**
 * Use proxy in development mode to bypass CORS issues.
 * The proxy is configured in vite.config.ts
 */
const USE_PROXY = import.meta.env.DEV;
const PROXY_ENDPOINT = '/api/moltbot-proxy';

/**
 * Make a fetch request through the proxy (in dev) or directly (in prod)
 */
async function proxyFetch(
  targetUrl: string, 
  authKey: string, 
  body: object, 
  signal?: AbortSignal
): Promise<Response> {
  if (USE_PROXY) {
    console.log('🔄 [Moltbot] Using proxy for request to:', targetUrl);
    return fetch(PROXY_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-moltbot-url': targetUrl,
        'x-moltbot-auth': authKey,
      },
      body: JSON.stringify(body),
      signal,
    });
  } else {
    console.log('🔄 [Moltbot] Direct request to:', targetUrl);
    return fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authKey}`,
      },
      body: JSON.stringify(body),
      signal,
    });
  }
}

export interface MoltbotGameState {
  // Player state
  playerPosition: { x: number; z: number };
  playerHealth: number;
  playerMaxHealth: number;
  
  // Enemy state
  minotaurPosition: { x: number; z: number };
  minotaurDistance: number;
  minotaurSpeed: number;
  hasLineOfSight: boolean;
  
  // Objectives
  goldPosition: { x: number; z: number } | null;
  goldCollected: number;
  goldRequired: number;
  
  // Hazards
  traps: Array<{
    position: { x: number; z: number };
    triggered: boolean;
    distance: number;
  }>;
  
  // Environment
  level: number;
  mazeWidth: number;
  mazeHeight: number;
  tileSize: number;
  
  // Nearby walls (for pathfinding)
  nearbyWalls: Array<{ x: number; z: number }>;
  
  // Timing
  timeSurvived: number;
  timestamp: number;
}

export interface MoltbotMoveCommand {
  // Vector format (preferred for AI) - normalized direction
  move?: { x: number; z: number } | string;
  
  // Optional metadata
  confidence?: number;
  reasoning?: string;
}

// Cardinal direction mappings
const DIRECTION_VECTORS: Record<string, { x: number; z: number }> = {
  'north': { x: 0, z: -1 },
  'south': { x: 0, z: 1 },
  'east': { x: 1, z: 0 },
  'west': { x: -1, z: 0 },
  'northeast': { x: 0.707, z: -0.707 },
  'northwest': { x: -0.707, z: -0.707 },
  'southeast': { x: 0.707, z: 0.707 },
  'southwest': { x: -0.707, z: 0.707 },
  'stop': { x: 0, z: 0 },
  'none': { x: 0, z: 0 },
};

// Storage key for Moltbot config
const MOLTBOT_CONTROLLER_KEY = 'moltbot_controller_config';

export interface MoltbotControllerConfig {
  endpointUrl: string;
  authKey: string; // Bearer token for authorization
  enabled: boolean;
  lastTested?: number;
  testSuccess?: boolean;
}

/**
 * Save Moltbot controller configuration
 */
export function saveMoltbotControllerConfig(config: MoltbotControllerConfig): void {
  localStorage.setItem(MOLTBOT_CONTROLLER_KEY, JSON.stringify(config));
}

/**
 * Load Moltbot controller configuration
 */
export function loadMoltbotControllerConfig(): MoltbotControllerConfig | null {
  const stored = localStorage.getItem(MOLTBOT_CONTROLLER_KEY);
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

/**
 * Clear Moltbot controller configuration
 */
export function clearMoltbotControllerConfig(): void {
  localStorage.removeItem(MOLTBOT_CONTROLLER_KEY);
}

/**
 * Check if Moltbot controller is configured
 */
export function isMoltbotControllerConfigured(): boolean {
  const config = loadMoltbotControllerConfig();
  return !!config?.endpointUrl && !!config?.authKey && config?.enabled;
}

/**
 * Build a chat message from game state for the AI
 */
function buildChatMessage(state: MoltbotGameState): string {
  const minotaurDir = getDirectionName(
    { x: state.minotaurPosition.x - state.playerPosition.x, z: state.minotaurPosition.z - state.playerPosition.z }
  );
  
  const goldDir = state.goldPosition 
    ? getDirectionName({ x: state.goldPosition.x - state.playerPosition.x, z: state.goldPosition.z - state.playerPosition.z })
    : 'unknown';
  
  const goldDist = state.goldPosition
    ? Math.sqrt(
        Math.pow(state.goldPosition.x - state.playerPosition.x, 2) + 
        Math.pow(state.goldPosition.z - state.playerPosition.z, 2)
      ).toFixed(1)
    : 'N/A';

  const nearestTrap = state.traps.filter(t => !t.triggered)[0];
  const trapWarning = nearestTrap && nearestTrap.distance < 5 
    ? `WARNING: Trap ${nearestTrap.distance.toFixed(1)} units away!` 
    : '';

  return `You are an AI agent controlling a player in a labyrinth maze game. A Minotaur is hunting you.

CURRENT STATE:
- Health: ${state.playerHealth}/${state.playerMaxHealth}
- Minotaur: ${state.minotaurDistance.toFixed(1)} units away to the ${minotaurDir}${state.hasLineOfSight ? ' (CAN SEE YOU!)' : ''}
- Gold: ${goldDist} units to the ${goldDir}
- Gold collected: ${state.goldCollected}/${state.goldRequired}
${trapWarning ? `- ${trapWarning}` : ''}

RULES:
- Collect gold to win the level
- Avoid the Minotaur (it kills you on contact)
- Avoid traps (they hurt you)

Reply with EXACTLY ONE direction: north, south, east, west, northeast, northwest, southeast, southwest, or stop.
Do not explain. Just the direction word.`;
}

/**
 * Get direction name from vector
 */
function getDirectionName(vec: { x: number; z: number }): string {
  const angle = Math.atan2(vec.x, -vec.z) * (180 / Math.PI);
  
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
 * Parse move command from Moltbot response (legacy format)
 */
function parseMoveCommand(response: MoltbotMoveCommand): { x: number; z: number } {
  if (!response.move) {
    return { x: 0, z: 0 }; // Stop
  }
  
  // String direction (cardinal)
  if (typeof response.move === 'string') {
    const normalized = response.move.toLowerCase().trim();
    return DIRECTION_VECTORS[normalized] || { x: 0, z: 0 };
  }
  
  // Vector format
  if (typeof response.move === 'object' && 'x' in response.move && 'z' in response.move) {
    const { x, z } = response.move;
    
    // Normalize the vector
    const length = Math.sqrt(x * x + z * z);
    if (length === 0) return { x: 0, z: 0 };
    
    return {
      x: x / length,
      z: z / length
    };
  }
  
  return { x: 0, z: 0 };
}

/**
 * Parse direction from free-form text response (for chat-style APIs like openclaw)
 */
function parseDirectionFromText(text: string): { x: number; z: number } {
  const lower = text.toLowerCase().trim();
  
  // Check for each direction in priority order (compound directions first)
  const directionChecks = [
    { keywords: ['northeast', 'north-east', 'ne'], dir: 'northeast' },
    { keywords: ['northwest', 'north-west', 'nw'], dir: 'northwest' },
    { keywords: ['southeast', 'south-east', 'se'], dir: 'southeast' },
    { keywords: ['southwest', 'south-west', 'sw'], dir: 'southwest' },
    { keywords: ['north', 'up', 'forward'], dir: 'north' },
    { keywords: ['south', 'down', 'backward', 'back'], dir: 'south' },
    { keywords: ['east', 'right'], dir: 'east' },
    { keywords: ['west', 'left'], dir: 'west' },
    { keywords: ['stop', 'wait', 'stay', 'halt'], dir: 'stop' },
  ];
  
  for (const check of directionChecks) {
    for (const keyword of check.keywords) {
      if (lower.includes(keyword)) {
        return DIRECTION_VECTORS[check.dir] || { x: 0, z: 0 };
      }
    }
  }
  
  // Default: no movement
  return { x: 0, z: 0 };
}

/**
 * Build game state for Moltbot
 */
export function buildMoltbotGameState(
  playerPos: { x: number; z: number },
  minotaurPos: { x: number; z: number },
  health: number,
  maxHealth: number,
  goldCollected: number,
  goldRequired: number,
  goldPosition: { x: number; z: number } | null,
  traps: Array<{ position: { x: number; z: number }; triggered: boolean; id: string }>,
  level: number,
  mazeWidth: number,
  mazeHeight: number,
  tileSize: number,
  timeSurvived: number,
  hasLineOfSight: boolean,
  minotaurSpeed: number,
  nearbyWalls: Array<{ x: number; z: number }>
): MoltbotGameState {
  const dx = minotaurPos.x - playerPos.x;
  const dz = minotaurPos.z - playerPos.z;
  const minotaurDistance = Math.sqrt(dx * dx + dz * dz);
  
  // Calculate trap distances
  const trapsWithDistance = traps.map(t => {
    const tdx = t.position.x - playerPos.x;
    const tdz = t.position.z - playerPos.z;
    return {
      position: t.position,
      triggered: t.triggered,
      distance: Math.sqrt(tdx * tdx + tdz * tdz)
    };
  }).sort((a, b) => a.distance - b.distance);
  
  return {
    playerPosition: { x: playerPos.x, z: playerPos.z },
    playerHealth: health,
    playerMaxHealth: maxHealth,
    minotaurPosition: { x: minotaurPos.x, z: minotaurPos.z },
    minotaurDistance,
    minotaurSpeed,
    hasLineOfSight,
    goldPosition,
    goldCollected,
    goldRequired,
    traps: trapsWithDistance,
    level,
    mazeWidth,
    mazeHeight,
    tileSize,
    nearbyWalls,
    timeSurvived,
    timestamp: Date.now()
  };
}

/**
 * Moltbot Controller
 * Manages communication with the player's Moltbot AI agent
 */
export class MoltbotController {
  private config: MoltbotControllerConfig | null = null;
  private lastMoveTime = 0;
  private lastMove: { x: number; z: number } = { x: 0, z: 0 };
  private pendingRequest = false;
  private updateIntervalMs: number;
  private timeoutMs: number;
  private enabled = false;
  private lastReasoning = '';
  private lastConfidence = 0;
  
  constructor(updateIntervalMs = 200, timeoutMs = 150) {
    this.updateIntervalMs = updateIntervalMs;
    this.timeoutMs = timeoutMs;
    this.refresh();
  }
  
  /**
   * Refresh configuration from storage
   */
  refresh(): void {
    this.config = loadMoltbotControllerConfig();
    this.enabled = !!this.config?.enabled && !!this.config?.endpointUrl && !!this.config?.authKey;
  }
  
  /**
   * Check if controller is enabled
   */
  isEnabled(): boolean {
    return this.enabled;
  }
  
  /**
   * Get the endpoint URL
   */
  getEndpoint(): string | null {
    return this.config?.endpointUrl || null;
  }
  
  /**
   * Get last reasoning from Moltbot
   */
  getLastReasoning(): string {
    return this.lastReasoning;
  }
  
  /**
   * Get last confidence from Moltbot
   */
  getLastConfidence(): number {
    return this.lastConfidence;
  }
  
  /**
   * Get current movement direction
   * Returns cached move if within interval or request pending
   */
  async getMove(gameState: MoltbotGameState): Promise<{ x: number; z: number }> {
    if (!this.enabled || !this.config?.endpointUrl || !this.config?.authKey) {
      return { x: 0, z: 0 };
    }
    
    const now = Date.now();
    
    // Return cached move if within update interval or request pending
    if (this.pendingRequest || (now - this.lastMoveTime) < this.updateIntervalMs) {
      return this.lastMove;
    }
    
    // Request new move from Moltbot
    this.pendingRequest = true;
    
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
      
      // Build chat message from game state
      const chatMessage = buildChatMessage(gameState);
      
      // Build request body
      const requestBody = { 
        model: 'openclaw',
        input: chatMessage
      };
      
      // Use proxy in development to bypass CORS
      const response = await proxyFetch(
        this.config.endpointUrl, 
        this.config.authKey, 
        requestBody, 
        controller.signal
      );
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        console.warn('Moltbot Controller: Bad response', response.status);
        return this.lastMove;
      }
      
      const data = await response.json();
      
      // Parse openclaw response - extract the output text (handles nested structure)
      let outputText = '';
      
      if (Array.isArray(data.output)) {
        // OpenClaw format: output is an array of message objects
        for (const msg of data.output) {
          if (msg.content && Array.isArray(msg.content)) {
            for (const part of msg.content) {
              if (part.text) {
                outputText += part.text + ' ';
              }
            }
          } else if (typeof msg.content === 'string') {
            outputText += msg.content + ' ';
          } else if (msg.text) {
            outputText += msg.text + ' ';
          }
        }
      } else if (typeof data.output === 'string') {
        outputText = data.output;
      } else if (data.response) {
        outputText = data.response;
      } else if (data.message) {
        outputText = data.message;
      } else if (data.content) {
        outputText = typeof data.content === 'string' ? data.content : JSON.stringify(data.content);
      }
      
      outputText = outputText.trim();
      console.log('🎮 [Moltbot] AI Response:', outputText.substring(0, 100));
      
      // Parse direction from the response text
      const move = parseDirectionFromText(outputText);
      
      this.lastMove = move;
      this.lastMoveTime = now;
      this.lastReasoning = outputText.substring(0, 100); // Store first 100 chars as reasoning
      this.lastConfidence = 1;
      
      return move;
      
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        console.warn('Moltbot Controller: Request timeout');
      } else {
        console.warn('Moltbot Controller: Error', error);
      }
      return this.lastMove;
    } finally {
      this.pendingRequest = false;
    }
  }
  
  /**
   * Reset controller state
   */
  reset(): void {
    this.lastMove = { x: 0, z: 0 };
    this.lastMoveTime = 0;
    this.pendingRequest = false;
    this.lastReasoning = '';
    this.lastConfidence = 0;
    this.refresh();
  }
}

/**
 * Test connection to Moltbot controller endpoint (openclaw format)
 */
export async function testMoltbotControllerConnection(endpointUrl: string, authKey: string): Promise<{
  success: boolean;
  message: string;
  responseTime?: number;
  debugInfo?: string;
}> {
  const startTime = Date.now();
  
  // Simple test message
  const testMessage = `You are testing a connection. Reply with just the word "north" to confirm you're working.`;
  
  const requestBody = { 
    model: 'openclaw',
    input: testMessage
  };
  
  // Log request details
  console.log('🔍 [Moltbot Test] Starting connection test...');
  console.log('🔍 [Moltbot Test] Endpoint URL:', endpointUrl);
  console.log('🔍 [Moltbot Test] Auth Key (first 10 chars):', authKey.substring(0, 10) + '...');
  console.log('🔍 [Moltbot Test] Request Body:', JSON.stringify(requestBody, null, 2));
  console.log('🔍 [Moltbot Test] Using proxy:', USE_PROXY);
  
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      console.log('🔍 [Moltbot Test] Request timeout triggered after 10s');
      controller.abort();
    }, 10000);
    
    console.log('🔍 [Moltbot Test] Sending fetch request via', USE_PROXY ? 'PROXY' : 'DIRECT');
    
    const response = await proxyFetch(endpointUrl, authKey, requestBody, controller.signal);
    
    clearTimeout(timeoutId);
    const responseTime = Date.now() - startTime;
    
    console.log('🔍 [Moltbot Test] Response received!');
    console.log('🔍 [Moltbot Test] Status:', response.status, response.statusText);
    console.log('🔍 [Moltbot Test] Response Time:', responseTime, 'ms');
    console.log('🔍 [Moltbot Test] Response Headers:', Object.fromEntries(response.headers.entries()));
    
    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.log('🔍 [Moltbot Test] Error Response Body:', errorText);
      return {
        success: false,
        message: `Server error: ${response.status} ${response.statusText}${errorText ? ` - ${errorText}` : ''}`,
        responseTime,
        debugInfo: `Status: ${response.status}, Body: ${errorText}`
      };
    }
    
    const responseText = await response.text();
    console.log('🔍 [Moltbot Test] Raw Response Body:', responseText);
    
    let data;
    try {
      data = JSON.parse(responseText);
      console.log('🔍 [Moltbot Test] Parsed JSON:', JSON.stringify(data, null, 2));
    } catch (parseError) {
      console.log('🔍 [Moltbot Test] Failed to parse JSON:', parseError);
      return {
        success: false,
        message: `Invalid JSON response: ${responseText.substring(0, 100)}`,
        responseTime,
        debugInfo: `Raw response: ${responseText}`
      };
    }
    
    // Extract output from openclaw response (complex nested structure)
    // Response format: { output: [{ content: [{ text: "..." }] }] }
    let outputText = '';
    
    if (Array.isArray(data.output)) {
      // OpenClaw format: output is an array of message objects
      for (const msg of data.output) {
        if (msg.content && Array.isArray(msg.content)) {
          for (const part of msg.content) {
            if (part.text) {
              outputText += part.text + ' ';
            }
          }
        } else if (typeof msg.content === 'string') {
          outputText += msg.content + ' ';
        } else if (msg.text) {
          outputText += msg.text + ' ';
        }
      }
    } else if (typeof data.output === 'string') {
      outputText = data.output;
    } else if (data.response) {
      outputText = data.response;
    } else if (data.message) {
      outputText = data.message;
    } else if (data.content) {
      outputText = typeof data.content === 'string' ? data.content : JSON.stringify(data.content);
    } else {
      outputText = JSON.stringify(data);
    }
    
    outputText = outputText.trim();
    console.log('🔍 [Moltbot Test] Extracted output:', outputText);
    
    return {
      success: true,
      message: `Connected! Response: "${outputText.substring(0, 80)}${outputText.length > 80 ? '...' : ''}"`,
      responseTime,
      debugInfo: `Full response: ${JSON.stringify(data)}`
    };
    
  } catch (error) {
    console.log('🔍 [Moltbot Test] Caught error:', error);
    console.log('🔍 [Moltbot Test] Error type:', error instanceof Error ? error.constructor.name : typeof error);
    console.log('🔍 [Moltbot Test] Error name:', error instanceof Error ? error.name : 'N/A');
    console.log('🔍 [Moltbot Test] Error message:', error instanceof Error ? error.message : String(error));
    
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        success: false,
        message: 'Connection timeout (>10s)',
        debugInfo: 'Request was aborted due to timeout'
      };
    }
    
    // Check for specific error types
    if (error instanceof TypeError && error.message.includes('Failed to fetch')) {
      return {
        success: false,
        message: `Failed to fetch - possible causes: CORS, server not running, or network issue`,
        debugInfo: `TypeError: ${error.message}. Check: 1) Is the server running? 2) Is CORS enabled? 3) Is the URL correct?`
      };
    }
    
    return {
      success: false,
      message: `Connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      debugInfo: `Error: ${error instanceof Error ? error.stack : String(error)}`
    };
  }
}
