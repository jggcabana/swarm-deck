import { afterNextRender, Component, computed, DestroyRef, ElementRef, inject, input, linkedSignal, output, signal, untracked, viewChild } from '@angular/core';
import { replayOffset } from '../../shared/ui/format';
import { STATUS_MARKS } from '../../shared/ui/status-label';
import { Incident } from './incidents';
import { ReplaySource } from './replay-source';

/** One stop on the line: an incident, or the incidents drawn closer together than one target. */
export interface IncidentStop {
  readonly sequence: number; readonly tone: Incident['tone']; readonly items: readonly Incident[]; readonly label: string;
}

/** Severity is named in words and drawn as the status-label shape (diamond, square), never colour alone. */
export const SEVERITY: Readonly<Record<Incident['tone'], string>> = { warning: 'Warning', error: 'Error' };

/** The strip width assumed until it is measured (and in tests without layout), in px. */
export const UNMEASURED_WIDTH = 640;
const TARGET = 24;

/** Stops whose centres would sit less than one 24 px target apart merge into one stop at the earliest event. */
export function clusterStops(incidents: readonly Incident[], total: number, width: number): IncidentStop[] {
  const perEvent = (width > 0 ? width : UNMEASURED_WIDTH) / Math.max(1, total);
  const groups: Incident[][] = [];
  for (const incident of incidents) {
    const group = groups.at(-1);
    if (group && (incident.sequence - group[0].sequence) * perEvent < TARGET) group.push(incident);
    else groups.push([incident]);
  }
  return groups.map(items => {
    const first = items[0].sequence, last = items[items.length - 1].sequence;
    const tone = items.some(i => i.tone === 'error') ? 'error' : 'warning';
    return { sequence: first, items, tone, label: items.length === 1 ? `${SEVERITY[tone]}: ${items[0].label}`
      : `${items.length} incidents (${SEVERITY[tone]}), ${first === last ? `event ${first}` : `events ${first} to ${last}`}` };
  });
}

/** "Event 40 of 148, +00:12.3": the position as read aloud and shown in the bar. */
export function positionText(source: ReplaySource): string {
  return `Event ${source.cursor()} of ${source.total}, ${replayOffset(source.projection().asOf ?? source.origin, source.origin)}`;
}

const STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };

/**
 * The replay drawn as a route: termini #1 and #total, the run up to the cursor, incident stops filled once
 * passed, and a next-stop caption. The line is a slider; the stops are buttons beside it, painted above the cursor.
 */
