import React, { useRef, useState, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, useGLTF, Environment, ContactShadows, Float } from '@react-three/drei';
import * as THREE from 'three';

// 3D Model Component for User/Knight
const KnightModel: React.FC<{ position: [number, number, number] }> = ({ position }) => {
  const groupRef = useRef<THREE.Group>(null);
  const { scene } = useGLTF('/user.glb');
  const clonedScene = React.useMemo(() => scene.clone(), [scene]);
  
  // Slow auto-rotation
  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += 0.003;
    }
  });
  
  return (
    <Float speed={2} rotationIntensity={0.2} floatIntensity={0.5}>
      <group ref={groupRef} position={position}>
        <primitive 
          object={clonedScene} 
          scale={1.8}
          castShadow
          receiveShadow
        />
        {/* Golden glow for the knight */}
        <pointLight position={[0, 2, 0]} color="#ffd700" intensity={2} distance={8} decay={2} />
      </group>
    </Float>
  );
};

// 3D Model Component for Minotaur
const MinotaurModel: React.FC<{ position: [number, number, number] }> = ({ position }) => {
  const groupRef = useRef<THREE.Group>(null);
  const { scene } = useGLTF('/badguy.glb');
  const clonedScene = React.useMemo(() => scene.clone(), [scene]);
  
  // Slow auto-rotation (opposite direction)
  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y -= 0.003;
    }
  });
  
  return (
    <Float speed={1.5} rotationIntensity={0.3} floatIntensity={0.4}>
      <group ref={groupRef} position={position}>
        <primitive 
          object={clonedScene} 
          scale={2.8}
          castShadow
          receiveShadow
        />
        {/* Red menacing glow for the Minotaur */}
        <pointLight position={[0, 3, 0]} color="#ff3333" intensity={3} distance={10} decay={2} />
      </group>
    </Float>
  );
};

// Torch decoration for scene
const SceneTorch: React.FC<{ position: [number, number, number] }> = ({ position }) => {
  const lightRef = useRef<THREE.PointLight>(null);
  
  useFrame((state) => {
    if (lightRef.current) {
      const flicker = 0.8 + Math.sin(state.clock.elapsedTime * 10) * 0.2;
      lightRef.current.intensity = 5 * flicker;
    }
  });
  
  return (
    <group position={position}>
      <pointLight ref={lightRef} color="#ff8844" intensity={5} distance={15} decay={2} />
      <mesh position={[0, 0, 0]}>
        <cylinderGeometry args={[0.08, 0.12, 0.8, 8]} />
        <meshStandardMaterial color="#4a3728" />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <sphereGeometry args={[0.15]} />
        <meshStandardMaterial color="#ff8844" emissive="#ff6600" emissiveIntensity={2} />
      </mesh>
    </group>
  );
};

// Loading placeholder
const LoadingFallback = () => (
  <mesh>
    <boxGeometry args={[1, 2, 1]} />
    <meshStandardMaterial color="#8b4513" />
  </mesh>
);

