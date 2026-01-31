import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, PerspectiveCamera, OrthographicCamera, Stars, Sky, useTexture, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { MazeManager } from './MazeGenerator';
import { TILE_SIZE, WALL_HEIGHT, PLAYER_SPEED, PLAYER_RADIUS, MINOTAUR_BASE_SPEED, MINOTAUR_SPEED_INC_PER_LEVEL, MINOTAUR_KILL_DISTANCE, MINOTAUR_BASE_ATTACK_CD, MINOTAUR_MIN_ATTACK_CD, MINOTAUR_RADIUS } from '../constants';
import { CameraMode, ViewMode, Position, Trap } from '../types';
import { audioManager } from './AudioManager';
import { astar, mazeToGrid, type GridPos } from '../lib/pathfinding';

// ============================================================================
// PERFORMANCE DIAGNOSTICS
// ============================================================================
const PERF_DEBUG = false; // Set to true to enable logging for debugging

// Performance tracking
const perfStats = {
  frameCount: 0,
  lastLogTime: 0,
  frameTimes: [] as number[],
  deltaTimes: [] as number[],
  maxDelta: 0,
  stateUpdateCount: 0,
  collisionChecks: 0,
  lastFrameStart: 0,
  gcPressureIndicator: 0,
  objectAllocations: 0,
};

// Log performance stats every 2 seconds
const logPerfStats = () => {
  if (!PERF_DEBUG) return;
  
  const now = performance.now();
  if (now - perfStats.lastLogTime < 2000) return;
  
  const avgFrameTime = perfStats.frameTimes.length > 0 
    ? perfStats.frameTimes.reduce((a, b) => a + b, 0) / perfStats.frameTimes.length 
    : 0;
  const avgDelta = perfStats.deltaTimes.length > 0
    ? perfStats.deltaTimes.reduce((a, b) => a + b, 0) / perfStats.deltaTimes.length
    : 0;
  const maxDelta = Math.max(...perfStats.deltaTimes, 0);
  const minFPS = maxDelta > 0 ? 1000 / (maxDelta * 1000) : 0;
  
  console.group('🎮 PERFORMANCE REPORT');
  console.log(`📊 Frames in period: ${perfStats.frameCount}`);
  console.log(`⏱️ Avg frame time: ${avgFrameTime.toFixed(2)}ms`);
  console.log(`⏱️ Avg delta: ${(avgDelta * 1000).toFixed(2)}ms`);
  console.log(`🔴 Max delta (spike): ${(maxDelta * 1000).toFixed(2)}ms`);
  console.log(`📉 Min FPS (worst frame): ${minFPS.toFixed(1)}`);
  console.log(`🔄 State updates: ${perfStats.stateUpdateCount}`);
  console.log(`💥 Collision checks: ${perfStats.collisionChecks}`);
  console.log(`📦 Object allocations tracked: ${perfStats.objectAllocations}`);
  
  // Detect potential issues
  if (maxDelta > 0.05) {
    console.warn('⚠️ DETECTED: Frame spike >50ms - possible GC pause or heavy computation');
  }
  if (perfStats.stateUpdateCount > perfStats.frameCount * 3) {
    console.warn('⚠️ DETECTED: Too many state updates - causing React re-renders');
  }
  if (perfStats.objectAllocations > perfStats.frameCount * 5) {
    console.warn('⚠️ DETECTED: High object allocation - GC pressure');
  }
  
  console.groupEnd();
  
  // Reset stats
  perfStats.frameCount = 0;
  perfStats.frameTimes = [];
  perfStats.deltaTimes = [];
  perfStats.stateUpdateCount = 0;
  perfStats.collisionChecks = 0;
  perfStats.objectAllocations = 0;
  perfStats.lastLogTime = now;
};

// Track object allocations (call this when creating new objects)
const trackAllocation = (type: string) => {
  if (!PERF_DEBUG) return;
  perfStats.objectAllocations++;
  if (perfStats.objectAllocations % 100 === 0) {
    console.log(`📦 Allocation #${perfStats.objectAllocations}: ${type}`);
  }
};

// ============================================================================
// PERFORMANCE OPTIMIZATION: Pre-allocated reusable objects to avoid GC pressure
// These objects are reused every frame instead of creating new ones
// ============================================================================
const _tempVec3A = new THREE.Vector3();
const _tempVec3B = new THREE.Vector3();
const _tempVec3C = new THREE.Vector3();
const _tempVec3D = new THREE.Vector3();
const _tempVec3E = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _input = new THREE.Vector3();
const _toPlayer = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _cameraOffset = new THREE.Vector3();

