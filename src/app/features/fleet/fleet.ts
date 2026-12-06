import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { DeckState } from '../../app.state';
import { DeckSource } from '../../core/transports/deck-source';
import { SimulationFinding } from '../../core/transports/simulation-guard';
import { emptyProjection, ProjectionState } from '../../core/projections/state';
import { EmptyState } from '../../shared/ui/empty-state';
import { eventWord } from '../../shared/ui/event-words';
import { relativeTime, replayOffset, shortId, usagePercent } from '../../shared/ui/format';
import { Inspector } from '../../shared/ui/inspector';
import { MachineBullet } from '../../shared/ui/machine-bullet';
import { ReplayAddress } from '../../shared/ui/replay-address';
import { HeartbeatMark } from '../../shared/ui/heartbeat-mark';
import { Meter } from '../../shared/ui/meter';
import { SlotStrip } from '../../shared/ui/slot-strip';
import { StatusLabel } from '../../shared/ui/status-label';
import { DeckViews } from '../../shared/ui/view-selectors';
import { FleetStage } from './fleet-stage';
import { heartbeatAge, inspectorFields, nodeAddress, selectFleet } from './fleet-selectors';

@Component({
  selector: 'app-fleet',
  imports: [FleetStage, HeartbeatMark, EmptyState, Inspector, MachineBullet, Meter, ReplayAddress, SlotStrip, StatusLabel],
  styleUrl: './fleet.css',
  template: `
    <h2>Fleet</h2>
    <div class="toolbar">
      <div role="group" aria-label="Fleet filter">
        <button class="button" [attr.aria-pressed]="!attentionOnly()" (click)="attentionOnly.set(false)">All</button>
        <button class="button" [attr.aria-pressed]="attentionOnly()" (click)="attentionOnly.set(true)">Needs attention</button>
      </div>
      <p class="num">{{ plural(lines().length, 'machine', 'machines') }} · {{ plural(counts().controllers, 'controller', 'controllers') }} · {{ counts().held }} of {{ counts().capacity }} slots held</p>
    </div>
    @if (controller().gap; as gap) {
      <p role="alert">Gap detected: expected #{{ gap.expected }}, received #{{ gap.received }}. Replay is incomplete; reload a consistent snapshot.</p>
    }
    @if (controller().snapshotRequired) { <p role="alert">Inconsistent stream. Reload a consistent snapshot.</p> }
    @if (source(); as stageSource) {
      <app-fleet-stage [source]="stageSource" [staleAfterMs]="staleAfterMs()" (selected)="pick($event)" />
    }
    <div class="layout" [class.inspecting]="selected() !== null">
      <div class="lines">
        @for (machine of visible(); track machine.id) {
          <section class="machine" [attr.data-machine]="machine.id" [attr.data-offline]="machine.status === 'offline'" [attr.aria-labelledby]="headingId(machine.id)">
            <header>
              <app-machine-bullet [name]="machine.name ?? machine.id" />
              <h3 [id]="headingId(machine.id)"><button class="button button-quiet identity" (click)="open($event, address(machine.id))">{{ machine.name ?? machine.id }} @if (machine.name && machine.name !== machine.id) { <span class="data">{{ machine.id }}</span> }</button></h3>
              <app-status-label [state]="machine.status" /><app-heartbeat-mark [machine]="machine.id" [timestamp]="machine.lastHeartbeat" [state]="machine.status" />
              <span [class.warning]="machine.status === 'offline'">Last heartbeat {{ age(machine.lastHeartbeat, live() ? now() ?? null : controller().asOf) }}</span>
              <span>CPU {{ percent(machine.resources?.cpuPercent) }} · RAM {{ percent(machine.resources?.ramPercent) }} @if (live() ? simulationOn(machine.id) : machine.resources?.simulated) { <strong class="sim" [attr.data-tone]="live() ? 'error' : null">SIM</strong> }</span>
            </header>
            @if (machine.status === 'offline') { <p>{{ machine.reason ?? 'Heartbeat timed out.' }}</p> }
            @for (agent of machine.controllers; track agent.id) {
              <div class="line" [attr.data-controller]="agent.id">
                <div class="identity">
                  <button class="button button-quiet data inspect" [attr.aria-label]="'Inspect controller ' + agent.id" (click)="open($event, address(machine.id, agent.id))">{{ agent.id }}</button>
                  <span>{{ agent.role ?? 'unknown' }} · {{ agent.runtime ?? 'unknown' }}</span>
                </div>
                <div><app-status-label [state]="agent.effective.state" />@if (agent.workerState && agent.workerState !== agent.effective.state) { <p>Worker state: {{ agent.workerState }}</p> }</div>
                <div>
                  <app-slot-strip [held]="agent.slots" [capacity]="agent.fleet.leaseCapacity" />
                  <ol class="slots" aria-label="Held leases and sub-agents">
                    @for (slot of agent.slots; track slot.leaseId) {
                      <li><a [href]="slot.href">{{ slot.label }}</a>
                        <ul>@for (sub of slot.subagents; track sub.subagentId) {
                          <li><span class="data" [title]="sub.subagentId">{{ short(sub.subagentId) }}</span> · {{ sub.runtime }} · <app-status-label [state]="sub.state" /></li>
                        }</ul>
                      </li>
                    }
                  </ol>
                </div>
                <div class="usage">
                  <div class="usage-meter"><app-meter [value]="agent.usage.windowPercent" [window]="true" [label]="agent.id + ' usage window percent'" />
                    <span> · {{ agent.usage.source }} · {{ agent.usage.freshness }}</span></div>
                  <span>Resets <time [attr.title]="agent.usage.resetsAt">{{ at(agent.usage.resetsAt) }}</time> · New leases {{ agent.newLeases }}</span>
                </div>
                @if (agent.effective.conflict) { <p class="warning notice">{{ agent.effective.conflict }}</p> }
                @if (agent.fleet.idleWithWork.value) { <p class="warning notice">Holds {{ plural(agent.slots.length, 'lease', 'leases') }}, 0 sub-agents running</p> }
                @if (agent.status === 'stalled') { <p class="warning notice">Warning: no task progress. Machine heartbeat: {{ machine.status }}.</p> }
                @if (agent.reason) { <p class="notice">{{ agent.reason }}</p> }
              </div>
            } @empty { <p>No controllers have registered on this machine.</p> }
          </section>
        } @empty {
          <app-empty-state [message]="lines().length ? 'Every controller is in service.' : live() ? 'No machines have registered yet.' : 'No machines have registered yet. Press Play or Step to replay registrations.'" />
        }
      </div>
      @if (selected(); as selection) {
        <app-inspector [heading]="selection.entity.id" [sheetBelow]="1024" [opener]="opener()" (closed)="picked.emit(null)">
          <dl class="fields">
            @for (field of selection.fields; track field.label) { <dt>{{ field.label }}</dt><dd [attr.title]="field.title ?? null">{{ field.value }}</dd> }
          </dl>
          <h3>Control history</h3>
          <ol>@for (event of selection.controls; track event.sequence) { <li><span class="data">#{{ event.sequence }}</span> · {{ event.summary }}</li> } @empty { <li>No controls recorded.</li> }</ol>
          <h3>Last 10 events</h3>
          <ol class="events">@for (event of selection.events; track event.sequence) {
            <li><app-replay-address [sequence]="event.sequence" (replay)="replayed.emit($event)" /> {{ word(event.type) }}
              <span class="data">{{ at(event.timestamp) }}</span><p>{{ event.summary }}</p></li>
          } @empty { <li>No events recorded.</li> }</ol>
        </app-inspector>
      }
    </div>
  `,
})
export class Fleet {
  readonly machines = input.required<DeckViews['machines']>();
  readonly controller = input.required<DeckViews['controller']>();
  readonly projection = input<ProjectionState>(emptyProjection());
  readonly events = input<DeckViews['communications']>([]);
  readonly node = input<string | null>(null);
  readonly origin = input<string | null>(null);
  readonly picked = output<string | null>();
  /** The event source behind the Stage view. Absent, the page is the table alone. */
  readonly source = input<DeckSource | null>(null);
  readonly staleAfterMs = input<number>();
  readonly live = input(false);
  readonly now = input<number>();
  readonly simulation = input<readonly SimulationFinding[]>([]);
  protected simulationOn(machineId: string): boolean { return this.simulation().some(finding => finding.machineId === machineId); }
  readonly replayed = output<number>();
  protected readonly attentionOnly = signal(false);
  protected readonly lines = computed(() => selectFleet(this.projection(), this.machines()));
  protected readonly visible = computed(() => this.lines().filter(m => !this.attentionOnly() || m.attention));
  protected readonly counts = computed(() => this.lines().flatMap(m => m.controllers).reduce((sum, c) => ({
    controllers: sum.controllers + 1, held: sum.held + c.slots.length, capacity: sum.capacity + c.fleet.leaseCapacity,
  }), { controllers: 0, held: 0, capacity: 0 }));
  protected readonly selected = computed(() => {
    for (const machine of this.lines()) {
      const agent = machine.controllers.find(c => nodeAddress(machine.id, c.id) === this.node());
      if (!agent && machine.id !== this.node()) continue;
      const entity = agent ?? machine;
      const events = this.events().filter(e => e.machineId === machine.id && (!agent || e.agentId === agent.id || (e.type === 'ControlIssued' && !e.agentId)));
      return { entity, fields: inspectorFields(machine, agent, this.origin(), this.live() ? this.now() : undefined), controls: events.filter(e => e.type === 'ControlIssued'),
        events: events.slice(-10).reverse() };
    }
    return null;
  });
  protected readonly address = nodeAddress;
  protected readonly age = heartbeatAge;
  protected readonly percent = usagePercent;
  protected readonly word = eventWord;
  protected readonly short = shortId;
  /** The control that opened the inspector, captured on its click so focus returns there. */
  protected readonly opener = signal<HTMLElement | null>(null);
  protected open(event: Event, node: string): void { this.opener.set(event.currentTarget as HTMLElement); this.picked.emit(node); }
  /** A stage selection selects the same entity as the table: the inspector opens for it, with no opener to return focus to. */
  protected pick(node: string): void { this.opener.set(null); this.picked.emit(node); }
  /** Machine IDs are opaque; the heading id keeps only characters that are safe in an id and a selector. */
  protected headingId(id: string): string { return `machine-${[...id].map(c => /[\w-]/.test(c) ? c : `_${c.codePointAt(0)!.toString(16)}`).join('')}`; }
  protected at(timestamp: string | null | undefined): string {
    return this.live() ? relativeTime(timestamp, this.now()) : replayOffset(timestamp, this.origin());
  }
  protected plural(n: number, one: string, many: string): string { return `${n} ${n === 1 ? one : many}`; }
}

@Component({
  selector: 'app-fleet-page',
  imports: [Fleet],
  template: `<app-fleet [now]="deck.now()" [simulation]="deck.liveSimulation()" [live]="deck.source()?.kind === 'live'" [machines]="deck.views().machines" [controller]="deck.views().controller"
    [projection]="deck.source()?.projection() ?? empty" [events]="deck.views().communications"
    [source]="deck.source()" [staleAfterMs]="deck.freshness().heartbeatTimeoutMs"
    [node]="params()?.get('node') ?? null" [origin]="deck.source()?.origin ?? null" (picked)="select($event)" (replayed)="deck.seek($event)" />`,
})
export class FleetPage {
  protected readonly deck = inject(DeckState);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly params = toSignal(this.route.queryParamMap);
  protected readonly empty = emptyProjection();
  protected select(node: string | null): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { node }, queryParamsHandling: 'merge', scroll: 'manual' });
  }
}
