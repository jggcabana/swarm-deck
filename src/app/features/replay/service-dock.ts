import { afterNextRender, Component, computed, DestroyRef, DOCUMENT, ElementRef, inject, signal, viewChild } from '@angular/core';
import { DeckState, scenarioHref } from '../../app.state';
import { PlatformLocation } from '@angular/common';
import { HeartbeatMark } from '../../shared/ui/heartbeat-mark';
import { Icon } from '../../shared/ui/icon';
import { STATUS_MARKS } from '../../shared/ui/status-label';
import { ReplayControls } from './replay-controls';

export const DOCK_CHOICE = 'swarm-deck.service-dock';
function storedExpanded(): boolean {
  try { return globalThis.localStorage?.getItem(DOCK_CHOICE) === 'expanded'; } catch { return false; }
}

/** One persistent surface for the replay transport or the live connection. No transport state is owned here. */
@Component({
  selector: 'app-service-dock', imports: [HeartbeatMark, ReplayControls, Icon],
  host: { id: 'service-dock', role: 'region', tabindex: '-1', '[attr.aria-label]': 'deck.live() ? "Live connection" : "Replay controls"',
    '[attr.data-expanded]': 'expanded()', '(keydown.escape)': 'escape($event)' },
  template: `
    <button #chevron type="button" class="expand" aria-controls="dock-content" [attr.aria-expanded]="expanded()"
      [attr.aria-label]="expanded() ? 'Collapse service dock' : 'Expand service dock'" (click)="toggle()">
      <app-icon name="chevron" [style.transform]="expanded() ? 'rotate(0deg)' : 'rotate(180deg)'" /></button>
    <div id="dock-content">
      @if (deck.replay(); as replay) {
        <app-replay-controls [source]="replay" [incidents]="deck.incidents()" [compact]="!expanded()" />
      } @else if (deck.live(); as live) {
        <div class="live-pill" aria-label="Live relay status" tabindex="0" [attr.data-state]="live.connection()">
          <strong><svg viewBox="0 0 10 10" aria-hidden="true" [attr.data-tone]="status().tone"><path [attr.d]="marks[status().tone]" /></svg>
            Live · {{ status().word }}
            @if (liveBeat(); as beat) { <app-heartbeat-mark [machine]="beat.machineId" [timestamp]="beat.timestamp"
              [state]="beat.online ? 'online' : 'offline'" /> }
          </strong><span class="num">{{ lastEventAge() }}</span>
        </div>
        <div class="details" [attr.inert]="expanded() ? null : ''"><div class="detail-content">
          <p class="num">{{ live.eventCount() }} events@if (live.skippedEvents()) { · {{ live.skippedEvents() }} invalid events skipped }</p>
          <p>Relay: 127.0.0.1:5080 via dev proxy · Poll interval: 1 second</p>
          <a [href]="recordedHref()">Recorded runs</a>
        </div></div>
        @if (deck.connectionNotice(); as notice) {
          <p role="alert" class="connection-alert" data-connection-alert [class.visually-hidden]="!expanded()">{{ notice }}</p>
        }
      } @else if (deck.error()) {
        <div role="alert" class="loading">Replay unavailable.<span class="error-detail"> The scenario file did not load.</span>
          <button type="button" class="button" (click)="reload()">Reload</button></div>
      } @else { <p class="loading" role="status">Loading {{ deck.scenario.name }}…</p> }
    </div>
  `,
  styleUrl: './service-dock.css',
})
export class ServiceDock {
  readonly deck = inject(DeckState);
  readonly expanded = signal(storedExpanded());
  protected readonly liveBeat = computed(() => {
    const beat = this.deck.motion?.frame().lastBeat;
    if (!beat) return null;
    return { ...beat, online: this.status().word === 'Connected' && this.deck.views().machines.some(machine => machine.id === beat.machineId && machine.status === 'online') };
  });
  protected readonly marks = STATUS_MARKS;
  private readonly document = inject(DOCUMENT);
  private readonly platform = inject(PlatformLocation);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly chevron = viewChild.required<ElementRef<HTMLButtonElement>>('chevron');
  protected readonly status = computed(() => {
    const live = this.deck.live();
    if (live?.error() || live?.connection() === 'closed') return { word: 'Not connected', tone: 'error' } as const;
    switch (live?.connection()) {
      case 'connected': return { word: 'Connected', tone: 'in-service' } as const;
      case 'lagging': return live.lastSuccess() === null
        ? { word: 'Not connected', tone: 'error' } as const
        : { word: 'Lagging', tone: 'warning' } as const;
      default: return { word: 'Connecting', tone: 'unknown' } as const;
    }
  });
  protected readonly lastEventAge = computed(() => {
    const live = this.deck.live(), last = live?.lastEvent();
    return last == null ? 'No events yet' : `last event ${Math.max(0, Math.floor((live!.now() - last) / 1000))}s ago`;
  });

  constructor() {
    const destroy = inject(DestroyRef);
    const root = this.document.documentElement;
    const previous = root.style.getPropertyValue('--dock-height');
    afterNextRender(() => {
      const measure = () => {
        const height = Math.ceil(this.host.getBoundingClientRect().height);
        root.style.setProperty('--dock-height', `${height}px`);
        const focused = this.document.activeElement;
        if (focused instanceof HTMLElement && focused.closest('main') &&
            focused.getBoundingClientRect().bottom > globalThis.innerHeight - height - 16)
          focused.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      };
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(this.host);
      destroy.onDestroy(() => observer.disconnect());
    });
    destroy.onDestroy(() => {
      if (previous) root.style.setProperty('--dock-height', previous);
      else root.style.removeProperty('--dock-height');
    });
  }
  toggle(): void { this.setExpanded(!this.expanded()); }
  private setExpanded(on: boolean): void {
    if (!on) for (const popover of this.host.querySelectorAll<HTMLElement>('[popover]')) {
      try { popover.hidePopover?.(); } catch { /* already closed */ }
    }
    this.expanded.set(on);
    try { globalThis.localStorage?.setItem(DOCK_CHOICE, on ? 'expanded' : 'collapsed'); } catch { /* keep the choice for this page */ }
  }
  protected escape(event: Event): void {
    if (!this.expanded()) return;
    event.preventDefault(); event.stopPropagation();
    this.setExpanded(false);
    this.chevron().nativeElement.focus();
  }
  protected recordedHref(): string { return scenarioHref('fleet', this.platform.pathname, '/overview'); }
  protected reload(): void { globalThis.location.reload(); }
}
