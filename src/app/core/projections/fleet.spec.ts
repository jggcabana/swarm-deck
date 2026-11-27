import { readFileSync } from 'node:fs';
import { reduceEvent } from './reducer';
import { agentFleet, messageReceipts } from './selectors';
import { agentKey, attemptKey, emptyProjection, ProjectionState } from './state';

const fleet: { name: string; kind: string; value: Record<string, unknown> }[] =
  JSON.parse(readFileSync('docs/contracts/fixtures/fleet.json', 'utf8'));
const legacy: { name: string; event: Record<string, unknown> }[] =
  JSON.parse(readFileSync('docs/contracts/fixtures/valid.json', 'utf8'));
const owner = agentKey('machine-one', 'controller-one');
function append(state: ProjectionState, name: string, changes: Record<string, unknown> = {}) {
  const event = fleet.find(f => f.kind === 'event' && f.name === name)?.value ?? legacy.find(f => f.name === name)!.event;
  const sequence = state.lastSequence + 1;
  const next = reduceEvent(state, { ...event, streamId: 'synthetic-fleet', sequence, eventId: `fleet-${sequence}`, ...changes });
  expect(next.lastSequence).toBe(sequence);
  return next;
}
function assigned(): ProjectionState {
  let state = append(emptyProjection(), 'registered-capacity-16');
  for (const suffix of ['one', 'two']) {
    state = append(state, 'board-valid', { taskId: `task-${suffix}` });
    state = append(state, 'task-assigned', { machineId: 'machine-one', agentId: 'controller-one',
      taskId: `task-${suffix}`, attemptId: `attempt-${suffix}`,
      payload: { leaseId: `lease-${suffix}`, expiresAt: '2026-11-27T00:00:30Z' } });
  }
  return state;
}
const view = (state: ProjectionState) => agentFleet(state, 'machine-one', 'controller-one');

