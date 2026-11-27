import { readFileSync } from 'node:fs';
import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withHashLocation } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { DeckState, parseAt, scenarioHref } from './app.state';
import { DECK_FRESHNESS } from './shared/ui/view-config';

const VIEWS = { overview: 'app-overview', fleet: 'app-topology', tasks: 'app-tasks', inbox: 'app-communications',
  usage: 'app-empty-state', events: 'app-communications' } as const;
let file = 'scenario.json';

async function shell(url = '/overview') {
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const q = <T extends HTMLElement = HTMLElement>(selector: string) => element.querySelector<T>(selector)!;
  const go = async (path: string) => { await router.navigateByUrl(path); await fixture.whenStable(); };
  const act = async (selector: string) => { q(selector).click(); await fixture.whenStable(); };
  return { fixture, element, q, go, act, deck: fixture.debugElement.injector.get(DeckState), location: TestBed.inject(Location) };
}

describe('SwarmDeck shell', () => {
  beforeEach(() => {
    file = 'scenario.json';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(readFileSync(`public/demo/${file}`, 'utf8')));
    TestBed.configureTestingModule({ providers: [provideRouter(routes, withHashLocation())] });
  });
  afterEach(() => vi.restoreAllMocks());

  it('loads the recorded fleet run by default and switches scenario with a labelled select that keeps the route', async () => {
    const { fixture, element, location } = await shell('/fleet?at=4');
    expect(vi.mocked(fetch)).toHaveBeenCalledWith('demo/fleet.json');
    const select = [...element.querySelectorAll('label')].find(l => l.textContent?.includes('Scenario'))!.querySelector('select')!;
    expect([...select.options].map(o => [o.value, o.selected])).toEqual([['fleet', true], ['recovery', false], ['synthetic', false]]);
    const navigate = vi.spyOn(fixture.componentInstance, 'navigate').mockImplementation(() => undefined);
    select.value = 'recovery';
    select.dispatchEvent(new Event('change'));
    expect(location.path()).toBe('/fleet?at=4');
    expect(navigate).toHaveBeenCalledWith(`${globalThis.location.pathname}?scenario=recovery#/fleet`);
    expect(scenarioHref('synthetic', '/deck/', '')).toBe('/deck/?scenario=synthetic#/overview');
  });

  it('mounts each view on its hash route, marks the current rail item and labels every route SIMULATION / REPLAY once', async () => {
    const { element, q, go, location } = await shell('/');
    expect(location.path()).toBe('/overview');
    for (const route of Object.keys(VIEWS) as (keyof typeof VIEWS)[]) {
      await go(`/${route}`);
      const plates = element.querySelectorAll('[data-mode-plate]');
      expect(plates.length).toBe(1);
      expect(plates[0].textContent).toBe('SIMULATION / REPLAY, Synthetic · 105 events');
      expect(`${q('.band').textContent}${q('app-replay-controls').textContent}`.split('SIMULATION / REPLAY')).toHaveLength(2);
      expect(q('main').querySelector(VIEWS[route])).not.toBeNull();
      const current = [...element.querySelectorAll('nav[aria-label=Views] a[aria-current=page]')];
      expect(current.map(a => [a.getAttribute('data-route'), a.classList.contains('current')])).toEqual([[route, true]]);
      expect(document.title).toBe(`${route[0].toUpperCase()}${route.slice(1)} · SwarmDeck · SIMULATION / REPLAY`);
    }
    await go('/missing');
    expect(location.path()).toBe('/overview');
  });

  it('seeks to ?at= on load and keeps the position in the hash query only while paused', async () => {
    const { deck, q, act, location } = await shell('/tasks?at=40');
    const source = deck.source()!;
    expect([source.cursor(), source.playback()]).toEqual([40, 'paused']);
    expect(location.path()).toBe('/tasks?at=40');
    expect(q('[data-route=fleet]').getAttribute('href')).toBe('#/fleet?at=40');
    await act('[data-action=step]');
    expect(location.path()).toBe('/tasks?at=41');
    await act('[data-action=toggle]');
    expect(location.path()).toBe('/tasks');
    expect(q('[data-route=fleet]').getAttribute('href')).toBe('#/fleet');
    await act('[data-action=toggle]');
    expect(location.path()).toBe(`/tasks?at=${source.cursor()}`);
    await act('[data-action=reset]');
    expect(location.path()).toBe('/tasks');
    expect([parseAt('105', 105), parseAt('106', 105), parseAt('0', 105), parseAt('1e1', 105), parseAt('2.5', 105), parseAt(null, 105)])
      .toEqual([105, null, null, null, null, null]);
  });

  it('ignores an out-of-range ?at= and removes it from the URL', async () => {
    const { deck, location } = await shell('/fleet?at=999');
    expect(deck.source()!.cursor()).toBe(0);
    expect(location.path()).toBe('/fleet');
  });

  it('loads a labeled replay, wires controls, and renders KPIs and rail counts from the reducer selectors', async () => {
    const { fixture, q, go, act, deck } = await shell('/events');
    const source = deck.source()!;
    expect(q('[data-action=toggle]').textContent!.trim()).toBe('Play');
    await act('[data-action=step]');
    expect(source.cursor()).toBe(1);
    expect(q('main').textContent).toContain('MachineRegistered');
    expect(q('main').textContent).not.toContain('No communications match');
    while (source.playback() !== 'ended') source.step();
    await fixture.whenStable();
    // Story expectations are independently counted, not recomputed with the same selector.
    const kpis = deck.views().kpis;
    expect(kpis.machines).toEqual({ online: 2, offline: 1, unknown: 0 });
    expect([kpis.agents.idle, kpis.agents.offline, kpis.agents.busy]).toEqual([5, 2, 0]);
    expect([kpis.tasks.completed, kpis.tasks.queued, kpis.pendingApprovals, kpis.messages]).toEqual([6, 0, 0, 9]);
    expect(kpis.utilization.label).toBe('0/5');
    expect(q('main').textContent).toContain('Controller finished: six tasks complete');
    expect(q('main').textContent).toContain('TaskLeaseExpired');
    expect(q('[data-route=events]').textContent).toBe('Events, 105 replayed');
    expect(q('[data-route=fleet]').textContent).toBe('Fleet, 3 machines');
    expect(q('[data-count=tasks]')).toBeNull();
    expect(q('[data-position]').textContent).toContain('Event 105 / 105');
    expect(q<HTMLButtonElement>('[data-action=toggle]').disabled).toBe(true);
    await go('/overview');
    expect(q('[data-kpi=machines]').textContent!.trim()).toBe('2');
    expect(q('[data-kpi=busy]').textContent!.trim()).toBe('0');
    await go('/fleet');
    expect(q('main').textContent).toContain('offline');
    await go('/tasks');
    const rows = [...q('main').querySelectorAll('tbody tr')];
    expect(rows.find(row => row.textContent?.includes('delivery-2'))?.textContent).toContain('current');
    expect(rows.find(row => row.textContent?.includes('delivery-1'))?.textContent).toContain('historical');
    source.reset(); await fixture.whenStable();
    expect(q('main').textContent).toContain('No tasks replayed');
    fixture.destroy();
    expect(source.connection()).toBe('closed');
  });

  it('counts unacknowledged messages on the Inbox rail item', async () => {
    file = 'fleet.json';
    const { fixture, deck, q } = await shell('/inbox?at=61');
    // Six messages by #61; the acks for the last three arrive at #62 to #64.
    expect(q('[data-route=inbox]').textContent).toBe('Inbox, 3 unacknowledged');
    deck.source()!.seek(64);
    await fixture.whenStable();
    expect(q('[data-count=inbox]')).toBeNull();
  });

  it('applies injected heartbeat, stall and usage freshness thresholds to the running app', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: DECK_FRESHNESS, useValue: {
      heartbeatTimeoutMs: 5000, stallTimeoutMs: 25000, usageStaleMs: 1000,
    } }] });
    const { fixture, q, deck } = await shell('/overview');
    const source = deck.source()!;
    const events = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')).events as
      { sequence: number; eventId: string; eventType: string }[];
    source.seek(events.find(e => e.eventType === 'TaskRequeued')!.sequence);
    // At 26s the last survivor heartbeat was 18s: 8s old, offline with the injected 5s limit.
    expect(deck.views().kpis.machines.online).toBe(0);
    source.seek(events.find(e => e.eventId === 'qa-stall-heartbeat')!.sequence);
    await fixture.whenStable();
    // QA last progressed at 34s: 17s < injected 25s (default 15s would stall).
    const laptop = deck.views().machines.find(m => m.id === 'laptop')!;
    expect(laptop.status).toBe('online');
    expect(laptop.agents.find(a => a.id === 'qa')?.status).toBe('busy');
    // Reviewer usage interval ended at 31s: now 20s old, stale with injected 1s limit.
    expect(laptop.agents.find(a => a.id === 'review')?.usage.freshness).toBe('stale');
    expect(q('[data-kpi=busy]').textContent?.trim()).toBe('1');
    // Incidents use the same thresholds: no stall is visible under the 25 s limit.
    expect(deck.incidents().filter(i => i.kind === 'stall')).toEqual([]);
  });

  it('puts the skip link first, focuses content on route change and collapses the rail into a menu', async () => {
    const { fixture, element, q, act, location } = await shell('/overview');
    expect(element.firstElementChild?.matches('a.skip[href="#main"]')).toBe(true);
    expect(element.querySelector('a[href], button, select, [tabindex]')).toBe(q('a.skip'));
    await act('a.skip');
    expect(document.activeElement).toBe(q('main'));
    expect(location.path()).toBe('/overview');
    const menu = q('.band button[aria-controls=rail]');
    expect([menu.getAttribute('aria-expanded'), q('#rail').getAttribute('data-open')]).toEqual(['false', 'false']);
    await act('.band button[aria-controls=rail]');
    expect([menu.getAttribute('aria-expanded'), q('#rail').getAttribute('data-open')]).toEqual(['true', 'true']);
    await act('[data-route=fleet]');
    await fixture.whenStable();
    expect(location.path()).toBe('/fleet');
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(q('main'));
  });

  it('shows a readable load failure with Reload, still labelled as a replay', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('synthetic failure'));
    const { fixture, q } = await shell();
    expect(q('[role=alert]').textContent).toContain('Replay unavailable');
    expect(q('[role=alert] button').textContent).toBe('Reload');
    expect(q('[data-mode-plate]').textContent).toContain('SIMULATION / REPLAY');
    fixture.destroy();
  });
});
