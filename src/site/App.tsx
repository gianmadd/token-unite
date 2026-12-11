// The shell: loads the snapshot, follows the address, and picks the view.
import { useEffect, useState } from 'react';
import type { Snapshot } from '../core/model.ts';
import { ProjectList } from './ProjectList.tsx';
import { ProjectPage } from './ProjectPage.tsx';
import { parseRoute } from './view.ts';

const POLL_MS = 30_000;

export interface SnapshotState { snapshot: Snapshot | null; error: string | null; stale: boolean }

export function useSnapshot(): SnapshotState {
  const [state, setState] = useState<SnapshotState>({ snapshot: null, error: null, stale: false });
  useEffect(() => {
    const load = () =>
      fetch(`${import.meta.env.BASE_URL}snapshot.json`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`snapshot.json: ${r.status}`))))
        .then((s: Snapshot) => {
          if (s.version !== 2) throw new Error(`snapshot version ${s.version} is not supported`);
          setState({ snapshot: s, error: null, stale: false });
        })
        // A failed refresh keeps the data already shown.
        .catch((e: Error) => setState((prev) => ({ ...prev, error: e.message, stale: prev.snapshot !== null })));
    load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, []);
  return state;
}

function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export function App() {
  const { snapshot, error, stale } = useSnapshot();
  const hash = useHash();
  const route = parseRoute(hash);
  const project = route.view === 'project' ? snapshot?.projects.find((p) => p.repo === route.repo) : undefined;

  useEffect(() => {
    // #how and #maintainers are anchors on the list; a route change must not leave the page scrolled mid-way.
    const target = route.view === 'list' && hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
    if (target) target.scrollIntoView();
    else if (snapshot) scrollTo(0, 0);
  }, [hash, snapshot !== null]);

  return (
    <div className="shell">
      <header className="top">
        <a href="#" className="logo">token—unite</a>
        <nav>
          <a href="#" className={route.view === 'project' || hash.length < 2 ? 'on' : ''}>Projects</a>
          <a href="#how">How it works</a>
          <a href="#maintainers">Join as Maintainer</a>
        </nav>
      </header>
      {error && !snapshot ? (
        <section className="state">
          <h1>Could not load Projects.</h1>
          <p>The page keeps trying on its own.</p>
        </section>
      ) : !snapshot ? (
        <section className="state">
          <h1>Loading Projects…</h1>
        </section>
      ) : route.view === 'list' ? (
        <ProjectList projects={snapshot.projects} generatedAt={snapshot.generatedAt} stale={stale} />
      ) : project ? (
        <ProjectPage key={project.repo} project={project} generatedAt={snapshot.generatedAt} stale={stale} />
      ) : (
        <section className="state">
          <h1>This Project is not listed.</h1>
          <p>It may have left token-unite.</p>
          <a href="#">← All Projects</a>
        </section>
      )}
    </div>
  );
}

/** "Updated 20:41 · refreshes on its own", or the note when a refresh failed. */
export function Freshness({ generatedAt, stale }: { generatedAt: string; stale: boolean }) {
  const time = new Date(generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return stale ? (
    <span className="warn">Updated {time} · could not refresh, trying again</span>
  ) : (
    <span>Updated {time} · refreshes on its own</span>
  );
}
