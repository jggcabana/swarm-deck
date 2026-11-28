import { readFileSync } from 'node:fs';
import { RelayEvent } from '../../core/events/event';
import { agentKey, attemptKey, emptyProjection } from '../../core/projections/state';
import { DEFAULT_FRESHNESS } from '../../shared/ui/view-config';
import { selectIncidents } from '../replay/incidents';
import { ReplaySource } from '../replay/replay-source';
import { parseScenario } from '../replay/scenario';
import { AttentionState, entityRoute, selectAttention, selectRunSummary } from './overview-selectors';

const load = (file: string) => parseScenario(JSON.parse(readFileSync(`public/demo/${file}.json`, 'utf8')));
function at(file: string, cursor: number): AttentionState {
  const scenario = load(file), source = new ReplaySource(scenario);
  source.seek(cursor);
  return { ...source.projection(), incidentOnsets: selectIncidents(scenario.events) };
}
const queue = (state: AttentionState) => selectAttention(state, {
  ...DEFAULT_FRESHNESS, now: state.asOf ? Date.parse(state.asOf) : 0,
});

describe('Overview attention selector', () => {
  it('shows recorded fleet exhaustion at #117, never before, and preserves its onset', () => {
    expect(queue(at('fleet', 116)).some(i => i.kind === 'exhausted')).toBe(false);
    expect(queue(at('fleet', 117)).find(i => i.kind === 'exhausted')).toMatchObject({
      sequence: 117, tone: 'error', sentence: 'Controller synthetic-controller-fleet-one is exhausted.',
      route: '/fleet?node=synthetic-machine-fleet-one%2Fsynthetic-controller-fleet-one',
    });
    expect(queue(at('fleet', 148)).find(i => i.kind === 'exhausted')?.sequence).toBe(117);
    expect(queue(at('fleet', 148)).filter(i => i.kind === 'failed')).toHaveLength(3);
  });

  it('adds an approval at request and removes it on resolution', () => {
    expect(queue(at('scenario', 59)).find(i => i.kind === 'approval')).toMatchObject({
      sequence: 59, route: '/tasks?task=review', tone: 'warning',
    });
    expect(queue(at('scenario', 71)).some(i => i.kind === 'approval')).toBe(false);
  });

  it('settles offline and stall onsets at the batch end, with no #71-#73 approval flicker', () => {
    expect(queue(at('scenario', 56)).some(i => i.kind === 'offline')).toBe(false);
    expect(queue(at('scenario', 57)).find(i => i.kind === 'offline')?.sequence).toBe(57);
    for (const cursor of [71, 72, 73, 87, 90]) {
      expect(queue(at('scenario', cursor)).some(i => i.kind === 'stall')).toBe(false);
    }
    expect(queue(at('scenario', 91)).find(i => i.kind === 'stall')).toMatchObject({ sequence: 91, sentence: 'Agent qa has stalled.' });
    expect(queue(at('scenario', 93)).some(i => i.kind === 'stall')).toBe(false);
    expect(queue(at('fleet', 70)).some(i => i.kind === 'stall')).toBe(false);
  });

  it('removes lease-holder attention after recovery lease expiry and counts the re-issued lease', () => {
    const before = at('recovery', 30), expired = at('recovery', 34);
    const key = [...before.attempts.keys()].find(key => before.attempts.get(key)?.taskId === 'loss')!;
    expect(before.attempts.get(key)?.status).toBe('leased');
    expect(expired.attempts.get(key)?.status).toBe('expired');
    const owner = before.attempts.get(key)!;
    for (const state of [before, expired]) state.agents.get(agentKey(owner.machineId, owner.agentId))!.load = {
      activeSubagents: 0, assignedTasks: 1, subagents: [],
    };
    const attentionKey = `idleWithWork:${agentKey(owner.machineId, owner.agentId)}`;
    expect(queue(before).some(i => i.key === attentionKey)).toBe(true);
    expect(queue(expired).some(i => i.key === attentionKey)).toBe(false);
    expect(selectRunSummary(at('recovery', 97)).expired).toBe(1);
  });

  it('orders all severities and gives each item a sentence, entity route and sequence', () => {
    const state: AttentionState = { ...emptyProjection(), lastSequence: 20, asOf: '2026-01-01T00:01:00Z',
      gap: { expected: 21, received: 23 } };
    const event = (eventType: string, payload: object) => ({ ...load('scenario').events[0], eventType, payload,
      eventId: eventType, sequence: 10, taskId: 'failed', machineId: 'm', agentId: 'exhausted' }) as RelayEvent;
    state.machines.set('m', { id: 'm', status: 'online', lastHeartbeat: state.asOf!, capabilities: [] });
    state.machines.set('gone', { id: 'gone', status: 'offline', capabilities: [] });
    for (const id of ['exhausted', 'stalled', 'idle']) state.agents.set(agentKey('m', id), {
      id, machineId: 'm', role: 'controller', capabilities: [], status: id === 'stalled' ? 'busy' : 'idle',
      lastProgress: '2026-01-01T00:00:00Z', workerState: id === 'exhausted' ? 'exhausted' : 'online',
      load: { activeSubagents: 0, assignedTasks: 1, subagents: [] },
    });
    state.tasks.set('failed', { id: 'failed', status: 'failed', reason: 'Completion rejected by the controller.', poisonAttempts: 3, dependsOn: [], requiredCapabilities: [] });
    const attempt = attemptKey('work', 'one');
    state.tasks.set('work', { id: 'work', status: 'leased', currentAttempt: attempt, dependsOn: [], requiredCapabilities: [] });
    state.attempts.set(attempt, { id: 'one', taskId: 'work', agentId: 'idle', machineId: 'm', status: 'leased',
      leaseId: 'lease', expiresAt: '2026-01-01T00:02:00Z', acquiredAt: state.asOf!, events: [] });
    state.approvals.set('approval', { id: 'approval', taskId: 'work', request: {
      approvalId: 'approval', category: 'change', summary: 'Review change', impact: 'Simulation only',
    } });
    state.violations = [event('PolicyViolationDetected', { ruleId: 'guardrail', severity: 'high', summary: 'Blocked action' }) as typeof state.violations[number]];
    state.messages = [event('AgentMessageSent', { messageId: 'question', type: 'QUESTION', recipientType: 'commander',
      recipientId: 'commander', summary: 'Which path?' }) as typeof state.messages[number]];
    state.rejectedResults = [event('ResultRejected', { code: 'stale-attempt', summary: 'Old result' }) as typeof state.rejectedResults[number]];
    const items = queue(state);
    expect(items.map(i => i.kind)).toEqual(['gap', 'violation', 'failed', 'exhausted', 'offline', 'stall', 'idleWithWork', 'approval', 'question', 'rejected']);
    expect(items.every(i => i.sequence > 0 && /[.!?]$/.test(i.sentence) && i.route.startsWith('/'))).toBe(true);
    expect(items.some(i => i.sentence.includes('..'))).toBe(false);
    state.attempts.get(attempt)!.status = 'expired';
    expect(queue(state).some(i => i.kind === 'idleWithWork')).toBe(false);
    state.acknowledgements = [event('MessageAcknowledged', { messageId: 'question', recipientId: 'commander' }) as typeof state.acknowledgements[number]];
    expect(queue(state).some(i => i.kind === 'question')).toBe(false);
    state.messages[0].payload.messageId = undefined;
    expect(queue(state).some(i => i.kind === 'question')).toBe(false);
  });

  it('is pure and deterministic; empty projections and reserved characters stay honest', () => {
    const state = at('fleet', 148), before = structuredClone(state);
    expect(queue(state)).toEqual(queue(state));
    expect(state).toEqual(before);
    expect(queue(emptyProjection())).toEqual([]);
    expect(entityRoute('tasks', 'task', 'work / ?#')).toBe('/tasks?task=work%20%2F%20%3F%23');
    expect(selectRunSummary(state)).toEqual({ completed: 6, failed: 3, expired: 3, exhausted: 1 });
  });
});
