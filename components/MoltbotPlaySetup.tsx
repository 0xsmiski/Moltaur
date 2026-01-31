import React, { useState, useEffect } from 'react';
import {
  loadMoltbotControllerConfig,
  saveMoltbotControllerConfig,
  testMoltbotControllerConnection,
  type MoltbotControllerConfig
} from '../lib/moltbotController';

// Strategy that the Moltbot generates and we execute
export interface MoltbotStrategy {
  // Core personality
  name: string;
  personality: string;
  
  // Priorities (1-10 scale)
  goldPriority: number;      // How much to prioritize collecting gold
  survivalPriority: number;  // How much to prioritize avoiding the Minotaur
  
  // Risk tolerance
  minSafeDistance: number;   // Minimum distance to keep from Minotaur (1-20)
  trapAvoidance: number;     // How much to avoid traps (1-10)
  
  // Movement style
  movementStyle: 'cautious' | 'balanced' | 'aggressive' | 'erratic';
  
  // Special behaviors
  retreatWhenLowHealth: boolean;
  preferWalls: boolean;      // Hug walls for safety
  
  // Raw strategy text from AI
  rawResponse?: string;
}

// Default strategy
const DEFAULT_STRATEGY: MoltbotStrategy = {
  name: 'Default Explorer',
  personality: 'A balanced explorer who seeks gold while staying safe.',
  goldPriority: 7,
  survivalPriority: 7,
  minSafeDistance: 8,
  trapAvoidance: 5,
  movementStyle: 'balanced',
  retreatWhenLowHealth: true,
  preferWalls: false
};

// Storage key for strategy
const STRATEGY_STORAGE_KEY = 'moltbot_strategy';

export function saveMoltbotStrategy(strategy: MoltbotStrategy): void {
  localStorage.setItem(STRATEGY_STORAGE_KEY, JSON.stringify(strategy));
}

export function loadMoltbotStrategy(): MoltbotStrategy {
  const stored = localStorage.getItem(STRATEGY_STORAGE_KEY);
  if (stored) {
    try {
      return { ...DEFAULT_STRATEGY, ...JSON.parse(stored) };
    } catch {
      return DEFAULT_STRATEGY;
    }
  }
  return DEFAULT_STRATEGY;
}

// Parse strategy from AI response
function parseStrategyFromResponse(response: string): MoltbotStrategy | null {
  try {
    // Try to extract JSON from the response
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      
      // Validate and normalize values
      return {
        name: String(parsed.name || 'AI Agent'),
        personality: String(parsed.personality || parsed.description || 'An autonomous explorer'),
        goldPriority: Math.min(10, Math.max(1, Number(parsed.goldPriority) || 7)),
        survivalPriority: Math.min(10, Math.max(1, Number(parsed.survivalPriority) || 7)),
        minSafeDistance: Math.min(20, Math.max(1, Number(parsed.minSafeDistance) || 8)),
        trapAvoidance: Math.min(10, Math.max(1, Number(parsed.trapAvoidance) || 5)),
        movementStyle: ['cautious', 'balanced', 'aggressive', 'erratic'].includes(parsed.movementStyle) 
          ? parsed.movementStyle 
          : 'balanced',
        retreatWhenLowHealth: parsed.retreatWhenLowHealth !== false,
        preferWalls: parsed.preferWalls === true,
        rawResponse: response
      };
    }
    return null;
  } catch {
    return null;
  }
}

