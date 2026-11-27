import { validateEvent } from './validate-event';

const ack = (context: Record<string, unknown>) => validateEvent({ schemaVersion: 1, streamId: 's', eventId: 'e', sequence: 1,
  eventType: 'MessageAcknowledged', timestamp: '2026-11-27T00:00:00Z',
  payload: { messageId: 'm', recipientId: 'commander' }, ...context });

describe('commander acknowledgement context', () => {
  it('accepts omitted context (contract) and the reserved commander pair (recorded Relay runs)', () => {
    expect(ack({}).kind).toBe('accept');
    expect(ack({ machineId: 'commander', agentId: 'commander' }).kind).toBe('accept');
  });
  it.each([
    { machineId: 'commander' }, { agentId: 'commander' },
    { machineId: 'machine-one', agentId: 'agent-one' }, { machineId: 'commander', agentId: 'agent-one' },
  ])('rejects any other context %o', context => {
    const result = ack(context);
    expect(result.kind).not.toBe('accept');
  });
});
