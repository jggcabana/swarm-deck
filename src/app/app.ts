import { Location, PlatformLocation } from '@angular/common';
import { afterNextRender, Component, computed, DestroyRef, DOCUMENT, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DeckState, scenarioHref } from './app.state';
import { ReplayControls } from './features/replay/replay-controls';
import { Icon } from './shared/ui/icon';
import { Glossary } from './shared/ui/glossary';

type Count = 'fleet' | 'tasks' | 'inbox';
/** An alert count asks for the operator and hides at zero; an inventory count is plain context. */
interface RailItem { path: string; label: string; count?: Count; unit?: readonly [one: string, many: string]; alert?: boolean }

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ReplayControls, Icon, Glossary],
  providers: [DeckState],
  styleUrls: ['./app.css', './app.band.css'],
  templateUrl: './app.html',
})
export class App {
  readonly deck = inject(DeckState);
  readonly menuOpen = signal(false);
  /** The scenario picked in the select; nothing loads until Load is pressed (no change of context on input). */
  readonly choice = signal(this.deck.selection);
  readonly rail: readonly RailItem[] = [
    { path: '/overview', label: 'Overview' },
    { path: '/fleet', label: 'Fleet', count: 'fleet', unit: ['machine', 'machines'] },
    { path: '/tasks', label: 'Tasks', count: 'tasks', unit: ['needs attention', 'need attention'], alert: true },
    { path: '/inbox', label: 'Inbox', count: 'inbox', unit: ['unacknowledged', 'unacknowledged'], alert: true },
    { path: '/usage', label: 'Usage' },
    { path: '/events', label: 'Events' },
  ];
  /** "Relay ddc9d69 · 148 events" for a recorded run, "Synthetic · 105 events" otherwise. */
  /** The narrow menu button names the current view and marks any alert count. */
  readonly view = signal('Views');
  readonly alerting = computed(() => this.deck.counts().tasks > 0 || this.deck.counts().inbox > 0);
  readonly provenance = computed(() => {
    const source = this.deck.source();
    if (!source) return this.deck.scenario.name;
    if (source.kind === 'live') return this.deck.liveLabel();
    const origin = source.synthetic ? 'Synthetic' : source.commit ? `Relay ${source.commit.slice(0, 7)}` : 'Recorded';
    return `${origin} · ${source.total} events`;
  });
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly masthead = viewChild.required<ElementRef<HTMLElement>>('masthead');
  private readonly menuButton = viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly location = inject(Location);
  private readonly platform = inject(PlatformLocation);

  constructor() {
    const router = inject(Router);
    const label = (route: string) => this.rail.find(item => item.path === route)?.label ?? 'Views';
    let path: string | null = router.navigated ? router.url.split('?')[0] : null;
    if (path) this.view.set(label(path));
    router.events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (!(event instanceof NavigationEnd)) return;
      const next = event.urlAfterRedirects.split('?')[0];
      this.view.set(label(next));
      // Replay position updates replace the query only; a real route change moves focus to the new view
      // and drops a scenario choice that was never loaded.
      if (path !== null && next !== path) {
        this.menuOpen.set(false);
        this.choice.set(this.deck.selection);
        this.main().nativeElement.focus({ preventScroll: true });
      }
      path = next;
    });
    // The sticky masthead's height places the rail and, as the root's scroll padding, keeps focused and
    // scrolled-to controls clear of it. It is written on the document root, which is the scrolling element.
    const root = inject(DOCUMENT).documentElement;
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() =>
        root.style.setProperty('--masthead', `${this.masthead().nativeElement.offsetHeight}px`));
      observer.observe(this.masthead().nativeElement);
      destroy.onDestroy(() => { observer.disconnect(); root.style.removeProperty('--masthead'); });
    });
  }

  readonly lastEventAge = computed(() => {
    const live = this.deck.live();
    const last = live?.lastEvent();
    return last == null ? 'No events received yet' : `last event ${Math.max(0, Math.floor((live!.now() - last) / 1000))}s ago`;
  });
  recordedHref(): string { return scenarioHref('fleet', this.platform.pathname, this.location.path()); }
  unit(item: RailItem, n: number): string { return item.unit ? item.unit[n === 1 ? 0 : 1] : ''; }
  count(item: RailItem): number | null {
    const value = item.count ? this.deck.counts()[item.count] : null;
    return value === null || (item.alert && value === 0) ? null : value;
  }
  load(event: Event): void {
    event.preventDefault();
    if (this.choice() !== this.deck.selection) {
      this.navigate(scenarioHref(this.choice(), this.platform.pathname, this.location.path()));
    }
  }
  closeMenu(): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    this.menuButton().nativeElement.focus();
  }
  /** A full load: the scenario selects the data file. */
  navigate(url: string): void { globalThis.location.assign(url); }
  reload(): void { globalThis.location.reload(); }
  skip(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
