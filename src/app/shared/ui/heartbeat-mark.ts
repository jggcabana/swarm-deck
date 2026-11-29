import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { DeckState } from '../../app.state';
import { QUIET_FRAME } from './event-motion';
import { reducedMotion } from './reduced-motion';
import { DECK_FRESHNESS } from './view-config';

@Component({ selector: 'app-heartbeat-mark', template: `
  @if (fresh()) {
    @for (key of [machine() + ':' + timestamp()]; track key) {
      <svg class="heartbeat-mark" role="img" aria-label="Fresh heartbeat" viewBox="0 0 12 12">
        <circle cx="6" cy="6" r="2" />
        @if (pulse() === key && done() !== key) {
          <circle class="heartbeat-report" cx="6" cy="6" r="4.5" (animationend)="done.set(key)" />
        }
      </svg>
    }
  }`, styles: `:host { display: inline-flex; vertical-align: middle; }
    svg { inline-size: 1rem; block-size: 1rem; background: var(--panel); fill: var(--state-in-service); }
    .heartbeat-report { fill: none; stroke: var(--state-in-service); stroke-width: 1; stroke-dasharray: 29; }`,
})
export class HeartbeatMark {
  readonly machine = input.required<string>(); readonly timestamp = input<string | undefined>(); readonly state = input.required<string>();
  private readonly deck = inject(DeckState, { optional: true });
  private readonly fallback = inject(DECK_FRESHNESS);
  private readonly reduced = reducedMotion();
  protected readonly done = signal('');
  protected readonly fresh = computed(() => {
    const at = Date.parse(this.timestamp() ?? '');
    const now = this.deck?.now?.() ?? at;
    const timeout = this.deck?.freshness?.().heartbeatTimeoutMs ?? this.fallback.heartbeatTimeoutMs;
    return this.state() === 'online' && Number.isFinite(at) && now >= at && now - at < timeout;
  });
  protected readonly pulse = linkedSignal({
    source: () => ({ key: this.machine() + ':' + this.timestamp(), timestamp: this.timestamp(), machine: this.machine(),
      frame: this.deck?.motion?.frame() ?? QUIET_FRAME, fresh: this.fresh(), reduced: this.reduced() }),
    computation: (current, previous): string | null => {
      if (!previous || current.reduced || !current.fresh || !current.frame.arrival || current.frame.epoch !== previous.source.frame.epoch) return null;
      if (previous && current.frame.epoch === previous.source.frame.epoch && current.key === previous.source.key) return previous.value;
      return current.frame.heartbeats.get(current.machine) === current.timestamp ? current.key : null;
    },
  });
  constructor() { effect(() => { this.pulse(); }); }
}
