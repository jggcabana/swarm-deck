import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DeckState } from '../../app.state';
import { emptyProjection } from '../../core/projections/state';
import { EmptyState } from '../../shared/ui/empty-state';
import { relativeTime, replayOffset } from '../../shared/ui/format';
import { MachineBullet } from '../../shared/ui/machine-bullet';
import { ArrivalFlash } from '../../shared/ui/arrival-flash';
import { arrivalKeys, QUIET_FRAME } from '../../shared/ui/event-motion';
import { HeartbeatMark } from '../../shared/ui/heartbeat-mark';
import { Topology } from '../../shared/ui/topology';
import { Meter } from '../../shared/ui/meter';
import { ReplayAddress } from '../../shared/ui/replay-address';
import { ReplayViewState } from '../../shared/ui/replay-view-state';
import { SlotStrip } from '../../shared/ui/slot-strip';
import { STATUS_MARKS, StatusLabel } from '../../shared/ui/status-label';
import { DECK_FRESHNESS } from '../../shared/ui/view-config';
import { DeckViews } from '../../shared/ui/view-selectors';
import { Attention, selectAttention, selectLines, selectRecent, selectRunSummary, summarizeLines } from './overview-selectors';

@Component({
  selector: 'app-overview',
  imports: [ArrivalFlash, HeartbeatMark, Topology, RouterLink, EmptyState, MachineBullet, Meter, ReplayAddress, SlotStrip, StatusLabel],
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
  protected readonly attention = computed(() => selectAttention({ ...this.state(), incidentOnsets: this.deck.live() ? undefined : this.deck.incidents() }, {
    ...(this.deck.freshness?.() ?? this.freshness), now: this.deck.now(),
  }));
  protected readonly attentionArrivals = arrivalKeys(() => this.attention().map(item => item.key), () => this.deck.motion?.frame() ?? QUIET_FRAME);
  protected readonly recentArrivals = arrivalKeys(() => this.recent().map(item => item.id), () => this.deck.motion?.frame() ?? QUIET_FRAME);
  protected readonly marks = STATUS_MARKS;
  protected readonly summary = computed(() => selectRunSummary(this.state()));
  protected readonly recent = computed(() => selectRecent(this.deck.views().communications));
  /** Every registered agent that is not a sub-agent draws a line; the running summary counts the same list. */
  protected readonly lines = computed(() => selectLines(this.state(), this.deck.views().machines));
  protected readonly totalMachines = computed(() => this.deck.views().machines.length);
  protected readonly lineSummary = computed(() => summarizeLines(this.lines()));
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
    const timestamp = this.state().timeline?.find(e => e.sequence === sequence)?.timestamp;
    return this.deck.live() ? relativeTime(timestamp, this.deck.now()) : replayOffset(timestamp, this.deck.source()?.origin);
  }
  protected link(route: string) {
    const tree = this.router.parseUrl(route);
    if (this.deck.at() !== null) tree.queryParams['at'] = this.deck.at();
    return tree;
  }
  protected show(sequence: number): void { this.deck.seek(sequence); }
}
