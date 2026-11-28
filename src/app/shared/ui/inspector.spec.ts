import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Inspector } from './inspector';

@Component({
  imports: [Inspector],
  template: `
    <button type="button" id="opener" (click)="open.set(true)">Inspect work-1</button>
    <p id="behind"><a href="#x">Behind</a></p>
    @if (open()) { <app-inspector heading="Task work-1" [sheetBelow]="sheet" (closed)="open.set(false); closes = closes + 1"><p>Detail</p></app-inspector> }
  `,
})
class Host { readonly open = signal(false); closes = 0; sheet: number | null = null; }

describe('Inspector', () => {
  const inertDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'inert');
  beforeAll(() => {
    // jsdom lacks inert; model its native boolean-attribute reflection without changing the assertions.
    if (!inertDescriptor) Object.defineProperty(HTMLElement.prototype, 'inert', {
      configurable: true,
      get(this: HTMLElement): boolean { return this.hasAttribute('inert'); },
      set(this: HTMLElement, value: boolean) { this.toggleAttribute('inert', value); },
    });
  });
  afterAll(() => { if (!inertDescriptor) Reflect.deleteProperty(HTMLElement.prototype, 'inert'); });

  const openInspector = async (sheet: number | null = null) => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.sheet = sheet;
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const opener = host.querySelector<HTMLButtonElement>('#opener')!;
    opener.focus();
    opener.click();
    await fixture.whenStable();
    return { fixture, host, opener };
  };

  it('labels the aside by its heading and moves focus into it', async () => {
    const { fixture, host } = await openInspector();
    const aside = host.querySelector('aside')!;
    const heading = host.querySelector('h2')!;
    expect(aside.getAttribute('aria-labelledby')).toBe(heading.id);
    expect(heading.textContent).toBe('Task work-1');
    expect(host.querySelector('aside p')?.textContent).toBe('Detail');
    expect(host.querySelector('aside button')?.textContent?.trim()).toBe('Close Task work-1');
    expect(document.activeElement).toBe(heading);
    fixture.destroy();
  });

  it('emits closed on Esc and returns focus to its opener', async () => {
    const { fixture, host, opener } = await openInspector();
    host.querySelector('aside')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.closes).toBe(1);
    expect(host.querySelector('app-inspector')).toBeNull();
    expect(document.activeElement).toBe(opener);
    fixture.destroy();
  });

  it('emits closed from the close button too', async () => {
    const { fixture, host, opener } = await openInspector();
    host.querySelector<HTMLButtonElement>('aside button')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.closes).toBe(1);
    expect(document.activeElement).toBe(opener);
    fixture.destroy();
  });

  it('is a modal sheet below its breakpoint: the page behind is inert until it closes, and focus returns', async () => {
    const queries: string[] = [];
    vi.stubGlobal('matchMedia', (query: string) => { queries.push(query);
      return { matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }; });
    const { fixture, host, opener } = await openInspector(1100);
    expect(queries).toEqual(['(max-width: 1099.98px)']);
    const aside = host.querySelector('aside')!;
    await fixture.whenStable();
    expect([aside.getAttribute('role'), aside.getAttribute('aria-modal')]).toEqual(['dialog', 'true']);
    expect(host.querySelector<HTMLElement>('#behind')!.inert).toBe(true);
    expect(opener.inert).toBe(true);
    expect(document.activeElement).toBe(host.querySelector('h2'));
    aside.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect([host.querySelector<HTMLElement>('#behind')!.inert, opener.inert]).toEqual([false, false]);
    expect(document.activeElement).toBe(opener);
    vi.unstubAllGlobals();
    fixture.destroy();
  });

  it('stays a side panel without a breakpoint or above it', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const { fixture, host } = await openInspector(1100);
    expect(host.querySelector('aside')!.getAttribute('role')).toBeNull();
    expect(host.querySelector<HTMLElement>('#behind')!.inert).toBe(false);
    expect(host.querySelector('#behind')!.hasAttribute('inert')).toBe(false);
    vi.unstubAllGlobals();
    fixture.destroy();
  });
});
