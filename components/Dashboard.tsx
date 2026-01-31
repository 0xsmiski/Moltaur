import React from 'react';
import { CameraMode, PlayerStats, MinotaurState } from '../types';
import { Heart, Skull, Shield, Crosshair } from 'lucide-react';
import { GOLD_GOAL_PER_LEVEL } from '../constants';

interface DashboardProps {
  stats: PlayerStats;
  minotaurState: MinotaurState;
  cameraMode: CameraMode;
  setCameraMode: (mode: CameraMode) => void;
  timeOfDay: number;
  setTimeOfDay: (val: number) => void;
  playerName: string;
}

export const Dashboard: React.FC<DashboardProps> = ({
  stats,
  minotaurState,
  cameraMode,
  setCameraMode,
  timeOfDay,
  setTimeOfDay,
  playerName
}) => {
  const [activeTab, setActiveTab] = React.useState<'QUEST' | 'BEAST'>('QUEST');
  
  const goldGoal = GOLD_GOAL_PER_LEVEL[stats.level - 1];
  const goldGoalDisplay = goldGoal === Infinity ? '∞' : goldGoal;

  return (
    <div className="w-80 h-full flex flex-col text-stone-200 shadow-2xl z-10 relative"
         style={{
           background: 'linear-gradient(135deg, #1a0f0a 0%, #2d1810 50%, #1a0f0a 100%)',
           borderRight: '3px solid #8b4513',
           borderImage: 'linear-gradient(180deg, #d4af37, #8b4513, #d4af37) 1'
         }}>
      {/* Decorative top border */}
      <div className="h-2 w-full bg-gradient-to-r from-transparent via-amber-600 to-transparent opacity-50"></div>
      
      {/* Header */}
      <div className="p-4 border-b-2 border-amber-900/50 relative">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-900 via-amber-600 to-amber-900 opacity-30"></div>
        <h1 className="medieval-title text-2xl font-black text-amber-500 tracking-widest text-center mb-1" 
            style={{ textShadow: '0 0 10px rgba(217, 119, 6, 0.5), 2px 2px 4px rgba(0,0,0,0.8)' }}>
          MOLTAUR
        </h1>
        <div className="text-xs text-amber-700 uppercase text-center tracking-wider">⚔ The Labyrinth ⚔</div>
      </div>

      {/* Tabs */}
      <div className="flex border-b-2 border-amber-900/50">
        {[
          { id: 'QUEST', label: '⚔ Quest', icon: Shield },
          { id: 'BEAST', label: '☠ Beast', icon: Skull }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex-1 py-3 text-sm font-bold uppercase tracking-wide transition-all duration-300 ${
              activeTab === tab.id 
                ? 'bg-gradient-to-b from-amber-900/40 to-amber-950/60 text-amber-400 border-b-4 border-amber-500 shadow-inner' 
                : 'hover:bg-amber-950/30 text-amber-700/70 hover:text-amber-500'
            }`}
            style={{ fontFamily: 'Cinzel, serif' }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        
        {/* QUEST TAB */}
        {activeTab === 'QUEST' && (
          <div className="space-y-6">
            {/* Warrior Name */}
            <div className="space-y-2 bg-black/30 p-4 rounded border-2 border-amber-900/50 relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-r from-amber-900/5 to-transparent"></div>
              <label className="text-xs font-bold text-amber-600 uppercase tracking-widest">⚔ Warrior</label>
              <div className="medieval-title text-lg text-amber-200 relative z-10">{playerName}</div>
            </div>

            {/* Health */}
            <div className="space-y-2 bg-gradient-to-br from-red-950/30 to-black/30 p-4 rounded border-2 border-red-900/50">
              <label className="text-xs font-bold text-red-400 uppercase tracking-widest">❤ Life Force</label>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  {[...Array(3)].map((_, i) => (
                    <Heart 
                      key={i}
                      className={`w-6 h-6 ${i < stats.health ? 'text-red-500' : 'text-red-950'}`} 
                      fill={i < stats.health ? 'currentColor' : 'none'}
                      style={{ filter: i < stats.health ? 'drop-shadow(0 0 4px rgb(239 68 68))' : 'none' }}
                    />
                  ))}
                </div>
                <span className="text-sm font-mono font-bold text-red-400">
                  {stats.health > 0 ? 'STANDING' : 'FALLEN'}
                </span>
              </div>
            </div>

            {/* Level & Gold */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-gradient-to-br from-amber-950/40 to-black/30 p-4 rounded border-2 border-amber-800/50 relative overflow-hidden">
                <div className="absolute top-0 right-0 text-6xl opacity-5">⚡</div>
                <div className="text-xs text-amber-600 uppercase mb-1 font-bold">Level</div>
                <div className="text-3xl font-black text-amber-400 medieval-title">{stats.level}</div>
              </div>
              <div className="bg-gradient-to-br from-yellow-950/40 to-black/30 p-4 rounded border-2 border-yellow-800/50 relative overflow-hidden">
                <div className="absolute top-0 right-0 text-6xl opacity-5">✦</div>
                <div className="text-xs text-yellow-600 uppercase mb-1 font-bold">Gold</div>
                <div className="text-2xl font-black text-yellow-400 medieval-title">{stats.goldLevel}/{goldGoalDisplay}</div>
                <div className="text-xs text-yellow-700 mt-1">Total: {stats.goldTotal}</div>
              </div>
            </div>

            {/* Camera View */}
            <div className="space-y-2 bg-black/30 p-4 rounded border-2 border-amber-900/50">
              <label className="text-xs font-bold text-amber-600 uppercase tracking-widest flex items-center gap-2">
                <Crosshair size={14} /> Sight Mode
              </label>
              <div className="flex bg-black/50 rounded p-1 border border-amber-800/50">
                {(['FIRST_PERSON', 'THIRD_PERSON', 'TOP_DOWN'] as const).map(mode => (
                  <button
                    key={mode}
                    onClick={() => setCameraMode(mode)}
                    className={`flex-1 py-2 text-[10px] font-bold uppercase rounded transition-all ${
                      cameraMode === mode 
                        ? 'bg-gradient-to-b from-amber-700 to-amber-900 text-amber-100 shadow-lg border border-amber-500' 
                        : 'text-amber-700/70 hover:text-amber-400 hover:bg-amber-950/30'
                    }`}
                  >
                    {mode === 'FIRST_PERSON' ? '1ST' : mode === 'THIRD_PERSON' ? '3RD' : 'MAP'}
                  </button>
                ))}
              </div>
              {cameraMode === 'FIRST_PERSON' && (
                <div className="text-[9px] text-amber-600/70 text-center mt-2 italic">
                  press esc for cursor to change mode
                </div>
              )}
            </div>

            {/* Danger Meter - Red when close, Green when far */}
            <div className="space-y-2 bg-gradient-to-br from-gray-950/40 to-black/30 p-4 rounded border-2 border-gray-800/50">
              <div className="flex items-center justify-between">
                <label 
                  className="text-xs font-bold uppercase tracking-widest transition-colors duration-500"
                  style={{ 
                    color: minotaurState.distanceToPlayer < 10 ? '#ef4444' : minotaurState.distanceToPlayer < 25 ? '#f59e0b' : '#22c55e'
                  }}
                >
                  {minotaurState.distanceToPlayer < 10 ? '⚠ DANGER' : minotaurState.distanceToPlayer < 25 ? '⚡ CAUTION' : '✓ SAFE'}
                </label>
                <span className="text-xs text-gray-500 font-mono">{minotaurState.distanceToPlayer.toFixed(0)}m</span>
              </div>
              <div className="h-4 rounded-full overflow-hidden bg-black/60 border border-gray-700/50">
                 <div 
                   className="h-full rounded-full transition-all duration-500 ease-out"
                   style={{ 
                     width: `${Math.max(5, Math.min(100, (1 - minotaurState.distanceToPlayer / 50) * 100))}%`,
                     background: minotaurState.distanceToPlayer < 10 
                       ? 'linear-gradient(90deg, #dc2626, #ef4444)' 
                       : minotaurState.distanceToPlayer < 25 
                       ? 'linear-gradient(90deg, #d97706, #f59e0b)' 
                       : 'linear-gradient(90deg, #16a34a, #22c55e)',
                     boxShadow: minotaurState.distanceToPlayer < 10 ? '0 0 15px rgba(239, 68, 68, 0.6)' : 'none'
                   }}
                 />
              </div>
            </div>
          </div>
        )}

        {/* BEAST TAB */}
        {activeTab === 'BEAST' && (
          <div className="space-y-6">
            <div className="bg-gradient-to-br from-red-950/40 to-black/30 p-6 rounded border-2 border-red-800/50 flex items-center space-x-4 relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-r from-red-900/10 to-transparent animate-pulse"></div>
               <Skull className="w-12 h-12 text-red-500 relative z-10" style={{ filter: 'drop-shadow(0 0 8px rgb(239 68 68))' }} />
               <div className="relative z-10">
                 <div className="text-xs text-red-500 uppercase font-bold tracking-wider">Status</div>
                 <div className="text-xl font-black text-red-300 medieval-title">{minotaurState.state}</div>
               </div>
            </div>

            <div className="space-y-4 bg-black/30 p-4 rounded border-2 border-red-900/50">
               <div className="flex justify-between items-center text-sm border-b border-red-950 pb-2">
                 <span className="text-red-700 uppercase text-xs font-bold">Distance</span>
                 <span className="font-mono text-red-300 font-bold">{minotaurState.distanceToPlayer.toFixed(1)}m</span>
               </div>
               <div className="flex justify-between items-center text-sm border-b border-red-950 pb-2">
                 <span className="text-red-700 uppercase text-xs font-bold">Line of Sight</span>
                 <span className={`font-mono font-black ${minotaurState.hasLineOfSight ? 'text-red-400' : 'text-green-400'}`}>
                   {minotaurState.hasLineOfSight ? '⚠ YES' : '✓ NO'}
                 </span>
               </div>
               <div className="flex justify-between items-center text-sm border-b border-red-950 pb-2">
                 <span className="text-red-700 uppercase text-xs font-bold">Speed</span>
                 <span className="font-mono text-red-300">{minotaurState.speed.toFixed(2)} m/s</span>
               </div>
               <div className="flex justify-between items-center text-sm">
                 <span className="text-red-700 uppercase text-xs font-bold">Attack Rate</span>
                 <span className="font-mono text-red-300">{minotaurState.attackCooldown.toFixed(2)}s</span>
               </div>
            </div>
          </div>
        )}

      </div>
      
      {/* Footer */}
      <div className="p-3 border-t-2 border-amber-900/50 text-[9px] text-amber-800 text-center uppercase tracking-widest bg-black/40">
        ⚔ Survive the Labyrinth ⚔
      </div>
      
      {/* Decorative bottom border */}
      <div className="h-2 w-full bg-gradient-to-r from-transparent via-amber-600 to-transparent opacity-50"></div>
    </div>
  );
};
