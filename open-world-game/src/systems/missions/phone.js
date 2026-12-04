// Marlow Bay — the phone job board. Tab ('input:phone') opens it; 'phone:start-job' { id } starts a job.
// While a job is running the first card on the board abandons it.
const ABANDON = '__abandon';

export const fmtTime = (s) => {
  s = Math.max(0, Math.round(+s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const fmtDist = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);

export function createPhoneBoard(game, jobs) {
  const { bus } = game;

  function boardJobs() {
    const out = [];
    const cur = jobs.active;
    if (cur) {
      out.push({
        id: ABANDON, title: `Abandon "${cur.def.title}"`, giver: 'On the clock', kind: cur.def.kind,
        blurb: 'Walk away from the job you are on. No pay, no hard feelings — it goes straight back on the board.', reward: 0, done: false,
      });
    }
    const list = jobs.list();
    // a job that just went wrong sits at the top, ready for another go
    list.sort((a, b) => (b.failed ? 1 : 0) - (a.failed ? 1 : 0));
    for (const j of list) {
      if (cur && cur.id === j.id) continue;
      const best = j.best !== null && j.best !== undefined ? ` Best time ${fmtTime(j.best)}.` : '';
      out.push({
        id: j.id, title: j.failed && !j.done ? `Retry: ${j.title}` : j.title, giver: j.giver, kind: j.kind, reward: j.reward, done: j.done,
        blurb: `${j.blurb || ''}${j.repeatable || j.done ? best : ''}`.trim(),
      });
    }
    return out;
  }

  function statRows() {
    const s = jobs.stats;
    const rows = [
      { label: 'Money earned on jobs', value: `$${Math.round(s.earned).toLocaleString('en-US')}` },
      { label: 'Jobs done', value: s.jobsDone },
      { label: 'Jobs gone wrong', value: s.jobsFailed },
      { label: 'Distance driven', value: fmtDist(s.driven) },
      { label: 'Distance on foot', value: fmtDist(s.walked) },
      { label: 'Top speed', value: `${Math.round(s.topSpeed * 3.6)} km/h` },
    ];
    const best = Object.entries(jobs.best)
      .map(([id, t]) => ({ def: jobs.get(id), t }))
      .filter((b) => b.def)
      .sort((a, b) => (a.def.order || 0) - (b.def.order || 0));
    for (const b of best) rows.push({ label: `Fastest · ${b.def.title}`, value: fmtTime(b.t) });
    return rows;
  }

  function open() {
    if (game.state !== 'playing' || game.ui.blocking) return false;
    game.ui.showPhone({ jobs: boardJobs(), stats: statRows() });
    bus.emit('phone:open');
    return true;
  }

  bus.on('input:phone', open);
  bus.on('phone:start-job', ({ id } = {}) => {
    if (id === ABANDON) {
      const cur = jobs.active;
      if (cur) { jobs.abort('Abandoned'); game.ui.toast(`"${cur.def.title}" abandoned — it's back on the board`, { kind: 'info' }); }
      return;
    }
    jobs.start(id, { from: 'phone' });
  });

  return { open, boardJobs, statRows, ABANDON };
}
