import { TestBed } from '@angular/core/testing';
import { GLOSSARY, Glossary } from './glossary';

describe('Glossary', () => {
  it('defines the Relay terms in a labelled dialog, opens by button, closes on Escape and returns focus', () => {
    const fixture = TestBed.createComponent(Glossary); fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement; document.body.append(element);
    const dialog = element.querySelector('dialog')!, opener = element.querySelector('button')!;
    // jsdom has no native top layer; stub only the two browser methods, keeping our keyboard/focus handlers real.
    dialog.showModal = vi.fn(() => dialog.setAttribute('open', ''));
    dialog.close = vi.fn(() => { dialog.removeAttribute('open'); dialog.dispatchEvent(new Event('close')); });
    opener.focus(); opener.click(); fixture.detectChanges();
    expect(dialog.showModal).toHaveBeenCalledOnce(); expect(document.activeElement).toBe(element.querySelector('h2'));
    expect(dialog.getAttribute('aria-labelledby')).toBe('glossary-title');
    expect([...element.querySelectorAll('dt')].map(dt => dt.textContent)).toEqual(GLOSSARY.map(entry => entry[0]));
    expect(element.textContent).toContain("A worker's time-limited right to work a task, kept alive by heartbeats.");
    expect(element.textContent).toContain('Nothing it does executes real work.');
    expect(element.textContent).toContain('that run may contain simulated workers.');
    const background = vi.fn(); document.addEventListener('keydown', background);
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(background).not.toHaveBeenCalled(); document.removeEventListener('keydown', background);
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(dialog.open).toBe(false); expect(document.activeElement).toBe(opener);
    opener.click(); element.querySelector<HTMLButtonElement>('dialog button')!.click();
    expect(dialog.open).toBe(false); expect(document.activeElement).toBe(opener); fixture.destroy();
  });
  it('keeps simulation definitions in replay only', () => {
    const fixture = TestBed.createComponent(Glossary); fixture.componentRef.setInput('live', true); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toMatch(/simulat/i);
    fixture.componentRef.setInput('live', false); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Simulated vs recorded');
  });

});
