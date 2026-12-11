// Bare board that proves the data flow; the chosen mockup replaces it.
import { useEffect, useState } from 'react';
import type { Snapshot } from '../core/model.ts';

const POLL_MS = 30_000;

export function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () =>
      fetch('/snapshot.json', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`snapshot.json: ${r.status}`))))
        .then((s: Snapshot) => (setSnapshot(s), setError(null)))
        .catch((e: Error) => setError(e.message));
    load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, []);

  if (error && !snapshot) return <p>Could not load Projects: {error}</p>;
  if (!snapshot) return <p>Loading…</p>;
  return (
    <main>
      <h1>token-unite</h1>
      <p>Updated {new Date(snapshot.generatedAt).toLocaleTimeString()}</p>
      {snapshot.projects.map((p) => (
        <section key={p.repo}>
          <h2><a href={p.url}>{p.repo}</a></h2>
          <p>{p.pitch}</p>
          {p.goals.map((g) => (
            <div key={g.number}>
              <h3><a href={g.url}>{g.title}</a></h3>
              <ul>
                {g.tasks.map((t) => (
                  <li key={t.number}>
                    <a href={t.url}>#{t.number} {t.title}</a> · {t.type} · {t.status}
                    {t.claimedBy && ` · claimed by ${t.claimedBy}`}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
