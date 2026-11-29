import { Component, computed, DestroyRef, DOCUMENT, effect, ElementRef, inject, input, signal, untracked } from '@angular/core';
import { ReplayTime } from '../../shared/ui/data-text';
import { STATUS_MARKS } from '../../shared/ui/status-label';
import { Icon } from '../../shared/ui/icon';
import { Incident } from './incidents';
import { ReplaySource } from './replay-source';
import { positionText, RouteStrip, SEVERITY } from './route-strip';

/** Shortcuts never fire while focus is in a field, on the slider or in a scrollable region that uses the arrows. */
const OWN_KEYS = 'input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=slider], [role=region][tabindex]:not(app-service-dock)';
const SINGLE_KEYS = 'swarm-deck.single-key-shortcuts';
/** The single-key switch (WCAG 2.1.4); storage may be missing or blocked, and then the default, on, holds. */
function storedSingleKeys(): boolean {
  try { return globalThis.localStorage?.getItem(SINGLE_KEYS) !== 'off'; } catch { return true; }
}

@Component({
  selector: 'app-replay-controls',
  imports: [Icon, ReplayTime, RouteStrip],
  host: { role: 'region', 'aria-label': 'Replay', '[attr.data-compact]': 'compact()', '(document:keydown)': 'shortcut($event)' },
  template: `
    <div class="primary">
      <button type="button" class="button toggle" data-action="toggle" [disabled]="closed()" (click)="toggle()">
        <app-icon [name]="playing() ? 'pause' : 'play'" /><span class="label">{{ toggleLabel() }}</span></button>
      <p class="position num" data-position><span class="visually-hidden">Event </span>#{{ source().cursor() }} / {{ source().total }}
        @if (ended()) { <strong data-ended>Ended</strong> }</p>
      <span class="next num" role="img" [attr.aria-label]="upcoming().length ? upcoming().length + ' upcoming incidents. Next: ' + upcoming()[0].sentence : 'No upcoming incidents'">
        <svg viewBox="0 0 10 10" aria-hidden="true" [attr.data-tone]="upcoming()[0]?.tone ?? 'neutral'"><path [attr.d]="marks[upcoming()[0]?.tone ?? 'neutral']" /></svg>
        <span>{{ upcoming().length }}</span>
      </span>
    </div>
    <div class="details" [attr.inert]="compact() ? '' : null"><div class="detail-clip"><div class="detail-content">
      <div class="transport" role="group" aria-label="Transport">
        <button type="button" class="button button-quiet" data-action="back" aria-label="Step back" title="Step back (Left arrow)"
          [disabled]="closed() || source().cursor() === 0" (click)="back()"><app-icon name="step" class="mirror" /></button>
        <button type="button" class="button button-quiet" data-action="step" aria-label="Step forward" title="Step forward (Right arrow)"
          [disabled]="closed() || ended()" (click)="forward()"><app-icon name="step" /></button>
        <button type="button" class="button button-quiet" data-action="reset" aria-label="Reset" title="Reset to event 0"
          [disabled]="closed()" (click)="reset()"><app-icon name="reset" /></button>
      </div>
      <app-replay-time [at]="drawingTime()" [origin]="source().origin" />
      <div class="speed" role="group" aria-label="Playback speed">
        @for (speed of speeds; track speed) {
          <button type="button" [attr.aria-pressed]="source().speed() === speed" [attr.data-speed]="speed"
            [disabled]="closed()" (click)="source().setSpeed(speed)">{{ speed }}x</button>
        }
      </div>
      <button type="button" class="button button-quiet keys" popovertarget="replay-shortcuts" data-action="shortcuts">Keys</button>
    <div id="replay-shortcuts" class="popover" popover>
      <h2>Keyboard shortcuts</h2>
      <dl>
        <dt><kbd>Space</kbd></dt><dd>Play or pause; replay from the start once ended</dd>
        <dt><kbd>Left arrow</kbd> <kbd>Right arrow</kbd></dt><dd>Step back or forward</dd>
        <dt><kbd>[</kbd> <kbd>]</kbd></dt><dd>Previous or next incident</dd>
      </dl>
      <label class="switch"><input #single type="checkbox" role="switch" data-single-keys [checked]="singleKeys()"
        (change)="setSingleKeys(single.checked)" /><span>Single-key shortcuts</span></label>
      <p>The switch covers Space, [ and ]; the arrow keys always work. On the route strip, the arrows, Page Up, Page Down,
        Home and End move the position. Shortcuts are off while you type in a field.</p>
    </div>
      <app-route-strip [band]="true" [source]="source()" [drawingCursor]="drawing()?.cursor ?? null" [incidents]="incidents()" (jumped)="announceIncident($event)" />
    </div></div></div>
    @if (closed()) { <p role="alert" class="alert" [class.visually-hidden]="compact()">Replay disconnected. Reload to reconnect.</p> }
    <p class="visually-hidden" role="status" data-announcer>{{ announcement() }}</p>
  `,
  styleUrl: './replay-controls.css',

})
export class ReplayControls {
  readonly source = input.required<ReplaySource>();
  readonly compact = input(false);
  protected readonly marks = STATUS_MARKS;
  protected readonly upcoming = computed(() => this.incidents().filter(i => i.sequence > this.source().cursor()));
  readonly incidents = input<readonly Incident[]>([]);
  readonly speeds = [1, 2, 5] as const;
  /** Polite and sparse: set on pause, end and seek, never per event while playing. */
  readonly announcement = signal('');
  protected readonly playing = computed(() => this.source().playback() === 'playing');
  protected readonly ended = computed(() => this.source().playback() === 'ended');
  protected readonly closed = computed(() => this.source().connection() === 'closed');
  protected readonly toggleLabel = computed(() => this.playing() ? 'Pause' : this.ended() ? 'Replay from start' : 'Play');
  readonly singleKeys = signal(storedSingleKeys());
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly drawing = signal<ReturnType<ReplaySource['drawingPosition']> | null>(null);
  protected readonly drawingTime = computed(() => {
    const position = this.drawing(), source = this.source();
    if (!position) return source.projection().asOf ?? source.origin;
    const origin = Date.parse(source.origin);
    return new Date(origin + Math.floor((position.time - origin) / 100) * 100).toISOString();
  });