describe('fleet event projections', () => {
  it('retains controller metadata, capacity, board pointers and two live leases across registration', () => {
    const state = append(assigned(), 'registered-capacity-16');
    expect(state.agents.get(owner)).toMatchObject({ role: 'controller', leaseCapacity: 16, status: 'busy' });
    expect(view(state).activeLeases.map(a => a.leaseId)).toEqual(['lease-one', 'lease-two']);
    expect(state.tasks.get('task-one')?.boardRef).toBe(
      (fleet.find(f => f.name === 'board-valid')!.value['payload'] as Record<string, unknown>)['boardRef']);
    const legacyRegistration = append(state, 'agent-registered', { machineId: 'machine-one', agentId: 'controller-one' });
    expect(view(legacyRegistration).leaseCapacity).toBe(1);
    expect(view(legacyRegistration).activeLeases).toHaveLength(2);
  });
  it('applies plural renewals independently and retains load without using it as lease authority', () => {
    const state = append(assigned(), 'plural-renewals-two');
    expect(view(state).activeLeases.map(a => a.expiresAt)).toEqual(['2026-11-27T00:01:00Z', '2026-11-27T00:01:00Z']);
    expect(view(state).load).toEqual((fleet.find(f => f.name === 'accepted-load')!.value['payload'] as Record<string, unknown>)['load']);
    expect(view(state).idleWithWork.value).toBe(false);
    const idle = append(state, 'zero-load');
    expect(view(idle).idleWithWork).toEqual({ value: true, label: 'idle-with-work (heuristic)' });
    expect(view(append(idle, 'plural-renewals-empty', { payload: { simulated: true, renewals: [] } })).load).toEqual(view(idle).load);
    const invalid = reduceEvent(idle, { ...fleet.find(f => f.name === 'null-load')!.value,
      eventId: 'bad-load', sequence: idle.lastSequence + 1 });
    expect(invalid.lastSequence).toBe(idle.lastSequence);
    expect(view(invalid).load).toEqual(view(idle).load);
    expect(view(assigned()).load).toBeNull();
    expect(view(assigned()).idleWithWork.value).toBe(false);
    expect(view(append(emptyProjection(), 'zero-load')).idleWithWork.value).toBe(false);
  });
  it.each(['lease', 'owner', 'attempt', 'shorten', 'superseded'])('fences a %s mismatch without blocking the other plural renewal', mismatch => {
    let state = assigned();
    if (mismatch === 'superseded') state = append(state, 'task-assigned', { machineId: 'machine-one', agentId: 'controller-one',
      taskId: 'task-one', attemptId: 'replacement', payload: { leaseId: 'replacement', expiresAt: '2026-11-27T00:00:30Z' } });
    const entries = structuredClone((fleet.find(f => f.name === 'plural-renewals-two')!.value['payload'] as
      { renewals: { leaseId: string; taskId: string; attemptId: string; expiresAt: string }[] }).renewals);
    if (mismatch === 'lease') entries[0].leaseId = 'stale';
    if (mismatch === 'attempt') entries[0].attemptId = 'stale';
    if (mismatch === 'shorten') entries[0].expiresAt = '2026-11-27T00:00:10Z';
    if (mismatch === 'owner') {
      state = append(state, 'task-assigned', { machineId: 'other', agentId: 'other', taskId: 'task-one', attemptId: 'other',
        payload: { leaseId: 'lease-one', expiresAt: '2026-11-27T00:00:30Z' } });
      entries[0].attemptId = 'other';
    }
    const next = append(state, 'plural-renewals-two', { payload: { simulated: true, renewals: entries } });
    expect(next.attempts.get(attemptKey('task-one', mismatch === 'owner' ? 'other' : 'attempt-one'))?.expiresAt).toBe('2026-11-27T00:00:30Z');
    expect(next.attempts.get(attemptKey('task-two', 'attempt-two'))?.expiresAt).toBe('2026-11-27T00:01:00Z');
  });
  it('annotates progress with a subagent without changing lease ownership; releasing one lease keeps the controller busy', () => {
    const state = append(assigned(), 'progress-valid');
    expect(state.tasks.get('task-one')?.subagentId).toBe('item-one');
    expect(view(state).activeLeases.every(a => a.agentId === 'controller-one')).toBe(true);
    const completed = append(state, 'task-completed', { machineId: 'machine-one', agentId: 'controller-one', taskId: 'task-two', attemptId: 'attempt-two' });
    expect(view(completed).activeLeases.map(a => a.leaseId)).toEqual(['lease-one']);
    expect(completed.agents.get(owner)?.status).toBe('busy');
    const finished = append(completed, 'task-completed', { machineId: 'machine-one', agentId: 'controller-one', taskId: 'task-one', attemptId: 'attempt-one' });
    expect(view(finished).activeLeases).toEqual([]);
    expect(finished.agents.get(owner)?.status).toBe('idle');
  });
  it('projects commander sends and per-recipient acknowledgements without phantom workers or task effects', () => {
    const state = append(assigned(), 'commander-send');
    expect(state.machines.has('commander')).toBe(false);
    expect(messageReceipts(state)[0].acknowledgements).toEqual([]);
    expect(messageReceipts(state)[0].acknowledged).toBe(false);
    const acked = append(state, 'machine-ack');
    expect(acked.tasks).toEqual(state.tasks);
    expect(acked.attempts).toEqual(state.attempts);
    expect(messageReceipts(acked)[0].acknowledgements).toEqual([{ recipientId: 'machine-one', acknowledgedAt: '2026-11-27T00:00:00Z' }]);
    expect(messageReceipts(acked)[0].acknowledged).toBe(true);
    expect(messageReceipts(append(acked, 'machine-ack'))[0].acknowledgements).toHaveLength(1);
    let broadcast = append(emptyProjection(), 'sent-STATUS-broadcast');
    broadcast = append(append(broadcast, 'machine-ack'), 'commander-ack');
    expect(messageReceipts(broadcast)[0].acknowledgements.map(a => a.recipientId)).toEqual(['machine-one', 'commander']);
    expect(messageReceipts(broadcast)[0].acknowledged).toBeNull();
    expect(broadcast.tasks.size).toBe(0);
    expect(messageReceipts(append(emptyProjection(), 'agent-handoff'))[0].acknowledgements).toEqual([]);
    expect(messageReceipts(append(emptyProjection(), 'agent-handoff'))[0].acknowledged).toBeNull();
  });
});
