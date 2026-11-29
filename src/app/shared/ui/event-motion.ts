import { effect, linkedSignal, signal } from '@angular/core';
import { RelayEvent } from '../../core/events/event';

export interface MotionFrame {
  epoch: object; sequence: number; arrival: boolean; heartbeats: ReadonlyMap<string, string>;
  lastBeat: { machineId: string; timestamp: string } | null;
}
export const QUIET_FRAME: MotionFrame = { epoch: {}, sequence: 0, arrival: false, heartbeats: new Map(), lastBeat: null };
/** Transport next is an arrival; reset (including seek) is a jump. No animation clock or timer. */
export class EventMotion {
  readonly frame = signal<MotionFrame>(QUIET_FRAME);
  reset(): void { this.frame.set({ ...QUIET_FRAME, epoch: {} }); }
  next(event: RelayEvent, arrival = true): void {
    const previous = this.frame();
    const beat = event.eventType === 'HeartbeatReceived' ? { machineId: event.machineId, timestamp: event.timestamp } : null;
    const heartbeats = beat ? new Map(previous.heartbeats).set(beat.machineId, beat.timestamp) : previous.heartbeats;
    this.frame.set({ ...previous, sequence: event.sequence, arrival, heartbeats, lastBeat: beat ?? previous.lastBeat });
  }
}
/** An arrival token only flashes within the arrival fade (--duration-arrival); a row revealed later by a filter is not new. */
export const ARRIVAL_WINDOW_MS = 800;
export const arrivalNow = (): number => globalThis.performance?.now() ?? Date.now();
/** Compare rendered keys, not filtered/windowed DOM creation. A clock tick/filter/seek cannot invent an arrival. */
export function arrivalKeys(keys: () => readonly string[], frame: () => MotionFrame) {
  const tracked = linkedSignal({
    source: () => ({ keys: keys(), frame: frame() }),
    computation: (current, previous): ReadonlyMap<string, object> => {
      if (!previous || current.frame.epoch !== previous.source.frame.epoch || !current.frame.arrival) return new Map();
      const visible = new Set(current.keys);
      // Keep earned tokens through unrelated renders so a one-second clock cannot cut an 800ms fade short.
      const tokens = new Map([...previous.value].filter(([key]) => visible.has(key)));
      if (current.frame.sequence !== previous.source.frame.sequence) {
        const before = new Set(previous.source.keys);
        for (const key of current.keys) if (!before.has(key)) tokens.set(key, { at: arrivalNow() });
      }
      return tokens;
    },
  });
  // Prime empty lists too; the first real arrival must have a previous rendered baseline.
  effect(() => { tracked(); });
  return tracked;
}
