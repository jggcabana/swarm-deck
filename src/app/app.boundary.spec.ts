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

// These must be removed structurally in live, including when its narrow menu is open.
const REPLAY_ONLY = ['#scenario', '#scenario-pick', 'label[for=scenario-pick]', '#scenario button[type=submit]',
  'app-replay-controls', 'app-route-strip', 'app-route-strip [role=slider]', 'app-replay-controls [data-position]'] as const;
const SHELLS = [
  { name: 'live', build: liveBuild, replay: false, startUrl: 'http://localhost/#/overview' },
  { name: 'development replay', build: liveBuild, replay: true, startUrl: 'http://localhost/?replay=fleet#/overview' },
  { name: 'demo replay', build: demoBuild, replay: true, startUrl: 'http://localhost/#/overview' },
];

describe('Live and replay shell boundary', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); localStorage.removeItem(DOCK_CHOICE); });

  it.each(SHELLS)('renders only the controls for $name with closed and open menus', async ({ build, replay, startUrl }) => {
    localStorage.removeItem(DOCK_CHOICE);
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
