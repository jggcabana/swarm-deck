import { agentKey, attemptKey, emptyProjection } from '../../core/projections/state';

/** Synthetic projection for Fleet presentation specs, independent of recording IDs. */
export function fleetFixture() {
  const state = emptyProjection();
  state.asOf = '2026-01-01T00:00:10Z';
  state.machines.set('m', { id: 'm', name: 'Workshop', status: 'online', capabilities: ['linux'],
    lastHeartbeat: state.asOf, resources: { cpuPercent: null, ramPercent: 20, simulated: true, asOf: state.asOf } });
  state.agents.set(agentKey('m', 'c'), { id: 'c', machineId: 'm', role: 'controller', runtime: 'sol',
    status: 'busy', workerState: 'online', capabilities: ['build'], leaseCapacity: 3, lastHeartbeat: state.asOf,
    lastProgress: state.asOf, load: { activeSubagents: 1, assignedTasks: 1,
      subagents: [{ subagentId: 'sub-1', runtime: 'sol', taskId: 't', state: 'running' }] } });
  state.tasks.set('t', { id: 't', boardRef: 'DCK-TEST', status: 'running', dependsOn: [], requiredCapabilities: [],
    currentAttempt: attemptKey('t', 'a') });
  state.attempts.set(attemptKey('t', 'a'), { id: 'a', taskId: 't', machineId: 'm', agentId: 'c', leaseId: 'lease',
    expiresAt: '2026-01-01T00:10:00Z', status: 'running', acquiredAt: state.asOf, events: [] });
  state.usage.set(agentKey('m', 'c'), [{ intervalStart: '2026-01-01T00:00:00Z', intervalEnd: state.asOf,
    asOf: state.asOf, source: 'simulated', windowPercent: 85, resetsAt: '2026-01-01T01:00:00Z' }]);
  return state;
}
