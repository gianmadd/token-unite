import { useState } from 'react';
import { TASK_STATUSES, TASK_TYPES, isClaimable, type Project, type Task } from '../core/model.ts';
import { Freshness } from './App.tsx';
import { claimableCount, expiresIn, filterTasks, orderGoals, type Filters } from './view.ts';

export function TaskRow({ task, now }: { task: Task; now: Date }) {
  const meta = [
    task.claim && <span key="c">Claim held by {task.claim.by} · {expiresIn(task.claim, now)}</span>,
    task.blockedBy.length > 0 && (
      <span key="b"><span className="blocked">Blocked</span> waits for {task.blockedBy.map((n) => `#${n}`).join(', ')}</span>
    ),
    task.priorWork && (
      <span key="p"><a href={task.priorWork}>Prior work ↗</a> left by an earlier Contributor</span>
    ),
  ].filter(Boolean);
  return (
    <li className="task">
      <span className="num">#{task.number}</span>
      <span className="title">
        <a href={task.url}>{task.title}</a>
        {meta.length > 0 && <span className="meta">{meta}</span>}
      </span>
      <span className="type">{task.type}</span>
      <span className={`status s-${task.status}`}>{task.status}</span>
    </li>
  );
}

function Chips<T extends string>(props: { label: string; values: readonly T[]; value: T; onPick: (v: T) => void }) {
  return (
    <div>
      <span className="eyebrow">{props.label}</span>
      {props.values.map((v) => (
        <button key={v} aria-pressed={props.value === v} onClick={() => props.onPick(v)}>{v}</button>
      ))}
    </div>
  );
}

export function ProjectPage(props: { project: Project; generatedAt: string; stale: boolean }) {
  const { project: p, generatedAt, stale } = props;
  const [filters, setFilters] = useState<Filters>({ type: 'all', status: 'all' });
  const now = new Date(); // a Claim runs out in real time, whatever the snapshot's age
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
          <dt>Maintainer</dt><dd>{p.maintainer}</dd>
          {p.maxOpenPrs !== null && (<><dt>Open PR limit</dt><dd>{p.maxOpenPrs}</dd></>)}
          <dt>Source</dt><dd><a href={p.url}>GitHub ↗</a></dd>
        </dl>
      </section>

      <section aria-label="Filters" className="filters">
        <Chips label="Type" values={['all', ...TASK_TYPES] as const} value={filters.type} onPick={(type) => setFilters({ ...filters, type })} />
        <Chips label="Status" values={['all', ...TASK_STATUSES] as const} value={filters.status} onPick={(status) => setFilters({ ...filters, status })} />
      </section>

      {p.goals.length === 0 && (
        <div className="empty">
          <strong>No Goals yet.</strong> The Maintainer has not written one.
        </div>
      )}
      {orderGoals(p.goals).map((g) => {
        const shown = filterTasks(g.tasks, filters);
        const done = g.tasks.filter((t) => t.status === 'done').length;
        const open = g.tasks.length - done;
        const count = g.tasks.length === 0 ? '0 Tasks' : `${done} of ${g.tasks.length} done`;
        const claimable = g.tasks.filter(isClaimable).length;
        return (
          <section key={g.number} className={g.open ? 'goal' : 'goal closed'}>
            <div className="ghead">
              <a href={g.url} className="gn">Goal #{g.number}{g.open ? '' : ' · closed'} ↗</a>
              <h2>{g.title}</h2>
              <span className="count">{count} · {!g.open && open === 0 ? 'all done' : `${claimable} claimable`}</span>
            </div>
            <ol className="tasks">
              {shown.length === 0 && (
                <li className="none">{g.tasks.length === 0 ? 'No Tasks yet.' : 'No Tasks match these filters.'}</li>
              )}
              {shown.map((t) => <TaskRow key={t.number} task={t} now={now} />)}
            </ol>
          </section>
        );
      })}
      <div className="foot"><Freshness generatedAt={generatedAt} stale={stale} /></div>
    </>
  );
}
