// A3 metric calculations (Team5_A3.pdf, Cards #1–#14), computed from raw events.
// Definitions follow the cards literally; operational choices that the cards leave open are
// listed in `notes` and documented in docs/RESEARCH_AND_METRICS.md.
// Targets are goals. They are reported next to measured values, never as results.

const DAY = 86400000;

export const TARGETS = {
  1: { value: 0.8, label: '≥ 80% (4 of 5)' },
  2: { value: 0.6, label: '≥ 60% (3 of 5)' },
  3: { value: 0.6, label: '≥ 60% (3 of 5)' },
  4: { value: 0.8, label: '≥ 80%' },
  5: { value: 0.6, label: '≥ 60%' },
  6: { value: 1, label: '≥ 1 closed gap per active student', kind: 'count' },
  7: { value: 0.6, label: '≥ 60% (3 of 5)' },
  8: { value: 2, label: '≥ 2 topics per active student', kind: 'count' },
  9: { value: 5, label: '5 test students recruited before the test', kind: 'count' },
  10: { value: 0.8, label: '≥ 80% (4 of 5)' },
  11: { value: 0.3, label: '≥ 30%' },
  12: { value: 0.4, label: '≥ 40% (2 of 5)' },
  13: { value: 0.8, label: '≥ 80%' },
  14: { value: 0.8, label: '≥ 80% (4 of 5)' },
};

const TUTOR_ORIGINS = ['diagnostic', 'chat'];

/** Monday 00:00 UTC of the ISO week containing `iso`. */
export function weekStart(iso) {
  const d = new Date(iso);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
}

export function weekKey(iso) {
  const start = weekStart(iso);
  const thursday = new Date(start.getTime() + 3 * DAY);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((thursday - yearStart) / DAY + 1) / 7);
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function weeksInData(events) {
  const map = new Map();
  for (const e of events) {
    const k = weekKey(e.ts);
    if (!map.has(k)) map.set(k, { key: k, start: weekStart(e.ts).toISOString(), end: new Date(weekStart(e.ts).getTime() + 7 * DAY).toISOString() });
  }
  return [...map.values()].sort((a, b) => (a.key < b.key ? 1 : -1));
}

function ratio(num, den) { return den > 0 ? num / den : null; }

function result(card, name, { numerator, denominator, value, notes = [], source, status, extra = {} }) {
  const v = value !== undefined ? value : ratio(numerator, denominator);
  const st = status || (denominator === 0 || v == null ? 'insufficient_data' : 'measured');
  return { card, name, target: TARGETS[card], numerator, denominator, value: st === 'measured' ? v : null, status: st, notes, source, ...extra };
}

/**
 * @param {object} input
 * @param {Array} input.events      raw analytics events
 * @param {object} [input.manual]   { participants: { [id]: { accessGrantedAt, channel, invitedCount, invitedStartedCount, paidPilotIntent } } }
 * @param {{start: string, end: string}|null} [input.week]
 * @param {boolean} [input.includeDemo]
 * @param {string} input.now        ISO timestamp used for "7-day window still open" checks
 */
