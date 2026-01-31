import { TILE_SIZE } from '../constants';

export interface MazeCell {
  x: number;
  y: number;
  isWall: boolean;
  type: 'EMPTY' | 'WALL' | 'TRAP' | 'START';
}

export class MazeManager {
  grid: MazeCell[][] = [];
  width: number = 0;
  height: number = 0;

  constructor(initialWidth: number, initialHeight: number) {
    this.generateInitial(initialWidth, initialHeight);
  }

  generateInitial(w: number, h: number) {
    this.width = w;
    this.height = h;
    this.grid = [];

    // Initialize all as walls
    for (let x = 0; x < w; x++) {
      const row: MazeCell[] = [];
      for (let y = 0; y < h; y++) {
        row.push({
          x, y,
          isWall: true,
          type: 'WALL'
        });
      }
      this.grid.push(row);
    }

    // Generate grid-based maze with straight corridors
    this.generateGridMaze();
  }

  /**
   * Generate a maze with straight horizontal and vertical corridors
   * No L-shapes, no dead ends - corridors run full width/height
   */
  private generateGridMaze() {
    // Determine corridor spacing (every 3-5 tiles)
    const corridorSpacing = 3;
    
    // Track which rows and columns will have corridors
    const horizontalCorridors: number[] = [];
    const verticalCorridors: number[] = [];
    
    // Create horizontal corridors at regular intervals
    for (let y = corridorSpacing; y < this.height - 1; y += corridorSpacing) {
      // Add some randomness (+/- 1 tile)
      let actualY = y + Math.floor(Math.random() * 2) - 1;
      actualY = Math.max(1, Math.min(this.height - 2, actualY));
      
      // Avoid duplicates
      if (!horizontalCorridors.includes(actualY)) {
        horizontalCorridors.push(actualY);
      }
    }
    
    // Create vertical corridors at regular intervals
    for (let x = corridorSpacing; x < this.width - 1; x += corridorSpacing) {
      // Add some randomness (+/- 1 tile)
      let actualX = x + Math.floor(Math.random() * 2) - 1;
      actualX = Math.max(1, Math.min(this.width - 2, actualX));
      
      // Avoid duplicates
      if (!verticalCorridors.includes(actualX)) {
        verticalCorridors.push(actualX);
      }
    }
    
    // Ensure we have at least the player spawn area
    if (!verticalCorridors.includes(1)) verticalCorridors.unshift(1);
    if (!horizontalCorridors.includes(1)) horizontalCorridors.unshift(1);
    
    // Carve horizontal corridors (full width)
    for (const y of horizontalCorridors) {
      for (let x = 1; x < this.width - 1; x++) {
        this.carvePath(x, y);
      }
    }
    
    // Carve vertical corridors (full height)
    for (const x of verticalCorridors) {
      for (let y = 1; y < this.height - 1; y++) {
        this.carvePath(x, y);
      }
    }
    
    // Add some random corridor segments for variety (but keep them straight)
    this.addRandomStraightSegments(horizontalCorridors, verticalCorridors);
    
    // Ensure player spawn area is open
    this.carvePath(1, 1);
    this.carvePath(2, 1);
    this.carvePath(1, 2);
    this.carvePath(2, 2);
    
    // Add some wall pillars at intersections for visual interest
    this.addIntersectionPillars(horizontalCorridors, verticalCorridors);
  }

  /**
   * Add random straight corridor segments between existing corridors
   */
  private addRandomStraightSegments(hCorridors: number[], vCorridors: number[]) {
    const segments = Math.floor((this.width + this.height) / 6);
    
    for (let i = 0; i < segments; i++) {
      if (Math.random() < 0.5) {
        // Add horizontal segment
        const y = Math.floor(Math.random() * (this.height - 4)) + 2;
        
        // Find bounds between vertical corridors
        const sortedV = [...vCorridors].sort((a, b) => a - b);
        const startIdx = Math.floor(Math.random() * (sortedV.length - 1));
        const startX = sortedV[startIdx] || 1;
        const endX = sortedV[startIdx + 1] || this.width - 2;
        
        // Carve horizontal segment
        for (let x = startX; x <= endX; x++) {
          this.carvePath(x, y);
        }
      } else {
        // Add vertical segment
        const x = Math.floor(Math.random() * (this.width - 4)) + 2;
        
        // Find bounds between horizontal corridors
        const sortedH = [...hCorridors].sort((a, b) => a - b);
        const startIdx = Math.floor(Math.random() * (sortedH.length - 1));
        const startY = sortedH[startIdx] || 1;
        const endY = sortedH[startIdx + 1] || this.height - 2;
        
        // Carve vertical segment
        for (let y = startY; y <= endY; y++) {
          this.carvePath(x, y);
        }
      }
    }
  }

  /**
   * Add wall pillars at some intersections for visual variety
   * (but not too many to block paths)
   */
  private addIntersectionPillars(hCorridors: number[], vCorridors: number[]) {
    for (const y of hCorridors) {
      for (const x of vCorridors) {
        // Skip corners and spawn area
        if (x <= 3 && y <= 3) continue;
        if (x >= this.width - 3 && y >= this.height - 3) continue;
        
        // 15% chance to place a pillar at intersection
        if (Math.random() < 0.15) {
          // Only place if all 4 surrounding tiles are empty (won't block path)
          const hasPath = !this.grid[x-1]?.[y]?.isWall || 
                         !this.grid[x+1]?.[y]?.isWall ||
                         !this.grid[x]?.[y-1]?.isWall || 
                         !this.grid[x]?.[y+1]?.isWall;
          
          if (hasPath) {
            // Place a small pillar (1x1)
            this.grid[x][y].isWall = true;
            this.grid[x][y].type = 'WALL';
          }
        }
      }
    }
    
    // After adding pillars, ensure no dead ends were created
    this.ensureNoDeadEnds();
  }

