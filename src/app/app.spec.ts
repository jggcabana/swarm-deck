import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('SwarmDeck shell', () => {
  it('labels the demo as a simulation or replay before any future content', async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const shell = fixture.nativeElement as HTMLElement;

    expect(shell.querySelector('header h1')?.textContent).toBe('SwarmDeck');
    expect(shell.querySelector('header .replay-label')?.textContent).toBe('SIMULATION / REPLAY');
    expect(shell.textContent?.trim()).toMatch(/^SwarmDeck\s*SIMULATION \/ REPLAY$/);
  });
});
