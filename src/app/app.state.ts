import { Location, PlatformLocation } from '@angular/common';
import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { messageReceipts } from './core/projections/selectors';
import { emptyProjection } from './core/projections/state';
import { SCENARIOS, selectScenario } from './core/transports/scenarios';
import { Incident, selectIncidents } from './features/replay/incidents';
import { ReplaySource } from './features/replay/replay-source';
import { loadScenario } from './features/replay/scenario';
import { DECK_FRESHNESS } from './shared/ui/view-config';
import { selectViews } from './shared/ui/view-selectors';

/**
 * `?scenario=` lives in location.search because it picks the data file, so loading one is a full load. The
 * hash keeps the route and a well-formed `?at=`; the new scenario drops it on load if it is past its last event.
 */
export function scenarioHref(id: string, pathname: string, path: string): string {
  const [route, query = ''] = path.split('?');
  const at = parseAt(new URLSearchParams(query).get('at'), Number.MAX_SAFE_INTEGER);
  return `${pathname}?scenario=${encodeURIComponent(id)}#${route || '/overview'}${at ? `?at=${at}` : ''}`;
}

/** A positive whole event number from `?at=`, or null; anything else is ignored. */
export function parseAt(value: string | null, total: number): number | null {
  const at = value !== null && /^\d{1,9}$/.test(value) ? Number(value) : NaN;
  return at > 0 && at <= total ? at : null;
}

/** One replay per shell. Routed views read the same source and derived views. */
@Injectable()
export class DeckState {
  readonly scenarios = SCENARIOS;
  readonly scenario = selectScenario(inject(PlatformLocation).search);
  readonly source = signal<ReplaySource | null>(null);
  readonly incidents = signal<readonly Incident[]>([]);
  readonly error = signal(false);
  private readonly freshness = inject(DECK_FRESHNESS);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  readonly views = computed(() => selectViews(this.source()?.projection() ?? emptyProjection(), this.freshness));
  /** The replay position kept in the hash query while paused or ended; absent while playing and at event 0. */
  readonly at = computed(() => {
    const source = this.source();
    return source && source.playback() !== 'playing' && source.cursor() > 0 ? source.cursor() : null;
  });
  readonly counts = computed(() => {
    const source = this.source();
    const { tasks } = this.views().kpis;
    return {
      fleet: this.views().machines.length,
      tasks: tasks.failed + tasks.blocked + tasks['awaiting approval'],
      inbox: source ? messageReceipts(source.projection()).filter(receipt => receipt.acknowledged === false).length : 0,
    };
  });

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => this.source()?.close());
    void loadScenario(this.scenario.url).then(scenario => {
      if (destroy.destroyed) return;
      const source = new ReplaySource(scenario);
      const at = parseAt(this.router.parseUrl(this.location.path()).queryParamMap.get('at'), source.total);
      if (at !== null) source.seek(at);
      this.incidents.set(selectIncidents(scenario.events, this.freshness));
      this.source.set(source);
    }).catch(() => { if (!destroy.destroyed) this.error.set(true); });
    effect(() => {
      const at = this.at();
      if (this.source()) untracked(() => this.writeAt(at));
    });
    let trigger = 'imperative';
    this.router.events.pipe(takeUntilDestroyed(destroy)).subscribe(event => {
      if (event instanceof NavigationStart) trigger = event.navigationTrigger ?? 'imperative';
      const source = this.source();
      if (!(event instanceof NavigationEnd) || !source) return;
      const wanted = parseAt(this.router.parseUrl(this.location.path()).queryParamMap.get('at'), source.total);
      // An in-app link that names a position moves the replay. Back, Forward and hash edits never rewind it
      // silently: the URL is rewritten to the position the deck shows.
      if (trigger === 'imperative' && wanted !== null && wanted !== source.cursor()) source.seek(wanted);
      else this.writeAt(this.at());
    });
  }

  private writeAt(at: number | null): void {
    const tree = this.router.parseUrl(this.location.path());
    const { at: current, ...rest } = tree.queryParams;
    if ((current ?? null) === (at === null ? null : String(at))) return;
    tree.queryParams = at === null ? rest : { ...rest, at: String(at) };
    void this.router.navigateByUrl(tree, { replaceUrl: true, scroll: 'manual' });
  }
}
