export type TourMode = 'live' | 'replay';
export interface TourStep { target: string; title: string; body: string }
export const TOUR_KEYS = { live: 'swarmdeck.tour.v1.live', replay: 'swarmdeck.tour.v1.replay' } as const;
export const LIVE_TOUR: readonly TourStep[] = [
  { target: '[data-mode-plate]', title: 'Watching your fleet', body: 'Only your real, connected machines appear here. The board updates as their work happens.' },
  { target: '.live-pill', title: 'Check the connection', body: 'The dock shows whether the board is connected and how long ago the last update came in. A mark sweeps each time a machine checks in.' },
  { target: '[data-tour="lines"]', title: 'Follow each machine', body: 'Each machine shows In service while it keeps checking in. If it goes quiet for 90 seconds, it is marked offline.' },
  { target: '[data-tour="attention"]', title: 'See what needs you', body: 'Problems show up here as plain sentences: what went wrong, where, and since when. Select one for the details.' },
  { target: '#rail', title: 'Find the work', body: 'Fleet shows your machines; Tasks and Inbox show what needs you. Their counts help you choose where to go next.' },
];
export const REPLAY_TOUR: readonly TourStep[] = [
  { target: '[data-mode-plate]', title: 'Reading the board', body: 'You are watching a recording, not live work. The label at the top of every page tells you which one you are looking at.' },
  { target: 'app-service-dock', title: 'Watch events arrive', body: 'Press Play in the dock to replay the run step by step. Expand the dock to jump straight to the moments where something went wrong.' },
  { target: '[data-tour="attention"]', title: 'See what needs you', body: 'Problems show up here as plain sentences: what went wrong, where, and since when. Select one for the details.' },
  { target: '[data-tour="lines"]', title: 'Follow the lines', body: 'Each machine is a line and each task is a stop on it. A filled stop is work in progress; a hollow stop is room for more.' },
  { target: '#rail', title: 'Find the work', body: 'Fleet shows the machines; Tasks and Inbox counts show what needs you. Choose a view to inspect the work.' },
  { target: '#scenario', title: 'Try another run', body: 'Choose a recorded run, then press Load to switch. Each run has its own event history.' },
];
export function tourSteps(mode: TourMode) { return mode === 'live' ? LIVE_TOUR : REPLAY_TOUR; }
