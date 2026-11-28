import { Location, PlatformLocation } from '@angular/common';
import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { messageReceipts } from './core/projections/selectors';
import { emptyProjection } from './core/projections/state';
import { scenarioParam, SCENARIOS, selectScenario } from './core/transports/scenarios';
import { Incident, selectIncidents } from './features/replay/incidents';
import { ReplaySource } from './features/replay/replay-source';
import { loadScenario } from './features/replay/scenario';
import { DECK_FRESHNESS } from './shared/ui/view-config';
import { selectViews } from './shared/ui/view-selectors';

/**
 * `?scenario=` lives in location.search because it picks the data file, so loading one is a full load. The hash
 * keeps the route only: sequence numbers, and so `?at=`, do not map from one run to another.
 */
export function scenarioHref(id: string, pathname: string, path: string): string {
  return `${pathname}?scenario=${encodeURIComponent(id)}#${path.split('?')[0] || '/overview'}`;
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
  private readonly platform = inject(PlatformLocation);
  readonly scenario = selectScenario(this.platform.search, this.platform.hash);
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
    this.keepScenario();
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
    let trigger = 'imperative', restored = false;
    this.router.events.pipe(takeUntilDestroyed(destroy)).subscribe(event => {
      if (event instanceof NavigationStart) { trigger = event.navigationTrigger ?? 'imperative'; restored = !!event.restoredState; }
      const source = this.source();
      if (!(event instanceof NavigationEnd) || !source) return;
      const wanted = parseAt(this.router.parseUrl(this.location.path()).queryParamMap.get('at'), source.total);
      // An in-app link or a URL typed into the open tab (a new history entry, so no restored router state) moves the
      // replay. Back and Forward restore an older entry and never rewind it silently: the URL is rewritten instead.
      const named = trigger === 'imperative' || !restored;
      if (named && wanted !== null && wanted !== source.cursor()) source.seek(wanted);
      else this.writeAt(this.at());
    });
  }

  /** A scenario named only in the hash query moves to the search, where every URL the deck writes keeps it. */
  private keepScenario(): void {
    const { search, hash, pathname } = this.platform;
    const id = scenarioParam(search, hash);
    if (id === null || new URLSearchParams(search).has('scenario')) return;
    const tree = this.router.parseUrl(this.location.path());
    const { scenario: _scenario, ...rest } = tree.queryParams;
    tree.queryParams = rest;
    const params = new URLSearchParams(search);
    params.set('scenario', id);
    this.platform.replaceState(this.platform.getState(), '', `${pathname}?${params}#${this.router.serializeUrl(tree)}`);
  }

  private writeAt(at: number | null): void {
    const tree = this.router.parseUrl(this.location.path());
    const { at: current, ...rest } = tree.queryParams;
    if ((current ?? null) === (at === null ? null : String(at))) return;
    tree.queryParams = at === null ? rest : { ...rest, at: String(at) };
    void this.router.navigateByUrl(tree, { replaceUrl: true, scroll: 'manual' });
  }
}
