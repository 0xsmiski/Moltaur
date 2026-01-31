import { MOLTBOT_API_CONFIG } from './moltbot-config';

/**
 * MOLTBOT API CLIENT
 * ==================
 * This module provides the backend for the Moltbot system.
 * Uses secure API endpoints via direct fetch.
 * All external branding refers to "Moltbot" only.
 */

// Get API key from environment
const apiKey = import.meta.env.VITE_OPENAI_API_KEY as string | undefined;

// Debug mode only in development
if (import.meta.env.DEV) {
  console.log('🔑 API Key loaded:', apiKey ? `${apiKey.substring(0, 12)}...` : 'NOT FOUND');
  console.log('🤖 Moltbot System:', apiKey ? '✅ Ready' : '⚠️ Fallback mode');
}

/**
 * Moltbot API wrapper
 * Powers the features of the game using secure API endpoints
 */
export const openaiAPI = {
  /**
   * Generate a chat completion using Moltbot
   * @param messages - Array of chat messages
   * @param options - Optional configuration (temperature, max_tokens, etc.)
   * @returns The response text
   */
  async chat(
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    options?: {
      temperature?: number;
      max_tokens?: number;
      model?: string;
    }
  ): Promise<string> {
    if (!apiKey) {
      throw new Error('Moltbot not initialized. API key not found.');
    }

    try {
      const response = await fetch(`${MOLTBOT_API_CONFIG.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'https://minotaur-chase.app',
          'X-Title': 'Minotaur Chase',
        },
        body: JSON.stringify({
          model: options?.model || MOLTBOT_API_CONFIG.model,
          messages: messages,
          temperature: options?.temperature ?? MOLTBOT_API_CONFIG.defaultTemperature,
          max_tokens: options?.max_tokens ?? MOLTBOT_API_CONFIG.defaultMaxTokens,
        }),
      });

      if (!response.ok) {
        const errorData = await response.text();
        console.error('Moltbot API Error Response:', response.status, errorData);
        throw new Error(`Moltbot API error: ${response.status} - ${errorData}`);
      }

      const data = await response.json();
      return data.choices?.[0]?.message?.content || 'No response generated';
    } catch (error) {
      console.error('Moltbot Error:', error);
      throw error;
    }
  },

  /**
   * Generate a streaming chat completion (simplified non-streaming for now)
   * @param messages - Array of chat messages
   * @param onChunk - Callback for each text chunk
   * @param options - Optional configuration
   */
  async chatStream(
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    onChunk: (text: string) => void,
    options?: {
      temperature?: number;
      max_tokens?: number;
      model?: string;
    }
  ): Promise<void> {
    // For simplicity, use non-streaming and deliver as single chunk
    const response = await this.chat(messages, options);
    onChunk(response);
  },

  /**
   * Generate a death message based on game stats
   */
  async generateDeathMessage(stats: {
    goldCollected: number;
    level: number;
    timeSurvived: number;
    cause: 'minotaur' | 'trap';
  }): Promise<string> {
    const messages = [
      {
        role: 'system' as const,
        content: 'You are a medieval bard narrating a warrior\'s death in a labyrinth. Be dramatic but concise (1-2 sentences).'
      },
      {
        role: 'user' as const,
        content: `A warrior fell in the labyrinth at level ${stats.level} after collecting ${stats.goldCollected} gold and surviving ${stats.timeSurvived.toFixed(0)} seconds. They were killed by ${stats.cause === 'minotaur' ? 'the fearsome Minotaur' : 'a deadly trap'}. Write their epitaph.`
      }
    ];

    return await this.chat(messages, { temperature: 0.9, max_tokens: 100 });
  },

  /**
   * Generate a motivational message for game start
   */
  async generateMotivationalMessage(): Promise<string> {
    const messages = [
      {
        role: 'system' as const,
        content: 'You are a wise old warrior giving brief advice to someone entering a dangerous labyrinth. Be encouraging and medieval-themed (1 sentence).'
      },
      {
        role: 'user' as const,
        content: 'Give me courage as I enter the labyrinth.'
      }
    ];

    return await this.chat(messages, { temperature: 0.8, max_tokens: 80 });
  },

  /**
   * Generate flavor text for level completion
   */
  async generateLevelCompletionText(level: number, goldCollected: number): Promise<string> {
    const messages = [
      {
        role: 'system' as const,
        content: 'You are a narrator for a medieval labyrinth game. Describe level completion dramatically but briefly (1 sentence).'
      },
      {
        role: 'user' as const,
        content: `The warrior completed level ${level} after collecting ${goldCollected} gold pieces. Narrate their triumph.`
      }
    ];

    return await this.chat(messages, { temperature: 0.8, max_tokens: 80 });
  }
};

/**
 * Check if Moltbot AI is available
 */
export function isMoltbotAvailable(): boolean {
  return !!apiKey;
}

/**
 * Helper function to format errors
 */
export function formatMoltbotError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Unknown Moltbot error occurred';
}
