import { RelayEvent } from '../../core/events/event';
import { agentKey, emptyProjection } from '../../core/projections/state';
import { selectViews } from '../../shared/ui/view-selectors';
import { DEFAULT_TASK_QUERY, selectAttempts, selectTaskGroups, selectTaskRows, TaskSort, TaskView } from './tasks-selectors';

const task = (id: string, status: TaskView['status'] = 'running'): TaskView => ({
  id, status, title: id, dependsOn: [], requiredCapabilities: [], approvals: [], attempts: [],
});
const attempt = (id: string, current = true): TaskView['attempts'][number] => ({
  id, taskId: 'a', current, fence: null, machineId: 'm', agentId: 'c', leaseId: `lease-${id}`, status: 'running',
  acquiredAt: '2026-01-01T00:00:00Z', expiresAt: '2026-01-01T00:01:00Z', events: [],
});
const event = (sequence: number, eventType: string, payload: object = {}): RelayEvent => ({
  schemaVersion: 1, streamId: 'test', eventId: `e${sequence}`, sequence, eventType, payload,
  timestamp: '2026-01-01T00:00:00Z', machineId: 'm', agentId: 'c', taskId: 'a', attemptId: 'old',
}) as RelayEvent;

describe('Tasks selectors', () => {
  it('groups one row per task into fixed sections, including poisoned and expired failures, without mutation', () => {
    const tasks = ['failed', 'blocked', 'awaiting approval', 'running', 'leased', 'queued', 'completed', 'cancelled']
      .map((status, i) => task(String(i), status as TaskView['status']));
    tasks[0].poisonAttempts = 3;
    const before = structuredClone(tasks);
    const result = selectTaskGroups(tasks, [], DEFAULT_TASK_QUERY);
    expect(result.groups.map(g => [g.name, g.rows.length])).toEqual([
      ['Needs attention', 3], ['In progress', 2], ['Queued', 1], ['Done', 1], ['Cancelled', 1],
    ]);
    expect(result.groups.flatMap(g => g.rows)).toHaveLength(tasks.length);
    expect(tasks).toEqual(before);
    expect(selectTaskGroups([], [], DEFAULT_TASK_QUERY).groups).toEqual([]);
  });

  it.each(['title', 'id', 'boardRef'] as const)('searches %s case-insensitively and counts statuses before the status chip', field => {
    const work = task('a'); work[field] = 'Find-ME';
    work.approvals.push({ id: 'p', taskId: 'a', request: { approvalId: 'p', category: 'change', summary: 'Check', impact: 'Synthetic' } });
    expect(selectTaskGroups([work, task('b')], [], { ...DEFAULT_TASK_QUERY, search: ' FIND-me ', approvals: true }).total).toBe(1);
    expect(selectTaskGroups([work], [], { ...DEFAULT_TASK_QUERY, status: 'queued' }).counts['running']).toBe(1);
    work.approvals[0].resolution = { approvalId: 'p', decision: 'approved', operatorId: 'synthetic' };
    expect(selectTaskGroups([work], [], { ...DEFAULT_TASK_QUERY, approvals: true }).groups).toEqual([]);
  });

  it.each(['task', 'board', 'holder', 'status', 'progress', 'expiry', 'attempts'] as TaskSort[])('sorts %s in both directions, leaving unknowns last', sort => {
    const a = { ...task('a'), title: 'Z', boardRef: 'Z', progressPercent: 80, attempts: [{ ...attempt('one'), machineId: 'z' }] };
    const b = { ...task('b', 'leased'), title: 'A', boardRef: 'A', progressPercent: 10,
      attempts: [{ ...attempt('two'), machineId: 'a', expiresAt: '2026-01-01T00:00:20Z' }, attempt('old', false)] };
    const asc = sort === 'attempts' ? ['a', 'b'] : ['b', 'a'];
    for (const descending of [false, true]) expect(selectTaskGroups([a, b], [], { ...DEFAULT_TASK_QUERY, sort, descending })
      .groups[0].rows.map(row => row.id)).toEqual(descending ? [...asc].reverse() : asc);
    expect(selectTaskGroups([a, { ...task('unknown'), progressPercent: null }], [], {
      ...DEFAULT_TASK_QUERY, sort: 'progress', descending: true,
    }).groups[0].rows.at(-1)?.id).toBe('unknown');
  });

  it.each(['offline', 'exhausted', 'paused', 'draining'] as const)('names the effective %s holder and stops claiming ownership after expiry', workerState => {
    const state = emptyProjection();
    state.agents.set(agentKey('m', 'c'), { id: 'c', machineId: 'm', status: 'busy', workerState, capabilities: [] });
    state.machines.set('m', { id: 'm', status: 'online', capabilities: [] });
    const work = { ...task('a'), attempts: [attempt('one')] };
    const row = selectTaskRows([work], selectViews(state).machines)[0];
    expect(row.effective?.state).toBe(workerState);
    expect(row.warning).toContain(workerState);
    work.status = 'queued'; work.attempts[0].status = 'expired';
    expect(selectTaskRows([work], [])[0]).toMatchObject({ holder: undefined, unheld: 'None (requeued)' });
  });

  it.each(['stale-attempt', 'stale-base', 'duplicate'])('attaches %s to its rejected attempt and counts it once on the task', code => {
    const old = { ...attempt('old', false), status: 'superseded' as const, events: [event(1, 'TaskAssigned'), event(4, 'ResultRejected', { code, summary: 'Late result' })] };
    const current = { ...attempt('new'), events: [event(3, 'TaskAssigned')] };
    const work = { ...task('a'), attempts: [old, current] };
    expect(selectTaskRows([work], [])[0].rejected).toBe(1);
    const history = selectAttempts(work);
    expect(history[0].events[1]).toMatchObject({ late: true, event: { payload: { code } } });
    const orphan = { ...event(6, 'ResultRejected', { code, summary: 'Unknown attempt' }), attemptId: 'missing' } as typeof old.events[number];
    const rejections = [old.events[1], orphan] as Parameters<typeof selectTaskRows>[2];
    expect(selectTaskRows([work], [], rejections)[0].rejected).toBe(2);
    expect(history[1].events.every(e => !e.late)).toBe(true);
    old.events.push(event(5, 'TaskCompleted', { summary: 'Late', verification: [{ command: 'build', status: 'PASS' }] }));
    expect(selectAttempts(work)[0].events[2]).toMatchObject({ late: true, verification: [{ command: 'build', status: 'PASS' }] });
  });

  it.each(['TaskCancelled', 'TaskPoisoned', 'TaskExpired', 'TaskRequeued'])('marks same-timestamp telemetry after %s as no authority', type => {
    const work = { ...task('a'), attempts: [{ ...attempt('old'), status: 'cancelled' as const,
      events: [event(1, 'TaskAssigned'), event(3, 'TaskProgressReported', { summary: 'Too late' })] }] };
    expect(selectAttempts(work, [event(2, type)])[0].events[1].late).toBe(true);
  });
});
