import { readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { DECK_FRESHNESS } from './shared/ui/view-config';

describe('SwarmDeck views', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(readFileSync('public/demo/scenario.json', 'utf8')));
  });
  afterEach(() => vi.restoreAllMocks());

  it('loads the recorded fleet run by default and links every scenario', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(vi.mocked(fetch)).toHaveBeenCalledWith('demo/fleet.json');
    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('nav.scenarios a')];
    expect(links.map(a => a.getAttribute('href'))).toEqual(['?scenario=fleet', '?scenario=recovery', '?scenario=synthetic']);
    expect(links[0].getAttribute('aria-current')).toBe('page');
  });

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
    expect(shell.querySelector('#communications')?.textContent).toContain('MachineRegistered');
    expect(shell.querySelector('#communications')?.textContent).not.toContain('No communications match');
    while (source.playback() !== 'ended') source.step();
    fixture.detectChanges();
    // Story expectations are independently counted, not recomputed with the same selector.
    const kpis = fixture.componentInstance.views().kpis;
    expect(kpis.machines).toEqual({ online: 2, offline: 1, unknown: 0 });
    expect(kpis.agents.idle).toBe(5);
    expect(kpis.agents.offline).toBe(2);
    expect(kpis.agents.busy).toBe(0);
    expect(kpis.tasks.completed).toBe(6);
    expect(kpis.tasks.queued).toBe(0);
    expect(kpis.pendingApprovals).toBe(0);
    expect(kpis.messages).toBe(9);
    expect(kpis.utilization.label).toBe('0/5');
    expect(shell.querySelector('[data-kpi=machines]')?.textContent?.trim()).toBe('2');
    expect(shell.querySelector('[data-kpi=busy]')?.textContent?.trim()).toBe('0');
    expect(shell.querySelector('#communications')?.textContent).toContain('Controller finished: six tasks complete');
    expect(shell.querySelector('#communications')?.textContent).toContain('TaskLeaseExpired');
    expect(shell.querySelector('#topology')?.textContent).toContain('offline');
    expect(shell.querySelector('#tasks')?.textContent).toContain('delivery-1');
    expect(shell.querySelector('#tasks')?.textContent).toContain('delivery-2');
    const attemptRows = [...shell.querySelectorAll('#tasks tbody tr')];
    expect(attemptRows.find(row => row.textContent?.includes('delivery-2'))?.textContent).toContain('current');
    expect(attemptRows.find(row => row.textContent?.includes('delivery-1'))?.textContent).toContain('historical');
    expect(shell.querySelector('#tasks')?.textContent).toContain('unavailable');
    expect(shell.querySelector('app-replay-controls')?.textContent).toContain('ended');
    source.reset(); fixture.detectChanges();
    expect(shell.querySelector('#tasks')?.textContent).toContain('No tasks replayed');
    fixture.destroy();
    expect(source.connection()).toBe('closed');
  });

  it('applies injected heartbeat, stall and usage freshness thresholds to the running app', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: DECK_FRESHNESS, useValue: {
      heartbeatTimeoutMs: 5000, stallTimeoutMs: 25000, usageStaleMs: 1000,
    } }] });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const app = fixture.componentInstance;
    const source = app.source()!;
    const events = JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')).events as
      { sequence: number; eventId: string; eventType: string }[];
    const requeue = events.find(e => e.eventType === 'TaskRequeued')!.sequence;
    while (source.cursor() < requeue) source.step();
    fixture.detectChanges();
    // At 26s the last survivor heartbeat was 18s: 8s old, offline with the injected 5s limit.
    expect(app.views().kpis.machines.online).toBe(0);
    const stall = events.find(e => e.eventId === 'qa-stall-heartbeat')!.sequence;
    while (source.cursor() < stall) source.step();
    fixture.detectChanges();
    // QA last progressed at 34s: 17s < injected 25s (default 15s would stall).
    const laptop = app.views().machines.find(m => m.id === 'laptop')!;
    expect(laptop.status).toBe('online');
    expect(laptop.agents.find(a => a.id === 'qa')?.status).toBe('busy');
    // Reviewer usage interval ended at 31s: now 20s old, stale with injected 1s limit.
    expect(laptop.agents.find(a => a.id === 'review')?.usage.freshness).toBe('stale');
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-kpi=busy]')?.textContent?.trim()).toBe('1');
    fixture.destroy();
  });

  it('shows a readable load failure', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('synthetic failure'));
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Replay unavailable');
    fixture.destroy();
  });
});
