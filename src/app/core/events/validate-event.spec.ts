import { readFileSync } from 'node:fs';
import { compareUtcTimestamps, validateEvent } from './validate-event';

interface Fixture { name: string; expected: string; event: Record<string, unknown> }
const validFixtures: Fixture[] = JSON.parse(readFileSync('docs/contracts/fixtures/valid.json', 'utf8'));
const invalidFixtures: Fixture[] = JSON.parse(readFileSync('docs/contracts/fixtures/invalid.json', 'utf8'));

describe('frozen v0.1 fixture validation', () => {
  for (const fixture of [...validFixtures, ...invalidFixtures]) {
    it(fixture.name, () => {
      const result = validateEvent(fixture.event);
      expect(result.kind).toBe(fixture.expected);
      if (result.kind !== 'accept') expect(result.reason.trim().length).toBeGreaterThan(0);
    });
  }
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
