import { readFileSync } from 'node:fs';
import { reduceEvent } from './reducer';
import { agentKey, attemptKey, emptyProjection, ProjectionState } from './state';
import { agentStatus, agentUsage, fleetKpis, fleetUsage, machineStatus, ReplayClock } from './selectors';

const fixtures: { name: string; event: Record<string, unknown> }[] = JSON.parse(readFileSync('docs/contracts/fixtures/valid.json', 'utf8'));
const clock: ReplayClock = { now: Date.parse('2026-11-28T09:00:20Z'), heartbeatTimeoutMs: 60_000, stallTimeoutMs: 30_000, usageStaleMs: 60_000 };
const owner = agentKey('desktop-01', 'backend-01');
const firstAttempt = attemptKey('WEB-002', 'attempt-002-01');
function wire(name: string, sequence: number, changes: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...fixtures.find(f => f.name === name)!.event, sequence, eventId: `synthetic-${sequence}`, ...changes };
}
function replay(names: string[]): ProjectionState {
  return names.reduce((s, name, index) => reduceEvent(s, wire(name, index + 1)), emptyProjection());
}
function active(): ProjectionState {
  return replay(['machine-registered', 'agent-registered', 'simulated-heartbeat', 'task-created', 'task-assigned', 'task-started']);
}
function append(state: ProjectionState, name: string, changes: Record<string, unknown> = {}) {
  return reduceEvent(state, wire(name, state.lastSequence + 1, changes));
}
// Cursor/audit history may advance for rejected telemetry; business authority must not.
function authority(state: ProjectionState) {
  return { tasks: state.tasks, agents: state.agents,
    attempts: new Map([...state.attempts].map(([key, { events, ...attempt }]) => [key, attempt])) };
}

