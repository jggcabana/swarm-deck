import { readFileSync } from 'node:fs';
import { RelayEvent } from '../../core/events/event';
import { parseScenario } from './scenario';
import { selectIncidents } from './incidents';

const load = (file: string) => parseScenario(JSON.parse(readFileSync(`public/demo/${file}`, 'utf8'))).events;
const brief = (events: RelayEvent[], freshness?: Parameters<typeof selectIncidents>[1]) =>
  selectIncidents(events, freshness).map(i => `${i.sequence} ${i.kind}`);

describe('replay incident selector', () => {
  // Pinned from the event files: lease expiries and exhaustion are the raw TaskLeaseExpired and
  // WorkerStateChanged events; freshness is evaluated at the end of each timestamp batch.
  it.each([
    ['fleet.json', ['65 lease-expired', '67 lease-expired', '69 lease-expired', '117 exhausted']],
    ['recovery.json', ['31 lease-expired', '62 exhausted', '79 exhausted']],
    ['scenario.json', ['57 offline', '59 approval', '61 lease-expired', '75 exhausted', '91 stall']],
  ])('finds every incident in %s at the event that makes it visible', (file, expected) => {
    expect(brief(load(file))).toEqual(expected);
  });

  it('writes each incident as a plain sentence addressed by event', () => {
    const fleet = selectIncidents(load('fleet.json'));
    expect(fleet.at(-1)).toEqual({ sequence: 117, kind: 'exhausted', tone: 'error',
      sentence: 'Controller synthetic-controller-fleet-one exhausted',
      label: 'Controller synthetic-controller-fleet-one exhausted, event 117', timestamp: load('fleet.json')[116].timestamp });
    const synthetic = selectIncidents(load('scenario.json'));
    expect(synthetic.map(i => i.label)).toEqual([
      'Machine shelf-mini offline, event 57', 'Approval requested for task pan-304, event 59',
      'Task pan-303 lease expired, event 61',
      'Agent import-reviewer exhausted, event 75', 'Agent recipe-tester stalled, event 91']);
    expect(synthetic.map(i => i.tone)).toEqual(['error', 'warning', 'warning', 'error', 'warning']);
  });

  it('cross-checks event-borne incidents against the raw stream, one each', () => {
    for (const file of ['fleet.json', 'recovery.json', 'scenario.json']) {
      const events = load(file);
      const found = selectIncidents(events);
      for (const [type, kind] of [['TaskLeaseExpired', 'lease-expired'], ['ApprovalRequested', 'approval']] as const) {
        expect(found.filter(i => i.kind === kind).map(i => i.sequence))
          .toEqual(events.filter(e => e.eventType === type).map(e => e.sequence));
      }
    }
  });

  it('reports a policy violation and follows the configured stall threshold', () => {
    const events = load('scenario.json');
    const last = events.at(-1)!;
    const violation = { ...last, eventId: 'violation-1', sequence: last.sequence + 1, eventType: 'PolicyViolationDetected',
      machineId: null, agentId: null, taskId: 'pan-306', attemptId: null,
      payload: { ruleId: 'no-force-push', summary: 'Synthetic force push blocked', severity: 'high' } } as RelayEvent;
    expect(selectIncidents([...events, violation]).at(-1)?.label).toBe('Policy violation no-force-push on task pan-306, event 106');
    expect(brief(events, { heartbeatTimeoutMs: 30000, stallTimeoutMs: 60000, usageStaleMs: 60000 }))
      .toEqual(['57 offline', '59 approval', '61 lease-expired', '75 exhausted']);
  });

  it('is pure: the input is untouched and a repeat call is equal', () => {
    const events = load('recovery.json');
    const before = structuredClone(events);
    expect(selectIncidents(events)).toEqual(selectIncidents(events));
    expect(events).toEqual(before);
  });

  it('evaluates stall and offline at the last event of a same-timestamp batch, including #71-#73', () => {
    const events = load('scenario.json');
    expect(selectIncidents(events).some(i => i.kind === 'stall' && i.sequence >= 71 && i.sequence <= 73)).toBe(false);
    const disconnect = events[55];
    const heartbeat = { ...events[68], eventId: 'same-batch-reconnect', sequence: 57,
      timestamp: disconnect.timestamp, machineId: disconnect.machineId } as RelayEvent;
    expect(selectIncidents([...events.slice(0, 56), heartbeat]).filter(i => i.kind === 'offline')).toEqual([]);
    const after = { ...events[56], eventId: 'batch-tail', timestamp: disconnect.timestamp };
    expect(selectIncidents([...events.slice(0, 56), after]).filter(i => i.kind === 'offline').map(i => i.sequence)).toEqual([57]);
  });
});
