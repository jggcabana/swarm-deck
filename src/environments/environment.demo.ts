import { SCENARIOS } from '../app/core/transports/scenarios';

// No runtime import of the live transport: the static build has no relay endpoint or Live option.
export const environment = { live: false, sources: SCENARIOS, createLive: () => null };