describe('ordered pure event projection', () => {
  it('replays every valid fixture with contiguous synthetic identities and derives counts from entities', () => {
    let state = emptyProjection();
    fixtures.forEach((f, i) => {
      // Standalone usage cases share an interval; move the unknown report to the next interval.
      const changes = f.name === 'unknown-usage' ? { payload: { ...(f.event['payload'] as object),
        intervalStart: '2026-11-28T09:01:12Z', intervalEnd: '2026-11-28T09:02:12Z' } } : {};
      state = reduceEvent(state, wire(f.name, i + 1, changes));
      expect(state.lastSequence).toBe(i + 1);
    });
    expect(state.messages).toHaveLength(1);
    expect(state.violations).toHaveLength(1);
    expect(state.rejectedResults).toHaveLength(3);
    expect(state.controls).toHaveLength(1);
    expect(state.tasks.get('WEB-002')?.status).toBe('completed');
    expect(state.diagnostics.some(d => d.code === 'skip-unknown-event')).toBe(true);
    // The last heartbeat restores machine connectivity. Completion released the agent;
    // later failed/expired/cancelled telemetry cannot overturn the completed task.
    const expectedMachines = [['desktop-01', 'online']];
    const expectedAgents = [[owner, 'idle']];
    expect([...state.machines].map(([id, machine]) => [id, machineStatus(machine, clock)])).toEqual(expectedMachines);
    expect([...state.agents].map(([id, agent]) => [id, agentStatus(state, agent, clock)])).toEqual(expectedAgents);
    const kpis = fleetKpis(state, clock);
    expect(kpis).toEqual({
      asOf: '2026-11-28T09:00:12Z',
      machines: { online: 1, offline: 0, unknown: 0 },
      agents: { idle: 1, initializing: 0, busy: 0, 'awaiting approval': 0, blocked: 0, stalled: 0, failed: 0, offline: 0 },
      tasks: { queued: 0, leased: 0, running: 0, blocked: 0, 'awaiting approval': 0, completed: 1, failed: 0, cancelled: 0 },
      pendingApprovals: 0, messages: 1, utilization: { busy: 0, online: 1, value: 0, label: '0/1' },
    });
    for (const [status, value] of Object.entries(kpis.machines)) expect(value).toBe(expectedMachines.filter(([, s]) => s === status).length);
    for (const [status, value] of Object.entries(kpis.agents)) expect(value).toBe(expectedAgents.filter(([, s]) => s === status).length);
  });
  it.each(['task-started', 'task-lease-expired'])('fences stale leaseId on %s for a live leased attempt', name => {
    const state = replay(['machine-registered', 'agent-registered', 'simulated-heartbeat', 'task-created', 'task-assigned']);
    expect(state.tasks.get('WEB-002')?.status).toBe('leased');
    const next = append(state, name, { payload: { leaseId: 'stale-lease', willRetry: true } });
    expect(authority(next)).toEqual(authority(state));
    expect(next.lastSequence).toBe(state.lastSequence + 1);
    expect(next.attempts.get(firstAttempt)?.events).toHaveLength(state.attempts.get(firstAttempt)!.events.length + 1);
  });
  it.each(['heartbeat-lease-renewal', 'task-completed'])('fences %s after live supersession', name => {
    const liveState = active();
    expect(liveState.attempts.get(firstAttempt)?.status).toBe('running');
    const secondAttempt = attemptKey('WEB-002', 'attempt-002-02');
    const state = append(liveState, 'task-assigned', { attemptId: 'attempt-002-02', agentId: 'replacement',
      payload: { leaseId: 'lease-002-02', expiresAt: '2026-11-28T09:02:12Z' } });
    expect(state.attempts.get(firstAttempt)?.status).toBe('superseded');
    expect(state.agents.get(owner)?.activeAttempt).toBeUndefined();
    expect(state.agents.get(owner)?.status).toBe('idle');
    expect(state.agents.get(agentKey('desktop-01', 'replacement'))?.activeAttempt).toBe(secondAttempt);
    const changes = name === 'heartbeat-lease-renewal' ? { payload: { simulated: false,
      renewal: { leaseId: 'lease-002-01', expiresAt: '2026-11-28T09:03:12Z' } } } : {};
    // Renewal is later than BOTH stored expiries: only fencing can reject it.
    const next = append(state, name, changes);
    expect(authority(next)).toEqual(authority(state));
    expect(next.attempts.get(firstAttempt)?.expiresAt).toBe('2026-11-28T09:01:12Z');
    expect(next.attempts.get(secondAttempt)?.expiresAt).toBe('2026-11-28T09:02:12Z');
    expect(next.lastSequence).toBe(state.lastSequence + 1);
  });
  it('leaves the original state and caller event untouched and replays deterministically', () => {
    const previous = active();
    const snapshot = structuredClone(previous);
    const event = wire('task-progress', 7);
    const eventCopy = structuredClone(event);
    const next = reduceEvent(previous, event);
    expect(previous).toEqual(snapshot);
    expect(event).toEqual(eventCopy);
    expect(next).toEqual(reduceEvent(previous, event));
    (event['payload'] as Record<string, unknown>)['summary'] = 'Changed outside reducer';
    expect(next.tasks.get('WEB-002')?.summary).toBe('Ran local tests');
  });
  it('deduplicates exact delivery with no state change and diagnoses conflicting identities', () => {
    const state = active();
    expect(reduceEvent(state, wire('task-started', 6))).toBe(state);
    for (const event of [wire('task-started', 6, { eventId: 'conflicting-id' }), wire('task-started', 7, { eventId: 'synthetic-6' })]) {
      const conflict = reduceEvent(state, event);
      expect(conflict.lastSequence).toBe(6);
      expect(conflict.tasks).toEqual(state.tasks);
      expect(conflict.snapshotRequired).toBe(true);
    }
  });
  it('surfaces a gap, catches up, and requires redelivery of the unapplied later event', () => {
    const state = active();
    const gap = reduceEvent(state, wire('task-completed', 9));
    expect(gap.gap).toEqual({ expected: 7, received: 9 });
    expect(gap.tasks).toBe(state.tasks);
    expect(gap.lastSequence).toBe(6);
    const filling = reduceEvent(gap, wire('task-progress', 7));
    expect(filling.gap).toEqual({ expected: 8, received: 9 });
    const caughtUp = reduceEvent(filling, wire('task-progress', 8));
    expect(caughtUp.gap).toBeNull();
    expect(reduceEvent(caughtUp, wire('task-completed', 9)).tasks.get('WEB-002')?.status).toBe('completed');
  });
  it('resets every stream-local projection on replacement, including deduplication and usage', () => {
    let state = append(active(), 'simulated-usage');
    state = append(state, 'agent-handoff');
    const reset = reduceEvent(state, wire('machine-registered', 1, { streamId: 'replacement' }));
    expect(reset.lastSequence).toBe(1);
    expect(reset.tasks.size + reset.agents.size + reset.usage.size + reset.attempts.size + reset.approvals.size + reset.messages.length).toBe(0);
    expect(reset.machines.size).toBe(1);
    const missing = reduceEvent(state, wire('task-started', 5, { streamId: 'replacement' }));
    expect(missing.lastSequence).toBe(0);
    expect(missing.gap).toEqual({ expected: 1, received: 5 });
    expect(missing.tasks.size).toBe(0);
  });
  it('does not advance on malformed or unsupported events; unknown types advance only the cursor', () => {
    const state = active();
    for (const changes of [{ schemaVersion: 2 }, { payload: {} }]) {
      const result = append(state, 'task-progress', changes);
      expect(result.lastSequence).toBe(6);
      expect(result.tasks).toEqual(state.tasks);
      expect(result.diagnostics.length).toBeGreaterThan(0);
    }
    const next = append(state, 'unknown-additive-event');
    expect(next.lastSequence).toBe(7);
    expect(next.tasks).toEqual(state.tasks);
  });
  it('fences old attempt telemetry and renewal after reassignment while retaining history', () => {
    let state = active();
    state = append(state, 'task-lease-expired');
    state = append(state, 'task-requeued');
    state = append(state, 'task-assigned', { attemptId: 'attempt-002-02', agentId: 'replacement',
      payload: { leaseId: 'lease-002-02', expiresAt: '2026-11-28T09:02:12Z' } });
    const task = structuredClone(state.tasks.get('WEB-002'));
    for (const name of ['task-progress', 'task-completed', 'task-failed', 'task-lease-expired', 'heartbeat-lease-renewal']) state = append(state, name);
    expect(state.tasks.get('WEB-002')).toEqual(task);
    expect(state.agents.get(agentKey('desktop-01', 'replacement'))?.activeAttempt).toBe(attemptKey('WEB-002', 'attempt-002-02'));
    expect(state.attempts.get(firstAttempt)?.status).toBe('expired');
    expect(state.attempts.get(firstAttempt)?.events.length).toBeGreaterThan(5);
    expect(state.attempts.get(firstAttempt)?.expiresAt).toBe('2026-11-28T09:01:12Z');
  });
  it('renews only a matching live lease and preserves worker state and lease on metadata upsert', () => {
    let state = append(active(), 'worker-exhausted');
    state = append(state, 'agent-registered', { payload: { role: 'reviewer', runtime: 'synthetic', capabilities: ['review'] } });
    expect(state.agents.get(owner)).toMatchObject({ role: 'reviewer', workerState: 'exhausted', activeAttempt: firstAttempt });
    state = append(state, 'heartbeat-lease-renewal', { payload: { simulated: false, renewal: { leaseId: 'lease-002-01', expiresAt: '2026-11-28T09:02:12Z' } } });
    expect(state.attempts.get(firstAttempt)?.expiresAt).toBe('2026-11-28T09:02:12Z');
    for (const payload of [{ simulated: true }, { simulated: true, renewal: { leaseId: 'wrong', expiresAt: '2026-11-28T09:03:12Z' } },
      { simulated: false, renewal: { leaseId: 'lease-002-01', expiresAt: '2026-11-28T09:01:12Z' } }]) state = append(state, 'heartbeat-lease-renewal', { payload });
    expect(state.attempts.get(firstAttempt)?.expiresAt).toBe('2026-11-28T09:02:12Z');
    expect(state.machines.get('desktop-01')?.resources).toMatchObject({ cpuPercent: null, ramPercent: null, simulated: false });
  });
  it.each(['task-completed', 'task-failed', 'task-cancelled', 'task-expired', 'task-poisoned'])('retires active claims on %s and keeps task and agent states separate', name => {
    const state = append(active(), name);
    expect(state.agents.get(owner)?.activeAttempt).toBeUndefined();
    expect(state.agents.get(owner)?.status).toBe('idle');
    expect(['completed', 'failed', 'cancelled']).toContain(state.tasks.get('WEB-002')?.status);
    expect(['leased', 'running']).not.toContain(state.attempts.get(firstAttempt)?.status);
  });
  it('allows retry after failure, but never resurrects completed or deadline-expired tasks', () => {
    expect(append(append(active(), 'task-failed'), 'task-requeued').tasks.get('WEB-002')?.status).toBe('queued');
    for (const name of ['task-completed', 'task-expired', 'task-poisoned']) {
      let state = append(active(), name);
      const status = state.tasks.get('WEB-002')?.status;
      state = append(state, 'task-requeued'); state = append(state, 'task-assigned');
      expect(state.tasks.get('WEB-002')?.status).toBe(status);
    }
  });
  it('matches approvals by stable ID and waits for all pending approvals', () => {
    let state = append(active(), 'synthetic-approval-request');
    state = append(state, 'synthetic-approval-request', { payload: { approvalId: 'second', category: 'synthetic', summary: 'Other review', impact: 'none' } });
    state = append(state, 'synthetic-approval-resolution');
    expect(state.tasks.get('WEB-002')?.status).toBe('awaiting approval');
    expect(fleetKpis(state, clock).pendingApprovals).toBe(1);
    state = append(state, 'synthetic-approval-resolution', { payload: { approvalId: 'second', decision: 'approved', operatorId: 'synthetic' } });
    expect(state.tasks.get('WEB-002')?.status).toBe('running');
    const unmatched = append(state, 'synthetic-approval-resolution', { payload: { approvalId: 'missing', decision: 'approved', operatorId: 'synthetic' } });
    expect(unmatched.diagnostics.at(-1)?.code).toBe('unmatched-approval');
  });
  it('restores the current preapproval status across successive approval cycles', () => {
    let state = append(append(active(), 'synthetic-approval-request'), 'synthetic-approval-resolution');
    state = append(append(state, 'task-lease-expired'), 'task-requeued');
    state = append(state, 'synthetic-approval-request', { payload: { approvalId: 'later', category: 'synthetic', summary: 'Review again', impact: 'none' } });
    state = append(state, 'synthetic-approval-resolution', { payload: { approvalId: 'later', decision: 'approved', operatorId: 'synthetic' } });
    expect(state.tasks.get('WEB-002')?.status).toBe('queued');
  });
  it('keeps deadline expiry ahead of later poison events', () => {
    let state = append(active(), 'task-expired');
    state = append(append(state, 'task-poisoned'), 'task-requeued');
    expect(state.tasks.get('WEB-002')).toMatchObject({ status: 'failed', reason: 'expired', deadline: '2026-11-28T09:01:12Z' });
  });
  it('ignores additive metadata and handles opaque IDs without dictionary collisions', () => {
    const state = reduceEvent(emptyProjection(), wire('machine-registered', 1, { machineId: '__proto__', payload: { name: 'Synthetic', capabilities: [], status: 'offline' } }));
    expect(state.machines.get('__proto__')?.status).toBe('unknown');
    expect(agentKey('a/b', 'c')).not.toBe(agentKey('a', 'b/c'));
  });
  it('does not announce unrelated entities from optional contextual IDs', () => {
    const machine = reduceEvent(emptyProjection(), wire('machine-registered', 1));
    expect(machine.agents.size).toBe(0);
    expect(machine.tasks.size).toBe(0);
    const task = reduceEvent(emptyProjection(), wire('task-created', 1));
    expect(task.tasks.size).toBe(1);
    expect(task.machines.size + task.agents.size).toBe(0);
  });
});

