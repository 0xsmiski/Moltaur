import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Vite plugin that creates a dynamic proxy for Moltbot API requests.
 * This bypasses CORS issues when connecting to any external Moltbot endpoint.
 * 
 * Usage: POST to /api/moltbot-proxy with:
 * - Header 'x-moltbot-url': The target moltbot endpoint URL
 * - Header 'x-moltbot-auth': The authorization key (optional)
 * - Body: The request body to forward
 */
function moltbotProxyPlugin(): Plugin {
  return {
    name: 'moltbot-proxy',
    configureServer(server) {
      server.middlewares.use('/api/moltbot-proxy', async (req, res) => {
        // Only handle POST requests
        if (req.method !== 'POST') {
          res.writeHead(405, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        // Get target URL and auth from headers
        const targetUrl = req.headers['x-moltbot-url'] as string;
        const authKey = req.headers['x-moltbot-auth'] as string;

        if (!targetUrl) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Missing x-moltbot-url header' }));
          return;
        }

        // Collect request body
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', async () => {
          try {
            console.log(`🔄 [Moltbot Proxy] Forwarding to: ${targetUrl}`);
            console.log(`🔄 [Moltbot Proxy] Auth key present: ${!!authKey}`);
            console.log(`🔄 [Moltbot Proxy] Body: ${body.substring(0, 200)}...`);

            // Forward request to target
            const headers: Record<string, string> = {
              'Content-Type': 'application/json',
            };
            if (authKey) {
              headers['Authorization'] = `Bearer ${authKey}`;
            }

            const response = await fetch(targetUrl, {
              method: 'POST',
              headers,
              body,
            });

            console.log(`🔄 [Moltbot Proxy] Response status: ${response.status}`);

            const responseText = await response.text();
            console.log(`🔄 [Moltbot Proxy] Response body: ${responseText.substring(0, 300)}...`);

            // Forward response back
            res.writeHead(response.status, {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*',
            });
            res.end(responseText);
          } catch (error) {
            console.error(`🔄 [Moltbot Proxy] Error:`, error);
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
              error: 'Proxy request failed', 
              details: error instanceof Error ? error.message : 'Unknown error',
              targetUrl 
            }));
          }
        });
      });

      // Handle preflight OPTIONS requests
      server.middlewares.use('/api/moltbot-proxy', (req, res, next) => {
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, x-moltbot-url, x-moltbot-auth',
          });
          res.end();
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react(), moltbotProxyPlugin()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      },
      build: {
        // Optimize for production
        target: 'esnext',
        minify: 'esbuild',
        sourcemap: false,
        // Increase chunk size warning limit for 3D assets
        chunkSizeWarningLimit: 1000,
        rollupOptions: {
          output: {
            // Chunk vendor libraries separately
            manualChunks: {
              'three': ['three'],
              'react-three': ['@react-three/fiber', '@react-three/drei'],
              'thirdweb': ['thirdweb'],
            }
          }
        }
      }
    };
});