interface LandingPageProps {
  onPlayYourself: () => void;
  onBringMoltbot: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onPlayYourself, onBringMoltbot }) => {
  const [hoveredButton, setHoveredButton] = useState<string | null>(null);

  return (
    <div 
      className="absolute inset-0 z-50 flex flex-col"
      style={{ 
        background: 'linear-gradient(135deg, #0a0604 0%, #1a0f0a 30%, #2d1810 50%, #1a0f0a 70%, #0a0604 100%)'
      }}
    >
      {/* Decorative top border */}
      <div className="h-2 bg-gradient-to-r from-transparent via-amber-600 to-transparent"></div>
      <div className="h-0.5 bg-gradient-to-r from-amber-900 via-amber-400 to-amber-900"></div>
      
      {/* Header with Title - reduced height by 5% */}
      <div className="text-center pt-6 pb-3 relative">
        {/* Decorative corner elements */}
        <div className="absolute top-4 left-4 text-amber-700 text-4xl opacity-50">⚔</div>
        <div className="absolute top-4 right-4 text-amber-700 text-4xl opacity-50">⚔</div>
        
        <h1 
          className="medieval-title text-6xl md:text-7xl font-black text-amber-400 tracking-[0.2em] mb-2 animate-pulse"
          style={{ 
            textShadow: '0 0 40px rgba(217, 119, 6, 0.8), 0 0 80px rgba(217, 119, 6, 0.4), 4px 4px 8px rgba(0,0,0,0.9)',
            letterSpacing: '0.15em'
          }}
        >
          MOLTAUR
        </h1>
        <p 
          className="text-amber-600 text-lg tracking-widest uppercase font-semibold"
          style={{ fontFamily: 'Cinzel, serif', textShadow: '2px 2px 4px rgba(0,0,0,0.8)' }}
        >
          ⚔ Survive the Labyrinth • Outsmart the Beast • Claim the Gold ⚔
        </p>
        <p 
          className="text-amber-800 text-sm mt-2 tracking-wide"
          style={{ fontFamily: 'Cinzel, serif' }}
        >
          A Moltbot-Powered Minotaur Hunts You Through Endless Mazes
        </p>
      </div>

      {/* 3D Model Showcase - reduced min-height by 5% */}
      <div className="flex-1 relative min-h-[285px]">
        <Canvas shadows camera={{ position: [0, 2, 10], fov: 50 }}>
          <ambientLight intensity={0.3} />
          <hemisphereLight args={['#ffa500', '#1a0f0a', 0.6]} />
          
          {/* Dramatic spotlights */}
          <spotLight 
            position={[-8, 10, 5]} 
            angle={0.4} 
            penumbra={0.5} 
            intensity={3} 
            color="#ffd700" 
            castShadow 
          />
          <spotLight 
            position={[8, 10, 5]} 
            angle={0.4} 
            penumbra={0.5} 
            intensity={3} 
            color="#ff4444" 
            castShadow 
          />
          
          <fog attach="fog" args={['#1a0f0a', 8, 25]} />
          
          <Suspense fallback={<LoadingFallback />}>
            {/* Knight (Player) on the left - moved further apart */}
            <KnightModel position={[-5, -1.5, 0]} />
            
            {/* Minotaur on the right - moved further apart */}
            <MinotaurModel position={[5, -0.5, 0]} />
            
            {/* Torches - adjusted for wider spacing */}
            <SceneTorch position={[-7.5, 0, -2]} />
            <SceneTorch position={[7.5, 0, -2]} />
          </Suspense>
          
          <ContactShadows 
            position={[0, -2.5, 0]} 
            opacity={0.6} 
            scale={20} 
            blur={2} 
            far={4} 
            color="#000000"
          />
          
          {/* User can control/spin the models */}
          <OrbitControls 
            enableZoom={false} 
            enablePan={false}
            minPolarAngle={Math.PI / 3}
            maxPolarAngle={Math.PI / 2}
            autoRotate
            autoRotateSpeed={0.3}
          />
        </Canvas>
        
        {/* VS Badge */}
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div 
            className="medieval-title text-5xl font-black text-amber-500 animate-pulse"
            style={{ 
              textShadow: '0 0 30px rgba(217, 119, 6, 0.8), 0 0 60px rgba(217, 119, 6, 0.4), 3px 3px 6px rgba(0,0,0,0.9)'
            }}
          >
            VS
          </div>
        </div>
        
        {/* Character Labels */}
        <div className="absolute bottom-8 left-1/4 transform -translate-x-1/2 text-center pointer-events-none">
          <div 
            className="medieval-title text-2xl font-bold text-amber-300"
            style={{ textShadow: '0 0 10px rgba(217, 119, 6, 0.6), 2px 2px 4px rgba(0,0,0,0.9)' }}
          >
            THE WARRIOR
          </div>
          <div className="text-amber-600 text-xs uppercase tracking-wider mt-1" style={{ fontFamily: 'Cinzel, serif' }}>
            Your Champion
          </div>
        </div>
        
        <div className="absolute bottom-8 right-1/4 transform translate-x-1/2 text-center pointer-events-none">
          <div 
            className="medieval-title text-2xl font-bold text-red-400"
            style={{ textShadow: '0 0 10px rgba(220, 38, 38, 0.6), 2px 2px 4px rgba(0,0,0,0.9)' }}
          >
            THE MOLTAUR
          </div>
            <div className="text-red-600 text-xs uppercase tracking-wider mt-1" style={{ fontFamily: 'Cinzel, serif' }}>
            Moltbot-Powered Beast
          </div>
        </div>
        
        {/* Hint to spin */}
        <div className="absolute top-4 left-1/2 transform -translate-x-1/2 text-center pointer-events-none">
          <div className="text-amber-700/70 text-xs uppercase tracking-wider animate-pulse" style={{ fontFamily: 'Cinzel, serif' }}>
            ✦ Drag to rotate • Auto-spinning ✦
          </div>
        </div>
      </div>

      {/* Game Info Cards - reduced vertical padding */}
      <div className="px-8 py-3">
        <div className="max-w-4xl mx-auto grid grid-cols-3 gap-4">
          <div className="bg-black/40 p-4 rounded-lg border border-amber-800/50 text-center backdrop-blur-sm">
            <div className="text-3xl mb-2">🏰</div>
            <div className="text-amber-400 font-bold uppercase text-sm" style={{ fontFamily: 'Cinzel, serif' }}>Infinite Mazes</div>
            <div className="text-amber-700 text-xs mt-1">Procedurally generated labyrinths that grow more complex</div>
          </div>
          <div className="bg-black/40 p-4 rounded-lg border border-red-800/50 text-center backdrop-blur-sm">
            <div className="text-3xl mb-2">🤖</div>
            <div className="text-red-400 font-bold uppercase text-sm" style={{ fontFamily: 'Cinzel, serif' }}>AI Nemesis</div>
            <div className="text-red-700 text-xs mt-1">Moltbot-powered Minotaur that learns and adapts</div>
          </div>
          <div className="bg-black/40 p-4 rounded-lg border border-yellow-800/50 text-center backdrop-blur-sm">
            <div className="text-3xl mb-2">💰</div>
            <div className="text-yellow-400 font-bold uppercase text-sm" style={{ fontFamily: 'Cinzel, serif' }}>Collect Gold</div>
            <div className="text-yellow-700 text-xs mt-1">Race to gather treasure while evading the beast</div>
          </div>
        </div>
      </div>

      {/* Action Buttons - reduced bottom padding */}
      <div className="px-8 pb-6">
        <div className="max-w-2xl mx-auto">
          <div className="grid grid-cols-2 gap-6">
            {/* Play Yourself Button */}
            <button
              onClick={onPlayYourself}
              onMouseEnter={() => setHoveredButton('play')}
              onMouseLeave={() => setHoveredButton(null)}
              className="relative group py-5 px-8 rounded-lg border-4 border-amber-600 transition-all duration-300 overflow-hidden"
              style={{
                background: hoveredButton === 'play' 
                  ? 'linear-gradient(180deg, #b45309 0%, #92400e 50%, #78350f 100%)'
                  : 'linear-gradient(180deg, #78350f 0%, #451a03 50%, #1c0f03 100%)',
                boxShadow: hoveredButton === 'play'
                  ? '0 0 40px rgba(217, 119, 6, 0.8), inset 0 0 20px rgba(217, 119, 6, 0.3)'
                  : '0 0 20px rgba(217, 119, 6, 0.4), inset 0 0 10px rgba(0,0,0,0.5)',
                transform: hoveredButton === 'play' ? 'scale(1.02)' : 'scale(1)'
              }}
            >
              <div className="absolute inset-0 bg-gradient-to-t from-transparent via-amber-500/10 to-amber-400/20 opacity-0 group-hover:opacity-100 transition-opacity"></div>
              <div className="relative z-10">
                <div className="text-4xl mb-2">⚔️</div>
                <div 
                  className="medieval-title text-xl font-black text-amber-100 tracking-wider"
                  style={{ textShadow: '2px 2px 4px rgba(0,0,0,0.8)' }}
                >
                  PLAY YOURSELF
                </div>
                <div className="text-amber-400 text-xs uppercase tracking-wider mt-2" style={{ fontFamily: 'Cinzel, serif' }}>
                  Enter the Labyrinth with your Wallet
                </div>
              </div>
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-amber-500 to-transparent"></div>
            </button>

            {/* Bring Your Moltbot Button */}
            <button
              onClick={onBringMoltbot}
              onMouseEnter={() => setHoveredButton('moltbot')}
              onMouseLeave={() => setHoveredButton(null)}
              className="relative group py-5 px-8 rounded-lg border-4 border-purple-700 transition-all duration-300 overflow-hidden"
              style={{
                background: hoveredButton === 'moltbot' 
                  ? 'linear-gradient(180deg, #6b21a8 0%, #581c87 50%, #3b0764 100%)'
                  : 'linear-gradient(180deg, #3b0764 0%, #1e1b4b 50%, #0c0a1d 100%)',
                boxShadow: hoveredButton === 'moltbot'
                  ? '0 0 40px rgba(147, 51, 234, 0.8), inset 0 0 20px rgba(147, 51, 234, 0.3)'
                  : '0 0 20px rgba(147, 51, 234, 0.4), inset 0 0 10px rgba(0,0,0,0.5)',
                transform: hoveredButton === 'moltbot' ? 'scale(1.02)' : 'scale(1)'
              }}
            >
              {/* Beta Label */}
              <div className="absolute top-2 right-2 z-20">
                <span 
                  className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full"
                  style={{
                    background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                    color: '#1c1917',
                    boxShadow: '0 0 10px rgba(245, 158, 11, 0.5)'
                  }}
                >
                  Beta
                </span>
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-transparent via-purple-500/10 to-purple-400/20 opacity-0 group-hover:opacity-100 transition-opacity"></div>
              <div className="relative z-10">
                <div className="text-4xl mb-2">🤖</div>
                <div 
                  className="medieval-title text-xl font-black text-purple-100 tracking-wider"
                  style={{ textShadow: '2px 2px 4px rgba(0,0,0,0.8)' }}
                >
                  BRING YOUR MOLTBOT
                </div>
                <div className="text-purple-400 text-xs uppercase tracking-wider mt-2" style={{ fontFamily: 'Cinzel, serif' }}>
                  Let Your AI Agent Play for You
                </div>
              </div>
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-purple-500 to-transparent"></div>
            </button>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center pb-4">
        <div className="text-amber-900 text-xs" style={{ fontFamily: 'Cinzel, serif' }}>
          ✦ Powered by Moltbot •
        </div>
      </div>
      
      {/* Decorative bottom border */}
      <div className="h-0.5 bg-gradient-to-r from-amber-900 via-amber-400 to-amber-900"></div>
      <div className="h-2 bg-gradient-to-r from-transparent via-amber-600 to-transparent"></div>

    </div>
  );
};

// Preload models
useGLTF.preload('/user.glb');
useGLTF.preload('/badguy.glb');
