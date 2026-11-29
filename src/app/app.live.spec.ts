import { readFileSync } from 'node:fs';
import { MOCK_PLATFORM_LOCATION_CONFIG } from '@angular/common/testing';
import { PlatformLocation } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { App } from './app';
import { deckRouting } from './app.config';
import { DECK_BUILD, DeckState, sourceSelection } from './app.state';
import { environment } from '../environments/environment';
import { environment as demo } from '../environments/environment.demo';
import { LiveSource } from './core/transports/live-source';
import { ReplayClock } from './core/transports/event-transport';
import { DOCK_CHOICE } from './features/replay/service-dock';
import { LIVE_FRESHNESS } from './shared/ui/view-config';

class LiveClock implements ReplayClock {
  time = Date.parse('2026-01-01T00:00:00Z');
  private serial = 0;
  private jobs = new Map<number, { at: number; callback: () => void }>();
  now = () => this.time;
  schedule(callback: () => void, delay: number) { const id = ++this.serial; this.jobs.set(id, { at: this.time + delay, callback }); return id; }
  cancel(handle: unknown) { this.jobs.delete(handle as number); }
  async advance(ms: number) {
    const until = this.time + ms;
    for (;;) {
      const job = [...this.jobs].sort((a, b) => a[1].at - b[1].at).find(([, value]) => value.at <= until);
      if (!job) break;
      this.time = job[1].at; this.jobs.delete(job[0]); job[1].callback();
      for (let i = 0; i < 12; i++) await Promise.resolve();
    }
    this.time = until;
  }
}
function timedLive() {
  const clock = new LiveClock();
  TestBed.configureTestingModule({ providers: [{ provide: DECK_BUILD,
    useValue: { ...environment, createLive: () => new LiveSource((...args) => fetch(...args), clock) } }] });
  return clock;
}

