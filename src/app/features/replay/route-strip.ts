import { Component, computed, input, output } from '@angular/core';
import { replayOffset } from '../../shared/ui/format';
import { STATUS_MARKS } from '../../shared/ui/status-label';
import { Incident } from './incidents';
import { ReplaySource } from './replay-source';

export interface IncidentStop { readonly sequence: number; readonly tone: Incident['tone']; readonly label: string }

/** Incidents at one event share a stop, marked with the worst tone and named by every sentence. */
export function incidentStops(incidents: readonly Incident[]): IncidentStop[] {
  const groups = new Map<number, Incident[]>();
  for (const incident of incidents) groups.set(incident.sequence, [...(groups.get(incident.sequence) ?? []), incident]);
  return [...groups].map(([sequence, group]) => ({ sequence, tone: group.some(i => i.tone === 'error') ? 'error' : 'warning',
    label: `${group.map(i => i.sentence).join('; ')}, event ${sequence}` }));
}

/** "Event 40 of 148, +00:12.3": the position as read aloud and shown in the bar. */
export function positionText(source: ReplaySource): string {
  return `Event ${source.cursor()} of ${source.total}, ${replayOffset(source.projection().asOf ?? source.origin, source.origin)}`;
}

const STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };

/** The replay scrubber drawn as a route: the line is the run, the cursor is the position, the stops are incidents. */
@Component({
  selector: 'app-route-strip',
  template: `
    <div class="track" role="slider" tabindex="0" aria-label="Replay position" aria-valuemin="0"
      [attr.aria-valuemax]="source().total" [attr.aria-valuenow]="source().cursor()" [attr.aria-valuetext]="valueText()"
      [attr.aria-disabled]="closed() || null" (keydown)="key($event)" (pointerdown)="press($event)" (pointermove)="drag($event)">
      <span class="line"></span><span class="run" [style.transform]="'scaleX(' + ratio() + ')'"></span>
      <span class="carriage" [style.transform]="'translateX(' + ratio() * 100 + '%)'"><span class="cursor"></span></span>
    </div>
    <ol class="stops" aria-label="Incidents">
      @for (stop of stops(); track stop.sequence) {
        <li [style.left.%]="stop.sequence / source().total * 100">
          <button type="button" [attr.aria-label]="stop.label" [title]="stop.label" [attr.data-incident]="stop.sequence"
            [attr.data-tone]="stop.tone" [disabled]="closed()" (click)="go(stop.sequence)">
            <svg viewBox="0 0 10 10" aria-hidden="true"><path [attr.d]="marks[stop.tone]" /></svg></button>
        </li>
      }
    </ol>
  `,
  styles: `
    :host { display: block; position: relative; block-size: 1.75rem; margin-inline: .75rem; }
    .track { position: absolute; inset: 0; cursor: pointer; touch-action: none; border-radius: var(--radius-control); }
    .track[aria-disabled=true] { cursor: default; }
    .line, .run { position: absolute; inset-inline: 0; top: 50%; block-size: 2px; margin-block-start: -1px; background: var(--edge); }
    .run { block-size: 4px; margin-block-start: -2px; background: var(--ink); transform-origin: left center; }
    .carriage { position: absolute; inset: 0; pointer-events: none; }
    .run, .carriage { transition: transform var(--duration-fast) var(--ease-out); }
    .cursor { position: absolute; inset-block: 2px; inset-inline-start: -2px; inline-size: 4px; border-radius: 2px; background: var(--ink); }
    .stops { position: absolute; inset: 0; margin: 0; padding: 0; list-style: none; pointer-events: none; }
    li { position: absolute; top: 50%; translate: -50% -50%; }
    button { display: grid; place-items: center; inline-size: 1.5rem; block-size: 1.5rem; padding: 0; border: 0;
      border-radius: var(--radius-round); background: none; color: var(--state-warning); cursor: pointer; pointer-events: auto; }
    button[data-tone=error] { color: var(--state-error); }
    button:disabled { color: var(--state-unknown); cursor: default; }
    svg { inline-size: .75rem; block-size: .75rem; overflow: visible; transition: scale var(--duration-fast) var(--ease-out); }
    path { fill: currentColor; stroke: var(--panel); stroke-width: 1.5; paint-order: stroke; }
    button:not(:disabled):hover svg { scale: 1.3; }
  `,
})
export class RouteStrip {
  readonly source = input.required<ReplaySource>();
  readonly incidents = input.required<readonly Incident[]>();
  /** A stop moved the position. Slider moves are not re-emitted: assistive tech reads the slider's own value text. */
  readonly jumped = output<number>();
  protected readonly marks = STATUS_MARKS;
  protected readonly stops = computed(() => incidentStops(this.incidents()));
  protected readonly closed = computed(() => this.source().connection() === 'closed');
  protected readonly ratio = computed(() => this.source().cursor() / this.source().total);
  protected readonly valueText = computed(() => positionText(this.source()));

  protected key(event: KeyboardEvent): void {
    const source = this.source();
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? source.total
      : Object.hasOwn(STEPS, event.key) ? source.cursor() + STEPS[event.key] : null;
    if (target === null) return;
    event.preventDefault();
    this.move(Math.min(source.total, Math.max(0, target)));
  }
  protected press(event: PointerEvent): void {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.point(event);
  }
  protected drag(event: PointerEvent): void {
    if (event.buttons === 1 && (event.currentTarget as HTMLElement).hasPointerCapture?.(event.pointerId)) this.point(event);
  }
  protected go(sequence: number): void {
    this.move(sequence);
    this.jumped.emit(sequence);
  }
  private point(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (box.width > 0) this.move(Math.round(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * this.source().total));
  }
  private move(cursor: number): void {
    if (!this.closed() && cursor !== this.source().cursor()) this.source().seek(cursor);
  }
}
