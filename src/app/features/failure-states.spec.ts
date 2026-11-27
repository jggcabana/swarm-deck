import { readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import { reduceEvent } from '../core/projections/reducer';
import { emptyProjection } from '../core/projections/state';
import { selectViews } from '../shared/ui/view-selectors';
import { Communications } from './communications/communications';
import { ReplayControls } from './replay/replay-controls';
import { ReplaySource } from './replay/replay-source';
import { parseScenario } from './replay/scenario';
import { Tasks } from './tasks/tasks';
import { Topology } from './topology/topology';

const scenario = () => parseScenario(JSON.parse(readFileSync('public/demo/scenario.json', 'utf8')));
function at(sequence: number) {
  const source = new ReplaySource(scenario());
  while (source.cursor() < sequence) source.step();
  return { source, views: selectViews(source.projection()) };
}
function topology(views: ReturnType<typeof selectViews>) {
  const fixture = TestBed.createComponent(Topology);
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
  it('distinguishes lack of progress from a healthy heartbeat, then shows disconnect as offline', () => {
    const { source, views } = at(11);
    expect(views.machines[0].status).toBe('online');
    expect(views.machines[0].agents[0].status).toBe('stalled');
    const fixture = topology(views);
    expect(fixture.nativeElement.textContent).toContain('Warning: no task progress');
    source.step(); source.step();
    const disconnected = selectViews(source.projection());
    fixture.componentRef.setInput('machines', disconnected.machines);
    fixture.detectChanges();
    expect(disconnected.machines[0].agents[0].status).toBe('offline');
    expect(fixture.nativeElement.textContent).toContain('offline');
    fixture.destroy();
  });

  it('renders empty topology, task, approval and communication states', () => {
    const views = selectViews(emptyProjection());
    const machines = topology(views);
    const work = tasks(views);
    const feed = TestBed.createComponent(Communications);
    feed.componentRef.setInput('machines', views.machines);
    feed.componentRef.setInput('events', views.communications);
    feed.detectChanges();
    expect(machines.nativeElement.textContent).toContain('No machines registered');
    expect(work.nativeElement.textContent).toContain('No tasks replayed');
    expect(work.nativeElement.textContent).toContain('No pending approvals');
    expect(feed.nativeElement.textContent).toContain('No communications match');
    machines.destroy(); work.destroy(); feed.destroy();
  });

  it('renders a reducer-detected gap with the expected and received sequence', () => {
    const data = scenario();
    let state = reduceEvent(emptyProjection(), data.events[0]);
    state = reduceEvent(state, data.events[2]);
    const fixture = topology(selectViews(state));
    const alert = fixture.nativeElement.querySelector('[role=alert]');
    expect(alert.textContent).toContain('Gap detected: expected #2, received #3');
    expect(alert.textContent).toContain('incomplete');
    fixture.destroy();
  });

  it('shows expired and replacement ownership in tasks and in the ordered timeline', () => {
    const { views } = at(19);
    const fixture = tasks(views);
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')];
    expect(rows[0].textContent).toContain('alpha / worker');
    expect(rows[0].textContent).toContain('expired / historical');
    expect(rows[1].textContent).toContain('beta / worker');
    expect(rows[1].textContent).toContain('running / current');
    expect(views.communications.filter(e => ['TaskLeaseExpired', 'TaskRequeued', 'TaskAssigned'].includes(e.type))
      .map(e => e.sequence)).toEqual([8, 15, 16, 18]);
    fixture.destroy();
  });

  it('shows unknown usage and exhausted usage without hiding the finishing lease', () => {
    const { source, views } = at(22);
    const fixture = topology(views);
    expect(fixture.nativeElement.textContent).toContain('Usage: unknown / unknown');
    expect(fixture.nativeElement.textContent).toContain('Usage: exhausted / 100%');
    expect(fixture.nativeElement.textContent).toContain('New leases: stopped: usage exhausted');
    const remaining = scenario().events.slice(source.cursor());
    expect(remaining.some(e => e.eventType === 'TaskAssigned' && e.machineId === 'beta')).toBe(false);
    while (source.playback() !== 'ended') source.step();
    expect(selectViews(source.projection()).tasks[0].attempts[1].status).toBe('completed');
    fixture.destroy();
  });

  it('lists approval reason and impact until a labeled simulated resolution is replayed', () => {
    const { source, views } = at(23);
    const fixture = tasks(views);
    const text = () => fixture.nativeElement.textContent as string;
    expect(text()).toContain('Approve synthetic result');
    expect(text()).toContain('Simulation only');
    expect(text()).toContain('Simulated approval');
    expect(text()).toContain('No external action');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    source.step(); source.step();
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
    expect([...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
      .filter(b => ['Play', 'Step', 'Reset'].includes(b.textContent!.trim())).every(b => b.disabled)).toBe(true);
    fixture.destroy();
  });

  it('keeps a complete original-event feed through reset and accepts configurable replay freshness', () => {
    const { source } = at(11);
    const custom = selectViews(source.projection(), { heartbeatTimeoutMs: 60000, stallTimeoutMs: 25000, usageStaleMs: 60000 });
    expect(custom.machines[0].agents[0].status).toBe('busy');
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
