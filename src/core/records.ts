// The Action's records: a hidden marker at the end of each of its comments.
import { ACTION_LOGIN, type Comment } from './github.ts';
import type { Claim } from './model.ts';
import type { CommandName } from '../action/commands.ts';

export type RecordEvent = 'claimed' | 'released' | 'expired' | 'submitted' | 'proposed' | 'readied' | 'accepted' | 'rejected' | 'refused';
export type RefusalReason =
  | 'not_ready' | 'blocked' | 'already_claimed' | 'cap_reached' | 'own_pull_request' | 'not_holder' | 'not_maintainer'
  | 'wrong_type' | 'bad_link' | 'not_closing' | 'invalid_proposal' | 'missing_reason' | 'done';

export interface ReviewLink { pullRequest: number; task: number }

export interface TaskRecord {
  v: 1;
  event: RecordEvent;
  by: string;
  at: string;
  expiresAt?: string;
  priorWork?: string;
  link?: string;
  reviewTask?: number;
  tasks?: number[];
  reason?: string;
  command?: CommandName;
}

const MARKER = /^<!-- token-unite: (\{[^\n]*\}) -->$/;

/** The reply text followed by its record. The record is the last line, and `<` and `>` never appear raw inside it. */
export function writeRecord(text: string, record: TaskRecord): string {
  const json = JSON.stringify(record).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');
  return `${neutralise(text)}\n<!-- token-unite: ${json} -->`;
}

/** Text from people can never open a hidden marker. */
export const neutralise = (text: string): string => text.replaceAll('<!--', '&lt;!--');

/** Records in the Action's own comments, oldest first; a record counts only on the last line. */
export function readRecords(comments: Comment[]): TaskRecord[] {
  return comments.flatMap((c) => {
    if (c.user.login !== ACTION_LOGIN) return [];
    const match = MARKER.exec(c.body.trimEnd().split('\n').pop()!);
    if (!match) return [];
    try {
      const r = JSON.parse(match[1]);
      return r?.v === 1 && typeof r.event === 'string' ? [r as TaskRecord] : [];
    } catch {
      return [];
    }
  });
}

const latest = (records: TaskRecord[], ...events: RecordEvent[]) => records.findLast((r) => events.includes(r.event));

export function claimOf(records: TaskRecord[]): Claim | null {
  const r = latest(records, 'claimed');
  return r?.expiresAt ? { by: r.by, expiresAt: r.expiresAt } : null;
}

export const priorWorkOf = (records: TaskRecord[]): string | null => latest(records, 'released', 'rejected')?.priorWork ?? null;

/** Where the Submission of a submitted Task is: the link of its latest submitted or proposed record. */
export const submissionOf = (records: TaskRecord[]): string | null => latest(records, 'submitted', 'proposed')?.link ?? null;

const REVIEW_MARKER = /<!-- token-unite: (\{"pullRequest":\d+,"task":\d+\}) -->/;

/** The review Task's body: which pull request it reviews and which implement Task it belongs to. */
export const writeReviewLink = (body: string, { pullRequest, task }: ReviewLink): string =>
  `${body}\n<!-- token-unite: ${JSON.stringify({ pullRequest, task })} -->`;

/** The marker the Action wrote; for a Task written by hand, the pull request its text explicitly refers to (task 0: none). */
export function readReviewLink(body: string): ReviewLink | null {
  const marked = REVIEW_MARKER.exec(body);
  if (marked) return JSON.parse(marked[1]);
  const first = /(?:\/pull\/|pull request #)(\d+)/i.exec(body);
  return first ? { pullRequest: Number(first[1]), task: 0 } : null;
}
