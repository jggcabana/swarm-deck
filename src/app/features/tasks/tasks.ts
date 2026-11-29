import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ArrivalFlash } from '../../shared/ui/arrival-flash';
import { arrivalKeys, QUIET_FRAME } from '../../shared/ui/event-motion';
import { DeckState } from '../../app.state';
import { RelayEvent } from '../../core/events/event';
import { ProjectionState } from '../../core/projections/state';
import { ReplayTime } from '../../shared/ui/data-text';
import { EmptyState } from '../../shared/ui/empty-state';
import { eventWord } from '../../shared/ui/event-words';
import { identity, leaseExpiry, relativeTime, replayOffset, shortId } from '../../shared/ui/format';
import { Inspector } from '../../shared/ui/inspector';
import { MachineBullet } from '../../shared/ui/machine-bullet';
import { ReplayAddress } from '../../shared/ui/replay-address';
import { Meter } from '../../shared/ui/meter';
import { describeStatus, StatusLabel } from '../../shared/ui/status-label';
import { DeckViews } from '../../shared/ui/view-selectors';
import { DEFAULT_TASK_QUERY, selectAttempts, selectTaskGroups, selectTaskRows, taskGroup, TaskSort, TaskView } from './tasks-selectors';

@Component({ selector: 'app-tasks', imports: [ArrivalFlash, EmptyState, Inspector, MachineBullet, Meter, ReplayAddress, StatusLabel, ReplayTime],
  templateUrl: './tasks.html', styleUrl: './tasks.css' })
