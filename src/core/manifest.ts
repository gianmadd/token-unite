// The manifest a repository carries to be a Project.
import { parse } from 'yaml';

export const MANIFEST_PATH = '.token-unite.yml';

export interface Manifest {
  pitch: string | null;
  rules: string | null;
  maxOpenPrs: number | null;
}

/** null means the repository is not a Project; a key of the wrong kind reads as absent. */
export function parseManifest(text: string | null): Manifest | null {
  if (text === null) return null;
  let doc: unknown;
  try {
    doc = parse(text);
  } catch {
    return null;
  }
  if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) return null;
  const m = doc as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  return {
    pitch: str(m.pitch),
    rules: str(m.rules),
    maxOpenPrs: Number.isInteger(m.max_open_prs) && (m.max_open_prs as number) >= 1 ? (m.max_open_prs as number) : null,
  };
}
