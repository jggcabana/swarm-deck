import { Component, computed, input } from '@angular/core';
import { orUnknown } from './format';

/** The line code inside a bullet: a trailing numeric segment keeps its digits, else the machine name's first letter. */
export function bulletCode(name: string | null | undefined): string {
  const segments = (name ?? '').split(/[\s_.-]+/).filter(Boolean);
  const last = segments.at(-1) ?? '';
  return /^\d+$/.test(last) ? last.slice(-2) : (segments[0] ?? '').slice(0, 1).toUpperCase();
}

@Component({
  selector: 'app-machine-bullet',
  host: { role: 'img', '[attr.aria-label]': 'label()', '[attr.title]': 'label()' },
  template: `<span aria-hidden="true">{{ code() ?? derived() }}</span>`,
  styles: `
    :host { display: inline-grid; flex: none; place-items: center; inline-size: 1.5rem; block-size: 1.5rem;
      border-radius: var(--radius-round); background: var(--ink); color: var(--panel);
      font-size: var(--text-xs); font-weight: var(--weight-bold); line-height: 1; }
  `,
})
export class MachineBullet {
  readonly name = input.required<string | null | undefined>();
  readonly code = input<string>();
  protected readonly label = computed(() => orUnknown(this.name()));
  protected readonly derived = computed(() => bulletCode(this.name()));
}