describe('projection-only selectors', () => {
  it('derives utilization and treats a zero denominator as N/A', () => {
    expect(fleetKpis(emptyProjection(), clock).utilization).toEqual({ busy: 0, online: 0, value: null, label: 'N/A' });
    expect(fleetKpis(active(), clock).utilization).toEqual({ busy: 1, online: 1, value: 1, label: '1/1' });
    expect(fleetKpis(append(active(), 'machine-disconnected'), clock).utilization.value).toBeNull();
  });
  it('uses only injected time for heartbeat age and progress stalls, without changing lease authority', () => {
    const state = active(); const snapshot = structuredClone(state);
    expect(agentStatus(state, state.agents.get(owner)!, { ...clock, now: Date.parse('2026-11-28T09:00:42Z') })).toBe('stalled');
    expect(agentStatus(state, state.agents.get(owner)!, { ...clock, now: Date.parse('2026-11-28T09:01:12Z') })).toBe('offline');
    expect(state).toEqual(snapshot);
    expect(state.attempts.get(firstAttempt)?.status).toBe('running');
  });
  it('preserves missing, unknown, measured zero, simulation and stale usage separately', () => {
    let state = active();
    expect(agentUsage(state, 'desktop-01', 'backend-01', clock)).toMatchObject({ inputTokens: null, freshness: 'missing', source: 'unknown' });
    state = append(state, 'simulated-usage', { payload: { intervalStart: '2026-11-28T09:00:00Z', intervalEnd: '2026-11-28T09:00:12Z', source: 'simulated', inputTokens: 0, outputTokens: 0 } });
    expect(fleetUsage(state, clock).inputTokens).toBe(0);
    expect(agentUsage(state, 'desktop-01', 'backend-01', { ...clock, now: Date.parse('2026-11-28T09:01:12Z') })).toMatchObject({ inputTokens: 0, freshness: 'stale', source: 'simulated' });
    state = append(state, 'unknown-usage');
    expect(fleetUsage(state, clock).inputTokens).toBeNull();
    expect(agentUsage(state, 'desktop-01', 'backend-01', clock).source).toBe('unknown');
    state = append(state, 'agent-registered', { agentId: 'no-usage' });
    expect(fleetUsage(state, clock)).toMatchObject({ inputTokens: null, outputTokens: null, missingAgents: 1 });
    expect(fleetUsage(state, clock).sources).toEqual(['simulated', 'unknown']);
    expect(agentUsage(state, 'desktop-01', 'no-usage', clock).sources).toEqual([]);
  });
  it('rejects overlapping intervals without advancing and accepts adjacent half-open intervals', () => {
    const state = append(active(), 'simulated-usage');
    const overlap = append(state, 'unknown-usage');
    expect(overlap.lastSequence).toBe(state.lastSequence);
    expect(overlap.diagnostics.at(-1)?.code).toBe('overlapping-usage');
    expect(overlap.usage).toEqual(state.usage);
    const adjacent = append(state, 'unknown-usage', { payload: { intervalStart: '2026-11-28T09:01:12Z', intervalEnd: '2026-11-28T09:02:12Z', source: 'unknown' } });
    expect(adjacent.lastSequence).toBe(state.lastSequence + 1);
  });
});
