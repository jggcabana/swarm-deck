import { RelayEvent } from '../../core/events/event';
import { reduceEvent } from '../../core/projections/reducer';
import { agentStatus, machineStatus } from '../../core/projections/selectors';
import { agentKey, emptyProjection } from '../../core/projections/state';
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

/**
 * The moments a disruption first becomes visible on the replay clock. Folds the shared reducer and
 * selectors over the accepted events, so an incident is exactly what the deck shows at that event.
 */
export function selectIncidents(events: readonly RelayEvent[], freshness: FreshnessConfig = DEFAULT_FRESHNESS): Incident[] {
  const incidents: Incident[] = [];
  const last = new Map<string, string | undefined>();
  const entered = (key: string, value: string | undefined, watched: readonly string[]): boolean => {
    const before = last.get(key);
    last.set(key, value);
    return value !== undefined && value !== before && watched.includes(value);
  };
  let state = emptyProjection();
  for (const event of events) {
    state = reduceEvent(state, event);
    if (state.lastSequence !== event.sequence || state.seenIds.get(event.eventId) !== event.sequence) continue;
    const add = (kind: IncidentKind, sentence: string) =>
      incidents.push({ sequence: event.sequence, kind, tone: TONE[kind], sentence,
        label: `${sentence}, event ${event.sequence}`, timestamp: event.timestamp });
    if (event.eventType === 'ApprovalRequested') add('approval', `Approval requested for task ${event.taskId}`);
    if (event.eventType === 'PolicyViolationDetected') add('violation', `Policy violation ${event.payload.ruleId} on task ${event.taskId}`);
    if (event.eventType === 'TaskLeaseExpired') add('lease-expired', `Task ${event.taskId} lease expired`);
    const clock = { now: state.asOf ? Date.parse(state.asOf) : 0, ...freshness };
    for (const machine of state.machines.values()) {
      if (entered(`machine ${machine.id}`, machineStatus(machine, clock), ['offline'])) add('offline', `Machine ${machine.id} offline`);
    }
    for (const agent of state.agents.values()) {
      const key = agentKey(agent.machineId, agent.id);
      const subject = `${agent.role === 'controller' ? 'Controller' : 'Agent'} ${agent.id}`;
      const status = agentStatus(state, agent, clock);
      // An offline machine already explains its agents going offline.
      if (entered(`agent ${key}`, status, ['offline', 'stalled']) &&
          !(status === 'offline' && last.get(`machine ${agent.machineId}`) === 'offline')) {
        add(status === 'stalled' ? 'stall' : 'offline', `${subject} ${status}`);
      }
      if (entered(`worker ${key}`, agent.workerState, ['exhausted'])) add('exhausted', `${subject} exhausted`);
    }
  }
  return incidents;
}
