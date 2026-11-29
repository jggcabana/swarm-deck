import { readFileSync } from 'node:fs';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DeckState } from '../../app.state';
import { RelayEvent } from '../../core/events/event';
import { selectViews } from '../../shared/ui/view-selectors';
import { ReplaySource } from '../replay/replay-source';
import { parseScenario } from '../replay/scenario';
import { TaskBoardPage, Tasks } from './tasks';

function sourceAt(cursor = 105) {
  const source = new ReplaySource(parseScenario(JSON.parse(readFileSync('public/demo/scenario.json', 'utf8'))));
  source.seek(cursor); return source;
}
function render(cursor = 105, selected: string | null = null) {
  const source = sourceAt(cursor), views = selectViews(source.projection());
  const fixture = TestBed.createComponent(Tasks);
  for (const [key, value] of Object.entries({ tasks: views.tasks, machines: views.machines, now: source.projection().asOf,
    origin: source.origin, task: selected })) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const q = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  return { fixture, host, q, source, views };
}

describe('Tasks board', () => {
  it('renders one grouped row per task, sortable headers, counted chips, unknown progress and relative expiry', () => {
    const { host, q, fixture, views } = render(56);
    expect(host.querySelectorAll('[data-task]')).toHaveLength(views.tasks.length);
    expect(host.querySelectorAll('thead button')).toHaveLength(7);
    // The holder cell keeps one status label; the warning sentence lives in the inspector.
    expect(q('[data-task=pan-303]').textContent).not.toContain('Warning: lease holder');
    expect(q('[data-task=pan-303] .holder + app-status-label').getAttribute('data-state')).toBe('offline');
    expect(q('[data-task=pan-303] app-status-label[data-state=running]')).not.toBeNull();
    expect(q('[data-task=pan-303]').textContent).toMatch(/expires in|expired/);
    // Urgency is a word as well as a colour: 6 s left is soon, 40 s is not.
    expect(q('[data-task=pan-303] [data-soon]').textContent).toBe('soon');
    expect(host.querySelector('[data-task=pan-304] [data-soon]')).toBeNull();
    // No approval exists yet, so the Approvals switch is hidden.
    expect(host.querySelector('[role=switch]')).toBeNull();
    fixture.componentRef.setInput('task', 'pan-303'); fixture.detectChanges();
    expect(q('[data-holder-warning]').textContent).toBe('Warning: lease holder is offline.');
    fixture.componentRef.setInput('task', null); fixture.detectChanges();
    expect(host.textContent).not.toContain('2026-01-01T');
    expect(q('[aria-label="Task status"]').textContent).toContain('In progress ');
    const sort = q<HTMLButtonElement>('thead button'); sort.click(); fixture.detectChanges();
    expect(sort.closest('th')?.getAttribute('aria-sort')).toBe('descending');
    expect(q('[data-task=pan-305]').textContent).toContain('Not started');
    expect(q('[data-task=pan-305]').textContent).toContain('No lease');
    expect(host.querySelectorAll('[aria-label="Task status"] button').length).toBeLessThanOrEqual(6);
  });

  it('teaches event zero, shows the unmatched query, clears filters and switches to pending approvals', () => {
    const empty = render(0); expect(empty.host.textContent).toContain('No tasks yet.'); empty.fixture.destroy();
    const { q, host, fixture } = render(59);
    const search = q<HTMLInputElement>('input[type=search]'); search.value = 'unmatched'; search.dispatchEvent(new Event('input')); fixture.detectChanges();
    expect(q('app-empty-state').textContent).toContain('unmatched');
    q<HTMLButtonElement>('app-empty-state button').click(); fixture.detectChanges();
    expect(host.querySelectorAll('[data-task]').length).toBeGreaterThan(0);
    const toggle = q<HTMLInputElement>('[role=switch]'); toggle.checked = true; toggle.dispatchEvent(new Event('change')); fixture.detectChanges();
    expect([...host.querySelectorAll('[data-task]')].map(row => row.getAttribute('data-task'))).toEqual(['pan-304']);
  });

  it('inspects dependencies, capabilities, read-only approvals, route history, late results and verification legs', () => {
    const { q, host, fixture, views } = render(105, 'pan-303');
    const original = views.tasks.find(t => t.id === 'pan-303')!;
    const lateResult = { ...original.attempts[0].events[0], sequence: 106, eventId: 'late-result', eventType: 'ResultRejected',
      payload: { code: 'stale-attempt', summary: 'Late synthetic result' } } as RelayEvent;
    const work = { ...original, attempts: original.attempts.map((attempt, index) => index === 0
      ? { ...attempt, events: [...attempt.events, lateResult] } : attempt) };
    expect(lateResult.attemptId).toBe('pan-303-1');
    expect(lateResult.taskId).toBe('pan-303');
    fixture.componentRef.setInput('tasks', views.tasks.map(task => task.id === work.id ? work : task)); fixture.detectChanges();
    expect([...host.querySelectorAll('app-inspector .fields dt')].map(dt => dt.textContent)).toEqual(['Task ID', 'Status',
      'Summary', 'Progress', 'Lease holder', 'Fence']);
    expect(q('app-inspector').textContent).toContain('Fencenot carried by the v0.1 event stream');
    expect(q('app-inspector').textContent!.split('Fence')).toHaveLength(2);
    expect(q('app-inspector').textContent).not.toContain('No pending approvals.');
    expect(q('app-inspector .event app-replay-address button').getAttribute('aria-label')).toMatch(/^Replay to event \d+$/);
    expect(q('app-inspector').textContent).not.toMatch(/Task[A-Z]/);
    expect(q('app-inspector').textContent).toContain('Read-only: Relay has no approval endpoint');
    expect(q('[data-attempt=pan-303-1]').classList.contains('retired')).toBe(true);
    expect(q('[data-attempt=pan-303-2]').getAttribute('data-current')).toBe('true');
    expect(q('[data-task=pan-303]').textContent).toContain('2 attempts');
    expect(q('[data-task=pan-303]').textContent).toContain('1 late result rejected');
    expect(q('[data-attempt=pan-303-1] [data-late=true]').textContent).toContain('Late telemetry: no authority');
    expect(q('[data-attempt=pan-303-1] [data-late=true]').textContent).toContain('stale-attempt');
    expect(q('[data-attempt=pan-303-2]').textContent).toContain('test suite (simulated)');
    fixture.componentRef.setInput('rejections', [{ ...work.attempts[0].events.at(-1), eventId: 'unknown-result', attemptId: 'missing' }]); fixture.detectChanges();
    expect(q('[data-unmatched=missing]').textContent).toContain('not recorded. Late telemetry: no authority.');
    expect(q('[data-task=pan-303]').textContent).toContain('2 late results rejected');
    fixture.componentRef.setInput('task', 'pan-305'); fixture.detectChanges();
    expect(q('app-inspector h3').textContent).toBe('Dependencies');
    expect(q('app-inspector a[href*="task=pan-303"]')).not.toBeNull();
    expect(q('app-inspector a[href*="task=pan-303"]').classList.contains('done')).toBe(true);
    expect(q('app-inspector').textContent).toContain('Required capabilities');
    expect(host.querySelector('app-inspector')).not.toBeNull();
  });

  it('keeps zero progress distinct from unknown and names an expired unheld lease as requeued', () => {
    const { q, fixture, views } = render(62);
    const work = views.tasks.find(t => t.id === 'pan-303')!; work.progressPercent = 0;
    fixture.componentRef.setInput('tasks', [...views.tasks]); fixture.componentRef.setInput('task', 'pan-303'); fixture.detectChanges();
    expect(q('[data-task=pan-303]').textContent).toContain('None (requeued)');
    expect(q('[data-task=pan-303]').textContent).toContain('Not started');
    work.status = 'running'; fixture.componentRef.setInput('tasks', [...views.tasks]); fixture.detectChanges();
    expect(q('[data-task=pan-303] [role=meter]').getAttribute('aria-valuenow')).toBe('0');
    expect(q('[data-task=pan-303] .data').getAttribute('title')).toBe('pan-303');
    expect([...q('app-inspector').querySelectorAll('dt')].map(dt => dt.textContent)).toContain('Reason');
    const picked = vi.fn(); fixture.componentInstance.picked.subscribe(picked); q('[data-task=pan-303]').click(); expect(picked).toHaveBeenCalledWith('pan-303');
  });

  it('restores the opener on Escape and emits canonical replay sequences', async () => {
    const { fixture, host, q } = render(); document.body.append(host);
    fixture.componentInstance.picked.subscribe(task => fixture.componentRef.setInput('task', task));
    const opener = q<HTMLAnchorElement>('[data-task=pan-303] .task-title'); opener.focus(); opener.click(); await fixture.whenStable();
    const replay = vi.fn(); fixture.componentInstance.replayed.subscribe(replay);
    q<HTMLButtonElement>('.event button').click(); expect(replay).toHaveBeenCalledWith(45);
    q('aside').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await fixture.whenStable();
    expect(host.querySelector('app-inspector')).toBeNull(); expect(document.activeElement).toBe(opener);
  });

  it('ticks live lease expiry, urgency and inspector ages while retaining replay formatting', () => {
    const { fixture, host, q, source } = render(56, 'pan-303');
    const now = Date.parse(source.projection().asOf!) + 65000;
    fixture.componentRef.setInput('live', true); fixture.componentRef.setInput('now', now); fixture.detectChanges();
    expect(q('[data-task=pan-303] .expiry').textContent).toContain('expired 59 s ago');
    expect(host.querySelector('[data-task=pan-303] [data-soon]')).toBeNull();
    expect(q('app-inspector .fields').textContent).toContain('Lease expiresexpired 59 s ago');
    expect(q('.attempt').textContent).toMatch(/Acquired .* ago/);
    fixture.componentRef.setInput('now', now + 1000); fixture.detectChanges();
    expect(q('[data-task=pan-303] .expiry').textContent).toContain('expired 1 min ago');
    fixture.componentRef.setInput('live', false); fixture.componentRef.setInput('now', source.projection().asOf); fixture.detectChanges();
    expect(q('[data-task=pan-303] .expiry').textContent).toContain('expires in 6 s');
    expect(host.querySelector('app-replay-time')).not.toBeNull();
    source.close();
  });

  it('binds ?task= and Replay to here through the page adapter and removes selection on Close', async () => {
    const source = sourceAt();
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'tasks', component: TaskBoardPage }]),
      { provide: DeckState, useValue: { now: () => Date.parse(source.projection().asOf!), source: signal(source), seek: (n: number) => source.seekToSequence(n), views: () => selectViews(source.projection()) } }] });
    const harness = await RouterTestingHarness.create('/tasks?task=pan-303');
    const inspector = () => harness.routeNativeElement!.querySelector('app-inspector')!;
    expect(inspector()).not.toBeNull();
    inspector().querySelector<HTMLButtonElement>('.event button')!.click(); await harness.fixture.whenStable();
    expect(source.cursor()).toBe(45);
    inspector().querySelector<HTMLButtonElement>('header button')!.click(); await harness.fixture.whenStable();
    expect(TestBed.inject(Router).parseUrl(TestBed.inject(Router).url).queryParams['task']).toBeUndefined();
    source.close();
  });
});
