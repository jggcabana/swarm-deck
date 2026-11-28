import { reduceEvent } from '../../core/projections/reducer';
import { agentFleet, agentStatus, machineStatus, messageReceipts, ReplayClock } from '../../core/projections/selectors';
import { agentKey, emptyProjection, ProjectionState } from '../../core/projections/state';
import { effectiveStatus } from '../../shared/ui/effective-status';
import { ReplayViewState } from '../../shared/ui/replay-view-state';
import { endsTimestampBatch, Incident } from '../replay/incidents';
import { sentence } from '../../shared/ui/format';

export type AttentionKind = 'gap' | 'violation' | 'failed' | 'exhausted' | 'offline' | 'stall' | 'idleWithWork' |
  'approval' | 'question' | 'rejected';
export interface Attention {
  readonly key: string; readonly kind: AttentionKind; readonly sentence: string;
  readonly route: string; readonly sequence: number; readonly tone: 'error' | 'warning';
}
export interface AttentionState extends ReplayViewState {
  /** Full-run incident onsets disambiguate a cursor paused inside an unfinished timestamp batch. */
  readonly incidentOnsets?: readonly Incident[];
}
const rank: Record<AttentionKind, number> = {
  gap: 0, violation: 1, failed: 2, exhausted: 3, offline: 3, stall: 4, idleWithWork: 5,
  approval: 6, question: 7, rejected: 8,
};
export const entityRoute = (view: string, key: string, id: string) => `/${view}?${key}=${encodeURIComponent(id)}`;

function candidates(state: ProjectionState, clock: ReplayClock): Omit<Attention, 'sequence'>[] {
  const items: Omit<Attention, 'sequence'>[] = [];
  const add = (kind: AttentionKind, id: string, text: string, route: string) =>
    items.push({ key: `${kind}:${id}`, kind, sentence: sentence(text.replace(/([.!?])\.+$/, '$1')), route, tone: rank[kind] <= 3 ? 'error' : 'warning' });
  if (state.gap || state.snapshotRequired) add('gap', 'stream', state.gap
    ? `Stream gap: expected #${state.gap.expected}, received #${state.gap.received}.`
    : 'The stream needs a consistent snapshot.', '/events');
  for (const e of state.violations) add('violation', e.eventId,
    `Task ${e.taskId}: policy ${e.payload.ruleId} was violated: ${e.payload.summary}.`, entityRoute('tasks', 'task', e.taskId));
  for (const t of state.tasks.values()) if (t.status === 'failed') add('failed', t.id,
    `Task ${t.id} ${t.poisonAttempts !== undefined ? 'was poisoned' : 'failed'}: ${t.reason ?? 'reason unknown'}.`, entityRoute('tasks', 'task', t.id));
  for (const m of state.machines.values()) if (machineStatus(m, clock) === 'offline')
    add('offline', `machine:${m.id}`, `Machine ${m.name ?? m.id} is offline.`, entityRoute('fleet', 'node', m.id));
  for (const a of state.agents.values()) {
    const key = agentKey(a.machineId, a.id), subject = `${a.role === 'controller' ? 'Controller' : 'Worker'} ${a.id}`;
    const status = effectiveStatus(agentStatus(state, a, clock), a.workerState).state;
    const route = entityRoute('fleet', 'node', `${a.machineId}/${a.id}`);
    if (status === 'exhausted') add('exhausted', key, `${subject} is exhausted.`, route);
    const machine = state.machines.get(a.machineId);
    if (status === 'offline' && (!machine || machineStatus(machine, clock) !== 'offline'))
      add('offline', key, `${subject} is offline.`, route);
    if (status === 'stalled') add('stall', key, `${subject} has stalled.`, route);
    if (agentFleet(state, a.machineId, a.id).idleWithWork.value)
      add('idleWithWork', key, `${subject} holds leases with no active sub-agents (heuristic).`, route);
  }
  for (const a of state.approvals.values()) if (a.request && !a.resolution)
    add('approval', a.id, `Task ${a.taskId} awaits approval: ${a.request.summary}.`, entityRoute('tasks', 'task', a.taskId));
  for (const receipt of messageReceipts(state)) if (receipt.message.payload.type === 'QUESTION' && receipt.acknowledged === false) {
    const m = receipt.message;
    add('question', m.eventId, `Question: ${m.payload.summary}.`, entityRoute('inbox', 'message', m.payload.messageId ?? m.eventId));
  }
  for (const e of state.rejectedResults) add('rejected', e.eventId,
    `Task ${e.taskId} result was rejected: ${e.payload.summary}.`, entityRoute('tasks', 'task', e.taskId));
  return items;
}

/** Pure, replay-local queue. Onsets are transitions, so recovery and re-entry get distinct addresses. */
export function selectAttention(state: AttentionState, clock: ReplayClock): Attention[] {
  const events = state.timeline ?? [];
  const onsets = new Map<string, number>();
  let replay = emptyProjection();
  for (const [index, event] of events.entries()) {
    replay = reduceEvent(replay, event);
    const batchEnd = endsTimestampBatch(events, index);
    const active = candidates(replay, { ...clock, now: Date.parse(event.timestamp) });
    const keys = new Set(active.map(item => item.key));
    for (const key of onsets.keys()) {
      if (!keys.has(key) && (batchEnd || !key.startsWith('stall:') && !key.startsWith('offline:'))) onsets.delete(key);
    }
    for (const item of active) {
      if (!batchEnd && (item.kind === 'stall' || item.kind === 'offline')) continue;
      if (!onsets.has(item.key)) onsets.set(item.key, event.sequence);
    }
  }
  return candidates(state, clock).flatMap(item => {
    let sequence = onsets.get(item.key) ?? state.lastSequence;
    if (state.incidentOnsets && (item.kind === 'stall' || item.kind === 'offline')) {
      const sentence = item.key.startsWith('offline:machine:') ? `Machine ${item.key.slice('offline:machine:'.length)} offline`
        : item.sentence.replace(' has stalled.', ' stalled').replace(' is offline.', ' offline');
      const onset = state.incidentOnsets.find(i => i.kind === item.kind && i.sentence === sentence &&
        i.sequence >= sequence && i.sequence <= state.lastSequence);
      if (!onset) return [];
      sequence = onset.sequence;
    }
    return [{ ...item, sequence }];
  }).sort((a, b) => rank[a.kind] - rank[b.kind] || a.sequence - b.sequence || a.key.localeCompare(b.key));
}

/** Summary counts lease recovery only when an expired task subsequently receives a new lease. */
export function selectRunSummary(state: ReplayViewState) {
  const events = state.timeline ?? [];
  const expired = events.filter(e => e.eventType === 'TaskLeaseExpired' && events.some(next =>
    next.sequence > e.sequence && next.eventType === 'TaskAssigned' && next.taskId === e.taskId)).length;
  const exhausted = new Set(events.filter(e => e.eventType === 'WorkerStateChanged' && e.payload.state === 'exhausted')
    .filter(e => state.agents.get(agentKey(e.machineId!, e.agentId!))?.role === 'controller')
    .map(e => agentKey(e.machineId!, e.agentId!))).size;
  const tasks = [...state.tasks.values()];
  return { completed: tasks.filter(t => t.status === 'completed').length,
    failed: tasks.filter(t => t.status === 'failed').length, expired, exhausted };
}
