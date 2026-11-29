import { readFileSync } from 'node:fs';
import { Component, signal } from '@angular/core';
import { PlatformLocation } from '@angular/common';
import { MockPlatformLocation } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { DeckState } from '../../app.state';
import { RelayEvent } from '../../core/events/event';
import { EventMotion } from '../../shared/ui/event-motion';
import { LIVE_FRESHNESS, DEFAULT_FRESHNESS } from '../../shared/ui/view-config';
import { Inspector } from '../../shared/ui/inspector';
import { ReplaySource } from './replay-source';
import { parseScenario } from './scenario';
import { selectIncidents } from './incidents';
import { DOCK_CHOICE, ServiceDock } from './service-dock';

@Component({ imports: [ServiceDock, Inspector], template: `
  <main><button (click)="open.set(true)">Inspect</button>
    @if (open()) { <app-inspector heading="Controller" [sheetBelow]="1024" (closed)="open.set(false)" /> }
  </main><app-service-dock />`,
})
class ModalHost { open = signal(false); }

function setup(live = false) {
  const scenario = parseScenario(JSON.parse(readFileSync('public/demo/fleet.json', 'utf8')));
  const source = new ReplaySource(scenario, { now: () => 0, schedule: () => 0, cancel: () => undefined });
  const connection = signal<'connecting' | 'connected' | 'lagging' | 'closed'>('connected');
  const error = signal<string | null>(null), now = signal(10000), lastSuccess = signal<number | null>(5000);
  const liveSource = { connection, error, now, lastSuccess, lastEvent: () => 5000, eventCount: () => 12, skippedEvents: () => 0 };
  const motion = new EventMotion();
  const deck = { motion, now, freshness: () => live ? LIVE_FRESHNESS : DEFAULT_FRESHNESS,
    views: () => ({ machines: [{ id: 'm', status: 'online' }] }), replay: () => live ? null : source, live: () => live ? liveSource : null,
    incidents: () => selectIncidents(scenario.events), error: () => false, scenario: { name: 'Fleet' },
    connectionNotice: () => error() ? 'Relay not connected — showing the last state received 5s ago' : null };
  TestBed.configureTestingModule({ providers: [{ provide: DeckState, useValue: deck },
    { provide: PlatformLocation, useClass: MockPlatformLocation }] });
  return { source, connection, error, now, lastSuccess, motion };
}
async function render(live = false) {
  const state = setup(live);
  // Mount through a template, as App does, so the host is app-service-dock rather than TestBed's root div.
  const fixture = TestBed.createComponent(ModalHost); await fixture.whenStable();
  const host = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('app-service-dock')!;
  const q = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  const click = async (selector: string) => { q(selector).click(); await fixture.whenStable(); };
  return { ...state, fixture, host, q, click };
}

