import { readFileSync } from 'node:fs';
import { MOCK_PLATFORM_LOCATION_CONFIG } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { App } from './app';
import { deckRouting } from './app.config';
import { DECK_BUILD } from './app.state';
import { environment as liveBuild } from '../environments/environment';
import { environment as demoBuild } from '../environments/environment.demo';
import { DOCK_CHOICE } from './features/replay/service-dock';
import { LIVE_TOUR, REPLAY_TOUR, tourSteps, TOUR_KEYS } from './shared/ui/tour-steps';

// These must be removed structurally in live, including when its narrow menu is open.
const REPLAY_ONLY = ['#scenario', '#scenario-pick', 'label[for=scenario-pick]', '#scenario button[type=submit]',
  'app-replay-controls', 'app-route-strip', 'app-route-strip [role=slider]', 'app-replay-controls [data-position]'] as const;
const SHELLS = [
  { name: 'live', build: liveBuild, replay: false, startUrl: 'http://localhost/#/overview' },
  { name: 'development replay', build: liveBuild, replay: true, startUrl: 'http://localhost/?replay=fleet#/overview' },
  { name: 'demo replay', build: demoBuild, replay: true, startUrl: 'http://localhost/#/overview' },
];

describe('Live and replay shell boundary', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); localStorage.removeItem(DOCK_CHOICE);
    localStorage.removeItem(TOUR_KEYS.live); localStorage.removeItem(TOUR_KEYS.replay); });

  it('keeps live tour copy and targets outside the replay boundary', () => {
    expect(tourSteps('live')).toBe(LIVE_TOUR); expect(tourSteps('replay')).toBe(REPLAY_TOUR);
    expect(LIVE_TOUR).toHaveLength(6); expect(REPLAY_TOUR).toHaveLength(7);
    for (const step of LIVE_TOUR) {
      expect(step.title + ' ' + step.body).not.toMatch(/replay|record|simulat|scenario|play/i);
      if (step.target) for (const selector of REPLAY_ONLY) expect(step.target).not.toContain(selector);
    }
    expect(REPLAY_TOUR[0].body).toMatch(/simulated workers, so nothing here is live/);
    expect(REPLAY_TOUR[1].body).toMatch(/recording, not live work/);
  });

  it.each(SHELLS)('renders only the controls for $name with closed and open menus', async ({ build, replay, startUrl }) => {
    localStorage.removeItem(DOCK_CHOICE);
    localStorage.setItem(TOUR_KEYS.live, 'done'); localStorage.setItem(TOUR_KEYS.replay, 'done');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(replay
      ? readFileSync('public/demo/fleet.json', 'utf8') : JSON.stringify({ streamId: 'live-empty', events: [], nextAfter: 0 })));
    TestBed.configureTestingModule({ providers: [...deckRouting, { provide: DECK_BUILD, useValue: build },
      { provide: MOCK_PLATFORM_LOCATION_CONFIG, useValue: { startUrl } }] });
    const router = TestBed.inject(Router);
    router.initialNavigation(); await router.navigateByUrl('/overview');
    const fixture = TestBed.createComponent(App); await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const menu = host.querySelector<HTMLButtonElement>('.menu')!;
    expect(menu.getAttribute('aria-controls')).toBe(replay ? 'rail scenario' : 'rail');
    const skip = host.querySelector<HTMLAnchorElement>('.dock-skip')!;
    expect(skip.textContent).toBe(replay ? 'Skip to replay controls' : 'Skip to live connection');
    skip.click();
    expect(document.activeElement).toBe(host.querySelector('app-service-dock'));
    for (const open of [false, true]) {
      if (open) { menu.click(); await fixture.whenStable(); }
      expect(menu.getAttribute('aria-expanded')).toBe(String(open));
      for (const selector of REPLAY_ONLY) {
        expect(host.querySelector(selector) !== null, selector).toBe(replay);
      }
    }
    const band = host.querySelector('.band')!;
    expect(band.querySelector('[data-tour-trigger]')?.textContent).toBe('Tour');
    if (!replay) for (const step of LIVE_TOUR) {
      if (!step.target) continue;
      const target = host.querySelector(step.target);
      if (target) for (const selector of REPLAY_ONLY) {
        expect(target.matches(selector) || target.closest(selector) !== null).toBe(false);
      }
    }
    if (replay) {
      const ids = [...host.querySelectorAll<HTMLOptionElement>('#scenario-pick option')].map(option => option.value);
      expect(ids).toEqual(build.live ? ['live', 'fleet', 'recovery', 'synthetic'] : ['fleet', 'recovery', 'synthetic']);
    } else {
      expect(band.textContent).not.toContain('Recorded runs');
      expect(band.querySelector('app-glossary')).not.toBeNull();
      expect(band.querySelector('.wordmark')?.textContent).toBe('SwarmDeck');
      expect(band.querySelector('[data-mode-plate] strong')?.textContent).toBe('LIVE');
      expect(host.querySelector('[data-mode-plate]')?.textContent).not.toMatch(/Recorded|Synthetic|Relay [0-9a-f]{7}/);
      expect(host.querySelector('main a[href*="replay="]')).toBeNull();
    }
  });
});
