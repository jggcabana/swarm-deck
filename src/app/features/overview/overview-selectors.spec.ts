import { readFileSync } from 'node:fs';
import { RelayEvent } from '../../core/events/event';
import { agentKey, attemptKey, emptyProjection } from '../../core/projections/state';
import { DEFAULT_FRESHNESS } from '../../shared/ui/view-config';
import { selectIncidents } from '../replay/incidents';
import { ReplaySource } from '../replay/replay-source';
import { parseScenario } from '../replay/scenario';
import { selectViews } from '../../shared/ui/view-selectors';
import { AttentionState, entityRoute, selectAttention, selectLines, selectRecent, selectRunSummary, summarizeLines } from './overview-selectors';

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
  it('shows recorded fleet exhaustion at #115, never before, and preserves its onset', () => {
    expect(queue(at('fleet', 114)).some(i => i.kind === 'exhausted')).toBe(false);
    expect(queue(at('fleet', 115)).find(i => i.kind === 'exhausted')).toMatchObject({
      sequence: 115, tone: 'error', sentence: 'Controller den-controller is exhausted.',
      route: '/fleet?node=den-tower%2Fden-controller',
    });
    expect(queue(at('fleet', 146)).find(i => i.kind === 'exhausted')?.sequence).toBe(115);
    // Three tasks failed for one reason: one item that names and links each task, ranked below the exhaustion that caused it.
    const failed = queue(at('fleet', 146)).filter(i => i.kind === 'failed');
    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatchObject({ sentence: '3 tasks failed: usage window exhausted (pan-107, pan-108, pan-109).', tone: 'error' });
    expect(failed[0].tasks?.map(t => t.route)).toEqual(['/tasks?task=pan-107', '/tasks?task=pan-108', '/tasks?task=pan-109']);
    expect(queue(at('fleet', 146)).map(i => i.kind).indexOf('exhausted')).toBeLessThan(queue(at('fleet', 146)).map(i => i.kind).indexOf('failed'));
  });

  it('raises a warning while a lease-holding controller has only stalled sub-agents, from the settled onset until its leases expire', () => {
    expect(queue(at('fleet', 13)).some(i => i.kind === 'leaseStall')).toBe(false);
    for (const cursor of [15, 30, 60, 63]) {
      expect(queue(at('fleet', cursor)).find(i => i.kind === 'leaseStall')).toMatchObject({
        sequence: 15, tone: 'warning', route: '/fleet?node=den-tower%2Fden-controller',
        sentence: 'Controller den-controller holds 3 leases and every sub-agent has stalled.',
      });
    }
    // At #64 the controller itself reads stalled, so its own stall item takes over from this one.
    expect(queue(at('fleet', 64)).some(i => i.kind === 'leaseStall')).toBe(false);
  });

  it('raises a lease-holder warning for a late heartbeat, and groups failures only when the reason matches', () => {
    const state: AttentionState = { ...emptyProjection(), lastSequence: 5, asOf: '2026-01-01T00:00:20Z' };
    state.machines.set('m', { id: 'm', status: 'online', lastHeartbeat: state.asOf!, capabilities: [] });
    state.agents.set(agentKey('m', 'c'), { id: 'c', machineId: 'm', role: 'controller', capabilities: [], status: 'idle',
      lastHeartbeat: '2026-01-01T00:00:04Z', load: { activeSubagents: 1, assignedTasks: 1, subagents: [
        { subagentId: 's', runtime: 'mock', taskId: 'work', state: 'running' }] } });
    const attempt = attemptKey('work', 'one');
    state.tasks.set('work', { id: 'work', status: 'leased', currentAttempt: attempt, dependsOn: [], requiredCapabilities: [] });
    state.attempts.set(attempt, { id: 'one', taskId: 'work', agentId: 'c', machineId: 'm', status: 'leased',
      leaseId: 'lease', expiresAt: '2026-01-01T00:02:00Z', acquiredAt: state.asOf!, events: [] });
    for (const [id, reason] of [['a', 'disk full'], ['b', 'disk full'], ['c', 'timeout']]) {
      state.tasks.set(id, { id, status: 'failed', reason, dependsOn: [], requiredCapabilities: [] });
    }
    const items = queue(state);
    // 16 s since the heartbeat passes the 15 s stall threshold; the 30 s offline threshold is not reached.
    expect(items.find(i => i.kind === 'leaseStall')?.sentence).toBe('Controller c holds 1 lease and its heartbeat is late.');
    expect(items.filter(i => i.kind === 'failed').map(i => i.sentence)).toEqual(['2 tasks failed: disk full (a, b).', 'Task c failed: timeout.']);
    state.agents.get(agentKey('m', 'c'))!.lastHeartbeat = '2026-01-01T00:00:10Z';
    expect(queue(state).some(i => i.kind === 'leaseStall')).toBe(false);
  });

  it('adds an approval at request and removes it on resolution', () => {
    expect(queue(at('scenario', 59)).find(i => i.kind === 'approval')).toMatchObject({
      sequence: 59, route: '/tasks?task=pan-304', tone: 'warning',
    });
    expect(queue(at('scenario', 71)).some(i => i.kind === 'approval')).toBe(false);
  });

  it('settles offline and stall onsets at the batch end, with no #71-#73 approval flicker', () => {
    expect(queue(at('scenario', 56)).some(i => i.kind === 'offline')).toBe(false);
    expect(queue(at('scenario', 57)).find(i => i.kind === 'offline')?.sequence).toBe(57);
    for (const cursor of [71, 72, 73, 87, 90]) {
      expect(queue(at('scenario', cursor)).some(i => i.kind === 'stall')).toBe(false);
    }
    expect(queue(at('scenario', 91)).find(i => i.kind === 'stall')).toMatchObject({ sequence: 91, sentence: 'Worker recipe-tester has stalled.' });
    expect(queue(at('scenario', 93)).some(i => i.kind === 'stall')).toBe(false);
    expect(queue(at('fleet', 70)).some(i => i.kind === 'stall')).toBe(false);
  });

  it('removes lease-holder attention after recovery lease expiry and counts the re-issued lease', () => {
    const before = at('recovery', 30), expired = at('recovery', 34);
    const key = [...before.attempts.keys()].find(key => before.attempts.get(key)?.taskId === 'pan-201')!;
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
    // Causes (exhausted, offline) rank above the task failures they explain.
    expect(items.map(i => i.kind)).toEqual(['gap', 'violation', 'exhausted', 'offline', 'failed', 'stall', 'idleWithWork', 'approval', 'question', 'rejected']);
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
    const state = at('fleet', 146), before = structuredClone(state);
    expect(queue(state)).toEqual(queue(state));
    expect(state).toEqual(before);
    expect(queue(emptyProjection())).toEqual([]);
    expect(entityRoute('tasks', 'task', 'work / ?#')).toBe('/tasks?task=work%20%2F%20%3F%23');
    expect(selectRunSummary(state)).toEqual({ completed: 6, failed: 3, expired: 3, exhausted: 1 });
  });
});

