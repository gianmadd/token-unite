// The optional file a Project can carry to set its pitch and rules.
import { parse } from 'yaml';

export const MANIFEST_PATH = '.token-unite.yml';

export interface Manifest {
  pitch: string | null;
  rules: string | null;
}

/** A missing, unreadable or malformed file reads as empty; a key of the wrong kind reads as absent. */
export function parseManifest(text: string | null): Manifest {
  let doc: unknown;
  try {
    doc = text === null ? null : parse(text);
  } catch {
    doc = null;
  }
  const m = typeof doc === 'object' && doc !== null && !Array.isArray(doc) ? (doc as Record<string, unknown>) : {};
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  return { pitch: str(m.pitch), rules: str(m.rules) };
}
