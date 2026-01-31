import React, { useState, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Dashboard } from './components/Dashboard';
import { GameScene } from './components/GameScene';
import { Minimap } from './components/Minimap';
import { LandingPage } from './components/LandingPage';
import { MazeManager } from './components/MazeGenerator';
import { INITIAL_MAZE_SIZE, EXPANSION_SIZE, TILE_SIZE, GOLD_GOAL_PER_LEVEL, MINOTAUR_BASE_SPEED, MINOTAUR_SPEED_INC_PER_LEVEL, MINOTAUR_BASE_ATTACK_CD, MINOTAUR_MIN_ATTACK_CD, TRAP_TYPES, MAX_LEVELS } from './constants';
import { PlayerStats, MinotaurState, CameraMode, ViewMode, Position, LeaderboardEntry, Trap, GameConfig } from './types';
import { audioManager } from './components/AudioManager';
import * as THREE from 'three';
import { createThirdwebClient } from "thirdweb";
import { ConnectButton, useActiveAccount } from "thirdweb/react";
import { createWallet } from "thirdweb/wallets";
import { leaderboardAPI, formatWalletAddress } from './lib/supabase';
import { AIDecisionManager, type MinotaurDecision } from './lib/aiMinotaur';
import { getSensingRadius, multiplierToDisplayPercent } from './lib/moltbot-config';
import { MoltbotPlaySetup, type MoltbotStrategy } from './components/MoltbotPlaySetup';
import { calculateMove, getActionEmoji } from './lib/autonomousNavigation';

// Simple ID gen
const genId = () => Math.random().toString(36).substr(2, 9);

// Thirdweb client setup
const client = createThirdwebClient({
  clientId: import.meta.env.VITE_THIRDWEB_CLIENT_ID || "",
});

// Supported wallets
const wallets = [
  createWallet("io.metamask"),
  createWallet("com.coinbase.wallet"),
  createWallet("me.rainbow"),
  createWallet("io.rabby"),
  createWallet("app.phantom"),
  createWallet("io.zerion.wallet"),
];

