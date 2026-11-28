import { Component, computed, input } from '@angular/core';
import { usagePercent } from './format';

export type MeterBand = 'unknown' | 'normal' | 'high' | 'limit';
const number = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });

/** Thresholds are a share of the limit: high from 80 %, limit reached from 100 %. */
export function meterBand(value: number | null | undefined, limit: number): MeterBand {
  if (value == null || !Number.isFinite(value) || !(limit > 0)) return 'unknown';
  const percent = value / limit * 100;
  return percent >= 100 ? 'limit' : percent >= 80 ? 'high' : 'normal';
}

/** A running figure against a hard limit. An unknown value reads "unknown", never 0. */
@Component({
  selector: 'app-meter',
  host: { '[attr.data-band]': 'band()' },
  template: `
    @if (band() === 'unknown') { <span><span class="visually-hidden">{{ label() }}: </span>unknown</span> }
    @else {
      <span class="track" role="meter" [attr.aria-label]="label()" aria-valuemin="0" [attr.aria-valuemax]="limit()"
        [attr.aria-valuenow]="clamped()" [attr.aria-valuetext]="text()"><span class="fill" [style.transform]="scale()"></span></span>
      <span class="num" aria-hidden="true">{{ text() }}</span>
    }
  `,
  styles: `
    :host { --fill: var(--ink); display: inline-flex; align-items: center; gap: var(--space-2); min-inline-size: 8rem; }
    :host([data-band=high]) { --fill: var(--state-warning); }
    :host([data-band=limit]) { --fill: var(--state-error); }
    .track { position: relative; flex: 1; block-size: .375rem; background: var(--edge); }
    .track::after { content: ''; position: absolute; inset-block: -.125rem; inset-inline-start: 80%; inline-size: 1px; background: var(--ink-2); }
    .fill { display: block; block-size: 100%; background: var(--fill); transform-origin: left;
      transition: transform var(--duration) var(--ease-out); }
    .num { white-space: nowrap; }
  `,
})
export class Meter {
  readonly value = input.required<number | null | undefined>();
  readonly limit = input(100);
  readonly label = input.required<string>();
  readonly window = input(false);
  protected readonly band = computed(() => meterBand(this.value(), this.limit()));
  /** aria-valuenow stays inside 0..limit; aria-valuetext carries the true figure. */
  protected readonly clamped = computed(() => Math.min(this.limit(), Math.max(0, this.value() ?? 0)));
  protected readonly scale = computed(() => `scaleX(${this.clamped() / this.limit()})`);
  protected readonly text = computed(() => {
    const band = this.band();
    const figure = this.window() ? `${usagePercent(this.value())} of window` : `${number.format(this.value() ?? 0)} of ${number.format(this.limit())}`;
    return band === 'limit' ? `${figure}, limit reached` : band === 'high' ? `${figure}, high` : figure;
  });
}
