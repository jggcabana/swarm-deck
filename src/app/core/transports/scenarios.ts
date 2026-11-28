/** Replay sources shipped in public/demo. The first entry is the default. */
export interface ScenarioEntry { id: string; name: string; url: string }

export const SCENARIOS: readonly ScenarioEntry[] = [
  { id: 'fleet', name: 'Recorded Pantry fleet run', url: 'demo/fleet.json' },
  { id: 'recovery', name: 'Recorded Pantry recovery run', url: 'demo/recovery.json' },
  { id: 'synthetic', name: 'Synthetic 3-machine story', url: 'demo/scenario.json' },
];

/** Picks the `?scenario=` entry; unknown or missing ids fall back to the default. */
export function selectScenario(search: string): ScenarioEntry {
  const id = new URLSearchParams(search).get('scenario');
  return SCENARIOS.find(entry => entry.id === id) ?? SCENARIOS[0];
}