// Assets placeholders - In a real app, use useGLTF
const WallMesh: React.FC<{ position: [number, number, number], viewMode: ViewMode }> = ({ position, viewMode }) => {
  // Lightened the wall color for better visibility in dim light
  const color = viewMode === 'HEATMAP' ? '#552222' : (viewMode === 'MINOTAUR_VIEW' ? '#2a2a2a' : '#6b665f'); 
  return (
    <mesh position={position}>
      <boxGeometry args={[TILE_SIZE, WALL_HEIGHT, TILE_SIZE]} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  );
};

const FloorMesh: React.FC<{ width: number, height: number, viewMode: ViewMode }> = ({ width, height, viewMode }) => {
  const centerX = (width * TILE_SIZE) / 2 - (TILE_SIZE / 2);
  const centerZ = (height * TILE_SIZE) / 2 - (TILE_SIZE / 2);
  
  const color = viewMode === 'HEATMAP' ? '#1a1a1a' : '#2a2a2a'; // Slightly lighter floor

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, -0.1, centerZ]} receiveShadow>
      <planeGeometry args={[width * TILE_SIZE, height * TILE_SIZE]} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
  );
};

// GoldPickup - OPTIMIZED: Removed pointLight, uses stronger emissive instead
const GoldPickup: React.FC<{ position: Position }> = ({ position }) => {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.rotation.y += 0.02;
      ref.current.position.y = 1 + Math.sin(state.clock.elapsedTime * 2) * 0.2;
    }
  });

  return (
    <group ref={ref} position={[position.x, 1, position.z]}>
      <mesh castShadow>
        <octahedronGeometry args={[0.5]} />
        <meshStandardMaterial 
          color="#ffd700" 
          emissive="#ffcc00" 
          emissiveIntensity={1.5} 
          metalness={0.9} 
          roughness={0.1} 
        />
      </mesh>
      {/* Glow ring effect instead of pointLight */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.3, 0]}>
        <ringGeometry args={[0.6, 0.9, 16]} />
        <meshBasicMaterial color="#ffd700" transparent opacity={0.3} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

// TorchLight - OPTIMIZED: Static visual torch (no useFrame, no pointLight)
// Reduces GPU texture units and eliminates per-torch animation overhead
const TorchLight: React.FC<{ position: [number, number, number] }> = React.memo(({ position }) => {
  return (
    <group position={position}>
      {/* Torch body */}
      <mesh>
        <cylinderGeometry args={[0.1, 0.15, 1, 6]} />
        <meshStandardMaterial color="#8B4513" />
      </mesh>
      {/* Flame - static emissive glow */}
      <mesh position={[0, 0.6, 0]}>
        <sphereGeometry args={[0.2, 6, 4]} />
        <meshStandardMaterial color="#ff8844" emissive="#ff6600" emissiveIntensity={2} />
      </mesh>
    </group>
  );
});

const PlayerModel: React.FC<{ position: THREE.Vector3 }> = ({ position }) => {
  const groupRef = useRef<THREE.Group>(null);
  const { scene } = useGLTF('/user.glb');
  const prevPosition = useRef(new THREE.Vector3(position.x, position.y, position.z));
  const targetRotation = useRef(Math.PI);
  
  // Clone the scene to allow multiple instances if needed
  const clonedScene = useMemo(() => scene.clone(), [scene]);
  
  useFrame(() => {
    if (!groupRef.current) return;
    
    // Calculate movement direction
    const dx = position.x - prevPosition.current.x;
    const dz = position.z - prevPosition.current.z;
    
    // If moving, update target rotation to face movement direction
    if (Math.abs(dx) > 0.01 || Math.abs(dz) > 0.01) {
      targetRotation.current = Math.atan2(dx, dz);
    }
    
    // Smoothly interpolate to target rotation
    const currentRotation = groupRef.current.rotation.y;
    let rotationDiff = targetRotation.current - currentRotation;
    
    // Handle rotation wrapping
    if (rotationDiff > Math.PI) rotationDiff -= Math.PI * 2;
    if (rotationDiff < -Math.PI) rotationDiff += Math.PI * 2;
    
    groupRef.current.rotation.y += rotationDiff * 0.15; // Smooth rotation
    
    // Update previous position
    prevPosition.current.set(position.x, position.y, position.z);
  });
  
  return (
    <group ref={groupRef} position={[position.x, 1, position.z]}>
      <primitive 
        object={clonedScene} 
        scale={1}
        castShadow
        receiveShadow
      />
    </group>
  );
};

