import { Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { DeckState } from '../../app.state';
import { RelayEvent } from '../../core/events/event';
import { ProjectionState } from '../../core/projections/state';
import { ReplayTime } from '../../shared/ui/data-text';
import { EmptyState } from '../../shared/ui/empty-state';
import { identity, leaseExpiry, shortId } from '../../shared/ui/format';
import { Inspector } from '../../shared/ui/inspector';
import { MachineBullet } from '../../shared/ui/machine-bullet';
import { Meter } from '../../shared/ui/meter';
import { describeStatus, StatusLabel } from '../../shared/ui/status-label';
import { DeckViews } from '../../shared/ui/view-selectors';
import { DEFAULT_TASK_QUERY, selectAttempts, selectTaskGroups, TASK_STATUSES, taskGroup, TaskSort, TaskView } from './tasks-selectors';

@Component({ selector: 'app-tasks', imports: [EmptyState, Inspector, MachineBullet, Meter, StatusLabel, ReplayTime],
  templateUrl: './tasks.html', styleUrl: './tasks.css' })
export class Tasks {
  readonly tasks = input.required<DeckViews['tasks']>();
  readonly machines = input<DeckViews['machines']>([]);
  readonly rejections = input<ProjectionState['rejectedResults']>([]);
  readonly history = input<readonly RelayEvent[]>([]);
  readonly now = input<string | null>(null);
  readonly origin = input<string | null>(null);
  readonly task = input<string | null>(null);
  readonly filter = input('all');
  readonly picked = output<string | null>();
  readonly replayed = output<number>();
  readonly closed = input(false);
  protected readonly query = linkedSignal(() => ({ ...DEFAULT_TASK_QUERY, status: taskGroup(this.filter()) }));
  protected readonly statuses = TASK_STATUSES;
  protected readonly columns: { key: TaskSort; label: string }[] = [
    { key: 'task', label: 'Task' }, { key: 'board', label: 'Board item' }, { key: 'holder', label: 'Lease holder' },
    { key: 'status', label: 'Status' }, { key: 'progress', label: 'Progress' }, { key: 'expiry', label: 'Lease expires' }, { key: 'attempts', label: 'Attempts' },
  ];
  protected readonly grouped = computed(() => selectTaskGroups(this.tasks(), this.machines(), this.query(), this.rejections()));
  protected readonly selected = computed(() => this.tasks().find(t => t.id === this.task()));
  protected readonly attempts = computed(() => this.selected() ? selectAttempts(this.selected()!, this.history()) : []);
  protected readonly unmatched = computed(() => this.rejections().filter(e => e.taskId === this.task() &&
    !this.selected()?.attempts.some(a => a.id === e.attemptId)));
  protected readonly short = shortId;
  protected readonly identity = identity;
  protected ownerName(machine: string, controller: string): string { return machine === controller ? shortId(machine) : `${shortId(machine)} · ${shortId(controller)}`; }
  protected pick(event: MouseEvent, id: string): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); event.stopPropagation(); this.picked.emit(id);
  }
  protected rowPick(event: MouseEvent, id: string): void {
    if (!(event.target as Element).closest('a, button, input')) this.picked.emit(id);
  }
  protected readonly word = describeStatus;
  protected update(patch: Partial<typeof DEFAULT_TASK_QUERY>): void { this.query.update(query => ({ ...query, ...patch })); }
  protected search(event: Event): void { this.update({ search: (event.target as HTMLInputElement).value }); }
  protected approvals(event: Event): void { this.update({ approvals: (event.target as HTMLInputElement).checked }); }
  protected clear(): void { this.query.set({ ...DEFAULT_TASK_QUERY }); }
  protected hasPending(task: TaskView): boolean { return task.approvals.some(a => a.request && !a.resolution); }
  protected taskHref(id: string): string { return `#/tasks?task=${encodeURIComponent(id)}`; }
  protected ownerHref(machine: string, agent: string): string { return `#/fleet?node=${encodeURIComponent(`${machine}/${agent}`)}`; }
  protected detail(event: RelayEvent): string {
    if (event.eventType === 'ResultRejected') return `Result rejected (${event.payload.code}): ${event.payload.summary}`;
    const payload = event.payload;
    return 'summary' in payload ? payload.summary : 'reason' in payload && payload.reason ? payload.reason
      : event.eventType.replace(/([a-z])([A-Z])/g, '$1 $2');
  }
  protected sort(key: TaskSort): void { this.update({ sort: key, descending: this.query().sort === key && !this.query().descending }); }
  protected expiry(at: string): string { return leaseExpiry(at, this.now()); }
  protected soon(at: string): boolean { const ms = Date.parse(at) - Date.parse(this.now() ?? ''); return ms >= 0 && ms < 30000; }
  protected dependency(id: string): string | null { return this.tasks().find(t => t.id === id)?.status ?? null; }
}

@Component({ selector: 'app-task-board-page', imports: [Tasks],
  template: `<app-tasks [tasks]="deck.views().tasks" [machines]="deck.views().machines" [now]="deck.source()?.projection()?.asOf ?? null"
    [origin]="deck.source()?.origin ?? null" [task]="params()?.get('task') ?? null" [filter]="params()?.get('status') ?? 'all'"
    [rejections]="deck.source()?.projection()?.rejectedResults ?? []"
    [history]="deck.source()?.projection()?.timeline ?? []"
    [closed]="deck.source()?.connection() === 'closed'" (picked)="select($event)" (replayed)="deck.source()?.seek($event)" />` })
export class TaskBoardPage {
  protected readonly deck = inject(DeckState);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly params = toSignal(this.route.queryParamMap);
  protected select(task: string | null): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { task }, queryParamsHandling: 'merge', scroll: 'manual' });
  }
}
