import { effectiveStatus } from './effective-status';

describe('effectiveStatus', () => {
  it('lets the worker state outrank idle and busy', () => {
    expect(effectiveStatus('idle', 'exhausted').state).toBe('exhausted');
    expect(effectiveStatus('busy', 'paused').state).toBe('paused');
    expect(effectiveStatus('busy', 'draining').state).toBe('draining');
    expect(effectiveStatus('idle', 'offline').state).toBe('offline');
    expect(effectiveStatus('busy', 'online').state).toBe('busy');
    expect(effectiveStatus('idle', undefined).state).toBe('idle');
  });

  it('keeps the more severe controller status', () => {
    expect(effectiveStatus('offline', 'exhausted').state).toBe('offline');
    expect(effectiveStatus('stalled', 'paused').state).toBe('stalled');
    expect(effectiveStatus('failed', 'online').state).toBe('failed');
    expect(effectiveStatus('awaiting approval', 'online').state).toBe('awaiting approval');
  });

  it('names both readings when the worker state and the usage report disagree', () => {
    expect(effectiveStatus('idle', 'exhausted', { windowPercent: 0.062, source: 'simulated' }).conflict)
      .toBe('Worker reports exhausted; last usage report 0.062 % (simulated)');
    expect(effectiveStatus('busy', 'online', { windowPercent: 100, source: 'runner' }).conflict)
      .toBe('Usage window full; worker reports online; last usage report 100 % (runner)');
  });

  it('reports no conflict when the readings agree or usage is unknown', () => {
    expect(effectiveStatus('idle', 'exhausted', { windowPercent: 100, source: 'runner' }).conflict).toBeNull();
    expect(effectiveStatus('idle', 'exhausted', { windowPercent: null, source: 'unknown' }).conflict).toBeNull();
    expect(effectiveStatus('idle', 'exhausted').conflict).toBeNull();
  });
});
