import { readFileSync } from 'node:fs';
import { Location, LocationStrategy, PlatformLocation } from '@angular/common';
import { MOCK_PLATFORM_LOCATION_CONFIG, MockPlatformLocation } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { environment as demoBuild } from '../environments/environment.demo';
import { App } from './app';
import { deckRouting } from './app.config';
import { DECK_BUILD, DeckState, parseAt, scenarioHref } from './app.state';
import { TOUR_KEYS } from './shared/ui/tour-steps';
import { DOCK_CHOICE } from './features/replay/service-dock';
import { DECK_FRESHNESS } from './shared/ui/view-config';

const VIEWS = { overview: 'app-overview', fleet: 'app-fleet', tasks: 'app-tasks', inbox: 'app-inbox',
  usage: 'app-usage', events: 'app-events' } as const;
let file = 'scenario.json';

async function shell(url = '/overview') {
  const router = TestBed.inject(Router);
  router.initialNavigation(); // as bootstrap does: it also starts listening for Back and Forward
  await router.navigateByUrl(url);
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const q = <T extends HTMLElement = HTMLElement>(selector: string) => element.querySelector<T>(selector)!;
  const go = async (path: string) => { await router.navigateByUrl(path); await fixture.whenStable(); };
  const act = async (selector: string) => {
    if (q(selector)?.closest('.details[inert]')) { q('app-service-dock .expand').click(); await fixture.whenStable(); }
    q(selector).click(); await fixture.whenStable();
  };
  return { fixture, element, q, go, act, deck: fixture.debugElement.injector.get(DeckState), location: TestBed.inject(Location) };
}