describe('Service dock', () => {
  beforeEach(() => { localStorage.removeItem(DOCK_CHOICE); });
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.removeItem(DOCK_CHOICE); });
  it('defaults to collapsed, keeps the primary control and counted next mark, and expands without replacing the transport', async () => {
    const { host, q, fixture, click, source } = await render();
    expect(host.getAttribute('role')).toBe('region'); expect(host.getAttribute('aria-label')).toBe('Replay controls');
    expect(q('.expand').getAttribute('aria-expanded')).toBe('false');
    expect(q('app-replay-controls').getAttribute('data-compact')).toBe('true');
    expect(q('[data-position]').textContent).toContain('#0 / 146');
    expect(q('.next').getAttribute('aria-label')).toContain('upcoming incidents');
    expect(q('.details').hasAttribute('inert')).toBe(true);
    const controls = q('app-replay-controls'), slider = q('[role=slider]');
    await click('.expand');
    expect(q('.expand').getAttribute('aria-expanded')).toBe('true');
    expect(q('.details').hasAttribute('inert')).toBe(false);
    expect(q('app-replay-controls')).toBe(controls); expect(q('[role=slider]')).toBe(slider);
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
    await fixture.whenStable(); expect(source.cursor()).toBe(146);
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
    await fixture.whenStable(); expect(source.cursor()).toBe(0);
  });
  it('persists both choices, restores expanded, and collapses on Escape with focus returned to the chevron', async () => {
    localStorage.setItem(DOCK_CHOICE, 'expanded');
    const { q, fixture, click } = await render();
    expect(q('.expand').getAttribute('aria-expanded')).toBe('true');
    q('[role=slider]').focus();
    const focus = vi.spyOn(q('.expand'), 'focus');
    q('[role=slider]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(q('.expand').getAttribute('aria-expanded')).toBe('false'); expect(focus).toHaveBeenCalledOnce();
    expect(localStorage.getItem(DOCK_CHOICE)).toBe('collapsed');
    await click('.expand'); expect(localStorage.getItem(DOCK_CHOICE)).toBe('expanded');
  });
  it('falls back to collapsed and remains operable when storage reads and writes throw', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('disabled'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('disabled'); });
    const { q, click } = await render();
    expect(q('.expand').getAttribute('aria-expanded')).toBe('false');
    await click('.expand'); expect(q('.expand').getAttribute('aria-expanded')).toBe('true');
  });
  it('keeps shortcuts and the single-key switch working when collapsed, and suppresses shortcuts while inert', async () => {
    const { fixture, host, q, click, source } = await render();
    const press = (key: string, target: EventTarget = document.body) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    press(' '); await fixture.whenStable(); expect(source.playback()).toBe('playing');
    press(' '); await fixture.whenStable(); expect(source.playback()).toBe('paused');
    press('ArrowRight', q('[data-action=toggle]')); await fixture.whenStable(); expect(source.cursor()).toBe(1);
    await click('.expand');
    const single = q<HTMLInputElement>('[data-single-keys]'); single.checked = false; single.dispatchEvent(new Event('change'));
    await fixture.whenStable(); await click('.expand');
    press(' '); await fixture.whenStable(); expect(source.playback()).toBe('paused');
    host.setAttribute('inert', ''); press('ArrowRight'); await fixture.whenStable(); expect(source.cursor()).toBe(1);
    host.removeAttribute('inert');
    localStorage.removeItem('swarm-deck.single-key-shortcuts');
  });
  it('shows live state words and marks, details and the recorded-run link, without replay controls', async () => {
    const { host, q, click, fixture, connection, error } = await render(true);
    expect(host.getAttribute('aria-label')).toBe('Live connection');
    expect(q('.live-pill').textContent).toContain('Connected'); expect(q('.live-pill').textContent).toContain('last event 5s ago');
    expect(q('.live-pill svg').getAttribute('data-tone')).toBe('in-service');
    expect(host.querySelector('app-replay-controls')).toBeNull();
    await click('.expand');
    expect(q('.detail-content').textContent).toContain('12 events');
    expect(q('.detail-content').textContent).toContain('127.0.0.1:5080 via dev proxy');
    expect(q('.detail-content').textContent).toContain('1 second');
    expect(q<HTMLAnchorElement>('.detail-content a').getAttribute('href')).toBe('/?replay=fleet#/overview');
    for (const [state, word, tone] of [['connecting', 'Connecting', 'unknown'], ['lagging', 'Lagging', 'warning'], ['closed', 'Not connected', 'error']] as const) {
      connection.set(state); await fixture.whenStable();
      expect(q('.live-pill').textContent).toContain(word); expect(q('.live-pill svg').getAttribute('data-tone')).toBe(tone);
    }
    error.set('unavailable'); await fixture.whenStable();
    expect(q('[data-connection-alert]').getAttribute('role')).toBe('alert');
    expect(q('[data-connection-alert]').textContent).toContain('showing the last state');
    await click('.expand'); expect(q('[data-connection-alert]').classList.contains('visually-hidden')).toBe(true);
  });
  it('reports a new stream heartbeat once in the live pill and suppresses pulses on initial catch-up or clock ticks', async () => {
    const { motion, now, fixture, q, host } = await render(true);
    const heartbeat = (sequence: number): RelayEvent => ({ schemaVersion: 1, streamId: 'stream', eventId: String(sequence), sequence,
      timestamp: new Date(sequence * 1000).toISOString(), eventType: 'HeartbeatReceived', machineId: 'm', payload: { simulated: false } });
    motion.next(heartbeat(10), false); await fixture.whenStable();
    expect(host.querySelector('.heartbeat-report')).toBeNull();
    now.set(11000); motion.next(heartbeat(11)); await fixture.whenStable();
    expect(q('.live-pill .heartbeat-report')).not.toBeNull();
    q('.heartbeat-report').dispatchEvent(new Event('animationend')); await fixture.whenStable();
    now.set(12000); await fixture.whenStable(); expect(host.querySelector('.heartbeat-report')).toBeNull();
  });

  it('shows Not connected with a stopped mark when no poll ever succeeded, and Lagging only after a prior success', async () => {
    const { q, fixture, connection, lastSuccess } = await render(true);
    connection.set('lagging'); lastSuccess.set(null); await fixture.whenStable();
    expect(q('.live-pill').textContent).toContain('Not connected');
    expect(q('.live-pill').textContent).not.toContain('Lagging');
    expect(q('.live-pill svg').getAttribute('data-tone')).toBe('error');
    lastSuccess.set(5000); await fixture.whenStable();
    expect(q('.live-pill').textContent).toContain('Lagging');
    expect(q('.live-pill').textContent).not.toContain('Not connected');
    expect(q('.live-pill svg').getAttribute('data-tone')).toBe('warning');
  });
  it('syncs measured collapsed and expanded height to the root clearance, then restores it on destroy', async () => {
    let notify!: ResizeObserverCallback;
    let target: Element | undefined;
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { this.callback = callback; }
      callback: ResizeObserverCallback;
      observe(element: Element) { if (element.matches('app-service-dock')) { notify = this.callback; target = element; } }
      disconnect = disconnect;
    });
    const previous = document.documentElement.style.getPropertyValue('--dock-height');
    const { fixture, host, click } = await render();
    const height = vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({ height: 48 } as DOMRect);
    expect(target).toBe(host); notify([], {} as ResizeObserver);
    expect(document.documentElement.style.getPropertyValue('--dock-height')).toBe('48px');
    await click('.expand'); height.mockReturnValue({ height: 211.5 } as DOMRect); notify([], {} as ResizeObserver);
    expect(document.documentElement.style.getPropertyValue('--dock-height')).toBe('212px');
    const styles = readFileSync('src/styles.css', 'utf8'), app = readFileSync('src/app/app.css', 'utf8');
    expect(styles).toContain('scroll-padding-block-end: calc(var(--dock-height, 3rem) + var(--space-4))');
    expect(app).toContain('padding-block-end: calc(var(--dock-height, 3rem) + var(--space-4))');
    fixture.destroy(); expect(disconnect).toHaveBeenCalled();
    expect(document.documentElement.style.getPropertyValue('--dock-height')).toBe(previous);
  });
  it.each([false, true])('follows a growing 390px phone sheet with bottom clearance in live=%s', async live => {
    vi.stubGlobal('innerWidth', 390); vi.stubGlobal('innerHeight', 844);
    let notify!: ResizeObserverCallback;
    vi.stubGlobal('ResizeObserver', class {
      constructor(private callback: ResizeObserverCallback) {}
      observe(element: Element) { if (element.matches('app-service-dock')) notify = this.callback; }
      disconnect() {}
    });
    const { host, q, click } = await render(live);
    // jsdom has no layout engine: deliver the collapsed/expanded border-box measurements
    // through the real observer callback and assert the shared padding input follows both.
    const measure = vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({ width: 390, height: 48 } as DOMRect);
    notify([], {} as ResizeObserver);
    expect(document.documentElement.style.getPropertyValue('--dock-height')).toBe('48px');
    await click('.expand');
    expect(q('.details').hasAttribute('inert')).toBe(false);
    measure.mockReturnValue({ width: 390, height: 176 } as DOMRect); notify([], {} as ResizeObserver);
    expect(host.getBoundingClientRect().height).toBeGreaterThan(48);
    expect(document.documentElement.style.getPropertyValue('--dock-height')).toBe('176px');
    await click('.expand');
    measure.mockReturnValue({ width: 390, height: 48 } as DOMRect); notify([], {} as ResizeObserver);
    expect(document.documentElement.style.getPropertyValue('--dock-height')).toBe('48px');
  });
  it('uses the existing chevron pointing up while collapsed and down while expanded, without a sideways transition', async () => {
    const { q, click } = await render();
    expect(q('.expand app-icon').getAttribute('data-icon')).toBe('chevron');
    expect(q('.expand app-icon').style.transform).toBe('rotate(180deg)');
    await click('.expand'); expect(q('.expand app-icon').style.transform).toBe('rotate(0deg)');
    await click('.expand'); expect(q('.expand app-icon').style.transform).toBe('rotate(180deg)');
  });
  it('lets the existing modal inspector make the dock inert and restores it when the sheet closes', async () => {
    setup();
    const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'inert');
    if (!descriptor) Object.defineProperty(HTMLElement.prototype, 'inert', { configurable: true,
      get(this: HTMLElement) { return this.hasAttribute('inert'); },
      set(this: HTMLElement, on: boolean) { this.toggleAttribute('inert', on); } });
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const fixture = TestBed.createComponent(ModalHost); await fixture.whenStable();
    try {
      const host = fixture.nativeElement as HTMLElement;
      host.querySelector<HTMLButtonElement>('main > button')!.click(); await fixture.whenStable();
      expect(host.querySelector('app-service-dock')?.hasAttribute('inert')).toBe(true);
      host.querySelector<HTMLButtonElement>('app-inspector button')!.click(); await fixture.whenStable();
      expect(host.querySelector('app-service-dock')?.hasAttribute('inert')).toBe(false);
    } finally { fixture.destroy(); if (!descriptor) Reflect.deleteProperty(HTMLElement.prototype, 'inert'); }
  });
});
