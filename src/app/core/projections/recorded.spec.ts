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
      label: 'Recorded Relay run @ 130ce7b (REL-018 fleet; simulated workers)' });
    expect(load('recovery').metadata.label).toBe('Recorded Relay run @ ad00f18 (REL-009 recovery; simulated workers)');
    expect(selectScenario('').id).toBe('fleet');
    expect(selectScenario('?scenario=recovery').id).toBe('recovery');
    expect(selectScenario('?scenario=synthetic').url).toBe('demo/scenario.json');
    expect(selectScenario('?scenario=nope').id).toBe('fleet');
    // The hash query is read too; the search wins when both name one.
    expect(selectScenario('', '#/overview?scenario=recovery&at=50').id).toBe('recovery');
    expect(selectScenario('?scenario=synthetic', '#/overview?scenario=recovery').id).toBe('synthetic');
    expect(selectScenario('', '#/overview').id).toBe('fleet');
    expect(SCENARIOS.map(s => s.id)).toEqual(['fleet', 'recovery', 'synthetic']);
  });

  it('replays the REL-018 fleet recording without rejections and matches its provenance', () => {
    const scenario = load('fleet');
    const source = (scenario.metadata as unknown as { source: Record<string, unknown> }).source;
    // Literals copied from SwarmRelay REL-023:demo/recordings/fleet/provenance.json, not from this file.
    expect(source).toMatchObject({ commit: '130ce7bda217e18015a31b52f029b63636be8ad4', assignment: 'REL-018',
      eventsSha256: '3dcfadf05ed02bcfa0d391294e55aca9a0047eb1d79bd289398c932dd5077941' });
    expect(scenario.events).toHaveLength(146);
    expect(new Set(scenario.events.map(e => e.streamId))).toEqual(new Set(['77a29e110f194ae8a62eb2a2090a318f']));
    const state = replay(scenario);
    expect(state.lastSequence).toBe(146);
    expect(state.diagnostics).toEqual([]);
    expect(tally(state.machines.values())).toEqual({ online: 2 });
    expect([...state.agents.values()].map(a => [a.id, a.role, a.leaseCapacity, a.status])).toEqual([
      ['den-controller', 'controller', 3, 'idle'],
      ['shelf-controller', 'controller', 3, 'busy'],
    ]);
    // Provenance: importCounts [6,0,0,3,3,0]; 3 leases live at the restart watermark; 3 exhaust items fail.
    expect(tally(state.tasks.values())).toEqual({ completed: 6, failed: 3, leased: 3 });
    expect(tally(state.attempts.values())).toEqual({ completed: 6, failed: 3, leased: 3, expired: 3 });
    expect([...state.tasks.values()].every(t => typeof t.boardRef === 'string')).toBe(true);
    // Lost attempts (den-tower process loss) expire; their replacements complete on shelf-mini.
    const lost = ['f565d6e6f8274de89c9d143df1c59420', '47b4f10e1a8f42ed82cf93a3269c0861', 'b8a080f8123b41bf9b26b93ac8d78956'];
    for (const id of lost) expect([...state.attempts.values()].find(a => a.id === id)?.status).toBe('expired');
    expect(state.messages).toHaveLength(16);
    expect(state.acknowledgements).toHaveLength(16);
    expect(state.acknowledgements.every(a => a.machineId === 'commander' && a.agentId === 'commander')).toBe(true);
    expect(state.rejectedResults).toHaveLength(1);
    expect(state.approvals.size).toBe(0);
  });

  it('replays the REL-009 recovery recording without rejections', () => {
    const scenario = load('recovery');
    expect(scenario.metadata.source).toMatchObject({ commit: 'ad00f1870b2dbd885fb7d833b3d352133ba9d1b4', assignment: 'REL-009',
      eventsSha256: '4814aa331f34aa8d2266cc9824634de0a864898af74ff7ee06ece01d9c43415b', eventCount: 97 });
    expect(new Set(scenario.events.map(e => e.streamId))).toEqual(new Set(['703cdf8d2dd24abe819653ea201ce16b']));
    const state = replay(scenario);
    expect(state.lastSequence).toBe(97);
    expect(state.diagnostics).toEqual([]);
    expect(tally(state.machines.values())).toEqual({ online: 1 });
    expect(tally(state.agents.values())).toEqual({ idle: 2 });
    expect(tally(state.tasks.values())).toEqual({ completed: 5, failed: 1 });
    expect(tally(state.attempts.values())).toEqual({ completed: 5, failed: 1, expired: 1 });
    expect(state.rejectedResults).toHaveLength(2);
  });
});
