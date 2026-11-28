import { Component, computed, inject, input, output, signal } from '@angular/core';
import { DeckState } from '../../app.state';
import { emptyProjection } from '../../core/projections/state';
import { EmptyState } from '../../shared/ui/empty-state';
import { replayOffset } from '../../shared/ui/format';
import { MachineBullet } from '../../shared/ui/machine-bullet';
import { ReplayViewState } from '../../shared/ui/replay-view-state';
import { DECK_FRESHNESS } from '../../shared/ui/view-config';
import { pointLabel, selectUsage, seriesSummary, usageNumber, usagePercent } from './usage-selectors';

@Component({
  selector: 'app-usage', imports: [EmptyState, MachineBullet], styleUrl: './usage.css',
  template: `
    <h2>Usage</h2>
    <p class="fleet num">Tokens in {{ number(view().fleet.inputTokens) }} · out {{ number(view().fleet.outputTokens) }} across {{ view().controllers.length }} controllers · {{ view().exhausted }} exhausted · {{ view().fleet.missingAgents }} missing · {{ view().fleet.staleAgents }} stale</p>
    @if (!view().hasReports) { <app-empty-state message="No usage reported yet. Controllers report usage with their heartbeats." /> }
    <div class="multiples">
      @for (controller of view().controllers; track controller.machineId + '/' + controller.id) {
        <section class="multiple" [attr.data-controller]="controller.id">
          <h3><app-machine-bullet [name]="controller.machineId" /><span>{{ controller.id }}</span><span class="current-value num">{{ percent(controller.usage.windowPercent) }} of window</span></h3>
          <p class="visually-hidden">{{ controller.summary }}</p>
          <div class="chart" tabindex="0" role="region" [attr.aria-label]="controller.id + ' chart, scroll horizontally for the full plot'"><svg viewBox="0 0 420 190" role="group" [attr.aria-label]="controller.id + ' usage window percent over replay time'">
            <path class="axis" d="M36,24 V140 H400" />
            <path class="high" d="M36,47.2 H400" /><path class="exhausted" d="M36,24 H400" />
            <text x="2" y="144" class="num">0</text><text x="400" y="43" text-anchor="end" class="num high">80 high</text><text x="400" y="20" text-anchor="end" class="num exhausted">100 exhausted</text>
            <text x="36" y="185" class="num">{{ offset(origin(), origin()) }}</text><text x="400" y="185" text-anchor="end" class="num">{{ offset(projection().asOf, origin()) }}</text>
            <path class="series" [attr.d]="controller.geometry.path" />
            @for (onset of controller.onsets; track onset.sequence) {
              <g class="exhausted"><path [attr.d]="'M' + onset.x + ',24 V140'" stroke-dasharray="3 3" />
                <rect [attr.x]="onset.x - 3" y="21" width="6" height="6"><title>{{ onset.label }} · #{{ onset.sequence }} · {{ offset(onset.timestamp, origin()) }}</title></rect></g>
            }
            @for (point of controller.geometry.points; track point.sequence) {
              <g tabindex="0" role="button" [attr.aria-label]="'Replay to ' + label(point, origin())"
                (focus)="note.set(label(point, origin()))" (mouseenter)="note.set(label(point, origin()))"
                (click)="replayed.emit(point.sequence)" (keydown)="activate($event, point.sequence)">
                <title>{{ label(point, origin()) }}</title>
                @if (point.y !== null) { <circle class="target" [attr.cx]="point.x" [attr.cy]="point.y" r="12" /><circle class="point" [attr.cx]="point.x" [attr.cy]="point.y" r="3" /> }
                @else { <text [attr.x]="point.x" y="162" class="num">unknown</text> }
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
    <p class="point-note num" role="status">{{ note() || 'Focus or hover a point for its value, event and replay time. Activate it to replay to that event.' }}</p>
    <h3>Machines</h3>
    <div class="table-wrap"><table><caption class="visually-hidden">Latest machine resources and history</caption><thead><tr><th scope="col">Machine</th><th scope="col">CPU %</th><th scope="col">RAM %</th></tr></thead><tbody>
      @for (machine of view().machines; track machine.id) {
        <tr><th scope="row">{{ machine.name ?? machine.id }} @if (machine.resources?.simulated) { <strong class="sim">SIM</strong> }</th>
          @for (series of machine.series; track series.field) {
            <td><span class="num">{{ percent(series.value) }}</span><span class="visually-hidden">{{ summary(series.points, []) }}</span>
              <svg class="spark" viewBox="0 0 420 190" aria-hidden="true"><path class="series" [attr.d]="series.path" /></svg></td>
          }
        </tr>
      } @empty { <tr><td colspan="3">No machines have registered yet.</td></tr> }
    </tbody></table></div>
  `,
})
export class Usage {
  readonly projection = input<ReplayViewState>(emptyProjection()); readonly origin = input<string | null>(null);
  readonly replayed = output<number>();
  private readonly freshness = inject(DECK_FRESHNESS);
  readonly view = computed(() => selectUsage(this.projection(), { now: this.projection().asOf ? Date.parse(this.projection().asOf!) : 0, ...this.freshness }, this.origin()));
  protected readonly note = signal(''); protected readonly label = pointLabel; protected readonly offset = replayOffset;
  protected readonly number = usageNumber; protected readonly percent = usagePercent; protected readonly summary = seriesSummary;
  protected currentY(y: number | null): number { return y === null ? 155 : Math.max(36, y - 8); }
  protected activate(event: KeyboardEvent, sequence: number): void {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); this.replayed.emit(sequence); }
  }
}

@Component({ selector: 'app-usage-page', imports: [Usage],
  template: `<app-usage [projection]="deck.source()?.projection() ?? empty" [origin]="deck.source()?.origin ?? null" (replayed)="deck.source()?.seekToSequence($event)" />` })
export class UsagePage { protected readonly deck = inject(DeckState); protected readonly empty = emptyProjection(); }
