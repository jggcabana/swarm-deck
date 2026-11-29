import { inspectorFields, attemptField } from './fleet-selectors';
import { agentKey, emptyProjection } from '../../core/projections/state';
import { selectViews } from '../../shared/ui/view-selectors';
import { fleetFixture } from './fleet-fixtures';
import { heartbeatAge, nodeAddress, selectFleet } from './fleet-selectors';

const fleet = (state = fleetFixture()) => selectFleet(state, selectViews(state).machines);

describe('Fleet selectors', () => {
  it('derives authoritative slots with boardRef links and sub-agents under their task', () => {
    const [controller] = fleet()[0].controllers;
    expect(controller.fleet.leaseCapacity).toBe(3);
    expect(controller.slots.map(s => [s.label, s.href, s.subagents[0].subagentId]))
      .toEqual([['DCK-TEST', '#/tasks?task=t', 'sub-1']]);
    const state = fleetFixture();
    state.tasks.get('t')!.currentAttempt = 'replacement';
    expect(fleet(state)[0].controllers[0].slots).toEqual([]);
  });

  it('uses idleWithWork only when an authoritative lease and zero reported sub-agents coexist', () => {
    const state = fleetFixture();
    const agent = state.agents.get(agentKey('m', 'c'))!;
    expect(fleet(state)[0].controllers[0].fleet.idleWithWork.value).toBe(false);
    agent.load!.activeSubagents = 0;
    expect(fleet(state)[0].controllers[0].fleet.idleWithWork.value).toBe(true);
    expect(fleet(state)[0].attention).toBe(true);
    agent.load = undefined;
    expect(fleet(state)[0].controllers[0].fleet.idleWithWork.value).toBe(false);
  });

  it('uses shared effective status and exposes conflicting usage as attention', () => {
    const state = fleetFixture();
    state.agents.get(agentKey('m', 'c'))!.workerState = 'exhausted';
    const controller = fleet(state)[0].controllers[0];
    expect(controller.effective.state).toBe('exhausted');
    expect(controller.effective.conflict).toBe('Worker reports exhausted; last usage report 85 % (simulated)');
    expect(controller.attention).toBe(true);
  });

  it('keeps offline machines visible to attention even with no controllers', () => {
    const state = fleetFixture();
    state.agents.clear();
    state.machines.get('m')!.status = 'offline';
    expect(fleet(state)[0].attention).toBe(true);
    expect(fleet(emptyProjection())).toEqual([]);
  });

  it('uses wall time for live inspector heartbeat/progress and future times while preserving replay offsets', () => {
    const state = fleetFixture(), machine = fleet(state)[0], controller = machine.controllers[0];
    const now = Date.parse(state.asOf!) + 65000;
    const fields = inspectorFields(machine, controller, '2026-01-01T00:00:00Z', now);
    expect(fields.find(field => field.label === 'Last heartbeat')?.value).toBe('1 min 5 s ago');
    expect(fields.find(field => field.label === 'Last progress')?.value).toBe('1 min 5 s ago');
    expect(fields.find(field => field.label === 'Usage resets')?.value).toMatch(/^in /);
    expect(inspectorFields(machine, controller, '2026-01-01T00:00:00Z').find(field => field.label === 'Last heartbeat')?.value).toBe('+00:10.0');
  });

  it('uses replay time for heartbeat age and the documented machine/controller address', () => {
    expect(heartbeatAge('2026-01-01T00:00:00Z', '2026-01-01T00:00:45Z')).toBe('45 s ago');
    expect(heartbeatAge(undefined, null)).toBe('unknown');
    expect([nodeAddress('m'), nodeAddress('m', 'c')]).toEqual(['m', 'm/c']);
  });
});

describe('Fleet inspector attempt field', () => {
  it('reads an attempt key as the task and a shortened attempt ID, with the full ID in the title', () => {
    expect(attemptField(JSON.stringify(['pan-103', 'b8a080f8123b41bf9b26b93ac8d78956']))).toEqual({ label: 'Active attempt',
      value: 'pan-103 · attempt b8a080f8', title: 'pan-103 · attempt b8a080f8123b41bf9b26b93ac8d78956' });
    expect(attemptField(JSON.stringify(['work', 'a']))).toEqual({ label: 'Active attempt', value: 'work · attempt a', title: 'work · attempt a' });
    // Never the raw JSON key.
    expect(attemptField('not json').value).toBe('not json');
  });
});
