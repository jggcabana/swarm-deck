import { readFileSync } from 'node:fs';
import { validateEvent } from './validate-event';

const fixtures: { name: string; kind: string; value: unknown; expected: string }[] =
  JSON.parse(readFileSync('docs/contracts/fixtures/fleet.json', 'utf8'));

describe('refreshed fleet event contract', () => {
  for (const fixture of fixtures.filter(f => f.kind === 'event')) {
    it(fixture.name, () => expect(validateEvent(fixture.value).kind).toBe(fixture.expected));
  }
  it('counts and logs excluded HTTP shapes', () => {
    const excluded = fixtures.filter(f => f.kind !== 'event');
    const counts = Object.fromEntries([...new Set(excluded.map(f => f.kind))]
      .map(kind => [kind, excluded.filter(f => f.kind === kind).length]));
    expect(counts).toEqual({ capacity: 7, message: 28, 'message-body': 3,
      'registration-capacity': 6, pointer: 4, 'principal-identities': 5 });
    console.info('Skipped 53 fleet HTTP request/response/field cases: outside event-envelope/payload validation', counts);
  });
});
