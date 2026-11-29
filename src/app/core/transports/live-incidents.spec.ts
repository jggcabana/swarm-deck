import { readFileSync } from 'node:fs';
import { RelayEvent } from '../events/event';
import { incidentTracker, selectIncidents, endsTimestampBatch } from '../../features/replay/incidents';
import { DEFAULT_FRESHNESS } from '../../shared/ui/view-config';

describe('Incremental live incidents', () => {
  it('appends settled timestamp batches without refolding the earlier timeline', () => {
    const events = JSON.parse(readFileSync('public/demo/fleet.json', 'utf8')).events as RelayEvent[];
    const tracker = incidentTracker();
    let start = 0, actual = tracker.append([]);
    for (let i = 0; i < events.length; i++) if (endsTimestampBatch(events, i)) {
      actual = tracker.append(events.slice(start, i + 1)); start = i + 1;
    }
    expect(actual).toEqual(selectIncidents(events));
    expect(tracker.append([])).toEqual(actual);
  });
  it('records a wall-clock offline transition once without a new event or an invented sequence', () => {
    const first = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')).events[0] as RelayEvent;
    const tracker = incidentTracker(); tracker.append([first]);
    const now = Date.parse(first.timestamp) + DEFAULT_FRESHNESS.heartbeatTimeoutMs;
    const incidents = tracker.append([], now);
    expect(incidents).toEqual([expect.objectContaining({ kind: 'offline', sequence: first.sequence })]);
    expect(tracker.append([], now + 1000)).toEqual(incidents);
  });
});
