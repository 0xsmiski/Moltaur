import React, { useEffect, useState } from 'react';
import type { MoltbotResponse } from '../lib/playerMoltbot';

interface MoltbotAdviceProps {
  advice: MoltbotResponse | null;
  isEnabled: boolean;
}

export const MoltbotAdvice: React.FC<MoltbotAdviceProps> = ({ advice, isEnabled }) => {
  const [visible, setVisible] = useState(false);
  const [displayedAdvice, setDisplayedAdvice] = useState<MoltbotResponse | null>(null);

  useEffect(() => {
    if (advice && advice.message !== displayedAdvice?.message) {
      setDisplayedAdvice(advice);
      setVisible(true);
      
      // Auto-hide after 5 seconds for low urgency, longer for critical
      const hideDelay = advice.urgency === 'critical' ? 8000 : 
                        advice.urgency === 'high' ? 6000 : 5000;
      
      const timer = setTimeout(() => {
        setVisible(false);
      }, hideDelay);
      
      return () => clearTimeout(timer);
    }
  }, [advice, displayedAdvice?.message]);

  if (!isEnabled || !displayedAdvice || !visible) {
    return null;
  }

  const urgencyColors = {
    low: { bg: 'rgba(59, 130, 246, 0.15)', border: '#3b82f6', text: '#93c5fd' },
    medium: { bg: 'rgba(234, 179, 8, 0.15)', border: '#eab308', text: '#fde047' },
    high: { bg: 'rgba(249, 115, 22, 0.15)', border: '#f97316', text: '#fdba74' },
    critical: { bg: 'rgba(239, 68, 68, 0.15)', border: '#ef4444', text: '#fca5a5' }
  };

  const colors = urgencyColors[displayedAdvice.urgency || 'low'];

  const directionArrows: Record<string, string> = {
    north: '⬆️',
    south: '⬇️',
    east: '➡️',
    west: '⬅️',
    northeast: '↗️',
    northwest: '↖️',
    southeast: '↘️',
    southwest: '↙️'
  };

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '120px',
        left: '50%',
        transform: 'translateX(-50%)',
        maxWidth: '400px',
        width: '90%',
        backgroundColor: colors.bg,
        border: `2px solid ${colors.border}`,
        borderRadius: '12px',
        padding: '15px 20px',
        zIndex: 100,
        fontFamily: '"Cinzel", Georgia, serif',
        backdropFilter: 'blur(10px)',
        animation: 'slideUp 0.3s ease-out',
        boxShadow: `0 0 20px ${colors.border}40`
      }}
    >
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        marginBottom: '10px',
        fontSize: '0.8rem',
        color: colors.text,
        opacity: 0.8
      }}>
        <span>🤖</span>
        <span>Moltbot Advisor</span>
        {displayedAdvice.urgency === 'critical' && (
          <span style={{
            backgroundColor: '#ef4444',
            color: '#fff',
            padding: '2px 8px',
            borderRadius: '4px',
            fontSize: '0.7rem',
            fontWeight: 'bold',
            animation: 'pulse 1s infinite'
          }}>
            URGENT
          </span>
        )}
      </div>

      {/* Message */}
      <div style={{
        color: '#fff',
        fontSize: '1rem',
        lineHeight: '1.4',
        marginBottom: displayedAdvice.navigation ? '12px' : '0'
      }}>
        {displayedAdvice.message}
      </div>

      {/* Navigation Suggestion */}
      {displayedAdvice.navigation && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '10px',
          backgroundColor: 'rgba(0, 0, 0, 0.3)',
          borderRadius: '8px',
          marginTop: '10px'
        }}>
          <span style={{ fontSize: '1.5rem' }}>
            {directionArrows[displayedAdvice.navigation.suggestedDirection] || '🧭'}
          </span>
          <div>
            <div style={{ color: colors.text, fontWeight: 'bold', fontSize: '0.9rem' }}>
              Head {displayedAdvice.navigation.suggestedDirection}
            </div>
            {displayedAdvice.navigation.reason && (
              <div style={{ color: '#aaa', fontSize: '0.8rem' }}>
                {displayedAdvice.navigation.reason}
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateX(-50%) translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
          }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
};

export default MoltbotAdvice;
