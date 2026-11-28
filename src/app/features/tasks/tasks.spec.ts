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
    expect(q('[data-task=delivery]').textContent).toContain('Warning: lease holder is offline.');
    expect(q('[data-task=delivery] app-status-label[data-state=running]')).not.toBeNull();
    expect(q('[data-task=delivery]').textContent).toMatch(/expires in|expired/);
    expect(host.textContent).not.toContain('2026-01-01T');
    expect(q('[aria-label="Task status"]').textContent).toContain('In progress ');
    const sort = q<HTMLButtonElement>('thead button'); sort.click(); fixture.detectChanges();
    expect(sort.closest('th')?.getAttribute('aria-sort')).toBe('descending');
    expect(q('[data-task=qa]').textContent).toContain('Not started');
    expect(q('[data-task=qa]').textContent).toContain('No lease');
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
    expect([...host.querySelectorAll('[data-task]')].map(row => row.getAttribute('data-task'))).toEqual(['review']);
  });

  it('inspects dependencies, capabilities, read-only approvals, route history, late results and verification legs', () => {
    const { q, host, fixture, views } = render(105, 'delivery');
    const work = views.tasks.find(t => t.id === 'delivery')!;
    work.attempts[0].events.push({ ...work.attempts[0].events[0], sequence: 106, eventId: 'late-result', eventType: 'ResultRejected',
      payload: { code: 'stale-attempt', summary: 'Late synthetic result' } } as RelayEvent);
    fixture.componentRef.setInput('tasks', [...views.tasks]); fixture.detectChanges();
    expect(q('app-inspector').textContent).toContain('Fence: not carried by the v0.1 event stream');
    expect(q('app-inspector').textContent!.split('Fence:')).toHaveLength(2);
    expect(q('app-inspector').textContent).toContain('Read-only: Relay has no approval endpoint');
    expect(q('[data-attempt=delivery-1]').classList.contains('retired')).toBe(true);
    expect(q('[data-attempt=delivery-2]').getAttribute('data-current')).toBe('true');
    expect(q('[data-task=delivery]').textContent).toContain('2 attempts');
    expect(q('[data-task=delivery]').textContent).toContain('1 late result rejected');
    expect(q('[data-attempt=delivery-1] [data-late=true]').textContent).toContain('Late telemetry: no authority');
    expect(q('[data-attempt=delivery-1] [data-late=true]').textContent).toContain('stale-attempt');
    expect(q('[data-attempt=delivery-2]').textContent).toContain('synthetic delivery verification');
    fixture.componentRef.setInput('rejections', [{ ...work.attempts[0].events.at(-1), eventId: 'unknown-result', attemptId: 'missing' }]); fixture.detectChanges();
    expect(q('[data-unmatched=missing]').textContent).toContain('not recorded. Late telemetry: no authority.');
    expect(q('[data-task=delivery]').textContent).toContain('2 late results rejected');
    fixture.componentRef.setInput('task', 'qa'); fixture.detectChanges();
    expect(q('app-inspector h3').textContent).toBe('Dependencies');
    expect(q('app-inspector a[href*="task=delivery"]')).not.toBeNull();
    expect(q('app-inspector a[href*="task=delivery"]').classList.contains('done')).toBe(true);
    expect(q('app-inspector').textContent).toContain('Required capabilities');
    expect(host.querySelector('app-inspector')).not.toBeNull();
  });

  it('keeps zero progress distinct from unknown and names an expired unheld lease as requeued', () => {
    const { q, fixture, views } = render(62);
    const work = views.tasks.find(t => t.id === 'delivery')!; work.progressPercent = 0;
    fixture.componentRef.setInput('tasks', [...views.tasks]); fixture.componentRef.setInput('task', 'delivery'); fixture.detectChanges();
    expect(q('[data-task=delivery]').textContent).toContain('None (requeued)');
    expect(q('[data-task=delivery]').textContent).toContain('Not started');
    work.status = 'running'; fixture.componentRef.setInput('tasks', [...views.tasks]); fixture.detectChanges();
    expect(q('[data-task=delivery] [role=meter]').getAttribute('aria-valuenow')).toBe('0');
    expect(q('[data-task=delivery] .data').getAttribute('title')).toBe('delivery');
    expect(q('app-inspector').textContent).toContain('Reason:');
    const picked = vi.fn(); fixture.componentInstance.picked.subscribe(picked); q('[data-task=delivery]').click(); expect(picked).toHaveBeenCalledWith('delivery');
  });

  it('restores the opener on Escape and emits canonical replay sequences', async () => {
    const { fixture, host, q } = render(); document.body.append(host);
    fixture.componentInstance.picked.subscribe(task => fixture.componentRef.setInput('task', task));
    const opener = q<HTMLAnchorElement>('[data-task=delivery] .task-title'); opener.focus(); opener.click(); await fixture.whenStable();
    const replay = vi.fn(); fixture.componentInstance.replayed.subscribe(replay);
    q<HTMLButtonElement>('.event button').click(); expect(replay).toHaveBeenCalledWith(45);
    q('aside').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await fixture.whenStable();
    expect(host.querySelector('app-inspector')).toBeNull(); expect(document.activeElement).toBe(opener);
  });

  it('binds ?task= and Replay to here through the page adapter and removes selection on Close', async () => {
    const source = sourceAt();
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'tasks', component: TaskBoardPage }]),
      { provide: DeckState, useValue: { source: signal(source), views: () => selectViews(source.projection()) } }] });
    const harness = await RouterTestingHarness.create('/tasks?task=delivery');
    const inspector = () => harness.routeNativeElement!.querySelector('app-inspector')!;
    expect(inspector()).not.toBeNull();
    inspector().querySelector<HTMLButtonElement>('.event button')!.click(); await harness.fixture.whenStable();
    expect(source.cursor()).toBe(45);
    inspector().querySelector<HTMLButtonElement>('header button')!.click(); await harness.fixture.whenStable();
    expect(TestBed.inject(Router).parseUrl(TestBed.inject(Router).url).queryParams['task']).toBeUndefined();
    source.close();
  });
});
