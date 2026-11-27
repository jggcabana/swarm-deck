import { Agent, AgentStatus, agentKey, Machine, MachineStatus, ProjectionState, TaskStatus } from './state';
import { compareUtcTimestamps } from '../events/validate-event';

/** All freshness is relative to the caller's deterministic replay clock, in milliseconds. */
export interface ReplayClock { now: number; heartbeatTimeoutMs: number; stallTimeoutMs: number; usageStaleMs: number }
function stale(timestamp: string | undefined, now: number, threshold: number): boolean {
  return timestamp !== undefined && now - Date.parse(timestamp) >= threshold;
}
export function machineStatus(machine: Machine, clock: ReplayClock): MachineStatus {
  return machine.status === 'online' && stale(machine.lastHeartbeat, clock.now, clock.heartbeatTimeoutMs) ? 'offline' : machine.status;
}
export function agentStatus(state: ProjectionState, agent: Agent, clock: ReplayClock): AgentStatus {
  const machine = state.machines.get(agent.machineId);
  if (agent.workerState === 'offline' || (machine && machineStatus(machine, clock) === 'offline') ||
      stale(agent.lastHeartbeat, clock.now, clock.heartbeatTimeoutMs)) return 'offline';
  if (agent.status === 'busy' && stale(agent.lastProgress, clock.now, clock.stallTimeoutMs)) return 'stalled';
  return agent.status;
}
const count = <T extends string>(values: T[], vocabulary: readonly T[]): Record<T, number> => {
  const result = Object.fromEntries(vocabulary.map(status => [status, 0])) as Record<T, number>;
  for (const value of values) result[value]++;
  return result;
};
export function fleetKpis(state: ProjectionState, clock: ReplayClock) {
  const machines = count([...state.machines.values()].map(m => machineStatus(m, clock)), ['online', 'offline', 'unknown'] as const);
  const agents = count([...state.agents.values()].map(a => agentStatus(state, a, clock)),
    ['idle', 'initializing', 'busy', 'awaiting approval', 'blocked', 'stalled', 'failed', 'offline'] as const);
  const tasks = count([...state.tasks.values()].map(t => t.status),
    ['queued', 'leased', 'running', 'blocked', 'awaiting approval', 'completed', 'failed', 'cancelled'] as readonly TaskStatus[]);
  const onlineAgents = [...state.agents.values()].filter(a => {
    const machine = state.machines.get(a.machineId);
    return machine !== undefined && machineStatus(machine, clock) === 'online' && agentStatus(state, a, clock) !== 'offline';
  });
  const busy = onlineAgents.filter(a => agentStatus(state, a, clock) === 'busy').length;
  return { asOf: state.asOf, machines, agents, tasks,
    pendingApprovals: [...state.approvals.values()].filter(a => a.request && !a.resolution).length,
    messages: state.messages.length,
    utilization: { busy, online: onlineAgents.length, value: onlineAgents.length ? busy / onlineAgents.length : null,
      label: onlineAgents.length ? `${busy}/${onlineAgents.length}` : 'N/A' } };
}

export function agentUsage(state: ProjectionState, machineId: string, agentId: string, clock: ReplayClock) {
  const reports = state.usage.get(agentKey(machineId, agentId)) ?? [];
  // Intervals may arrive out of chronological order. Latest interval is the current reading.
  const latest = reports.reduce<(typeof reports)[number] | undefined>((a, b) =>
    !a || compareUtcTimestamps(b.intervalEnd, a.intervalEnd) > 0 ? b : a, undefined);
  const sum = (field: 'inputTokens' | 'outputTokens'): number | null => {
    if (!reports.length || reports.some(r => r[field] == null)) return null;
    const total = reports.reduce((n, r) => n + r[field]!, 0);
    return Number.isSafeInteger(total) ? total : null;
  };
  return { inputTokens: sum('inputTokens'), outputTokens: sum('outputTokens'),
    sources: [...new Set(reports.map(r => r.source))].sort(),
    windowPercent: latest?.windowPercent ?? null, resetsAt: latest?.resetsAt ?? null,
    source: latest?.source ?? 'unknown', asOf: latest?.intervalEnd ?? null,
    freshness: latest ? stale(latest.intervalEnd, clock.now, clock.usageStaleMs) ? 'stale' as const : 'fresh' as const : 'missing' as const };
}
export function fleetUsage(state: ProjectionState, clock: ReplayClock) {
  const readings = [...state.agents.values()].map(a => agentUsage(state, a.machineId, a.id, clock));
  const sum = (field: 'inputTokens' | 'outputTokens'): number | null => {
    if (!readings.length || readings.some(r => r[field] === null)) return null;
    const total = readings.reduce((n, r) => n + r[field]!, 0);
    return Number.isSafeInteger(total) ? total : null;
  };
  return { inputTokens: sum('inputTokens'), outputTokens: sum('outputTokens'),
    sources: [...new Set(readings.flatMap(r => r.sources))].sort(),
    missingAgents: readings.filter(r => r.freshness === 'missing').length,
    staleAgents: readings.filter(r => r.freshness === 'stale').length, asOf: state.asOf };
}

/** Lease authority comes from current live attempts, never the reported load counts. */
export function agentFleet(state: ProjectionState, machineId: string, agentId: string) {
  const agent = state.agents.get(agentKey(machineId, agentId));
  const activeLeases = [...state.attempts].filter(([key, attempt]) =>
    attempt.machineId === machineId && attempt.agentId === agentId &&
    (attempt.status === 'leased' || attempt.status === 'running') && state.tasks.get(attempt.taskId)?.currentAttempt === key)
    .map(([, attempt]) => attempt);
  return { leaseCapacity: agent?.leaseCapacity ?? 1, activeLeases,
    load: agent?.load ?? null, loadAsOf: agent?.loadAsOf ?? null,
    idleWithWork: { value: activeLeases.length > 0 && agent?.load?.activeSubagents === 0, label: 'idle-with-work (heuristic)' } };
}

export function messageReceipts(state: ProjectionState) {
  return state.messages.map(message => {
    // Broadcast audience membership is not in the event contract; expose observed receipts only.
    const acknowledgements = message.payload.messageId === undefined ? [] : state.acknowledgements
      .filter(ack => ack.payload.messageId === message.payload.messageId &&
        (message.payload.recipientType === 'broadcast' || ack.payload.recipientId === message.payload.recipientId))
      .map(ack => ({ recipientId: ack.payload.recipientId, acknowledgedAt: ack.timestamp }));
    return { message, acknowledgements,
      acknowledged: message.payload.messageId === undefined || message.payload.recipientType === 'broadcast' ? null : acknowledgements.length > 0 };
  });
}