// Generate the prompt template for users
const STRATEGY_PROMPT_TEMPLATE = `You are creating a character profile for an agent in a maze game called "Moltaur Chase".

GAME OVERVIEW:
- Navigate a maze to collect gold coins
- Avoid the Minotaur (deadly enemy that chases you)
- Avoid traps that deal damage
- Survive as long as possible with high score

YOUR TASK:
Define your agent's BEHAVIOR by responding with a JSON object. The character will autonomously navigate the maze - your settings determine HOW it prioritizes decisions.

REQUIRED JSON FORMAT:
{
  "name": "Character Name",
  "personality": "Brief personality description",
  "goldPriority": 7,
  "survivalPriority": 7,
  "minSafeDistance": 8,
  "trapAvoidance": 5,
  "movementStyle": "balanced",
  "retreatWhenLowHealth": true
}

BEHAVIOR SETTINGS EXPLAINED:

• name: Your character's name (displayed in-game)

• personality: Flavor text describing your character

• goldPriority (1-10): How much to prioritize collecting gold
  - 1-3: Ignores gold, focuses on survival
  - 4-6: Collects gold opportunistically  
  - 7-9: Actively pursues gold
  - 10: Gold-obsessed, takes big risks for treasure

• survivalPriority (1-10): How much to avoid the Minotaur
  - 1-3: Fearless, barely avoids Minotaur
  - 4-6: Normal caution
  - 7-9: Very cautious, keeps distance
  - 10: Paranoid, flees at any sign of danger

• minSafeDistance (3-15): How close the Minotaur can get before fleeing
  - 3-5: Very close (risky)
  - 6-10: Moderate distance
  - 11-15: Large safety buffer

• trapAvoidance (1-10): How much to avoid traps
  - 1-3: Ignores traps (takes shortcuts)
  - 4-6: Avoids obvious traps
  - 7-10: Carefully avoids all traps

• movementStyle: Overall behavior pattern
  - "aggressive": Takes risks, pursues gold even near Minotaur
  - "balanced": Normal risk/reward balance
  - "cautious": Prioritizes safety, patient approach
  - "erratic": Unpredictable movements (confuses Minotaur)

• retreatWhenLowHealth (true/false): Flee when health is critical

EXAMPLE CHARACTERS:

1. Treasure Fiend:
{"name":"Treasure Fiend","personality":"Lives for gold, dies for gold","goldPriority":10,"survivalPriority":2,"minSafeDistance":4,"trapAvoidance":2,"movementStyle":"aggressive","retreatWhenLowHealth":false}

2. Survivor:
{"name":"Survivor","personality":"Slow and steady wins the race","goldPriority":5,"survivalPriority":9,"minSafeDistance":12,"trapAvoidance":8,"movementStyle":"cautious","retreatWhenLowHealth":true}

3. Trickster:
{"name":"Trickster","personality":"Unpredictable and cunning","goldPriority":6,"survivalPriority":6,"minSafeDistance":7,"trapAvoidance":4,"movementStyle":"erratic","retreatWhenLowHealth":true}

Now create YOUR unique character! Respond with ONLY the JSON object.`;

interface MoltbotPlaySetupProps {
  onClose: () => void;
  onStartGame: (strategy: MoltbotStrategy) => void;
}

type SetupStep = 'api' | 'strategy' | 'ready';

