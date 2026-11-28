import { RelayEvent } from '../../core/events/event';
import { compareUtcTimestamps, validateEvent } from '../../core/events/validate-event';

export interface Scenario {
  /** `source` is provenance for recorded runs; it is read, never trusted for validation. */
  metadata: { label: string; synthetic: boolean; source?: { commit?: unknown; eventCount?: unknown } };
  events: RelayEvent[];
}

/** Fail atomically rather than playing a partially valid or reordered file. */
export function parseScenario(input: unknown): Scenario {
  const value = input as Partial<Scenario> | null;
  if (!value || !value.metadata || typeof value.metadata.label !== 'string' ||
      !value.metadata.label.trim() || typeof value.metadata.synthetic !== 'boolean' ||
      !Array.isArray(value.events) || !value.events.length) throw new Error('Invalid scenario metadata or events');
  const ids = new Set<string>();
  let previous: RelayEvent | undefined;
  for (const candidate of value.events) {
    const result = validateEvent(candidate);
    if (result.kind !== 'accept') throw new Error(`Invalid scenario event: ${result.reason}`);
    const event = result.event;
    if (event.sequence !== (previous?.sequence ?? 0) + 1 || ids.has(event.eventId) ||
        (previous && (event.streamId !== previous.streamId ||
          compareUtcTimestamps(event.timestamp, previous.timestamp) < 0))) {
      throw new Error('Scenario must be one contiguous, unique, time-ordered stream');
    }
    ids.add(event.eventId);
    previous = event;
  }
  return structuredClone(value as Scenario);
}

export async function loadScenario(url = 'demo/scenario.json'): Promise<Scenario> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Scenario load failed (${response.status})`);
  return parseScenario(await response.json());
}