const Minotaur: React.FC<{ position: React.MutableRefObject<THREE.Vector3>, target: THREE.Vector3, speed: number, viewMode: ViewMode }> = ({ position, target, speed, viewMode }) => {
  const groupRef = useRef<THREE.Group>(null);
  const { scene } = useGLTF('/badguy.glb');
  const prevPosition = useRef(new THREE.Vector3(position.current.x, position.current.y, position.current.z));
  const targetRotation = useRef(Math.PI);
  
  // Clone the scene to allow multiple instances if needed
  const clonedScene = useMemo(() => scene.clone(), [scene]);
  
  useFrame(() => {
    if (!groupRef.current) return;
    
    // Update visual position to match the AI-driven position ref every frame
    groupRef.current.position.x = position.current.x;
    groupRef.current.position.y = 1.6;
    groupRef.current.position.z = position.current.z;
    
    // Calculate movement direction
    const dx = position.current.x - prevPosition.current.x;
    const dz = position.current.z - prevPosition.current.z;
    
    // If moving, update target rotation to face movement direction
    if (Math.abs(dx) > 0.01 || Math.abs(dz) > 0.01) {
      targetRotation.current = Math.atan2(dx, dz);
    }
    
    // Smoothly interpolate to target rotation
    const currentRotation = groupRef.current.rotation.y;
    let rotationDiff = targetRotation.current - currentRotation;
    
    // Handle rotation wrapping
    if (rotationDiff > Math.PI) rotationDiff -= Math.PI * 2;
    if (rotationDiff < -Math.PI) rotationDiff += Math.PI * 2;
    
    groupRef.current.rotation.y += rotationDiff * 0.15; // Smooth rotation
    
    // Update previous position
    prevPosition.current.set(position.current.x, position.current.y, position.current.z);
  });
  
  return (
    <group ref={groupRef}>
      {/* 3D Model from badguy.glb - slightly larger than player */}
      <primitive 
        object={clonedScene} 
        scale={2.5}
        castShadow
        receiveShadow
      />
      
      {/* Red glow effect using emissive sphere - NO pointLight to save texture units */}
      <mesh position={[0, 3, 0]}>
        <sphereGeometry args={[0.5, 8, 6]} />
        <meshBasicMaterial color="#ff2200" transparent opacity={0.3} />
      </mesh>
    </group>
  );
};

// Trap Visuals - Medieval Themed Red Danger Zones
const TrapDisplay: React.FC<{ trap: Trap }> = ({ trap }) => {
  const isTriggered = trap.triggered;
  const ref = useRef<THREE.Group>(null);
  
  // Pulsing animation for warning effect
  useFrame((state) => {
    if (ref.current && !isTriggered) {
      ref.current.rotation.y = Math.sin(state.clock.elapsedTime * 2) * 0.1;
    }
  });
  
  return (
    <group ref={ref} position={[trap.position.x, 0.02, trap.position.z]}>
      {/* NO pointLight - use strong emissive materials instead to save GPU texture units */}
      
      {/* Large red danger circle on ground - Medieval warning pattern - BOOSTED emissive to replace pointLight */}
      <mesh rotation={[-Math.PI/2, 0, 0]} position={[0, 0, 0]}>
         <circleGeometry args={[1.4, 32]} />
         <meshStandardMaterial 
           color={isTriggered ? "#ff0000" : "#cc2222"} 
           emissive={isTriggered ? "#ff0000" : "#ff3333"} 
           emissiveIntensity={isTriggered ? 4 : 3}
           metalness={0.2}
           roughness={0.4}
           transparent
           opacity={0.95}
         />
      </mesh>
      
      {/* Outer red warning ring - double circle pattern - BOOSTED emissive */}
      <mesh rotation={[-Math.PI/2, 0, 0]} position={[0, 0.01, 0]}>
         <ringGeometry args={[1.2, 1.5, 32]} />
         <meshStandardMaterial 
           color="#cc0000" 
           emissive="#ff0000" 
           emissiveIntensity={isTriggered ? 4 : 2.5}
           metalness={0.4}
           roughness={0.3}
         />
      </mesh>
      
      {/* Inner danger symbol - X pattern */}
      <group position={[0, 0.02, 0]} rotation={[0, Math.PI/4, 0]}>
        <mesh rotation={[-Math.PI/2, 0, 0]}>
          <boxGeometry args={[1.6, 0.15, 0.08]} />
          <meshStandardMaterial 
            color="#ff0000" 
            emissive="#ff4444" 
            emissiveIntensity={1.5}
            metalness={0.8}
            roughness={0.2}
          />
        </mesh>
        <mesh rotation={[-Math.PI/2, 0, Math.PI/2]}>
          <boxGeometry args={[1.6, 0.15, 0.08]} />
          <meshStandardMaterial 
            color="#ff0000" 
            emissive="#ff4444" 
            emissiveIntensity={1.5}
            metalness={0.8}
            roughness={0.2}
          />
        </mesh>
      </group>
      
      {/* Medieval iron spikes - 4 around the trap */}
      {!isTriggered && (
        <group>
          {[0, Math.PI/2, Math.PI, Math.PI*1.5].map((angle, i) => (
            <group key={i} rotation={[0, angle, 0]} position={[Math.cos(angle) * 0.8, 0, Math.sin(angle) * 0.8]}>
              {/* Spike post */}
              <mesh position={[0, 0.4, 0]}>
                <cylinderGeometry args={[0.08, 0.12, 0.8, 8]} />
                <meshStandardMaterial 
                  color="#2c2c2c" 
                  metalness={0.9}
                  roughness={0.3}
                />
              </mesh>
              {/* Spike top */}
              <mesh position={[0, 0.9, 0]}>
                <coneGeometry args={[0.12, 0.4, 8]} />
                <meshStandardMaterial 
                  color="#1a1a1a" 
                  metalness={0.95}
                  roughness={0.2}
                />
              </mesh>
              {/* Red danger flag */}
              <mesh position={[0, 0.7, 0.08]} rotation={[0, 0, 0.2]}>
                <boxGeometry args={[0.3, 0.2, 0.02]} />
                <meshStandardMaterial 
                  color="#cc0000" 
                  emissive="#ff0000" 
                  emissiveIntensity={0.8}
                  side={THREE.DoubleSide}
                />
              </mesh>
            </group>
          ))}
        </group>
      )}
      
      {/* Center warning crystal - glowing red gem - BOOSTED emissive to replace pointLight */}
      {!isTriggered && (
        <group position={[0, 0.3, 0]}>
          <mesh>
            <octahedronGeometry args={[0.25, 0]} />
            <meshStandardMaterial 
              color="#ff0000" 
              emissive="#ff3333" 
              emissiveIntensity={5}
              metalness={0.3}
              roughness={0.1}
            transparent
            opacity={0.95}
          />
        </mesh>
          {/* Crystal glow effect - NO pointLight, use stronger emissive instead */}
        </group>
      )}
      
      {/* Animated danger particles when triggered */}
      {isTriggered && (
        <group>
          {/* Explosion effect spikes shooting up */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const angle = (i / 8) * Math.PI * 2;
            return (
              <mesh 
                key={i} 
                position={[Math.cos(angle) * 0.4, 1.2, Math.sin(angle) * 0.4]}
                rotation={[0, angle, 0]}
              >
                <coneGeometry args={[0.15, 0.8, 4]} />
                <meshStandardMaterial 
                  color="#1a1a1a" 
                  emissive="#ff0000" 
                  emissiveIntensity={1.5}
                  metalness={0.9}
                  roughness={0.2}
                />
              </mesh>
            );
          })}
        </group>
      )}
    </group>
  );
};

