// Research data export (JSON / CSV) and import helpers.

const EVENT_COLUMNS = ['eventId', 'ts', 'name', 'participantId', 'participantKind', 'sessionId', 'aiMode', 'appVersion', 'projectId', 'topicId', 'gapId', 'explanationId', 'answerId', 'attemptId', 'questionId', 'diagnosticId', 'props'];

/** CSV cell with quoting and spreadsheet formula-injection protection. */
export function csvCell(value) {
  if (value == null) return '';
  let s = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function toCsv(rows, columns) {
  const lines = [columns.join(',')];
  for (const r of rows) lines.push(columns.map((c) => csvCell(r[c])).join(','));
  return lines.join('\r\n');
}

export function eventsToCsv(events) {
  return toCsv(events, EVENT_COLUMNS);
}

export function participantsToCsv(participants) {
  const rows = participants.map((p) => ({ participantId: p.id, kind: p.kind, accessAt: p.accessAt, channel: p.channel, firstSessionAt: p.firstSessionAt, ...p.summary }));
  const cols = ['participantId', 'kind', 'accessAt', 'channel', 'firstSessionAt', 'sessions', 'diagnosticsCompleted', 'topicsCompleted', 'gapsFlagged', 'gapsConfirmed', 'gapsRejected', 'formallyClosed', 'practiceAttempts', 'surveys', 'lastSeen'];
  return toCsv(rows, cols);
}

export function metricsToCsv(cards) {
  const rows = cards.map((c) => ({ card: c.card, name: c.name, status: c.status, value: c.value, numerator: c.numerator, denominator: c.denominator, target: c.target?.label, source: c.source, notes: c.notes.join(' | ') }));
  return toCsv(rows, ['card', 'name', 'status', 'value', 'numerator', 'denominator', 'target', 'source', 'notes']);
}

/**
 * The participant's own export ("Download my data"), which they can send to the team.
 * Contains events, survey answers and verification results; no chat text or material content.
 */
export function buildParticipantExport({ participant, events, state, appVersion, now }) {
  return {
    kind: 'ald-participant-export',
    exportVersion: 1,
    synthetic: participant.kind === 'synthetic', // automated evaluation student: never research data
    exportedAt: now,
    appVersion,
    participant: { participantId: participant.participantId, kind: participant.kind, channel: participant.channel },
    events: events.filter((e) => e.participantId === participant.participantId),
    surveys: Object.values(state.surveys),
    formalAttempts: Object.values(state.formalAttempts).map(({ text, ...rest }) => ({ ...rest, hasText: !!text })),
    gaps: Object.values(state.gaps).map((g) => ({
      id: g.id, projectId: g.projectId, topicIds: g.topicIds, conceptId: g.conceptId, cause: g.cause,
      misconceptionId: g.misconceptionId, certainty: g.certainty, origin: g.origin, status: g.status,
      history: g.history, rejectionReason: g.rejectionReason, resolution: g.resolution || null,
    })),
  };
}

export function parseManualCsv(text) {
  // columns: participant_id, access_granted_at, channel, invited_count, invited_started_count, paid_pilot_intent
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { ok: false, error: 'Empty file', participants: {} };
  const header = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (n) => header.indexOf(n);
  if (idx('participant_id') < 0) return { ok: false, error: 'Missing column participant_id', participants: {} };
  const participants = {};
  for (const line of lines.slice(1)) {
    const c = splitCsvLine(line);
    const id = (c[idx('participant_id')] || '').trim();
    if (!id) continue;
    const num = (n) => { const v = c[idx(n)]; const x = Number(v); return v != null && v !== '' && Number.isFinite(x) ? x : undefined; };
    const access = (c[idx('access_granted_at')] || '').trim();
    const intent = (c[idx('paid_pilot_intent')] || '').trim().toLowerCase();
    participants[id] = {
      accessGrantedAt: access && !Number.isNaN(Date.parse(access)) ? new Date(access).toISOString() : undefined,
      channel: (c[idx('channel')] || '').trim() || undefined,
      invitedCount: num('invited_count'),
      invitedStartedCount: num('invited_started_count'),
      paidPilotIntent: ['yes', 'true', '1', 'contact'].includes(intent) ? true : ['no', 'false', '0'].includes(intent) ? false : undefined,
    };
  }
  return { ok: true, participants };
}

function splitCsvLine(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}

export const MANUAL_CSV_TEMPLATE = 'participant_id,access_granted_at,channel,invited_count,invited_started_count,paid_pilot_intent\r\nT5-EXAMPLE,2026-11-30,group chat,2,1,yes\r\n';

export function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
