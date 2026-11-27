// Converts a SwarmRelay events.jsonl recording into a Deck scenario file.
// Usage: node scripts/import-recording.mjs <events.jsonl> <provenance.json> <out.json> <short-label>
// The events are copied verbatim; the sha256 of the source file must match its provenance.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const [eventsPath, provenancePath, outPath, name] = process.argv.slice(2);
if (!eventsPath || !provenancePath || !outPath || !name) {
  console.error('usage: import-recording.mjs <events.jsonl> <provenance.json> <out.json> <short-label>');
  process.exit(2);
}
const raw = readFileSync(eventsPath);
const provenance = JSON.parse(readFileSync(provenancePath, 'utf8'));
const sha256 = createHash('sha256').update(raw).digest('hex');
if (sha256 !== provenance.eventsSha256) {
  console.error(`sha256 mismatch: ${sha256} != ${provenance.eventsSha256}`);
  process.exit(1);
}
const events = raw.toString('utf8').split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
if (events.length !== provenance.eventCount) {
  console.error(`event count ${events.length} != provenance ${provenance.eventCount}`);
  process.exit(1);
}
const commit = provenance.sourceCommit.slice(0, 7);
const scenario = {
  metadata: {
    label: `Recorded Relay run @ ${commit} (${provenance.assignment} ${name}; simulated workers)`,
    // Not hand-written: every event was emitted by a real Relay process. Workers were simulated.
    synthetic: false,
    source: {
      repository: 'swarm-relay',
      assignment: provenance.assignment,
      commit: provenance.sourceCommit,
      recordedAt: provenance.recordedAt,
      eventsSha256: sha256,
      eventCount: events.length,
    },
  },
  events,
};
writeFileSync(outPath, JSON.stringify(scenario, null, 2) + '\n');
console.log(`${outPath}: ${events.length} events from ${provenance.assignment} @ ${commit}`);
