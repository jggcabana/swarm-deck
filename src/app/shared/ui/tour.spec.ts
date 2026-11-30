import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { Tour, tourPosition } from './tour';
import { LIVE_TOUR, REPLAY_TOUR, TOUR_KEYS } from './tour-steps';

async function render(live = false, ready = true, absent: string[] = [], glossary = false) {
  const root = document.createElement('app-root');
  root.innerHTML = `<button data-tour-trigger>Tour</button><p data-mode-plate>Mode</p><div class="live-pill">Connected</div>
    <div data-tour="lines">Lines</div><div data-tour="attention">Attention</div><nav id="rail">Views</nav>
    <div id="scenario">Runs</div><app-service-dock>Dock</app-service-dock><dialog></dialog>`;
  for (const selector of absent) root.querySelector(selector)?.remove();
  if (glossary) root.querySelector('dialog')!.setAttribute('open', '');
  document.body.append(root);
  const frames = new Map<number, FrameRequestCallback>(); let id = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.set(++id, callback); return id; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(key => { frames.delete(key); });
  const fixture = TestBed.createComponent(Tour);
  fixture.componentRef.setInput('live', live); fixture.componentRef.setInput('ready', ready);
  root.append(fixture.nativeElement);
  const trigger = root.querySelector<HTMLButtonElement>('[data-tour-trigger]')!;
  trigger.onclick = () => fixture.componentInstance.start(); trigger.focus();
  async function flush() {
    // jsdom has no layout; explicitly drive both Angular and the coalesced frame queue.
    for (let round = 0; round < 8; round++) {
      fixture.detectChanges();
      const queued = [...frames.values()]; frames.clear(); queued.forEach(callback => callback(round * 16));
      await Promise.resolve();
    }
    fixture.detectChanges();
  }
  async function click(text: string) {
    const button = [...root.querySelectorAll<HTMLButtonElement>('.coach button')].find(button => button.textContent?.trim() === text)!;
    button.click(); await flush();
  }
  await flush();
  return { root, fixture, trigger, flush, click };
}

