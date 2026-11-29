import { computed, signal } from '@angular/core';
import { RelayEvent } from '../events/event';
import { validateEvent } from '../events/validate-event';
import { reduceEvent } from '../projections/reducer';
import { emptyProjection } from '../projections/state';
import { ReplayViewState } from '../../shared/ui/replay-view-state';
import { SimulationFinding, simulationFinding } from './simulation-guard';
import { EventTransport, ReplayClock, TransportObserver, TransportSnapshot } from './event-transport';

const wallClock: ReplayClock = {
  now: () => Date.now(),
  schedule: (callback, delay) => setTimeout(callback, delay),
  cancel: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** Read-only polling transport. A failed request never substitutes a recording or clears known work. */
export class LiveSource implements EventTransport {
  readonly kind = 'live' as const;
  private readonly state = signal<ReplayViewState>({ ...emptyProjection(), timeline: [] });
  private readonly link = signal<'connecting' | 'connected' | 'lagging' | 'closed'>('connecting');
  private readonly tick = signal(0);
  private readonly failure = signal<'credential' | 'unavailable' | null>(null);
  private readonly success = signal<number | null>(null);
  private readonly received = signal<number | null>(null);
  private readonly observers = new Set<TransportObserver>();
  private pollTimer: unknown;
  private clockTimer: unknown;
  private request: AbortController | null = null;
  private generation = 0;
  private retry = 1000;
  private stream = '';
  private fetchCursor = 0;
  private readonly invalidEvents = new Set<string>();
  private readonly skipped = signal(0);
  private readonly simulation = signal<readonly SimulationFinding[]>([]);
  readonly simulationFindings = this.simulation.asReadonly();
  readonly projection = this.state.asReadonly();
  readonly connection = this.link.asReadonly();
  readonly error = this.failure.asReadonly();
  readonly now = this.tick.asReadonly();
  readonly skippedEvents = this.skipped.asReadonly();
  readonly lastSuccess = this.success.asReadonly();
  readonly lastEvent = this.received.asReadonly();
  readonly sourceLabel = 'Live relay';
  get origin(): string | null { return this.state().timeline?.[0]?.timestamp ?? null; }
  readonly eventCount = computed(() => this.state().timeline?.length ?? 0);

  constructor(private readonly fetcher: typeof fetch = (...args) => fetch(...args),
    private readonly clock: ReplayClock = wallClock) {
    this.started = clock.now();
    this.tick.set(this.started);
    this.clockTick();
    void this.poll();
  }

  snapshot(): TransportSnapshot {
    return { streamId: this.stream, watermark: this.state().lastSequence, state: structuredClone(this.state()) };
  }
  subscribe(afterSequence: number, observer: TransportObserver): () => void {
    if (this.link() === 'closed') throw new Error('Live source is closed');
    if (!Number.isSafeInteger(afterSequence) || afterSequence < 0 || afterSequence > this.state().lastSequence)
      throw new RangeError('Invalid subscription watermark');
    for (const event of this.state().timeline ?? []) if (event.sequence > afterSequence) observer.next(structuredClone(event));
    this.observers.add(observer);
    return () => { this.observers.delete(observer); };
  }
  close(): void {
    ++this.generation;
    this.link.set('closed');
    this.clock.cancel(this.pollTimer);
    this.clock.cancel(this.clockTimer);
    this.request?.abort();
    this.observers.clear();
  }
  private clockTick(): void {
    const generation = this.generation;
    this.clockTimer = this.clock.schedule(() => {
      if (generation !== this.generation) return;
      const now = this.clock.now();
      this.tick.set(now);
      if (now - (this.success() ?? this.started) >= 5000) this.link.set('lagging');
      this.clockTick();
    }, 1000);
  }
  private readonly started: number;
  private async poll(): Promise<void> {
    const generation = this.generation;
    const after = this.fetchCursor;
    let delay = 1000;
    this.request = new AbortController();
    // Bound a hung request as well as failed HTTP requests. No browser credential is sent.
    const timeout = this.clock.schedule(() => this.request?.abort(), 10000);
    try {
      const response = await this.fetcher(`relay/events?after=${after}&limit=500`, {
        signal: this.request.signal, credentials: 'omit', cache: 'no-store',
      });
      if (generation !== this.generation) return;
      if (!response.ok) {
        this.failure.set(response.status === 401 ? 'credential' : 'unavailable');
        throw new Error('Relay unavailable');
      }
      const page: unknown = await response.json();
      if (generation !== this.generation) return;
      if (!page || typeof page !== 'object' || !('streamId' in page) || typeof page.streamId !== 'string' ||
          !page.streamId || !('events' in page) || !Array.isArray(page.events) ||
          !('nextAfter' in page) || typeof page.nextAfter !== 'number' || !Number.isSafeInteger(page.nextAfter) ||
          page.nextAfter < 0) throw new Error('Invalid event page');
      for (const candidate of page.events) {
        if (candidate && typeof candidate === 'object' && 'streamId' in candidate && typeof candidate.streamId === 'string' && candidate.streamId && candidate.streamId !== page.streamId)
          throw new Error('Mixed stream page');
      }
      const changed = this.stream !== '' && this.stream !== page.streamId;
      this.stream = page.streamId;
      if (changed) {
        this.state.set({ ...emptyProjection(), streamId: this.stream, timeline: [] });
        this.fetchCursor = 0;
        this.invalidEvents.clear();
        this.skipped.set(0);
        this.simulation.set([]);
        this.received.set(null);
        for (const observer of [...this.observers]) observer.reset(this.snapshot());
        // The old stream's cursor may have hidden the beginning of the replacement stream.
        delay = 0;
      } else {
        if (page.nextAfter < after || (page.events.length >= 500 && page.nextAfter === after))
          throw new Error('Invalid page cursor');
        const { timeline: previousTimeline, ...previousState } = this.state();
        let state: typeof previousState = { ...previousState, streamId: this.stream };
        const timeline = [...(previousTimeline ?? [])];
        for (const [index, candidate] of page.events.entries()) {
          const validated = validateEvent(candidate);
          if (validated.kind !== 'accept' && validated.kind !== 'skip-unknown-event') {
            const sequence = candidate && typeof candidate === 'object' && 'sequence' in candidate &&
              Number.isSafeInteger(candidate.sequence) && candidate.sequence > 0 ? candidate.sequence as number : undefined;
            const id = candidate && typeof candidate === 'object' && 'eventId' in candidate && typeof candidate.eventId === 'string'
              ? candidate.eventId : null;
            const key = JSON.stringify([sequence ?? after, id ?? index]);
            if (!this.invalidEvents.has(key)) {
              this.invalidEvents.add(key);
              this.skipped.update(count => count + 1);
              state = { ...state, diagnostics: [...state.diagnostics, {
                code: 'invalid-live-event', reason: `Skipped contract-invalid event: ${validated.reason}`, sequence,
              }] };
            }
            continue;
          }
          const event = validated.event;
          const finding = simulationFinding(event);
          if (finding && !this.simulation().some(previous => previous.machineId === finding.machineId))
            this.simulation.update(findings => [...findings, finding]);
          const before = state.lastSequence;
          state = reduceEvent(state, event);
          if (event.sequence > before && validated.kind === 'accept' && state.lastSequence === event.sequence && state.seenIds.get(event.eventId) === event.sequence)
            timeline.push(structuredClone(validated.event));
        }
        const appended = timeline.slice(this.state().timeline?.length ?? 0);
        this.state.set({ ...state, timeline });
        this.fetchCursor = page.nextAfter;
        if (appended.length) this.received.set(Date.parse(appended[appended.length - 1].timestamp));
        for (const event of appended) for (const observer of [...this.observers]) observer.next(structuredClone(event));
        if (page.events.length >= 500) delay = 0;
      }
      this.success.set(this.clock.now());
      this.tick.set(this.clock.now());
      this.failure.set(null);
      this.link.set('connected');
      this.retry = 1000;
    } catch {
      if (generation !== this.generation) return;
      if (!this.failure()) this.failure.set('unavailable');
      if (this.clock.now() - (this.success() ?? this.started) >= 5000) this.link.set('lagging');
      delay = this.retry;
      this.retry = Math.min(10000, this.retry * 2);
    } finally {
      this.clock.cancel(timeout);
      if (generation === this.generation) this.pollTimer = this.clock.schedule(() => void this.poll(), delay);
    }
  }
}
