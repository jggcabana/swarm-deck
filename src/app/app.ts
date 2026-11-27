import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { emptyProjection } from './core/projections/state';
import { ReplayControls } from './features/replay/replay-controls';
import { ReplaySource } from './features/replay/replay-source';
import { loadScenario } from './features/replay/scenario';
import { Overview } from './features/overview/overview';
import { Topology } from './features/topology/topology';
import { Communications } from './features/communications/communications';
import { Tasks } from './features/tasks/tasks';
import { DECK_FRESHNESS } from './shared/ui/view-config';
import { selectViews } from './shared/ui/view-selectors';
import { SCENARIOS, selectScenario } from './core/transports/scenarios';

@Component({
  selector: 'app-root',
  imports: [ReplayControls, Overview, Topology, Communications, Tasks],
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  readonly source = signal<ReplaySource | null>(null);
  readonly error = signal(false);
  readonly scenarios = SCENARIOS;
  readonly scenario = selectScenario(globalThis.location?.search ?? '');
  private readonly freshness = inject(DECK_FRESHNESS);
  readonly views = computed(() => selectViews(this.source()?.projection() ?? emptyProjection(), this.freshness));

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => this.source()?.close());
    void loadScenario(this.scenario.url).then(scenario => {
      if (!destroy.destroyed) this.source.set(new ReplaySource(scenario));
    }).catch(() => { if (!destroy.destroyed) this.error.set(true); });
  }
}
