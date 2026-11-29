import { RelayEvent } from '../../core/events/event';
import { compareUtcTimestamps } from '../../core/events/validate-event';
import { reduceEvent } from '../../core/projections/reducer';
import { agentStatus, machineStatus } from '../../core/projections/selectors';
import { agentKey, emptyProjection } from '../../core/projections/state';
import { effectiveStatus } from '../../shared/ui/effective-status';
import { DEFAULT_FRESHNESS, FreshnessConfig } from '../../shared/ui/view-config';

export type IncidentKind = 'stall' | 'offline' | 'exhausted' | 'approval' | 'violation' | 'lease-expired';
export interface Incident {
  readonly sequence: number; readonly kind: IncidentKind; readonly tone: 'warning' | 'error';
  /** A plain sentence such as "Task work-1 lease expired"; `label` adds the event address. */
  readonly sentence: string; readonly label: string; readonly timestamp: string;
}

const TONE: Readonly<Record<IncidentKind, Incident['tone']>> = {
  stall: 'warning', approval: 'warning', 'lease-expired': 'warning', offline: 'error', exhausted: 'error', violation: 'error',
};

/** Both attention and the replay strip evaluate freshness once, after a timestamp batch. */
export const endsTimestampBatch = (events: readonly RelayEvent[], index: number): boolean =>
  !events[index + 1] || compareUtcTimestamps(events[index + 1].timestamp, events[index].timestamp) !== 0;

/**
 * The moments a disruption first becomes visible on the replay clock. Folds the shared reducer and
 * selectors over the accepted events, so an incident is exactly what the deck shows at that event.
 */
export function incidentTracker(freshness: FreshnessConfig = DEFAULT_FRESHNESS) {
  const incidents: Incident[] = [];
  const last = new Map<string, string | undefined>();
  const entered = (key: string, value: string | undefined, watched: readonly string[]): boolean => {
    const before = last.get(key);
    last.set(key, value);
    return value !== undefined && value !== before && watched.includes(value);
  };
  let state = emptyProjection();
  let latest: RelayEvent | undefined;
  const evaluate = (event: RelayEvent, now: number): void => {
    const add = (kind: IncidentKind, sentence: string) =>
      incidents.push({ sequence: event.sequence, kind, tone: TONE[kind], sentence,
        label: `${sentence}, event ${event.sequence}`, timestamp: event.timestamp });
    const clock = { now, ...freshness };
    for (const machine of state.machines.values()) {
      if (entered(`machine ${machine.id}`, machineStatus(machine, clock), ['offline'])) add('offline', `Machine ${machine.id} offline`);
    }
    for (const agent of state.agents.values()) {
      const key = agentKey(agent.machineId, agent.id);
      const subject = `${agent.role === 'controller' ? 'Controller' : 'Worker'} ${agent.id}`;
      const status = effectiveStatus(agentStatus(state, agent, clock), agent.workerState).state;
      // An offline machine already explains its agents going offline.
      if (entered(`agent ${key}`, status, ['offline', 'stalled']) &&
          !(status === 'offline' && last.get(`machine ${agent.machineId}`) === 'offline')) {
        add(status === 'stalled' ? 'stall' : 'offline', `${subject} ${status}`);
      }
      if (entered(`worker ${key}`, agent.workerState, ['exhausted'])) add('exhausted', `${subject} exhausted`);
    }
  };
  const append = (events: readonly RelayEvent[], now?: number): Incident[] => {
    for (const [index, event] of events.entries()) {
      state = reduceEvent(state, event);
      if (state.lastSequence !== event.sequence || state.seenIds.get(event.eventId) !== event.sequence) continue;
      latest = event;
      const add = (kind: IncidentKind, sentence: string) =>
        incidents.push({ sequence: event.sequence, kind, tone: TONE[kind], sentence,
          label: `${sentence}, event ${event.sequence}`, timestamp: event.timestamp });
      if (event.eventType === 'ApprovalRequested') add('approval', `Approval requested for task ${event.taskId}`);
      if (event.eventType === 'PolicyViolationDetected') add('violation', `Policy violation ${event.payload.ruleId} on task ${event.taskId}`);
      if (event.eventType === 'TaskLeaseExpired') add('lease-expired', `Task ${event.taskId} lease expired`);
      // Freshness is a property of the completed timestamp batch, not an intermediate row.
      // Event-borne incidents above retain their own canonical sequence.
      if (!endsTimestampBatch(events, index)) {
        for (const agent of state.agents.values()) {
          const key = agentKey(agent.machineId, agent.id);
          const subject = `${agent.role === 'controller' ? 'Controller' : 'Worker'} ${agent.id}`;
          if (entered(`worker ${key}`, agent.workerState, ['exhausted'])) add('exhausted', `${subject} exhausted`);
        }
        continue;
      }
      evaluate(event, Date.parse(event.timestamp));
    }
    if (latest && now !== undefined) evaluate(latest, now);
    return [...incidents];
  };
  return { append };
}

export function selectIncidents(events: readonly RelayEvent[], freshness: FreshnessConfig = DEFAULT_FRESHNESS): Incident[] {
  return incidentTracker(freshness).append(events);
}