describe('First-run tour', () => {
  // Other spec files share this jsdom storage in CI; start every case from a first visit.
  beforeEach(() => { localStorage.removeItem(TOUR_KEYS.live); localStorage.removeItem(TOUR_KEYS.replay); });
  afterEach(() => {
    TestBed.resetTestingModule(); document.querySelectorAll('app-root').forEach(root => root.remove());
    vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.removeItem(TOUR_KEYS.live); localStorage.removeItem(TOUR_KEYS.replay);
  });
  it('waits for a ready source, auto-starts once, remembers dismissal and allows the trigger to start again', async () => {
    const r = await render(false, false);
    expect(r.root.querySelector('.coach')).toBeNull();
    r.fixture.componentRef.setInput('ready', true); await r.flush();
    expect(r.root.querySelector('#tour-title')?.textContent).toBe('Reading the board');
    await r.click('Skip tour'); expect(localStorage.getItem(TOUR_KEYS.replay)).toBe('done');
    r.fixture.componentRef.setInput('ready', false); await r.flush();
    r.fixture.componentRef.setInput('ready', true); await r.flush();
    expect(r.root.querySelector('.coach')).toBeNull();
    r.trigger.click(); await r.flush(); expect(r.root.querySelector('.coach')).not.toBeNull();
  });
  it('honours stored completion and keeps the two mode keys independent', async () => {
    localStorage.setItem(TOUR_KEYS.replay, 'done');
    const r = await render(); expect(r.root.querySelector('.coach')).toBeNull();
    r.fixture.componentRef.setInput('live', true); await r.flush();
    expect(r.root.querySelector('#tour-title')?.textContent).toBe('Watching your fleet');
    await r.click('Skip tour'); expect(localStorage.getItem(TOUR_KEYS.live)).toBe('done');
    expect(localStorage.getItem(TOUR_KEYS.replay)).toBe('done');
  });
  it('waits while Glossary is open and keeps absent targets in the full live tour', async () => {
    const r = await render(true, true, ['[data-tour="lines"]', '[data-tour="attention"]', '#rail'], true);
    expect(r.root.querySelector('.coach')).toBeNull();
    r.root.querySelector('dialog')!.removeAttribute('open'); await r.flush();
    expect(r.root.querySelector('.counter')?.textContent).toContain('1 of 5');
    await r.click('Next'); expect(r.root.querySelector('#tour-title')?.textContent).toBe('Check the connection');
    for (const [index, step] of LIVE_TOUR.slice(2).entries()) {
      await r.click('Next');
      expect(r.root.querySelector('#tour-title')?.textContent).toBe(step.title);
      expect(r.root.querySelector('.counter')?.textContent).toContain(`${index + 3} of 5`);
      expect(r.root.querySelector('.spotlight, .pointer')).toBeNull();
      expect(r.root.querySelector('.coach')?.getAttribute('data-side')).toBe('centered');
    }
    await r.click('Back'); expect(r.root.querySelector('.counter')?.textContent).toContain('4 of 5');
    await r.click('Next'); await r.click('Done');
    expect(r.root.querySelector('.coach')).toBeNull();
    expect(r.root.querySelector('[data-tour="lines"]')).toBeNull();
  });
  it('waits for preparation to finish before showing the first card', async () => {
    const r = await render(false, false);
    let complete!: (value: boolean) => void;
    const prepare = vi.fn(() => new Promise<boolean>(resolve => { complete = resolve; }));
    r.fixture.componentRef.setInput('prepare', prepare);
    r.fixture.componentRef.setInput('ready', true); await r.flush();
    expect(prepare).not.toHaveBeenCalled();
    r.root.querySelector('.coach') && await r.click('Skip tour');
    r.trigger.click(); await r.flush(); expect(prepare).toHaveBeenCalledOnce();
    expect(r.root.querySelector('.coach')).toBeNull();
    r.trigger.click(); await r.flush(); expect(prepare).toHaveBeenCalledOnce();
    complete(true); await r.flush();
    expect(r.root.querySelector('.counter')?.textContent).toContain('1 of 6');
  });
  it('keeps a hidden target on its step and restores its spotlight when revealed', async () => {
    const r = await render();
    const rail = r.root.querySelector<HTMLElement>('#rail')!;
    const wrapper = document.createElement('div'); rail.replaceWith(wrapper); wrapper.append(rail);
    wrapper.style.display = 'none';
    for (let step = 1; step < 5; step++) await r.click('Next');
    expect(r.root.querySelector('.counter')?.textContent).toContain('5 of 6');
    expect(r.root.querySelector('.spotlight, .pointer')).toBeNull();
    wrapper.style.display = ''; await r.flush();
    expect(r.root.querySelector('.spotlight')).not.toBeNull();
    rail.remove(); await r.flush();
    expect(r.root.querySelector('.counter')?.textContent).toContain('5 of 6');
    expect(r.root.querySelector('.spotlight, .pointer')).toBeNull();
    await r.click('Next'); expect(r.root.querySelector('.counter')?.textContent).toContain('6 of 6');
  });
  it('docks missing-target cards on phones without dropping steps', async () => {
    vi.stubGlobal('innerWidth', 390);
    const r = await render(false, true, ['[data-mode-plate]', '#rail', '#scenario']);
    expect(r.root.querySelector('.coach')?.getAttribute('data-side')).toBe('docked');
    expect(r.root.querySelector('.spotlight, .pointer')).toBeNull();
    for (let step = 1; step < 6; step++) await r.click('Next');
    expect(r.root.querySelector('.counter')?.textContent).toContain('6 of 6');
    expect(r.root.querySelector('.spotlight, .pointer')).toBeNull();
  });
  it('supports Back, Next, polite announcements, Tab wrapping, Escape and focus return', async () => {
    const r = await render();
    expect(document.activeElement).toBe(r.root.querySelector('[role=dialog]'));
    expect(r.root.querySelector('[role=dialog]')?.getAttribute('aria-modal')).toBe('false');
    await r.click('Next');
    expect(r.root.querySelector('[aria-live]')?.textContent).toContain('Step 2 of 6: Watch events arrive');
    await r.click('Back'); expect(r.root.querySelector('#tour-title')?.textContent).toBe('Reading the board');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
    expect(document.activeElement?.textContent).toBe('Skip tour');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(document.activeElement?.textContent).toBe('Next');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await r.flush();
    expect(r.root.querySelector('.coach')).toBeNull(); expect(document.activeElement).toBe(r.trigger);
  });
  it('continues when storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    const r = await render(true); expect(r.root.querySelector('.coach')).not.toBeNull();
    await r.click('Skip tour'); expect(r.root.querySelector('.coach')).toBeNull();
  });
  it('remeasures the spotlight on scroll and resize without replacing the interactive target', async () => {
    const r = await render();
    const target = r.root.querySelector<HTMLElement>('app-service-dock')!;
    const button = document.createElement('button'); button.textContent = 'Play';
    const pressed = vi.fn(); button.onclick = pressed; target.append(button);
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({ left: 300, top: 600, right: 620, bottom: 648, width: 320, height: 48 } as DOMRect);
    await r.click('Next');
    expect((r.root.querySelector('.spotlight') as HTMLElement).style.left).toBe('292px');
    button.click(); expect(pressed).toHaveBeenCalledOnce();
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({ left: 200, top: 500, right: 520, bottom: 548, width: 320, height: 48 } as DOMRect);
    window.dispatchEvent(new Event('resize')); document.dispatchEvent(new Event('scroll')); await r.flush();
    expect((r.root.querySelector('.spotlight') as HTMLElement).style.left).toBe('192px');
    expect(target.contains(button)).toBe(true);
  });
  it.each([false, true])('runs only its own mode steps (live=%s)', async live => {
    const r = await render(live), expected = live ? LIVE_TOUR : REPLAY_TOUR;
    for (const [index, step] of expected.entries()) {
      expect(r.root.querySelector('#tour-title')?.textContent).toBe(step.title);
      expect(r.root.querySelector('#tour-body')?.textContent).toBe(step.body);
      await r.click(index === expected.length - 1 ? 'Done' : 'Next');
    }
    expect(r.root.querySelector('.coach')).toBeNull();
  });
  it('flips and clamps desktop plates, docks phone plates above the dock and disables reduced-motion transitions', () => {
    expect(tourPosition(null, 1440, 900, 220, 56)).toMatchObject({ left: 552, top: 340, side: 'centered' });
    expect(tourPosition(null, 390, 844, 220, 158)).toMatchObject({ left: 8, top: 458, side: 'docked' });
    const target = { left: 1300, top: 800, width: 100, height: 40 };
    const desktop = tourPosition(target, 1440, 900, 220, 56);
    expect(desktop.side).toBe('above'); expect(desktop.left + desktop.width).toBeLessThanOrEqual(1432);
    for (const width of [390, 768, 1440]) {
      const plate = tourPosition({ left: 20, top: 40, width: 100, height: 40 }, width, 844, 220, 158);
      expect(plate.left).toBeGreaterThanOrEqual(8); expect(plate.left + plate.width).toBeLessThanOrEqual(width - 8);
      if (width < 768) { expect(plate.side).toBe('docked'); expect(plate.top + 220).toBeLessThan(844 - 158); }
    }
    const css = readFileSync('src/app/shared/ui/tour.css', 'utf8');
    expect(css).toMatch(/prefers-reduced-motion: reduce[^}]+\.spotlight\s*\{\s*transition: none/s);
    expect(css).toContain('pointer-events: none'); expect(css).toContain('.shield, .coach { pointer-events: auto; }');
  });
});