  constructor() {
    const document = inject(DOCUMENT), destroy = inject(DestroyRef);
    const preference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    const reduced = signal(preference?.matches ?? false), visible = signal(!document.hidden);
    const motion = () => reduced.set(preference?.matches ?? false);
    const visibility = () => visible.set(!document.hidden);
    preference?.addEventListener?.('change', motion);
    document.addEventListener('visibilitychange', visibility);
    destroy.onDestroy(() => {
      preference?.removeEventListener?.('change', motion);
      document.removeEventListener('visibilitychange', visibility);
    });
    const animating = computed(() => {
      const source = this.source();
      return !reduced() && visible() && source.playback() === 'playing' && source.connection() !== 'closed';
    });
    // Rebase after every authoritative seek, event or speed change; outside playback the cursor is authoritative.
    effect(() => {
      const source = this.source(), on = animating();
      source.projection(); source.speed();
      untracked(() => this.drawing.set(on ? source.drawingPosition() : null));
    });
    // The frame loop tracks only whether it should run, so per-event re-renders never cancel it.
    effect(onCleanup => {
      const source = this.source();
      if (!animating() || typeof requestAnimationFrame === 'undefined') return;
      let frame = 0, running = true;
      const draw = () => {
        if (!running) return;
        this.drawing.set(source.drawingPosition());
        frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
      onCleanup(() => { running = false; cancelAnimationFrame(frame); });
    });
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
    this.source().seekToSequence(target);
    this.announceIncident(this.incidents().find(incident => incident.sequence === target)!);
  }
  setSingleKeys(on: boolean): void {
    this.singleKeys.set(on);
    try { globalThis.localStorage?.setItem(SINGLE_KEYS, on ? 'on' : 'off'); } catch { /* the choice lasts for this page */ }
  }
  /** A jump names the incident it landed on, then the position. */
  announceIncident(incident: Incident): void {
    this.announce(`${SEVERITY[incident.tone]}: ${incident.sentence}`);
  }
  announce(prefix?: string): void {
    this.announcement.set(`${prefix ? `${prefix}. ` : ''}${positionText(this.source())}`);
  }

  protected shortcut(event: KeyboardEvent): void {
    const target = event.target instanceof Element ? event.target : null;
    if (this.host.closest('[inert]') || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || this.closed() ||
        target?.closest(OWN_KEYS)) return;
    // Character keys (Space, [ and ]) obey the switch. Where the Keys button is hidden (coarse pointers) the switch is out
    // of reach, so they act only while focus is inside the replay bar (the 2.1.4 focus exception).
    const coarse = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
    if (event.key.length === 1 && (!this.singleKeys() || (coarse && !(target && this.host.contains(target))))) return;
    // Space keeps its native meaning on buttons and links; Home keeps scrolling the page.
    if (event.key === ' ' && !target?.closest('button, a[href], summary, [role=button]')) this.toggle();
    else if (event.key === 'ArrowLeft') this.back();
    else if (event.key === 'ArrowRight') this.forward();
    else if (event.key === '[' || event.key === ']') this.jump(event.key === '[' ? -1 : 1);
    else return;
    event.preventDefault();
  }
}
