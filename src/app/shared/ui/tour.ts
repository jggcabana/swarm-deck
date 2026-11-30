import { DOCUMENT } from '@angular/common';
import { afterNextRender, Component, DestroyRef, effect, ElementRef, inject, input, signal, untracked } from '@angular/core';
import { tourSteps, TOUR_KEYS, TourMode, TourStep } from './tour-steps';

interface Box { left: number; top: number; width: number; height: number }
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));
export function tourPosition(target: Box | null, width: number, height: number, cardHeight: number, dockHeight: number) {
  const cardWidth = width < 768 ? width - 16 : Math.min(336, width - 32);
  if (!target) return { left: width < 768 ? 8 : (width - cardWidth) / 2,
    top: clamp(width < 768 ? height - dockHeight - cardHeight - 8 : (height - cardHeight) / 2, 8, height - cardHeight - 8),
    width: cardWidth, side: width < 768 ? 'docked' : 'centered', pointerLeft: 0, pointerTop: 0 };
  let left = clamp(target.left, 8, width - cardWidth - 8), top = target.top + target.height + 16;
  let side = 'below';
  if (width < 768) { top = height - dockHeight - cardHeight - 8; left = 8; side = 'docked'; }
  else if (top + cardHeight > height - 8) {
    top = target.top - cardHeight - 16; side = 'above';
    if (top < 8 && target.left + target.width + cardWidth + 24 < width) {
      left = target.left + target.width + 16; top = target.top; side = 'beside';
    }
  }
  top = clamp(top, 8, height - cardHeight - 8);
  return { left, top, width: cardWidth, side,
    pointerLeft: side === 'beside' ? left - 4 : clamp(target.left + target.width / 2 - 4, left + 12, left + cardWidth - 20),
    pointerTop: side === 'above' ? top + cardHeight - 4 : side === 'beside' ?
      clamp(target.top + target.height / 2 - 4, top + 12, top + cardHeight - 20) : top - 4 };
}

