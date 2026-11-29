import { Envelope } from '../events/event';
import { simulationFinding } from './simulation-guard';

const event: Envelope = { schemaVersion: 1, streamId: 'live', eventId: 'event', sequence: 7,
  timestamp: '2026-01-01T00:00:00Z', eventType: 'HeartbeatReceived', machineId: 'laptop', agentId: 'agent', payload: {} };
describe('Live simulation boundary', () => {
  it.each([
    ['HeartbeatReceived', { simulated: true }], ['HeartbeatReceived', { resources: { simulated: true } }],
    ['UsageReported', { source: 'simulated' }], ['ApprovalRequested', { simulated: true }],
    ['ApprovalResolved', { simulated: true }], ['AgentRegistered', { runtime: 'mock (simulated)' }],
  ])('finds %s simulation evidence with canonical context', (eventType, payload) => {
    expect(simulationFinding({ ...event, eventType, payload })).toEqual({ machineId: 'laptop', agentId: 'agent', sequence: 7 });
  });
  it.each([
    ['HeartbeatReceived', { simulated: false, cpuPercent: 18, ramPercent: null }],
    ['UsageReported', { source: 'runner' }], ['AgentRegistered', { runtime: 'Relay.Agent' }],
    ['ApprovalRequested', { simulated: false }], ['ApprovalResolved', {}],
  ])('does not mark clean %s events', (eventType, payload) => {
    expect(simulationFinding({ ...event, eventType, payload })).toBeNull();
  });
  it('retains an explicit missing context for task-scoped approval events', () => {
    expect(simulationFinding({ ...event, machineId: null, agentId: null, eventType: 'ApprovalResolved', payload: { simulated: true } }))
      .toEqual({ machineId: null, agentId: null, sequence: 7 });
  });
});
