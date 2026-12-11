import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { writeSnapshot } from './scripts/snapshot.ts';

// In dev, refresh the snapshot every 30 s so changes made on GitHub show up while testing.
const liveSnapshot = (): Plugin => ({
  name: 'live-snapshot',
  apply: 'serve',
  configureServer(server) {
    const refresh = () => writeSnapshot().catch((e: Error) => console.warn(`snapshot: ${e.message}`));
    refresh();
    const timer = setInterval(refresh, 30_000);
    server.httpServer?.on('close', () => clearInterval(timer));
  },
});

export default defineConfig({ plugins: [react(), liveSnapshot()] });
