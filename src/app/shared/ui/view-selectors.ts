import { agentStatus, agentUsage, fleetKpis, machineStatus, ReplayClock } from '../../core/projections/selectors';
import { RelayEvent } from '../../core/events/event';
import { ReplayViewState } from './replay-view-state';
import { DEFAULT_FRESHNESS, FreshnessConfig } from './view-config';
import { attemptKey } from '../../core/projections/state';
import { eventWord } from './event-words';
import { replayOffset, shortId, usagePercent } from './format';

/** Freshness advances with the ordered replay, never the browser wall clock. */
export function selectViews(state: ReplayViewState, freshness: FreshnessConfig = DEFAULT_FRESHNESS, now?: number) {
  const clock: ReplayClock = { now: now ?? (state.asOf ? Date.parse(state.asOf) : 0),
    ...freshness };
  return {
    kpis: fleetKpis(state, clock),
    controller: { stream: state.streamId, sequence: state.lastSequence, asOf: state.asOf, gap: state.gap, snapshotRequired: state.snapshotRequired },
    machines: [...state.machines.values()].map(machine => ({ ...machine,
      status: machineStatus(machine, clock),
      agents: [...state.agents.values()].filter(agent => agent.machineId === machine.id)
        .map(agent => {
          const usage = agentUsage(state, agent.machineId, agent.id, clock);
          return { ...agent, status: agentStatus(state, agent, clock), usage,
            usageBand: usage.windowPercent === null ? 'unknown' : usage.windowPercent >= 100 ? 'exhausted' :
              usage.windowPercent >= 80 ? 'high' : 'available',
            newLeases: agent.workerState === 'exhausted' ? 'stopped: usage exhausted' :
              agentStatus(state, agent, clock) === 'offline' ? 'stopped: offline' :
              agent.workerState === 'paused' || agent.workerState === 'draining' ? 'stopped: worker control' : 'not restricted by worker state' };
        }) })),
    tasks: [...state.tasks.values()].map(task => ({ ...task,
      approvals: [...state.approvals.values()].filter(a => a.taskId === task.id),
      attempts: [...state.attempts.values()].filter(attempt => attempt.taskId === task.id)
        .map(attempt => ({ ...attempt, current: task.currentAttempt === attemptKey(task.id, attempt.id), fence: null })) })),
    communications: [...new Map([...(state.timeline ?? []), ...state.messages, ...state.controls, ...state.violations, ...state.rejectedResults,
      ...[...state.attempts.values()].flatMap(a => a.events)].map(e => [e.eventId, e])).values()]
      .sort((a, b) => a.sequence - b.sequence)
      .map(event => ({ id: event.eventId, sequence: event.sequence, timestamp: event.timestamp,
        machineId: event.machineId ?? '', agentId: event.agentId ?? '', type: event.eventType,
        summary: describeEvent(event, state.timeline?.[0]?.timestamp) })),
  };
}
/** `origin` is event #1's time, for replay-relative lease expiry; without it the ISO time is kept. */
function describeEvent(event: RelayEvent, origin?: string): string {
  // Opaque attempt IDs are shortened; inspectors keep the full ID in a title.
  const context = [event.taskId, event.attemptId && shortId(event.attemptId)].filter(Boolean);
  let detail: string;
  switch (event.eventType) {
    case 'AgentMessageSent':
      // A recipient named after its type (the commander) is said once.
      detail = `To ${event.payload.recipientId === event.payload.recipientType ? event.payload.recipientType
        : `${event.payload.recipientType} ${event.payload.recipientId}`}: ${event.payload.summary}`; break;
    case 'ApprovalRequested':
      detail = `${event.payload.simulated ? 'Simulated approval' : 'Recorded approval'} requested: ${event.payload.summary} / ${event.payload.impact}`; break;
    case 'ApprovalResolved':
      detail = `${event.payload.simulated ? 'Simulated approval' : 'Recorded approval'}: ${event.payload.decision}`; break;
    case 'UsageReported':
      detail = `Usage ${usagePercent(event.payload.windowPercent)} of window · ${event.payload.source}; tokens in ${event.payload.inputTokens ?? 'unknown'}, out ${event.payload.outputTokens ?? 'unknown'}`; break;
    case 'TaskCreated': detail = event.payload.title; break;
    case 'HeartbeatReceived': detail = 'Machine heartbeat received'; break;
    default: {
      const p = event.payload;
      detail = 'summary' in p ? p.summary : 'reason' in p && p.reason ? p.reason : 'action' in p ? p.action :
        'leaseId' in p ? `Lease ${shortId(p.leaseId)}${'expiresAt' in p ? ` expires ${origin ? replayOffset(p.expiresAt, origin) : p.expiresAt}` : ''}` :
        'state' in p ? p.state : 'status' in p ? p.status : 'name' in p ? p.name : 'role' in p ? p.role : eventWord(event.eventType);
    }
  }
  return [...context, detail].join(' / ');
}
export type DeckViews = ReturnType<typeof selectViews>;
