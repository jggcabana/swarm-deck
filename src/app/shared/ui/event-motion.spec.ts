import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { RelayEvent } from '../../core/events/event';
import { DeckState } from '../../app.state';
import { ReplaySource } from '../../features/replay/replay-source';
import { ArrivalFlash } from './arrival-flash';
import { EventMotion, arrivalKeys } from './event-motion';
import { HeartbeatMark } from './heartbeat-mark';
import { DEFAULT_FRESHNESS, LIVE_FRESHNESS } from './view-config';
import { machineStatus } from '../../core/projections/selectors';

const origin = Date.parse('2026-01-01T00:00:00Z');
const beat = (sequence: number, elapsed = sequence * 1000): RelayEvent => ({ schemaVersion: 1, streamId: 'stream', eventId: `beat-${sequence}`,
  sequence, timestamp: new Date(origin + elapsed).toISOString(), eventType: 'HeartbeatReceived', machineId: 'm', payload: { simulated: false } });
@Component({ imports: [ArrivalFlash], template: `@if (show()) { <p [appArrival]="token()">Message</p> }` })
class ArrivalHost { token = signal<object | undefined>(undefined); show = signal(true); }

function tracker() {
  const motion = new EventMotion(), ids = signal<readonly string[]>([]);
  const arrivals = TestBed.runInInjectionContext(() => arrivalKeys(ids, motion.frame));
  expect(arrivals().size).toBe(0);
  return { motion, ids, arrivals };
}
async function mark(reduced = false) {
  vi.stubGlobal('matchMedia', () => ({ matches: reduced, addEventListener() {}, removeEventListener() {} }));
  const motion = new EventMotion(), now = signal(origin + 1000);
  TestBed.configureTestingModule({ providers: [{ provide: DeckState, useValue: { motion, now, freshness: () => LIVE_FRESHNESS } }] });
  const fixture = TestBed.createComponent(HeartbeatMark);
  fixture.componentRef.setInput('machine', 'm'); fixture.componentRef.setInput('timestamp', beat(1).timestamp); fixture.componentRef.setInput('state', 'online');
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  return { motion, now, fixture, host };
}

describe('Event-report motion', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.unstubAllGlobals(); });
  it('marks only new keys after a delivered event, never initial load, filter changes, resets or source switches', () => {
    const { motion, ids, arrivals } = tracker();
    ids.set(['existing']); expect(arrivals().size).toBe(0);
    motion.next(beat(1)); ids.set(['existing', 'new']);
    expect([...arrivals().keys()]).toEqual(['new']);
    ids.set(['existing', 'new', 'unfiltered']); expect(arrivals().get('unfiltered')).toBeUndefined();
    motion.reset(); ids.set(['existing', 'new', 'seek-target']); expect(arrivals().size).toBe(0);
    motion.reset(); ids.set(['other-source']); expect(arrivals().size).toBe(0);
    motion.next(beat(2)); ids.set(['other-source', 'next']); expect([...arrivals().keys()]).toEqual(['next']);
  });
  it('treats replay step/play next notifications as arrivals and seek/reset notifications as jumps', () => {
    const { motion, ids, arrivals } = tracker();
    const scenario = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8'));
    const source = new ReplaySource(scenario, { now: () => 0, schedule: () => 0, cancel() {} });
    source.subscribe(0, { next: event => motion.next(event), reset: () => motion.reset() });
    source.seek(2); ids.set(source.projection().timeline?.map(e => e.eventId) ?? []); expect(arrivals().size).toBe(0);
    source.step(); ids.set(source.projection().timeline?.map(e => e.eventId) ?? []);
    expect([...arrivals().keys()]).toEqual([scenario.events[2].eventId]);
    source.seek(1); ids.set([scenario.events[0].eventId]); expect(arrivals().size).toBe(0);
    source.reset(); ids.set([]); expect(arrivals().size).toBe(0); source.close();
  });
  it('does not replay a consumed row flash when a filter recreates its DOM', async () => {
    const fixture = TestBed.createComponent(ArrivalHost); await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.event-arrival')).toBeNull();
    fixture.componentInstance.token.set({}); await fixture.whenStable(); expect(host.querySelector('.event-arrival')).not.toBeNull();
    fixture.componentInstance.show.set(false); await fixture.whenStable();
    fixture.componentInstance.show.set(true); await fixture.whenStable(); expect(host.querySelector('.event-arrival')).toBeNull();
  });
  it('sweeps once only for a changed fresh heartbeat timestamp, never an initial mark, clock tick or repeated timestamp', async () => {
    const { motion, now, fixture, host } = await mark();
    expect(host.querySelector('.heartbeat-mark')).not.toBeNull(); expect(host.querySelector('.heartbeat-report')).toBeNull();
    now.set(origin + 2000); motion.next(beat(2)); fixture.componentRef.setInput('timestamp', beat(2).timestamp); await fixture.whenStable();
    const sweep = host.querySelector('.heartbeat-report'); expect(sweep).not.toBeNull();
    sweep!.dispatchEvent(new Event('animationend')); await fixture.whenStable(); expect(host.querySelector('.heartbeat-report')).toBeNull();
    now.set(origin + 3000); motion.next(beat(3, 2000)); await fixture.whenStable(); expect(host.querySelector('.heartbeat-report')).toBeNull();
    motion.reset(); fixture.componentRef.setInput('timestamp', beat(1).timestamp); await fixture.whenStable(); expect(host.querySelector('.heartbeat-report')).toBeNull();
  });
  it('removes the alive mark entirely when stale or offline, even if a heartbeat notification exists', async () => {
    const { motion, now, fixture, host } = await mark();
    motion.next(beat(2)); fixture.componentRef.setInput('timestamp', beat(2).timestamp); now.set(origin + 2000 + LIVE_FRESHNESS.heartbeatTimeoutMs);
    await fixture.whenStable(); expect(host.querySelector('svg')).toBeNull();
    now.set(origin + 2000); fixture.componentRef.setInput('state', 'offline'); await fixture.whenStable(); expect(host.querySelector('svg')).toBeNull();
  });
  it('suppresses sweeps and row flashes under reduced motion while retaining the static fresh state', async () => {
    const { motion, now, fixture, host } = await mark(true);
    now.set(origin + 2000); motion.next(beat(2)); fixture.componentRef.setInput('timestamp', beat(2).timestamp); await fixture.whenStable();
    expect(host.querySelector('.heartbeat-mark')).not.toBeNull(); expect(host.querySelector('.heartbeat-report')).toBeNull();
    const row = TestBed.createComponent(ArrivalHost); row.componentInstance.token.set({}); await row.whenStable();
    expect(row.nativeElement.querySelector('.event-arrival')).toBeNull();
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.heartbeat-report, \.event-arrival \{ animation: none;/);
  });
  it('keeps live freshness at 90 seconds and recorded replay at 30, with other thresholds unchanged', () => {
    const machine = { id: 'm', status: 'online' as const, capabilities: [], lastHeartbeat: new Date(origin).toISOString() };
    expect(machineStatus(machine, { ...LIVE_FRESHNESS, now: origin + 89999 })).toBe('online');
    expect(machineStatus(machine, { ...LIVE_FRESHNESS, now: origin + 90000 })).toBe('offline');
    expect(machineStatus(machine, { ...DEFAULT_FRESHNESS, now: origin + 30000 })).toBe('offline');
    expect(LIVE_FRESHNESS.stallTimeoutMs).toBe(DEFAULT_FRESHNESS.stallTimeoutMs);
    expect(LIVE_FRESHNESS.usageStaleMs).toBe(DEFAULT_FRESHNESS.usageStaleMs);
  });
});
