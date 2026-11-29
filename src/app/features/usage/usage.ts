import { Component, computed, inject, input, output, signal } from '@angular/core';
import { DeckState } from '../../app.state';
import { emptyProjection } from '../../core/projections/state';
import { EmptyState } from '../../shared/ui/empty-state';
import { replayOffset } from '../../shared/ui/format';
import { MachineBullet } from '../../shared/ui/machine-bullet';
import { ReplayViewState } from '../../shared/ui/replay-view-state';
import { DECK_FRESHNESS } from '../../shared/ui/view-config';
import { pointLabel, selectUsage, seriesSummary, UsagePoint, usageNumber, usagePercent } from './usage-selectors';

@Component({
  selector: 'app-usage', imports: [EmptyState, MachineBullet], styleUrl: './usage.css',
  template: `
    <h2>Usage</h2>
    @if (view().controllers.length) {
      <p class="fleet num">Tokens in {{ number(view().fleet.inputTokens) }} · out {{ number(view().fleet.outputTokens) }} across {{ view().controllers.length }} {{ view().controllers.length === 1 ? 'agent' : 'agents' }} · {{ view().exhausted }} exhausted · {{ view().fleet.missingAgents }} missing · {{ view().fleet.staleAgents }} stale</p>
    }
    @if (!view().hasReports) { <app-empty-state message="No usage reported yet. Controllers report usage with their heartbeats." /> }
    <div class="multiples">
      @for (controller of view().controllers; track controller.machineId + '/' + controller.id) {
        <section class="multiple" [attr.data-controller]="controller.id">
          <h3><app-machine-bullet [name]="controller.machineId" /><span>{{ controller.id }}</span><span class="current-value num">{{ percent(controller.usage.windowPercent) }} of window</span></h3>
          <p class="visually-hidden">{{ controller.summary }}</p>
          @let key = controller.machineId + '/' + controller.id;
          @let current = activePoint(key, controller.geometry.points.length);
          <div class="chart"><svg viewBox="0 0 420 190" role="group" [attr.tabindex]="controller.geometry.points.length ? 0 : null"
            [attr.aria-label]="controller.id + (live() ? ' usage window percent over elapsed time. Left and Right arrows move between reports.' : ' usage window percent over replay time. Left and Right arrows move between reports; Enter replays to one.')"
            [attr.aria-activedescendant]="focused() === key && current >= 0 ? pointId(key, current) : null"
            (focus)="focusChart(key, controller.geometry.points)" (blur)="focused.set(null)" (keydown)="chartKey($event, key, controller.geometry.points)">
            <path class="axis" d="M36,24 V140 H400" />
            <path class="high" d="M36,47.2 H400" /><path class="exhausted" d="M36,24 H400" />
            <text x="2" y="144" class="num">0</text><text x="400" y="43" text-anchor="end" class="num high">80 high</text><text x="400" y="20" text-anchor="end" class="num exhausted">100 exhausted</text>
            <text x="36" y="185" class="num">{{ offset(origin(), origin()) }}</text><text x="400" y="185" text-anchor="end" class="num">{{ offset(projection().asOf, origin()) }}</text>
            <path class="series" [attr.d]="controller.geometry.path" />
            @for (onset of controller.onsets; track onset.sequence) {
              <g class="exhausted"><path [attr.d]="'M' + onset.x + ',24 V140'" stroke-dasharray="3 3" />
                <rect [attr.x]="onset.x - 3" y="21" width="6" height="6"><title>{{ onset.label }} · #{{ onset.sequence }} · {{ offset(onset.timestamp, origin()) }}</title></rect></g>
            }
            @for (point of controller.geometry.points; track point.sequence; let index = $index) {
              <g role="button" [id]="pointId(key, index)" [attr.aria-label]="(live() ? 'Show report at event ' : 'Replay to event ') + point.sequence + ': ' + label(point, origin())"
                (mouseenter)="note.set(label(point, origin()))" (click)="pick(key, index, point.sequence)">
                <title>{{ label(point, origin()) }}</title>
                @if (point.y !== null) { <path class="target" [attr.d]="'M' + point.x + ',' + point.y + 'h0.01'" /><circle class="point" [attr.cx]="point.x" [attr.cy]="point.y" r="3" /> }
                @else { <text [attr.x]="point.x" y="162" class="num">unknown</text> }
                @if (focused() === key && index === current) {
                  <circle class="focus-mark" data-focus-mark [attr.cx]="point.x" [attr.cy]="point.y ?? 158" r="7" />
                }
              </g>
            }
            @if (controller.geometry.points.at(-1); as last) {
              <text x="400" text-anchor="end" [attr.y]="currentY(last.y)" class="current num">{{ percent(controller.usage.windowPercent) }}</text>
            }
          </svg></div>
          @if (!controller.points.length) { <p>unknown · No reports for this controller.</p> }
          @if (controller.effective.conflict) { <p class="warning">{{ controller.effective.conflict }}</p> }
          <footer>Tokens in {{ number(controller.usage.inputTokens) }} · out {{ number(controller.usage.outputTokens) }}<br />
            Source {{ controller.usage.source }} · {{ controller.usage.freshness }}<br />
            As of <time [title]="controller.usage.asOf ?? ''">{{ offset(controller.usage.asOf, origin()) }}</time> · Resets <time [title]="controller.usage.resetsAt ?? ''">{{ offset(controller.usage.resetsAt, origin()) }}</time></footer>
        </section>
      }
    </div>
    <p class="point-note num" role="status">{{ note() || (view().hasReports ? live() ? 'Focus or hover a point for its value, event and elapsed time.' : 'Focus or hover a point for its value, event and replay time. Activate it to replay to that event.' : '') }}</p>
    <h3>Machines</h3>
    <div class="table-wrap"><table><caption class="visually-hidden">Latest machine resources and history</caption><thead><tr><th scope="col">Machine</th><th scope="col">CPU %</th><th scope="col">RAM %</th></tr></thead><tbody>
      @for (machine of view().machines; track machine.id) {
        <tr><th scope="row">{{ machine.name ?? machine.id }} @if (machine.resources?.simulated) { <strong class="sim">SIM</strong> }</th>
          @for (series of machine.series; track series.field) {
            <td><span class="num">{{ percent(series.value) }}</span><span class="visually-hidden">{{ summary(series.points) }}</span>
              <svg class="spark" viewBox="0 0 420 190" aria-hidden="true"><path class="series" [attr.d]="series.path" /></svg></td>
          }
        </tr>
      } @empty { <tr><td colspan="3">No machines have registered yet.</td></tr> }
    </tbody></table></div>
  `,
})
export class Usage {
  readonly projection = input<ReplayViewState>(emptyProjection()); readonly origin = input<string | null>(null);
  readonly live = input(false);
  readonly replayed = output<number>();
  private readonly freshness = inject(DECK_FRESHNESS);
  readonly now = input<number | undefined>();
  readonly view = computed(() => selectUsage(this.projection(), { now: this.now() ?? (this.projection().asOf ? Date.parse(this.projection().asOf!) : 0), ...this.freshness }, this.origin()));
  protected readonly note = signal(''); protected readonly label = pointLabel; protected readonly offset = replayOffset;
  protected readonly number = usageNumber; protected readonly percent = usagePercent; protected readonly summary = seriesSummary;
  /** The point the arrow keys rove over, per chart; the latest report until the operator moves. */
  private readonly active = signal<Readonly<Record<string, number>>>({});
  protected readonly focused = signal<string | null>(null);
  protected currentY(y: number | null): number { return y === null ? 155 : Math.max(36, y - 8); }
  protected pointId(key: string, index: number): string { return `usage-point-${encodeURIComponent(key)}-${index}`; }
  protected activePoint(key: string, count: number): number { return count ? Math.min(this.active()[key] ?? count - 1, count - 1) : -1; }
  protected focusChart(key: string, points: readonly UsagePoint[]): void {
    this.focused.set(key);
    const index = this.activePoint(key, points.length);
    if (index >= 0) this.note.set(this.label(points[index], this.origin()));
  }
  protected pick(key: string, index: number, sequence: number): void {
    this.active.update(active => ({ ...active, [key]: index }));
    if (this.live()) {
      const point = this.view().controllers.find(c => c.machineId + '/' + c.id === key)?.geometry.points[index];
      if (point) this.note.set(this.label(point, this.origin()));
    } else this.replayed.emit(sequence);
  }
  /** One tab stop per chart: arrows, Home and End rove between points; Enter or Space replays to the active one. */
  protected chartKey(event: KeyboardEvent, key: string, points: readonly UsagePoint[]): void {
    const index = this.activePoint(key, points.length);
    if (index < 0) return;
    const next = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? index + 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? index - 1
      : event.key === 'Home' ? 0 : event.key === 'End' ? points.length - 1 : null;
    if (next !== null) {
      event.preventDefault();
      const clamped = Math.max(0, Math.min(points.length - 1, next));
      this.active.update(active => ({ ...active, [key]: clamped }));
      this.note.set(this.label(points[clamped], this.origin()));
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (this.live()) this.note.set(this.label(points[index], this.origin()));
      else this.replayed.emit(points[index].sequence);
    }
  }
}

@Component({ selector: 'app-usage-page', imports: [Usage],
  template: `<app-usage [live]="deck.source()?.kind === 'live'" [now]="deck.now()" [projection]="deck.source()?.projection() ?? empty" [origin]="deck.source()?.origin ?? null" (replayed)="deck.seek($event)" />` })
export class UsagePage { protected readonly deck = inject(DeckState); protected readonly empty = emptyProjection(); }
