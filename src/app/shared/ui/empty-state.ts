import { Component, input, output } from '@angular/core';

/** Teaches what will appear here and, optionally, the one action that fills it. */
@Component({
  selector: 'app-empty-state',
  template: `
    <p>{{ message() }}</p>
    <ng-content />
    @if (actionLabel(); as label) { <button type="button" class="button" (click)="action.emit()">{{ label }}</button> }
  `,
  styles: `
    :host { display: grid; justify-items: start; gap: var(--space-3); padding: var(--space-6) var(--space-4); color: var(--ink-2); }
    p { margin: 0; max-inline-size: 60ch; color: var(--ink); }
  `,
})
export class EmptyState {
  readonly message = input.required<string>();
  readonly actionLabel = input<string>();
  readonly action = output<void>();
}
