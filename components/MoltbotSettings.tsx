import React, { useState, useEffect } from 'react';
import {
  loadPlayerMoltbotConfig,
  savePlayerMoltbotConfig,
  clearPlayerMoltbotConfig,
  testPlayerMoltbotConnection,
  type PlayerMoltbotConfig
} from '../lib/playerMoltbot';

interface MoltbotSettingsProps {
  onClose: () => void;
  onConfigChange?: () => void;
}

export const MoltbotSettings: React.FC<MoltbotSettingsProps> = ({ onClose, onConfigChange }) => {
  const [endpointUrl, setEndpointUrl] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [pureMode, setPureMode] = useState(true); // Pure mode = no AI
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    responseTime?: number;
  } | null>(null);
  const [saved, setSaved] = useState(false);

  // Load config on mount
  useEffect(() => {
    const config = loadPlayerMoltbotConfig();
    if (config) {
      setEndpointUrl(config.endpointUrl || '');
      setEnabled(config.enabled);
      setPureMode(!config.enabled);
    }
  }, []);

  const handleTest = async () => {
    if (!endpointUrl.trim()) {
      setTestResult({ success: false, message: 'Please enter a Moltbot endpoint URL' });
      return;
    }

    setTesting(true);
    setTestResult(null);

    const result = await testPlayerMoltbotConnection(endpointUrl.trim());
    setTestResult(result);
    setTesting(false);
  };

  const handleSave = () => {
    const config: PlayerMoltbotConfig = {
      endpointUrl: endpointUrl.trim(),
      enabled: !pureMode && !!endpointUrl.trim(),
      lastTested: testResult?.success ? Date.now() : undefined,
      testSuccess: testResult?.success
    };

    savePlayerMoltbotConfig(config);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onConfigChange?.();
  };

  const handleClear = () => {
    clearPlayerMoltbotConfig();
    setEndpointUrl('');
    setEnabled(false);
    setPureMode(true);
    setTestResult(null);
    onConfigChange?.();
  };

  const handlePureModeChange = (isPure: boolean) => {
    setPureMode(isPure);
    setEnabled(!isPure && !!endpointUrl.trim());
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.85)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      fontFamily: '"Cinzel", Georgia, serif'
    }}>
      <div style={{
        backgroundColor: '#1a1a1a',
        border: '2px solid #8b4513',
        borderRadius: '12px',
        padding: '30px',
        maxWidth: '500px',
        width: '90%',
        boxShadow: '0 0 30px rgba(139, 69, 19, 0.5)'
      }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '25px',
          borderBottom: '1px solid #333',
          paddingBottom: '15px'
        }}>
          <h2 style={{
            margin: 0,
            color: '#ffd700',
            fontSize: '1.5rem',
            textShadow: '0 0 10px rgba(255, 215, 0, 0.5)'
          }}>
            🤖 Your Moltbot Agent
          </h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#888',
              fontSize: '1.5rem',
              cursor: 'pointer',
              padding: '5px'
            }}
          >
            ✕
          </button>
        </div>

        {/* Pure Mode Toggle */}
        <div style={{
          marginBottom: '25px',
          padding: '15px',
          backgroundColor: pureMode ? 'rgba(100, 100, 100, 0.2)' : 'rgba(139, 69, 19, 0.2)',
          borderRadius: '8px',
          border: `1px solid ${pureMode ? '#555' : '#8b4513'}`
        }}>
          <label style={{
            display: 'flex',
            alignItems: 'center',
            cursor: 'pointer',
            color: '#fff'
          }}>
            <input
              type="checkbox"
              checked={pureMode}
              onChange={(e) => handlePureModeChange(e.target.checked)}
              style={{
                width: '20px',
                height: '20px',
                marginRight: '12px',
                cursor: 'pointer'
              }}
            />
            <div>
              <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>
                ⚔️ Pure Mode
              </div>
              <div style={{ fontSize: '0.85rem', color: '#aaa' }}>
                Play without AI assistance - rely only on your own skills
              </div>
            </div>
          </label>
        </div>

        {/* Moltbot Configuration (hidden in pure mode) */}
        {!pureMode && (
          <>
            <div style={{ marginBottom: '20px' }}>
              <label style={{
                display: 'block',
                marginBottom: '8px',
                color: '#ccc',
                fontSize: '0.9rem'
              }}>
                Moltbot Endpoint URL
              </label>
              <input
                type="url"
                value={endpointUrl}
                onChange={(e) => {
                  setEndpointUrl(e.target.value);
                  setTestResult(null);
                }}
                placeholder="https://your-moltbot.example.com/api/chat"
                style={{
                  width: '100%',
                  padding: '12px',
                  backgroundColor: '#2a2a2a',
                  border: '1px solid #444',
                  borderRadius: '6px',
                  color: '#fff',
                  fontSize: '0.95rem',
                  boxSizing: 'border-box'
                }}
              />
              <div style={{
                marginTop: '8px',
                fontSize: '0.8rem',
                color: '#888'
              }}>
                Your Moltbot will receive game state and provide navigation/strategy advice
              </div>
            </div>

            {/* Test Connection Button */}
            <div style={{ marginBottom: '20px' }}>
              <button
                onClick={handleTest}
                disabled={testing || !endpointUrl.trim()}
                style={{
                  padding: '10px 20px',
                  backgroundColor: testing ? '#444' : '#2563eb',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: testing || !endpointUrl.trim() ? 'not-allowed' : 'pointer',
                  fontSize: '0.9rem',
                  marginRight: '10px',
                  opacity: !endpointUrl.trim() ? 0.5 : 1
                }}
              >
                {testing ? '🔄 Testing...' : '🔗 Test Connection'}
              </button>
            </div>

            {/* Test Result */}
            {testResult && (
              <div style={{
                padding: '12px',
                backgroundColor: testResult.success ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                border: `1px solid ${testResult.success ? '#22c55e' : '#ef4444'}`,
                borderRadius: '6px',
                marginBottom: '20px',
                fontSize: '0.9rem',
                color: testResult.success ? '#22c55e' : '#ef4444'
              }}>
                <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>
                  {testResult.success ? '✅ Connection Successful' : '❌ Connection Failed'}
                </div>
                <div style={{ color: '#ccc' }}>{testResult.message}</div>
                {testResult.responseTime && (
                  <div style={{ color: '#888', fontSize: '0.8rem', marginTop: '4px' }}>
                    Response time: {testResult.responseTime}ms
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* API Contract Info */}
        {!pureMode && (
          <details style={{
            marginBottom: '20px',
            padding: '12px',
            backgroundColor: 'rgba(50, 50, 50, 0.5)',
            borderRadius: '6px',
            color: '#aaa',
            fontSize: '0.85rem'
          }}>
            <summary style={{ cursor: 'pointer', color: '#ccc', marginBottom: '10px' }}>
              📖 Moltbot API Requirements
            </summary>
            <div style={{ marginTop: '10px' }}>
              <p style={{ margin: '0 0 10px 0' }}>
                Your Moltbot endpoint should accept POST requests with:
              </p>
              <pre style={{
                backgroundColor: '#1a1a1a',
                padding: '10px',
                borderRadius: '4px',
                overflow: 'auto',
                fontSize: '0.8rem'
              }}>
{`{
  "gameState": {
    "playerPosition": { "x": 12.5, "z": 8.3 },
    "minotaurDistance": 15.2,
    "minotaurDirection": "north",
    "health": 2,
    "goldCollected": 5,
    ...
  }
}`}
              </pre>
              <p style={{ margin: '10px 0' }}>And respond with:</p>
              <pre style={{
                backgroundColor: '#1a1a1a',
                padding: '10px',
                borderRadius: '4px',
                overflow: 'auto',
                fontSize: '0.8rem'
              }}>
{`{
  "message": "Your advice here",
  "navigation": {
    "suggestedDirection": "east"
  },
  "urgency": "medium"
}`}
              </pre>
            </div>
          </details>
        )}

        {/* Action Buttons */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: '10px',
          borderTop: '1px solid #333',
          paddingTop: '20px'
        }}>
          <button
            onClick={handleClear}
            style={{
              padding: '10px 20px',
              backgroundColor: 'transparent',
              color: '#888',
              border: '1px solid #444',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '0.9rem'
            }}
          >
            Clear Config
          </button>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={onClose}
              style={{
                padding: '10px 20px',
                backgroundColor: 'transparent',
                color: '#ccc',
                border: '1px solid #555',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '0.9rem'
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              style={{
                padding: '10px 25px',
                backgroundColor: saved ? '#22c55e' : '#8b4513',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '0.9rem',
                fontWeight: 'bold',
                transition: 'background-color 0.3s'
              }}
            >
              {saved ? '✓ Saved!' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MoltbotSettings;