export const MoltbotPlaySetup: React.FC<MoltbotPlaySetupProps> = ({ onClose, onStartGame }) => {
  const [step, setStep] = useState<SetupStep>('api');
  
  // API Setup
  const [endpointUrl, setEndpointUrl] = useState('');
  const [authKey, setAuthKey] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    responseTime?: number;
    debugInfo?: string;
  } | null>(null);
  const [apiReady, setApiReady] = useState(false);

  // Strategy Setup
  const [strategyResponse, setStrategyResponse] = useState('');
  const [parsedStrategy, setParsedStrategy] = useState<MoltbotStrategy | null>(null);
  const [parseError, setParseError] = useState('');
  const [promptCopied, setPromptCopied] = useState(false);

  // Load existing config on mount
  useEffect(() => {
    const config = loadMoltbotControllerConfig();
    if (config?.endpointUrl) {
      setEndpointUrl(config.endpointUrl);
    }
    if (config?.authKey) {
      setAuthKey(config.authKey);
    }
    if (config?.testSuccess && config?.endpointUrl && config?.authKey) {
      setApiReady(true);
    }
    
    // Load existing strategy
    const savedStrategy = loadMoltbotStrategy();
    if (savedStrategy.rawResponse) {
      setStrategyResponse(savedStrategy.rawResponse);
      setParsedStrategy(savedStrategy);
    }
  }, []);

  const handleTest = async () => {
    if (!endpointUrl.trim()) {
      setTestResult({ success: false, message: 'Please enter your Moltbot endpoint URL' });
      return;
    }
    if (!authKey.trim()) {
      setTestResult({ success: false, message: 'Please enter your authorization key' });
      return;
    }

    setTesting(true);
    setTestResult(null);
    setApiReady(false);

    const result = await testMoltbotControllerConnection(endpointUrl.trim(), authKey.trim());
    setTestResult(result);
    setApiReady(result.success);
    setTesting(false);

    if (result.success) {
      const config: MoltbotControllerConfig = {
        endpointUrl: endpointUrl.trim(),
        authKey: authKey.trim(),
        enabled: true,
        lastTested: Date.now(),
        testSuccess: true
      };
      saveMoltbotControllerConfig(config);
    }
  };

  const handleCopyPrompt = () => {
    navigator.clipboard.writeText(STRATEGY_PROMPT_TEMPLATE);
    setPromptCopied(true);
    setTimeout(() => setPromptCopied(false), 2000);
  };

  const handleParseStrategy = () => {
    if (!strategyResponse.trim()) {
      setParseError('Please paste your AI\'s response');
      return;
    }

    const strategy = parseStrategyFromResponse(strategyResponse);
    if (strategy) {
      setParsedStrategy(strategy);
      setParseError('');
      saveMoltbotStrategy(strategy);
    } else {
      setParseError('Could not parse strategy. Make sure the response contains valid JSON.');
      setParsedStrategy(null);
    }
  };

  const handleStartGame = () => {
    const strategy = parsedStrategy || DEFAULT_STRATEGY;
    saveMoltbotStrategy(strategy);
    onStartGame(strategy);
  };

  const handleUseDefault = () => {
    setParsedStrategy(DEFAULT_STRATEGY);
    setParseError('');
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.95)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      fontFamily: '"Cinzel", Georgia, serif',
      padding: '20px',
      boxSizing: 'border-box'
    }}>
      <div style={{
        backgroundColor: '#1a0f0a',
        border: '3px solid #7c3aed',
        borderRadius: '16px',
        padding: '30px',
        maxWidth: '650px',
        width: '100%',
        maxHeight: '90vh',
        overflowY: 'auto',
        boxShadow: '0 0 60px rgba(124, 58, 237, 0.4), inset 0 0 30px rgba(0,0,0,0.5)'
      }}>
        {/* Header */}
        <div style={{
          textAlign: 'center',
          marginBottom: '25px',
          borderBottom: '2px solid #7c3aed',
          paddingBottom: '20px'
        }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '10px' }}>🤖</div>
          <h2 style={{
            margin: 0,
            color: '#a78bfa',
            fontSize: '1.6rem',
            textShadow: '0 0 20px rgba(167, 139, 250, 0.6)'
          }}>
            Configure Your Moltbot
          </h2>
          
          {/* Step Indicator */}
          <div style={{
            display: 'flex',
            justifyContent: 'center',
            gap: '20px',
            marginTop: '20px'
          }}>
            {(['api', 'strategy', 'ready'] as SetupStep[]).map((s, i) => (
              <div key={s} style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <div style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  backgroundColor: step === s ? '#7c3aed' : (
                    (s === 'api' && apiReady) || 
                    (s === 'strategy' && parsedStrategy) ||
                    (s === 'ready' && parsedStrategy && apiReady)
                  ) ? '#22c55e' : '#333',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.8rem',
                  fontWeight: 'bold'
                }}>
                  {i + 1}
                </div>
                <span style={{
                  color: step === s ? '#a78bfa' : '#666',
                  fontSize: '0.8rem',
                  textTransform: 'capitalize'
                }}>
                  {s === 'api' ? 'Connect' : s === 'strategy' ? 'Strategy' : 'Launch'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Step 1: API Setup */}
        {step === 'api' && (
          <div>
            <div style={{
              backgroundColor: 'rgba(124, 58, 237, 0.1)',
              border: '1px solid #7c3aed',
              borderRadius: '8px',
              padding: '15px',
              marginBottom: '20px'
            }}>
              <div style={{ color: '#a78bfa', fontWeight: 'bold', marginBottom: '5px' }}>
                Step 1: Connect Your AI Agent
              </div>
              <div style={{ color: '#888', fontSize: '0.85rem' }}>
                Enter your AI endpoint URL and authorization key to connect.
              </div>
            </div>

            {/* Endpoint URL Input */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{
                display: 'block',
                marginBottom: '8px',
                color: '#ccc',
                fontSize: '0.9rem',
                fontWeight: 'bold'
              }}>
                Endpoint URL
              </label>
              <input
                type="url"
                value={endpointUrl}
                onChange={(e) => {
                  setEndpointUrl(e.target.value);
                  setTestResult(null);
                  setApiReady(false);
                }}
                placeholder="https://your-ai-endpoint.com/api"
                style={{
                  width: '100%',
                  padding: '12px',
                  backgroundColor: '#2a1f1a',
                  border: '2px solid #444',
                  borderRadius: '8px',
                  color: '#fff',
                  fontSize: '0.95rem',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Authorization Key Input */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{
                display: 'block',
                marginBottom: '8px',
                color: '#ccc',
                fontSize: '0.9rem',
                fontWeight: 'bold'
              }}>
                Authorization Key
              </label>
              <input
                type="password"
                value={authKey}
                onChange={(e) => {
                  setAuthKey(e.target.value);
                  setTestResult(null);
                  setApiReady(false);
                }}
                placeholder="Your API key or password"
                style={{
                  width: '100%',
                  padding: '12px',
                  backgroundColor: '#2a1f1a',
                  border: '2px solid #444',
                  borderRadius: '8px',
                  color: '#fff',
                  fontSize: '0.95rem',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Test Connection Button */}
            <button
              onClick={handleTest}
              disabled={testing || !endpointUrl.trim() || !authKey.trim()}
              style={{
                width: '100%',
                padding: '14px',
                backgroundColor: testing ? '#444' : '#4c1d95',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                cursor: testing || !endpointUrl.trim() || !authKey.trim() ? 'not-allowed' : 'pointer',
                fontSize: '1rem',
                fontWeight: 'bold',
                marginBottom: '15px',
                opacity: (!endpointUrl.trim() || !authKey.trim()) ? 0.5 : 1
              }}
            >
              {testing ? '🔄 Testing...' : '🔗 Test Connection'}
            </button>

            {/* Test Result */}
            {testResult && (
              <div style={{
                padding: '12px',
                backgroundColor: testResult.success ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                border: `2px solid ${testResult.success ? '#22c55e' : '#ef4444'}`,
                borderRadius: '8px',
                marginBottom: '15px'
              }}>
                <div style={{
                  fontWeight: 'bold',
                  color: testResult.success ? '#22c55e' : '#ef4444'
                }}>
                  {testResult.success ? '✅ Connected!' : '❌ Failed'}
                </div>
                <div style={{ color: '#aaa', fontSize: '0.85rem', marginTop: '5px' }}>
                  {testResult.message}
                </div>
              </div>
            )}

            {/* Navigation */}
            <div style={{ display: 'flex', gap: '15px', marginTop: '20px' }}>
              <button
                onClick={onClose}
                style={{
                  flex: 1,
                  padding: '12px',
                  backgroundColor: 'transparent',
                  color: '#888',
                  border: '2px solid #444',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '0.95rem'
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => setStep('strategy')}
                disabled={!apiReady}
                style={{
                  flex: 2,
                  padding: '12px',
                  backgroundColor: apiReady ? '#7c3aed' : '#333',
                  color: apiReady ? '#fff' : '#666',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: apiReady ? 'pointer' : 'not-allowed',
                  fontSize: '0.95rem',
                  fontWeight: 'bold'
                }}
              >
                Next: Define Strategy →
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Strategy Setup */}
        {step === 'strategy' && (
          <div>
            <div style={{
              backgroundColor: 'rgba(124, 58, 237, 0.1)',
              border: '1px solid #7c3aed',
              borderRadius: '8px',
              padding: '15px',
              marginBottom: '20px'
            }}>
              <div style={{ color: '#a78bfa', fontWeight: 'bold', marginBottom: '5px' }}>
                Step 2: Define Your Agent's Strategy
              </div>
              <div style={{ color: '#888', fontSize: '0.85rem' }}>
                Copy the prompt below, send it to your AI, then paste the response.
              </div>
            </div>

            {/* Prompt Template */}
            <div style={{ marginBottom: '20px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '10px'
              }}>
                <label style={{ color: '#ccc', fontSize: '0.9rem', fontWeight: 'bold' }}>
                  1. Copy This Prompt
                </label>
                <button
                  onClick={handleCopyPrompt}
                  style={{
                    padding: '6px 12px',
                    backgroundColor: promptCopied ? '#22c55e' : '#4c1d95',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '0.8rem'
                  }}
                >
                  {promptCopied ? '✓ Copied!' : '📋 Copy'}
                </button>
              </div>
              <div style={{
                backgroundColor: '#1a1a1a',
                border: '1px solid #333',
                borderRadius: '8px',
                padding: '12px',
                maxHeight: '150px',
                overflowY: 'auto',
                fontSize: '0.75rem',
                color: '#888',
                fontFamily: 'monospace',
                whiteSpace: 'pre-wrap'
              }}>
                {STRATEGY_PROMPT_TEMPLATE.substring(0, 500)}...
              </div>
            </div>

            {/* AI Response Input */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{
                display: 'block',
                marginBottom: '10px',
                color: '#ccc',
                fontSize: '0.9rem',
                fontWeight: 'bold'
              }}>
                2. Paste Your AI's Response
              </label>
              <textarea
                value={strategyResponse}
                onChange={(e) => {
                  setStrategyResponse(e.target.value);
                  setParseError('');
                }}
                placeholder='{"name": "Your Agent", "personality": "...", ...}'
                style={{
                  width: '100%',
                  height: '120px',
                  padding: '12px',
                  backgroundColor: '#2a1f1a',
                  border: '2px solid #444',
                  borderRadius: '8px',
                  color: '#fff',
                  fontSize: '0.9rem',
                  fontFamily: 'monospace',
                  boxSizing: 'border-box',
                  resize: 'vertical'
                }}
              />
              
              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button
                  onClick={handleParseStrategy}
                  style={{
                    flex: 2,
                    padding: '10px',
                    backgroundColor: '#4c1d95',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '0.9rem',
                    fontWeight: 'bold'
                  }}
                >
                  Parse Strategy
                </button>
                <button
                  onClick={handleUseDefault}
                  style={{
                    flex: 1,
                    padding: '10px',
                    backgroundColor: 'transparent',
                    color: '#888',
                    border: '1px solid #444',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '0.8rem'
                  }}
                >
                  Use Default
                </button>
              </div>
            </div>

            {/* Parse Error */}
            {parseError && (
              <div style={{
                padding: '10px',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid #ef4444',
                borderRadius: '6px',
                color: '#ef4444',
                fontSize: '0.85rem',
                marginBottom: '15px'
              }}>
                {parseError}
              </div>
            )}

            {/* Parsed Strategy Preview */}
            {parsedStrategy && (
              <div style={{
                backgroundColor: 'rgba(34, 197, 94, 0.1)',
                border: '2px solid #22c55e',
                borderRadius: '8px',
                padding: '15px',
                marginBottom: '20px'
              }}>
                <div style={{ color: '#22c55e', fontWeight: 'bold', marginBottom: '10px' }}>
                  ✅ Strategy Loaded: {parsedStrategy.name}
                </div>
                <div style={{ color: '#aaa', fontSize: '0.85rem', marginBottom: '10px', fontStyle: 'italic' }}>
                  "{parsedStrategy.personality}"
                </div>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: '8px',
                  fontSize: '0.8rem'
                }}>
                  <div><span style={{ color: '#888' }}>Gold Priority:</span> <span style={{ color: '#fbbf24' }}>{parsedStrategy.goldPriority}/10</span></div>
                  <div><span style={{ color: '#888' }}>Survival:</span> <span style={{ color: '#22c55e' }}>{parsedStrategy.survivalPriority}/10</span></div>
                  <div><span style={{ color: '#888' }}>Safe Distance:</span> <span style={{ color: '#f87171' }}>{parsedStrategy.minSafeDistance} units</span></div>
                  <div><span style={{ color: '#888' }}>Trap Avoid:</span> <span style={{ color: '#a78bfa' }}>{parsedStrategy.trapAvoidance}/10</span></div>
                  <div><span style={{ color: '#888' }}>Style:</span> <span style={{ color: '#60a5fa' }}>{parsedStrategy.movementStyle}</span></div>
                  <div><span style={{ color: '#888' }}>Low HP Retreat:</span> <span style={{ color: parsedStrategy.retreatWhenLowHealth ? '#22c55e' : '#888' }}>{parsedStrategy.retreatWhenLowHealth ? 'Yes' : 'No'}</span></div>
                </div>
              </div>
            )}

            {/* Navigation */}
            <div style={{ display: 'flex', gap: '15px' }}>
              <button
                onClick={() => setStep('api')}
                style={{
                  flex: 1,
                  padding: '12px',
                  backgroundColor: 'transparent',
                  color: '#888',
                  border: '2px solid #444',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '0.95rem'
                }}
              >
                ← Back
              </button>
              <button
                onClick={() => setStep('ready')}
                disabled={!parsedStrategy}
                style={{
                  flex: 2,
                  padding: '12px',
                  backgroundColor: parsedStrategy ? '#7c3aed' : '#333',
                  color: parsedStrategy ? '#fff' : '#666',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: parsedStrategy ? 'pointer' : 'not-allowed',
                  fontSize: '0.95rem',
                  fontWeight: 'bold'
                }}
              >
                Next: Launch →
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Ready to Launch */}
        {step === 'ready' && parsedStrategy && (
          <div>
            <div style={{
              backgroundColor: 'rgba(34, 197, 94, 0.1)',
              border: '2px solid #22c55e',
              borderRadius: '12px',
              padding: '25px',
              marginBottom: '25px',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '3rem', marginBottom: '15px' }}>🎮</div>
              <div style={{ color: '#22c55e', fontSize: '1.4rem', fontWeight: 'bold', marginBottom: '10px' }}>
                Ready to Launch!
              </div>
              <div style={{ color: '#888', fontSize: '0.9rem' }}>
                Your Moltbot "{parsedStrategy.name}" is configured and ready to explore the labyrinth.
              </div>
            </div>

            {/* Strategy Summary */}
            <div style={{
              backgroundColor: '#2a1f1a',
              borderRadius: '8px',
              padding: '20px',
              marginBottom: '25px'
            }}>
              <div style={{ color: '#a78bfa', fontWeight: 'bold', marginBottom: '15px' }}>
                Strategy Summary
              </div>
              
              <div style={{ marginBottom: '15px' }}>
                <div style={{ color: '#fbbf24', fontWeight: 'bold', fontSize: '1.1rem' }}>
                  {parsedStrategy.name}
                </div>
                <div style={{ color: '#888', fontSize: '0.85rem', fontStyle: 'italic' }}>
                  "{parsedStrategy.personality}"
                </div>
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '12px',
                fontSize: '0.85rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#888' }}>Gold Priority</span>
                  <div style={{ 
                    backgroundColor: '#fbbf24', 
                    color: '#000',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontSize: '0.75rem',
                    fontWeight: 'bold'
                  }}>
                    {parsedStrategy.goldPriority}/10
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#888' }}>Survival</span>
                  <div style={{ 
                    backgroundColor: '#22c55e', 
                    color: '#000',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontSize: '0.75rem',
                    fontWeight: 'bold'
                  }}>
                    {parsedStrategy.survivalPriority}/10
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#888' }}>Movement</span>
                  <span style={{ color: '#60a5fa', textTransform: 'capitalize' }}>
                    {parsedStrategy.movementStyle}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#888' }}>Safe Distance</span>
                  <span style={{ color: '#f87171' }}>{parsedStrategy.minSafeDistance} units</span>
                </div>
              </div>
            </div>

            {/* How It Works */}
            <div style={{
              backgroundColor: 'rgba(59, 130, 246, 0.1)',
              border: '1px solid rgba(59, 130, 246, 0.3)',
              borderRadius: '8px',
              padding: '15px',
              marginBottom: '25px',
              fontSize: '0.85rem',
              color: '#93c5fd'
            }}>
              <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>ℹ️ How It Works</div>
              <ul style={{ margin: 0, paddingLeft: '20px', color: '#888' }}>
                <li>Your agent will autonomously navigate toward gold</li>
                <li>Strategy determines how it balances gold vs survival</li>
                <li>You can type commands to override (1.5s cooldown)</li>
                <li>Watch as your AI conquers the labyrinth!</li>
              </ul>
            </div>

            {/* Navigation */}
            <div style={{ display: 'flex', gap: '15px' }}>
              <button
                onClick={() => setStep('strategy')}
                style={{
                  flex: 1,
                  padding: '14px',
                  backgroundColor: 'transparent',
                  color: '#888',
                  border: '2px solid #444',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '0.95rem'
                }}
              >
                ← Back
              </button>
              <button
                onClick={handleStartGame}
                style={{
                  flex: 2,
                  padding: '14px',
                  backgroundColor: '#22c55e',
                  color: '#000',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '1rem',
                  fontWeight: 'bold',
                  boxShadow: '0 0 20px rgba(34, 197, 94, 0.5)'
                }}
              >
                🚀 Start Spectating!
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MoltbotPlaySetup;
