import { reduceEvent } from '../../core/projections/reducer';
import { agentFleet, agentStatus, machineStatus, messageReceipts, ReplayClock } from '../../core/projections/selectors';
import { agentKey, emptyProjection, ProjectionState } from '../../core/projections/state';
import { EffectiveStatus, effectiveStatus } from '../../shared/ui/effective-status';
import { eventWord } from '../../shared/ui/event-words';
import { DeckViews } from '../../shared/ui/view-selectors';
import { EventType } from '../../core/events/event';
import { ReplayViewState } from '../../shared/ui/replay-view-state';
import { endsTimestampBatch, Incident } from '../replay/incidents';
import { sentence } from '../../shared/ui/format';

export type AttentionKind = 'gap' | 'violation' | 'failed' | 'exhausted' | 'offline' | 'stall' | 'leaseStall' | 'idleWithWork' |
  'approval' | 'question' | 'rejected';
/** One task named inside a grouped item, linked by its own name. */
export interface AttentionTask { readonly id: string; readonly route: string }
export interface Attention {
  readonly key: string; readonly kind: AttentionKind; readonly sentence: string;
  readonly route: string; readonly sequence: number; readonly tone: 'error' | 'warning';
  /** Set when failed tasks that share a reason are grouped into one item. */
  readonly tasks?: readonly AttentionTask[];
}
export interface AttentionState extends ReplayViewState {
  /** Full-run incident onsets disambiguate a cursor paused inside an unfinished timestamp batch. */
  readonly incidentOnsets?: readonly Incident[];
}
/** Causes rank above effects: an exhausted or offline controller or machine comes before the task failures it caused. */
const rank: Record<AttentionKind, number> = {
  gap: 0, violation: 1, exhausted: 2, offline: 2, failed: 3, stall: 4, leaseStall: 4, idleWithWork: 5,
  approval: 6, question: 7, rejected: 8,
};
/** Freshness kinds settle at the end of a timestamp batch (the DCK-012 onset rule). */
const SETTLED: ReadonlySet<AttentionKind> = new Set(['stall', 'offline', 'leaseStall']);
const kindOf = (key: string) => key.slice(0, key.indexOf(':')) as AttentionKind;
export const entityRoute = (view: string, key: string, id: string) => `/${view}?${key}=${encodeURIComponent(id)}`;

