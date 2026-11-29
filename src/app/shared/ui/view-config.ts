import { InjectionToken } from '@angular/core';
import { ReplayClock } from '../../core/projections/selectors';

export type FreshnessConfig = Readonly<Omit<ReplayClock, 'now'>>;
export const DEFAULT_FRESHNESS: FreshnessConfig = Object.freeze({
  heartbeatTimeoutMs: 30000,
  stallTimeoutMs: 15000,
  usageStaleMs: 60000,
});
/** Three beats at Relay.Agent's 30 s interval; recorded replay thresholds stay unchanged. */
export const LIVE_FRESHNESS: FreshnessConfig = Object.freeze({ ...DEFAULT_FRESHNESS, heartbeatTimeoutMs: 90000 });
/** Root-shell wiring can override replay freshness without changing projection logic. */
export const DECK_FRESHNESS = new InjectionToken<FreshnessConfig>('Deck replay freshness', {
  providedIn: 'root', factory: () => DEFAULT_FRESHNESS,
});
