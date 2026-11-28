import { emptyProjection } from '../../core/projections/state';
import { sample } from '../events/events-fixtures';

export function inboxFixture() {
  const state = emptyProjection();
  state.messages = [sample(1, { eventType: 'AgentMessageSent', taskId: null, payload: { messageId: 'message',
    recipientType: 'commander', recipientId: 'commander', senderId: 'controller-a', type: 'QUESTION',
    summary: 'May this synthetic task proceed?', taskId: 'delivery', boardRef: 'DCK-DEMO' } }) as typeof state.messages[number]];
  return state;
}