export function computeMetrics({ events, manual = { participants: {} }, week = null, includeDemo = false, now }) {
  // Synthetic evaluation students are never research data, not even with "include demo activity".
  const scoped = events.filter((e) => e.participantKind !== 'synthetic' && (includeDemo || e.participantKind === 'study')).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const manualP = manual?.participants || {};
  const ids = new Set([...scoped.map((e) => e.participantId), ...Object.keys(manualP)]);
  const participants = [...ids].map((id) => profile(id, scoped.filter((e) => e.participantId === id), manualP[id] || {}));
  const N = participants.length;
  const nowMs = Date.parse(now);
  const inWeek = (e) => week && e.ts >= week.start && e.ts < week.end;

  const cards = [];

  // Card 1 — Gap Accuracy Rate (student-level; denominator = all test students)
  {
    let num = 0; let noFlags = 0;
    for (const p of participants) {
      const d = p.latestDecisions;
      const flagged = p.flaggedGapIds;
      if (!flagged.length) { noFlags++; continue; }
      const confirmed = flagged.filter((g) => d[g] === 'confirmed').length;
      if (confirmed / flagged.length > 0.5) num++;
    }
    cards.push(result(1, 'Gap Accuracy Rate', {
      numerator: num, denominator: N, source: 'In-app gap review (latest decision per flagged gap)',
      notes: [
        '“Most” = more than half of the tutor-flagged gaps, using the latest confirm/reject decision. Unreviewed gaps count as not confirmed.',
        noFlags ? `${noFlags} participant(s) had no flagged gaps; they stay in the denominator as the card specifies.` : null,
      ].filter(Boolean),
    }));
  }

  // Card 2 — Differentiation Rate
  {
    const num = participants.filter((p) => p.surveys.some((s) => s.props.differentiation === 'yes' && s.props.differentiationNamed === true)).length;
    cards.push(result(2, 'Differentiation Rate', { numerator: num, denominator: N, source: 'Post-session form (yes + named what was new)', notes: ['Counts “yes” only when the student also named what was new. The text itself is in the survey export.'] }));
  }

  // Card 3 — Second-Topic Return Rate (within 7 days of first session)
  {
    let num = 0; let open = 0;
    for (const p of participants) {
      if (!p.firstSessionAt) continue;
      const limit = Date.parse(p.firstSessionAt) + 7 * DAY;
      const firstStarts = new Map();
      for (const e of p.events.filter((x) => x.name === 'topic_started')) if (!firstStarts.has(e.topicId)) firstStarts.set(e.topicId, Date.parse(e.ts));
      const starts = [...firstStarts.values()].sort((a, b) => a - b);
      if (starts.length >= 2 && starts[1] <= limit) num++;
      else if (nowMs < limit) open++;
    }
    cards.push(result(3, 'Second-Topic Return Rate', {
      numerator: num, denominator: N, source: 'Session log (topic_started)',
      notes: [open ? `${open} participant(s) are still inside their 7-day window; evaluate once all windows close.` : null].filter(Boolean),
      extra: { windowOpen: open },
    }));
  }

  // Card 4 — Grounded Answer Trust Rate (answer-level)
  {
    const latest = new Map();
    for (const e of scoped.filter((x) => x.name === 'answer_reliability_rated')) latest.set(e.participantId + '|' + e.props.itemId, e.props.rating);
    const all = [...latest.values()];
    cards.push(result(4, 'Grounded Answer Trust Rate', { numerator: all.filter((r) => r === 'reliable').length, denominator: all.length, source: 'Reliable / not reliable rating after chat answers and explanations', notes: ['Latest rating per answer counts once.'] }));
  }

  // Card 5 — Targeted Explanation Clarity Rate (student-level)
  {
    let num = 0; let formYes = 0; let formRespondents = 0;
    for (const p of participants) {
      const firstViews = new Map();
      for (const e of p.events.filter((x) => x.name === 'explanation_viewed' && x.props.attempt === 1)) if (!firstViews.has(e.gapId)) firstViews.set(e.gapId, e);
      let clear = 0;
      for (const [gapId, view] of firstViews) {
        const after = p.events.filter((x) => x.gapId === gapId && x.ts >= view.ts && (x.name === 'explanation_feedback_given' || x.name === 'alternative_explanation_requested'));
        const first = after[0];
        if (first && first.name === 'explanation_feedback_given' && first.props.kind === 'understood') clear++;
      }
      if (firstViews.size && clear / firstViews.size > 0.5) num++;
      const s = p.surveys[p.surveys.length - 1];
      if (s && s.props.explanationHelped) { formRespondents++; if (s.props.explanationHelped === 'first') formYes++; }
    }
    cards.push(result(5, 'Targeted Explanation Clarity Rate', {
      numerator: num, denominator: N, source: 'In-app: first feedback after the first explanation of each gap',
      notes: ['A student counts when, for more than half of their explained gaps, the first reaction to the first explanation was “I understand” (no repeat request first).',
        `Post-session form cross-check: ${formYes} of ${formRespondents} respondent(s) said the first explanation was enough.`],
    }));
  }

  // Weekly cards 6, 7, 8
  const weekly = week ? scoped.filter(inWeek) : [];
  const activeIds = new Set(weekly.filter((e) => e.name === 'topic_completed').map((e) => e.participantId));
  const firstClosure = new Map();
  for (const e of scoped.filter((x) => x.name === 'gap_formally_resolved')) if (!firstClosure.has(e.participantId + '|' + e.gapId)) firstClosure.set(e.participantId + '|' + e.gapId, e);
  const closuresInWeek = [...firstClosure.values()].filter((e) => inWeek(e) && TUTOR_ORIGINS.includes(e.props.origin) && e.props.method === 'formal_recheck' && e.props.itemAuthoredBy === 'team');
  const weekNote = week ? null : 'Pick a week to compute weekly cards.';
  cards.push(result(6, 'Closed Gaps per Active Student', {
    numerator: closuresInWeek.length, denominator: week ? activeIds.size : 0, source: 'gap_formally_resolved (team-authored item + student confirmation)',
    notes: [weekNote, 'Only tutor-flagged gaps, closed by a team-authored item and confirmed by the student. Practice never counts. Each gap counts once.'].filter(Boolean),
  }));
  cards.push(result(7, 'Weekly Active Student Rate', {
    numerator: activeIds.size, denominator: week ? N : 0, source: 'topic_completed in the selected week',
    notes: [weekNote, 'Active = completed at least one topic in the week (A3). Opening the app does not count.'].filter(Boolean),
  }));
  {
    const topicsDone = new Set(weekly.filter((e) => e.name === 'topic_completed').map((e) => e.participantId + '|' + e.topicId));
    cards.push(result(8, 'Topics per Active Student', { numerator: topicsDone.size, denominator: week ? activeIds.size : 0, source: 'topic_completed in the selected week', notes: [weekNote, 'Each topic counts once per student per week.'].filter(Boolean) }));
  }

  // Card 9 — New students by channel (per week)
  {
    const byChannel = {};
    let count = 0;
    for (const p of participants) {
      if (!p.accessAt) continue;
      if (week && !(p.accessAt >= week.start && p.accessAt < week.end)) continue;
      const ch = p.channel || 'unknown';
      byChannel[ch] = (byChannel[ch] || 0) + 1;
      count++;
    }
    cards.push(result(9, 'New Students by Channel', {
      numerator: count, denominator: null, value: count, status: N ? 'measured' : 'insufficient_data',
      source: 'Onboarding question “How did you hear about us?” + team sheet', notes: [week ? 'Counted for the selected week.' : 'All weeks.'], extra: { breakdown: byChannel },
    }));
  }

  // Card 10 — AHA Rate (confirmed ≥ 1 tutor-flagged gap in the first session)
  {
    const num = participants.filter((p) => {
      const first = p.events.filter((e) => e.sessionId === p.firstSessionId && (e.name === 'gap_confirmed' || e.name === 'gap_rejected') && TUTOR_ORIGINS.includes(e.props.origin));
      const latest = {};
      for (const e of first) latest[e.gapId] = e.name;
      return Object.values(latest).includes('gap_confirmed');
    }).length;
    cards.push(result(10, 'AHA Rate', { numerator: num, denominator: N, source: 'gap_confirmed during the first session', notes: ['First session = the participant’s first session_started. A later change of mind inside that session is respected.'] }));
  }

  // Card 11 — Invite Acceptance (manual)
  {
    let invited = 0; let started = 0; let any = false;
    for (const m of Object.values(manualP)) {
      if (Number.isFinite(m.invitedCount)) { any = true; invited += m.invitedCount; started += Number.isFinite(m.invitedStartedCount) ? m.invitedStartedCount : 0; }
    }
    cards.push(result(11, 'Invite Acceptance Rate', { numerator: started, denominator: invited, status: any ? undefined : 'manual_missing', source: 'Team sheet (manual import)', notes: ['Collected manually by the team; import it as CSV in the Research view.'] }));
  }

  // Card 12 — Paid Pilot Intent (manual)
  {
    const rows = Object.values(manualP).filter((m) => typeof m.paidPilotIntent === 'boolean');
    cards.push(result(12, 'Paid Pilot Intent Rate', { numerator: rows.filter((m) => m.paidPilotIntent).length, denominator: N, status: rows.length ? undefined : 'manual_missing', source: 'Contact sheet after the 1-week follow-up (manual import)', notes: ['Not collected in the app; no payment features exist.'] }));
  }

  // Card 13 — Diagnosis Accuracy Rating (latest rating per student)
  {
    const raters = participants.map((p) => [...p.surveys].reverse().find((s) => Number.isFinite(s.props.diagnosisRating))).filter(Boolean);
    cards.push(result(13, 'Diagnosis Accuracy Rating', { numerator: raters.filter((s) => s.props.diagnosisRating >= 4).length, denominator: raters.length, source: 'Post-session form (1–5)', notes: ['Latest rating per student.'] }));
  }

  // Card 14 — First-Diagnostic Adoption (within 7 days of access)
  {
    let num = 0; let open = 0; let den = 0;
    for (const p of participants) {
      if (!p.accessAt) continue;
      den++;
      const limit = Date.parse(p.accessAt) + 7 * DAY;
      const done = p.events.find((e) => e.name === 'diagnostic_completed');
      if (done && Date.parse(done.ts) <= limit) num++;
      else if (nowMs < limit) open++;
    }
    cards.push(result(14, 'First-Diagnostic Adoption Rate', {
      numerator: num, denominator: den, source: 'Access date (team sheet or first app entry) + diagnostic_completed',
      notes: ['Access date = team sheet value if imported, otherwise first app entry.', open ? `${open} participant(s) are still inside their 7-day window.` : null].filter(Boolean),
      extra: { windowOpen: open },
    }));
  }

  return { participants, cards, scope: { includeDemo, week, participantCount: N } };
}

