import { readFileSync } from 'node:fs';
import { parseScenario, Scenario } from '../../features/replay/scenario';
import { reduceEvent } from './reducer';
import { emptyProjection, ProjectionState } from './state';
import { selectScenario, SCENARIOS } from '../transports/scenarios';

// Recorded Relay runs imported verbatim by scripts/import-recording.mjs (sha256 checked against provenance).
const load = (name: string): Scenario => parseScenario(JSON.parse(readFileSync(`public/demo/${name}.json`, 'utf8')));
function replay(scenario: Scenario): ProjectionState {
  let state = emptyProjection();
  for (const event of scenario.events) {
    state = reduceEvent(state, event);
    expect(state.lastSequence, `event ${event.sequence} ${event.eventType}`).toBe(event.sequence);
  }
  return state;
}
const tally = (values: Iterable<{ status: string }>) =>
  [...values].reduce<Record<string, number>>((acc, v) => ({ ...acc, [v.status]: (acc[v.status] ?? 0) + 1 }), {});

describe('recorded Relay runs', () => {
  it('labels both recordings with their Relay commit and keeps the synthetic story selectable', () => {
    expect(load('fleet').metadata).toMatchObject({ synthetic: false,
      label: 'Recorded Relay run @ ddc9d69 (REL-018 fleet; simulated workers)' });
    expect(load('recovery').metadata.label).toBe('Recorded Relay run @ 326b354 (REL-009 recovery; simulated workers)');
    expect(selectScenario('').id).toBe('fleet');
    expect(selectScenario('?scenario=recovery').id).toBe('recovery');
    expect(selectScenario('?scenario=synthetic').url).toBe('demo/scenario.json');
    expect(selectScenario('?scenario=nope').id).toBe('fleet');
    expect(SCENARIOS.map(s => s.id)).toEqual(['fleet', 'recovery', 'synthetic']);
  });

  it('replays the REL-018 fleet recording without rejections and matches its provenance', () => {
    const scenario = load('fleet');
    const source = (scenario.metadata as unknown as { source: Record<string, unknown> }).source;
    // Literals copied from SwarmRelay main:demo/recordings/fleet/provenance.json, not from this file.
    expect(source).toMatchObject({ commit: 'ddc9d696f9ba288a6d93e81e2269d7f0a7cbd07f', assignment: 'REL-018',
      eventsSha256: '43dd0a9befda0575a44877151a2f05402c688210d6f25ae8177118fe66d2ec17' });
    expect(scenario.events).toHaveLength(148);
    expect(new Set(scenario.events.map(e => e.streamId))).toEqual(new Set(['2820001ea7bd42d798de019c0b2b9e3a']));
    const state = replay(scenario);
    expect(state.lastSequence).toBe(148);
    expect(state.diagnostics).toEqual([]);
    expect(tally(state.machines.values())).toEqual({ online: 2 });
    expect([...state.agents.values()].map(a => [a.id, a.role, a.leaseCapacity, a.status])).toEqual([
      ['synthetic-controller-fleet-one', 'controller', 3, 'idle'],
      ['synthetic-controller-fleet-two', 'controller', 3, 'busy'],
    ]);
    // Provenance: importCounts [6,0,0,3,3,0]; 3 leases live at the restart watermark; 3 exhaust items fail.
    expect(tally(state.tasks.values())).toEqual({ completed: 6, failed: 3, leased: 3 });
    expect(tally(state.attempts.values())).toEqual({ completed: 6, failed: 3, leased: 3, expired: 3 });
    expect([...state.tasks.values()].every(t => typeof t.boardRef === 'string')).toBe(true);
    // Lost attempts (fleet-one process loss) expire; their replacements complete on fleet-two.
    const lost = ['ca08fbba3525481881f52f6201f710b2', '0a1417d7c28e4dbebd6a54ced42e6619', 'd33b55deceaa4a92804fa6cc2ddcaed6'];
    for (const id of lost) expect([...state.attempts.values()].find(a => a.id === id)?.status).toBe('expired');
    expect(state.messages).toHaveLength(16);
    expect(state.acknowledgements).toHaveLength(16);
    expect(state.acknowledgements.every(a => a.machineId === 'commander' && a.agentId === 'commander')).toBe(true);
    expect(state.rejectedResults).toHaveLength(1);
    expect(state.approvals.size).toBe(0);
  });

  it('replays the REL-009 recovery recording without rejections', () => {
    const state = replay(load('recovery'));
    expect(state.lastSequence).toBe(97);
    expect(state.diagnostics).toEqual([]);
    expect(tally(state.machines.values())).toEqual({ online: 1 });
    expect(tally(state.agents.values())).toEqual({ idle: 2 });
    expect(tally(state.tasks.values())).toEqual({ completed: 5, failed: 1 });
    expect(tally(state.attempts.values())).toEqual({ completed: 5, failed: 1, expired: 1 });
    expect(state.rejectedResults).toHaveLength(2);
  });
});
