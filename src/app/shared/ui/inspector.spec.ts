import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Inspector } from './inspector';

@Component({
  imports: [Inspector],
  template: `
    <button type="button" id="opener" (click)="open.set(true)">Inspect work-1</button>
    @if (open()) { <app-inspector heading="Task work-1" (closed)="open.set(false); closes = closes + 1"><p>Detail</p></app-inspector> }
  `,
})
class Host { readonly open = signal(false); closes = 0; }

describe('Inspector', () => {
  const openInspector = async () => {
    const fixture = TestBed.createComponent(Host);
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
});
