import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { writeSnapshot } from './scripts/snapshot.ts';

// In dev (unless SAMPLE is set), refresh the snapshot every 5 minutes so changes made on GitHub show up while testing.
const liveSnapshot = (): Plugin => ({
  name: 'live-snapshot',
  apply: 'serve',
  configureServer(server) {
    if (process.env.SAMPLE) {
      // Serve the sample snapshot as if fresh. No GitHub involved.
      server.middlewares.use('/snapshot.json', (_req, res) => {
        const sample = JSON.parse(readFileSync(new URL('./src/site/sample-snapshot.json', import.meta.url), 'utf8'));
        sample.generatedAt = new Date().toISOString();
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(sample));
      });
      return;
    }
    const refresh = () => writeSnapshot().catch((e: Error) => console.warn(`snapshot: ${e.message}`));
    refresh();
    const timer = setInterval(refresh, 300_000);
    server.httpServer?.on('close', () => clearInterval(timer));
  },
});

export default defineConfig({ plugins: [react(), liveSnapshot()] });
