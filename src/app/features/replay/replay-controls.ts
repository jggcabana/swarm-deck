import { Component, computed, effect, input, signal, untracked } from '@angular/core';
import { ReplayTime } from '../../shared/ui/data-text';
import { Icon } from '../../shared/ui/icon';
import { Incident } from './incidents';
import { ReplaySource } from './replay-source';
import { positionText, RouteStrip } from './route-strip';

/** Shortcuts never fire while focus is in a field, on the slider or in a scrollable region that uses the arrows. */
const OWN_KEYS = 'input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=slider], [role=region][tabindex]';

@Component({
  selector: 'app-replay-controls',
  imports: [Icon, ReplayTime, RouteStrip],
  host: { role: 'region', 'aria-label': 'Replay', '(document:keydown)': 'shortcut($event)' },
  template: `
    <div class="transport" role="group" aria-label="Transport">
      <button type="button" class="button toggle" data-action="toggle" [disabled]="closed()" (click)="toggle()">
        <app-icon [name]="playing() ? 'pause' : 'play'" /><span class="label">{{ toggleLabel() }}</span></button>
      <button type="button" class="button button-quiet" data-action="back" aria-label="Step back" title="Step back (Left arrow)"
        [disabled]="closed() || source().cursor() === 0" (click)="back()"><app-icon name="step" class="mirror" /></button>
      <button type="button" class="button button-quiet" data-action="step" aria-label="Step forward" title="Step forward (Right arrow)"
        [disabled]="closed() || ended()" (click)="forward()"><app-icon name="step" /></button>
      <button type="button" class="button button-quiet" data-action="reset" aria-label="Reset" title="Reset to event 0"
        [disabled]="closed()" (click)="reset()"><app-icon name="reset" /></button>
    </div>
    <p class="position" data-position><span class="num"><span class="word">Event </span>{{ source().cursor() }} / {{ source().total }}
      @if (ended()) { <strong class="ended" data-ended>Ended</strong> }</span>
      <span class="visually-hidden">, at </span><app-replay-time [at]="source().projection().asOf ?? source().origin" [origin]="source().origin" /></p>
    <div class="speed" role="group" aria-label="Playback speed">
      @for (speed of speeds; track speed) {
        <button type="button" [attr.aria-pressed]="source().speed() === speed" [attr.data-speed]="speed"
          [disabled]="closed()" (click)="source().setSpeed(speed)">{{ speed }}x</button>
      }
    </div>
    <button type="button" class="button button-quiet keys" popovertarget="replay-shortcuts" data-action="shortcuts">
      <span class="wide">Shortcuts</span><span class="narrow">Keys</span></button>
    <div id="replay-shortcuts" class="popover" popover>
      <h2>Keyboard shortcuts</h2>
      <dl>
        <dt><kbd>Space</kbd></dt><dd>Play or pause; replay from the start once ended</dd>
        <dt><kbd>Left arrow</kbd> <kbd>Right arrow</kbd></dt><dd>Step back or forward</dd>
        <dt><kbd>[</kbd> <kbd>]</kbd></dt><dd>Previous or next incident</dd>
      </dl>
      <p>On the route strip, the arrows, Page Up, Page Down, Home and End move the position. Shortcuts are off while you type in a field.</p>
    </div>
    <app-route-strip [source]="source()" [incidents]="incidents()" (jumped)="announce()" />
    @if (closed()) { <p role="alert" class="alert">Replay disconnected. Reload to reconnect.</p> }
    <p class="visually-hidden" role="status" data-announcer>{{ announcement() }}</p>
  `,
  styles: `
    :host { display: grid; grid-template-columns: auto auto auto 1fr auto auto;
      grid-template-areas: "transport position time . speed keys" "strip strip strip strip strip strip" "caption caption caption caption caption caption";
      align-items: center; gap: var(--space-1) var(--space-4); padding: var(--space-2) var(--space-4);
      border-block-end: 1px solid var(--hairline); background: var(--panel); }
    .transport { grid-area: transport; }
    .position { display: contents; }
    .num { grid-area: position; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 var(--space-2); font-weight: var(--weight-semibold); }
    app-replay-time { grid-area: time; color: var(--ink-2); }
    .speed { grid-area: speed; }
    .keys { grid-area: keys; justify-self: end; padding: 0 var(--space-2); }
    .narrow { display: none; }
    .transport, .speed { display: flex; align-items: center; gap: var(--space-1); }
    .toggle { min-inline-size: 5.5rem; }
    .mirror { transform: scaleX(-1); }
    .ended { color: var(--ink-2); font-weight: var(--weight-semibold); }
    .speed { gap: 0; }
    .speed button { min-block-size: 2rem; min-inline-size: 2rem; padding: 0 var(--space-2); border: 1px solid var(--edge);
      background: var(--panel); color: var(--ink); font: inherit; font-weight: var(--weight-semibold); cursor: pointer;
      transition: background-color var(--duration-fast) var(--ease-out); }
    .speed button + button { margin-inline-start: -1px; }
    .speed button:first-child { border-start-start-radius: var(--radius-control); border-end-start-radius: var(--radius-control); }
    .speed button:last-child { border-start-end-radius: var(--radius-control); border-end-end-radius: var(--radius-control); }
    .speed button[aria-pressed=true] { background: var(--ink); border-color: var(--ink); color: var(--panel); }
    .speed button:disabled { color: var(--ink-2); cursor: default; }
    .speed button:focus-visible { position: relative; z-index: 1; }
    /* Below the masthead at the right, clear of the strip. */
    .popover { position: fixed; inset: var(--masthead, 9.5rem) var(--space-4) auto auto; margin: var(--space-1) 0 0; padding: var(--space-4);
      max-inline-size: min(22rem, calc(100vw - 2rem)); border: 1px solid var(--hairline); background: var(--panel);
      color: var(--ink); box-shadow: var(--shadow-overlay); }
    h2 { margin: 0 0 var(--space-3); font-size: var(--text-base); }
    dl { display: grid; grid-template-columns: auto 1fr; gap: var(--space-2) var(--space-4); margin: 0; }
    dt, dd { margin: 0; }
    kbd { padding: 0 var(--space-1); border: 1px solid var(--edge); border-radius: var(--radius-control); font: inherit;
      font-size: var(--text-sm); font-weight: var(--weight-semibold); white-space: nowrap; }
    .popover p { margin: var(--space-3) 0 0; color: var(--ink-2); font-size: var(--text-sm); }
    .alert { grid-column: 1 / -1; margin: 0; color: var(--state-error); font-weight: var(--weight-semibold); }
    /* 390 px: transport, position and Keys on one row; the strip, then caption, time and speed under it. */
    @media (max-width: 767.98px) {
      :host { grid-template-columns: auto 1fr auto auto; column-gap: var(--space-3); padding-inline: var(--space-3);
        grid-template-areas: "transport position position keys" "strip strip strip strip" "caption caption time speed"; }
      .toggle { min-inline-size: 2rem; justify-content: center; padding: 0; }
      .toggle .label, .word { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      .wide { display: none; }
      .narrow { display: inline; }
    }
  `,
})
export class ReplayControls {
  readonly source = input.required<ReplaySource>();
  readonly incidents = input<readonly Incident[]>([]);
  readonly speeds = [1, 2, 5] as const;
  /** Polite and sparse: set on pause, end and seek, never per event while playing. */
  readonly announcement = signal('');
  protected readonly playing = computed(() => this.source().playback() === 'playing');
  protected readonly ended = computed(() => this.source().playback() === 'ended');
  protected readonly closed = computed(() => this.source().connection() === 'closed');
  protected readonly toggleLabel = computed(() => this.playing() ? 'Pause' : this.ended() ? 'Replay from start' : 'Play');

