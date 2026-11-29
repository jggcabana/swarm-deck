import { readFileSync } from 'node:fs';
import { RelayEvent } from '../events/event';
import { agentStatus, machineStatus } from '../projections/selectors';
import { DEFAULT_FRESHNESS } from '../../shared/ui/view-config';
import { ReplayClock } from './event-transport';
import { LiveSource } from './live-source';

class Clock implements ReplayClock {
  time = Date.parse('2026-01-01T00:00:00Z');
  jobs = new Map<number, { at: number; callback: () => void }>();
  serial = 0;
  now = () => this.time;
  schedule(callback: () => void, delay: number) { const id = ++this.serial; this.jobs.set(id, { at: this.time + delay, callback }); return id; }
  cancel(handle: unknown) { this.jobs.delete(handle as number); }
  async advance(ms: number) {
    const until = this.time + ms;
    for (;;) {
      const job = [...this.jobs].sort((a, b) => a[1].at - b[1].at).find(([, j]) => j.at <= until);
      if (!job) break;
      this.time = job[1].at; this.jobs.delete(job[0]); job[1].callback(); await settle();
    }
    this.time = until;
  }
}
async function settle() { for (let i = 0; i < 12; i++) await Promise.resolve(); }
const base = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')).events[0] as RelayEvent;
const event = (sequence: number, streamId = 'first'): RelayEvent => ({ ...base, eventId: `${streamId}-${sequence}`, sequence, streamId });
const page = (events: RelayEvent[] = [], streamId = 'first', nextAfter = events.at(-1)?.sequence ?? 0) => new Response(JSON.stringify({ streamId, events, nextAfter }));

