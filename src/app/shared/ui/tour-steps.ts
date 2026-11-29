export type TourMode = 'live' | 'replay';
export interface TourStep { target: string; title: string; body: string }
export const TOUR_KEYS = { live: 'swarmdeck.tour.v1.live', replay: 'swarmdeck.tour.v1.replay' } as const;
export const LIVE_TOUR: readonly TourStep[] = [
  { target: '[data-mode-plate]', title: 'Watching your fleet', body: 'Only real enrolled machines appear here. This board follows your relay as work happens.' },
  { target: '.live-pill', title: 'Check the connection', body: 'The dock shows connection state and the age of the last event. A mark sweeps when a heartbeat arrives.' },
  { target: '[data-tour="lines"]', title: 'Follow each machine', body: 'An enrolled machine stays In service while it heartbeats. After 90 seconds without a heartbeat, it is marked offline.' },
  { target: '[data-tour="attention"]', title: 'See what needs you', body: 'Disruptions appear as plain sentences, with where they happened and since when. Follow an entity link for the details.' },
  { target: '#rail', title: 'Find the work', body: 'Fleet shows your machines; Tasks and Inbox show what needs you. Their counts help you choose where to go next.' },
];
export const REPLAY_TOUR: readonly TourStep[] = [
  { target: '[data-mode-plate]', title: 'Reading the board', body: 'This is a recorded Relay run with simulated workers. Every view keeps that provenance visible.' },
  { target: 'app-service-dock', title: 'Watch events arrive', body: 'Press Play in the dock to fold events in order. Expand it to find incidents marked on the route strip.' },
  { target: '[data-tour="attention"]', title: 'See what needs you', body: 'Disruptions appear as plain sentences, with where they happened and since when. Follow an entity link for the details.' },
  { target: '[data-tour="lines"]', title: 'Follow the lines', body: 'Each machine has a line, and its controllers serve tasks like stops. Filled stops are held leases; hollow stops are free capacity.' },
  { target: '#rail', title: 'Find the work', body: 'Fleet shows the machines; Tasks and Inbox counts show what needs you. Choose a view to inspect the work.' },
  { target: '#scenario', title: 'Try another run', body: 'Choose a recorded run, then press Load to switch. Each run has its own event history.' },
];
export function tourSteps(mode: TourMode) { return mode === 'live' ? LIVE_TOUR : REPLAY_TOUR; }