function profile(id, events, manual) {
  const sessions = events.filter((e) => e.name === 'session_started');
  const firstSession = sessions[0] || null;
  const access = events.find((e) => e.name === 'student_access_granted');
  const flagged = [];
  const latestDecisions = {};
  for (const e of events) {
    if (e.name === 'gap_detected' && TUTOR_ORIGINS.includes(e.props.origin) && !flagged.includes(e.gapId)) flagged.push(e.gapId);
    if (e.name === 'gap_confirmed') latestDecisions[e.gapId] = 'confirmed';
    if (e.name === 'gap_rejected') latestDecisions[e.gapId] = 'rejected';
  }
  return {
    id,
    kind: events[0]?.participantKind || 'study',
    events,
    surveys: events.filter((e) => e.name === 'feedback_submitted'),
    firstSessionId: firstSession?.sessionId || null,
    firstSessionAt: firstSession?.ts || null,
    accessAt: manual.accessGrantedAt || access?.ts || null,
    channel: manual.channel || access?.props.channel || null,
    flaggedGapIds: flagged,
    latestDecisions,
    summary: {
      sessions: sessions.length,
      diagnosticsCompleted: events.filter((e) => e.name === 'diagnostic_completed').length,
      topicsCompleted: new Set(events.filter((e) => e.name === 'topic_completed').map((e) => e.topicId)).size,
      gapsFlagged: flagged.length,
      gapsConfirmed: Object.entries(latestDecisions).filter(([g, d]) => d === 'confirmed' && flagged.includes(g)).length,
      gapsRejected: Object.entries(latestDecisions).filter(([g, d]) => d === 'rejected' && flagged.includes(g)).length,
      formallyClosed: new Set(events.filter((e) => e.name === 'gap_formally_resolved').map((e) => e.gapId)).size,
      practiceAttempts: events.filter((e) => e.name === 'practice_attempted').length,
      surveys: events.filter((e) => e.name === 'feedback_submitted').length,
      lastSeen: events[events.length - 1]?.ts || null,
    },
  };
}

/** How complete is the research data? Shown in the Research view. */
export function dataCompleteness(participants) {
  const n = participants.length;
  const has = (fn) => participants.filter(fn).length;
  return [
    { label: 'Access date known', count: has((p) => !!p.accessAt), total: n },
    { label: 'Completed a diagnostic', count: has((p) => p.summary.diagnosticsCompleted > 0), total: n },
    { label: 'Reviewed flagged gaps', count: has((p) => p.summary.gapsConfirmed + p.summary.gapsRejected > 0), total: n },
    { label: 'Submitted a post-session form', count: has((p) => p.summary.surveys > 0), total: n },
    { label: 'Completed a topic', count: has((p) => p.summary.topicsCompleted > 0), total: n },
    { label: 'Channel known (Card #9)', count: has((p) => !!p.channel), total: n },
  ];
}
