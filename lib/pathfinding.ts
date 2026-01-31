/**
 * A* PATHFINDING FOR PAC-MAN STYLE GRID MAZE
 * ==========================================
 * 
 * Data Structures:
 * ----------------
 * 1. Grid: 2D array where 0 = wall, 1 = walkable
 * 2. Position: {x, y} integer grid coordinates
 * 3. Open Set: Min-heap priority queue ordered by fScore
 * 4. Closed Set: Set of visited positions (using string keys "x,y")
 * 5. gScore: Map of actual cost from start to each node
 * 6. fScore: Map of estimated total cost (gScore + heuristic)
 * 7. cameFrom: Map for path reconstruction
 * 
 * Algorithm:
 * ----------
 * A* explores nodes in order of lowest fScore (most promising paths first).
 * fScore = gScore + heuristic, where heuristic is Manhattan distance to goal.
 * This guarantees the shortest path when heuristic is admissible (never overestimates).
 */

// Position type
export interface GridPos {
  x: number;
  y: number;
}

// Direction constants
export type Direction = 'U' | 'D' | 'L' | 'R';

const DIRECTIONS: Record<Direction, GridPos> = {
  'U': { x: 0, y: -1 },  // Up (negative y)
  'D': { x: 0, y: 1 },   // Down (positive y)
  'L': { x: -1, y: 0 },  // Left (negative x)
  'R': { x: 1, y: 0 }    // Right (positive x)
};

const REVERSE_DIR: Record<Direction, Direction> = {
  'U': 'D',
  'D': 'U',
  'L': 'R',
  'R': 'L'
};

// Tie-breaking order: straight first is handled separately, then U, L, D, R
const TIE_BREAK_ORDER: Direction[] = ['U', 'L', 'D', 'R'];

/**
 * Min-Heap Priority Queue for A* open set
 * Efficiently gets the node with lowest fScore
 */
class MinHeap {
  private heap: Array<{ pos: GridPos; fScore: number }> = [];
  
  push(pos: GridPos, fScore: number): void {
    this.heap.push({ pos, fScore });
    this.bubbleUp(this.heap.length - 1);
  }
  
  pop(): GridPos | null {
    if (this.heap.length === 0) return null;
    
    const result = this.heap[0].pos;
    const last = this.heap.pop()!;
    
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.bubbleDown(0);
    }
    
    return result;
  }
  
  isEmpty(): boolean {
    return this.heap.length === 0;
  }
  
  private bubbleUp(index: number): void {
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      if (this.heap[parentIndex].fScore <= this.heap[index].fScore) break;
      
      [this.heap[parentIndex], this.heap[index]] = [this.heap[index], this.heap[parentIndex]];
      index = parentIndex;
    }
  }
  
  private bubbleDown(index: number): void {
    const length = this.heap.length;
    
    while (true) {
      const leftChild = 2 * index + 1;
      const rightChild = 2 * index + 2;
      let smallest = index;
      
      if (leftChild < length && this.heap[leftChild].fScore < this.heap[smallest].fScore) {
        smallest = leftChild;
      }
      if (rightChild < length && this.heap[rightChild].fScore < this.heap[smallest].fScore) {
        smallest = rightChild;
      }
      
      if (smallest === index) break;
      
      [this.heap[index], this.heap[smallest]] = [this.heap[smallest], this.heap[index]];
      index = smallest;
    }
  }
}

/**
 * Convert position to string key for Set/Map operations
 */
function posKey(pos: GridPos): string {
  return `${pos.x},${pos.y}`;
}

/**
 * Manhattan distance heuristic
 * Admissible for 4-directional movement (never overestimates)
 */
