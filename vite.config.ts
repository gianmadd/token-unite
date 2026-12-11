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
      // Serve the sample snapshot as if fresh, so its Claims never look expired. No GitHub involved.
      server.middlewares.use('/snapshot.json', (_req, res) => {
        const sample = JSON.parse(readFileSync(new URL('./src/site/sample-snapshot.json', import.meta.url), 'utf8'));
        const shift = Date.now() - Date.parse(sample.generatedAt);
        sample.generatedAt = new Date().toISOString();
        for (const p of sample.projects) for (const g of p.goals) for (const t of g.tasks)
          if (t.claim) t.claim.expiresAt = new Date(Date.parse(t.claim.expiresAt) + shift).toISOString();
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
