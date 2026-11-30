import { Location, PlatformLocation } from '@angular/common';
import { afterNextRender, Component, computed, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DeckState, scenarioHref } from './app.state';
import { ServiceDock } from './features/replay/service-dock';
import { Icon } from './shared/ui/icon';
import { Glossary } from './shared/ui/glossary';
import { Tour } from './shared/ui/tour';

type Count = 'fleet' | 'tasks' | 'inbox';
/** An alert count asks for the operator and hides at zero; an inventory count is plain context. */
interface RailItem { path: string; label: string; count?: Count; unit?: readonly [one: string, many: string]; alert?: boolean }

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ServiceDock, Icon, Glossary, Tour],
  providers: [DeckState],
  styleUrls: ['./app.css', './app.band.css'],
  templateUrl: './app.html',
})
export class App {
  readonly deck = inject(DeckState);
  readonly menuOpen = signal(false);
  readonly tourReady = computed(() => {
    const live = this.deck.live();
    return !!this.deck.source() && (!live || live.lastSuccess() !== null ||
      (!!this.deck.honestState() && this.deck.honestState() !== 'Connecting to relay…'));
  });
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
    if (source.kind === 'live') return source.sourceLabel;
    const origin = source.synthetic ? 'Synthetic' : source.commit ? `Relay ${source.commit.slice(0, 7)}` : 'Recorded';
    return `${origin} · ${source.total} events`;
  });
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly dock = viewChild.required(ServiceDock, { read: ElementRef<HTMLElement> });
  private readonly menuButton = viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  readonly prepareTour = async (): Promise<boolean> => {
    const overview = this.router.createUrlTree(['/overview'], { queryParamsHandling: 'preserve' });
    if (this.router.url !== this.router.serializeUrl(overview) && !await this.router.navigateByUrl(overview)) return false;
    this.menuOpen.set(false);
    await new Promise<void>(resolve => afterNextRender(() => resolve(), { injector: this.injector }));
    return true;
  };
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
  }

  skipDock(event: Event): void {
    event.preventDefault();
    this.dock().nativeElement.focus();
  }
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