describe('SwarmDeck shell', () => {
  beforeEach(() => {
    localStorage.removeItem(DOCK_CHOICE);
    // Shell specs exercise focus and keys; the first-run tour has its own spec (tour.spec.ts).
    for (const key of Object.values(TOUR_KEYS)) localStorage.setItem(key, 'done');
    file = 'scenario.json';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(readFileSync(`public/demo/${file}`, 'utf8')));
    TestBed.configureTestingModule({ providers: [...deckRouting, { provide: DECK_BUILD, useValue: demoBuild }] });
  });
  afterEach(() => vi.restoreAllMocks());

  it('keeps a first-run deep link on its page and offers the tour on Overview instead', async () => {
    localStorage.removeItem(TOUR_KEYS.replay);
    const { fixture, q, location } = await shell('/fleet?at=4');
    await fixture.whenStable();
    expect(location.path()).toBe('/fleet?at=4');
    expect(q('.coach')).toBeNull();
  });

  it.each([['button', '/fleet'], ['button', '/overview'], ['first run', '/overview']])('starts the tour on rendered Overview from %s on %s, preserving query params', async (entry, route) => {
    if (entry === 'first run') localStorage.removeItem(TOUR_KEYS.replay);
    const { fixture, q, location } = await shell(`${route}?at=4&filter=kept`);
    if (entry === 'button') {
      expect(location.path()).toBe(`${route}?at=4&filter=kept`);
      q<HTMLButtonElement>('[data-tour-trigger]').click();
    }
    await fixture.whenStable();
    await vi.waitFor(() => {
      expect(location.path()).toBe('/overview?at=4&filter=kept');
      expect(q('app-overview [data-tour="attention"]')).not.toBeNull();
      expect(q('app-overview [data-tour="lines"]')).not.toBeNull();
      expect(q('.counter')?.textContent).toContain('1 of 6');
    });
  });

  it('loads the recorded fleet run by default in the demo build; the scenario select changes nothing until Load, which keeps the route', async () => {
    const { fixture, element, q, go, location } = await shell('/fleet?at=4');
    expect(vi.mocked(fetch)).toHaveBeenCalledWith('demo/fleet.json');
    const select = element.querySelector<HTMLSelectElement>('form#scenario select#scenario-pick')!;
    expect(q('label[for=scenario-pick]').textContent).toBe('Recorded runs');
    expect([...select.options].map(o => [o.value, o.selected])).toEqual([['fleet', true], ['recovery', false], ['synthetic', false]]);
    const load = q<HTMLButtonElement>('form#scenario button[type=submit]');
    expect([load.textContent, load.disabled]).toEqual(['Load', true]);
    const navigate = vi.spyOn(fixture.componentInstance, 'navigate').mockImplementation(() => undefined);
    select.value = 'recovery';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(navigate).not.toHaveBeenCalled();
    expect([location.path(), load.disabled]).toEqual(['/fleet?at=4', false]);
    load.click();
    // Sequence numbers do not map between runs, so ?at= is dropped.
    expect(navigate).toHaveBeenCalledWith('/?replay=recovery#/fleet');
    await go('/tasks');
    expect([select.value, load.disabled]).toEqual(['fleet', true]);
    expect(scenarioHref('synthetic', '/deck/', '')).toBe('/deck/?replay=synthetic#/overview');
    expect(scenarioHref('synthetic', '/', '/tasks?task=x&at=1e1')).toBe('/?replay=synthetic#/tasks');
  });

  it('keeps ?replay= in the search of every URL it writes, on load, navigation and position updates', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: MOCK_PLATFORM_LOCATION_CONFIG,
      useValue: { startUrl: 'http://localhost/deck/?scenario=synthetic' } }] });
    const { fixture, q, act } = await shell('/fleet');
    expect(vi.mocked(fetch)).toHaveBeenCalledWith('demo/scenario.json');
    expect(TestBed.inject(LocationStrategy).prepareExternalUrl('/tasks?at=3')).toBe('/deck/?replay=synthetic#/tasks?at=3');
    await act('[data-action=step]');
    expect(q('[data-route=tasks]').getAttribute('href')).toBe('/deck/?replay=synthetic#/tasks?at=1');
    expect(fixture.componentInstance.choice()).toBe('synthetic');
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
    const source = deck.replay()!;
    expect([source.cursor(), source.playback()]).toEqual([40, 'paused']);
    expect(location.path()).toBe('/tasks?at=40');
    expect(q('[data-route=fleet]').getAttribute('href')).toBe('/#/fleet?at=40');
    await act('[data-action=step]');
    expect(location.path()).toBe('/tasks?at=41');
    await act('[data-action=toggle]');
    expect(location.path()).toBe('/tasks');
    expect(q('[data-route=fleet]').getAttribute('href')).toBe('/#/fleet');
    await act('[data-action=toggle]');
    expect(location.path()).toBe(`/tasks?at=${source.cursor()}`);
    await act('[data-action=reset]');
    expect(location.path()).toBe('/tasks');
    expect([parseAt('105', 105), parseAt('106', 105), parseAt('0', 105), parseAt('1e1', 105), parseAt('2.5', 105), parseAt(null, 105)])
      .toEqual([105, null, null, null, null, null]);
  });

  it('keeps ?at= truthful through Back and seeks when an in-app link names another position', async () => {
    const { fixture, deck, act, go, location } = await shell('/overview');
    const source = deck.replay()!;
    source.seek(10);
    await fixture.whenStable();
    await act('[data-route=fleet]');
    expect(location.path()).toBe('/fleet?at=10');
    source.seek(20);
    await fixture.whenStable();
    expect(location.path()).toBe('/fleet?at=20');
    location.back();
    // Back restores the older URL (at=10); the deck keeps its position and the URL is rewritten to match it.
    await vi.waitFor(() => expect([location.path(), source.cursor()]).toEqual(['/overview?at=20', 20]));
    await go('/tasks?at=30');
    expect([location.path(), source.cursor(), source.playback()]).toEqual(['/tasks?at=30', 30, 'paused']);
  });

  it('accepts ?replay= inside the hash query and keeps it in every URL the deck writes', async () => {
    file = 'recovery.json';
    const { deck, q, location } = await shell('/overview?scenario=recovery&at=50');
    expect(vi.mocked(fetch)).toHaveBeenCalledWith('demo/recovery.json');
    expect(deck.scenario.id).toBe('recovery');
    expect(deck.replay()!.cursor()).toBe(50);
    // Moved to the search, where in-app navigation cannot drop it.
    expect(TestBed.inject(PlatformLocation).search).toBe('?replay=recovery');
    expect(location.path()).toBe('/overview?at=50');
    expect(q('[data-route=fleet]').getAttribute('href')).toBe('/?replay=recovery#/fleet?at=50');
  });

  it('seeks when ?at= is typed into the hash of an open tab, while Back still never rewinds', async () => {
    const { fixture, deck, location } = await shell('/overview');
    const source = deck.replay()!;
    source.seek(10);
    await fixture.whenStable();
    expect(location.path()).toBe('/overview?at=10');
    // A typed hash is a new history entry with no router state, followed by popstate.
    const platform = TestBed.inject(PlatformLocation) as MockPlatformLocation;
    platform.pushState(null, '', '/#/fleet?at=30');
    platform.historyGo(0);
    await vi.waitFor(() => expect([location.path(), source.cursor(), source.playback()]).toEqual(['/fleet?at=30', 30, 'paused']));
  });

  it('ignores an out-of-range ?at= and removes it from the URL', async () => {
    const { deck, location } = await shell('/fleet?at=999');
    expect(deck.replay()!.cursor()).toBe(0);
    expect(location.path()).toBe('/fleet');
  });

  it('loads a labeled replay, wires controls, and renders KPIs and rail counts from the reducer selectors', async () => {
    const { fixture, q, go, act, deck } = await shell('/events');
    const source = deck.replay()!;
    expect(q('[data-action=toggle]').textContent!.trim()).toBe('Play');
    await act('[data-action=step]');
    expect(source.cursor()).toBe(1);
    expect(q('main').textContent).toContain('Machine registered');
    expect(q('main').textContent).not.toContain('No events replayed yet');
    while (source.playback() !== 'ended') source.step();
    await fixture.whenStable();
    // Story expectations are independently counted, not recomputed with the same selector.
    const kpis = deck.views().kpis;
    expect(kpis.machines).toEqual({ online: 2, offline: 1, unknown: 0 });
    expect([kpis.agents.idle, kpis.agents.offline, kpis.agents.busy]).toEqual([5, 2, 0]);
    expect([kpis.tasks.completed, kpis.tasks.queued, kpis.pendingApprovals, kpis.messages]).toEqual([6, 0, 0, 9]);
    expect(kpis.utilization.label).toBe('0/5');
    expect(q('main').textContent).toContain('Controller finished: six tasks complete');
    expect(q('main').textContent).toContain('Lease expired');
    expect(q('[data-route=events]').textContent).toBe('Events');
    expect(q('[data-route=fleet]').textContent).toBe('Fleet, 3 machines');
    expect(q('[data-count=fleet]').hasAttribute('data-alert')).toBe(false);
    expect(q('[data-count=tasks]')).toBeNull();
    expect(q('[data-position]').textContent).toContain('Event #105 / 105');
    expect(q('[data-ended]').textContent).toBe('Ended');
    await go('/overview');
    expect(q('[data-kpi=machines]').textContent!.trim()).toBe('2 of 3 machines online');
    expect(q('[data-kpi=busy]').textContent!.trim()).toBe('0 running · 5 in service · 2 offline');
    await go('/fleet');
    expect(q('main').textContent).toContain('Offline');
    await go('/tasks?task=pan-303');
    expect(q('[data-attempt=pan-303-2]').getAttribute('data-current')).toBe('true');
    expect(q('[data-attempt=pan-303-2]').textContent).toContain('current');
    expect(q('[data-attempt=pan-303-1]').getAttribute('data-current')).toBe('false');
    expect(q('[data-attempt=pan-303-1]').textContent).toContain('historical');
    source.reset(); await fixture.whenStable();
    expect(q('main').textContent).toContain('No tasks yet. Tasks appear as the board publishes them.');
    fixture.destroy();
    expect(source.connection()).toBe('closed');
  });

  it('shows alert counts for unacknowledged messages and tasks needing attention', async () => {
    file = 'fleet.json';
    const { fixture, deck, q } = await shell('/inbox?at=60');
    // Six messages by #60; the acks for the last three arrive at #61 to #63.
    expect(q('[data-route=inbox]').textContent).toBe('Inbox, 3 unacknowledged');
    expect(q('[data-count=inbox]').hasAttribute('data-alert')).toBe(true);
    deck.replay()!.seek(63);
    await fixture.whenStable();
    expect(q('[data-count=inbox]')).toBeNull();
    // The exhausted controller fails pan-107 to pan-109 at #116, #118 and #120.
    deck.replay()!.seek(146);
    await fixture.whenStable();
    expect(q('[data-route=tasks]').textContent).toBe('Tasks, 3 need attention');
    const tasks = fixture.componentInstance.rail.find(item => item.path === '/tasks')!;
    const fleet = fixture.componentInstance.rail.find(item => item.path === '/fleet')!;
    expect([fixture.componentInstance.unit(tasks, 1), fixture.componentInstance.unit(fleet, 1), fixture.componentInstance.unit(fleet, 2)])
      .toEqual(['needs attention', 'machine', 'machines']);
    expect(q('.menu').textContent!.replace(/\s+/g, ' ').trim()).toBe('Menu, current view Inbox, needs attention');
  });

  it('applies injected heartbeat, stall and usage freshness thresholds to the running app', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: DECK_FRESHNESS, useValue: {
      heartbeatTimeoutMs: 5000, stallTimeoutMs: 25000, usageStaleMs: 1000,
    } }] });
    const { fixture, q, deck } = await shell('/overview');
    const source = deck.replay()!;
    const events = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')).events as
      { sequence: number; eventId: string; eventType: string }[];
    source.seek(events.find(e => e.eventType === 'TaskRequeued')!.sequence);
    // At 26s the last survivor heartbeat was 18s: 8s old, offline with the injected 5s limit.
    expect(deck.views().kpis.machines.online).toBe(0);
    source.seek(events.find(e => e.eventId === 'qa-stall-heartbeat')!.sequence);
    await fixture.whenStable();
    // QA last progressed at 34s: 17s < injected 25s (default 15s would stall).
    const laptop = deck.views().machines.find(m => m.id === 'attic-laptop')!;
    expect(laptop.status).toBe('online');
    expect(laptop.agents.find(a => a.id === 'recipe-tester')?.status).toBe('busy');
    // Reviewer usage interval ended at 31s: now 20s old, stale with injected 1s limit.
    expect(laptop.agents.find(a => a.id === 'import-reviewer')?.usage.freshness).toBe('stale');
    expect(q('[data-kpi=busy]').textContent?.trim()).toBe('1 running · 5 in service · 2 offline');
    // Incidents use the same thresholds: no stall is visible under the 25 s limit.
    expect(deck.incidents().filter(i => i.kind === 'stall')).toEqual([]);
  });

  it('puts the skip link first, keeps only the non-sticky band above the work area and a separate service dock, scrolls a new view to the top and collapses the rail into a menu', async () => {
    const { fixture, element, q, act, location, deck } = await shell('/overview');
    expect(getComputedStyle(q('.masthead')).position).toBe('static');
    expect(readFileSync('src/styles.css', 'utf8')).toContain('scroll-padding-block-end: calc(var(--dock-height, 3rem) + var(--space-4))');
    expect([...q('.masthead').children].map(c => c.matches('header.band')))
      .toEqual([true]);
    expect(element.firstElementChild?.matches('a.skip[href="#main"]')).toBe(true);
    expect(element.querySelector('a[href], button, select, [tabindex]')).toBe(q('a.skip'));
    expect(q('.band app-glossary button').textContent).toBe('Glossary');
    expect(q('a.dock-skip').textContent).toBe('Skip to replay controls');
    await act('a.dock-skip');
    expect(document.activeElement).toBe(q('app-service-dock'));
    await act('a.skip');
    expect(document.activeElement).toBe(q('main'));
    expect(location.path()).toBe('/overview');
    const menu = q('.band button[aria-controls="rail scenario"]');
    expect([menu.textContent!.replace(/\s+/g, ' ').trim(), q('[data-alert-mark]')]).toEqual(['Menu, current view Overview', null]);
    expect([menu.getAttribute('aria-expanded'), q('.masthead').getAttribute('data-open')]).toEqual(['false', 'false']);
    await act('.band button[aria-controls="rail scenario"]');
    expect([menu.getAttribute('aria-expanded'), q('.masthead').getAttribute('data-open')]).toEqual(['true', 'true']);
    const focus = vi.spyOn(q('main'), 'focus');
    await act('[data-route=fleet]');
    expect(location.path()).toBe('/fleet');
    expect([menu.getAttribute('aria-expanded'), q('[data-view]').textContent]).toEqual(['false', 'Fleet']);
    await act('.band button[aria-controls="rail scenario"]');
    // jsdom will not focus the button its desktop CSS hides, so the return of focus is asserted on the call.
    const back = vi.spyOn(menu, 'focus');
    q('[data-route=tasks]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect([menu.getAttribute('aria-expanded'), back.mock.calls.length]).toEqual(['false', 1]);
    expect([document.activeElement, focus.mock.calls[0]?.[0]]).toEqual([q('main'), { preventScroll: true }]);
    // Position updates replace the URL without the route-change scroll to top.
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    deck.replay()!.seek(5);
    await fixture.whenStable();
    expect(location.path()).toBe('/fleet?at=5');
    expect(navigate).toHaveBeenCalledWith(expect.anything(), { replaceUrl: true, scroll: 'manual' });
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
