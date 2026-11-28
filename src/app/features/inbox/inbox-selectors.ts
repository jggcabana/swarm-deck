import { messageReceipts } from '../../core/projections/selectors';
import { ProjectionState } from '../../core/projections/state';
import { identity } from '../../shared/ui/format';

export type InboxTab = 'All' | 'Questions' | 'Unacknowledged';
export function selectInbox(state: ProjectionState) {
  return messageReceipts(state).map(receipt => {
    const message = receipt.message;
    const acknowledgements = state.acknowledgements.filter(ack => receipt.acknowledgements.some(observed =>
      ack.payload.messageId === message.payload.messageId && observed.recipientId === ack.payload.recipientId && observed.acknowledgedAt === ack.timestamp));
    const taskId = message.payload.taskId ?? message.taskId ??
      [...state.tasks.values()].find(task => !!message.payload.boardRef && task.boardRef === message.payload.boardRef)?.id;
    const boardRef = message.payload.boardRef ?? (taskId ? state.tasks.get(taskId)?.boardRef : undefined);
    const ack = acknowledgements.at(-1);
    return { ...receipt, acknowledgements, type: message.payload.type ?? 'STATUS',
      sender: message.payload.senderId ?? identity(message.machineId, message.agentId),
      recipient: message.payload.recipientId, taskId, taskLabel: boardRef ?? taskId,
      taskHref: taskId ? `#/tasks?task=${encodeURIComponent(taskId)}` : null,
      ackLabel: receipt.acknowledged === true && ack ? `Acked by ${ack.payload.recipientId} · #${ack.sequence}` :
        receipt.acknowledged === false ? 'Awaiting ack' : 'Ack state unknown',
    };
  }).sort((a, b) => a.message.sequence - b.message.sequence);
}
export function inboxTab(rows: ReturnType<typeof selectInbox>, tab: InboxTab) {
  return rows.filter(row => tab === 'All' || (tab === 'Questions' ? row.type === 'QUESTION' : row.acknowledged === false));
}