@Component({
  selector: 'app-route-strip',
  host: { '[attr.data-band]': 'band()' },
  template: `
    <div class="route">
      <span class="terminus data" aria-hidden="true">#1</span>
      <div class="line" #line>
        <div class="track" role="slider" tabindex="0" aria-label="Replay position" aria-valuemin="0"
          [attr.aria-valuemax]="source().total" [attr.aria-valuenow]="source().cursor()" [attr.aria-valuetext]="valueText()"
          [attr.aria-disabled]="closed() || null" (keydown)="key($event)" (pointerdown)="press($event)" (pointermove)="drag($event)" (pointerup)="finishDrag()" (pointercancel)="cancelDrag()" (lostpointercapture)="cancelDrag()">
          <span class="rule"></span><span class="run" [style.transform]="'scaleX(' + ratio() + ')'"></span>
          <span class="cursor" [style.left.%]="ratio() * 100"></span>
        </div>
        <ol class="stops" aria-label="Incidents">
          @for (stop of drawn(); track stop.sequence) {
            @let cluster = stop.items.length > 1;
            <li [style.left.%]="stop.sequence / source().total * 100">
              <button type="button" class="stop" [attr.aria-label]="stop.aria" [attr.data-stop]="stop.sequence"
                [attr.data-tone]="stop.tone" [attr.data-passed]="stop.passed" [disabled]="closed()"
                [attr.popovertarget]="cluster ? 'stop-' + stop.sequence : null" [style.anchor-name]="'--stop-' + stop.sequence"
                (click)="cluster || go(stop.items[0])" (focus)="near.set(stop)" (blur)="near.set(null)"
                (pointerenter)="near.set(stop)" (pointerleave)="near.set(null)"><span class="dot">
                <svg viewBox="0 0 10 10" aria-hidden="true"><path [attr.d]="marks[stop.tone]" /></svg>
                @if (cluster) { <span>{{ stop.items.length }}</span> }</span></button>
              @if (cluster) {
                <div class="list" popover [id]="'stop-' + stop.sequence" [style.position-anchor]="'--stop-' + stop.sequence">
                  <ul>
                    @for (item of stop.items; track $index) {
                      <li><button type="button" [attr.data-incident]="item.sequence" [attr.data-tone]="item.tone" (click)="go(item, $event)">
                        <svg viewBox="0 0 10 10" aria-hidden="true"><path [attr.d]="marks[item.tone]" /></svg><span class="data">#{{ item.sequence }}</span>
                        <span class="visually-hidden"> {{ severity[item.tone] }}: </span>{{ item.sentence }}</button></li>
                    }
                  </ul>
                </div>
              }
            </li>
          }
        </ol>
      </div>
      <span class="terminus data" aria-hidden="true">#{{ source().total }}</span>
    </div>
    <button type="button" class="caption" data-caption [attr.data-tone]="caption().tone" [attr.aria-label]="caption().text" popovertarget="replay-caption">
      @if (caption().tone; as tone) { <svg viewBox="0 0 10 10" aria-hidden="true"><path [attr.d]="marks[tone]" /></svg> }{{ caption().text }}</button>
    <div id="replay-caption" class="caption-detail" popover>{{ caption().text }}</div>
  `,
  styles: `
    :host { display: contents; }
    :host([data-band=true]) .rule { background: var(--band-ink-2); }
    :host([data-band=true]) .run, :host([data-band=true]) .cursor { background: var(--band-ink); }
    :host([data-band=true]) .terminus { color: var(--band-ink-2); }
    :host([data-band=true]) .caption svg { background: var(--panel); }
    .list, .caption-detail { --focus: var(--ink); max-block-size: 60dvh; overflow-y: auto; }
    .route { grid-area: strip; display: flex; align-items: center; gap: var(--space-1); min-inline-size: 0; }
    .terminus { flex: none; color: var(--ink-2); font-size: var(--text-xs); }
    .line { position: relative; flex: 1; min-inline-size: 0; block-size: 1.75rem; margin-inline: var(--space-3); }
    .track { position: absolute; inset: 0; cursor: pointer; touch-action: none; border-radius: var(--radius-control); }
    .track[aria-disabled=true] { cursor: default; }
    .rule, .run { position: absolute; inset-inline: 0; top: 50%; block-size: 2px; margin-block-start: -1px; background: var(--edge); }
    .run { block-size: 4px; margin-block-start: -2px; background: var(--ink); transform-origin: left center; }
    /* Placed by left, not by translating a full-width box, so nothing in the strip reaches past the line. */
    .cursor { position: absolute; inset-block: 2px; inline-size: 4px; margin-inline-start: -2px; border-radius: var(--radius-round);
      background: var(--ink); }
    /* The stops layer passes pointers through to the slider; every control inside it, the lists included, takes them back. */
    .stops { position: absolute; inset: 0; z-index: 1; margin: 0; padding: 0; list-style: none; pointer-events: none; }
    .stops > li { position: absolute; top: 50%; translate: -50% -50%; }
    .stop, .list { pointer-events: auto; }
    [data-tone] { --tone: var(--state-warning); }
    [data-tone=error] { --tone: var(--state-error); }
    .stop { display: grid; place-items: center; inline-size: 1.5rem; block-size: 1.5rem; padding: 0; border: 0;
      border-radius: var(--radius-round); background: none; color: var(--tone); font: inherit; font-size: var(--text-xs);
      font-weight: var(--weight-bold); cursor: pointer; }
    .stop:disabled { --tone: var(--state-unknown); cursor: default; }
    /* Hollow ahead, filled once every incident is passed, a double ring when only some are. The core is the severity mark. */
    .dot { display: inline-flex; align-items: center; justify-content: center; gap: 1px; min-inline-size: 1rem; block-size: 1rem;
      padding-inline: 2px; border: 2px solid var(--tone); border-radius: var(--radius-round); background: var(--panel);
      box-shadow: 0 0 0 2px var(--panel); transition: scale var(--duration-fast) var(--ease-out); }
    .stop[popovertarget] .dot { block-size: 1.25rem; padding-inline: 3px; }
    .stop[data-passed=all] .dot { background: var(--tone); color: var(--panel); }
    .stop[data-passed=some] .dot { box-shadow: 0 0 0 2px var(--panel), inset 0 0 0 1px var(--panel), inset 0 0 0 3px var(--tone); }
    .stop:not(:disabled):hover .dot { scale: 1.2; }
    svg { flex: none; inline-size: .5rem; block-size: .5rem; fill: currentColor; }
    .list { position: fixed; inset: auto var(--space-4) calc(var(--dock-height, 3rem) + var(--space-8)) auto; margin: 0; padding: var(--space-2);
      max-inline-size: min(26rem, calc(100vw - 2rem)); border: 1px solid var(--hairline); background: var(--panel); color: var(--ink);
      box-shadow: var(--shadow-overlay); }
    @supports (position-area: block-start) { .list { inset: auto; position-area: block-start span-inline-end;
      position-try-fallbacks: block-start span-inline-start; margin-block-end: var(--space-1); } }
    ul { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; }
    .list button { display: flex; align-items: center; gap: var(--space-2); color: var(--tone); inline-size: 100%; min-block-size: 2rem; padding: var(--space-1) var(--space-2);
      border: 0; border-radius: var(--radius-control); background: none; font: inherit; text-align: start; cursor: pointer; }
    .list .data { color: var(--ink); }
    .list button:hover { background: var(--hairline); }
    .caption { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: start; cursor: pointer; min-block-size: 1.5rem; grid-area: caption; margin: 0; font-size: var(--text-sm); overflow-wrap: anywhere; }
    .caption-detail { position: fixed; inset: auto var(--space-4) calc(var(--dock-height, 3rem) + var(--space-8)); margin: 0; padding: var(--space-3); border: 1px solid var(--hairline); background: var(--panel); color: var(--ink); box-shadow: var(--shadow-overlay); }
    .caption svg { margin-inline-end: var(--space-2); color: var(--tone); }
    @media (max-width: 767.98px) { .caption { min-inline-size: 0; overflow: hidden; white-space: normal; font-size: var(--text-xs); min-block-size: 1.5rem; } }
  `,
})
export class RouteStrip {
  readonly band = input(false);
  readonly source = input.required<ReplaySource>();
  readonly drawingCursor = input<number | null>(null);
  readonly incidents = input.required<readonly Incident[]>();
  /** A stop or list row moved to this incident. Slider moves are not re-emitted: assistive tech reads the slider's value text. */
  readonly jumped = output<Incident>();
  protected readonly severity = SEVERITY;
  protected readonly marks = STATUS_MARKS;
  protected readonly near = signal<IncidentStop | null>(null);
  private readonly width = signal(0);
  private readonly line = viewChild.required<ElementRef<HTMLElement>>('line');
  protected readonly stops = computed(() => clusterStops(this.incidents(), this.source().total, this.width()));
  /** A grouped stop reads passed only when all its incidents are; partly passed says how many. */
  protected readonly drawn = computed(() => this.stops().map(stop => {
    const done = stop.items.filter(i => i.sequence <= this.source().cursor()).length;
    const passed = done === stop.items.length ? 'all' : done ? 'some' : 'none';
    return { ...stop, passed, aria: passed === 'some' ? `${stop.label}, ${done} of ${stop.items.length} passed` : stop.label };
  }));
  protected readonly closed = computed(() => this.source().connection() === 'closed');
  private readonly preview = signal<number | null>(null);
  protected readonly ratio = computed(() => (this.preview() ?? this.drawingCursor() ?? this.source().cursor()) / this.source().total);
  protected readonly valueText = linkedSignal({
    source: () => {
      const source = this.source();
      return { source, text: source.playback() === 'playing' ? null : positionText(source) };
    },
    computation: (current, previous): string => current.text ??
      (previous?.source.source === current.source ? previous.value : untracked(() => positionText(current.source))),
  });
  /** Next-stop display: the stop under focus or pointer, else the nearer of the last incident passed and the next ahead. */
  protected readonly caption = computed((): { text: string; tone?: Incident['tone'] } => {
    const say = (incident: Incident) => `${SEVERITY[incident.tone]} · ${incident.sentence}`;
    const near = this.near();
    if (near) {
      const more = near.items.length > 1 ? `, and ${near.items.length - 1} more` : '';
      return { text: `#${near.sequence} · ${say(near.items[0])}${more}`, tone: near.tone };
    }
    const cursor = this.source().cursor();
    const last = this.incidents().filter(i => i.sequence <= cursor).at(-1);
    const next = this.incidents().find(i => i.sequence > cursor);
    if (last && (!next || cursor - last.sequence <= next.sequence - cursor)) {
      // A duration, so no leading sign: "00:12.3 ago", never "+00:12.3 ago".
      const ago = replayOffset(this.source().projection().asOf, last.timestamp).replace(/^[+-]/, '');
      return { text: `Last stop #${last.sequence} · ${say(last)} · ${ago} ago`, tone: last.tone };
    }
    return next ? { text: `Next stop #${next.sequence} · ${say(next)}`, tone: next.tone } : { text: 'No incidents in this run' };
  });

