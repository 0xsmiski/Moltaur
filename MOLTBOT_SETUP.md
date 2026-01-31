# Moltbot Setup Guide

## Overview

Moltbot powers the intelligent features of the game, including the Minotaur's strategic decision-making.

## Quick Setup

### Step 1: Get Your API Key

1. Go to the platform dashboard
2. Create an account or sign in
3. Navigate to **API Keys**
4. Click **Create new secret key**
5. Copy the key immediately (you won't see it again!)

### Step 2: Configure Environment

Create or edit `.env.local` in your project root:

```bash
VITE_OPENAI_API_KEY=sk-your-api-key-here
```

### Step 3: Verify Setup

Run the development server:

```bash
npm run dev
```

Check the browser console for:

```
🔑 API Key loaded: sk-...
🤖 Moltbot System: ✅ Ready
```

## Configuration Options

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_OPENAI_API_KEY` | Yes | API key for Moltbot |
| `VITE_THIRDWEB_CLIENT_ID` | Yes | Wallet integration |
| `VITE_SUPABASE_URL` | Optional | Leaderboard storage |
| `VITE_SUPABASE_ANON_KEY` | Optional | Leaderboard access |

## Features Powered by Moltbot

1. **Minotaur Decisions** - Strategic behavior choices
2. **Death Messages** - Dramatic epitaphs when you fall
3. **Motivational Text** - Encouraging messages at game start
4. **Level Completion** - Victory narration

## API Usage

### Example: Chat Completion

```typescript
import { openaiAPI } from './lib/moltbot-api';

const response = await openaiAPI.chat([
  { role: 'system', content: 'You are a medieval narrator.' },
  { role: 'user', content: 'Describe the labyrinth.' }
]);

console.log(response);
```

### Example: Death Message

```typescript
const epitaph = await openaiAPI.generateDeathMessage({
  goldCollected: 15,
  level: 3,
  timeSurvived: 120,
  cause: 'minotaur'
});
```

## Troubleshooting

### Error: "Moltbot not initialized"

- Ensure API key is set in `.env.local`
- Check key format starts with `sk-`
- Restart the development server

### Error: "API error: 401"

- Verify API key is valid
- Check key hasn't expired
- Ensure sufficient credits/quota

### Error: "API error: 429"

- Rate limit exceeded
- Wait a moment and retry
- Consider upgrading plan

## Best Practices

1. **Never commit API keys** - Use `.env.local`
2. **Monitor usage** - Check dashboard regularly
3. **Set limits** - Configure spending caps
4. **Use fallbacks** - System has built-in rule-based fallback

## Verification Checklist

- [ ] API key obtained
- [ ] Key added to `.env.local`
- [ ] File is gitignored
- [ ] Console shows "Ready" status
- [ ] Minotaur makes intelligent decisions
- [ ] Death messages generate correctly

---

**Setup complete!** The Moltbot system is ready to power your game.
