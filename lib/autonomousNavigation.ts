/**
 * AUTONOMOUS NAVIGATION SYSTEM WITH A* PATHFINDING
 * =================================================
 * Uses A* algorithm for efficient pathfinding through the maze.
 * Strategy settings affect behavioral priorities, not the pathfinding itself.
 */

import type { MoltbotStrategy } from '../components/MoltbotPlaySetup';
import { astar, mazeToGrid, type GridPos } from './pathfinding';

interface Position {
  x: number;
  z: number;
}

interface GameState {
  playerPos: Position;
  minotaurPos: Position;
  goldPos: Position | null;
  health: number;
  maxHealth: number;
  traps: Array<{ position: Position; triggered: boolean }>;
  maze: { grid: Array<Array<{ isWall: boolean }>>; width: number; height: number };
  tileSize: number;
}

interface NavigationResult {
  direction: Position;
  reasoning: string;
  action: 'seek_gold' | 'flee' | 'avoid_trap' | 'wander';
}

// Direction vectors for cardinal movement
const DIRECTION_VECTORS: Record<string, Position> = {
  'U': { x: 0, z: -1 },
  'D': { x: 0, z: 1 },
  'L': { x: -1, z: 0 },
  'R': { x: 1, z: 0 }
};

/**
 * Convert world position to grid position
 */
function worldToGrid(pos: Position, tileSize: number): GridPos {
  return {
    x: Math.round(pos.x / tileSize),
    y: Math.round(pos.z / tileSize)
  };
}

/**
 * Convert grid position to world position
 */
function gridToWorld(pos: GridPos, tileSize: number): Position {
  return {
    x: pos.x * tileSize,
    z: pos.y * tileSize
  };
}

/**
 * Calculate distance between two world positions
 */
function distance(a: Position, b: Position): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  return Math.sqrt(dx * dx + dz * dz);
}

/**
 * Get normalized direction from path
 */
function getDirectionFromPath(path: GridPos[], currentGridPos: GridPos, tileSize: number): Position | null {
  if (path.length < 2) return null;
  
  // Find current position in path
  let currentIndex = -1;
  for (let i = 0; i < path.length; i++) {
    if (path[i].x === currentGridPos.x && path[i].y === currentGridPos.y) {
      currentIndex = i;
      break;
    }
  }
  
  // If not found or at end, use first two positions
  if (currentIndex === -1 || currentIndex >= path.length - 1) {
    currentIndex = 0;
  }
  
  const next = path[currentIndex + 1];
  const current = path[currentIndex];
  
  const dx = next.x - current.x;
  const dy = next.y - current.y;
  
  // Normalize to unit vector
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len === 0) return null;
  
  return {
    x: dx / len,
    z: dy / len  // Grid y maps to world z
  };
}

/**
 * Find a position far from the Minotaur using A*
 */
function findFleePosition(
  grid: number[][],
  playerGridPos: GridPos,
  minotaurGridPos: GridPos,
  safeDistance: number
): GridPos | null {
  // Try to find a walkable position that's far from Minotaur
  const candidates: Array<{ pos: GridPos; dist: number }> = [];
  
  for (let y = 1; y < grid.length - 1; y++) {
    for (let x = 1; x < grid[y].length - 1; x++) {
      if (grid[y][x] === 1) { // Walkable
        const distFromMinotaur = Math.abs(x - minotaurGridPos.x) + Math.abs(y - minotaurGridPos.y);
        const distFromPlayer = Math.abs(x - playerGridPos.x) + Math.abs(y - playerGridPos.y);
        
        // Position should be far from Minotaur but not too far from player (reachable)
        if (distFromMinotaur > safeDistance && distFromPlayer < safeDistance * 2) {
          candidates.push({ pos: { x, y }, dist: distFromMinotaur });
        }
      }
    }
  }
  
  if (candidates.length === 0) {
    // Just find the farthest reachable position from Minotaur
    for (let y = 1; y < grid.length - 1; y++) {
      for (let x = 1; x < grid[y].length - 1; x++) {
        if (grid[y][x] === 1) {
          const distFromMinotaur = Math.abs(x - minotaurGridPos.x) + Math.abs(y - minotaurGridPos.y);
          candidates.push({ pos: { x, y }, dist: distFromMinotaur });
        }
      }
    }
  }
  
  // Sort by distance from Minotaur (descending) and pick top 5
  candidates.sort((a, b) => b.dist - a.dist);
  const topCandidates = candidates.slice(0, 5);
  
  // Pick one that's reachable via A*
  for (const cand of topCandidates) {
    const path = astar(grid, playerGridPos, cand.pos);
    if (path.length > 0) {
      return cand.pos;
    }
  }
  
  return null;
}

