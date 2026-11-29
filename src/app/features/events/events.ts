import { afterEveryRender, Component, computed, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { ArrivalFlash } from '../../shared/ui/arrival-flash';
import { arrivalKeys, QUIET_FRAME } from '../../shared/ui/event-motion';
import { DeckState } from '../../app.state';
import { RelayEvent } from '../../core/events/event';
import { EmptyState } from '../../shared/ui/empty-state';
import { replayOffset } from '../../shared/ui/format';
import { Icon } from '../../shared/ui/icon';
import { ReplayAddress } from '../../shared/ui/replay-address';
import { EVENT_GROUPS, EVENT_WORDS, describeEvent, entityHref, eventGroup, eventSeverity, eventWindow, filterEvents, isTelemetry, payloadFields } from './events-selectors';

@Component({
  selector: 'app-events', imports: [ArrivalFlash, EmptyState, Icon, ReplayAddress], styleUrl: './events.css',
  template: `
    <h2>Events</h2>
    <button class="button filters-toggle" aria-controls="event-filters" [attr.aria-expanded]="filtersOpen()" (click)="filtersOpen.set(!filtersOpen())">Filters{{ active().length ? ' (' + active().length + ' active)' : '' }}</button>
    <div id="event-filters" class="filters" [class.open]="filtersOpen()">
      <label>Type <select #typeFilter [value]="type()" (change)="type.set(typeFilter.value)">
        <option value="">All events</option>
        @for (group of groups; track group) { <optgroup [label]="group">
          <option [value]="group">All {{ group }}</option>
          @for (item of typesIn(group); track item[0]) { <option [value]="item[0]">{{ item[1] }}</option> }
        </optgroup> }
      </select></label>
      <label>Machine <select #machineFilter [value]="machine()" (change)="machine.set(machineFilter.value); agent.set('')">
        <option value="">All machines</option>@for (id of machineIds(); track id) { <option [value]="id">{{ id }}</option> }
      </select></label>
      <label>Controller <select #agentFilter [value]="agent()" (change)="agent.set(agentFilter.value)">
        <option value="">All controllers</option>@for (id of agentIds(); track id) { <option [value]="id">{{ id }}</option> }
      </select></label>
      <label>Task search <input #search type="search" [value]="task()" (input)="task.set(search.value)" /></label>
      <label><input #followInput type="checkbox" [checked]="follow()" (change)="follow.set(followInput.checked)" /> {{ live() ? 'Follow events' : 'Follow replay' }}</label>
      <label><input #telemetry type="checkbox" [checked]="showTelemetry()" (change)="showTelemetry.set(telemetry.checked)" /> Show heartbeats and usage ({{ telemetryCount() }}{{ showTelemetry() ? ' shown' : ' hidden' }})</label>
      @if (active().length) { <span data-active>{{ active().length }} active {{ active().length === 1 ? 'filter' : 'filters' }}</span>
        <button class="button" data-clear (click)="clear()">Clear</button> } @else { <span data-active>No filters</span> }
    </div>
    <p class="num">{{ window().start }}–{{ window().end }} of {{ filtered().length }} events · {{ live() ? 'Latest event' : 'Replay cursor' }} #{{ cursor() }}</p>
    @if (window().pages > 1) {
      <nav aria-label="Event windows"><button class="button" (click)="move(-1)" [disabled]="window().page === 0">Previous 100</button>
        <span>Window {{ window().page + 1 }} of {{ window().pages }}</span>
        <button class="button" (click)="move(1)" [disabled]="window().page === window().pages - 1">Next 100</button></nav>
    }
    <div #timeline class="timeline" tabindex="0" role="region" aria-label="Event log">
      <table><caption class="visually-hidden">Events in sequence order</caption>
        <thead><tr><th scope="col">Sequence</th><th scope="col">{{ live() ? 'Elapsed time' : 'Replay time' }}</th><th scope="col">Type</th><th scope="col">Machine</th><th scope="col">Controller</th><th scope="col">Task</th><th scope="col">Summary</th></tr></thead>
        <tbody>@for (event of window().rows; track event.eventId) {
          <tr [appArrival]="arrivals().get(event.eventId)" [attr.data-sequence]="event.sequence" [attr.data-severity]="severity(event.eventType)" [attr.aria-current]="event.sequence === cursor() ? 'step' : null" (click)="expandRow($event, event.eventId)">
            <td class="data seq"><app-replay-address [sequence]="event.sequence" (replay)="replayed.emit($event)" /></td>
            <td class="data when"><time [title]="event.timestamp">{{ offset(event.timestamp, origin()) }}</time></td>
            <td class="kind"><button class="button button-quiet disclosure" [attr.aria-label]="'Payload for event ' + event.sequence" [attr.aria-expanded]="expanded() === event.eventId" (click)="expand(event.eventId)"><app-icon name="chevron" /></button>{{ words[event.eventType] }}
              @if (severity(event.eventType) !== 'Routine') { <span class="severity">{{ severity(event.eventType) }}</span> }</td>
            <td class="machine-cell" data-label="Machine">@if (event.machineId === 'commander') { commander } @else if (event.machineId) { <a [href]="link('machine', event)">{{ event.machineId }}</a> }</td>
            <td class="controller-cell" data-label="Controller">@if (event.agentId === 'commander') { commander } @else if (event.agentId && event.machineId) { <a [href]="link('agent', event)">{{ event.agentId }}</a> }</td>
            <td class="task-cell" data-label="Task">@if (event.taskId) { <a [href]="link('task', event)">{{ event.taskId }}</a> }</td>
            <td class="summary-cell" [title]="describe(event)"><span>{{ describe(event) }} @if (event.sequence === cursor()) { <strong>{{ live() ? 'Latest event' : 'Replay cursor' }}</strong> }</span></td>
          </tr>
          @if (expanded() === event.eventId) {
            <tr class="detail"><td colspan="7"><dl>
              <dt>Event ID</dt><dd class="data">{{ event.eventId }}</dd><dt>Wire type</dt><dd>{{ event.eventType }}</dd>
              <dt>Correlation ID</dt><dd>{{ event.correlationId ?? 'unknown' }}</dd><dt>Attempt ID</dt><dd>{{ event.attemptId ?? 'unknown' }}</dd>
              @for (field of fields(event.payload); track field[0]) { <dt>{{ field[0] }}</dt><dd>{{ field[1] }}</dd> }
            </dl><button class="button" (click)="copy(event)">Copy JSON</button><p role="status">{{ copied() }}</p></td></tr>
          }
        }</tbody>
      </table>
      @if (!filtered().length) { <app-empty-state [message]="events().length ? 'No events match: ' + (active().join(', ') || 'heartbeats and usage hidden') + '.' : live() ? 'No events received yet.' : 'No events replayed yet.'"
        [actionLabel]="active().length ? 'Clear filters' : ''" (action)="clear()" /> }
    </div>
  `,
})
export class Events {
  private readonly motionDeck = inject(DeckState, { optional: true });
  protected readonly arrivals = arrivalKeys(() => this.events().map(event => event.eventId), () => this.motionDeck?.motion?.frame() ?? QUIET_FRAME);
  readonly events = input.required<readonly RelayEvent[]>();
  readonly cursor = input(0);
  readonly origin = input<string | null>(null);
  readonly live = input(false);
  readonly replayed = output<number>();
  readonly machine = signal(''); readonly agent = signal(''); readonly type = signal(''); readonly task = signal('');
  readonly follow = signal(true); readonly showTelemetry = signal(false); readonly page = signal(0);
  protected readonly expanded = signal<string | null>(null); protected readonly copied = signal('');
  protected readonly filtersOpen = signal(false);
  protected expand(id: string): void { this.expanded.update(current => current === id ? null : id); }
  protected expandRow(event: MouseEvent, id: string): void { if (!(event.target as Element).closest('a, button')) this.expand(id); }
  protected readonly groups = EVENT_GROUPS; protected readonly words = EVENT_WORDS;
  protected readonly describe = describeEvent; protected readonly severity = eventSeverity;
  protected readonly link = entityHref; protected readonly fields = payloadFields; protected readonly offset = replayOffset;
  readonly machineIds = computed(() => [...new Set(this.events().map(e => e.machineId).filter((id): id is string => !!id))]);
  readonly agentIds = computed(() => [...new Set(this.events().filter(e => !this.machine() || e.machineId === this.machine())
    .map(e => e.agentId).filter((id): id is string => !!id))]);
  protected readonly active = computed(() => [this.type() && `type ${this.type()}`, this.machine() && `machine ${this.machine()}`,
    this.agent() && `controller ${this.agent()}`, this.task() && `task ${this.task()}`].filter(Boolean));
  private readonly matching = computed(() => filterEvents(this.events(), { group: this.groups.includes(this.type() as typeof EVENT_GROUPS[number]) ? this.type() : '',
    type: this.type() in EVENT_WORDS ? this.type() : '', machine: this.machine(), agent: this.agent(), task: this.task() }));
  protected readonly telemetryCount = computed(() => this.matching().filter(isTelemetry).length);
  readonly filtered = computed(() => this.matching().filter(e => this.showTelemetry() || !isTelemetry(e)));
  readonly window = computed(() => eventWindow(this.filtered(), this.page()));
  private readonly timeline = viewChild<ElementRef<HTMLElement>>('timeline');
  private lastTail = ''; private wasFollowing = false;
  constructor() {
    afterEveryRender(() => {
      const tail = this.filtered().at(-1)?.eventId ?? '';
      const element = this.timeline()?.nativeElement;
      if (this.follow() && element && (tail !== this.lastTail || !this.wasFollowing)) {
        this.page.set(eventWindow(this.filtered(), Number.MAX_SAFE_INTEGER).page);
        element.scrollTop = element.scrollHeight;
        this.lastTail = tail;
      }
      this.wasFollowing = this.follow();
    });
  }
  protected typesIn(group: string) { return Object.entries(EVENT_WORDS).filter(([type]) => eventGroup(type as RelayEvent['eventType']) === group); }
  clear(): void { this.machine.set(''); this.agent.set(''); this.type.set(''); this.task.set(''); this.page.set(0); }
  protected move(delta: number): void { this.follow.set(false); this.page.set(this.window().page + delta); this.expanded.set(null); }
  protected async copy(event: RelayEvent): Promise<void> {
    try { await navigator.clipboard.writeText(JSON.stringify(event, null, 2)); this.copied.set(`Copied event #${event.sequence}`); }
    catch { this.copied.set('Copy failed. Select the event fields to copy them.'); }
  }
}

@Component({ selector: 'app-events-page', imports: [Events],
  template: `<app-events [live]="deck.source()?.kind === 'live'" [events]="deck.source()?.projection()?.timeline ?? []" [cursor]="deck.views().controller.sequence"
    [origin]="deck.source()?.origin ?? null" (replayed)="deck.seek($event)" />` })
export class EventsPage { protected readonly deck = inject(DeckState); }
