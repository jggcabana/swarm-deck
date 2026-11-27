import { Component, inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { DeckState } from './app.state';
import { Communications } from './features/communications/communications';
import { Overview } from './features/overview/overview';
import { Tasks } from './features/tasks/tasks';
import { Topology } from './features/topology/topology';
import { EmptyState } from './shared/ui/empty-state';

// Each page mounts an existing view on the shared deck state until its own brief replaces it.
const page = ':host { display: block; padding: var(--space-5); background: var(--panel); border: 1px solid var(--hairline); }';

@Component({ selector: 'app-overview-page', imports: [Overview], styles: page,
  template: `<app-overview [kpis]="deck.views().kpis" />` })
class OverviewPage { protected readonly deck = inject(DeckState); }

@Component({ selector: 'app-fleet-page', imports: [Topology], styles: page,
  template: `<app-topology [controller]="deck.views().controller" [machines]="deck.views().machines" />` })
class FleetPage { protected readonly deck = inject(DeckState); }

@Component({ selector: 'app-tasks-page', imports: [Tasks], styles: page,
  template: `<app-tasks [tasks]="deck.views().tasks" />` })
class TasksPage { protected readonly deck = inject(DeckState); }

@Component({ selector: 'app-communications-page', imports: [Communications], styles: page,
  template: `<app-communications [events]="deck.views().communications" [machines]="deck.views().machines" />` })
class CommunicationsPage { protected readonly deck = inject(DeckState); }

@Component({ selector: 'app-usage-page', imports: [EmptyState], styles: page + ' h2 { margin: 0; font-size: var(--text-md); }',
  template: `<h2>Usage</h2>
    <app-empty-state message="Usage history is not built yet. Each controller's current usage window, source and freshness are on Fleet."
      actionLabel="Open Fleet" (action)="openFleet()" />` })
class UsagePage {
  private readonly router = inject(Router);
  protected openFleet(): void { void this.router.navigate(['/fleet'], { queryParamsHandling: 'preserve' }); }
}

const title = (view: string) => `${view} · SwarmDeck · SIMULATION / REPLAY`;
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  { path: 'overview', component: OverviewPage, title: title('Overview') },
  { path: 'fleet', component: FleetPage, title: title('Fleet') },
  { path: 'tasks', component: TasksPage, title: title('Tasks') },
  { path: 'inbox', component: CommunicationsPage, title: title('Inbox') },
  { path: 'usage', component: UsagePage, title: title('Usage') },
  { path: 'events', component: CommunicationsPage, title: title('Events') },
  { path: '**', redirectTo: 'overview' },
];