describe('LiveSource', () => {
  let source: LiveSource | undefined;
  afterEach(() => source?.close());
  it('catches up full 500-event pages immediately, then polls every second with no browser credential', async () => {
    const clock = new Clock();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(page(Array.from({ length: 500 }, (_, i) => event(i + 1))))
      .mockImplementation(async () => page([event(501)]));
    source = new LiveSource(fetcher, clock); await settle();
    expect(source.eventCount()).toBe(500);
    await clock.advance(0);
    expect(source.eventCount()).toBe(501);
    expect(fetcher.mock.calls[1][0]).toBe('relay/events?after=500&limit=500');
    expect(fetcher.mock.calls[0][1]).toMatchObject({ credentials: 'omit', cache: 'no-store' });
    expect(fetcher.mock.calls[0][1]?.headers).toBeUndefined();
    await clock.advance(999); expect(fetcher).toHaveBeenCalledTimes(2);
    await clock.advance(1); expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it('ignores duplicates and old sequences; only reducer-accepted events enter the feed', async () => {
    const clock = new Clock(), next = vi.fn();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(page([event(1)]))
      .mockResolvedValueOnce(page([event(1), event(2)]))
      .mockImplementation(async () => page([event(4)]));
    source = new LiveSource(fetcher, clock); await settle(); source.subscribe(1, { next, reset: vi.fn() });
    await clock.advance(1000); expect(next).toHaveBeenCalledTimes(1);
    await clock.advance(1000);
    expect(source.projection().timeline?.map(e => e.sequence)).toEqual([1, 2]);
    expect(source.snapshot().watermark).toBe(2);
    expect(source.projection().gap).toEqual({ expected: 3, received: 4 });
    await clock.advance(1000);
    expect(fetcher.mock.calls[3][0]).toBe('relay/events?after=4&limit=500');
  });
  it('resets projection, observers and cursor on stream replacement, fetching the new stream from zero', async () => {
    const clock = new Clock(), reset = vi.fn();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(page([event(1), event(2)]))
      .mockResolvedValueOnce(page([], 'second')).mockImplementation(async () => page([event(1, 'second')], 'second'));
    source = new LiveSource(fetcher, clock); await settle(); source.subscribe(2, { next: vi.fn(), reset });
    await clock.advance(1000);
    expect(reset).toHaveBeenCalledWith(expect.objectContaining({ streamId: 'second', watermark: 0 }));
    expect(fetcher.mock.calls[2][0]).toBe('relay/events?after=0&limit=500');
    expect(source.projection().timeline?.map(e => e.streamId)).toEqual(['second']);
  });
  it('advances nextAfter past an overlapping usage report and keeps folding later rows and their gap state', async () => {
    const clock = new Clock();
    const usage: RelayEvent = { ...event(1), eventType: 'UsageReported', machineId: 'den-tower', agentId: 'controller',
      payload: { source: 'runner', intervalStart: '2026-01-01T00:00:00Z', intervalEnd: '2026-01-01T00:00:01Z', windowPercent: 5 } };
    const overlap = { ...usage, sequence: 2, eventId: 'overlap', payload: { ...usage.payload, source: 'simulated' as const } };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(page([usage, overlap, event(3)]))
      .mockResolvedValueOnce(page([event(4)])).mockImplementation(async () => page([], 'first', 4));
    source = new LiveSource(fetcher, clock); await settle();
    expect(source.connection()).toBe('connected');
    expect(source.simulationFindings()[0]?.sequence).toBe(2);
    expect(source.projection().diagnostics.map(d => d.code)).toContain('overlapping-usage');
    expect(source.projection().timeline?.map(e => e.sequence)).toEqual([1]);
    // The unchanged reducer requires the declined sequence before advancing the projection.
    // Received #3 proves that row was folded rather than abandoned after the overlap.
    expect(source.projection().gap).toEqual({ expected: 2, received: 3 });
    await clock.advance(1000);
    expect(fetcher.mock.calls[1][0]).toBe('relay/events?after=3&limit=500');
    expect(source.projection().gap).toEqual({ expected: 2, received: 4 });
    await clock.advance(1000);
    expect(fetcher.mock.calls[2][0]).toBe('relay/events?after=4&limit=500');
  });
  it('skips and counts an invalid event once, surfaces its diagnostic and keeps polling from nextAfter', async () => {
    const clock = new Clock();
    const invalid = { ...event(2), schemaVersion: 99 };
    const rawPage = (events: unknown[], nextAfter: number) => new Response(JSON.stringify({ streamId: 'first', events, nextAfter }));
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(rawPage([event(1), invalid, event(3)], 3))
      .mockResolvedValueOnce(rawPage([invalid, event(4)], 4)).mockImplementation(async () => page([], 'first', 4));
    source = new LiveSource(fetcher, clock); await settle();
    expect(source.skippedEvents()).toBe(1);
    expect(source.projection().diagnostics.filter(d => d.code === 'invalid-live-event')).toHaveLength(1);
    expect(source.projection().timeline?.map(e => e.sequence)).toEqual([1]);
    await clock.advance(1000);
    expect(fetcher.mock.calls[1][0]).toBe('relay/events?after=3&limit=500');
    expect(source.skippedEvents()).toBe(1);
    expect(source.projection().diagnostics.filter(d => d.code === 'invalid-live-event')).toHaveLength(1);
    expect(source.projection().gap).toEqual({ expected: 2, received: 4 });
    expect(source.connection()).toBe('connected');
  });
  it('retains inconsistent-stream diagnostics and snapshotRequired while the fetch cursor advances', async () => {
    const clock = new Clock();
    const conflicting = { ...event(2), eventId: event(1).eventId };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(page([event(1), conflicting, event(3)]))
      .mockImplementation(async () => page([], 'first', 3));
    source = new LiveSource(fetcher, clock); await settle();
    expect(source.projection().snapshotRequired).toBe(true);
    expect(source.projection().diagnostics.map(d => d.code)).toContain('inconsistent-stream');
    await clock.advance(1000);
    expect(fetcher.mock.calls[1][0]).toBe('relay/events?after=3&limit=500');
    expect(source.projection().snapshotRequired).toBe(true);
  });
  it('backs off 1, 2, 4, 8, 10 seconds, becomes lagging at five seconds and recovers on success', async () => {
    const clock = new Clock();
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
    source = new LiveSource(fetcher, clock); await settle();
    expect(source.connection()).toBe('connecting');
    await clock.advance(1000); expect(fetcher).toHaveBeenCalledTimes(2);
    await clock.advance(2000); expect(fetcher).toHaveBeenCalledTimes(3);
    await clock.advance(2000); expect(source.connection()).toBe('lagging');
    await clock.advance(2000); expect(fetcher).toHaveBeenCalledTimes(4);
    await clock.advance(8000); expect(fetcher).toHaveBeenCalledTimes(5);
    fetcher.mockImplementation(async () => page());
    await clock.advance(10000); expect(fetcher).toHaveBeenCalledTimes(6);
    expect(source.connection()).toBe('connected');
    await clock.advance(1000); expect(fetcher).toHaveBeenCalledTimes(7);
  });
  it('reports a missing operator credential without exposing the HTTP response body', async () => {
    source = new LiveSource(vi.fn<typeof fetch>().mockResolvedValue(new Response('private server detail', { status: 401 })), new Clock());
    await settle(); expect(source.error()).toBe('credential'); expect(source.eventCount()).toBe(0);
  });
  it('ticks wall time through empty successful polls so heartbeat timeout makes the device offline', async () => {
    const clock = new Clock();
    const heartbeat: RelayEvent = { ...event(2), machineId: 'den-tower', eventType: 'HeartbeatReceived', payload: { simulated: true } };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(page([event(1), heartbeat])).mockImplementation(async () => page([], 'first', 2));
    source = new LiveSource(fetcher, clock); await settle();
    const status = () => machineStatus([...source!.projection().machines.values()][0], { ...DEFAULT_FRESHNESS, now: source!.now() });
    expect(status()).toBe('online');
    await clock.advance(DEFAULT_FRESHNESS.heartbeatTimeoutMs);
    expect(source.connection()).toBe('connected'); expect(status()).toBe('offline');
  });
  it('makes a busy agent stalled and then offline without new events', async () => {
    const events = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')).events as RelayEvent[];
    const prefix = events.slice(0, events.findIndex(e => e.eventType === 'TaskStarted') + 1);
    const started = prefix[prefix.length - 1];
    const clock = new Clock(); clock.time = Date.parse(started.timestamp);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(page(prefix, prefix[0].streamId))
      .mockImplementation(async () => page([], prefix[0].streamId, started.sequence));
    source = new LiveSource(fetcher, clock); await settle();
    const status = () => {
      const state = source!.projection();
      const agent = [...state.agents.values()].find(a => a.machineId === started.machineId && a.id === started.agentId)!;
      return agentStatus(state, agent, { ...DEFAULT_FRESHNESS, now: source!.now() });
    };
    expect(status()).toBe('busy');
    await clock.advance(DEFAULT_FRESHNESS.stallTimeoutMs); expect(status()).toBe('stalled');
    await clock.advance(DEFAULT_FRESHNESS.heartbeatTimeoutMs); expect(status()).toBe('offline');
  });
  it('keeps the first simulation finding per machine through clean telemetry and clears it only on stream reset', async () => {
    const clock = new Clock();
    const heartbeat = (sequence: number, simulated: boolean): RelayEvent => ({ ...event(sequence), machineId: 'den-tower',
      agentId: 'agent', eventType: 'HeartbeatReceived', payload: { simulated, cpuPercent: 18, ramPercent: 32 } });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(page([event(1), heartbeat(2, true)]))
      .mockResolvedValueOnce(page([heartbeat(3, true), heartbeat(4, false)]))
      .mockResolvedValueOnce(page([], 'second')).mockImplementation(async () => page([event(1, 'second')], 'second'));
    source = new LiveSource(fetcher, clock); await settle();
    expect(source.simulationFindings()).toEqual([{ machineId: 'den-tower', agentId: 'agent', sequence: 2 }]);
    await clock.advance(1000);
    expect(source.simulationFindings()).toHaveLength(1); expect(source.simulationFindings()[0].sequence).toBe(2);
    expect(source.eventCount()).toBe(4); expect(source.projection().machines.get('den-tower')?.resources?.simulated).toBe(false);
    await clock.advance(1000); expect(source.simulationFindings()).toEqual([]);
  });
  it('closes timers and ignores an in-flight result even when cancellation is ignored', async () => {
    const clock = new Clock(); clock.cancel = () => undefined;
    let resolve!: (value: Response) => void;
    const fetcher = vi.fn<typeof fetch>(() => new Promise<Response>(done => { resolve = done; }));
    source = new LiveSource(fetcher, clock); source.close(); resolve(page([event(1)]));
    await settle(); await clock.advance(20000);
    expect(source.connection()).toBe('closed'); expect(source.eventCount()).toBe(0);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