export class Tasks {
  private readonly motionDeck = inject(DeckState, { optional: true });
  protected readonly arrivals = arrivalKeys(() => this.grouped().groups.filter(group => group.name === 'Needs attention').flatMap(group => group.rows.map(row => row.id)), () => this.motionDeck?.motion?.frame() ?? QUIET_FRAME);
  readonly tasks = input.required<DeckViews['tasks']>();
  readonly machines = input<DeckViews['machines']>([]);
  readonly rejections = input<ProjectionState['rejectedResults']>([]);
  readonly history = input<readonly RelayEvent[]>([]);
  readonly now = input<string | number | null>(null);
  readonly live = input(false);
  protected readonly age = relativeTime;
  readonly origin = input<string | null>(null);
  readonly task = input<string | null>(null);
  readonly filter = input('all');
  readonly picked = output<string | null>();
  readonly replayed = output<number>();
  readonly closed = input(false);
  protected readonly query = linkedSignal(() => ({ ...DEFAULT_TASK_QUERY, status: taskGroup(this.filter()) }));
  protected readonly columns: { key: TaskSort; label: string }[] = [
    { key: 'task', label: 'Task' }, { key: 'board', label: 'Board item' }, { key: 'holder', label: 'Lease holder' },
    { key: 'status', label: 'Status' }, { key: 'progress', label: 'Progress' }, { key: 'expiry', label: 'Lease expires' }, { key: 'attempts', label: 'Attempts' },
  ];
  protected readonly grouped = computed(() => selectTaskGroups(this.tasks(), this.machines(), this.query(), this.rejections()));
  protected readonly selected = computed(() => this.tasks().find(t => t.id === this.task()));
  protected readonly attempts = computed(() => this.selected() ? selectAttempts(this.selected()!, this.history()) : []);
  protected readonly unmatched = computed(() => this.rejections().filter(e => e.taskId === this.task() &&
    !this.selected()?.attempts.some(a => a.id === e.attemptId)));
  protected readonly hasApprovals = computed(() => this.tasks().some(task => task.approvals.length > 0));
  protected readonly short = shortId;
  protected readonly word = eventWord;
  private readonly rowsById = computed(() => new Map(selectTaskRows(this.tasks(), this.machines(), this.rejections()).map(row => [row.id, row])));
  protected holderRow(id: string) { return this.rowsById().get(id) ?? null; }
  /** The inspector's explicit, ordered fields; opaque IDs are shortened with the full ID in the title. */
  protected fields(work: TaskView): { label: string; value: string; title?: string }[] {
    const row = this.holderRow(work.id), holder = row?.holder;
    return [
      { label: 'Task ID', value: shortId(work.id), ...(shortId(work.id) !== work.id ? { title: work.id } : {}) },
      ...(work.boardRef && work.boardRef.toLowerCase() !== work.id.toLowerCase() ? [{ label: 'Board item', value: work.boardRef }] : []),
      { label: 'Status', value: describeStatus(work.status).word },
      { label: 'Summary', value: work.summary ?? 'No summary recorded.' },
      ...(work.reason ? [{ label: 'Reason', value: work.reason }] : []),
      { label: 'Progress', value: work.status === 'queued' ? 'Not started' : work.progressPercent == null ? 'unknown' : `${work.progressPercent} %` },
      { label: 'Lease holder', value: holder ? `${identity(holder.machineId, holder.agentId)} · ${describeStatus(row?.effective?.state).word}` : row?.unheld ?? 'No lease',
        ...(holder ? { title: identity(holder.machineId, holder.agentId) } : {}) },
      ...(holder ? [{ label: 'Lease expires', value: this.expiry(holder.expiresAt) }] : []),
      ...(work.deadline ? [{ label: 'Deadline', value: this.live() ? relativeTime(work.deadline, this.now()) : replayOffset(work.deadline, this.origin()) }] : []),
      { label: 'Fence', value: 'not carried by the v0.1 event stream' },
    ];
  }
  protected readonly identity = identity;
  protected ownerName(machine: string, controller: string): string { return machine === controller ? shortId(machine) : `${shortId(machine)} · ${shortId(controller)}`; }
  /** The control that opened the inspector, captured on its click so focus returns there. */
  protected readonly opener = signal<HTMLElement | null>(null);
  protected pick(event: MouseEvent, id: string): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); event.stopPropagation();
    this.opener.set(event.currentTarget as HTMLElement); this.picked.emit(id);
  }
  /** A row click returns focus to the row's own title link. */
  protected rowPick(event: MouseEvent, id: string): void {
    if ((event.target as Element).closest('a, button, input')) return;
    this.opener.set((event.currentTarget as HTMLElement).querySelector<HTMLElement>('.task-title'));
    this.picked.emit(id);
  }
  protected update(patch: Partial<typeof DEFAULT_TASK_QUERY>): void { this.query.update(query => ({ ...query, ...patch })); }
  protected search(event: Event): void { this.update({ search: (event.target as HTMLInputElement).value }); }
  protected approvals(event: Event): void { this.update({ approvals: (event.target as HTMLInputElement).checked }); }
  protected clear(): void { this.query.set({ ...DEFAULT_TASK_QUERY }); }
  protected hasPending(task: TaskView): boolean { return task.approvals.some(a => a.request && !a.resolution); }
  protected taskHref(id: string): string { return `#/tasks?task=${encodeURIComponent(id)}`; }
  protected ownerHref(machine: string, agent: string): string { return `#/fleet?node=${encodeURIComponent(`${machine}/${agent}`)}`; }
  /** The event's own words after its humanised type; empty when the type says it all. */
  protected detail(event: RelayEvent): string {
    if (event.eventType === 'ResultRejected') return `(${event.payload.code}) ${event.payload.summary}`;
    const payload = event.payload;
    return 'summary' in payload ? payload.summary : 'reason' in payload && payload.reason ? payload.reason : '';
  }
  protected sort(key: TaskSort): void { this.update({ sort: key, descending: this.query().sort === key && !this.query().descending }); }
  protected expiry(at: string): string { return leaseExpiry(at, this.now()); }
  protected soon(at: string): boolean { const now = this.now(); const ms = Date.parse(at) - (typeof now === 'number' ? now : Date.parse(now ?? '')); return ms >= 0 && ms < 30000; }
  protected dependency(id: string): string | null { return this.tasks().find(t => t.id === id)?.status ?? null; }
}

@Component({ selector: 'app-task-board-page', imports: [Tasks],
  template: `<app-tasks [tasks]="deck.views().tasks" [machines]="deck.views().machines" [now]="deck.now()" [live]="deck.source()?.kind === 'live'"
    [origin]="deck.source()?.origin ?? null" [task]="params()?.get('task') ?? null" [filter]="params()?.get('status') ?? 'all'"
    [rejections]="deck.source()?.projection()?.rejectedResults ?? []"
    [history]="deck.source()?.projection()?.timeline ?? []"
    [closed]="deck.source()?.connection() === 'closed'" (picked)="select($event)" (replayed)="deck.seek($event)" />` })
export class TaskBoardPage {
  protected readonly deck = inject(DeckState);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly params = toSignal(this.route.queryParamMap);
  protected select(task: string | null): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { task }, queryParamsHandling: 'merge', scroll: 'manual' });
  }
}
