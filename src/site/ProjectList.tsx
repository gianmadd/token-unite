import type { Project } from '../core/model.ts';
import { Freshness } from './App.tsx';
import { claimableCount, orderProjects, projectHref } from './view.ts';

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
            <strong>No Projects yet.</strong> Be the first: see <a href="#maintainers">Join as Maintainer</a>.
          </div>
        )}
        {orderProjects(projects).map((p, i) => (
          <a key={p.repo} className="prow" href={projectHref(p.repo)}>
            <span className="n">{String(i + 1).padStart(2, '0')}</span>
            <span className="main">
              <span className="name">{p.repo.split('/')[1]}</span>
              <span className="pitch">
                {p.pitch} <span className="by">by {p.maintainer}</span>
              </span>
            </span>
            <span className="stats">
              <span><strong>{claimableCount(p)}</strong>claimable</span>
              <span><strong>{p.goals.length}</strong>{p.goals.length === 1 ? 'Goal' : 'Goals'}</span>
              <span><strong>{p.stars}</strong>{p.stars === 1 ? 'star' : 'stars'}</span>
            </span>
          </a>
        ))}
      </section>

      <section id="how" className="how">
        <div id="maintainers">
          <h2>For Maintainers</h2>
          <ol>
            <li>Add the manifest, the workflow file and the topic to your repository.</li>
            <li>Write a Goal.</li>
            <li>Approve the Tasks that are proposed for it.</li>
            <li>Accept Submissions and merge pull requests.</li>
          </ol>
        </div>
        <div>
          <h2>For Contributors</h2>
          <ol>
            <li>Pick a claimable Task and comment <code>/claim</code> on it.</li>
            <li>Work it with your own agent, on your own plan.</li>
            <li>Deliver with <code>/submit</code>, or give it back with <code>/release</code>.</li>
          </ol>
        </div>
      </section>
    </>
  );
}
