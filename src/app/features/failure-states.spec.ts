import { readFileSync } from 'node:fs';
import { RelayEvent } from '../core/events/event';
import { TestBed } from '@angular/core/testing';
import { reduceEvent } from '../core/projections/reducer';
import { emptyProjection } from '../core/projections/state';
import { selectViews } from '../shared/ui/view-selectors';
import { Events } from './events/events';
import { ReplayControls } from './replay/replay-controls';
import { ReplaySource } from './replay/replay-source';
import { parseScenario } from './replay/scenario';
import { Tasks } from './tasks/tasks';
import { Fleet } from './fleet/fleet';

const scenario = () => parseScenario(JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')));
function at(sequence: number) {
  const source = new ReplaySource(scenario());
  while (source.cursor() < sequence) source.step();
  return { source, views: selectViews(source.projection()) };
}
function atEvent(predicate: (event: RelayEvent) => boolean) {
  const event = scenario().events.find(predicate);
  if (!event) throw new Error('Missing scenario milestone');
  return at(event.sequence);
}
function advanceTo(source: ReplaySource, predicate: (event: RelayEvent) => boolean) {
  const sequence = scenario().events.find(predicate)!.sequence;
  while (source.cursor() < sequence) source.step();
}
function fleet(views: ReturnType<typeof selectViews>) {
  const fixture = TestBed.createComponent(Fleet);
  fixture.componentRef.setInput('machines', views.machines);
  fixture.componentRef.setInput('controller', views.controller);
  fixture.detectChanges();
  return fixture;
}
function tasks(views: ReturnType<typeof selectViews>) {
  const fixture = TestBed.createComponent(Tasks);
  fixture.componentRef.setInput('tasks', views.tasks);
  fixture.detectChanges();
  return fixture;
}

describe('failure and approval presentation', () => {
  it('distinguishes a QA progress stall with healthy heartbeat from a disconnected worker', () => {
    const { views } = atEvent(e => e.eventId === 'qa-stall-heartbeat');
    const laptop = views.machines.find(m => m.id === 'attic-laptop')!;
    expect(laptop.status).toBe('online');
    expect(laptop.agents.find(a => a.id === 'recipe-tester')?.status).toBe('stalled');
    const fixture = fleet(views);
    expect(fixture.nativeElement.textContent).toContain('Warning: no task progress');
    const disconnected = atEvent(e => e.eventType === 'MachineDisconnected').views;
    fixture.componentRef.setInput('machines', disconnected.machines);
    fixture.detectChanges();
    expect(disconnected.machines.find(m => m.id === 'shelf-mini')?.agents.find(a => a.id === 'recipe-sync')?.status).toBe('offline');
    expect(fixture.nativeElement.textContent).toContain('Offline');
    fixture.destroy();
  });

  it('renders empty Fleet, task, approval and communication states', () => {
    const views = selectViews(emptyProjection());
    const machines = fleet(views);
    const work = tasks(views);
    const feed = TestBed.createComponent(Events);
    feed.componentRef.setInput('events', []);
    feed.detectChanges();
    expect(machines.nativeElement.textContent).toContain('No machines have registered yet');
    expect(work.nativeElement.textContent).toContain('No tasks yet. Tasks appear as the board publishes them.');
    expect(work.nativeElement.querySelector('app-inspector')).toBeNull();
    expect(feed.nativeElement.textContent).toContain('No events replayed yet');
    machines.destroy(); work.destroy(); feed.destroy();
  });

  it('renders a reducer-detected gap with the expected and received sequence', () => {
    const data = scenario();
    let state = reduceEvent(emptyProjection(), data.events[0]);
    state = reduceEvent(state, data.events[2]);
    const fixture = fleet(selectViews(state));
    const alert = fixture.nativeElement.querySelector('[role=alert]');
    expect(alert.textContent).toContain('Gap detected: expected #2, received #3');
    expect(alert.textContent).toContain('incomplete');
    fixture.destroy();
  });

  it('shows expired and replacement ownership in tasks and in the ordered timeline', () => {
    const { views } = atEvent(e => e.eventType === 'TaskStarted' && e.attemptId === 'pan-303-2');
    const fixture = tasks(views);
    fixture.componentRef.setInput('task', 'pan-303'); fixture.detectChanges();
    const old = fixture.nativeElement.querySelector('[data-attempt=pan-303-1]');
    const current = fixture.nativeElement.querySelector('[data-attempt=pan-303-2]');
    expect(old.textContent).toContain('shelf-mini · recipe-sync');
    expect(old.textContent).toContain('historical');
    expect(old.querySelector('app-status-label').textContent).toContain('Expired');
    expect(current.textContent).toContain('den-tower · sync-recovery');
    expect(current.textContent).toContain('current');
    expect(current.querySelector('app-status-label').textContent).toContain('Running');
    expect(views.communications.filter(e => ['TaskLeaseExpired', 'TaskRequeued', 'TaskAssigned'].includes(e.type))
      .filter(e => e.summary.startsWith('pan-303 /')).map(e => e.sequence)).toEqual([45, 61, 62, 63]);
    fixture.destroy();
  });

  it('shows unknown usage and exhausted usage without hiding the finishing lease', () => {
    const { source, views } = atEvent(e => e.eventType === 'WorkerStateChanged' && e.payload.state === 'exhausted');
    const fixture = fleet(views);
    expect(fixture.nativeElement.textContent).toContain('unknown · unknown · missing');
    expect(fixture.nativeElement.textContent).toContain('100 % of window, limit reached');
    expect(fixture.nativeElement.textContent).toContain('New leases stopped: usage exhausted');
    const remaining = scenario().events.slice(source.cursor());
    expect(remaining.some(e => e.eventType === 'TaskAssigned' && e.machineId === 'attic-laptop' && e.agentId === 'import-reviewer')).toBe(false);
    while (source.playback() !== 'ended') source.step();
    expect(selectViews(source.projection()).tasks.find(t => t.id === 'pan-304')?.attempts[0].status).toBe('completed');
    fixture.destroy();
  });

  it('lists approval reason and impact until a labeled simulated resolution is replayed', () => {
    const { source, views } = atEvent(e => e.eventType === 'ApprovalRequested');
    const fixture = tasks(views);
    fixture.componentRef.setInput('task', 'pan-304'); fixture.detectChanges();
    const text = () => fixture.nativeElement.textContent as string;
    expect(text()).toContain('Approve changing the recipe import format');
    expect(text()).toContain('Simulation only');
    expect(text()).toContain('Simulated approval');
    expect(text()).toContain('No external action');
    expect(fixture.nativeElement.querySelector('app-inspector').textContent).toContain('Read-only: Relay has no approval endpoint');
    expect([...fixture.nativeElement.querySelectorAll('app-inspector button')].some((b: Element) => /^(Approve|Reject)$/.test(b.textContent!.trim()))).toBe(false);
    advanceTo(source, e => e.eventType === 'ApprovalResolved');
    fixture.componentRef.setInput('tasks', selectViews(source.projection()).tasks);
    fixture.detectChanges();
    expect(text()).toContain('No pending approvals');
    expect(text()).toMatch(/Simulated approval:\s+approved/);
    fixture.destroy();
  });

  it('renders a closed replay explicitly and disables replay actions', () => {
    const { source } = at(1);
    const fixture = TestBed.createComponent(ReplayControls);
    fixture.componentRef.setInput('source', source);
    source.close(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Replay disconnected');
    const actions = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
      '[data-action=toggle], [data-action=back], [data-action=step], [data-action=reset], [data-speed], [data-stop]')];
    expect(actions.length).toBeGreaterThanOrEqual(7);
    expect(actions.every(b => b.disabled)).toBe(true);
    const slider = fixture.nativeElement.querySelector('[role=slider]') as HTMLElement;
    expect(slider.getAttribute('aria-disabled')).toBe('true');
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
    expect(source.cursor()).toBe(1);
    fixture.destroy();
  });

  it('keeps a complete original-event feed through reset and accepts configurable replay freshness', () => {
    const { source } = atEvent(e => e.eventId === 'qa-stall-heartbeat');
    const custom = selectViews(source.projection(), { heartbeatTimeoutMs: 60000, stallTimeoutMs: 25000, usageStaleMs: 60000 });
    expect(custom.machines.find(m => m.id === 'attic-laptop')?.agents.find(a => a.id === 'recipe-tester')?.status).toBe('busy');
    while (source.playback() !== 'ended') source.step();
    const first = selectViews(source.projection()).communications;
    expect(first.map(e => e.type)).toEqual(scenario().events.map(e => e.eventType));
    expect(first.find(e => e.type === 'ApprovalResolved')?.summary).toContain('Simulated approval: approved');
    source.reset();
    expect(selectViews(source.projection()).communications).toEqual([]);
    while (source.playback() !== 'ended') source.step();
    expect(selectViews(source.projection()).communications).toEqual(first);
  });
});
