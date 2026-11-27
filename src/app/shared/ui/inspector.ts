import { afterNextRender, Component, DOCUMENT, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { Icon } from './icon';

let nextId = 0;

/** A labelled side panel. Esc or Close emits closed and returns focus to the element that opened it. */
@Component({
  selector: 'app-inspector',
  imports: [Icon],
  template: `
    <aside [attr.aria-labelledby]="headingId" (keydown.escape)="close()">
      <header>
        <h2 #title [id]="headingId" tabindex="-1">{{ heading() }}</h2>
        <button type="button" class="button button-quiet" (click)="close()">
          <app-icon name="close" /><span class="visually-hidden">Close {{ heading() }}</span>
        </button>
      </header>
      <ng-content />
    </aside>
  `,
  styles: `
    :host { display: block; }
    aside { display: grid; align-content: start; gap: var(--space-4); padding: var(--space-4);
      background: var(--panel); border: 1px solid var(--hairline); }
    header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); }
    h2 { margin: 0; font-size: var(--text-md); font-weight: var(--weight-bold); }
    @media (max-width: 760px) { aside { box-shadow: var(--shadow-overlay); } }
  `,
})
export class Inspector {
  readonly heading = input.required<string>();
  readonly closed = output<void>();
  protected readonly headingId = `inspector-heading-${++nextId}`;
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly opener = inject(DOCUMENT).activeElement as HTMLElement | null;

  constructor() {
    afterNextRender(() => this.title().nativeElement.focus());
  }

  close(): void {
    if (this.opener?.isConnected) this.opener.focus();
    this.closed.emit();
  }
}
