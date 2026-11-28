import { Component, input, output } from '@angular/core';

/** The one replay action: shows "#N" and is named "Replay to event N" everywhere it appears. */
@Component({
  selector: 'app-replay-address',
  template: `<button type="button" class="button button-quiet data" [attr.aria-label]="'Replay to event ' + sequence()"
    [disabled]="disabled()" (click)="replay.emit(sequence())">#{{ sequence() }}</button>`,
  styles: `:host { display: inline-flex; } button { min-inline-size: 0; padding-inline: var(--space-1); font: inherit; }`,
})
export class ReplayAddress {
  readonly sequence = input.required<number>();
  readonly disabled = input(false);
  readonly replay = output<number>();
}
