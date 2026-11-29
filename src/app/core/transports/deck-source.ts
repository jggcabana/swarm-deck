import type { LiveSource } from './live-source';
import type { ReplaySource } from '../../features/replay/replay-source';

export type DeckSource = LiveSource | ReplaySource;