function manhattanDistance(a: GridPos, b: GridPos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/**
 * Check if a position is within grid bounds and walkable
 */
function isWalkable(grid: number[][], pos: GridPos): boolean {
  const { x, y } = pos;
  
  // Bounds check
  if (y < 0 || y >= grid.length) return false;
  if (x < 0 || x >= grid[y].length) return false;
  
  // Walkable check (1 = walkable, 0 = wall)
  return grid[y][x] === 1;
}

/**
 * Get walkable neighbors (4-directional only)
 */
function getNeighbors(grid: number[][], pos: GridPos): GridPos[] {
  const neighbors: GridPos[] = [];
  
  for (const dir of Object.values(DIRECTIONS)) {
    const newPos = { x: pos.x + dir.x, y: pos.y + dir.y };
    if (isWalkable(grid, newPos)) {
      neighbors.push(newPos);
    }
  }
  
  return neighbors;
}

/**
 * Reconstruct path from cameFrom map
 */
function reconstructPath(cameFrom: Map<string, GridPos>, current: GridPos): GridPos[] {
  const path: GridPos[] = [current];
  let key = posKey(current);
  
  while (cameFrom.has(key)) {
    current = cameFrom.get(key)!;
    path.unshift(current);
    key = posKey(current);
  }
  
  return path;
}

/**
 * A* Pathfinding Algorithm
 * 
 * @param grid - 2D array where 0 = wall, 1 = walkable
 * @param start - Starting position {x, y}
 * @param goal - Goal position {x, y}
 * @returns Array of positions from start to goal (inclusive), or empty array if no path
 */
export function astar(grid: number[][], start: GridPos, goal: GridPos): GridPos[] {
  // Edge case: start or goal is not walkable
  if (!isWalkable(grid, start) || !isWalkable(grid, goal)) {
    return [];
  }
  
  // Edge case: start equals goal
  if (start.x === goal.x && start.y === goal.y) {
    return [start];
  }
  
  // Initialize data structures
  const openSet = new MinHeap();
  const closedSet = new Set<string>();
  const gScore = new Map<string, number>();
  const fScore = new Map<string, number>();
  const cameFrom = new Map<string, GridPos>();
  
  // Initialize start node
  const startKey = posKey(start);
  gScore.set(startKey, 0);
  fScore.set(startKey, manhattanDistance(start, goal));
  openSet.push(start, fScore.get(startKey)!);
  
  // Main A* loop
  while (!openSet.isEmpty()) {
    const current = openSet.pop()!;
    const currentKey = posKey(current);
    
    // Goal reached
    if (current.x === goal.x && current.y === goal.y) {
      return reconstructPath(cameFrom, current);
    }
    
    // Skip if already processed
    if (closedSet.has(currentKey)) {
      continue;
    }
    closedSet.add(currentKey);
    
    // Explore neighbors
    for (const neighbor of getNeighbors(grid, current)) {
      const neighborKey = posKey(neighbor);
      
      // Skip if already in closed set
      if (closedSet.has(neighborKey)) {
        continue;
      }
      
      // Calculate tentative gScore (each step costs 1)
      const tentativeG = gScore.get(currentKey)! + 1;
      
      // Check if this path is better
      if (!gScore.has(neighborKey) || tentativeG < gScore.get(neighborKey)!) {
        // Update path
        cameFrom.set(neighborKey, current);
        gScore.set(neighborKey, tentativeG);
        
        const f = tentativeG + manhattanDistance(neighbor, goal);
        fScore.set(neighborKey, f);
        
        // Add to open set
        openSet.push(neighbor, f);
      }
    }
  }
  
  // No path found
  return [];
}

/**
 * Get direction from one position to an adjacent position
 */
function getDirection(from: GridPos, to: GridPos): Direction | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  
  if (dx === 0 && dy === -1) return 'U';
  if (dx === 0 && dy === 1) return 'D';
  if (dx === -1 && dy === 0) return 'L';
  if (dx === 1 && dy === 0) return 'R';
  
  return null;
}

/**
 * Get next position from a position and direction
 */
function getNextPos(pos: GridPos, dir: Direction): GridPos {
  const delta = DIRECTIONS[dir];
  return { x: pos.x + delta.x, y: pos.y + delta.y };
}

/**
 * Choose the next direction for a ghost/agent at an intersection
 * 
 * @param grid - 2D array where 0 = wall, 1 = walkable
 * @param ghostPos - Current ghost position
 * @param ghostDir - Current ghost direction
 * @param targetPos - Target position to move toward
 * @param forbidReverse - If true, don't choose reverse unless no other option
 * @returns Best direction to move
 */
export function chooseNextDir(
  grid: number[][],
  ghostPos: GridPos,
  ghostDir: Direction,
  targetPos: GridPos,
  forbidReverse: boolean = true
): Direction {
  const reverseDir = REVERSE_DIR[ghostDir];
  
  // Get all valid directions (walkable neighbors)
  const validDirs: Array<{ dir: Direction; fScore: number }> = [];
  
  for (const dir of TIE_BREAK_ORDER) {
    const nextPos = getNextPos(ghostPos, dir);
    
    if (isWalkable(grid, nextPos)) {
      // Calculate fScore (distance to target from next position)
      const f = manhattanDistance(nextPos, targetPos);
      validDirs.push({ dir, fScore: f });
    }
  }
  
  // If no valid directions, we're stuck (shouldn't happen in a well-formed maze)
  if (validDirs.length === 0) {
    return ghostDir;
  }
  
  // If only one option and it's reverse, we have to take it
  if (validDirs.length === 1) {
    return validDirs[0].dir;
  }
  
  // Filter out reverse if forbidden and we have alternatives
  let candidates = forbidReverse
    ? validDirs.filter(v => v.dir !== reverseDir)
    : validDirs;
  
  // If filtering removed all options, allow reverse
  if (candidates.length === 0) {
    candidates = validDirs;
  }
  
  // Find minimum fScore
  const minF = Math.min(...candidates.map(c => c.fScore));
  
  // Get all candidates with minimum fScore (ties)
  const bestCandidates = candidates.filter(c => c.fScore === minF);
  
  // Tie-breaking: prefer continuing straight
  for (const c of bestCandidates) {
    if (c.dir === ghostDir) {
      return c.dir;
    }
  }
  
  // Otherwise use predefined order (U, L, D, R)
  for (const dir of TIE_BREAK_ORDER) {
    if (bestCandidates.some(c => c.dir === dir)) {
      return dir;
    }
  }
  
  // Fallback (should never reach)
  return bestCandidates[0].dir;
}