  /** The latest drag position waiting for the next animation frame; one seek per frame at most. */
  private pending: { track: HTMLElement; x: number } | null = null;
  private frame: number | null = null;

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => { if (this.frame !== null) cancelAnimationFrame(this.frame); });
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) => this.width.set(Math.round(entry.contentRect.width)));
      observer.observe(this.line().nativeElement);
      destroy.onDestroy(() => observer.disconnect());
    });
  }

  protected key(event: KeyboardEvent): void {
    const source = this.source();
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? source.total
      : Object.hasOwn(STEPS, event.key) ? source.cursor() + STEPS[event.key] : null;
    if (target === null) return;
    event.preventDefault();
    this.move(Math.min(source.total, Math.max(0, target)));
  }
  protected press(event: PointerEvent): void {
    if (event.button !== 0 || this.closed()) return;
    this.cancelDrag();
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.point(event.currentTarget as HTMLElement, event.clientX);
  }
  /** Pointer moves can outrun the display; only the last position in each frame seeks. */
  protected drag(event: PointerEvent): void {
    const track = event.currentTarget as HTMLElement;
    if (event.buttons !== 1 || !track.hasPointerCapture?.(event.pointerId)) return;
    this.preview.set(this.pointerCursor(track, event.clientX));
    this.pending = { track, x: event.clientX };
    if (typeof requestAnimationFrame === 'undefined') { this.flush(); return; }
    this.frame ??= requestAnimationFrame(() => { this.frame = null; this.flush(); });
  }
  /** A cancelled or released drag drops the position still waiting for its frame. */
  protected cancelDrag(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.pending = null;
    this.preview.set(null);
  }
  protected finishDrag(): void { this.flush(); this.cancelDrag(); }
  private flush(): void {
    const pending = this.pending;
    this.pending = null;
    if (pending) this.point(pending.track, pending.x);
  }
  protected go(incident: Incident, event?: Event): void {
    (event?.target as HTMLElement | undefined)?.closest<HTMLElement>('[popover]')?.hidePopover?.();
    if (!this.closed()) this.source().seekToSequence(incident.sequence);
    this.jumped.emit(incident);
  }
  private point(track: HTMLElement, x: number): void {
    const cursor = this.pointerCursor(track, x);
    if (cursor !== null) { this.preview.set(cursor); this.move(Math.round(cursor)); }
  }
  private pointerCursor(track: HTMLElement, x: number): number | null {
    const box = track.getBoundingClientRect();
    return box.width > 0 ? Math.min(1, Math.max(0, (x - box.left) / box.width)) * this.source().total : null;
  }
  private move(cursor: number): void {
    if (!this.closed() && cursor !== this.source().cursor()) this.source().seek(cursor);
  }
}
