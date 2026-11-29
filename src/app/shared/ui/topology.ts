import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DeckState } from '../../app.state';
import { ProjectionState } from '../../core/projections/state';
import { QUIET_FRAME } from './event-motion';
import { HeartbeatMark } from './heartbeat-mark';
import { MachineBullet } from './machine-bullet';
import { reducedMotion } from './reduced-motion';
import { DeckViews } from './view-selectors';

/** Freshness comes from the same effective machines used by the rest of Overview. */
export function topologyNodes(state: ProjectionState, machines: DeckViews['machines']) {
  return [...machines].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).map((machine, index) => {
    const angle = -Math.PI / 2 + index * 2 * Math.PI / machines.length;
    const edge = machine.status === 'online' ? 'service' : machine.status === 'unknown' ? 'unknown' :
      state.machines.get(machine.id)?.status === 'online' ? 'stale' : 'offline';
    return { ...machine, x: 300 + 150 * Math.cos(angle), y: 210 + 150 * Math.sin(angle), edge,
      label: edge === 'service' ? 'In service' : edge === 'stale' ? 'Stale (Offline)' : edge === 'offline' ? 'Offline' : 'Unknown',
      href: '#/fleet?node=' + encodeURIComponent(machine.id),
      controllers: machine.agents.filter(agent => agent.role === 'controller').sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    };
  });
}

@Component({
  selector: 'app-topology', imports: [MachineBullet, HeartbeatMark], styleUrl: './topology.css',
  template: `@if (nodes().length) {
    <section aria-labelledby="topology-heading">
      <h3 id="topology-heading">Fleet connections</h3>
      <svg viewBox="0 0 600 420" role="group" aria-label="Relay and enrolled machines">
        @for (node of nodes(); track node.id) {
          <g [attr.data-edge]="node.edge" aria-hidden="true">
            @if (node.edge === 'offline') {
              <line x1="300" y1="210" [attr.x2]="300 + (node.x - 300) * .42" [attr.y2]="210 + (node.y - 210) * .42" />
              <line [attr.x1]="300 + (node.x - 300) * .62" [attr.y1]="210 + (node.y - 210) * .62" [attr.x2]="node.x" [attr.y2]="node.y" />
            } @else {
              <line x1="300" y1="210" [attr.x2]="node.x" [attr.y2]="node.y" />
            }
            @if (pulsing(node.id, node.lastHeartbeat) && node.edge === 'service') {
              <circle class="edge-report" r="3" [style.--from-x]="node.x + 'px'" [style.--from-y]="node.y + 'px'"
                (animationend)="finish(node.id)" />
            }
          </g>
          <a [attr.href]="node.href" [attr.aria-label]="(node.name ?? node.id) + ': ' + node.label + '. Open Fleet'" tabindex="0" data-machine>
            <circle class="target" [attr.cx]="node.x" [attr.cy]="node.y" r="23" />
            <foreignObject [attr.x]="node.x - 12" [attr.y]="node.y - 12" width="24" height="24">
              <app-machine-bullet [name]="node.name ?? node.id" />
            </foreignObject>
          </a>
          @for (controller of node.controllers; track controller.id; let i = $index) {
            <a [attr.href]="node.href" tabindex="0" [attr.aria-label]="'Controller ' + controller.id + ' on ' + (node.name ?? node.id) + '. Open Fleet'">
              <circle class="satellite-target" [attr.cx]="node.x + 42 * cos(i, node.controllers.length)"
                [attr.cy]="node.y + 42 * sin(i, node.controllers.length)" r="20" />
              <circle class="satellite" [attr.cx]="node.x + 42 * cos(i, node.controllers.length)"
                [attr.cy]="node.y + 42 * sin(i, node.controllers.length)" r="4" />
            </a>
          }
        }
        <circle class="relay" cx="300" cy="210" r="28" />
        <text x="300" y="214" text-anchor="middle">Relay</text>
      </svg>
      <ul>
        @for (node of nodes(); track node.id) {
          <li>
            <span (animationstart)="report($event, node.id, node.lastHeartbeat, node.edge)">
              <app-heartbeat-mark [machine]="node.id" [timestamp]="node.lastHeartbeat" [state]="node.status" />
            </span>
            <a [href]="node.href">{{ node.name ?? node.id }}</a> · {{ node.label }}
            @for (controller of node.controllers; track controller.id) {
              <a class="controller" [href]="node.href">Controller {{ controller.id }} on {{ node.name ?? node.id }}</a>
            }
          </li>
        }
      </ul>
    </section>
  }`,
})
export class Topology {
  readonly state = input.required<ProjectionState>();
  readonly machines = input.required<DeckViews['machines']>();
  protected readonly nodes = computed(() => topologyNodes(this.state(), this.machines()));
  private readonly deck = inject(DeckState, { optional: true });
  private readonly reduced = reducedMotion();
  private readonly reports = signal(new Map<string, { timestamp: string; epoch: object }>());
  protected readonly cos = (i: number, count: number) => Math.cos(i * 2 * Math.PI / count);
  protected readonly sin = (i: number, count: number) => Math.sin(i * 2 * Math.PI / count);

  constructor() { effect(() => { if (this.reduced()) this.reports.set(new Map()); }); }

  // HeartbeatMark owns arrival/seek/freshness gating. Its single native animation
  // starts the matching edge, so neither widget invents arrivals on a clock tick.
  protected report(event: AnimationEvent, id: string, timestamp: string | undefined, edge: string) {
    const frame = this.deck?.motion?.frame() ?? QUIET_FRAME;
    if (event.animationName !== 'heartbeat-report' || !(event.target instanceof Element) ||
        !event.target.classList.contains('heartbeat-report') || this.reduced() || edge !== 'service' ||
        !timestamp || !frame.arrival || frame.heartbeats.get(id) !== timestamp) return;
    this.reports.update(reports => new Map(reports).set(id, { timestamp, epoch: frame.epoch }));
  }
  protected pulsing(id: string, timestamp: string | undefined) {
    const report = this.reports().get(id);
    return !this.reduced() && report?.timestamp === timestamp && report?.epoch === (this.deck?.motion?.frame() ?? QUIET_FRAME).epoch;
  }
  protected finish(id: string) { this.reports.update(reports => { const next = new Map(reports); next.delete(id); return next; }); }
}
