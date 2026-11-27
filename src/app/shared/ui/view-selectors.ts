import { agentStatus, fleetKpis, machineStatus, ReplayClock } from '../../core/projections/selectors';
import { attemptKey, ProjectionState } from '../../core/projections/state';

/** Freshness advances with the ordered replay, never the browser wall clock. */
export function selectViews(state: ProjectionState) {
  const clock: ReplayClock = { now: state.asOf ? Date.parse(state.asOf) : 0,
    heartbeatTimeoutMs: 30000, stallTimeoutMs: 15000, usageStaleMs: 60000 };
  return {
    kpis: fleetKpis(state, clock),
    controller: { stream: state.streamId, sequence: state.lastSequence, asOf: state.asOf },
    machines: [...state.machines.values()].map(machine => ({ ...machine,
      status: machineStatus(machine, clock),
      agents: [...state.agents.values()].filter(agent => agent.machineId === machine.id)
        .map(agent => ({ ...agent, status: agentStatus(state, agent, clock) })) })),
    tasks: [...state.tasks.values()].map(task => ({ ...task,
      attempts: [...state.attempts.values()].filter(attempt => attempt.taskId === task.id)
        .map(attempt => ({ ...attempt, current: task.currentAttempt === attemptKey(task.id, attempt.id), fence: null })) })),
    communications: [...state.messages, ...state.controls, ...state.violations, ...state.rejectedResults]
      .sort((a, b) => a.sequence - b.sequence)
      .map(event => ({ id: event.eventId, sequence: event.sequence, timestamp: event.timestamp,
        machineId: event.machineId ?? '', agentId: event.agentId ?? '', type: event.eventType,
        summary: 'summary' in event.payload ? event.payload.summary : event.payload.action })),
  };
}
export type DeckViews = ReturnType<typeof selectViews>;
