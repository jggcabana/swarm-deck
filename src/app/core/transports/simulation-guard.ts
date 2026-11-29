import { Envelope, RelayEvent } from '../events/event';

export interface SimulationFinding { machineId: string | null; agentId: string | null; sequence: number }
const simulatedResources = (value: unknown): boolean => value !== null && typeof value === 'object' &&
  'simulated' in value && value.simulated === true;

/** Live boundary evidence, independent of reducer acceptance and latest resource readings. */
export function simulationFinding(event: RelayEvent | Envelope): SimulationFinding | null {
  const payload = event.payload as Record<string, unknown>;
  const simulated = payload['simulated'] === true || simulatedResources(payload['resources']) ||
    (event.eventType === 'UsageReported' && payload['source'] === 'simulated') ||
    (event.eventType === 'AgentRegistered' && typeof payload['runtime'] === 'string' && /\(simulated\)/i.test(payload['runtime']));
  return simulated ? { machineId: event.machineId ?? null, agentId: event.agentId ?? null, sequence: event.sequence } : null;
}
