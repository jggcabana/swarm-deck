/** Replay sources shipped in public/demo. The first entry is the default. */
export interface ScenarioEntry { id: string; name: string; url: string }

export const SCENARIOS: readonly ScenarioEntry[] = [
  { id: 'fleet', name: 'Recorded Pantry fleet run', url: 'demo/fleet.json' },
  { id: 'recovery', name: 'Recorded Pantry recovery run', url: 'demo/recovery.json' },
  { id: 'synthetic', name: 'Synthetic Pantry story', url: 'demo/scenario.json' },
];

/** `?scenario=` from the search, else from the hash query (`#/overview?scenario=recovery&at=50`). */
export function scenarioParam(search: string, hash = ''): string | null {
  const query = hash.includes('?') ? hash.slice(hash.indexOf('?')) : '';
  return new URLSearchParams(search).get('scenario') ?? new URLSearchParams(query).get('scenario');
}

/** Picks the `?scenario=` entry; unknown or missing ids fall back to the default. */
export function selectScenario(search: string, hash = ''): ScenarioEntry {
  const id = scenarioParam(search, hash);
  return SCENARIOS.find(entry => entry.id === id) ?? SCENARIOS[0];
}
