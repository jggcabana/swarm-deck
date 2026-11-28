import { EVENT_WORDS, describeEvent, entityHref, eventGroup, eventSeverity, eventWindow, filterEvents, payloadFields } from './events-selectors';
import { sample } from './events-fixtures';

const filters = { group: '', type: '', machine: '', agent: '', task: '' };
describe('Events selectors', () => {
  it('filters by grouped type, exact type, machine, controller and case-insensitive task', () => {
    const rows = [sample(1), sample(2, { machineId: 'beta', agentId: 'b' })];
    expect(filterEvents(rows, { ...filters, group: 'Tasks and leases', machine: 'alpha', agent: 'a', task: 'DELIV' }).map(e => e.sequence)).toEqual([1]);
    expect(filterEvents(rows, { ...filters, type: 'TaskCreated' })).toEqual([]);
    expect(['UsageReported', 'AgentMessageSent', 'ApprovalRequested', 'MachineRegistered'].map(type => eventGroup(type as keyof typeof EVENT_WORDS)))
      .toEqual(['Usage', 'Messages', 'Policy', 'Fleet']);
  });
  it('tiers failures, expiries, rejections, approvals and violations with visible severity words', () => {
    expect(['TaskFailed', 'TaskPoisoned', 'PolicyViolationDetected'].map(t => eventSeverity(t as keyof typeof EVENT_WORDS))).toEqual(['Error', 'Error', 'Error']);
    expect(['TaskLeaseExpired', 'TaskExpired', 'ResultRejected', 'ApprovalRequested', 'ApprovalResolved'].map(t => eventSeverity(t as keyof typeof EVENT_WORDS)))
      .toEqual(['Warning', 'Warning', 'Warning', 'Warning', 'Warning']);
    expect(eventSeverity('HeartbeatReceived')).toBe('Routine');
  });
  it('describes events with plain verbs and honest context, without inventing requeue outcomes', () => {
    const event = sample(1, { eventType: 'TaskLeaseExpired', payload: { leaseId: 'l', willRetry: true } });
    expect(describeEvent(event)).toBe('Lease expired on alpha · a for delivery; retry allowed');
    expect(describeEvent(sample(2, { machineId: null, agentId: null }))).not.toMatch(/no machine|no agent|TaskProgressReported/);
    expect(Object.values(EVENT_WORDS)).toHaveLength(25);
    expect(entityHref('agent', event)).toBe('#/fleet?node=alpha%2Fa');
    expect(entityHref('machine', event)).toBe('#/fleet?node=alpha');
    expect(entityHref('task', event)).toBe('#/tasks?task=delivery');
  });
  it('flattens nested payloads into definition pairs and preserves null as unknown', () => {
    expect(payloadFields({ load: { count: 0 }, capabilities: ['build'], percent: null }))
      .toEqual([['load.count', '0'], ['capabilities.0', 'build'], ['percent', 'unknown']]);
  });
  it('bounds 5,000 synthetic rows to 100 per window and retains access to every sequence', () => {
    const rows = Array.from({ length: 5000 }, (_, index) => sample(index + 1));
    expect(eventWindow(rows.slice(0, 500), 0).rows).toHaveLength(500);
    expect(eventWindow(rows.slice(0, 501), 0).rows).toHaveLength(100);
    const windows = Array.from({ length: 50 }, (_, page) => eventWindow(rows, page));
    expect(windows.flatMap(w => w.rows).map(e => e.sequence)).toEqual(rows.map(e => e.sequence));
    expect(eventWindow(rows, 99).rows.at(-1)?.sequence).toBe(5000);
    expect(eventWindow([], 99).start).toBe(0);
  });
});