export default function App() {
  // Screens: LANDING, START (wallet connect), PLAYING, GAME_OVER
  const [gameState, setGameState] = useState<'LANDING' | 'START' | 'PLAYING' | 'GAME_OVER'>('LANDING');
  
  // Thirdweb wallet connection
  const account = useActiveAccount();
  
  // Game Config (no longer need manual inputs)
  const [config, setConfig] = useState<GameConfig>({ playerName: '', walletAddress: '' });

  // Game Logic State
  const [maze, setMaze] = useState<MazeManager | null>(null);
  const [level, setLevel] = useState(1);
  const [goldLevel, setGoldLevel] = useState(0);
  const [goldTotal, setGoldTotal] = useState(0);
  const [health, setHealth] = useState(3);
  const [startTime, setStartTime] = useState(0);
  const [elapsedTime, setElapsedTime] = useState(0);
  
  // Entity State for React (updates less frequently)
  const playerPosRef = useRef(new THREE.Vector3(TILE_SIZE * 1.5, 1, TILE_SIZE * 1.5));
  const minotaurPosRef = useRef(new THREE.Vector3(TILE_SIZE * 10, 1, TILE_SIZE * 10)); // Far spawn
  const [playerPosState, setPlayerPosState] = useState<Position>({ x: 0, y: 0, z: 0 });
  const [goldPosition, setGoldPosition] = useState<Position | null>(null);
  
  // Minotaur Meta
  const [los, setLos] = useState(false);
  const [minotaurDist, setMinotaurDist] = useState(100);
  const [lastHitTime, setLastHitTime] = useState(0);
  const [currentMinotaurSpeed, setCurrentMinotaurSpeed] = useState(MINOTAUR_BASE_SPEED);
  
  // Gold collection lock to prevent double-counting
  const isCollectingGold = useRef(false);
  
  const aiMinotaurManager = useRef(new AIDecisionManager(6000)); 
  const [aiMinotaurDecision, setAiMinotaurDecision] = useState<MinotaurDecision | null>(null);
  const [displayedDecision, setDisplayedDecision] = useState<MinotaurDecision | null>(null); // For smooth transitions
  const [minotaurTaunt, setMinotaurTaunt] = useState<string>('');
  const [showTaunt, setShowTaunt] = useState(false); // Controls taunt visibility with animation
  const [aiActiveStatus, setAiActiveStatus] = useState<'active' | 'thinking' | 'error'>('active');
  const [showMoltbotPanel, setShowMoltbotPanel] = useState(true); // Toggle for decision panel
  const [sensingRadius, setSensingRadius] = useState(15); // Minotaur sensing radius
  const previousBehavior = useRef<string | null>(null); // Track previous behavior for taunt triggers

  // Moltbot Mode (autonomous navigation with pre-defined strategy)
  const [isMoltbotMode, setIsMoltbotMode] = useState(false); // Spectator mode flag
  const [showMoltbotSetup, setShowMoltbotSetup] = useState(false);
  const [pendingMoltbotSetup, setPendingMoltbotSetup] = useState(false); // Track if user wants moltbot after wallet connect
  const [moltbotStrategy, setMoltbotStrategy] = useState<MoltbotStrategy | null>(null);
  const [moltbotReasoning, setMoltbotReasoning] = useState('');
  const [moltbotAction, setMoltbotAction] = useState<string>('');
  const moltbotMoveRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 }); // Current move direction
  
  // User keyboard override in Moltbot mode
  const [overridesRemaining, setOverridesRemaining] = useState(3); // 3 overrides per game
  const [overrideActive, setOverrideActive] = useState(false);
  const [overrideTimeLeft, setOverrideTimeLeft] = useState(0);
  const userCommandRef = useRef<{ x: number; z: number } | null>(null); // User override direction
  const overrideTimerRef = useRef<NodeJS.Timeout | null>(null);
  const OVERRIDE_DURATION_MS = 5000; // 5 seconds per override

  // Traps
  const [traps, setTraps] = useState<Trap[]>([]);

  // UI State
  const [cameraMode, setCameraMode] = useState<CameraMode>('THIRD_PERSON');
  const [viewMode, setViewMode] = useState<ViewMode>('DEFAULT');
  const [timeOfDay, setTimeOfDay] = useState(20); // 8 PM default

  // Leaderboard
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);
  const [isNewHighScore, setIsNewHighScore] = useState(false);
  const [leaderboardMode, setLeaderboardMode] = useState<'player' | 'moltbot'>('player');
  
  // Level transition animation
  const [isLevelTransition, setIsLevelTransition] = useState(false);

  // Load leaderboard from Supabase on mount
  useEffect(() => {
    loadLeaderboard();
  }, []);

  // Show Moltbot setup when wallet connects (if user clicked "Bring Your Moltbot" before connecting)
  useEffect(() => {
    if (account?.address && pendingMoltbotSetup && gameState === 'START') {
      // Wallet just connected and user wanted moltbot setup
      setPendingMoltbotSetup(false);
      setShowMoltbotSetup(true);
    }
  }, [account?.address, pendingMoltbotSetup, gameState]);

  // Handle "Bring Your Moltbot" click - requires wallet connection first
  const handleBringMoltbot = () => {
    if (account?.address) {
      // Wallet already connected - show moltbot setup directly
      setShowMoltbotSetup(true);
    } else {
      // Wallet not connected - go to START screen and mark pending
      setPendingMoltbotSetup(true);
      setGameState('START');
    }
  };

  // Start keyboard override in Moltbot mode (WASD/Arrow keys)
  const startOverride = () => {
    if (overridesRemaining <= 0 || overrideActive || gameState !== 'PLAYING' || !isMoltbotMode) return;
    
    // Use one override
    setOverridesRemaining(prev => prev - 1);
    setOverrideActive(true);
    setOverrideTimeLeft(OVERRIDE_DURATION_MS);
    
    // Start countdown timer
    const startTime = Date.now();
    const updateTimer = () => {
      const elapsed = Date.now() - startTime;
      const remaining = OVERRIDE_DURATION_MS - elapsed;
      
      if (remaining <= 0) {
        // Override expired
        setOverrideActive(false);
        setOverrideTimeLeft(0);
        userCommandRef.current = null;
        if (overrideTimerRef.current) {
          clearInterval(overrideTimerRef.current);
          overrideTimerRef.current = null;
        }
      } else {
        setOverrideTimeLeft(remaining);
      }
    };
    
    // Update every 100ms
    overrideTimerRef.current = setInterval(updateTimer, 100);
  };
  
  // Handle keyboard input for override
  useEffect(() => {
    if (gameState !== 'PLAYING' || !isMoltbotMode) return;
    
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check if override can be started (pressing any movement key)
      const movementKeys = ['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
      
      if (!movementKeys.includes(e.key)) return;
      
      // Start override if not already active and we have overrides left
      if (!overrideActive && overridesRemaining > 0) {
        startOverride();
      }
      
      // If override is active, set direction
      if (overrideActive) {
        let dir: { x: number; z: number } | null = null;
        
        switch (e.key) {
          case 'w':
          case 'ArrowUp':
            dir = { x: 0, z: -1 };
            break;
          case 's':
          case 'ArrowDown':
            dir = { x: 0, z: 1 };
            break;
          case 'a':
          case 'ArrowLeft':
            dir = { x: -1, z: 0 };
            break;
          case 'd':
          case 'ArrowRight':
            dir = { x: 1, z: 0 };
            break;
        }
        
        if (dir) {
          userCommandRef.current = dir;
          moltbotMoveRef.current = dir;
        }
      }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
      // When key is released during override, stop movement
      const movementKeys = ['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
      if (movementKeys.includes(e.key) && overrideActive) {
        userCommandRef.current = { x: 0, z: 0 };
        moltbotMoveRef.current = { x: 0, z: 0 };
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gameState, isMoltbotMode, overrideActive, overridesRemaining]);

  const loadLeaderboard = async (mode: 'player' | 'moltbot' = 'player') => {
    setLoadingLeaderboard(true);
    try {
      const data = await leaderboardAPI.getTopLeaderboard(mode);
      setLeaderboard(data);
    } catch (error) {
      console.error(`Failed to load ${mode} leaderboard from Supabase:`, error);
      // Show empty leaderboard if Supabase fails (no localStorage fallback)
      setLeaderboard([]);
    } finally {
      setLoadingLeaderboard(false);
    }
  };

  // --- Initialization ---
  const startGame = async (moltbotMode = false) => {
    if (!account?.address) return alert("Please connect your wallet first.");
    
    // Init Audio
    await audioManager.ensureContext();

    const initialMaze = new MazeManager(INITIAL_MAZE_SIZE, INITIAL_MAZE_SIZE);
    setMaze(initialMaze);
    
    // Reset Stats
    setLevel(1);
    setGoldLevel(0);
    setGoldTotal(0);
    setHealth(3);
    setElapsedTime(0);
    setStartTime(Date.now());
    setCurrentMinotaurSpeed(MINOTAUR_BASE_SPEED);
    
    // Reset AI Minotaur
    aiMinotaurManager.current.reset();
    setAiMinotaurDecision(null);
    setMinotaurTaunt('');
    
    // Set Moltbot mode
    setIsMoltbotMode(moltbotMode);
    if (moltbotMode) {
      moltbotMoveRef.current = { x: 0, z: 0 };
      setMoltbotReasoning('');
      setMoltbotAction('');
      // Reset override system
      setOverridesRemaining(3);
      setOverrideActive(false);
      setOverrideTimeLeft(0);
      userCommandRef.current = null;
      if (overrideTimerRef.current) {
        clearInterval(overrideTimerRef.current);
        overrideTimerRef.current = null;
      }
    }
    
    // Reset Positions
    const startPos = initialMaze.getWorldPosition(1, 1);
    playerPosRef.current.set(startPos.x, 1, startPos.z);
    
    // Spawn Minotaur far away (using safe spawn logic)
    spawnMinotaur(initialMaze, startPos);

    spawnGold(initialMaze);
    spawnTraps(initialMaze, 1);
    
    setGameState('PLAYING');
  };

  // Start game with Moltbot in control (accepts strategy from setup)
  const startMoltbotGame = async (strategy: MoltbotStrategy) => {
    setShowMoltbotSetup(false);
    setMoltbotStrategy(strategy);
    await startGame(true);
  };

  const spawnGold = (currentMaze: MazeManager) => {
    // CRITICAL: Safety constraints for gold spawning - NEVER spawn on/near traps
    const MIN_TRAP_DISTANCE = 5; // Minimum 5 units from any trap (trap radius 1.5 + buffer)
    const ABSOLUTE_MIN_TRAP_DISTANCE = 2.5; // Absolute minimum to prevent any visual overlap
    const MIN_PLAYER_DISTANCE = 4; // Minimum 4 units from player (avoid instant collection)
    const TRAP_DENSITY_RADIUS = 8; // Check trap density within 8 units
    const MAX_TRAPS_IN_RADIUS = 3; // Maximum 3 traps within radius (avoid trap-heavy zones)
    
    let attempts = 0;
    let validPosition = false;
    let cell = currentMaze.getEmptyCell();
    let pos = currentMaze.getWorldPosition(cell.x, cell.y);
    
    // Find a safe, fair position for gold - NEVER on or near traps
    while (!validPosition && attempts < 200) {
      cell = currentMaze.getEmptyCell();
      pos = currentMaze.getWorldPosition(cell.x, cell.y);
      
      // Check 1: Must be on walkable tile (getEmptyCell ensures this)
      // Check 2: Not in wall (getEmptyCell ensures this)
      
      // Check 3: CRITICAL - Distance from ALL traps - ensure gold is NEVER on/near any trap
      let tooCloseToTraps = false;
      let hasAbsoluteOverlap = false;
      
      for (const trap of traps) {
        const dx = trap.position.x - pos.x;
        const dz = trap.position.z - pos.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        
        // Absolute minimum check - prevents any visual overlap
        if (dist < ABSOLUTE_MIN_TRAP_DISTANCE) {
          hasAbsoluteOverlap = true;
          break;
        }
        
        // Preferred distance check
        if (dist < MIN_TRAP_DISTANCE) {
          tooCloseToTraps = true;
          break;
        }
      }
      
      // REJECT immediately if there's any overlap or close proximity
      if (hasAbsoluteOverlap || tooCloseToTraps) {
        attempts++;
        continue;
      }
      
      // Check 4: Distance from player - avoid instant collection
      const playerDist = Math.sqrt(
        Math.pow(pos.x - playerPosRef.current.x, 2) + 
        Math.pow(pos.z - playerPosRef.current.z, 2)
      );
      
      // Check 5: Trap density - avoid spawning in trap-heavy areas
      const trapsInRadius = traps.filter(trap => {
        const dx = trap.position.x - pos.x;
        const dz = trap.position.z - pos.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        return dist < TRAP_DENSITY_RADIUS;
      }).length;
      
      // Position is valid ONLY if ALL checks pass
      if (playerDist >= MIN_PLAYER_DISTANCE &&
          trapsInRadius <= MAX_TRAPS_IN_RADIUS) {
        validPosition = true;
      }
      
      attempts++;
    }
    
    // Final safety check before spawning
    if (!validPosition) {
      console.warn('Could not find perfect gold position after 200 attempts, using last valid position');
    }
    
    setGoldPosition({ x: pos.x, y: 1, z: pos.z });
  };

  /**
   * Spawn Minotaur at a valid position far from player
   * Uses same logic as trap spawning to ensure it's not in a wall
   */
  const spawnMinotaur = (currentMaze: MazeManager, playerStart: { x: number; z: number }) => {
    const MIN_PLAYER_DISTANCE = 15; // Minimum 15 units from player at spawn
    const PREFERRED_PLAYER_DISTANCE = 25; // Preferred distance for fair gameplay
    
    let attempts = 0;
    let bestPosition = { x: 0, y: 1, z: 0 };
    let bestDistance = 0;
    
    // Try to find the best spawn position (farthest from player, not in wall)
    while (attempts < 100) {
      const cell = currentMaze.getEmptyCell();
      const pos = currentMaze.getWorldPosition(cell.x, cell.y);
      
      // Verify it's not in a wall (double-check)
      if (currentMaze.isWallAt(cell.x, cell.y)) {
        attempts++;
        continue;
      }
      
      // Calculate distance from player
      const dx = pos.x - playerStart.x;
      const dz = pos.z - playerStart.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      
      // Track the best (farthest) valid position
      if (dist > bestDistance && dist >= MIN_PLAYER_DISTANCE) {
        bestDistance = dist;
        bestPosition = { x: pos.x, y: 1, z: pos.z };
        
        // If we found a position at preferred distance, use it
        if (dist >= PREFERRED_PLAYER_DISTANCE) {
          break;
        }
      }
      
      attempts++;
    }
    
    // If no valid position found, try corners of the maze (fallback)
    if (bestDistance < MIN_PLAYER_DISTANCE) {
      const cornerCells = [
        { x: currentMaze.width - 2, y: currentMaze.height - 2 },
        { x: 1, y: currentMaze.height - 2 },
        { x: currentMaze.width - 2, y: 1 },
      ];
      
      for (const corner of cornerCells) {
        if (!currentMaze.isWallAt(corner.x, corner.y)) {
          const pos = currentMaze.getWorldPosition(corner.x, corner.y);
          const dx = pos.x - playerStart.x;
          const dz = pos.z - playerStart.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          
          if (dist > bestDistance) {
            bestDistance = dist;
            bestPosition = { x: pos.x, y: 1, z: pos.z };
          }
        }
      }
    }
    
    // Set Minotaur position
    minotaurPosRef.current.set(bestPosition.x, bestPosition.y, bestPosition.z);
    console.log('🐂 Minotaur spawned at:', bestPosition, 'Distance from player:', bestDistance.toFixed(1));
  };

  const spawnTraps = (currentMaze: MazeManager, lvl: number) => {
    // Generate some traps based on level
    const count = 3 + lvl * 2; 
    const newTraps: Trap[] = [];
    const MIN_TRAP_SPACING = 4; // Minimum 4 units between traps
    const MIN_PLAYER_DISTANCE = 8; // Minimum 8 units from player spawn
    const MIN_MINOTAUR_DISTANCE = 6; // Minimum 6 units from Minotaur spawn
    const MIN_GOLD_DISTANCE = 5; // CRITICAL: Minimum 5 units from gold - NEVER overlap
    const ABSOLUTE_MIN_GOLD_DISTANCE = 2.5; // Absolute minimum to prevent visual overlap
    
    for(let i=0; i<count; i++) {
       let attempts = 0;
       let validPosition = false;
       let pos = { x: 0, y: 0, z: 0 };
       
       while (!validPosition && attempts < 100) {
         const cell = currentMaze.getEmptyCell();
         pos = currentMaze.getWorldPosition(cell.x, cell.y);
         
         // Check distance from player
         const playerDist = Math.sqrt(
           Math.pow(pos.x - playerPosRef.current.x, 2) + 
           Math.pow(pos.z - playerPosRef.current.z, 2)
         );
         
         // Check distance from Minotaur
         const minotaurDist = Math.sqrt(
           Math.pow(pos.x - minotaurPosRef.current.x, 2) + 
           Math.pow(pos.z - minotaurPosRef.current.z, 2)
         );
         
         // CRITICAL: Check distance from gold - NEVER spawn on or near gold
         let goldDist = Infinity;
         if (goldPosition) {
           goldDist = Math.sqrt(
             Math.pow(pos.x - goldPosition.x, 2) + 
             Math.pow(pos.z - goldPosition.z, 2)
           );
           
           // Immediate rejection if too close to gold
           if (goldDist < ABSOLUTE_MIN_GOLD_DISTANCE) {
             attempts++;
             continue;
           }
         }
         
         // Check distance from other traps
         const tooCloseToOtherTraps = newTraps.some(trap => {
           const dx = trap.position.x - pos.x;
           const dz = trap.position.z - pos.z;
           return Math.sqrt(dx * dx + dz * dz) < MIN_TRAP_SPACING;
         });
         
         // Check if position is valid (not in wall, proper distances from ALL entities)
         if (!currentMaze.isWallAt(cell.x, cell.y) &&
             playerDist >= MIN_PLAYER_DISTANCE &&
             minotaurDist >= MIN_MINOTAUR_DISTANCE &&
             goldDist >= MIN_GOLD_DISTANCE &&
             !tooCloseToOtherTraps) {
           validPosition = true;
         }
         
         attempts++;
       }
       
       if (validPosition) {
         newTraps.push({
           id: genId(),
           type: TRAP_TYPES[Math.floor(Math.random() * TRAP_TYPES.length)],
           position: { x: pos.x, y: 0, z: pos.z },
           triggered: false
         });
       }
    }
    setTraps(newTraps);
  };

  const spawnSingleTrap = (currentMaze: MazeManager) => {
    const MIN_TRAP_SPACING = 4; // Minimum 4 units between traps
    const MIN_PLAYER_DISTANCE = 6; // Minimum 6 units from current player position
    const MIN_MINOTAUR_DISTANCE = 4; // Minimum 4 units from Minotaur
    const MIN_GOLD_DISTANCE = 5; // CRITICAL: Minimum 5 units from gold - NEVER overlap
    const ABSOLUTE_MIN_GOLD_DISTANCE = 2.5; // Absolute minimum to prevent visual overlap
    
    let attempts = 0;
    let validPosition = false;
    let pos = { x: 0, y: 0, z: 0 };
    let cell = { x: 0, y: 0 };
    
    while (!validPosition && attempts < 100) {
      cell = currentMaze.getEmptyCell();
      pos = currentMaze.getWorldPosition(cell.x, cell.y);
      
      // Check distance from player
      const playerDist = Math.sqrt(
        Math.pow(pos.x - playerPosRef.current.x, 2) + 
        Math.pow(pos.z - playerPosRef.current.z, 2)
      );
      
      // Check distance from Minotaur
      const minotaurDist = Math.sqrt(
        Math.pow(pos.x - minotaurPosRef.current.x, 2) + 
        Math.pow(pos.z - minotaurPosRef.current.z, 2)
      );
      
      // CRITICAL: Check distance from gold - NEVER spawn on or near gold
      let goldDist = Infinity;
      if (goldPosition) {
        goldDist = Math.sqrt(
          Math.pow(pos.x - goldPosition.x, 2) + 
          Math.pow(pos.z - goldPosition.z, 2)
        );
        
        // Immediate rejection if too close to gold - prevents any overlap
        if (goldDist < ABSOLUTE_MIN_GOLD_DISTANCE) {
          attempts++;
          continue;
        }
      }
      
      // Check distance from other traps
      const tooCloseToOtherTraps = traps.some(trap => {
        const dx = trap.position.x - pos.x;
        const dz = trap.position.z - pos.z;
        return Math.sqrt(dx * dx + dz * dz) < MIN_TRAP_SPACING;
      });
      
      // Check if position is valid - ALL conditions must be met
      if (!currentMaze.isWallAt(cell.x, cell.y) &&
          playerDist >= MIN_PLAYER_DISTANCE &&
          minotaurDist >= MIN_MINOTAUR_DISTANCE &&
          goldDist >= MIN_GOLD_DISTANCE &&
          !tooCloseToOtherTraps) {
        validPosition = true;
      }
      
      attempts++;
    }
    
    if (validPosition) {
      const newTrap: Trap = {
        id: genId(),
        type: TRAP_TYPES[Math.floor(Math.random() * TRAP_TYPES.length)],
        position: { x: pos.x, y: 0, z: pos.z },
        triggered: false
      };
      setTraps(prev => [...prev, newTrap]);
    }
  };

  // --- Game Loop Logic ---
  const handleGoldCollection = () => {
     // CRITICAL LOCK: Prevent double-calling within the same frame
     if (isCollectingGold.current) {
       return; // Silently ignore duplicate calls
     }
     
     isCollectingGold.current = true;
     audioManager.playGoldCollect();
     
     // CRITICAL: Clear gold position immediately to prevent collision re-trigger
     setGoldPosition(null);
     
     // SCORING: Each gold = exactly 1 point - MUST be outside setGoldLevel to prevent double-counting
     setGoldTotal(t => t + 1);
     
     setGoldLevel(prev => {
       const next = prev + 1;
       
       // Level 1 & 2: Increase Minotaur speed by +0.1 for each gold collected
       if (level === 1 || level === 2) {
         setCurrentMinotaurSpeed(speed => speed + 0.1);
       }
       
       // Level 2: Spawn 1 new trap for each gold collected
       if (level === 2 && maze) {
         spawnSingleTrap(maze);
       }
       
       // Level 3: Every 2 gold, increase speed by +0.1 and spawn 1 trap
       if (level === 3 && next % 2 === 0 && maze) {
         setCurrentMinotaurSpeed(speed => speed + 0.1);
         spawnSingleTrap(maze);
       }
       
       const goalForCurrentLevel = GOLD_GOAL_PER_LEVEL[level - 1];
       
       // Check if level should advance (not for level 3 which has infinite gold)
       if (goalForCurrentLevel !== Infinity && next >= goalForCurrentLevel) {
          // Level Up
          if (level < MAX_LEVELS) {
            handleLevelUp();
          }
          return 0;
       }
       // Spawn next gold immediately
       if (maze) spawnGold(maze);
       
       return next;
     });
     
     // Release lock after delay to allow state updates and prevent race conditions
     setTimeout(() => {
       isCollectingGold.current = false;
     }, 300);
  };

  const handleLevelUp = () => {
     if (!maze) return;
     
     // Start transition animation
     setIsLevelTransition(true);
     
     // After animation, update level with clean swap
     setTimeout(() => {
       const nextLevel = level + 1;
       setLevel(nextLevel);
       
       // Reset Minotaur speed for new level (use base speed + level increment)
       setCurrentMinotaurSpeed(MINOTAUR_BASE_SPEED + (nextLevel - 1) * MINOTAUR_SPEED_INC_PER_LEVEL);
       
       // Generate completely new maze (clean swap, not expansion)
       const newMazeSize = INITIAL_MAZE_SIZE + (nextLevel - 1) * 5; // Grow size slightly each level
       const newMaze = new MazeManager(newMazeSize, newMazeSize);
       setMaze(newMaze);
       
      // Reset player position to start area of new maze
      const playerStart = newMaze.getWorldPosition(1, 1);
      playerPosRef.current.set(playerStart.x, 1, playerStart.z);
      setPlayerPosState({ x: playerStart.x, y: 1, z: playerStart.z });
       
       // Respawn Minotaur far away in new maze (using safe spawn logic)
       spawnMinotaur(newMaze, playerStart);
       
       // Spawn traps and gold in new maze
       spawnTraps(newMaze, nextLevel); 
       spawnGold(newMaze);
       
       // End transition after a moment
       setTimeout(() => {
         setIsLevelTransition(false);
       }, 1000);
     }, 2000);
  };

  const handlePlayerHit = () => {
     // COMBAT DAMAGE HANDLER
     // - Called when Minotaur is in contact range (≤1.2 units)
     // - Deals exactly 1 HP damage per hit
     // - 2-second invulnerability window prevents instant HP drain from sustained contact
     const now = Date.now();
     if (now - lastHitTime < 2000) return; // 2s Invulnerability window
     
     audioManager.playHit();
     setLastHitTime(now);
     setHealth(h => {
        const next = h - 1; // Remove exactly 1 HP
        if (next <= 0) {
            endGame(); // Player dies when HP reaches 0
        }
        return next;
     });
  };

  const handleTrapTrigger = (id: string) => {
     const now = Date.now();
     if (now - lastHitTime < 2000) return;

     audioManager.playTrap();
     setTraps(prev => prev.map(t => t.id === id ? { ...t, triggered: true } : t));
     handlePlayerHit();
  };

  const endGame = async () => {
    setGameState('GAME_OVER');
    setIsNewHighScore(false); // Reset high score flag
    const finalTime = (Date.now() - startTime) / 1000;
    
    // Determine which leaderboard to use based on game mode
    const gameMode: 'player' | 'moltbot' = isMoltbotMode ? 'moltbot' : 'player';
    setLeaderboardMode(gameMode); // Show the relevant leaderboard by default
    
    // Save Score to Supabase (high score system - only updates if new high score)
    const walletAddress = account?.address || 'Unknown';
    
    if (walletAddress !== 'Unknown') {
      try {
        // Submit to Supabase (score = goldTotal, where each gold = 1 point)
        // Only updates DB if this score beats the player's existing high score
        const result = await leaderboardAPI.submitScore(
          walletAddress,
          goldTotal,  // Score: each gold collected = 1 point
          level,
          finalTime,
          gameMode,
          isMoltbotMode && moltbotStrategy ? moltbotStrategy.name : undefined
        );
        
        if (result.success) {
          if (result.isNewHighScore) {
            setIsNewHighScore(true);
            console.log(`🏆 [${gameMode.toUpperCase()}] NEW HIGH SCORE! Score saved to Supabase`);
          } else {
            console.log(`ℹ️ [${gameMode.toUpperCase()}] Score submitted but did not beat high score`);
          }
          // Reload the appropriate leaderboard to show updated rankings
          await loadLeaderboard(gameMode);
        } else {
          console.error('❌ Failed to submit score:', result.error);
        }
      } catch (error) {
        console.error('❌ Failed to submit score to Supabase:', error);
        console.error('Score was NOT saved. Check Supabase configuration.');
      }
    } else {
      console.warn('⚠️ No wallet connected - score not saved');
    }
  };

  // Timer Tick
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const interval = setInterval(() => {
        setElapsedTime((Date.now() - startTime) / 1000);
    }, 1000);
    return () => clearInterval(interval);
  }, [gameState, startTime]);
  
  // Update sensing radius when gold is collected
  useEffect(() => {
    const newRadius = getSensingRadius(goldTotal);
    setSensingRadius(newRadius);
  }, [goldTotal]);

  // Moltbot - Autonomous navigation (no AI calls, uses pre-defined strategy)
  useEffect(() => {
    if (gameState !== 'PLAYING' || !isMoltbotMode) return;
    if (!maze || !moltbotStrategy) return;
    
    // If user has an active command override, don't calculate
    if (userCommandRef.current) return;
    
    const calculateNavigation = () => {
      // Build game state for navigation with full maze for A* pathfinding
      const navState = {
        playerPos: { x: playerPosRef.current.x, z: playerPosRef.current.z },
        minotaurPos: { x: minotaurPosRef.current.x, z: minotaurPosRef.current.z },
        goldPos: goldPosition ? { x: goldPosition.x, z: goldPosition.z } : null,
        health,
        maxHealth: 3,
        traps: traps.map(t => ({ position: { x: t.position.x, z: t.position.z }, triggered: t.triggered })),
        maze: maze,  // Pass full maze for A* pathfinding
        tileSize: TILE_SIZE
      };
      
      // Calculate autonomous move using A* pathfinding
      const result = calculateMove(navState, moltbotStrategy);
      
      // Only update if user hasn't overridden
      if (!userCommandRef.current) {
        moltbotMoveRef.current = result.direction;
        setMoltbotReasoning(result.reasoning);
        setMoltbotAction(getActionEmoji(result.action));
      }
    };
    
    // Run navigation calculation frequently for responsive movement
    const interval = setInterval(calculateNavigation, 100);
    
    // Initial calculation
    calculateNavigation();
    
    return () => clearInterval(interval);
  }, [gameState, isMoltbotMode, maze, moltbotStrategy, health, goldPosition, traps]);

  // Moltbot AI Decision Function - Called only on gold collection
  const makeAIDecision = async () => {
    try {
      // Check if player is in danger state (low health or within sensing radius)
      const isPlayerInDanger = health <= 1 || minotaurDist <= sensingRadius;
      
      // If in danger, force aggressive behavior without API call
      if (isPlayerInDanger && aiMinotaurDecision?.behavior === 'AGGRESSIVE_PURSUE') {
        // Stay aggressive - no API call needed
        return;
      }
      
      const decision = await aiMinotaurManager.current.getDecision({
        playerHealth: health,
        goldCollected: goldTotal,
        level: level,
        distanceToPlayer: minotaurDist,
        hasLineOfSight: los,
        timeSurvived: elapsedTime,
        currentSpeed: currentMinotaurSpeed,
        trapCount: traps.length,
        sensingRadius: sensingRadius
      });
      
      // Override to aggressive if player is in danger
      if (isPlayerInDanger) {
        decision.behavior = 'AGGRESSIVE_PURSUE';
        decision.speedPercent = 25;
        decision.speedMultiplier = 1.25;
        decision.reasoning = 'Player in danger zone - aggressive pursuit';
      }
      
      setAiMinotaurDecision(decision);
      setAiActiveStatus('active');
      
      // Check if this is a major behavioral change
      const isMajorChange = previousBehavior.current !== null && 
                           previousBehavior.current !== decision.behavior;
      
      // Only update displayed decision when behavior actually changes (smooth transition)
      if (!displayedDecision || displayedDecision.behavior !== decision.behavior) {
        setDisplayedDecision(decision);
      }
      
      // Apply AI speed adjustment from Moltbot decision
      if (decision.speedMultiplier) {
        const newSpeed = MINOTAUR_BASE_SPEED * decision.speedMultiplier;
        setCurrentMinotaurSpeed(newSpeed);
      }
      
      // Show taunt ONLY on major behavioral changes (not random)
      if (decision.taunt && isMajorChange) {
        // Fade in the taunt slowly
        setMinotaurTaunt(decision.taunt);
        setTimeout(() => setShowTaunt(true), 100); // Small delay for smooth entrance
        
        // Keep visible for 5 seconds, then fade out
        setTimeout(() => {
          setShowTaunt(false);
          setTimeout(() => setMinotaurTaunt(''), 1200); // Clear after fade out animation completes
        }, 5000);
      }
      
      // Update previous behavior tracking
      previousBehavior.current = decision.behavior;
      
    } catch (error) {
      setAiActiveStatus('error');
      // Will use fallback behavior automatically
    }
  };

  // Initial AI decision when game starts
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    
    // Make first decision immediately when game starts
    makeAIDecision();
    
    // Reset AI manager when game starts
    aiMinotaurManager.current.reset();
  }, [gameState]);
  
  // AI decision on gold collection - ONLY call API when gold is collected
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    if (goldTotal === 0) return; // Skip initial state
    
    // Call AI decision when gold is collected
    makeAIDecision();
  }, [goldTotal]);

  // Derived Stats for UI
  const stats: PlayerStats = {
      health,
      maxHealth: 3,
      goldLevel,
      goldTotal,
      level,
      timeSurvived: elapsedTime,
      isInvulnerable: (Date.now() - lastHitTime) < 2000
  };
  
  const minotaurState: MinotaurState = {
      position: { x: minotaurPosRef.current.x, y: 0, z: minotaurPosRef.current.z },
      state: minotaurDist < 5 ? (minotaurDist < 2 ? 'ATTACKING' : 'PURSUING') : (los ? 'PURSUING' : 'IDLE'),
      distanceToPlayer: minotaurDist,
      hasLineOfSight: los,
      speed: currentMinotaurSpeed,
      attackCooldown: Math.max(MINOTAUR_MIN_ATTACK_CD, MINOTAUR_BASE_ATTACK_CD - (level * 0.1))
  };

  // --- RENDER ---
  return (
    <div className="flex w-full h-full bg-black relative select-none">
      
      {/* LANDING SCREEN - New Home Page */}
      {gameState === 'LANDING' && (
        <LandingPage 
          onPlayYourself={() => setGameState('START')}
          onBringMoltbot={handleBringMoltbot}
        />
      )}
      
      {/* Moltbot Play Setup Modal */}
      {showMoltbotSetup && (
        <MoltbotPlaySetup 
          onClose={() => setShowMoltbotSetup(false)}
          onStartGame={startMoltbotGame}
        />
      )}

      {/* START SCREEN - Wallet Connection */}
      {gameState === 'START' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center text-amber-100" 
             style={{ background: 'linear-gradient(135deg, #0a0604 0%, #1a0f0a 50%, #0a0604 100%)' }}>
           <div className="max-w-md w-full p-8 border-4 border-amber-700 rounded-lg shadow-2xl space-y-6 text-center relative"
                style={{ 
                  background: 'linear-gradient(135deg, #1a0f0a 0%, #2d1810 50%, #1a0f0a 100%)',
                  boxShadow: '0 0 40px rgba(217, 119, 6, 0.3), inset 0 0 20px rgba(0,0,0,0.8)'
                }}>
              {/* Top decorative line - placed before button so button appears on top */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-900 via-amber-500 to-amber-900"></div>
              
              {/* Back Button - z-10 to ensure it's above the decorative line */}
              <button 
                onClick={() => {
                  setPendingMoltbotSetup(false); // Clear pending state when going back
                  setGameState('LANDING');
                }}
                className="absolute top-4 left-4 z-10 px-3 py-1 text-xs text-amber-600 hover:text-amber-400 border border-amber-800 hover:border-amber-600 rounded transition-all"
                style={{ fontFamily: 'Cinzel, serif' }}
              >
                ← Back
              </button>
              <h1 className="medieval-title text-5xl font-black text-amber-400 tracking-widest mb-2 mt-4" 
                  style={{ textShadow: '0 0 20px rgba(217, 119, 6, 0.8), 3px 3px 6px rgba(0,0,0,0.9)' }}>
                MOLTAUR
              </h1>
              <p className="text-amber-700 text-sm tracking-wide">
                {pendingMoltbotSetup 
                  ? '🤖 Connect Wallet to Configure Your Moltbot 🤖' 
                  : '⚔ Connect Your Wallet to Enter ⚔'}
              </p>
              
              {/* Pending Moltbot Setup Indicator */}
              {pendingMoltbotSetup && (
                <div className="mt-2 px-4 py-2 bg-purple-950/50 border border-purple-700 rounded-lg">
                  <div className="text-purple-300 text-xs">
                    After connecting, you'll configure your Moltbot AI agent
                  </div>
                </div>
              )}
              
              {/* Wallet Connection */}
              <div className="space-y-6">
                <div className="bg-black/40 p-6 rounded-lg border-2 border-amber-800/50">
                  <label className="text-xs font-bold uppercase text-amber-600 tracking-wider block mb-4">⚔ Connect Thy Wallet</label>
                  <div className="flex justify-center">
                    <ConnectButton
                      client={client}
                      wallets={wallets}
                      theme="dark"
                      connectButton={{
                        label: "Connect Wallet",
                        style: {
                          background: "linear-gradient(180deg, #b45309 0%, #78350f 100%)",
                          color: "#fef3c7",
                          fontFamily: "Cinzel, serif",
                          fontWeight: "bold",
                          fontSize: "14px",
                          padding: "12px 24px",
                          borderRadius: "8px",
                          border: "2px solid #d97706",
                          boxShadow: "0 0 20px rgba(217, 119, 6, 0.6)",
                        }
                      }}
                      connectModal={{
                        size: "compact",
                        title: "Connect to Moltaur",
                        titleIcon: "⚔",
                      }}
                    />
                  </div>
                  {account?.address && (
                    <div className="mt-4 text-center">
                      <div className="text-xs text-amber-700 uppercase mb-1">Connected Warrior</div>
                      <div className="text-sm text-amber-300 font-mono">
                        {account.address.slice(0, 8)}...{account.address.slice(-6)}
                      </div>
                    </div>
                  )}
                </div>

                {account?.address && (
                  <button 
                    onClick={() => startGame(false)}
                    className="w-full py-4 bg-gradient-to-b from-amber-700 to-amber-900 hover:from-amber-600 hover:to-amber-800 text-amber-50 font-bold uppercase tracking-widest rounded-lg border-2 border-amber-600 transition-all animate-pulse"
                    style={{ 
                      fontFamily: 'Cinzel, serif',
                      textShadow: '2px 2px 4px rgba(0,0,0,0.8)',
                      boxShadow: '0 0 20px rgba(217, 119, 6, 0.6), 0 4px 8px rgba(0,0,0,0.4)'
                    }}
                  >
                    ⚔ Enter the Labyrinth ⚔
                  </button>
                )}
              </div>
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-900 via-amber-500 to-amber-900"></div>
           </div>
        </div>
      )}

      {/* GAME OVER SCREEN */}
      {gameState === 'GAME_OVER' && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center backdrop-blur-sm"
             style={{ background: 'linear-gradient(135deg, rgba(26, 15, 10, 0.95) 0%, rgba(45, 24, 16, 0.95) 50%, rgba(26, 15, 10, 0.95) 100%)' }}>
            <div className="medieval-title text-7xl font-black text-red-600 mb-4" 
                 style={{ textShadow: '0 0 30px rgba(220, 38, 38, 0.8), 4px 4px 8px rgba(0,0,0,0.9)' }}>
              ☠ THOU HAST FALLEN ☠
            </div>
            
            {/* New High Score Banner */}
            {isNewHighScore && (
              <div className="mb-6 px-8 py-3 bg-gradient-to-r from-yellow-900/80 via-yellow-600/80 to-yellow-900/80 border-2 border-yellow-500 rounded-lg animate-pulse"
                   style={{ boxShadow: '0 0 30px rgba(234, 179, 8, 0.6)' }}>
                <div className="medieval-title text-2xl font-black text-yellow-300 text-center"
                     style={{ textShadow: '0 0 15px rgba(234, 179, 8, 0.8)' }}>
                  🏆 NEW HIGH SCORE! 🏆
                </div>
              </div>
            )}
            
            <div className="grid grid-cols-3 gap-8 text-center mb-12 px-8">
               <div className="bg-black/40 p-6 rounded-lg border-2 border-amber-800/50">
                  <div className="text-xs text-amber-600 uppercase tracking-wider font-bold mb-2">⚡ Level Reached</div>
                  <div className="text-5xl font-black text-amber-400 medieval-title">{level}</div>
               </div>
               <div className="bg-black/40 p-6 rounded-lg border-2 border-yellow-800/50">
                  <div className="text-xs text-yellow-600 uppercase tracking-wider font-bold mb-2">✦ Gold Plundered</div>
                  <div className="text-5xl font-black text-yellow-400 medieval-title">{goldTotal}</div>
               </div>
               <div className="bg-black/40 p-6 rounded-lg border-2 border-red-800/50">
                  <div className="text-xs text-red-600 uppercase tracking-wider font-bold mb-2">⏳ Time Survived</div>
                  <div className="text-5xl font-black text-red-400 medieval-title">{elapsedTime.toFixed(0)}s</div>
               </div>
            </div>
            
            <div className="w-full max-w-2xl p-6 rounded-lg mb-8 max-h-80 overflow-y-auto border-4 border-amber-700"
                 style={{ 
                   background: 'linear-gradient(135deg, #1a0f0a 0%, #2d1810 50%, #1a0f0a 100%)',
                   boxShadow: '0 0 40px rgba(217, 119, 6, 0.3), inset 0 0 20px rgba(0,0,0,0.8)'
                 }}>
               <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-900 via-amber-500 to-amber-900"></div>
               <h3 className="medieval-title text-center text-2xl font-black text-amber-500 mb-3"
                   style={{ textShadow: '0 0 10px rgba(217, 119, 6, 0.6)' }}>
                 ⚔ HALL OF LEGENDS ⚔
               </h3>
               
               {/* Leaderboard Mode Tabs */}
               <div className="flex justify-center gap-2 mb-4 pb-3 border-b-2 border-amber-800">
                 <button
                   onClick={() => {
                     setLeaderboardMode('player');
                     loadLeaderboard('player');
                   }}
                   className={`px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
                     leaderboardMode === 'player'
                       ? 'bg-amber-700 text-amber-100 border-2 border-amber-500'
                       : 'bg-black/40 text-amber-600 border-2 border-amber-900 hover:border-amber-700'
                   }`}
                   style={{ fontFamily: 'Cinzel, serif' }}
                 >
                   ⚔ Player Mode
                 </button>
                 <button
                   onClick={() => {
                     setLeaderboardMode('moltbot');
                     loadLeaderboard('moltbot');
                   }}
                   className={`px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
                     leaderboardMode === 'moltbot'
                       ? 'bg-purple-700 text-purple-100 border-2 border-purple-500'
                       : 'bg-black/40 text-purple-600 border-2 border-purple-900 hover:border-purple-700'
                   }`}
                   style={{ fontFamily: 'Cinzel, serif' }}
                 >
                   🤖 Moltbot Mode
                 </button>
               </div>
               {loadingLeaderboard ? (
                 <div className="text-center py-8 text-amber-400">
                   <div className="animate-spin inline-block w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full"></div>
                   <div className="mt-4">Loading legends...</div>
                 </div>
               ) : leaderboard.length === 0 ? (
                 <div className="text-center py-8 text-amber-600">
                   <div className="text-4xl mb-2">{leaderboardMode === 'moltbot' ? '🤖' : '⚔'}</div>
                   <div>
                     {leaderboardMode === 'moltbot' 
                       ? 'No Moltbots have conquered the labyrinth yet. Be the first!'
                       : 'No warriors have entered the labyrinth yet. Be the first!'}
                   </div>
                 </div>
               ) : (
                 <table className="w-full text-sm">
                   <thead>
                     <tr className="text-amber-600 border-b-2 border-amber-900" style={{ fontFamily: 'Cinzel, serif' }}>
                       <th className="pb-3 text-left font-bold uppercase tracking-wider">Rank</th>
                       <th className="pb-3 text-left font-bold uppercase tracking-wider">Warrior</th>
                       <th className="pb-3 text-center font-bold uppercase tracking-wider">Gold</th>
                       <th className="pb-3 text-center font-bold uppercase tracking-wider">Time</th>
                     </tr>
                   </thead>
                   <tbody style={{ fontFamily: 'Cinzel, serif' }}>
                     {leaderboard.map((entry, i) => {
                       const displayName = entry.wallet_address 
                         ? formatWalletAddress(entry.wallet_address)
                         : (entry.name || 'Unknown');
                       const score = entry.score ?? entry.gold ?? 0;
                       const time = entry.time_survived ?? entry.time ?? 0;
                       const isCurrentPlayer = entry.wallet_address === account?.address;
                       
                       return (
                         <tr key={entry.id ?? i} 
                             className={`border-b border-amber-900/30 transition-colors ${
                               isCurrentPlayer ? 'bg-amber-900/30 border-amber-600' : 'hover:bg-amber-950/20'
                             }`}>
                           <td className="py-3 text-amber-500 font-bold">#{i + 1}</td>
                           <td className="py-3 text-amber-200">{displayName}</td>
                           <td className="py-3 text-yellow-400 text-center font-bold">{score}</td>
                           <td className="py-3 text-amber-400 text-center font-mono text-xs">{time.toFixed(1)}s</td>
                         </tr>
                       );
                     })}
                   </tbody>
                 </table>
               )}
            </div>

            <button 
                onClick={() => setGameState('LANDING')}
                className="px-10 py-4 bg-gradient-to-b from-amber-700 to-amber-900 hover:from-amber-600 hover:to-amber-800 text-amber-50 font-bold uppercase tracking-widest rounded-lg border-2 border-amber-600 transition-all medieval-title text-lg"
                style={{ 
                  textShadow: '2px 2px 4px rgba(0,0,0,0.8)',
                  boxShadow: '0 0 20px rgba(217, 119, 6, 0.6), 0 4px 8px rgba(0,0,0,0.4)'
                }}
              >
                ⚔ Return to Gate ⚔
            </button>
        </div>
      )}

      {/* Main HUD */}
      {gameState === 'PLAYING' && (
        <>
          <Dashboard 
             stats={stats} 
             minotaurState={minotaurState}
             cameraMode={cameraMode}
             setCameraMode={setCameraMode}
             timeOfDay={timeOfDay}
             setTimeOfDay={setTimeOfDay}
             playerName={account?.address ? (account.address.slice(0, 6) + '...' + account.address.slice(-4)) : 'Warrior'}
          />
          
          {/* Moltbot Spectator Mode Indicator with Command Input */}
          {isMoltbotMode && moltbotStrategy && (
            <div 
              className="absolute top-4 left-1/2 transform -translate-x-1/2 z-50"
              style={{ fontFamily: 'Cinzel, serif' }}
            >
              <div 
                className="bg-purple-950/90 border-2 border-purple-500 rounded-lg px-6 py-3 backdrop-blur-sm"
                style={{ 
                  boxShadow: '0 0 30px rgba(147, 51, 234, 0.5)'
                }}
              >
                <div className="flex items-center gap-3">
                  <div className="text-2xl">{moltbotAction || '🤖'}</div>
                  <div>
                    <div className="text-purple-200 font-bold uppercase tracking-wider text-sm">
                      {moltbotStrategy.name}
                    </div>
                    <div className="text-purple-400 text-xs">
                      {moltbotStrategy.movementStyle} • Safe: {moltbotStrategy.minSafeDistance}u
                    </div>
                  </div>
                  <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse ml-2"></div>
                </div>
                
                {moltbotReasoning && (
                  <div className="mt-2 pt-2 border-t border-purple-700/50 text-purple-300 text-xs italic">
                    {moltbotReasoning}
                  </div>
                )}
                
                {/* Override System */}
                <div className="mt-3 pt-3 border-t border-purple-700/50">
                  {overrideActive ? (
                    // Active override
                    <div className="text-center">
                      <div className="flex items-center justify-center gap-2 mb-2">
                        <div className="w-3 h-3 bg-yellow-400 rounded-full animate-ping"></div>
                        <div className="text-yellow-400 font-bold uppercase tracking-wider text-sm">
                          Override Active
                        </div>
                        <div className="w-3 h-3 bg-yellow-400 rounded-full animate-ping"></div>
                      </div>
                      
                      {/* Time remaining bar */}
                      <div className="h-2 bg-purple-900 rounded-full overflow-hidden mb-2">
                        <div 
                          className="h-full bg-yellow-400 transition-all duration-100"
                          style={{ width: `${(overrideTimeLeft / OVERRIDE_DURATION_MS) * 100}%` }}
                        />
                      </div>
                      
                      <div className="text-yellow-300 text-xs">
                        {(overrideTimeLeft / 1000).toFixed(1)}s remaining • Use WASD or Arrow Keys
                      </div>
                    </div>
                  ) : (
                    // Override available
                    <div className="text-center">
                      <div className="flex items-center justify-center gap-2 mb-1">
                        {[...Array(3)].map((_, i) => (
                          <div 
                            key={i}
                            className={`w-4 h-4 rounded-full border-2 ${
                              i < overridesRemaining 
                                ? 'bg-green-500 border-green-400' 
                                : 'bg-gray-700 border-gray-600'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="text-purple-400 text-xs">
                        {overridesRemaining > 0 
                          ? `${overridesRemaining} override${overridesRemaining !== 1 ? 's' : ''} left (5s each)`
                          : 'No overrides remaining'
                        }
                      </div>
                      {overridesRemaining > 0 && (
                        <div className="text-purple-600 text-[10px] mt-1">
                          Press WASD or Arrow Keys to take control
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          
          {/* AI Minotaur Taunt Overlay - Smooth fade in/out */}
          {minotaurTaunt && (
            <div 
              className="absolute top-20 left-1/2 transform -translate-x-1/2 z-50 transition-all duration-1000 ease-in-out"
              style={{ 
                opacity: showTaunt ? 1 : 0,
                transform: `translateX(-50%) translateY(${showTaunt ? '0' : '-20px'})`,
                transitionDuration: '1200ms',
              }}
            >
              <div 
                className="bg-red-950/95 border-4 border-red-700 rounded-lg p-6 shadow-2xl max-w-2xl backdrop-blur-sm"
                style={{ 
                  textShadow: '0 0 10px rgba(220, 38, 38, 0.8)',
                  boxShadow: '0 0 40px rgba(220, 38, 38, 0.4), inset 0 0 20px rgba(0,0,0,0.5)'
                }}
              >
                <div className="text-xs text-red-500 uppercase tracking-wider font-bold mb-2 text-center" style={{ fontFamily: 'Cinzel, serif' }}>
                  ☠ The Moltaur Speaks ☠
                </div>
                <div className="text-xl text-red-300 font-black text-center medieval-title">
                  "{minotaurTaunt}"
                </div>
              </div>
            </div>
          )}
          
          {/* Moltbot Decision Panel - Hideable, positioned at right edge */}
          <div className="absolute bottom-4 right-4 z-40">
            {/* Toggle Button */}
            <button 
              onClick={() => setShowMoltbotPanel(!showMoltbotPanel)}
              className="mb-2 px-3 py-1 text-xs bg-purple-950/80 hover:bg-purple-900/80 border border-purple-700 rounded-lg text-purple-300 transition-all"
              style={{ fontFamily: 'Cinzel, serif' }}
            >
              {showMoltbotPanel ? '▼ Hide Moltbot' : '▲ Show Moltbot'}
            </button>
            
            {/* Decision Panel - Only shows when toggled and decision exists */}
            {showMoltbotPanel && displayedDecision && (
              <div 
                className="bg-black/80 border-2 border-purple-700 rounded-lg p-3 text-xs text-purple-300 w-56 transition-all duration-300"
                style={{ opacity: 1 }}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-white" style={{ fontFamily: 'Cinzel, serif' }}>Moltbot</span>
                  <div className="flex items-center gap-1">
                    <div className={`w-2 h-2 rounded-full ${
                      aiActiveStatus === 'active' ? 'bg-green-500' : 'bg-yellow-500'
                    }`}></div>
                    <span className="text-[10px] text-gray-400">
                      {aiActiveStatus === 'active' ? 'Active' : 'Fallback'}
                    </span>
                  </div>
                </div>
                
                <div className="space-y-2">
                  {/* Behavior with smooth transition */}
                  <div className="bg-purple-950/50 rounded px-2 py-1">
                    <span className="text-purple-400 text-[10px]">Behavior</span>
                    <div className="text-white font-bold transition-all duration-500">
                      {displayedDecision.behavior.replace('_', ' ')}
                    </div>
                  </div>
                  
                  {/* Speed as percentage */}
                  <div className="flex justify-between items-center">
                    <span className="text-purple-400">Speed</span>
                    <span className={`font-mono font-bold ${
                      displayedDecision.speedPercent >= 0 ? 'text-green-400' : 'text-red-400'
                    }`}>
                      {displayedDecision.speedPercent >= 0 ? '+' : ''}{displayedDecision.speedPercent}%
                    </span>
                  </div>
                  
                  {/* Intelligence tier */}
                  {displayedDecision.intelligenceTier && (
                    <div className="flex justify-between items-center">
                      <span className="text-purple-400">Intelligence</span>
                      <span className="text-amber-400 font-bold">{displayedDecision.intelligenceTier}</span>
                    </div>
                  )}
                  
                  {/* Reasoning - compact */}
                  <div className="text-purple-400/70 text-[10px] italic border-t border-purple-900/50 pt-2 mt-2">
                    {displayedDecision.reasoning}
                  </div>
                </div>
              </div>
            )}
          </div>
          
          <div className="flex-1 relative">
             {/* 3D Scene */}
             <div className="absolute inset-0">
               <Canvas shadows dpr={[1, 2]}>
                  {maze && (
                    <GameScene 
                      maze={maze}
                      level={level}
                      cameraMode={cameraMode}
                      viewMode={viewMode}
                      timeOfDay={timeOfDay}
                      playerPosition={playerPosRef}
                      setPlayerPosition={setPlayerPosState}
                      goldPosition={goldPosition}
                      onCollectGold={handleGoldCollection}
                      minotaurPos={minotaurPosRef}
                      minotaurSpeed={minotaurState.speed}
                      onPlayerHit={handlePlayerHit}
                      traps={traps}
                      onTrapTrigger={handleTrapTrigger}
                      setLos={setLos}
                      setMinotaurDist={setMinotaurDist}
                      isMoltbotMode={isMoltbotMode}
                      moltbotMove={moltbotMoveRef}
                    />
                  )}
               </Canvas>
             </div>
             
             {/* Overlays */}
             <div className="absolute top-4 left-4 flex space-x-2">
                {(['DEFAULT', 'HEATMAP', 'MINOTAUR_VIEW'] as const).map(m => (
                    <button 
                      key={m}
                      onClick={() => setViewMode(m)}
                      className={`px-3 py-1 text-[10px] font-bold uppercase border ${
                        viewMode === m ? 'bg-amber-600 border-amber-600 text-white' : 'bg-black/50 border-stone-600 text-stone-400 hover:bg-stone-800'
                      } rounded backdrop-blur-md`}
                    >
                      {m.replace('_', ' ')}
                    </button>
                ))}
             </div>

             {/* Red Vignette for Danger */}
             <div 
               className="absolute inset-0 pointer-events-none transition-opacity duration-300"
               style={{
                  background: 'radial-gradient(circle, transparent 60%, rgba(150,0,0,0.8) 100%)',
                  opacity: Math.max(0, 1 - (minotaurDist / 8))
               }}
             />
             
             {/* Hit Flash */}
             {stats.isInvulnerable && (
                <div className="absolute inset-0 bg-red-500/20 pointer-events-none animate-pulse" />
             )}

             {maze && (
               <Minimap 
                 maze={maze}
                 playerPosition={playerPosState}
                 minotaurPosition={{x: minotaurPosRef.current.x, y: 0, z: minotaurPosRef.current.z}}
                 goldPosition={goldPosition}
               />
             )}
             
          </div>
        </>
      )}
      
      {/* Level Transition Animation */}
      {isLevelTransition && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black transition-opacity duration-1000 pointer-events-none">
          <div className="text-6xl font-black text-amber-500 mb-4 animate-bounce">
            LEVEL {level}
          </div>
          <div className="text-2xl text-stone-400 animate-pulse">
            A New Labyrinth Awaits...
          </div>
        </div>
      )}
      
    </div>
  );
}
