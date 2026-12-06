import { readFileSync } from 'node:fs';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DeckState } from '../../app.state';
import { agentKey, emptyProjection } from '../../core/projections/state';
import { DEFAULT_FRESHNESS } from '../../shared/ui/view-config';
import { selectViews } from '../../shared/ui/view-selectors';
import { ReplaySource } from '../replay/replay-source';
import { parseScenario } from '../replay/scenario';
import { Fleet, FleetPage } from './fleet';
import './fleet-stage.stub';
import { fleetFixture } from './fleet-fixtures';

function render(state = fleetFixture(), node: string | null = null) {
  const fixture = TestBed.createComponent(Fleet);
  const views = selectViews(state);
  fixture.componentRef.setInput('machines', views.machines);
  fixture.componentRef.setInput('controller', views.controller);
  fixture.componentRef.setInput('projection', state);
  fixture.componentRef.setInput('node', node);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  return { fixture, element, text: () => element.textContent! };
}

describe('Fleet surface', () => {
  it('renders fixed controller furniture, filled/hollow slots, boardRef task links and sub-agents', () => {
    const { element, text } = render();
    expect(text()).toContain('1 machine · 1 controller · 1 of 3 slots held');
    const line = element.querySelector('[data-controller=c]')!;
    expect(line.querySelectorAll(':scope > div')).toHaveLength(4);
    expect(line.textContent).toContain('controller · sol');
    expect(line.textContent).toContain('Worker state: online');
    expect(line.querySelectorAll('app-slot-strip .held')).toHaveLength(1);
    expect(line.querySelectorAll('app-slot-strip .free')).toHaveLength(2);
    expect(line.querySelector('.slots a')?.getAttribute('href')).toBe('#/tasks?task=t');
    expect(line.querySelector('.slots a')?.textContent).toBe('DCK-TEST');
    // A sub-agent's state is a status label (mark and word), not trailing plain text.
    expect(line.querySelector('.slots ul')?.textContent).toContain('sub-1 · sol · Running');
    expect(line.querySelector('.slots ul app-status-label')?.getAttribute('data-state')).toBe('running');
    const section = element.querySelector('[data-machine=m]')!;
    expect(section.querySelector('h3')?.textContent).toContain('Workshop');
    expect(section.getAttribute('aria-labelledby')).toBe(section.querySelector('h3')?.id);
    expect(line.querySelector('[role=meter]')?.getAttribute('aria-valuenow')).toBe('85');
    // Reset time is replay-relative, with the ISO time in the title.
    expect(line.querySelector('.usage time')?.getAttribute('title')).toBe('2026-01-01T01:00:00Z');
    expect(line.textContent).not.toContain('Resets 2026-');
  });

  it('labels simulated resources, keeps null CPU unknown, and greys offline blocks with their reason', () => {
    const state = fleetFixture();
    state.machines.get('m')!.status = 'offline';
    state.machines.get('m')!.reason = 'Synthetic disconnect';
    const { element, text } = render(state);
    expect(text()).toContain('CPU unknown · RAM 20 %');
    expect(text()).toContain('SIM');
    expect(text()).toContain('Synthetic disconnect');
    expect(element.querySelector('[data-machine=m]')?.getAttribute('data-offline')).toBe('true');
    expect(element.querySelector('[data-controller=c] app-status-label')?.textContent).toContain('Offline');
    const css = readFileSync('src/app/features/fleet/fleet.css', 'utf8');
    // Offline sections keep state colour: no filter strips the marks, only plain text dims.
    expect(css).not.toMatch(/grayscale/);
    expect(element.querySelector('[data-controller=c] app-status-label')?.getAttribute('data-tone')).toBe('error');
  });

  it('shows the idle-with-work warning and explicit worker/usage conflict', () => {
    const state = fleetFixture();
    const agent = state.agents.get(agentKey('m', 'c'))!;
    agent.load!.activeSubagents = 0;
    agent.workerState = 'exhausted';
    const { text, element } = render(state);
    expect(text()).toContain('Holds 1 lease, 0 sub-agents running');
    expect(text()).toContain('Worker reports exhausted; last usage report 85 % (simulated)');
    expect(element.querySelector('[data-controller=c] app-status-label')?.textContent).toContain('Exhausted');
    expect(text()).toContain('New leases stopped: usage exhausted');
  });

  it('teaches event zero and provides All/Needs attention with a no-match state', () => {
    const empty = render(emptyProjection());
    expect(empty.text()).toContain('No machines have registered yet. Press Play or Step to replay registrations.');
    empty.fixture.destroy();
    const { fixture, element, text } = render();
    const filters = element.querySelectorAll<HTMLButtonElement>('[aria-label="Fleet filter"] button');
    filters[1].click(); fixture.detectChanges();
    expect(text()).toContain('Every controller is in service.');
    expect(filters[1].getAttribute('aria-pressed')).toBe('true');
    filters[0].click(); fixture.detectChanges();
    expect(element.querySelector('[data-machine=m]')).not.toBeNull();
  });

  it('inspects machine or controller capabilities, progress, control history and only the last ten events', () => {
    const { fixture, element, text } = render(fleetFixture(), 'm/c');
    const events = Array.from({ length: 12 }, (_, index) => ({ id: String(index), sequence: index + 1,
      timestamp: '2026-01-01T00:00:10Z', machineId: 'm', agentId: 'c',
      type: index === 0 ? 'ControlIssued' : 'TaskProgressReported', summary: index === 0 ? 'pause by synthetic operator' : `progress ${index}` }));
    fixture.componentRef.setInput('events', events);
    fixture.componentRef.setInput('origin', '2026-01-01T00:00:00Z'); fixture.detectChanges();
    const inspector = element.querySelector('app-inspector')!;
    expect(inspector.textContent).toContain('build');
    // An explicit, ordered field list with sentence-case labels and replay-relative times.
    expect([...inspector.querySelectorAll('dt')].map(dt => dt.textContent)).toEqual(['Machine', 'Role', 'Runtime', 'Status',
      'Worker state', 'Lease capacity', 'New leases', 'Capabilities', 'Last heartbeat', 'Last progress', 'Usage', 'Usage as of',
      'Usage resets', 'Usage conflict', 'Tokens', 'Reported load', 'Lease for DCK-TEST', 'Sub-agent sub-1']);
    expect(inspector.textContent).toContain('Last progress+00:10.0');
    expect(inspector.textContent).toContain('Lease capacity1 of 3 leases held');
    expect(inspector.textContent).toContain('Usage resets+1:00:00.0');
    // Event types read through the shared humaniser, never as wire names.
    expect(inspector.textContent).toContain('Progress reported');
    expect(inspector.textContent).not.toContain('TaskProgressReported');
    expect(inspector.querySelectorAll('button')[1].getAttribute('aria-label')).toBe('Replay to event 12');
    // Status words come from the status vocabulary, never raw state names.
    expect(inspector.textContent).toContain('StatusRunning');
    expect(inspector.textContent).toContain('Worker stateIn service');
    expect(inspector.textContent).toContain('pause by synthetic operator');
    expect(inspector.querySelectorAll('button').length).toBe(11);
    expect(inspector.textContent).not.toContain('progress 1Replay');
    const replay = vi.fn(); fixture.componentInstance.replayed.subscribe(replay);
    (inspector.querySelectorAll('button')[1] as HTMLButtonElement).click();
    expect(replay).toHaveBeenCalledWith(12);
    expect([...element.querySelectorAll('button')].some(b => ['Pause', 'Drain', 'Resume'].includes(b.textContent!.trim()))).toBe(false);
    fixture.componentRef.setInput('node', 'm'); fixture.detectChanges();
    expect(text()).toContain('linux');
    expect([...element.querySelectorAll('app-inspector dt')].map(dt => dt.textContent)).toEqual(['Name', 'Machine ID', 'Status',
      'Last heartbeat', 'Last progress', 'Capabilities', 'Resources', 'Resources as of']);
    fixture.componentRef.setInput('node', 'unknown'); fixture.detectChanges();
    expect(element.querySelector('app-inspector')).toBeNull();
    const css = readFileSync('src/app/features/fleet/fleet.css', 'utf8');
    expect(css).toMatch(/max-width: 1023\.98px/);
    expect(css).toMatch(/app-inspector[^}]*position: fixed/);
  });

  it('closes on Escape and restores focus to the selection opener', async () => {
    const { fixture, element } = render();
    document.body.append(element);
    const opener = element.querySelector<HTMLButtonElement>('[data-controller=c] button')!;
    fixture.componentInstance.picked.subscribe(node => fixture.componentRef.setInput('node', node));
    opener.focus(); opener.click();
    await fixture.whenStable();
    element.querySelector('aside')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(element.querySelector('app-inspector')).toBeNull();
    expect(document.activeElement).toBe(opener);
    fixture.destroy();
  });

  it('renders real CPU and RAM without SIM, keeps null unknown, and gives live boundary evidence a persistent error SIM mark', () => {
    const state = fleetFixture();
    state.machines.get('m')!.resources = { cpuPercent: 18, ramPercent: null, simulated: false, asOf: state.asOf! };
    const { fixture, element, text } = render(state);
    fixture.componentRef.setInput('live', true); fixture.detectChanges();
    expect(text()).toContain('CPU 18 % · RAM unknown'); expect(element.querySelector('.sim')).toBeNull();
    fixture.componentRef.setInput('simulation', [{ machineId: 'm', agentId: 'c', sequence: 12 }]); fixture.detectChanges();
    expect(element.querySelector('.sim')?.getAttribute('data-tone')).toBe('error');
    expect(element.querySelector('.sim')?.textContent).toBe('SIM'); expect(text()).toContain('CPU 18 %');
    fixture.componentRef.setInput('live', false); fixture.detectChanges();
    expect(element.querySelector('.sim')).toBeNull();
  });

  it('shows Offline and a ticking live heartbeat/progress age while replay keeps its original time', () => {
    const state = fleetFixture(), now = Date.parse(state.asOf!) + 65000;
    const { fixture, element, text } = render(state, 'm/c');
    fixture.componentRef.setInput('live', true); fixture.componentRef.setInput('now', now);
    fixture.componentRef.setInput('machines', selectViews(state, DEFAULT_FRESHNESS, now).machines); fixture.detectChanges();
    expect(element.querySelector('header app-status-label')?.getAttribute('data-state')).toBe('offline');
    expect(text()).toContain('Last heartbeat 1 min 5 s ago');
    expect(element.querySelector('app-inspector')?.textContent).toContain('Last progress1 min 5 s ago');
    fixture.componentRef.setInput('now', now + 1000); fixture.detectChanges();
    expect(text()).toContain('Last heartbeat 1 min 6 s ago');
    expect(element.querySelector('app-inspector')?.textContent).toContain('Last progress1 min 6 s ago');
    fixture.componentRef.setInput('live', false); fixture.componentRef.setInput('origin', '2026-01-01T00:00:00Z'); fixture.detectChanges();
    expect(text()).toContain('Last heartbeat 0 s ago');
    expect(element.querySelector('app-inspector')?.textContent).toContain('Last progress+00:10.0');
  });

  it('binds ?node= deep links, selection and Replay to here to the shared replay', async () => {
    const source = new ReplaySource(parseScenario(JSON.parse(readFileSync('public/demo/scenario.json', 'utf8'))));
    source.seek(source.total);
    const views = () => selectViews(source.projection());
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'fleet', component: FleetPage }]),
      { provide: DeckState, useValue: { liveSimulation: () => [], freshness: () => DEFAULT_FRESHNESS, now: () => Date.parse(source.projection().asOf!), source: signal(source), seek: (n: number) => source.seekToSequence(n), views } }] });
    const machine = views().machines[0];
    const node = `${machine.id}/${machine.agents[0].id}`;
    const harness = await RouterTestingHarness.create(`/fleet?node=${encodeURIComponent(node)}`);
    expect(harness.routeNativeElement!.querySelector('app-inspector h2')?.textContent).toBe(machine.agents[0].id);
    const replay = harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>('app-inspector button')[1];
    const before = source.cursor(); replay.click(); await harness.fixture.whenStable();
    expect(source.cursor()).toBeLessThanOrEqual(before);
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('app-inspector button')!.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).parseUrl(TestBed.inject(Router).url).queryParams['node']).toBeUndefined();
    source.close();
  });
});
