import { Directive, input, linkedSignal } from '@angular/core';
import { reducedMotion } from './reduced-motion';

// A filtered/windowed row cannot replay feedback already consumed by its previous DOM instance.
const consumed = new WeakSet<object>();
@Directive({ selector: '[appArrival]', host: { '[class.event-arrival]': 'active()', '(animationend)': 'finished($event)' } })
export class ArrivalFlash {
  readonly appArrival = input<object>();
  private readonly reduced = reducedMotion();
  protected readonly active = linkedSignal({
    source: () => ({ token: this.appArrival(), reduced: this.reduced() }),
    computation: current => {
      if (!current.token || consumed.has(current.token)) return false;
      consumed.add(current.token);
      return !current.reduced;
    },
  });
  protected finished(event: AnimationEvent): void { if (event.animationName === 'event-arrival') this.active.set(false); }
}