describe('Overview line and recent-event selectors', () => {
  const lines = (file: string, cursor: number) => {
    const state = at(file, cursor);
    return selectLines(state, selectViews(state).machines);
  };

  it('draws a line for every agent that is not a sub-agent and counts the summary from the same lines', () => {
    // Recovery registers its agents with a non-controller role: they are lines, labelled Worker.
    const recovery = lines('recovery', 50);
    expect(recovery.map(l => [l.kind, l.id])).toEqual([['Worker', 'attic-worker-1'], ['Worker', 'attic-worker-2']]);
    expect(summarizeLines(recovery)).toEqual({ running: 0, inService: 2, offline: 0, total: 2 });
    const synthetic = lines('scenario', 80);
    expect(synthetic.map(l => l.kind)).toEqual(['Controller', 'Worker', 'Worker', 'Worker', 'Worker', 'Worker', 'Worker']);
    // Offline lines (shelf-mini is down) are drawn and counted as offline, so the three counts cover all seven lines.
    expect(summarizeLines(synthetic)).toEqual({ running: 1, inService: 5, offline: 2, total: 7 });
    expect(lines('fleet', 146).map(l => [l.kind, l.id, l.effective.state])).toEqual([
      ['Controller', 'den-controller', 'exhausted'], ['Controller', 'shelf-controller', 'busy']]);
  });

  it('humanises recent events and collapses consecutive events of one type into one counted row', () => {
    const state = at('fleet', 146);
    const recent = selectRecent(selectViews(state).communications);
    expect(recent.map(r => [r.sequence, r.first, r.count, r.word])).toEqual([
      [146, 146, 1, 'Message acknowledged'], [145, 145, 1, 'Message sent'], [144, 142, 3, 'Message acknowledged'],
      [141, 139, 3, 'Message sent'], [138, 138, 1, 'Usage reported']]);
    // A commander recipient is named once, and no summary falls back to a wire type name.
    expect(recent[1].summary).toMatch(/^To commander: /);
    expect(recent.every(r => !/[a-z][A-Z]/.test(r.summary))).toBe(true);
    expect(selectRecent([])).toEqual([]);
  });
});