/**
 * Convert MazeManager grid to pathfinding grid format
 * MazeManager: isWall = true means wall
 * Pathfinding: 0 = wall, 1 = walkable
 */
export function mazeToGrid(maze: { grid: Array<Array<{ isWall: boolean }>>; width: number; height: number }): number[][] {
  const grid: number[][] = [];
  
  for (let y = 0; y < maze.height; y++) {
    const row: number[] = [];
    for (let x = 0; x < maze.width; x++) {
      row.push(maze.grid[x][y].isWall ? 0 : 1);
    }
    grid.push(row);
  }
  
  return grid;
}

/**
 * Get the next move direction using A* pathfinding
 * Returns the direction to move, or null if no path exists
 */
export function getNextMoveDir(
  grid: number[][],
  currentPos: GridPos,
  goalPos: GridPos
): Direction | null {
  const path = astar(grid, currentPos, goalPos);
  
  if (path.length < 2) {
    return null; // No path or already at goal
  }
  
  // Return direction to first step
  return getDirection(path[0], path[1]);
}

// ============================================
// TESTS - Prove the algorithm works
// ============================================

export function runPathfindingTests(): void {
  console.log('=== A* Pathfinding Tests ===\n');
  
  // Test grid (0 = wall, 1 = walkable)
  // Visualized:
  //   0123456
  // 0 #######
  // 1 #.....#
  // 2 #.###.#
  // 3 #.#...#
  // 4 #...#.#
  // 5 #.....#
  // 6 #######
  
  const testGrid: number[][] = [
    [0, 0, 0, 0, 0, 0, 0],
    [0, 1, 1, 1, 1, 1, 0],
    [0, 1, 0, 0, 0, 1, 0],
    [0, 1, 0, 1, 1, 1, 0],
    [0, 1, 1, 1, 0, 1, 0],
    [0, 1, 1, 1, 1, 1, 0],
    [0, 0, 0, 0, 0, 0, 0]
  ];
  
  // Test 1: Simple path
  console.log('Test 1: Simple straight path');
  const path1 = astar(testGrid, { x: 1, y: 1 }, { x: 5, y: 1 });
  console.log('Path:', JSON.stringify(path1));
  console.log('Expected length: 5, Actual:', path1.length);
  console.log('Pass:', path1.length === 5 && path1[0].x === 1 && path1[4].x === 5);
  console.log();
  
  // Test 2: Path around obstacle
  console.log('Test 2: Path around obstacle');
  const path2 = astar(testGrid, { x: 1, y: 1 }, { x: 5, y: 3 });
  console.log('Path:', JSON.stringify(path2));
  console.log('Path length:', path2.length);
  console.log('Pass:', path2.length > 0 && path2[path2.length - 1].x === 5);
  console.log();
  
  // Test 3: No path (isolated cell would be needed, our grid is connected)
  console.log('Test 3: Start on wall (should return empty)');
  const path3 = astar(testGrid, { x: 0, y: 0 }, { x: 5, y: 5 });
  console.log('Path:', JSON.stringify(path3));
  console.log('Pass:', path3.length === 0);
  console.log();
  
  // Test 4: Start equals goal
  console.log('Test 4: Start equals goal');
  const path4 = astar(testGrid, { x: 1, y: 1 }, { x: 1, y: 1 });
  console.log('Path:', JSON.stringify(path4));
  console.log('Pass:', path4.length === 1 && path4[0].x === 1 && path4[0].y === 1);
  console.log();
  
  // Test 5: chooseNextDir
  console.log('Test 5: chooseNextDir with forbid reverse');
  const nextDir = chooseNextDir(testGrid, { x: 1, y: 1 }, 'R', { x: 5, y: 5 }, true);
  console.log('Next direction:', nextDir);
  console.log('Pass:', nextDir === 'R' || nextDir === 'D'); // Both valid moves toward goal
  console.log();
  
  console.log('=== Tests Complete ===');
}
