import { TestBed } from '@angular/core/testing';
import { ReplayClock } from '../../core/transports/event-transport';
import { ReplayControls } from './replay-controls';
import { ReplaySource } from './replay-source';
import { parseScenario } from './scenario';

class Clock implements ReplayClock {
  time = 0; serial = 0;
  jobs = new Map<number, { at: number; callback: () => void }>();
  now = () => this.time;
  schedule(callback: () => void, delay: number) { const id = ++this.serial; this.jobs.set(id, { at: this.time + delay, callback }); return id; }
  cancel(handle: unknown) { this.jobs.delete(handle as number); }
  advance(ms: number) {
    const end = this.time + ms;
    for (;;) {
      const next = [...this.jobs].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      this.time = next[1].at; this.jobs.delete(next[0]); next[1].callback();
    }
    this.time = end;
  }
}

describe('Replay drawing frames', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  function mount(reduced = false) {
    const frames = new Map<number, FrameRequestCallback>(); let serial = 0;
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => { frames.set(++serial, callback); return serial; }));
    vi.stubGlobal('cancelAnimationFrame', vi.fn((id: number) => frames.delete(id)));
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: reduced, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const clock = new Clock();
    const source = new ReplaySource(parseScenario({ metadata: { synthetic: true, label: 'Drawing clock fixture' },
      events: [0, 1, 2].map((second, i) => ({ schemaVersion: 1, streamId: 'drawing', eventId: `e${i}`, sequence: i + 1,
        timestamp: `2026-01-01T00:00:0${second}Z`, machineId: 'machine', eventType: i ? 'HeartbeatReceived' : 'MachineRegistered',
        payload: i ? { simulated: true } : { name: 'Machine', capabilities: [] } })) }), clock);
    source.step();
    const fixture = TestBed.createComponent(ReplayControls);
    fixture.componentRef.setInput('source', source); fixture.componentRef.setInput('incidents', []); fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const frame = () => { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback(clock.time)); fixture.detectChanges(); };
    const left = () => parseFloat(host.querySelector<HTMLElement>('.cursor')!.style.left);
    return { fixture, host, source, clock, frames, frame, left, hidden };
  }

  it('interpolates fill and cursor, ticks tenths, freezes on pause and stops all frames at end', () => {
    const { fixture, host, source, clock, frames, frame, left } = mount();
    expect(frames.size).toBe(0);
    const projection = source.projection(), aria = host.querySelector('[role=slider]')!;
    const valueText = aria.getAttribute('aria-valuetext');
    source.play(); fixture.detectChanges();
    expect(frames.size).toBe(1);
    clock.advance(250); frame();
    expect(left()).toBeCloseTo(1.25 / 3 * 100);
    expect(parseFloat(host.querySelector<HTMLElement>('.run')!.style.transform.replace('scaleX(', ''))).toBeCloseTo(1.25 / 3);
    expect(source.projection()).toBe(projection);
    expect(aria.getAttribute('aria-valuenow')).toBe('1');
    expect(aria.getAttribute('aria-valuetext')).toBe(valueText);
    expect(host.querySelector('app-replay-time')?.textContent).toBe('+00:00.2');
    clock.advance(50); frame();
    expect(host.querySelector('app-replay-time')?.textContent).toBe('+00:00.3');
    expect(host.querySelector('[data-announcer]')?.textContent).toBe('');
    host.querySelector<HTMLButtonElement>('[data-action=toggle]')!.click(); fixture.detectChanges();
    const frozen = left(); expect(frames.size).toBe(0);
    clock.advance(500); frame(); expect(left()).toBe(frozen);
    source.play(); fixture.detectChanges(); clock.advance(5000); fixture.detectChanges();
    expect(source.playback()).toBe('ended'); expect(frames.size).toBe(0); expect(left()).toBe(100);
  });

  it('uses discrete positions and no frames with reduced motion', () => {
    const { fixture, source, clock, frames, left } = mount(true);
    source.play(); fixture.detectChanges(); clock.advance(500); fixture.detectChanges();
    expect(frames.size).toBe(0); expect(left()).toBeCloseTo(100 / 3);
    clock.advance(500); fixture.detectChanges(); expect(left()).toBeCloseTo(200 / 3);
  });

  it('cancels while hidden and on destroy, catching up visually when shown again', () => {
    const { fixture, source, clock, frames, left, hidden } = mount();
    source.play(); fixture.detectChanges(); expect(frames.size).toBe(1);
    hidden.mockReturnValue(true); document.dispatchEvent(new Event('visibilitychange')); fixture.detectChanges();
    expect(frames.size).toBe(0); clock.advance(500);
    hidden.mockReturnValue(false); document.dispatchEvent(new Event('visibilitychange')); fixture.detectChanges();
    expect(left()).toBe(50); expect(frames.size).toBe(1);
    fixture.destroy(); source.close(); expect(frames.size).toBe(0);
  });
});