async function mount() {
  const router = TestBed.inject(Router); router.initialNavigation(); await router.navigateByUrl('/overview?at=50');
  const fixture = TestBed.createComponent(App); await fixture.whenStable();
  return { fixture, host: fixture.nativeElement as HTMLElement, deck: fixture.debugElement.injector.get(DeckState) };
}
describe('Live-first shell', () => {
  beforeEach(() => {
    localStorage.removeItem(DOCK_CHOICE);
    TestBed.configureTestingModule({ providers: [...deckRouting, { provide: DECK_BUILD, useValue: environment }] });
  });
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); });
  it('selects live by default, fleet for demo, and explicit recordings in either build', () => {
    expect(sourceSelection('', '', true)).toBeNull(); expect(sourceSelection('', '', false)).toBe('fleet');
    for (const id of ['fleet', 'recovery', 'synthetic']) {
      expect(sourceSelection(`?replay=${id}`, '', true)).toBe(id);
      expect(sourceSelection('', `#/fleet?replay=${id}&at=4`, false)).toBe(id);
    }
    expect(demo.sources.some(s => s.id === 'live')).toBe(false); expect(demo.createLive()).toBeNull();
  });
  it('shows Connecting first, then Relay not connected after five seconds, without KPIs or replay fallback', async () => {
    const fetcher = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    const clock = timedLive();
    const { host, deck, fixture } = await mount();
    expect(deck.source()?.kind).toBe('live'); expect(deck.at()).toBeNull();
    expect(host.querySelector('#live-state-heading')?.textContent).toBe('Connecting to relay…');
    await clock.advance(4999); await fixture.whenStable();
    expect(host.querySelector('#live-state-heading')?.textContent).toBe('Connecting to relay…');
    await clock.advance(1); await fixture.whenStable();
    expect(host.textContent).toContain('Relay not connected');
    expect(host.textContent).toContain('pwsh ./demo/run-live.ps1');
    expect(host.querySelector('a[href*="replay=fleet"]')).not.toBeNull();
    const recorded = host.querySelector<HTMLAnchorElement>('main a[href*="replay=fleet"]')!;
    expect(recorded.textContent).toBe('Open recorded runs');
    expect(recorded.getAttribute('href')).toContain('?replay=fleet#');
    expect(host.querySelector('#scenario, #scenario-pick')).toBeNull();
    expect(host.querySelector('app-replay-controls, [data-kpi], [data-health=clear]')).toBeNull();
    expect(fetcher.mock.calls.every(([url]) => String(url).startsWith('relay/events?'))).toBe(true);
  });
  it('keeps the populated view mounted during a failed poll and lagging, alerts with age, and ages devices offline', async () => {
    const events = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')).events.slice(0, 3);
    const fetcher = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ streamId: events[0].streamId, events, nextAfter: 3 })))
      .mockRejectedValue(new Error('relay stopped'));
    const clock = timedLive();
    const { host, deck, fixture } = await mount();
    const view = host.querySelector('app-overview');
    expect(view).not.toBeNull(); expect(deck.views().machines[0].status).toBe('online');
    await clock.advance(1000); await fixture.whenStable();
    expect(host.querySelector('app-overview')).toBe(view);
    expect(host.querySelector('[role=alert][data-connection-alert]')?.textContent)
      .toContain('Relay not connected — showing the last state received 1s ago');
    await clock.advance(4000); await fixture.whenStable();
    expect(host.querySelector('app-overview')).toBe(view);
    expect(host.querySelector('app-service-dock .live-pill')?.getAttribute('data-state')).toBe('lagging');
    expect(host.querySelector('.live-pill')?.textContent).toContain('Not connected');
    expect(host.querySelector('[data-connection-alert]')?.textContent).toContain('5s ago');
    await clock.advance(LIVE_FRESHNESS.heartbeatTimeoutMs); await fixture.whenStable();
    expect(host.querySelector('app-overview')).toBe(view);
    expect(deck.views().machines[0].status).toBe('offline');
    expect(host.querySelector('#live-state-heading')).toBeNull();
    fetcher.mockImplementation(async () => new Response(JSON.stringify({ streamId: events[0].streamId, events: [], nextAfter: 3 })));
    await clock.advance(10000); await fixture.whenStable();
    expect(host.querySelector('[data-connection-alert]')).toBeNull();
    expect(host.querySelector('app-overview')).toBe(view);
  });
  it('shows the enrollment hint for a connected relay with no registered devices', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ streamId: 'empty', events: [], nextAfter: 0 })));
    const { host, deck } = await mount();
    expect(deck.live()?.connection()).toBe('connected');
    expect(host.textContent).toContain('No devices registered yet'); expect(host.textContent).toContain('Enroll a machine');
    expect(host.querySelector('[data-kpi], [data-health=clear], app-route-strip')).toBeNull();
  });
  it('replaces the work area with the empty-device hint only while connected, retaining an alert after empty success then failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ streamId: 'empty', events: [], nextAfter: 0 })))
      .mockRejectedValue(new Error('offline'));
    const clock = timedLive();
    const { host, fixture } = await mount();
    expect(host.querySelector('#live-state-heading')?.textContent).toBe('No devices registered yet');
    await clock.advance(1000); await fixture.whenStable();
    expect(host.querySelector('#live-state-heading')).toBeNull();
    expect(host.querySelector('app-overview')).not.toBeNull();
    expect(host.querySelector('[data-connection-alert]')?.textContent).toContain('1s ago');
    expect(host.querySelector('[data-health=clear]')).toBeNull();
  });
  it('surfaces skipped invalid events and reducer diagnostics above the work area', async () => {
    const events = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')).events.slice(0, 2);
    events.push({ ...events[0], eventId: 'invalid', sequence: 3, schemaVersion: 99 });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ streamId: events[0].streamId, events, nextAfter: 3 })));
    const { host } = await mount();
    expect(host.querySelector('app-service-dock')?.textContent).toContain('1 invalid events skipped');
    expect(host.querySelector('[data-stream-diagnostics]')?.textContent).toContain('invalid-live-event');
    expect(host.querySelector('app-overview')).not.toBeNull();
  });
  it('explains a missing operator credential without falling back', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 401 }));
    const { host } = await mount(); expect(host.textContent).toContain('Operator credential not set');
  });
  it('labels a clean stream Live relay without simulation wording and replaces the transport with a keyboard-reachable live status', async () => {
    const events = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')).events.slice(0, 3);
    events[1].payload.runtime = 'Relay.Agent'; events[2].payload.simulated = false;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ streamId: events[0].streamId, events, nextAfter: 3 })));
    const { host, deck, fixture } = await mount();
    expect(host.querySelector('[data-mode-plate]')?.textContent).toBe('LIVE, Live relay');
    expect(host.textContent).not.toMatch(/\bsim(?:ulation|ulated)?\b/i);
    expect(host.querySelector('[data-simulation-alert]')).toBeNull();
    expect(host.querySelector('app-service-dock')?.getAttribute('aria-label')).toBe('Live connection');
    expect(host.querySelector('[aria-label="Live relay status"]')?.getAttribute('tabindex')).toBe('0');
    expect(host.querySelector('.masthead .live-pill')).toBeNull();
    expect(host.querySelector('main [data-connection-alert]')).toBeNull();
    expect(host.querySelector('app-replay-controls, app-route-strip')).toBeNull();
    expect(deck.at()).toBeNull();
    await TestBed.inject(Router).navigateByUrl('/fleet'); await fixture.whenStable();
    expect(host.querySelector('app-fleet')?.textContent).toContain('CPU 18 % · RAM 32 %');
    expect(host.querySelector('app-fleet .sim')).toBeNull();
  });
  it('raises one live boundary alert and persistent machine SIM mark while retaining simulated and later real data', async () => {
    const events = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')).events.slice(0, 3);
    events[1].payload.runtime = 'Relay.Agent';
    const later = { ...events[2], eventId: 'real-heartbeat', sequence: 4, payload: { simulated: false, cpuPercent: 31, ramPercent: 40 } };
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ streamId: events[0].streamId, events, nextAfter: 3 })))
      .mockImplementation(async () => new Response(JSON.stringify({ streamId: later.streamId, events: [later], nextAfter: 4 })));
    const clock = timedLive();
    const { fixture, host, deck } = await mount();
    expect(host.querySelectorAll('[role=alert][data-simulation-alert]')).toHaveLength(1);
    expect(host.querySelector('[data-simulation-alert]')?.textContent).toContain('Simulation detected in the live stream');
    expect(host.querySelector('[data-simulation-alert]')?.textContent).toContain('den-tower');
    expect(host.querySelector('[data-simulation-alert]')?.textContent).toContain('den-tower-controller');
    expect(host.querySelector('[data-simulation-alert]')?.textContent).toContain('#3');
    await TestBed.inject(Router).navigateByUrl('/fleet'); await fixture.whenStable();
    expect(host.querySelector('[data-machine=den-tower] .sim')?.getAttribute('data-tone')).toBe('error');
    expect(host.querySelector('app-fleet')?.textContent).toContain('CPU 18 %');
    await clock.advance(1000); await fixture.whenStable();
    expect(host.querySelectorAll('[data-simulation-alert]')).toHaveLength(1);
    expect(host.querySelector('[data-simulation-alert]')?.textContent).toContain('#3');
    expect(host.querySelector('[data-machine=den-tower] .sim')?.getAttribute('data-tone')).toBe('error');
    expect(host.querySelector('app-fleet')?.textContent).toContain('CPU 31 %');
    expect(deck.live()?.eventCount()).toBe(4);
  });
  it('ticks Fleet page heartbeat and inspector ages from the same wall clock as Offline without new stream events', async () => {
    const events = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')).events.slice(0, 3);
    events[1].payload.runtime = 'Relay.Agent'; events[2].payload.simulated = false;
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ streamId: events[0].streamId, events, nextAfter: 3 })))
      .mockImplementation(async () => new Response(JSON.stringify({ streamId: events[0].streamId, events: [], nextAfter: 3 })));
    const clock = timedLive();
    const { host, deck, fixture } = await mount();
    await TestBed.inject(Router).navigateByUrl('/fleet?node=den-tower/den-tower-controller'); await fixture.whenStable();
    await clock.advance(LIVE_FRESHNESS.heartbeatTimeoutMs); await fixture.whenStable();
    expect(host.querySelector('[data-machine=den-tower] header')?.textContent).toContain('Last heartbeat 1 min 30 s ago');
    expect(deck.views().machines[0].status).toBe('offline');
    expect(host.querySelector('app-inspector')?.textContent).toContain('Last heartbeat1 min 30 s ago');
    await clock.advance(1000); await fixture.whenStable();
    expect(host.querySelector('[data-machine=den-tower] header')?.textContent).toContain('Last heartbeat 1 min 31 s ago');
    expect(deck.live()?.eventCount()).toBe(3);
  });
  it('redirects a legacy search selection while retaining the hash and at', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: MOCK_PLATFORM_LOCATION_CONFIG,
      useValue: { startUrl: 'http://localhost/?scenario=recovery#/overview?at=50' } }] });
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('no file'));
    await mount();
    const platform = TestBed.inject(PlatformLocation);
    expect(platform.search).toBe('?replay=recovery'); expect(platform.hash).toContain('at=50');
  });
});