  constructor() {
    let previous: string | undefined;
    effect(() => {
      const mode = this.source().playback();
      if (previous === 'playing' && mode === 'ended') untracked(() => this.announce('Replay ended'));
      previous = mode;
    });
  }

  toggle(): void {
    if (this.playing()) {
      this.source().pause();
      this.announce('Paused');
      return;
    }
    if (this.ended()) this.source().seek(0);
    this.source().play();
  }
  back(): void {
    if (this.closed() || this.source().cursor() === 0) return;
    this.source().seek(this.source().cursor() - 1);
    this.announce();
  }
  forward(): void {
    if (this.closed() || this.ended()) return;
    this.source().step();
    this.announce();
  }
  reset(): void {
    if (this.closed()) return;
    this.source().reset();
    this.announce();
  }
  /** `[` and `]`: the previous or next incident event, from the incident list rather than the drawn clusters. */
  jump(direction: -1 | 1): void {
    const cursor = this.source().cursor();
    const sequences = this.incidents().map(incident => incident.sequence);
    const target = direction > 0 ? sequences.find(s => s > cursor) : sequences.filter(s => s < cursor).at(-1);
    if (this.closed() || target === undefined) return;
    this.source().seek(target);
    this.announce();
  }
  announce(prefix?: string): void {
    this.announcement.set(`${prefix ? `${prefix}. ` : ''}${positionText(this.source())}`);
  }

  protected shortcut(event: KeyboardEvent): void {
    const target = event.target instanceof Element ? event.target : null;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || this.closed() ||
        target?.closest(OWN_KEYS)) return;
    // Space keeps its native meaning on buttons and links; Home keeps scrolling the page.
    if (event.key === ' ' && !target?.closest('button, a[href], summary, [role=button]')) this.toggle();
    else if (event.key === 'ArrowLeft') this.back();
    else if (event.key === 'ArrowRight') this.forward();
    else if (event.key === '[' || event.key === ']') this.jump(event.key === '[' ? -1 : 1);
    else return;
    event.preventDefault();
  }
}