/**
 * Check if Minotaur is on the path between player and goal
 */
function isMinotaurOnPath(
  path: GridPos[],
  minotaurGridPos: GridPos,
  dangerRadius: number
): boolean {
  for (const p of path) {
    const dist = Math.abs(p.x - minotaurGridPos.x) + Math.abs(p.y - minotaurGridPos.y);
    if (dist <= dangerRadius) {
      return true;
    }
  }
  return false;
}

// Cache for pathfinding to avoid recalculating every frame
let pathCache: {
  path: GridPos[];
  goalKey: string;
  timestamp: number;
} | null = null;

const PATH_CACHE_DURATION = 500; // Recalculate path every 500ms

/**
 * Main navigation function using A* pathfinding
 */
export function calculateMove(
  state: GameState,
  strategy: MoltbotStrategy
): NavigationResult {
  const { playerPos, minotaurPos, goldPos, health, maxHealth, traps, maze, tileSize } = state;
  
  // Convert to pathfinding grid
  const grid = mazeToGrid(maze);
  const playerGridPos = worldToGrid(playerPos, tileSize);
  const minotaurGridPos = worldToGrid(minotaurPos, tileSize);
  
  // Calculate key metrics
  const minotaurDist = distance(playerPos, minotaurPos);
  const healthPercent = health / maxHealth;
  const isLowHealth = healthPercent <= 0.34;
  
  // Strategy-based thresholds
  const safeDistance = strategy.minSafeDistance;
  const goldWeight = strategy.goldPriority / 10;
  const survivalWeight = strategy.survivalPriority / 10;
  
  // Movement style affects aggression
  const aggressionMultiplier = 
    strategy.movementStyle === 'aggressive' ? 0.6 :
    strategy.movementStyle === 'cautious' ? 1.4 :
    strategy.movementStyle === 'erratic' ? 0.8 :
    1.0;
  
  const effectiveSafeDistance = safeDistance * aggressionMultiplier;
  const gridSafeDistance = Math.ceil(effectiveSafeDistance / tileSize);
  
  // PRIORITY 1: Flee when low health and Minotaur is close
  if (strategy.retreatWhenLowHealth && isLowHealth && minotaurDist < effectiveSafeDistance * 1.5) {
    const fleePos = findFleePosition(grid, playerGridPos, minotaurGridPos, gridSafeDistance);
    if (fleePos) {
      const path = astar(grid, playerGridPos, fleePos);
      const dir = getDirectionFromPath(path, playerGridPos, tileSize);
      if (dir) {
        return {
          direction: dir,
          reasoning: `Low HP! Fleeing to safety.`,
          action: 'flee'
        };
      }
    }
  }
  
  // PRIORITY 2: Flee if Minotaur is dangerously close
  if (minotaurDist < effectiveSafeDistance * 0.5) {
    const fleePos = findFleePosition(grid, playerGridPos, minotaurGridPos, gridSafeDistance);
    if (fleePos) {
      const path = astar(grid, playerGridPos, fleePos);
      const dir = getDirectionFromPath(path, playerGridPos, tileSize);
      if (dir) {
        return {
          direction: dir,
          reasoning: `Danger! ${minotaurDist.toFixed(0)}u away.`,
          action: 'flee'
        };
      }
    }
  }
  
  // PRIORITY 3: Seek gold using A* pathfinding
  if (goldPos) {
    const goldGridPos = worldToGrid(goldPos, tileSize);
    const goldDist = distance(playerPos, goldPos);
    const cacheKey = `${goldGridPos.x},${goldGridPos.y}`;
    
    // Check cache
    const now = Date.now();
    let path: GridPos[];
    
    if (pathCache && pathCache.goalKey === cacheKey && now - pathCache.timestamp < PATH_CACHE_DURATION) {
      path = pathCache.path;
    } else {
      path = astar(grid, playerGridPos, goldGridPos);
      pathCache = { path, goalKey: cacheKey, timestamp: now };
    }
    
    if (path.length > 0) {
      // Check if Minotaur is blocking the path
      const minotaurOnPath = isMinotaurOnPath(path, minotaurGridPos, Math.ceil(gridSafeDistance * 0.5));
      
      // Calculate urgencies
      const goldUrgency = goldWeight * (1 / Math.max(1, goldDist / 10));
      const fleeUrgency = survivalWeight * (1 / Math.max(1, minotaurDist / effectiveSafeDistance));
      
      // If Minotaur is on path and survival is more urgent, flee instead
      if (minotaurOnPath && fleeUrgency > goldUrgency && minotaurDist < effectiveSafeDistance) {
        const fleePos = findFleePosition(grid, playerGridPos, minotaurGridPos, gridSafeDistance);
        if (fleePos) {
          const fleePath = astar(grid, playerGridPos, fleePos);
          const dir = getDirectionFromPath(fleePath, playerGridPos, tileSize);
          if (dir) {
            return {
              direction: dir,
              reasoning: `Path blocked, repositioning.`,
              action: 'flee'
            };
          }
        }
      }
      
      // Path to gold is clear or we're aggressive enough
      const dir = getDirectionFromPath(path, playerGridPos, tileSize);
      if (dir) {
        return {
          direction: dir,
          reasoning: `Seeking gold (${path.length} steps).`,
          action: 'seek_gold'
        };
      }
    }
  }
  
  // PRIORITY 4: If Minotaur is within safe distance, flee
  if (minotaurDist < effectiveSafeDistance) {
    const fleePos = findFleePosition(grid, playerGridPos, minotaurGridPos, gridSafeDistance);
    if (fleePos) {
      const path = astar(grid, playerGridPos, fleePos);
      const dir = getDirectionFromPath(path, playerGridPos, tileSize);
      if (dir) {
        return {
          direction: dir,
          reasoning: `Keeping distance.`,
          action: 'flee'
        };
      }
    }
  }
  
  // PRIORITY 5: Wander - pick a random walkable position and pathfind to it
  const wanderCandidates: GridPos[] = [];
  for (let y = 1; y < grid.length - 1; y++) {
    for (let x = 1; x < grid[y].length - 1; x++) {
      if (grid[y][x] === 1) {
        const dist = Math.abs(x - playerGridPos.x) + Math.abs(y - playerGridPos.y);
        if (dist > 3 && dist < 10) {
          wanderCandidates.push({ x, y });
        }
      }
    }
  }
  
  if (wanderCandidates.length > 0) {
    const target = wanderCandidates[Math.floor(Math.random() * wanderCandidates.length)];
    const path = astar(grid, playerGridPos, target);
    const dir = getDirectionFromPath(path, playerGridPos, tileSize);
    if (dir) {
      return {
        direction: dir,
        reasoning: `Exploring.`,
        action: 'wander'
      };
    }
  }
  
  // Fallback: no valid path found, stay in place
  return {
    direction: { x: 0, z: 0 },
    reasoning: `Waiting.`,
    action: 'wander'
  };
}

/**
 * Get emoji for current action
 */
export function getActionEmoji(action: NavigationResult['action']): string {
  switch (action) {
    case 'seek_gold': return '🪙';
    case 'flee': return '🏃';
    case 'avoid_trap': return '⚠️';
    case 'wander': return '🔍';
    default: return '🤖';
  }
}
