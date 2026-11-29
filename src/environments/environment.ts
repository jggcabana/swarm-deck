import { LiveSource } from '../app/core/transports/live-source';
import { SCENARIOS } from '../app/core/transports/scenarios';

export const environment = { live: true, sources: [{ id: 'live', name: 'Live' }, ...SCENARIOS], createLive: () => new LiveSource() };
