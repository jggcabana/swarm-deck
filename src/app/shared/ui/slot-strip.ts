import { Component, computed, input } from '@angular/core';
import { orUnknown } from './format';

export interface Slot { readonly label?: string; readonly href?: string }

/** Lease slots as stops on a line: held slots are filled, free slots hollow, with the running n/cap figure. */
@Component({
  selector: 'app-slot-strip',
  template: `
    <ol [attr.aria-label]="summary()">
      @for (slot of held(); track $index) {
        <li class="held">
          @if (slot.href) { <a class="stop" [href]="slot.href" [title]="slot.label ?? ''"><span class="visually-hidden">{{ slot.label ?? 'Held slot' }}</span></a> }
          @else { <span class="stop" [title]="slot.label ?? ''"><span class="visually-hidden">{{ slot.label ?? 'Held slot' }}</span></span> }
        </li>
      }
      @for (free of free(); track $index) { <li class="free" aria-hidden="true"><span class="stop"></span></li> }
    </ol>
    <span class="num" aria-hidden="true">{{ held().length }}/{{ capacityText() }}</span>
  `,
  styles: `
    :host { display: inline-flex; align-items: center; gap: var(--space-2); }
    ol { display: flex; margin: 0; padding: 0; list-style: none;
      background: linear-gradient(var(--edge), var(--edge)) center / 100% 2px no-repeat; }
    .stop { display: grid; place-items: center; inline-size: 1.5rem; block-size: 1.5rem; border-radius: var(--radius-round); }
    .stop::before { content: ''; inline-size: .75rem; block-size: .75rem; border: 2px solid var(--ink);
      border-radius: var(--radius-round); background: var(--panel); transition: box-shadow var(--duration-fast) var(--ease-out); }
    .held .stop::before { background: var(--ink); }
    a.stop:hover::before { box-shadow: 0 0 0 2px var(--panel), 0 0 0 3px var(--ink); }
  `,
})
export class SlotStrip {
  readonly held = input.required<readonly Slot[]>();
  readonly capacity = input.required<number | null | undefined>();
  protected readonly capacityText = computed(() => orUnknown(this.capacity()));
  protected readonly free = computed(() => {
    const capacity = this.capacity();
    return Array.from({ length: capacity == null ? 0 : Math.max(0, capacity - this.held().length) });
  });
  readonly summary = computed(() => {
    const held = this.held().length, capacity = this.capacity();
    return capacity == null ? `${held} ${held === 1 ? 'slot' : 'slots'} held, capacity unknown`
      : `${held} of ${capacity} ${capacity === 1 ? 'slot' : 'slots'} held`;
  });
}
