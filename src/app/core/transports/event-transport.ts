import { Signal } from '@angular/core';
import { RelayEvent } from '../events/event';
import { ProjectionState } from '../projections/state';

export interface TransportSnapshot {
  streamId: string;
  watermark: number;
  state: ProjectionState;
}
export interface TransportObserver {
  next(event: RelayEvent): void;
  /** Reset replaces the stream cursor; discard the previous projection. */
  reset(snapshot: TransportSnapshot): void;
}
export interface EventTransport {
  readonly connection: Signal<'connecting' | 'connected' | 'lagging' | 'closed'>;
  snapshot(): TransportSnapshot;
  /** Synchronous catch-up after the exclusive watermark, then ordered delivery. */
  subscribe(afterSequence: number, observer: TransportObserver): () => void;
}

export interface ReplayClock {
  now(): number;
  schedule(callback: () => void, delayMs: number): unknown;
  cancel(handle: unknown): void;
}
export const browserClock: ReplayClock = {
  now: () => performance.now(),
  schedule: (callback, delay) => setTimeout(callback, delay),
  cancel: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
};
