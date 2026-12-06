import { Component, ElementRef, effect, input, output, untracked, viewChild } from '@angular/core';
import { fleetModel, toFleetData } from '@swarmviz/core';
import type { AgentState, EntityRef, FleetState } from '@swarmviz/core';
import { defineSwarmVizElements } from '@swarmviz/elements';
import type { SvzFleetElement } from '@swarmviz/elements';
import { createRelayAdapter } from '@swarmviz/relay';
import { DeckSource } from '../../core/transports/deck-source';
import { nodeAddress } from './fleet-selectors';

/** The table node a stage selection maps to: a machine, or the controller above a sub-agent. Messages and nulls map to nothing. */
export function stageNode(ref: EntityRef | null, agents: ReadonlyMap<string, AgentState>): string | null {
  if (!ref) return null;
  if (ref.kind === 'machine') return ref.id;
  if (ref.kind !== 'agent') return null;
  let agent = agents.get(ref.id);
  for (let hops = 0; agent?.parentId !== undefined && hops < 16; hops++) agent = agents.get(agent.parentId);
  return agent ? nodeAddress(agent.machineId, agent.id) : null;
}

/**
 * The SwarmViz Fleet stage (DCK-031). Deck's own event stream feeds `<svz-fleet>` through the Relay adapter; there is
 * no second reducer and no data of its own, so live shows only live events and replay shows only the recorded run.
 * The element is created here (not templated) so no CUSTOM_ELEMENTS_SCHEMA is needed; removing it disposes the scene.
 */
@Component({
  selector: 'app-fleet-stage',
  styleUrl: './fleet-stage.css',
  template: `
    <section class="stage" aria-labelledby="fleet-stage-heading">
      <header>
        <h3 id="fleet-stage-heading">Stage</h3>
        <span class="source">{{ source().kind === 'live' ? 'Live relay' : 'Recorded Relay run' }}</span>
      </header>
      <div #host class="host"></div>
    </section>
  `,
})
export class FleetStage {
  readonly source = input.required<DeckSource>();
  /** Heartbeat age, in ms, after which the stage draws an agent as stale; follows Deck's freshness for the mode. */
  readonly staleAfterMs = input<number>();
  /** The table node address for a stage selection. */
  readonly selected = output<string>();
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');

  constructor() {
    defineSwarmVizElements();
    const dark = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
    effect(onCleanup => {
      const source = this.source();
      const staleAfterMs = this.staleAfterMs();
      const host = this.host().nativeElement;
      untracked(() => onCleanup(this.mount(source, host, staleAfterMs, dark)));
    });
  }

  private mount(source: DeckSource, host: HTMLElement, staleAfterMs: number | undefined, dark: MediaQueryList | null): () => void {
    const element = document.createElement('svz-fleet') as SvzFleetElement;
    const theme = () => element.setAttribute('data-svz-theme', dark?.matches ? 'dark' : 'light');
    theme();
    // Staleness follows the stream's clock: replay time in replay, the wall clock live. Never Date.now() in replay.
    const origin = source.origin ? Date.parse(source.origin) : 0;
    const now = (): number => {
      if (source.kind === 'live') return source.now();
      const asOf = Date.parse(source.projection().asOf ?? '');
      return Number.isFinite(asOf) ? asOf : origin;
    };
    element.style.blockSize = 'clamp(16rem, 42vh, 26rem)';
    element.options = { motion: 'auto', now, ...(staleAfterMs ? { staleAfterMs } : {}) };
    element.addEventListener('svz-select', event => {
      const node = stageNode((event as CustomEvent<EntityRef | null>).detail, element.state.agents);
      if (node !== null) this.selected.emit(node);
    });

    const adapter = createRelayAdapter();
    let unsubscribe: (() => void) | null = null;
    // Catch-up is folded into one state for setData (no motion); events after it go through push (motion).
    const hydrate = (): void => {
      unsubscribe?.();
      adapter.reset();
      let state: FleetState = fleetModel.empty();
      let caughtUp = false;
      unsubscribe = source.subscribe(0, {
        next: envelope => {
          const events = adapter.ingest(envelope);
          if (!caughtUp) for (const event of events) state = fleetModel.reduce(state, event);
          else if (events.length) element.push(...events);
        },
        reset: () => hydrate(),
      });
      caughtUp = true;
      element.data = toFleetData(state);
    };
    const visibility = (): void => { element.hidden = document.hidden; };
    const scheme = (): void => { theme(); element.refreshTheme(); };
    visibility();
    host.append(element);
    hydrate();
    document.addEventListener('visibilitychange', visibility);
    dark?.addEventListener('change', scheme);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      dark?.removeEventListener('change', scheme);
      unsubscribe?.();
      element.remove();
    };
  }
}
