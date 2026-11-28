import { TestBed } from '@angular/core/testing';
import { Meter, meterBand } from './meter';

describe('Meter', () => {
  it('names usage as a percentage of window while preserving the raw accessible value', () => {
    const fixture = TestBed.createComponent(Meter);
    fixture.componentRef.setInput('value', 0.062); fixture.componentRef.setInput('label', 'Usage'); fixture.componentRef.setInput('window', true); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('0.06 % of window');
    expect(fixture.nativeElement.querySelector('[role=meter]').getAttribute('aria-valuenow')).toBe('0.062');
  });
  const render = (value: number | null, limit?: number) => {
    const fixture = TestBed.createComponent(Meter);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('label', 'Usage window');
    if (limit !== undefined) fixture.componentRef.setInput('limit', limit);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('bands value against limit at 80 and 100 percent', () => {
    expect([meterBand(79.9, 100), meterBand(80, 100), meterBand(99, 100), meterBand(100, 100), meterBand(130, 100)])
      .toEqual(['normal', 'high', 'high', 'limit', 'limit']);
    expect(meterBand(4, 5)).toBe('high');
    expect([meterBand(null, 100), meterBand(undefined, 100), meterBand(NaN, 100), meterBand(3, 0)]).toEqual(Array(4).fill('unknown'));
  });

  it('renders a labelled meter with the running figure and the threshold word', () => {
    const host = render(85);
    const meter = host.querySelector('[role=meter]')!;
    expect(host.dataset['band']).toBe('high');
    expect(meter.getAttribute('aria-label')).toBe('Usage window');
    expect(meter.getAttribute('aria-valuenow')).toBe('85');
    expect(meter.getAttribute('aria-valuemax')).toBe('100');
    expect(meter.getAttribute('aria-valuetext')).toBe('85 of 100, high');
    expect(host.querySelector<HTMLElement>('.fill')!.style.transform).toBe('scaleX(0.85)');
    const over = render(120);
    expect(over.querySelector('.num')?.textContent).toBe('120 of 100, limit reached');
    expect(over.querySelector('[role=meter]')?.getAttribute('aria-valuenow')).toBe('100');
    expect(render(0, 3).querySelector('.num')?.textContent).toBe('0 of 3');
  });

  it('renders an unknown value as unknown, never as 0', () => {
    const host = render(null);
    expect(host.dataset['band']).toBe('unknown');
    expect(host.querySelector('[role=meter]')).toBeNull();
    expect(host.textContent?.trim()).toBe('Usage window: unknown');
    expect(host.textContent).not.toContain('0');
  });
});
