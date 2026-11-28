import { emptyProjection } from '../../core/projections/state';
import { sample } from '../events/events-fixtures';
import { InboxTab, inboxTab, selectInbox } from './inbox-selectors';

export function inboxFixture() {
  const state = emptyProjection();
  state.messages = [sample(1, { eventType: 'AgentMessageSent', taskId: null, payload: { messageId: 'message',
    recipientType: 'commander', recipientId: 'commander', senderId: 'controller-a', type: 'QUESTION',
    summary: 'May this synthetic task proceed?', taskId: 'delivery', boardRef: 'DCK-DEMO' } }) as typeof state.messages[number]];
  return state;
}
describe('Inbox selectors', () => {
  it('counts All, Questions and Unacknowledged from messageReceipts', () => {
    const rows = selectInbox(inboxFixture());
    expect((['All', 'Questions', 'Unacknowledged'] as InboxTab[]).map(tab => inboxTab(rows, tab).length)).toEqual([1, 1, 1]);
    expect(rows[0].ackLabel).toBe('Awaiting ack'); expect(rows[0].taskHref).toBe('#/tasks?task=delivery');
    expect(rows[0].taskLabel).toBe('DCK-DEMO'); expect(rows[0].sender).toBe('controller-a');
  });
  it.each([{}, { machineId: 'commander', agentId: 'commander' }])('acknowledges commander receipts with either allowed context: %j', context => {
    const state = inboxFixture();
    const ack = sample(2, { eventType: 'MessageAcknowledged', machineId: undefined, agentId: undefined,
      taskId: undefined, attemptId: undefined, payload: { messageId: 'message', recipientId: 'commander' }, ...context });
    state.acknowledgements = [ack as typeof state.acknowledgements[number]];
    const rows = selectInbox(state);
    expect(rows[0].acknowledged).toBe(true); expect(rows[0].ackLabel).toBe('Acked by commander · #2');
    expect(rows[0].acknowledgements[0].sequence).toBe(2); expect(inboxTab(rows, 'Unacknowledged')).toEqual([]);
  });
  it('does not invent ack state for legacy/broadcast messages or match another recipient', () => {
    const state = inboxFixture();
    state.acknowledgements = [sample(2, { eventType: 'MessageAcknowledged', payload: { messageId: 'message', recipientId: 'other' } }) as typeof state.acknowledgements[number]];
    expect(selectInbox(state)[0].acknowledged).toBe(false);
    state.messages[0].payload.messageId = undefined;
    expect(selectInbox(state)[0].ackLabel).toBe('Ack state unknown');
    state.messages[0].payload.messageId = 'message'; state.messages[0].payload.recipientType = 'broadcast';
    expect(selectInbox(state)[0].acknowledged).toBeNull();
  });
});