  /**
   * Remove any dead ends that might have been created
   */
  private ensureNoDeadEnds() {
    let changed = true;
    let iterations = 0;
    
    while (changed && iterations < 50) {
      changed = false;
      iterations++;
      
      for (let x = 1; x < this.width - 1; x++) {
        for (let y = 1; y < this.height - 1; y++) {
          if (!this.grid[x][y].isWall) {
            const wallCount = this.countAdjacentWalls(x, y);
            
            // If 3 walls adjacent (dead end), carve through the most strategic wall
            if (wallCount === 3) {
              this.carveToNearestCorridor(x, y);
              changed = true;
            }
          }
        }
      }
    }
  }

  /**
   * Carve from a dead end to the nearest corridor
   */
  private carveToNearestCorridor(x: number, y: number) {
    const directions = [
      {dx: 1, dy: 0},
      {dx: -1, dy: 0},
      {dx: 0, dy: 1},
      {dx: 0, dy: -1}
    ];
    
    // Find which direction has a wall
    for (const dir of directions) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      
      if (nx > 0 && nx < this.width - 1 && ny > 0 && ny < this.height - 1) {
        if (this.grid[nx][ny].isWall) {
          // Check if there's a corridor beyond this wall
          const nnx = nx + dir.dx;
          const nny = ny + dir.dy;
          
          if (nnx > 0 && nnx < this.width - 1 && nny > 0 && nny < this.height - 1) {
            if (!this.grid[nnx][nny].isWall) {
              // Carve through the wall to connect
              this.carvePath(nx, ny);
              return;
            }
          }
          
          // Carve through anyway to open the dead end
          this.carvePath(nx, ny);
          return;
        }
      }
    }
  }

  private carvePath(x: number, y: number) {
    if (x >= 0 && x < this.width && y >= 0 && y < this.height) {
      this.grid[x][y].isWall = false;
      this.grid[x][y].type = 'EMPTY';
    }
  }

  private countAdjacentWalls(x: number, y: number): number {
    let count = 0;
    const directions = [{dx: 1, dy: 0}, {dx: -1, dy: 0}, {dx: 0, dy: 1}, {dx: 0, dy: -1}];
    
    for (const dir of directions) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
        if (this.grid[nx][ny].isWall) count++;
      }
    }
    
    return count;
  }

  // Expand the maze in the +X direction
  expand(depthToAdd: number) {
    const oldWidth = this.width;
    const newWidth = this.width + depthToAdd;
    
    // Add new columns initialized as walls
    for (let x = oldWidth; x < newWidth; x++) {
      const row: MazeCell[] = [];
      for (let y = 0; y < this.height; y++) {
        row.push({
          x, y,
          isWall: true,
          type: 'WALL'
        });
      }
      this.grid.push(row);
    }
    
    this.width = newWidth;
    
    // Extend existing horizontal corridors into new section
    this.expandGridMaze(oldWidth, newWidth);
  }

  private expandGridMaze(startX: number, endX: number) {
    // Find existing horizontal corridors from the old section
    const horizontalCorridors: number[] = [];
    
    for (let y = 1; y < this.height - 1; y++) {
      if (!this.grid[startX - 1]?.[y]?.isWall) {
        horizontalCorridors.push(y);
      }
    }
    
    // Extend horizontal corridors into new section
    for (const y of horizontalCorridors) {
      for (let x = startX; x < endX - 1; x++) {
        this.carvePath(x, y);
      }
    }
    
    // Add new vertical corridors in the new section
    const corridorSpacing = 3;
    for (let x = startX + corridorSpacing; x < endX - 1; x += corridorSpacing) {
      const actualX = Math.min(endX - 2, x + Math.floor(Math.random() * 2) - 1);
      
      for (let y = 1; y < this.height - 1; y++) {
        this.carvePath(actualX, y);
      }
    }
    
    // Ensure no dead ends in new section
    this.ensureNoDeadEnds();
  }

  getEmptyCell(): { x: number, y: number } {
    let attempts = 0;
    while (attempts < 1000) {
      const x = Math.floor(Math.random() * (this.width - 2)) + 1;
      const y = Math.floor(Math.random() * (this.height - 2)) + 1;
      if (!this.grid[x][y].isWall) {
        return { x, y };
      }
      attempts++;
    }
    return { x: 1, y: 1 };
  }

  // Convert grid coordinates to world position (center of tile)
  getWorldPosition(gx: number, gy: number) {
    return {
      x: gx * TILE_SIZE,
      y: 0,
      z: gy * TILE_SIZE
    };
  }
  
  // Convert world position to grid coordinates
  getGridPosition(wx: number, wz: number) {
    return {
      x: Math.round(wx / TILE_SIZE),
      y: Math.round(wz / TILE_SIZE)
    };
  }

  isWallAt(gx: number, gy: number): boolean {
    if (gx < 0 || gx >= this.width || gy < 0 || gy >= this.height) return true;
    return this.grid[gx][gy].isWall;
  }
}
