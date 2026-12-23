import type { Project } from '../core/model.ts';
import { Freshness } from './App.tsx';

export function ProjectPage(props: { project: Project; generatedAt: string; stale: boolean }) {
  const { project: p, generatedAt, stale } = props;
  return (
    <>
      <section className="phead">
        <div>
          <a href="#" className="back">← All Projects</a>
          <h1>{p.repo.split('/')[1]}</h1>
          <p className="pitch">{p.pitch}</p>
          {p.rules && (
            <p className="rules"><span className="eyebrow">Rules</span><br />{p.rules}</p>
          )}
        </div>
        <dl>
          <dt>Source</dt><dd><a href={p.url}>GitHub ↗</a></dd>
        </dl>
      </section>

      <ol className="tasks">
        {p.tasks.length === 0 && <li className="none">No open Tasks.</li>}
        {p.tasks.map((t) => (
          <li key={t.number} className="task">
            <span className="num">#{t.number}</span>
            <a className="title" href={t.url}>{t.title} ↗</a>
          </li>
        ))}
      </ol>
      <div className="foot"><Freshness generatedAt={generatedAt} stale={stale} /></div>
    </>
  );
}
