import { TestBed } from '@angular/core/testing';
import { ReplayTime, ShortId } from './data-text';

describe('ReplayTime', () => {
  it('shows replay-relative time with the absolute ISO time as the title', () => {
    const fixture = TestBed.createComponent(ReplayTime);
    fixture.componentRef.setInput('origin', '2026-01-01T00:00:00Z');
    fixture.componentRef.setInput('at', '2026-01-01T00:02:14.300Z');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const time = host.querySelector('time')!;
    expect(time.textContent).toBe('+02:14.3');
    expect(time.title).toBe('2026-01-01T00:02:14.300Z');
    expect(time.getAttribute('datetime')).toBe('2026-01-01T00:02:14.300Z');
    expect(time.className).toBe('data');
    fixture.componentRef.setInput('at', null);
    fixture.detectChanges();
    expect(host.querySelector('time')).toBeNull();
    expect(host.textContent?.trim()).toBe('unknown');
  });
});

describe('ShortId', () => {
  const id = '0f6c2a9e-7d3b-4c1a-9e5f-1b2c3d4e5f60';
  const render = (value: string | null) => {
    const fixture = TestBed.createComponent(ShortId);
    fixture.componentRef.setInput('id', value);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  };
  afterEach(() => vi.restoreAllMocks());

  it('shows the first 8 characters with the full ID as the title and copies the full ID', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const { fixture, host } = render(id);
    const short = host.querySelector<HTMLElement>('.data')!;
    expect(short.textContent).toBe('0f6c2a9e');
    expect(short.title).toBe(id);
    const button = host.querySelector('button')!;
    expect(button.textContent).toBe(`Copy ID ${id}`);
    button.click();
    await fixture.whenStable();
    expect(writeText).toHaveBeenCalledWith(id);
    expect(host.querySelector('[role=status]')?.textContent).toBe('Copied');
    vi.unstubAllGlobals();
  });

  it('names a failed copy and shows the full ID to select', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    const { fixture, host } = render(id);
    host.querySelector('button')!.click();
    await fixture.whenStable();
    expect(host.querySelector('[role=status]')?.textContent).toBe(`Copy failed. Full ID: ${id}`);
    vi.unstubAllGlobals();
  });

  it('renders a missing ID as unknown with nothing to copy', () => {
    const { host } = render(null);
    expect(host.textContent?.trim()).toBe('unknown');
    expect(host.querySelector('button')).toBeNull();
  });
});
