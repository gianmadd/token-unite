// Builds public/snapshot.json from GitHub: every repo with the token-unite topic and a manifest is a Project.
// Usage: node scripts/snapshot.ts   (token from GITHUB_TOKEN, else `gh auth token`)
import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { restGitHub } from '../src/core/github.ts';
import { buildSnapshot } from '../src/core/snapshot.ts';

const OUT = new URL('../public/snapshot.json', import.meta.url);

export async function writeSnapshot(): Promise<void> {
  const token = process.env.GITHUB_TOKEN || execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
  const snapshot = await buildSnapshot(restGitHub(token), new Date());
  mkdirSync(new URL('.', OUT), { recursive: true });
  const tmp = new URL('snapshot.json.tmp', OUT);
  writeFileSync(tmp, JSON.stringify(snapshot, null, 2));
  renameSync(tmp, OUT); // atomic, so the site never reads a half-written file
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await writeSnapshot();
  console.log(`snapshot: written to ${OUT.pathname}`);
}
