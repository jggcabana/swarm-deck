import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DeckState } from '../../app.state';
import { agentFleet } from '../../core/projections/selectors';
import { emptyProjection } from '../../core/projections/state';
import { effectiveStatus } from '../../shared/ui/effective-status';
import { EmptyState } from '../../shared/ui/empty-state';
import { replayOffset } from '../../shared/ui/format';
import { MachineBullet } from '../../shared/ui/machine-bullet';
import { Meter } from '../../shared/ui/meter';
import { ReplayViewState } from '../../shared/ui/replay-view-state';
import { SlotStrip } from '../../shared/ui/slot-strip';
import { STATUS_MARKS, StatusLabel } from '../../shared/ui/status-label';
import { DECK_FRESHNESS } from '../../shared/ui/view-config';
import { DeckViews } from '../../shared/ui/view-selectors';
import { Attention, entityRoute, selectAttention, selectRunSummary } from './overview-selectors';

@Component({
  selector: 'app-overview',
  imports: [RouterLink, EmptyState, MachineBullet, Meter, SlotStrip, StatusLabel],
  templateUrl: './overview.html',
  styleUrl: './overview.css',
})
export class Overview {
  // Kept for the shell's existing input-driven wrapper.
  readonly kpis = input.required<DeckViews['kpis']>();
  protected readonly deck = inject(DeckState);
  private readonly router = inject(Router);
  private readonly freshness = inject(DECK_FRESHNESS);
  protected readonly state = computed<ReplayViewState>(() => this.deck.source()?.projection() ?? emptyProjection());
  protected readonly attention = computed(() => selectAttention({ ...this.state(), incidentOnsets: this.deck.incidents() }, {
    ...this.freshness, now: this.state().asOf ? Date.parse(this.state().asOf!) : 0,
  }));
  protected readonly marks = STATUS_MARKS;
  protected readonly summary = computed(() => selectRunSummary(this.state()));
  protected readonly recent = computed(() => this.deck.views().communications.slice(-5).reverse());
  protected readonly lines = computed(() => this.deck.views().machines.flatMap(machine =>
    machine.agents.filter(agent => agent.role === 'controller').map(agent => {
      const fleet = agentFleet(this.state(), machine.id, agent.id);
      return { ...agent, machine: machine.name ?? machine.id,
        effective: effectiveStatus(agent.status, agent.workerState, agent.usage),
        route: entityRoute('fleet', 'node', `${machine.id}/${agent.id}`), capacity: fleet.leaseCapacity,
        slots: fleet.activeLeases.map(lease => ({ label: `Task ${lease.taskId}`, href: `#${entityRoute('tasks', 'task', lease.taskId)}` })),
      };
    })));
  protected readonly totalMachines = computed(() => this.deck.views().machines.length);
  protected readonly controllerSummary = computed(() => {
    const workers = this.deck.views().machines.filter(m => m.status === 'online').flatMap(m => m.agents)
      .map(a => effectiveStatus(a.status, a.workerState, a.usage).state).filter(status => status !== 'offline');
    return { running: workers.filter(status => status === 'busy').length, online: workers.length };
  });
  protected entity(item: Attention): string {
    const params = new URLSearchParams(item.route.split('?')[1]);
    if (params.has('task')) return `Task ${params.get('task')}`;
    const node = params.get('node');
    for (const a of this.state().agents.values()) if (`${a.machineId}/${a.id}` === node)
      return `${a.role === 'controller' ? 'Controller' : 'Worker'} ${a.id}`;
    const machine = node ? this.state().machines.get(node) : undefined;
    if (machine) return `Machine ${machine.name ?? machine.id}`;
    return item.kind === 'question' ? 'Question' : item.sentence.startsWith('Stream gap') ? 'Stream gap' : 'The stream';
  }
  protected readonly flow = computed(() => Object.entries(this.kpis().tasks).map(([status, count]) => ({ status, count })));
  protected readonly totalTasks = computed(() => this.flow().reduce((n, segment) => n + segment.count, 0));
  protected offset(sequence: number): string {
    return replayOffset(this.state().timeline?.find(e => e.sequence === sequence)?.timestamp, this.deck.source()?.origin);
  }
  protected link(route: string) {
    const tree = this.router.parseUrl(route);
    if (this.deck.at() !== null) tree.queryParams['at'] = this.deck.at();
    return tree;
  }
  protected show(sequence: number): void {
    const source = this.deck.source();
    const index = this.state().timeline?.findIndex(e => e.sequence === sequence) ?? -1;
    if (source && index >= 0) source.seek(index + 1);
  }
}
