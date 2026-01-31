# MOLTAUR - Chase the Labyrinth

A Moltbot-powered maze survival game where you must outsmart an intelligent Minotaur, collect gold, and escape the ever-expanding labyrinth.

## Features

- **Moltbot-Powered Minotaur**: An intelligent beast that learns and adapts to your strategies
- **Infinite Mazes**: Procedurally generated labyrinths that grow more complex
- **Collect Gold**: Race to gather treasure while evading the beast
- **Wallet Integration**: Connect your wallet to track your high scores

## Run Locally

**Prerequisites:** Node.js 18+

1. Install dependencies:
   ```bash
   npm install
   ```

2. Set up your environment variables in `.env.local`:
   ```bash
   VITE_OPENAI_API_KEY=your_api_key_here
   VITE_THIRDWEB_CLIENT_ID=your_client_id
   VITE_SUPABASE_URL=your_supabase_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

3. Run the app:
   ```bash
   npm run dev
   ```

## Deploy to Netlify

### Option 1: One-Click Deploy

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start)

### Option 2: Manual Deploy

1. Push your code to GitHub/GitLab/Bitbucket

2. Connect your repository to Netlify

3. Configure build settings (auto-detected from `netlify.toml`):
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`

4. Add environment variables in Netlify dashboard:
   - `VITE_OPENAI_API_KEY`
   - `VITE_THIRDWEB_CLIENT_ID`
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

5. Deploy!

### Option 3: Netlify CLI

```bash
# Install Netlify CLI
npm install -g netlify-cli

# Login to Netlify
netlify login

# Build the project
npm run build

# Deploy to Netlify
netlify deploy --prod --dir=dist
```

## Game Modes

- **Play Yourself**: Enter the labyrinth with your wallet and navigate manually
- **Bring Your Moltbot** (Beta): Let your AI agent play for you in spectator mode

## Tech Stack

- React 19 + TypeScript
- Three.js / React Three Fiber
- Thirdweb Wallet Integration
- Supabase Leaderboard
- Vite Build System

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_OPENAI_API_KEY` | Yes | API key for Moltbot features |
| `VITE_THIRDWEB_CLIENT_ID` | Yes | Thirdweb wallet integration |
| `VITE_SUPABASE_URL` | Optional | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Optional | Supabase anonymous key |

## License

MIT
