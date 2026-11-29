import { Component, inject } from '@angular/core';
import { Routes } from '@angular/router';
import { DECK_BUILD, sourceSelection } from './app.state';
import { PlatformLocation } from '@angular/common';
import { DeckState } from './app.state';
import { InboxPage } from './features/inbox/inbox';
import { EventsPage } from './features/events/events';
import { Overview } from './features/overview/overview';
import { Tasks } from './features/tasks/tasks';
import { FleetPage } from './features/fleet/fleet';
import { UsagePage } from './features/usage/usage';

// Each page mounts an existing view on the shared deck state until its own brief replaces it.
const page = ':host { display: block; }';

@Component({ selector: 'app-overview-page', imports: [Overview], styles: page,
  template: `<app-overview [kpis]="deck.views().kpis" />` })
class OverviewPage { protected readonly deck = inject(DeckState); }

@Component({ selector: 'app-tasks-page', imports: [Tasks], styles: page,
  template: `<app-tasks [tasks]="deck.views().tasks" />` })
class TasksPage { protected readonly deck = inject(DeckState); }

const title = (view: string) => () => {
  const platform = inject(PlatformLocation);
  const live = sourceSelection(platform.search, platform.hash, inject(DECK_BUILD).live) === null;
  return `${view} · SwarmDeck · ${live ? 'LIVE' : 'SIMULATION / REPLAY'}`;
};
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  { path: 'overview', component: OverviewPage, title: title('Overview') },
  { path: 'fleet', component: FleetPage, title: title('Fleet') },
  { path: 'tasks', loadComponent: () => import('./features/tasks/tasks').then(m => m.TaskBoardPage), title: title('Tasks') },
  { path: 'inbox', component: InboxPage, title: title('Inbox') },
  { path: 'usage', component: UsagePage, title: title('Usage') },
  { path: 'events', component: EventsPage, title: title('Events') },
  { path: '**', redirectTo: 'overview' },
];
