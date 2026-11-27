import { Component, computed, input, signal } from '@angular/core';
import { replayOffset, shortId, UNKNOWN } from './format';

/** Replay-relative time; the absolute ISO time is the title and the datetime. */
@Component({
  selector: 'app-replay-time',
  template: `@if (at(); as iso) { <time class="data" [attr.datetime]="iso" [title]="iso">{{ offset() }}</time> } @else { {{ unknown }} }`,
})
export class ReplayTime {
  readonly at = input.required<string | null | undefined>();
  readonly origin = input.required<string | null | undefined>();
  protected readonly offset = computed(() => replayOffset(this.at(), this.origin()));
  protected readonly unknown = UNKNOWN;
}

/** The first 8 characters of an ID, the full ID as the title, and a copy affordance. */
@Component({
  selector: 'app-short-id',
  template: `
    @if (id(); as full) {
      <span class="data" [title]="full">{{ short() }}</span>
      <button type="button" class="copy" (click)="copy(full)">Copy<span class="visually-hidden"> ID {{ full }}</span></button>
      <span class="note" role="status">{{ note() }}</span>
    } @else { {{ unknown }} }
  `,
  styles: `
    :host { display: inline-flex; align-items: baseline; gap: var(--space-1); }
    .copy { min-block-size: 1.5rem; padding: 0 var(--space-1); border: 0; background: none; color: var(--ink-2); font: inherit;
      font-size: var(--text-xs); text-decoration: underline; text-underline-offset: .2em; cursor: pointer; }
    .copy:hover { color: var(--ink); }
    .note { color: var(--ink-2); font-size: var(--text-xs); }
  `,
})
export class ShortId {
  readonly id = input.required<string | null | undefined>();
  protected readonly short = computed(() => shortId(this.id()));
  protected readonly unknown = UNKNOWN;
  protected readonly note = signal('');

  async copy(full: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(full);
      this.note.set('Copied');
    } catch {
      this.note.set(`Copy failed. Full ID: ${full}`);
    }
  }
}
