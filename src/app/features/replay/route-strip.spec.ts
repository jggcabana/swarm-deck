import { TestBed } from '@angular/core/testing';
import { RouteStrip } from './route-strip';
import { ReplaySource } from './replay-source';
import { parseScenario } from './scenario';

describe('Route strip drawing and authority', () => {
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('previews every pointer position while folding only the latest drag position per frame', () => {
    // Angular's zoneless scheduler also requests frames, so run every queued callback, not only the last one.
    let callbacks: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', vi.fn((next: FrameRequestCallback) => callbacks.push(next)));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const flush = () => { expect(callbacks.length).toBeGreaterThan(0); const queued = callbacks; callbacks = []; queued.forEach(next => next(0)); };
    const source = new ReplaySource(parseScenario({ metadata: { synthetic: true, label: 'Pointer fixture' },
      events: [0, 1, 2].map((second, i) => ({ schemaVersion: 1, streamId: 'pointer', eventId: `e${i}`, sequence: i + 1,
        timestamp: `2026-01-01T00:00:0${second}Z`, machineId: 'machine', eventType: i ? 'HeartbeatReceived' : 'MachineRegistered',
        payload: i ? { simulated: true } : { name: 'Machine', capabilities: [] } })) }));
    source.step();
    const fixture = TestBed.createComponent(RouteStrip);
    fixture.componentRef.setInput('source', source); fixture.componentRef.setInput('incidents', []); fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement, track = host.querySelector<HTMLElement>('[role=slider]')!;
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 300 } as DOMRect);
    Object.defineProperty(track, 'setPointerCapture', { value: vi.fn() });
    Object.defineProperty(track, 'hasPointerCapture', { value: () => true });
    track.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 100 }));
    const seek = vi.spyOn(source, 'seek');
    const left = () => parseFloat(host.querySelector<HTMLElement>('.cursor')!.style.left);
    track.dispatchEvent(new MouseEvent('pointermove', { buttons: 1, clientX: 150 })); fixture.detectChanges();
    expect(left()).toBe(50); expect(seek).not.toHaveBeenCalled();
    track.dispatchEvent(new MouseEvent('pointermove', { buttons: 1, clientX: 240 })); fixture.detectChanges();
    expect(left()).toBe(80); expect(track.getAttribute('aria-valuenow')).toBe('1');
    flush(); fixture.detectChanges();
    expect(seek).toHaveBeenCalledExactlyOnceWith(2);
    expect(left()).toBe(80); expect(track.getAttribute('aria-valuenow')).toBe('2');
    track.dispatchEvent(new MouseEvent('pointerup')); fixture.detectChanges();
    expect(left()).toBeCloseTo(200 / 3);
    track.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true })); fixture.detectChanges();
    expect(source.cursor()).toBe(3); expect(track.getAttribute('aria-valuenow')).toBe('3');
    source.close();
  });
});
