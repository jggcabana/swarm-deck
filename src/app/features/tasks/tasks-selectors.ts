import { compareUtcTimestamps } from '../../core/events/validate-event';
import { RelayEvent } from '../../core/events/event';
import { ProjectionState } from '../../core/projections/state';
import { effectiveStatus } from '../../shared/ui/effective-status';
import { DeckViews } from '../../shared/ui/view-selectors';

export type TaskView = DeckViews['tasks'][number];
export type TaskSort = 'task' | 'board' | 'holder' | 'status' | 'progress' | 'expiry' | 'attempts';
export const TASK_GROUPS = ['Needs attention', 'In progress', 'Queued', 'Done', 'Cancelled'] as const;
export const TASK_STATUSES = ['queued', 'leased', 'running', 'blocked', 'awaiting approval', 'failed', 'completed', 'cancelled'] as const;
export const taskGroup = (status: string): string => ['failed', 'blocked', 'awaiting approval'].includes(status) ? TASK_GROUPS[0]
  : ['leased', 'running'].includes(status) ? TASK_GROUPS[1] : status === 'queued' ? TASK_GROUPS[2]
    : status === 'completed' ? TASK_GROUPS[3] : status === 'cancelled' ? TASK_GROUPS[4] : status;
export interface TaskQuery { search: string; status: string; approvals: boolean; sort: TaskSort; descending: boolean }
export const DEFAULT_TASK_QUERY: TaskQuery = { search: '', status: 'all', approvals: false, sort: 'task', descending: false };

export function selectAttempts(task: TaskView, history: readonly RelayEvent[] = []) {
  const attempts = [...task.attempts].sort((a, b) => (a.events[0]?.sequence ?? 0) - (b.events[0]?.sequence ?? 0));
  return attempts.map((attempt, index) => {
    const terminal = attempt.events.find(e => ['TaskCompleted', 'TaskFailed', 'TaskLeaseExpired'].includes(e.eventType));
    const retired = history.filter(e => e.taskId === task.id && e.sequence > (attempt.events[0]?.sequence ?? 0) &&
      ['TaskCancelled', 'TaskPoisoned', 'TaskExpired', 'TaskRequeued'].includes(e.eventType));
    const retiredAt = Math.min(terminal?.sequence ?? Infinity, attempts[index + 1]?.events[0]?.sequence ?? Infinity,
      ...retired.map(e => e.sequence));
    return { ...attempt, events: attempt.events.map(event => ({ event,
      late: event.eventType === 'ResultRejected' || event.sequence > retiredAt ||
        !!attempt.finishedAt && compareUtcTimestamps(event.timestamp, attempt.finishedAt) > 0,
      verification: event.eventType === 'TaskCompleted' ? event.payload.verification : [],
    })) };
  });
}

/** One row per task. Ownership is current AND live; historical attempt pointers do not hold leases. */
export function selectTaskRows(tasks: DeckViews['tasks'], machines: DeckViews['machines'], rejections: ProjectionState['rejectedResults'] = []) {
  return tasks.map(task => {
    const holder = task.attempts.find(a => a.current && ['leased', 'running'].includes(a.status));
    const machine = machines.find(m => m.id === holder?.machineId);
    const controller = machine?.agents.find(a => a.id === holder?.agentId);
    const effective = controller ? effectiveStatus(controller.status, controller.workerState, controller.usage) : null;
    const rejected = new Set([...task.attempts.flatMap(a => a.events.filter(e => e.eventType === 'ResultRejected')),
      ...rejections.filter(e => e.taskId === task.id)].map(e => e.eventId)).size;
    const group = ['failed', 'blocked', 'awaiting approval'].includes(task.status) || task.poisonAttempts !== undefined ? 0
      : ['leased', 'running'].includes(task.status) ? 1 : task.status === 'queued' ? 2 : task.status === 'completed' ? 3 : 4;
    return { ...task, holder, machine, effective, rejected, group,
      pending: task.approvals.some(a => a.request && !a.resolution),
      unheld: task.status === 'queued' && task.attempts.some(a => a.status === 'expired') ? 'None (requeued)' : `None (${task.status})`,
      warning: holder && (!effective || !['idle', 'busy', 'online'].includes(effective.state))
        ? `Warning: lease holder is ${effective?.state ?? 'unknown'}.` : null,
    };
  });
}

/** Pure filtering, counts and stable sorting within fixed service-status groups. Unknown values sort last. */
export function selectTaskGroups(tasks: DeckViews['tasks'], machines: DeckViews['machines'], query: TaskQuery, rejections: ProjectionState['rejectedResults'] = []) {
  const search = query.search.trim().toLowerCase();
  const matched = selectTaskRows(tasks, machines, rejections).filter(t => (!query.approvals || t.pending) &&
    [t.id, t.title, t.boardRef].some(value => value?.toLowerCase().includes(search)));
  const counts = Object.fromEntries(TASK_STATUSES.map(status => [status, matched.filter(t => t.status === status).length]));
  const groupCounts = TASK_GROUPS.map((name, index) => ({ name, count: matched.filter(t => t.group === index).length }));
  const rows = matched.filter(t => query.status === 'all' || t.status === query.status || TASK_GROUPS[t.group] === query.status);
  const value = (row: typeof rows[number]): string | number | null | undefined => {
    switch (query.sort) {
      case 'task': return row.title ?? row.id;
      case 'board': return row.boardRef;
      case 'holder': return row.holder ? `${row.holder.machineId}/${row.holder.agentId}` : null;
      case 'status': return row.status;
      case 'progress': return row.progressPercent;
      case 'expiry': return row.holder?.expiresAt;
      case 'attempts': return row.attempts.length;
    }
  };
  const compare = (a: typeof rows[number], b: typeof rows[number]) => {
    const left = value(a), right = value(b);
    if (left == null || right == null) return left == null && right == null ? a.id.localeCompare(b.id) : left == null ? 1 : -1;
    const order = typeof left === 'number' && typeof right === 'number' ? left - right : query.sort === 'expiry'
      ? compareUtcTimestamps(String(left), String(right)) : String(left).localeCompare(String(right));
    return (query.descending ? -order : order) || a.id.localeCompare(b.id);
  };
  return { counts, groupCounts: groupCounts.filter(g => g.count), total: matched.length, groups: TASK_GROUPS.map((name, index) => ({ name,
    rows: rows.filter(t => t.group === index).sort(compare),
  })).filter(group => group.rows.length) };
}
