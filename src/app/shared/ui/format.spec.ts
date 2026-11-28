import { identity, leaseExpiry, orUnknown, replayOffset, sentence, shortId, UNKNOWN, usagePercent } from './format';

describe('shared formatters', () => {
  it('renders every null or missing value as unknown and keeps zero', () => {
    expect(UNKNOWN).toBe('unknown');
    for (const value of [null, undefined, '', NaN, Infinity]) expect(orUnknown(value)).toBe('unknown');
    expect(orUnknown(0)).toBe('0');
    expect(orUnknown('desktop')).toBe('desktop');
  });

  it('shortens IDs to the first 8 characters without splitting characters', () => {
    expect(shortId('0f6c2a9e-7d3b-4c1a-9e5f-1b2c3d4e5f60')).toBe('0f6c2a9e');
    expect(shortId('work-1')).toBe('work-1');
    expect(shortId('abcdefg\u{1D538}z')).toBe('abcdefg\u{1D538}z');
    expect(shortId(null)).toBe('unknown');
    expect(shortId('')).toBe('unknown');
    expect(shortId('exhaust-1')).toBe('exhaust-1');
    expect(shortId('0123456789abcdef0123456789abcdef')).toBe('01234567');
    // A readable prefix stays; only the opaque tail shortens.
    expect(shortId('subagent-f565d6e6f8274de89c9d143df1c59420')).toBe('subagent-f565d6e6');
    expect(usagePercent(0.062)).toBe('0.06 %');
    expect(sentence('Already complete.')).toBe('Already complete.');
    expect(identity('commander', 'commander')).toBe('commander');
  });

  it('formats replay-relative time from the stream origin', () => {
    const origin = '2026-11-27T14:01:24.1041022Z';
    expect(replayOffset('2026-11-27T14:03:38.404Z', origin)).toBe('+02:14.3');
    expect(replayOffset(origin, origin)).toBe('+00:00.0');
    expect(replayOffset('2026-11-27T14:01:23.104Z', origin)).toBe('-00:01.0');
    expect(replayOffset('2026-11-27T15:11:24.104Z', origin)).toBe('+1:10:00.0');
    expect(replayOffset(Date.parse(origin) + 59_960, origin)).toBe('+01:00.0');
    expect(replayOffset(null, origin)).toBe('unknown');
    expect(replayOffset('not a time', origin)).toBe('unknown');
  });

  it('formats lease expiry relative to the replay clock', () => {
    const now = '2026-01-01T00:00:10Z';
    expect(leaseExpiry('2026-01-01T00:00:18Z', now)).toBe('expires in 8 s');
    expect(leaseExpiry('2026-01-01T00:00:17.200Z', now)).toBe('expires in 8 s');
    expect(leaseExpiry('2026-01-01T00:00:07Z', now)).toBe('expired 3 s ago');
    expect(leaseExpiry('2026-01-01T00:00:10Z', now)).toBe('expired just now');
    expect(leaseExpiry('2026-01-01T00:02:15Z', now)).toBe('expires in 2 min 5 s');
    expect(leaseExpiry('2026-01-01T00:03:10Z', now)).toBe('expires in 3 min');
    expect(leaseExpiry('2025-12-31T22:59:10Z', now)).toBe('expired 1 h 1 min ago');
    expect(leaseExpiry('2026-01-01T02:00:10Z', Date.parse(now))).toBe('expires in 2 h');
    expect(leaseExpiry(undefined, now)).toBe('unknown');
    expect(leaseExpiry('2026-01-01T00:00:18Z', null)).toBe('unknown');
  });
});
