import type { Project } from '../core/model.ts';
import { Freshness } from './App.tsx';
import { orderProjects, projectHref } from './view.ts';

export function ProjectList(props: { projects: Project[]; generatedAt: string; stale: boolean }) {
  const { projects, generatedAt, stale } = props;
  return (
    <>
      <section className="hero">
        <h1>
          Unused capacity,<br />put to work<span className="dot">.</span>
        </h1>
        <p>
          Each week part of every AI plan expires unspent. Here it goes to open source Projects, one Task at a time,
          from your own agent.
        </p>
      </section>

      <section>
        <div className="bar">
          <span>Projects · {projects.length} listed</span>
          <span className="fresh"><Freshness generatedAt={generatedAt} stale={stale} /></span>
        </div>
        {projects.length === 0 && (
          <div className="empty">
            <strong>No Projects yet.</strong> Be the first: add the <code>token-unite</code> topic to a repository.
          </div>
        )}
        {orderProjects(projects).map((p, i) => (
          <a key={p.repo} className="prow" href={projectHref(p.repo)}>
            <span className="n">{String(i + 1).padStart(2, '0')}</span>
            <span className="main">
              <span className="name">{p.repo.split('/')[1]}</span>
              <span className="pitch">{p.pitch}</span>
            </span>
            <span className="stats">
              <span><strong>{p.tasks.length}</strong>open {p.tasks.length === 1 ? 'Task' : 'Tasks'}</span>
            </span>
          </a>
        ))}
      </section>

      <section id="how" className="how">
        <div>
          <h2>For Maintainers</h2>
          <ol>
            <li>Add the <code>token-unite</code> topic to your repository.</li>
            <li>Label the issues an agent can take on <code>token-unite</code>.</li>
            <li>Review and merge pull requests as usual.</li>
          </ol>
        </div>
        <div>
          <h2>For Contributors</h2>
          <ol>
            <li>Pick a Task and comment that you are on it.</li>
            <li>Work it with your own agent, on your own plan.</li>
            <li>Open a pull request with <code>Closes #n</code>.</li>
          </ol>
        </div>
      </section>
    </>
  );
}
