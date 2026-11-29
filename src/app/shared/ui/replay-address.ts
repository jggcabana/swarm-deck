import { Component, inject, input, output } from '@angular/core';

import { DeckState } from '../../app.state';

/** The one replay action: shows "#N" and is named "Replay to event N" everywhere it appears. */
@Component({
  selector: 'app-replay-address',
  template: `@if (deck?.live?.()) { <span class="data">#{{ sequence() }}</span> } @else { <button type="button" class="button button-quiet data" [attr.aria-label]="'Replay to event ' + sequence()"
    [disabled]="disabled()" (click)="replay.emit(sequence())">#{{ sequence() }}</button> }`,
  styles: `:host { display: inline-flex; } button { min-inline-size: 0; padding-inline: var(--space-1); font: inherit; }`,
})
export class ReplayAddress {
  protected readonly deck = inject(DeckState, { optional: true });
  readonly sequence = input.required<number>();
  readonly disabled = input(false);
  readonly replay = output<number>();
}
