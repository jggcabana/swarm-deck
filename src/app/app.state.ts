import { Location, PlatformLocation } from '@angular/common';
import { computed, DestroyRef, effect, inject, Injectable, InjectionToken, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { environment } from '../environments/environment';
import { DeckSource } from './core/transports/deck-source';
import { messageReceipts } from './core/projections/selectors';
import { emptyProjection } from './core/projections/state';
import { scenarioParam, SCENARIOS, selectScenario } from './core/transports/scenarios';
import { Incident, incidentTracker, selectIncidents } from './features/replay/incidents';
import { ReplaySource } from './features/replay/replay-source';
import { loadScenario } from './features/replay/scenario';
import { EventMotion } from './shared/ui/event-motion';
import { DECK_FRESHNESS, LIVE_FRESHNESS } from './shared/ui/view-config';
import { selectViews } from './shared/ui/view-selectors';

/**
 * `?replay=` lives in location.search because it picks the data file, so loading one is a full load. The hash
 * keeps the route only: sequence numbers, and so `?at=`, do not map from one run to another.
 */
export function scenarioHref(id: string, pathname: string, path: string): string {
  return `${pathname}${id === 'live' ? '' : '?replay=' + encodeURIComponent(id)}#${path.split('?')[0] || '/overview'}`;
}

export const DECK_BUILD = new InjectionToken('Deck build', { factory: () => environment });

/** A missing selection opens live only in the live build; recordings never silently replace live. */
export function sourceSelection(search: string, hash: string, live: boolean): string | null {
  const inner = new URLSearchParams(hash.includes('?') ? hash.slice(hash.indexOf('?')) : '');
  const id = new URLSearchParams(search).get('replay') ?? inner.get('replay') ?? scenarioParam(search, hash);
  return id === null ? (live ? null : 'fleet') : SCENARIOS.find(entry => entry.id === id)?.id ?? 'fleet';
}

/** A positive whole event number from `?at=`, or null; anything else is ignored. */
export function parseAt(value: string | null, total: number): number | null {
  const at = value !== null && /^\d{1,9}$/.test(value) ? Number(value) : NaN;
  return at > 0 && at <= total ? at : null;
}

/** One source per shell. Routed views read the same source and derived views. */
@Injectable()
export class DeckState {
  private readonly build = inject(DECK_BUILD);
  readonly scenarios = this.build.sources;
  private readonly platform = inject(PlatformLocation);
  readonly liveAvailable = this.build.live;
  readonly selected = sourceSelection(this.platform.search, this.platform.hash, this.build.live);
  readonly scenario = selectScenario('?scenario=' + this.selected);
  readonly selection = this.selected ?? 'live';
  readonly source = signal<DeckSource | null>(null);
  readonly incidents = signal<readonly Incident[]>([]);
  readonly error = signal(false);
  private readonly replayFreshness = inject(DECK_FRESHNESS);
  readonly freshness = computed(() => this.live() ? LIVE_FRESHNESS : this.replayFreshness);
  readonly motion = new EventMotion();
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  readonly replay = computed(() => { const source = this.source(); return source?.kind === 'replay' ? source : null; });
  readonly live = computed(() => { const source = this.source(); return source?.kind === 'live' ? source : null; });
  readonly now = computed(() => this.live()?.now() ?? (this.source()?.projection().asOf ? Date.parse(this.source()!.projection().asOf!) : 0));
  readonly views = computed(() => selectViews(this.source()?.projection() ?? emptyProjection(), this.freshness(), this.now()));
  readonly honestState = computed(() => {
    const source = this.live();
    if (!source) return null;
    if (source.lastSuccess() === null) return source.connection() === 'connecting' ? 'Connecting to relay…' : 'Relay not connected';
    if (source.connection() !== 'connected' || source.error()) return null;
    if (source.simulationFindings().length) return null;
    return source.projection().agents.size === 0 ? 'No devices registered yet' : null;
  });
  readonly connectionNotice = computed(() => {
    const source = this.live();
    const received = source?.lastSuccess();
    if (!source || received == null || (source.connection() === 'connected' && !source.error())) return null;
    const age = Math.max(0, Math.floor((source.now() - received) / 1000));
    return `Relay not connected — showing the last state received ${age}s ago`;
  });
  readonly liveSimulation = computed(() => this.live()?.simulationFindings() ?? []);
  seek(sequence: number): void { this.replay()?.seekToSequence(sequence); }
  /** The replay position kept in the hash query while paused or ended; absent while playing and at event 0. */
  readonly at = computed(() => {
    const source = this.replay();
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
    effect(onCleanup => {
      const source = this.source();
      untracked(() => {
        this.motion.reset();
        if (!source) return;
        const unsubscribe = source.subscribe(source.snapshot().watermark, {
          next: event => this.motion.next(event, source.kind === 'replay' || source.lastSuccess() !== null),
          reset: () => this.motion.reset(),
        });
        onCleanup(unsubscribe);
      });
    });
    this.keepScenario();
    if (this.selected === null) {
      this.source.set(this.build.createLive());
      let stream: string | null = null, length = 0;
      let tracker = incidentTracker(LIVE_FRESHNESS);
      effect(() => {
        const state = this.live()?.projection();
        if (!state) return;
        if (stream !== state.streamId) { stream = state.streamId; length = 0; tracker = incidentTracker(LIVE_FRESHNESS); }
        const timeline = state.timeline ?? [];
        this.incidents.set(tracker.append(timeline.slice(length), this.now()));
        length = timeline.length;
      });
    } else void loadScenario(this.scenario.url).then(scenario => {
      if (destroy.destroyed) return;
      const source = new ReplaySource(scenario);
      const at = parseAt(this.router.parseUrl(this.location.path()).queryParamMap.get('at'), source.total);
      if (at !== null) source.seek(at);
      this.incidents.set(selectIncidents(scenario.events, this.replayFreshness));
      this.source.set(source);
    }).catch(() => { if (!destroy.destroyed) this.error.set(true); });
    effect(() => {
      const at = this.at();
      if (this.source()) untracked(() => this.writeAt(at));
    });
    let trigger = 'imperative', restored = false;
    this.router.events.pipe(takeUntilDestroyed(destroy)).subscribe(event => {
      if (event instanceof NavigationStart) { trigger = event.navigationTrigger ?? 'imperative'; restored = !!event.restoredState; }
      const source = this.replay();
      if (!(event instanceof NavigationEnd) || !source) return;
      const wanted = parseAt(this.router.parseUrl(this.location.path()).queryParamMap.get('at'), source.total);
      // An in-app link or a URL typed into the open tab (a new history entry, so no restored router state) moves the
      // replay. Back and Forward restore an older entry and never rewind it silently: the URL is rewritten instead.
      const named = trigger === 'imperative' || !restored;
      if (named && wanted !== null && wanted !== source.cursor()) source.seek(wanted);
      else this.writeAt(this.at());
    });
  }

  /** Canonicalise old links without losing the route, entity query or replay position. */
  private keepScenario(): void {
    const { search, hash, pathname } = this.platform;
    const outer = new URLSearchParams(search);
    const tree = this.router.parseUrl(this.location.path());
    const legacy = scenarioParam(search, hash);
    const replay = outer.get('replay') ?? tree.queryParams['replay'] ?? legacy;
    if (replay === null || replay === undefined) return;
    outer.delete('scenario');
    outer.set('replay', replay);
    const { scenario: _scenario, replay: _replay, ...rest } = tree.queryParams;
    tree.queryParams = rest;
    this.platform.replaceState(this.platform.getState(), '', `${pathname}?${outer}#${this.router.serializeUrl(tree)}`);
  }

  private writeAt(at: number | null): void {
    const tree = this.router.parseUrl(this.location.path());
    const { at: current, ...rest } = tree.queryParams;
    if ((current ?? null) === (at === null ? null : String(at))) return;
    tree.queryParams = at === null ? rest : { ...rest, at: String(at) };
    void this.router.navigateByUrl(tree, { replaceUrl: true, scroll: 'manual' });
  }
}