function candidates(state: ProjectionState, clock: ReplayClock): Omit<Attention, 'sequence'>[] {
  const items: Omit<Attention, 'sequence'>[] = [];
  const tidy = (text: string) => sentence(text.replace(/([.!?])\.+$/, '$1'));
  const add = (kind: AttentionKind, id: string, text: string, route: string, tasks?: AttentionTask[]) =>
    items.push({ key: `${kind}:${id}`, kind, sentence: tidy(text), route, tone: rank[kind] <= 3 ? 'error' : 'warning',
      ...(tasks ? { tasks } : {}) });
  if (state.gap || state.snapshotRequired) add('gap', 'stream', state.gap
    ? `Stream gap: expected #${state.gap.expected}, received #${state.gap.received}.`
    : 'The stream needs a consistent snapshot.', '/events');
  for (const e of state.violations) add('violation', e.eventId,
    `Task ${e.taskId}: policy ${e.payload.ruleId} was violated: ${e.payload.summary}.`, entityRoute('tasks', 'task', e.taskId));
  // Failed tasks that share a reason are one item, so one cause reads once.
  const failures = new Map<string, { poisoned: boolean; reason: string; ids: string[] }>();
  for (const t of state.tasks.values()) if (t.status === 'failed') {
    const poisoned = t.poisonAttempts !== undefined, reason = t.reason ?? 'reason unknown';
    const group = failures.get(JSON.stringify([poisoned, reason])) ?? { poisoned, reason, ids: [] };
    group.ids.push(t.id);
    failures.set(JSON.stringify([poisoned, reason]), group);
  }
  for (const [id, { poisoned, reason, ids }] of failures) {
    const route = entityRoute('tasks', 'task', ids[0]);
    if (ids.length === 1) add('failed', id, `Task ${ids[0]} ${poisoned ? 'was poisoned' : 'failed'}: ${reason}.`, route);
    else add('failed', id, `${ids.length} tasks ${poisoned ? 'were poisoned' : 'failed'}: ${tidy(reason).slice(0, -1)} (${ids.join(', ')}).`, route,
      ids.map(task => ({ id: task, route: entityRoute('tasks', 'task', task) })));
  }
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
    const fleet = agentFleet(state, a.machineId, a.id), held = fleet.activeLeases.length;
    if (a.role === 'controller' && held && !['stalled', 'offline', 'exhausted'].includes(status)) {
      const subagents = fleet.load?.subagents ?? [];
      const quiet = a.lastHeartbeat !== undefined && clock.now - Date.parse(a.lastHeartbeat) >= clock.stallTimeoutMs;
      const leases = `${held} ${held === 1 ? 'lease' : 'leases'}`;
      if (subagents.length && subagents.every(sub => sub.state === 'stalled'))
        add('leaseStall', key, `${subject} holds ${leases} and every sub-agent has stalled.`, route);
      else if (quiet) add('leaseStall', key, `${subject} holds ${leases} and its heartbeat is late.`, route);
    }
    if (fleet.idleWithWork.value)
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
      if (!keys.has(key) && (batchEnd || !SETTLED.has(kindOf(key)))) onsets.delete(key);
    }
    for (const item of active) {
      if (!batchEnd && SETTLED.has(item.kind)) continue;
      if (!onsets.has(item.key)) onsets.set(item.key, event.sequence);
    }
  }
  return candidates(state, clock).flatMap(item => {
    // A lease stall shows only once its timestamp batch has settled, like a stall.
    if (item.kind === 'leaseStall' && events.length && !onsets.has(item.key)) return [];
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

/** Sub-agents report inside a controller's load; a registered agent with a sub-agent role never draws its own line. */
const isSubagent = (role: string | undefined) => /^sub-?agents?$/i.test(role ?? '');

export interface LineView {
  readonly id: string; readonly machineId: string; readonly machine: string; readonly kind: 'Controller' | 'Worker';
  readonly effective: EffectiveStatus; readonly route: string; readonly capacity: number;
  readonly slots: readonly { label: string; href: string }[]; readonly online: boolean;
  readonly usage: DeckViews['machines'][number]['agents'][number]['usage'];
}
/** One line per controller or worker, labelled by role. */
export function selectLines(state: ProjectionState, machines: DeckViews['machines']): LineView[] {
  return machines.flatMap(machine => machine.agents.filter(agent => !isSubagent(agent.role)).map(agent => {
    const fleet = agentFleet(state, machine.id, agent.id);
    return { id: agent.id, machineId: machine.id, machine: machine.name ?? machine.id,
      kind: agent.role === 'controller' ? 'Controller' as const : 'Worker' as const,
      effective: effectiveStatus(agent.status, agent.workerState, agent.usage), usage: agent.usage,
      route: entityRoute('fleet', 'node', `${machine.id}/${agent.id}`), capacity: fleet.leaseCapacity,
      online: machine.status === 'online',
      slots: fleet.activeLeases.map(lease => ({ label: `Task ${lease.taskId}`, href: `#${entityRoute('tasks', 'task', lease.taskId)}` })) };
  }));
}
/** "1 running · 5 in service · 2 offline": every count is over exactly the lines drawn, and they add up. */
export function summarizeLines(lines: readonly LineView[]) {
  const offline = lines.filter(line => !line.online || line.effective.state === 'offline').length;
  return { running: lines.filter(line => line.online && line.effective.state === 'busy').length,
    inService: lines.length - offline, offline, total: lines.length };
}

export interface RecentRow {
  readonly id: string; readonly sequence: number; readonly first: number; readonly type: EventType;
  readonly word: string; readonly count: number; readonly summary: string;
}
/** The last `limit` rows, newest first; consecutive events of one type collapse into one row with a count. */
export function selectRecent(events: DeckViews['communications'], limit = 5): RecentRow[] {
  const rows: RecentRow[] = [];
  for (let index = events.length - 1; index >= 0; index--) {
    const event = events[index], row = rows.at(-1);
    if (row && row.type === event.type) { rows[rows.length - 1] = { ...row, first: event.sequence, count: row.count + 1 }; continue; }
    if (rows.length === limit) break;
    rows.push({ id: event.id, sequence: event.sequence, first: event.sequence, type: event.type, word: eventWord(event.type),
      count: 1, summary: event.summary });
  }
  return rows;
}
