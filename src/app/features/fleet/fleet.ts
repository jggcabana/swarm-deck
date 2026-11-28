import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { DeckState } from '../../app.state';
import { emptyProjection, ProjectionState } from '../../core/projections/state';
import { EmptyState } from '../../shared/ui/empty-state';
import { orUnknown, usagePercent } from '../../shared/ui/format';
import { Inspector } from '../../shared/ui/inspector';
import { MachineBullet } from '../../shared/ui/machine-bullet';
import { Meter } from '../../shared/ui/meter';
import { SlotStrip } from '../../shared/ui/slot-strip';
import { StatusLabel } from '../../shared/ui/status-label';
import { DeckViews } from '../../shared/ui/view-selectors';
import { heartbeatAge, nodeAddress, selectFleet } from './fleet-selectors';

@Component({
  selector: 'app-fleet',
  imports: [EmptyState, Inspector, MachineBullet, Meter, SlotStrip, StatusLabel],
  styleUrl: './fleet.css',
  template: `
    <h2>Fleet</h2>
    <div class="toolbar">
      <div role="group" aria-label="Fleet filter">
        <button class="button" [attr.aria-pressed]="!attentionOnly()" (click)="attentionOnly.set(false)">All</button>
        <button class="button" [attr.aria-pressed]="attentionOnly()" (click)="attentionOnly.set(true)">Needs attention</button>
      </div>
      <p class="num">{{ lines().length }} machines · {{ counts().controllers }} controllers · {{ counts().held }} of {{ counts().capacity }} slots held</p>
    </div>
    @if (controller().gap; as gap) {
      <p role="alert">Gap detected: expected #{{ gap.expected }}, received #{{ gap.received }}. Replay is incomplete; reload a consistent snapshot.</p>
    }
    @if (controller().snapshotRequired) { <p role="alert">Inconsistent stream. Reload a consistent snapshot.</p> }
    <div class="layout" [class.inspecting]="selected() !== null">
      <div class="lines">
        @for (machine of visible(); track machine.id) {
          <section class="machine" [attr.data-machine]="machine.id" [attr.data-offline]="machine.status === 'offline'">
            <header>
              <app-machine-bullet [name]="machine.name ?? machine.id" />
              <button class="button button-quiet identity" (click)="picked.emit(address(machine.id))">{{ machine.name ?? machine.id }} @if (machine.name && machine.name !== machine.id) { <span class="data">{{ machine.id }}</span> }</button>
              <app-status-label [state]="machine.status" />
              <span [class.warning]="machine.status === 'offline'">Last heartbeat {{ age(machine.lastHeartbeat, controller().asOf) }}</span>
              <span>CPU {{ percent(machine.resources?.cpuPercent) }} · RAM {{ percent(machine.resources?.ramPercent) }} @if (machine.resources?.simulated) { <strong class="sim">SIM</strong> }</span>
            </header>
            @if (machine.status === 'offline') { <p>{{ machine.reason ?? 'Heartbeat timed out on the replay clock.' }}</p> }
            @for (agent of machine.controllers; track agent.id) {
              <div class="line" [attr.data-controller]="agent.id">
                <div class="identity">
                  <button class="button button-quiet data inspect" [attr.aria-label]="'Inspect controller ' + agent.id" (click)="picked.emit(address(machine.id, agent.id))">{{ agent.id }}</button>
                  <span>{{ agent.role ?? 'unknown' }} · {{ agent.runtime ?? 'unknown' }}</span>
                </div>
                <div><app-status-label [state]="agent.effective.state" />@if (agent.workerState && agent.workerState !== agent.effective.state) { <p>Worker state: {{ agent.workerState }}</p> }</div>
                <div>
                  <app-slot-strip [held]="agent.slots" [capacity]="agent.fleet.leaseCapacity" />
                  <ol class="slots" aria-label="Held leases and sub-agents">
                    @for (slot of agent.slots; track slot.leaseId) {
                      <li><a [href]="slot.href">{{ slot.label }}</a>
                        <ul>@for (sub of slot.subagents; track sub.subagentId) {
                          <li><span class="data">{{ sub.subagentId }}</span> · {{ sub.runtime }} · {{ slot.label }} · {{ sub.state }}</li>
                        }</ul>
                      </li>
                    }
                  </ol>
                </div>
                <div class="usage">
                  <div class="usage-meter"><app-meter [value]="agent.usage.windowPercent" [window]="true" [label]="agent.id + ' usage window percent'" />
                    <span> · {{ agent.usage.source }} · {{ agent.usage.freshness }}</span></div>
                  <span>Resets {{ agent.usage.resetsAt ?? 'unknown' }} · New leases {{ agent.newLeases }}</span>
                </div>
                @if (agent.effective.conflict) { <p class="warning notice">{{ agent.effective.conflict }}</p> }
                @if (agent.fleet.idleWithWork.value) { <p class="warning notice">Holds {{ agent.slots.length }} leases, 0 sub-agents running</p> }
                @if (agent.status === 'stalled') { <p class="warning notice">Warning: no task progress. Machine heartbeat: {{ machine.status }}.</p> }
                @if (agent.reason) { <p class="notice">{{ agent.reason }}</p> }
              </div>
            } @empty { <p>No controllers have registered on this machine.</p> }
          </section>
        } @empty {
          <app-empty-state [message]="lines().length ? 'Every controller is in service.' : 'No machines have registered yet. Press Play or Step to replay registrations.'" />
        }
      </div>
      @if (selected(); as selection) {
        <app-inspector [heading]="selection.entity.id" (closed)="picked.emit(null)">
          <dl>
            @for (field of selection.fields; track field[0]) { <dt>{{ field[0] }}</dt><dd>{{ field[1] }}</dd> }
          </dl>
          <h3>Control history</h3>
          <ol>@for (event of selection.controls; track event.sequence) { <li>#{{ event.sequence }} · {{ event.summary }}</li> } @empty { <li>No controls recorded.</li> }</ol>
          <h3>Last 10 events</h3>
          <ol>@for (event of selection.events; track event.sequence) {
            <li><span class="data">#{{ event.sequence }}</span> {{ event.type }}<p>{{ event.summary }}</p>
              <button class="button" (click)="replayed.emit(event.sequence)">Replay to here<span class="visually-hidden"> #{{ event.sequence }}</span></button>
            </li>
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
  readonly picked = output<string | null>();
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
      const fields = Object.entries(entity).filter(([key, value]) => !['attention', 'lastProgress', 'id', 'usageBand'].includes(key) &&
        !(agent && key === 'workerState' && agent.workerState === agent.effective.state) &&
        !(key === 'name' && 'name' in entity && entity.name === entity.id) &&
        (!agent || key !== 'status') && typeof value !== 'object' && value !== undefined)
        .map(([key, value]) => [key.replace(/([A-Z])/g, ' $1'), orUnknown(value as string | number | null)]);
      fields.push(['Capabilities', entity.capabilities.join(', ') || 'unknown']);
      fields.push(['Last progress', agent?.lastProgress ?? (machine.controllers.map(c => c.lastProgress).filter((p): p is string => !!p).sort().at(-1) ?? 'unknown')]);
      if (agent) {
        fields.push(['Effective status', String(agent.effective.state)], ['Usage conflict', agent.effective.conflict ?? 'none'],
          ['Usage', `${this.percent(agent.usage.windowPercent)} of window · ${agent.usage.source} · ${agent.usage.freshness}`],
          ['Usage as of', agent.usage.asOf ?? 'unknown'], ['Resets', agent.usage.resetsAt ?? 'unknown'],
          ['Tokens', `in ${orUnknown(agent.usage.inputTokens)} · out ${orUnknown(agent.usage.outputTokens)}`],
          ['Slate', `${agent.slots.length} of ${agent.fleet.leaseCapacity} leases held`],
          ['Reported load', `${orUnknown(agent.load?.activeSubagents)} sub-agents · ${orUnknown(agent.load?.assignedTasks)} tasks`]);
        for (const slot of agent.slots) fields.push([slot.label, `Lease ${slot.leaseId}; attempt ${slot.id}; expires ${slot.expiresAt}`]);
        for (const sub of agent.load?.subagents ?? []) fields.push([sub.subagentId, `${sub.runtime} · ${sub.taskId} · ${sub.state}`]);
      } else fields.push(['Resources', `CPU ${this.percent(machine.resources?.cpuPercent)} · RAM ${this.percent(machine.resources?.ramPercent)}${machine.resources?.simulated ? ' SIM' : ''}`],
        ['Resources as of', machine.resources?.asOf ?? 'unknown']);
      return { entity, fields, controls: events.filter(e => e.type === 'ControlIssued'), events: events.slice(-10).reverse() };
    }
    return null;
  });
  protected readonly address = nodeAddress;
  protected readonly age = heartbeatAge;
  protected readonly percent = usagePercent;
}

@Component({
  selector: 'app-fleet-page',
  imports: [Fleet],
  template: `<app-fleet [machines]="deck.views().machines" [controller]="deck.views().controller"
    [projection]="deck.source()?.projection() ?? empty" [events]="deck.views().communications"
    [node]="params()?.get('node') ?? null" (picked)="select($event)" (replayed)="deck.source()?.seekToSequence($event)" />`,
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
