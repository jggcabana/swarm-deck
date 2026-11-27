import { readFileSync } from 'node:fs';
import { compareUtcTimestamps, validateEvent } from './validate-event';

interface Fixture { name: string; expected: string; event: Record<string, unknown> }
const validFixtures: Fixture[] = JSON.parse(readFileSync('docs/contracts/fixtures/valid.json', 'utf8'));
const invalidFixtures: Fixture[] = JSON.parse(readFileSync('docs/contracts/fixtures/invalid.json', 'utf8'));
const invalidReasons: Record<string, string> = {
  'missing-stream-id': 'Invalid envelope field: streamId',
  'null-stream-id': 'Invalid envelope field: streamId',
  'missing-event-id': 'Invalid envelope field: eventId',
  'missing-version': 'Invalid envelope field: schemaVersion',
  'noninteger-version': 'Invalid envelope field: schemaVersion',
  'zero-sequence': 'Invalid envelope field: sequence',
  'negative-sequence': 'Invalid envelope field: sequence',
  'fractional-sequence': 'Invalid envelope field: sequence',
  'unsafe-sequence': 'Invalid envelope field: sequence',
  'non-utc-timestamp': 'Invalid envelope field: timestamp',
  'impossible-calendar-date': 'Invalid envelope field: timestamp',
  'array-payload': 'Invalid envelope field: payload',
  'null-payload': 'Invalid envelope field: payload',
  'unknown-type-with-invalid-envelope': 'Invalid envelope field: sequence',
  'missing-attempt-id': 'Required context ID: attemptId',
  'null-machine-id': 'Required context ID: machineId',
  'missing-lease-id': 'Invalid TaskStarted payload field: leaseId',
  'missing-simulation-flag': 'Invalid HeartbeatReceived payload field: simulated',
  'string-simulation-flag': 'Invalid HeartbeatReceived payload field: simulated',
  'cpu-above-maximum': 'Invalid HeartbeatReceived payload field: cpuPercent',
  'negative-ram': 'Invalid HeartbeatReceived payload field: ramPercent',
  'negative-token-count': 'Invalid UsageReported payload field: inputTokens',
  'fractional-token-count': 'Invalid UsageReported payload field: outputTokens',
  'unknown-usage-marked-as-zero': 'Unknown usage must not supply measurements',
  'inverted-usage-interval': 'Usage interval must increase',
  'unknown-usage-source': 'Invalid UsageReported payload field: source',
  'window-above-maximum': 'Invalid UsageReported payload field: windowPercent',
  'invalid-verification-status': 'Invalid TaskCompleted payload field: verification',
  'not-run-without-reason': 'Invalid TaskCompleted payload field: verification',
  'unsupported-control-action': 'Invalid ControlIssued payload field: action',
  'invalid-approval-simulation-flag': 'Invalid ApprovalResolved payload field: simulated',
  'breaking-schema-version': 'Unsupported schemaVersion',
  'heartbeat-renewal-missing-attempt': 'Renewal requires attemptId',
};

describe('frozen v0.1 fixture validation', () => {
  for (const fixture of [...validFixtures, ...invalidFixtures]) {
    it(fixture.name, () => {
      const result = validateEvent(fixture.event);
      expect(result.kind).toBe(fixture.expected);
      if (result.kind !== 'accept') expect(result.reason.trim().length).toBeGreaterThan(0);
      if (invalidFixtures.includes(fixture)) {
        expect(invalidReasons[fixture.name]).toBeDefined();
        expect(result).toEqual({ kind: fixture.expected, reason: invalidReasons[fixture.name] });
      }
    });
  }
  it.each([true, false])('accepts optional heartbeat exhausted=%s', exhausted => {
    const base = validFixtures.find(f => f.name === 'measured-heartbeat')!.event;
    expect(validateEvent({ ...base, payload: { simulated: false, exhausted } }).kind).toBe('accept');
  });
  it.each(['yes', 1, null, {}, []])('rejects nonboolean heartbeat exhausted=%s', exhausted => {
    const base = validFixtures.find(f => f.name === 'measured-heartbeat')!.event;
    expect(validateEvent({ ...base, payload: { simulated: false, exhausted } })).toEqual({
      kind: 'invalid-payload', reason: 'Invalid HeartbeatReceived payload field: exhausted',
    });
  });
  it.each([
    ['measured-heartbeat', 'renewal'], ['task-completed', 'headCommit'],
    ['agent-status-updated', 'reason'], ['synthetic-approval-request', 'simulated'],
  ])('rejects explicit null for nonmeasurement optional %s.%s', (name, field) => {
    const base = validFixtures.find(f => f.name === name)!.event;
    expect(validateEvent({ ...base, payload: { ...(base['payload'] as object), [field]: null } })).toEqual({
      kind: 'invalid-payload', reason: `Invalid ${base['eventType']} payload field: ${field}`,
    });
  });
  it('accepts explicit null for optional context and measurements', () => {
    const base = validFixtures.find(f => f.name === 'measured-heartbeat')!.event;
    expect(validateEvent({ ...base, agentId: null, taskId: null, attemptId: null, correlationId: null,
      payload: { simulated: false, cpuPercent: null, ramPercent: null } }).kind).toBe('accept');
  });
  it.each([null, [], 'event', 1])('rejects a nonobject envelope: %s', input => {
    expect(validateEvent(input).kind).toBe('invalid-envelope');
  });
  it('ignores additive fields and permits opaque prototype-like IDs', () => {
    const event = { ...validFixtures[0].event, machineId: '__proto__', extra: 'future',
      payload: { name: 'Synthetic machine', capabilities: [], status: 'future', extra: true } };
    expect(validateEvent(event).kind).toBe('accept');
  });
  it.each(['2026-13-01T00:00:00Z', '2026-01-01T24:00:00Z', '2026-01-01T00:60:00Z', '2026-02-29T00:00:00Z'])('rejects impossible UTC %s', timestamp => {
    expect(validateEvent({ ...validFixtures[0].event, timestamp }).kind).toBe('invalid-envelope');
  });
  it.each(['2024-02-29T00:00:00.1234567Z', '2026-01-01T00:00:00Z'])('accepts UTC %s', timestamp => {
    expect(validateEvent({ ...validFixtures[0].event, timestamp }).kind).toBe('accept');
  });
  it('retains timestamp precision beyond milliseconds in usage intervals', () => {
    const base = validFixtures.find(f => f.name === 'simulated-usage')!.event;
    expect(validateEvent({ ...base, payload: { source: 'runner', intervalStart: '2026-11-28T09:00:00.0001Z',
      intervalEnd: '2026-11-28T09:00:00.0002Z' } }).kind).toBe('accept');
    expect(compareUtcTimestamps('2026-11-28T09:00:00Z', '2026-11-28T09:00:00.000Z')).toBe(0);
    expect(compareUtcTimestamps('2026-11-28T09:00:00.1Z', '2026-11-28T09:00:00.0999Z')).toBeGreaterThan(0);
  });
  it('validates every required known payload independently of fixtures', () => {
    const types = new Set<string>();
    for (const fixture of validFixtures.filter(f => f.expected === 'accept')) {
      types.add(fixture.event['eventType'] as string);
      expect(validateEvent({ ...fixture.event, payload: {} }).kind).toBe('invalid-payload');
    }
    expect(types.size).toBe(24);
  });
});
