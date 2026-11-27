import { RelayEvent } from '../../core/events/event';
import { ProjectionState } from '../../core/projections/state';

/** Replay-local history for presentation; the shared reducer contract stays unchanged. */
export interface ReplayViewState extends ProjectionState { timeline?: RelayEvent[] }
