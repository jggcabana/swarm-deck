import { RelayEvent } from '../../core/events/event';

/** Synthetic events only; callers override type/payload together for each tested wire variant. */
export function sample(sequence: number, overrides: Partial<RelayEvent> = {}): RelayEvent {
  return { schemaVersion: 1, streamId: 'synthetic', eventId: `event-${sequence}`, sequence,
    timestamp: `2026-01-01T00:00:${String(sequence % 60).padStart(2, '0')}Z`, eventType: 'TaskProgressReported',
    machineId: 'alpha', agentId: 'a', taskId: 'delivery', attemptId: 'attempt', payload: { summary: `progress ${sequence}` },
    ...overrides } as RelayEvent;
}
