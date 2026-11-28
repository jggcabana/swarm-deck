import { readFileSync } from 'node:fs';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DeckState } from '../../app.state';
import { agentKey, emptyProjection } from '../../core/projections/state';
import { selectViews } from '../../shared/ui/view-selectors';
import { ReplaySource } from '../replay/replay-source';
import { parseScenario } from '../replay/scenario';
import { Fleet, FleetPage } from './fleet';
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
    expect(text()).toContain('1 machines · 1 controllers · 1 of 3 slots held');
    const line = element.querySelector('[data-controller=c]')!;
    expect(line.querySelectorAll(':scope > div')).toHaveLength(4);
    expect(line.textContent).toContain('controller · sol');
    expect(line.textContent).toContain('Worker state: online');
    expect(line.querySelectorAll('app-slot-strip .held')).toHaveLength(1);
    expect(line.querySelectorAll('app-slot-strip .free')).toHaveLength(2);
    expect(line.querySelector('.slots a')?.getAttribute('href')).toBe('#/tasks?task=t');
    expect(line.querySelector('.slots a')?.textContent).toBe('DCK-TEST');
    expect(line.querySelector('.slots ul')?.textContent).toContain('sub-1 · sol · DCK-TEST · running');
    expect(line.querySelector('[role=meter]')?.getAttribute('aria-valuenow')).toBe('85');
    expect(line.textContent).toContain('Resets 2026-01-01T01:00:00Z');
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
    expect(css).toMatch(/\[data-offline=true\][^}]*grayscale\(1\)/);
  });

  it('shows the idle-with-work warning and explicit worker/usage conflict', () => {
    const state = fleetFixture();
    const agent = state.agents.get(agentKey('m', 'c'))!;
    agent.load!.activeSubagents = 0;
    agent.workerState = 'exhausted';
    const { text, element } = render(state);
    expect(text()).toContain('Holds 1 leases, 0 sub-agents running');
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
    fixture.componentRef.setInput('events', events); fixture.detectChanges();
    const inspector = element.querySelector('app-inspector')!;
    expect(inspector.textContent).toContain('build');
    expect(inspector.textContent).toContain('Last progress2026-01-01T00:00:10Z');
    expect(inspector.textContent).toContain('pause by synthetic operator');
    expect(inspector.querySelectorAll('button').length).toBe(11);
    expect(inspector.textContent).not.toContain('progress 1Replay');
    const replay = vi.fn(); fixture.componentInstance.replayed.subscribe(replay);
    (inspector.querySelectorAll('button')[1] as HTMLButtonElement).click();
    expect(replay).toHaveBeenCalledWith(12);
    expect([...element.querySelectorAll('button')].some(b => ['Pause', 'Drain', 'Resume'].includes(b.textContent!.trim()))).toBe(false);
    fixture.componentRef.setInput('node', 'm'); fixture.detectChanges();
    expect(text()).toContain('linux');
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

  it('binds ?node= deep links, selection and Replay to here to the shared replay', async () => {
    const source = new ReplaySource(parseScenario(JSON.parse(readFileSync('public/demo/scenario.json', 'utf8'))));
    source.seek(source.total);
    const views = () => selectViews(source.projection());
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'fleet', component: FleetPage }]),
      { provide: DeckState, useValue: { source: signal(source), views } }] });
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
