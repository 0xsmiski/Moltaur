import React, { useEffect, useRef } from 'react';
import { MazeManager } from './MazeGenerator';
import { Position } from '../types';
import { TILE_SIZE } from '../constants';

interface MinimapProps {
  maze: MazeManager;
  playerPosition: Position;
  minotaurPosition: Position;
  goldPosition: Position | null;
}

export const Minimap: React.FC<MinimapProps> = ({ maze, playerPosition, minotaurPosition, goldPosition }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !maze) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Scale
    const mapScale = 4; // Pixels per game unit
    // We want player centered in minimap
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    const offsetX = centerX - (playerPosition.x * mapScale);
    const offsetY = centerY - (playerPosition.z * mapScale);

    ctx.save();
    ctx.translate(offsetX, offsetY);

    // Draw Walls
    ctx.fillStyle = '#444';
    for(let x=0; x<maze.width; x++) {
      for(let y=0; y<maze.height; y++) {
        if (maze.grid[x][y].isWall) {
          const worldPos = maze.getWorldPosition(x, y);
          ctx.fillRect(
             worldPos.x * mapScale - (TILE_SIZE*mapScale/2), 
             worldPos.z * mapScale - (TILE_SIZE*mapScale/2), 
             TILE_SIZE * mapScale, 
             TILE_SIZE * mapScale
          );
        }
      }
    }

    // Draw Gold
    if (goldPosition) {
        ctx.fillStyle = '#ffd700';
        ctx.beginPath();
        ctx.arc(goldPosition.x * mapScale, goldPosition.z * mapScale, 4, 0, Math.PI * 2);
        ctx.fill();
        // Pulse ring
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(goldPosition.x * mapScale, goldPosition.z * mapScale, 8, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Draw Minotaur
    ctx.fillStyle = '#cc0000';
    ctx.beginPath();
    ctx.arc(minotaurPosition.x * mapScale, minotaurPosition.z * mapScale, 5, 0, Math.PI * 2);
    ctx.fill();

    // Draw Player
    ctx.fillStyle = '#4a90e2';
    ctx.beginPath();
    ctx.arc(playerPosition.x * mapScale, playerPosition.z * mapScale, 4, 0, Math.PI * 2);
    ctx.fill();
    
    // Player direction (approximate based on just a generic cone for now, 
    // real direction would need camera quaternion passed in props)

    ctx.restore();

    // Draw Vignette/Border
    const grad = ctx.createRadialGradient(centerX, centerY, 50, centerX, centerY, 100);
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,canvas.width, canvas.height);

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.strokeRect(0,0,canvas.width, canvas.height);

  }, [maze, playerPosition, minotaurPosition, goldPosition]);

  return (
    <div className="absolute top-4 right-4 bg-black border border-stone-700 shadow-2xl rounded-md overflow-hidden z-20">
      <div className="bg-stone-800 px-2 py-1 text-[10px] uppercase font-bold text-stone-400">Tactical Feed</div>
      <canvas ref={canvasRef} width={200} height={200} className="opacity-90" />
    </div>
  );
};