// Main Scene Logic
export const GameScene = ({
  maze,
  level,
  cameraMode,
  viewMode,
  timeOfDay,
  playerPosition,
  setPlayerPosition,
  goldPosition,
  onCollectGold,
  minotaurPos,
  minotaurSpeed,
  onPlayerHit,
  traps,
  onTrapTrigger,
  setLos,
  setMinotaurDist,
  isMoltbotMode = false,
  moltbotMove
}: {
  maze: MazeManager;
  level: number;
  cameraMode: CameraMode;
  viewMode: ViewMode;
  timeOfDay: number;
  playerPosition: React.MutableRefObject<THREE.Vector3>;
  setPlayerPosition: (pos: Position) => void;
  goldPosition: Position | null;
  onCollectGold: () => void;
  minotaurPos: React.MutableRefObject<THREE.Vector3>;
  minotaurSpeed: number;
  onPlayerHit: () => void;
  traps: Trap[];
  onTrapTrigger: (id: string) => void;
  setLos: (v: boolean) => void;
  setMinotaurDist: (d: number) => void;
  isMoltbotMode?: boolean;
  moltbotMove?: React.MutableRefObject<{ x: number; z: number }>;
}) => {
  // ========== RENDER TRACKING ==========
  const renderCount = useRef(0);
  renderCount.current++;
  if (PERF_DEBUG && renderCount.current % 100 === 0) {
    console.log(`🔄 GameLogic component rendered ${renderCount.current} times`);
  }
  
  const { camera } = useThree();
  const keys = useRef<{ [key: string]: boolean }>({});
  
  // Audio Timers
  const lastStepTime = useRef(0);
  const lastGrowlTime = useRef(0);
  
  // Mouse rotation for first-person
  const rotation = useRef({ yaw: 0, pitch: 0 });
  
  // Performance: Throttled state updates for non-critical data (reduces React re-renders)
  const lastLosUpdate = useRef(0);
  const lastDistUpdate = useRef(0);
  const cachedLos = useRef(false);
  const cachedDist = useRef(0);
  
  // Minotaur A* Pathfinding Cache
  const minotaurPath = useRef<GridPos[]>([]);
  const minotaurPathTarget = useRef<string>('');
  const lastPathCalcTime = useRef(0);
  const PATH_RECALC_INTERVAL = 500; // Recalculate path every 500ms
  
  // Performance: Pre-allocate nextPos to avoid cloning every frame
  const nextPosRef = useRef(new THREE.Vector3());
  
  // Lighting calculations
  // All levels have consistent visibility - difficulty scales through traps/speed only
  // Level 1: brightest, Level 2+: slightly dimmer but still fully visible
  // Level 1 is bright, levels 2+ are darker
  const brightnessScale = level === 1 ? 2.5 : 1.2;

  // Base ambient and directional lighting - always high enough for visibility
  const sunIntensity = Math.max(0.5, Math.sin((timeOfDay - 6) * Math.PI / 12) * 1.5) * brightnessScale;
  const moonIntensity = Math.max(0.6, Math.cos((timeOfDay - 18) * Math.PI / 12) * 0.8) * brightnessScale;
  
  // Hemisphere light provides a base "fill" so walls are never pitch black
  const hemiIntensity = 0.8 * brightnessScale; 
  
  // Torch settings - always bright enough to see characters
  const torchIntensity = 4.0 * brightnessScale;
  const torchDistance = 30 * brightnessScale;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { keys.current[e.code] = true; };
    const handleKeyUp = (e: KeyboardEvent) => { keys.current[e.code] = false; };
    
    const handleMouseMove = (e: MouseEvent) => {
      if (cameraMode === 'FIRST_PERSON') {
        // 4x mouse sensitivity for better first-person control (doubled from 2x)
        rotation.current.yaw -= e.movementX * 0.008;
        rotation.current.pitch -= e.movementY * 0.008;
        rotation.current.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, rotation.current.pitch));
      }
    };
    
    const handleClick = () => {
      if (cameraMode === 'FIRST_PERSON') {
        document.body.requestPointerLock();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('click', handleClick);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('click', handleClick);
    };
  }, [cameraMode]);

  // Minotaur collision check - defined outside useFrame to avoid recreation
  const checkMinoCollision = useCallback((pos: THREE.Vector3) => {
    if (!maze) return false;
    const gridPos = maze.getGridPosition(pos.x, pos.z);
    for (let x = gridPos.x - 1; x <= gridPos.x + 1; x++) {
      for (let y = gridPos.y - 1; y <= gridPos.y + 1; y++) {
        if (maze.isWallAt(x, y)) {
          const wallWorld = maze.getWorldPosition(x, y);
          const minX = wallWorld.x - TILE_SIZE / 2 - MINOTAUR_RADIUS;
          const maxX = wallWorld.x + TILE_SIZE / 2 + MINOTAUR_RADIUS;
          const minZ = wallWorld.z - TILE_SIZE / 2 - MINOTAUR_RADIUS;
          const maxZ = wallWorld.z + TILE_SIZE / 2 + MINOTAUR_RADIUS;
          if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
            return true;
          }
        }
      }
    }
    return false;
  }, [maze]);

  useFrame((state, delta) => {
    // ========== PERFORMANCE TRACKING START ==========
    const frameStart = performance.now();
    perfStats.frameCount++;
    perfStats.deltaTimes.push(delta);
    
    // Log delta spikes immediately
    if (PERF_DEBUG && delta > 0.05) {
      console.warn(`🔴 FRAME SPIKE: delta=${(delta * 1000).toFixed(1)}ms (>${(0.05 * 1000)}ms threshold)`);
    }
    // ========== PERFORMANCE TRACKING END ==========
    
    if (!maze) return;
    const now = state.clock.elapsedTime;

    // --- Player Movement ---
    const speed = PLAYER_SPEED * delta;
    // Reuse nextPosRef instead of cloning
    const nextPos = nextPosRef.current;
    nextPos.copy(playerPosition.current);
    let moved = false;

    // Input vector - REUSE vector
    _input.set(0, 0, 0);
    
    if (isMoltbotMode && moltbotMove) {
      // MOLTBOT MODE: Use AI-provided movement direction
      const move = moltbotMove.current;
      if (Math.abs(move.x) > 0.01 || Math.abs(move.z) > 0.01) {
        // Apply movement in world space (x = east/west, z = north/south)
        _input.set(move.x, 0, move.z);
        _input.normalize().multiplyScalar(speed);
        nextPos.add(_input);
        moved = true;
      }
    } else {
      // MANUAL MODE: Use keyboard input
      // Camera Direction extraction (flat on Y) - REUSE vectors
      _forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
      _forward.y = 0;
      _forward.normalize();
      _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _right.y = 0;
      _right.normalize();

      // Input vector (supports both WASD and Arrow keys)
      if (keys.current['KeyW'] || keys.current['ArrowUp']) _input.add(_forward);
      if (keys.current['KeyS'] || keys.current['ArrowDown']) _input.sub(_forward);
      if (keys.current['KeyA'] || keys.current['ArrowLeft']) _input.sub(_right);
      if (keys.current['KeyD'] || keys.current['ArrowRight']) _input.add(_right);

      if (_input.lengthSq() > 0) {
        _input.normalize().multiplyScalar(speed);
        nextPos.add(_input);
        moved = true;
      }
    }

    // Footstep Audio
    if (moved) {
      if (now - lastStepTime.current > 0.45) {
        audioManager.playFootstep(true);
        lastStepTime.current = now;
      }
    }

    // ========== SECTION: Player Collision ==========
    const collisionStart = performance.now();
    
    // Collision Detection (Circle vs AABB Walls) - inline to avoid function call overhead
    const gridPos = maze.getGridPosition(nextPos.x, nextPos.z);
    let wallChecks = 0;
    for (let x = gridPos.x - 1; x <= gridPos.x + 1; x++) {
      for (let y = gridPos.y - 1; y <= gridPos.y + 1; y++) {
        wallChecks++;
        if (maze.isWallAt(x, y)) {
          const wallWorld = maze.getWorldPosition(x, y);
          const minX = wallWorld.x - TILE_SIZE / 2;
          const maxX = wallWorld.x + TILE_SIZE / 2;
          const minZ = wallWorld.z - TILE_SIZE / 2;
          const maxZ = wallWorld.z + TILE_SIZE / 2;

          const closestX = Math.max(minX, Math.min(nextPos.x, maxX));
          const closestZ = Math.max(minZ, Math.min(nextPos.z, maxZ));

          const distanceX = nextPos.x - closestX;
          const distanceZ = nextPos.z - closestZ;
          const distanceSq = distanceX * distanceX + distanceZ * distanceZ;

          if (distanceSq < PLAYER_RADIUS * PLAYER_RADIUS) {
            const dist = Math.sqrt(distanceSq);
            const overlap = PLAYER_RADIUS - dist;
            if (dist > 0) {
              nextPos.x += (distanceX / dist) * overlap;
              nextPos.z += (distanceZ / dist) * overlap;
            }
          }
        }
      }
    }
    perfStats.collisionChecks += wallChecks;
    const collisionTime = performance.now() - collisionStart;
    if (PERF_DEBUG && collisionTime > 2) {
      console.log(`⚠️ Slow collision: ${collisionTime.toFixed(2)}ms (${wallChecks} checks)`);
    }

    playerPosition.current.copy(nextPos);

    // ========== SECTION: State Updates ==========
    const stateStart = performance.now();
    
    // Update position state for minimap - only when actually moved
    if (moved) {
      perfStats.stateUpdateCount++;
      setPlayerPosition({ x: nextPos.x, y: nextPos.y, z: nextPos.z });
      trackAllocation('Position object for setPlayerPosition');
    }
    
    const stateTime = performance.now() - stateStart;
    if (PERF_DEBUG && stateTime > 1) {
      console.log(`⚠️ Slow state update: ${stateTime.toFixed(2)}ms`);
    }

    // --- Gold Collection ---
    // Hitbox radius = TILE_SIZE/2 = 2.0 (covers full tile width)
    // Visual size unchanged at 0.5 radius
    if (goldPosition) {
      const dx = nextPos.x - goldPosition.x;
      const dz = nextPos.z - goldPosition.z;
      if (dx * dx + dz * dz < 4.0) { // radius² = 2² = 4 (full tile width)
        onCollectGold();
      }
    }

    // --- Traps ---
    for (let i = 0; i < traps.length; i++) {
      const trap = traps[i];
      if (!trap.triggered) {
        const dx = nextPos.x - trap.position.x;
        const dz = nextPos.z - trap.position.z;
        if (dx * dx + dz * dz < 1.0) { // Avoid sqrt for performance
          onTrapTrigger(trap.id);
        }
      }
    }

    // ========== SECTION: Minotaur AI with A* Pathfinding ==========
    const minoStart = performance.now();
    
    // --- Minotaur AI (A* Pathfinding) ---
    const minoPos = minotaurPos.current;
    // Reuse _toPlayer vector
    _toPlayer.subVectors(playerPosition.current, minoPos);
    const distToPlayer = _toPlayer.length();

    // Growl Audio
    if (now - lastGrowlTime.current > 5 + Math.random() * 10) {
      audioManager.playGrowl(distToPlayer);
      lastGrowlTime.current = now;
    }

    // LOS check - REUSE vectors, avoid Raycaster creation
    let hasLOS = true;
    const steps = Math.ceil(distToPlayer / (TILE_SIZE / 2));
    _tempVec3A.copy(_toPlayer).normalize();
    for (let i = 1; i < steps; i++) {
      _tempVec3B.copy(minoPos).addScaledVector(_tempVec3A, i * (TILE_SIZE / 2));
      const gp = maze.getGridPosition(_tempVec3B.x, _tempVec3B.z);
      if (maze.isWallAt(gp.x, gp.y)) {
        hasLOS = false;
        break;
      }
    }

    // THROTTLED state updates - only every 200ms to reduce React re-renders
    if (now - lastLosUpdate.current > 0.2) {
      if (cachedLos.current !== hasLOS) {
        perfStats.stateUpdateCount++;
        setLos(hasLOS);
        cachedLos.current = hasLOS;
      }
      lastLosUpdate.current = now;
    }
    
    if (now - lastDistUpdate.current > 0.15) {
      if (Math.abs(cachedDist.current - distToPlayer) > 0.5) { // Only update if significant change
        perfStats.stateUpdateCount++;
        setMinotaurDist(distToPlayer);
        cachedDist.current = distToPlayer;
      }
      lastDistUpdate.current = now;
    }

    // Movement and Combat Logic
    if (distToPlayer > MINOTAUR_KILL_DISTANCE) {
      // Outside attack range - pursue player using A* pathfinding
      
      // Convert positions to grid coordinates
      const minoGridPos = maze.getGridPosition(minoPos.x, minoPos.z);
      const playerGridPos = maze.getGridPosition(playerPosition.current.x, playerPosition.current.z);
      const playerTargetKey = `${playerGridPos.x},${playerGridPos.y}`;
      const nowMs = performance.now();
      
      // Recalculate path if target changed or enough time passed
      if (minotaurPathTarget.current !== playerTargetKey || 
          nowMs - lastPathCalcTime.current > PATH_RECALC_INTERVAL ||
          minotaurPath.current.length === 0) {
        
        // Convert maze to pathfinding grid format
        const grid = mazeToGrid(maze);
        
        // Calculate A* path from Minotaur to player
        const newPath = astar(
          grid,
          { x: minoGridPos.x, y: minoGridPos.y },
          { x: playerGridPos.x, y: playerGridPos.y }
        );
        
        minotaurPath.current = newPath;
        minotaurPathTarget.current = playerTargetKey;
        lastPathCalcTime.current = nowMs;
      }
      
      // Follow the path
      if (minotaurPath.current.length >= 2) {
        // Find current position in path and get next waypoint
        let nextWaypoint: GridPos | null = null;
        
        for (let i = 0; i < minotaurPath.current.length - 1; i++) {
          const pathNode = minotaurPath.current[i];
          const distToNode = Math.abs(pathNode.x - minoGridPos.x) + Math.abs(pathNode.y - minoGridPos.y);
          
          if (distToNode <= 1) {
            // We're at or near this node, target the next one
            nextWaypoint = minotaurPath.current[i + 1];
            break;
          }
        }
        
        // If no waypoint found, use the first path step
        if (!nextWaypoint && minotaurPath.current.length > 1) {
          nextWaypoint = minotaurPath.current[1];
        }
        
        if (nextWaypoint) {
          // Convert grid waypoint to world position
          const waypointWorld = maze.getWorldPosition(nextWaypoint.x, nextWaypoint.y);
          
          // Calculate direction to waypoint
          _tempVec3A.set(waypointWorld.x - minoPos.x, 0, waypointWorld.z - minoPos.z);
          const distToWaypoint = _tempVec3A.length();
          
          if (distToWaypoint > 0.1) {
            _tempVec3A.normalize();
            _moveVec.copy(_tempVec3A).multiplyScalar(minotaurSpeed * delta);
            
            // Try direct move
            _tempVec3C.copy(minoPos).add(_moveVec);
            
            if (!checkMinoCollision(_tempVec3C)) {
              minotaurPos.current.copy(_tempVec3C);
            } else {
              // Fallback: Try moving X only
              _tempVec3D.set(minoPos.x + _moveVec.x, minoPos.y, minoPos.z);
              if (!checkMinoCollision(_tempVec3D)) {
                minotaurPos.current.copy(_tempVec3D);
              } else {
                // Try moving Z only
                _tempVec3E.set(minoPos.x, minoPos.y, minoPos.z + _moveVec.z);
                if (!checkMinoCollision(_tempVec3E)) {
                  minotaurPos.current.copy(_tempVec3E);
                }
              }
            }
          }
        }
      } else {
        // No path found or too short - fall back to direct pursuit
        _moveVec.copy(_toPlayer).normalize().multiplyScalar(minotaurSpeed * delta);
        _tempVec3C.copy(minoPos).add(_moveVec);
        
        if (!checkMinoCollision(_tempVec3C)) {
          minotaurPos.current.copy(_tempVec3C);
        } else {
          _tempVec3D.set(minoPos.x + _moveVec.x, minoPos.y, minoPos.z);
          if (!checkMinoCollision(_tempVec3D)) {
            minotaurPos.current.copy(_tempVec3D);
          } else {
            _tempVec3E.set(minoPos.x, minoPos.y, minoPos.z + _moveVec.z);
            if (!checkMinoCollision(_tempVec3E)) {
              minotaurPos.current.copy(_tempVec3E);
            }
          }
        }
      }
    } else {
      // Within contact range - ATTACK!
      onPlayerHit();
    }
    
    const minoTime = performance.now() - minoStart;
    if (PERF_DEBUG && minoTime > 2) {
      console.log(`⚠️ Slow Minotaur AI: ${minoTime.toFixed(2)}ms (${steps} LOS steps)`);
    }

    // --- Camera Updates ---
    if (cameraMode === 'FIRST_PERSON') {
      camera.position.set(nextPos.x, 1.7, nextPos.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = rotation.current.yaw;
      camera.rotation.x = rotation.current.pitch;
    } else if (cameraMode === 'THIRD_PERSON') {
      _cameraOffset.set(0, 5, 5);
      _tempVec3A.copy(nextPos).add(_cameraOffset);
      camera.position.lerp(_tempVec3A, 0.1);
      camera.lookAt(nextPos);
    } else if (cameraMode === 'TOP_DOWN') {
      camera.position.set(nextPos.x, 20, nextPos.z);
      camera.lookAt(nextPos);
    }
    
    // ========== FRAME END TIMING ==========
    const frameTime = performance.now() - frameStart;
    perfStats.frameTimes.push(frameTime);
    
    if (PERF_DEBUG && frameTime > 10) {
      console.warn(`🔴 SLOW FRAME: ${frameTime.toFixed(2)}ms total`);
    }
    
    // Log periodic stats
    logPerfStats();
  });

  return (
    <>
      {/* Lighting adjusted for visibility - Always bright enough to see all characters */}
      <ambientLight intensity={0.6 * brightnessScale} />
      <hemisphereLight args={['#888', '#333', hemiIntensity]} />
      
      {/* Directional light - NO castShadow to reduce GPU texture unit usage */}
      <directionalLight 
        position={[50, 50, 20]} 
        intensity={sunIntensity} 
      />
      {/* Player Torch - Single optimized light source (reduced from 2 to 1 to save texture units) */}
      <pointLight 
        position={[playerPosition.current.x, 3.5, playerPosition.current.z]} 
        intensity={torchIntensity * 1.3} 
        distance={torchDistance * 1.2} 
        decay={2} 
        color="#ffe0aa" 
      />

      {/* Fog - Extended distance to ensure characters remain visible at all times */}
      <fog attach="fog" args={[viewMode === 'HEATMAP' ? '#000' : '#1a1a1a', 10, 80]} />
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />

      {/* Maze Geometry */}
      <group>
        <FloorMesh width={maze.width} height={maze.height} viewMode={viewMode} />
        {maze.grid.map(row => row.map(cell => {
           if (cell.isWall) {
               const pos = maze.getWorldPosition(cell.x, cell.y);
               return <WallMesh key={`${cell.x}-${cell.y}`} position={[pos.x, WALL_HEIGHT/2, pos.z]} viewMode={viewMode} />;
           }
           return null;
        }))}
      </group>

      {/* Torches around the map - OPTIMIZED: Wider spacing, no pointLights */}
      {useMemo(() => {
        const torches: JSX.Element[] = [];
        const spacing = 12; // Wider spacing to reduce geometry count
        
        // Only place torches at corners and key positions
        // Top and bottom walls
        for (let x = 0; x < maze.width; x += spacing) {
          const topPos = maze.getWorldPosition(x, 0);
          const bottomPos = maze.getWorldPosition(x, maze.height - 1);
          torches.push(<TorchLight key={`torch-top-${x}`} position={[topPos.x, 2, topPos.z + TILE_SIZE/2]} />);
          torches.push(<TorchLight key={`torch-bottom-${x}`} position={[bottomPos.x, 2, bottomPos.z - TILE_SIZE/2]} />);
        }
        
        // Left and right walls
        for (let y = 0; y < maze.height; y += spacing) {
          const leftPos = maze.getWorldPosition(0, y);
          const rightPos = maze.getWorldPosition(maze.width - 1, y);
          torches.push(<TorchLight key={`torch-left-${y}`} position={[leftPos.x + TILE_SIZE/2, 2, leftPos.z]} />);
          torches.push(<TorchLight key={`torch-right-${y}`} position={[rightPos.x - TILE_SIZE/2, 2, rightPos.z]} />);
        }
        
        return torches;
      }, [maze])}

      {/* Entities */}
      {goldPosition && <GoldPickup position={goldPosition} />}
      <Minotaur position={minotaurPos} target={playerPosition.current} speed={minotaurSpeed} viewMode={viewMode} />
      {traps.map(t => <TrapDisplay key={t.id} trap={t} />)}

      {/* Player Model (Hidden in First Person) */}
      {cameraMode !== 'FIRST_PERSON' && (
          <PlayerModel position={playerPosition.current} />
      )}
    </>
  );
};

// Preload the GLB models for better performance
useGLTF.preload('/user.glb');
useGLTF.preload('/badguy.glb');
