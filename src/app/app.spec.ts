import { readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { fleetKpis } from './core/projections/selectors';

describe('SwarmDeck views', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(readFileSync('public/demo/scenario.json', 'utf8')));
  });
  afterEach(() => vi.restoreAllMocks());

  it('loads a labeled replay, wires controls, and renders KPIs from the reducer selectors', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const source = fixture.componentInstance.source()!;
    const shell = fixture.nativeElement as HTMLElement;
    expect(shell.querySelector('header .replay-label')?.textContent).toBe('SIMULATION / REPLAY');
    expect(shell.querySelector('app-replay-controls')?.textContent).toContain(source.sourceLabel);
    expect(shell.querySelector('app-replay-controls')?.textContent).toContain('paused');
    const step = [...shell.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Step')!;
    step.click(); fixture.detectChanges();
    expect(source.cursor()).toBe(1);
    while (source.playback() !== 'ended') source.step();
    fixture.detectChanges();
    const state = source.snapshot().state;
    const kpis = fleetKpis(state, { now: Date.parse(state.asOf!), heartbeatTimeoutMs: 30000,
      stallTimeoutMs: 15000, usageStaleMs: 60000 });
    expect(shell.querySelector('[data-kpi=machines]')?.textContent?.trim()).toBe(String(kpis.machines.online));
    expect(shell.querySelector('[data-kpi=busy]')?.textContent?.trim()).toBe(String(kpis.agents.busy));
    expect(shell.querySelector('#topology')?.textContent).toContain('offline');
    expect(shell.querySelector('#tasks')?.textContent).toContain('attempt-1');
    expect(shell.querySelector('#tasks')?.textContent).toContain('attempt-2');
    const attemptRows = [...shell.querySelectorAll('#tasks tbody tr')];
    expect(attemptRows.find(row => row.textContent?.includes('attempt-2'))?.textContent).toContain('current');
    expect(attemptRows.find(row => row.textContent?.includes('attempt-1'))?.textContent).toContain('historical');
    expect(shell.querySelector('#tasks')?.textContent).toContain('unavailable');
    expect(shell.querySelector('app-replay-controls')?.textContent).toContain('ended');
    source.reset(); fixture.detectChanges();
    expect(shell.querySelector('#tasks')?.textContent).toContain('No tasks replayed');
    fixture.destroy();
    expect(source.connection()).toBe('closed');
  });

  it('shows a readable load failure', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('synthetic failure'));
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Replay unavailable');
    fixture.destroy();
  });
});
