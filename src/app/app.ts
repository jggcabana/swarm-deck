import { Location } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DeckState, scenarioHref } from './app.state';
import { ReplayControls } from './features/replay/replay-controls';
import { Icon } from './shared/ui/icon';

type Count = 'fleet' | 'tasks' | 'inbox' | 'events';
interface RailItem { path: string; label: string; count?: Count; unit?: string; hideZero?: boolean }

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ReplayControls, Icon],
  providers: [DeckState],
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  readonly deck = inject(DeckState);
  readonly menuOpen = signal(false);
  readonly rail: readonly RailItem[] = [
    { path: '/overview', label: 'Overview' },
    { path: '/fleet', label: 'Fleet', count: 'fleet', unit: 'machines' },
    { path: '/tasks', label: 'Tasks', count: 'tasks', unit: 'need attention', hideZero: true },
    { path: '/inbox', label: 'Inbox', count: 'inbox', unit: 'unacknowledged', hideZero: true },
    { path: '/usage', label: 'Usage' },
    { path: '/events', label: 'Events', count: 'events', unit: 'replayed' },
  ];
  /** "Relay ddc9d69 · 148 events" for a recorded run, "Synthetic · 105 events" otherwise. */
  readonly provenance = computed(() => {
    const source = this.deck.source();
    if (!source) return this.deck.scenario.name;
    const origin = source.synthetic ? 'Synthetic' : source.commit ? `Relay ${source.commit.slice(0, 7)}` : 'Recorded';
    return `${origin} · ${source.total} events`;
  });
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly location = inject(Location);

  constructor() {
    const router = inject(Router);
    let path: string | null = router.navigated ? router.url.split('?')[0] : null;
    router.events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (!(event instanceof NavigationEnd)) return;
      const next = event.urlAfterRedirects.split('?')[0];
      // Replay position updates replace the query only; a real route change moves focus to the new view.
      if (path !== null && next !== path) {
        this.menuOpen.set(false);
        this.main().nativeElement.focus();
      }
      path = next;
    });
  }

  count(item: RailItem): number | null {
    const value = item.count ? this.deck.counts()[item.count] : null;
    return value === null || (item.hideZero && value === 0) ? null : value;
  }
  changeScenario(id: string): void {
    this.navigate(scenarioHref(id, globalThis.location.pathname, this.location.path()));
  }
  /** A full load: the scenario selects the data file. */
  navigate(url: string): void { globalThis.location.assign(url); }
  reload(): void { globalThis.location.reload(); }
  skip(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
