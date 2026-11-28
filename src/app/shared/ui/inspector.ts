import { afterNextRender, Component, DestroyRef, DOCUMENT, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { Icon } from './icon';

let nextId = 0;

/**
 * A labelled side panel. Esc or Close emits closed and returns focus to the element that opened it. Below `sheetBelow`
 * px it is a modal sheet: everything behind it is inert, so focus can never sit hidden under the sheet.
 */
@Component({
  selector: 'app-inspector',
  imports: [Icon],
  template: `
    <aside [attr.aria-labelledby]="headingId" [attr.role]="modal() ? 'dialog' : null" [attr.aria-modal]="modal() || null"
      (keydown.escape)="close()">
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
    @media (max-width: 767.98px) { aside { box-shadow: var(--shadow-overlay); } }
  `,
})
export class Inspector {
  readonly heading = input.required<string>();
  /** The viewport width, in px, below which the inspector is a modal sheet; null keeps it a side panel. */
  readonly sheetBelow = input<number | null>(null);
  /** The control that opened the panel, captured by the caller on its click; else the element focused at creation. */
  readonly opener = input<HTMLElement | null>(null);
  readonly closed = output<void>();
  protected readonly headingId = `inspector-heading-${++nextId}`;
  protected readonly modal = signal(false);
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly document = inject(DOCUMENT);
  private readonly focusedAtOpen = this.document.activeElement as HTMLElement | null;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private inerted: HTMLElement[] = [];

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => this.setModal(false));
    afterNextRender(() => {
      const width = this.sheetBelow();
      const query = width === null ? null : globalThis.matchMedia?.(`(max-width: ${width - 0.02}px)`);
      if (query) {
        const apply = () => this.setModal(query.matches);
        apply();
        query.addEventListener?.('change', apply);
        destroy.onDestroy(() => query.removeEventListener?.('change', apply));
      }
      this.title().nativeElement.focus();
    });
  }

  close(): void {
    this.setModal(false);
    const opener = this.opener() ?? this.focusedAtOpen;
    if (opener?.isConnected) opener.focus();
    this.closed.emit();
  }

  /** Marks every sibling on the path from this sheet to the body inert, and restores exactly those it marked. */
  private setModal(on: boolean): void {
    this.modal.set(on);
    for (const element of this.inerted) element.inert = false;
    this.inerted = [];
    if (!on) return;
    for (let node = this.host; node.parentElement && node !== this.document.body; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) { sibling.inert = true; this.inerted.push(sibling); }
      }
    }
  }
}
