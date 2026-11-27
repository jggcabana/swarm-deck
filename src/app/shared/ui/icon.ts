import { Component, computed, input } from '@angular/core';

export type IconName = 'play' | 'pause' | 'step' | 'reset' | 'menu' | 'chevron' | 'close';

/** Authored on a 16 px grid, one 1.5 px round stroke. The chevron points down; rotate it in CSS. */
export const ICON_PATHS: Readonly<Record<IconName, string>> = {
  play: 'M5 3.5v9l7-4.5z',
  pause: 'M5.5 3.5v9M10.5 3.5v9',
  step: 'M3.5 3.5v9l6-4.5zM12.5 3.5v9',
  reset: 'M3 8a5 5 0 1 0 1.5-3.5L3 6M3 3v3h3',
  menu: 'M2.5 4h11M2.5 8h11M2.5 12h11',
  chevron: 'M4 6l4 4 4-4',
  close: 'M4 4l8 8M12 4l-8 8',
};

/** Decorative by default; pass a label only when the icon is the sole content of its control. */
@Component({
  selector: 'app-icon',
  host: { '[attr.role]': 'label() ? "img" : null', '[attr.aria-label]': 'label() || null',
    '[attr.aria-hidden]': 'label() ? null : "true"', '[attr.data-icon]': 'name()' },
  template: `<svg viewBox="0 0 16 16" aria-hidden="true"><path [attr.d]="path()" /></svg>`,
  styles: `
    :host { display: inline-flex; flex: none; inline-size: 1rem; block-size: 1rem; }
    svg { inline-size: 100%; block-size: 100%; fill: none; stroke: currentColor; stroke-width: 1.5;
      stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly label = input<string>();
  protected readonly path = computed(() => ICON_PATHS[this.name()]);
}