@Component({ selector: 'app-tour', styleUrl: './tour.css',
  // Until the first measurement places the card, render it invisibly: no flash at the default corner, no spotlight sweep.
  host: { '[class.unplaced]': '!placed()' }, template: `
  @if (current(); as step) {
    @if (hasTarget()) {
    <div class="spotlight" aria-hidden="true" [style.left.px]="box().left" [style.top.px]="box().top"
      [style.width.px]="box().width" [style.height.px]="box().height"></div>
    <div class="shield" [style.height.px]="box().top" style="inset: 0 0 auto"></div>
    <div class="shield" [style.top.px]="box().top + box().height" style="inset-inline: 0; bottom: 0"></div>
    <div class="shield" [style.top.px]="box().top" [style.height.px]="box().height" [style.width.px]="box().left" style="left: 0"></div>
    <div class="shield" [style.top.px]="box().top" [style.height.px]="box().height" [style.left.px]="box().left + box().width" style="right: 0"></div>
    <span class="pointer" aria-hidden="true" [attr.data-side]="plate().side" [style.left.px]="plate().pointerLeft" [style.top.px]="plate().pointerTop"></span>
    } @else {
      <div class="shield scrim" aria-hidden="true"></div>
    }
    <section class="coach" role="dialog" aria-modal="false" aria-labelledby="tour-title" aria-describedby="tour-body" tabindex="-1"
      [attr.data-side]="plate().side" [style.left.px]="plate().left" [style.top.px]="plate().side === 'docked' ? null : plate().top" [style.width.px]="plate().width">
      <p class="counter">{{ index() + 1 }} of {{ steps().length }}</p>
      <h2 id="tour-title">{{ step.title }}</h2>
      <p id="tour-body">{{ step.body }}</p>
      @if (step.link; as link) {
        <p><a [href]="link.href" target="_blank" rel="noopener">{{ link.label }}</a></p>
      }
      <div class="actions">
        <button type="button" [disabled]="index() === 0" (click)="move(-1)">Back</button>
        <button type="button" (click)="move(1)">{{ index() === 0 && !step.target ? 'Start tour' : index() === steps().length - 1 ? 'Done' : 'Next' }}</button>
        <button type="button" (click)="finish()">Skip tour</button>
      </div>
    </section>
  }
  <p class="visually-hidden" aria-live="polite" aria-atomic="true">@if (current(); as step) {Step {{ index() + 1 }} of {{ steps().length }}: {{ step.title }}}</p>
` })
export class Tour {
  readonly live = input.required<boolean>();
  readonly ready = input.required<boolean>();
  /** First-run auto start waits until this is true (the viewer is on Overview); it never navigates a deep link away. */
  readonly autoStart = input(true);
  /** The shell navigates and waits for the destination to render before the first card opens. */
  readonly prepare = input<() => Promise<boolean>>(async () => true);
  protected readonly steps = signal<readonly TourStep[]>([]);
  protected readonly index = signal(0);
  protected readonly current = signal<TourStep | null>(null);
  protected readonly hasTarget = signal(false);
  protected readonly box = signal<Box>({ left: 0, top: 0, width: 0, height: 0 });
  protected readonly placed = signal(false);
  protected readonly plate = signal({ left: 8, top: 8, width: 336, side: 'below', pointerLeft: 32, pointerTop: 4 });
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly attempted = new Set<TourMode>();
  private mode: TourMode | null = null;
  private opener: HTMLElement | null = null;
  private focused: TourStep | null = null;
  private frame: number | null = null;
  private mounted = false;
  private starting = false;
  private destroyed = false;
  private get root(): ParentNode { return this.host.closest('app-root') ?? this.document; }
  private get window() { return this.document.defaultView!; }
  private target(step: TourStep): HTMLElement | null {
    if (!step.target) return null;
    const target = this.root.querySelector<HTMLElement>(step.target);
    if (!target || target.closest('[inert],[hidden]')) return null;
    for (let element: HTMLElement | null = target; element; element = element.parentElement) {
      const style = this.window.getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return null;
    }
    return target;
  }
  constructor() {
    const destroy = inject(DestroyRef);
    effect(() => { this.live(); this.ready(); this.autoStart(); untracked(() => this.queue()); });
    destroy.onDestroy(() => { this.destroyed = true; });
    afterNextRender(() => {
      this.mounted = true;
      const observer = new MutationObserver(records => {
        if (records.some(record => record.type === 'childList' || !this.host.contains(record.target))) this.queue();
      });
      observer.observe(this.root, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'inert', 'hidden', 'class', 'style', 'data-open'] });
      this.window.addEventListener('resize', this.queue);
      this.document.addEventListener('scroll', this.queue, true);
      this.document.addEventListener('keydown', this.key, true);
      this.queue();
      destroy.onDestroy(() => {
        observer.disconnect(); this.window.removeEventListener('resize', this.queue);
        this.document.removeEventListener('scroll', this.queue, true); this.document.removeEventListener('keydown', this.key, true);
        if (this.frame !== null) this.window.cancelAnimationFrame(this.frame);
      });
    });
  }
  private readonly queue = () => {
    if (!this.mounted || this.frame !== null) return;
    // Idle once this mode's tour has been offered: DOM changes cost nothing until the trigger starts it again.
    if (!this.current() && this.attempted.has(this.live() ? 'live' : 'replay')) return;
    this.frame = this.window.requestAnimationFrame(() => { this.frame = null; this.refresh(); });
  };
  private refresh() {
    const mode = this.live() ? 'live' : 'replay';
    if (this.mode && this.mode !== mode) { this.current.set(null); this.focused = null; }
    if (this.root.querySelector('dialog[open]')) return;
    if (!this.current() && !this.starting && this.ready() && this.autoStart() && !this.attempted.has(mode)) {
      this.attempted.add(mode);
      let done = false;
      try { done = this.window.localStorage.getItem(TOUR_KEYS[mode]) === 'done'; } catch { /* Viewer storage is optional. */ }
      if (!done) void this.start(false);
    }
    const step = this.current();
    if (!step) return;
    const target = this.target(step);
    this.hasTarget.set(!!target);
    if (target) {
      if (this.focused !== step) target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      const bounds = target.getBoundingClientRect();
      const padding = parseFloat(this.window.getComputedStyle(this.document.documentElement).getPropertyValue('--space-2')) *
        parseFloat(this.window.getComputedStyle(this.document.documentElement).fontSize) || 8;
      const box = { left: Math.max(0, bounds.left - padding), top: Math.max(0, bounds.top - padding),
        width: Math.min(this.window.innerWidth, bounds.right + padding) - Math.max(0, bounds.left - padding),
        height: Math.min(this.window.innerHeight, bounds.bottom + padding) - Math.max(0, bounds.top - padding) };
      if (JSON.stringify(box) !== JSON.stringify(this.box())) this.box.set(box);
    }
    const card = this.host.querySelector<HTMLElement>('.coach');
    const dockHeight = this.root.querySelector('app-service-dock')?.getBoundingClientRect().height ?? 48;
    const plate = tourPosition(target ? this.box() : null, this.window.innerWidth, this.window.innerHeight, card?.getBoundingClientRect().height || 220, dockHeight);
    if (JSON.stringify(plate) !== JSON.stringify(this.plate())) this.plate.set(plate);
    if (card) this.placed.set(true);
    if (card && this.focused !== step) { card.focus({ preventScroll: true }); this.focused = step; }
  }
  async start(navigate = true) {
    if (this.starting || !this.ready() || this.root.querySelector('dialog[open]')) return;
    const mode = this.live() ? 'live' : 'replay';
    this.attempted.add(mode);
    this.opener = this.document.activeElement instanceof HTMLElement ? this.document.activeElement : null;
    this.starting = true;
    this.current.set(null);
    try {
      if ((navigate && !await this.prepare()()) || this.destroyed || !this.ready() || mode !== (this.live() ? 'live' : 'replay')) return;
      this.mode = mode;
      this.steps.set(tourSteps(mode));
      this.index.set(0); this.focused = null; this.hasTarget.set(false); this.placed.set(false); this.current.set(this.steps()[0]); this.queue();
    } finally { this.starting = false; this.queue(); }
  }
  protected move(direction: number) {
    const next = this.index() + direction;
    if (next >= this.steps().length) { this.finish(); return; }
    if (next < 0) return;
    this.index.set(next); this.current.set(this.steps()[next]); this.queue();
  }
  protected finish() {
    if (this.mode) { try { this.window.localStorage.setItem(TOUR_KEYS[this.mode], 'done'); } catch { /* No persistence, no interruption. */ } }
    this.current.set(null); this.focused = null;
    const fallback = this.root.querySelector<HTMLElement>('[data-tour-trigger]');
    (this.opener?.isConnected && this.opener !== this.document.body ? this.opener : fallback)?.focus();
  }
  private readonly key = (event: KeyboardEvent) => {
    if (!this.current() || this.root.querySelector('dialog[open]')) return;
    // Non-modal: keys pressed elsewhere (an open menu, the spotlit control) keep their own meaning.
    const card = this.host.querySelector<HTMLElement>('.coach');
    if (!card?.contains(this.document.activeElement)) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); this.finish(); }
    if (event.key !== 'Tab') return;
    const controls = [...card.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)')];
    const index = controls.indexOf(this.document.activeElement as HTMLElement);
    event.preventDefault(); event.stopImmediatePropagation();
    const next = index < 0 ? (event.shiftKey ? controls.length - 1 : 0) :
      (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
    controls[next]?.focus();
  };
}
