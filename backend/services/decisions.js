// Turns a risk into a decision by comparing what each choice is expected to cost.
//   waiting   = risk if nothing is done x cost of an outage
//   a fix     = its price + risk left afterwards x cost of an outage
// The model gives the risks. The prices are assumptions a person can change.
import { ACTIONS, ACTION_IDS } from './remediation.js';

export const DEFAULT_COSTS = {
  outage: { Database: 500000, API: 400000, Application: 300000, Compute: 200000, Cache: 150000, Telemetry: 100000, 'Real machine': 50000 },
  fix: { clear_disk: 2000, restart_workers: 8000, add_capacity: 20000, restore_cooling: 15000 }
};
// Four readings are resources that can run out. The rest (latency, errors, response time...)
// are symptoms: many problems cause them, so they do not say what to fix.
const RESOURCES = {
  cpu: { full: 100, fix: 'add_capacity' },
  ram: { full: 100, fix: 'restart_workers' },
  disk: { full: 100, fix: 'clear_disk' },
  temperature: { full: 100, fix: 'restore_cooling' }
};
const CLEAR_SIGN = 0.1; // a resource must have used a tenth of its spare room to be blamed

const LIKELY = 0.6; // act early if this share of the forecast futures cross the alert line
const MAYBE = 0.25;

// What the autopilot may do alone. Restarting drops live requests and cooling needs hands on site.
export const NEEDS_APPROVAL = {
  restart_workers: 'A restart drops live requests',
  restore_cooling: 'Someone has to be at the machine'
};
const CONFIRM = 2;   // same decision this many checks in a row before the autopilot acts
const LINGER = 5;    // checks a "watch" must last before it is worth writing down
const COOLDOWN = 8;  // checks to wait after a fix, so its effect can show
const TRIES = 2;     // automatic fixes per problem before calling a person
const VERIFY = 3;    // checks after a fix before comparing the result with the promise
const KEEP = 60;

const percent = (p) => `${Math.round(p * 100)}%`;

// Which resource has used up the most of the spare room between its usual level and full?
export function diagnose(server) {
  const found = Object.entries(RESOURCES)
    .filter(([f]) => server.normal?.[f])
    .map(([feature, { full, fix }]) => {
      const { usual } = server.normal[feature];
      return { feature, fix, usual, now: server.metrics[feature], used: Number(((server.metrics[feature] - usual) / Math.max(1, full - usual)).toFixed(3)) };
    })
    .sort((a, b) => b.used - a.used);
  return { ranking: found, cause: found[0]?.used >= CLEAR_SIGN ? found[0] : null };
}

export function decide(server, engine, costs) {
  const now = server.prediction.probability;
  const last = server.forecast?.at(-1);
  const later = last ? last.risk : now;
  const chanceOver = last ? last.chanceOver : now >= engine.threshold ? 1 : 0;
  const riskIfWait = Math.max(now, later);
  const outage = costs.outage[server.role] ?? 0;
  const waitCost = Math.round(riskIfWait * outage);
  const options = server.actions
    .map((a) => ({
      id: a.id, label: a.label, riskAfter: a.riskAfter, fixCost: costs.fix[a.id],
      lossAfter: Math.round(a.riskAfter * outage), total: Math.round(costs.fix[a.id] + a.riskAfter * outage)
    }))
    .sort((a, b) => a.total - b.total);
  const diagnosis = diagnose(server);
  // The cheapest fix on paper may only hide a symptom, so it must treat the cause.
  const best = options.find((o) => o.id === diagnosis.cause?.fix);
  const base = { riskNow: now, riskLater: later, chanceOver, riskIfWait, outage, waitCost, options, diagnosis, action: null, saves: 0, approval: null };
  const over = now >= engine.threshold;

  if (!over && chanceOver < LIKELY) {
    if (chanceOver >= MAYBE) {
      return { ...base, kind: 'watch', title: 'Keep watching', reason: `${percent(chanceOver)} of the forecast futures cross the alert line. Not enough to act on yet.` };
    }
    const odd = Object.entries(server.normal || {}).filter(([, n]) => n.unusual).map(([f]) => f);
    if (odd.length) {
      return { ...base, kind: 'watch', odd, title: 'Keep watching', reason: 'Risk is low, but a reading is far outside what is normal for this server.' };
    }
    return { ...base, kind: 'wait', title: 'Leave it alone', reason: 'Risk is below the alert line and the forecast stays there.' };
  }

  if (!best) {
    return { ...base, kind: 'call', title: 'Call a person', reason: 'Risk is high but no resource stands out as the cause.' };
  }
  const saves = waitCost - best.total;
  const helps = best.riskAfter < engine.threshold || best.riskAfter <= riskIfWait / 2;
  if (saves <= 0 || !helps) {
    return { ...base, kind: 'call', title: 'Call a person', reason: helps ? 'The fix for this costs more than it is expected to save.' : 'The fix for this does not lower the risk enough.' };
  }
  const why = over ? `Risk is ${percent(now)}` : `Risk is ${percent(now)} now but ${percent(chanceOver)} of the forecast futures cross the line`;
  return {
    ...base, kind: 'act', action: best.id, saves, approval: NEEDS_APPROVAL[best.id] || null, title: best.label,
    reason: `${why}. This fix treats the cause and costs less than waiting.`
  };
}

export function createDecisionDesk({ now = () => new Date().toISOString() } = {}) {
  const costs = structuredClone(DEFAULT_COSTS);
  const memory = new Map();
  let autopilot = false;
  let log = [];
  let nextId = 1;
  const stateOf = (id) => {
    if (!memory.has(id)) memory.set(id, { key: 'wait', run: 0, logged: 'wait:', cooldown: 0, tries: 0, checks: [] });
    return memory.get(id);
  };
  const write = (entry) => {
    const line = { id: nextId++, at: now(), by: null, expected: null, actual: null, ...entry };
    log = [line, ...log].slice(0, KEEP);
    return line;
  };

  // Called once per check. Returns the action the autopilot wants to take, if any.
  function review(server, engine) {
    const state = stateOf(server.id);
    const decision = decide(server, engine, costs);
    const key = `${decision.kind}:${decision.action || ''}`;
    state.run = key === state.key ? state.run + 1 : 1;
    state.key = key;
    state.cooldown = Math.max(0, state.cooldown - 1);
    if (decision.kind === 'wait') state.tries = 0;

    for (const check of [...state.checks]) {
      check.left -= 1;
      if (check.left > 0) continue;
      check.line.actual = server.prediction.probability;
      state.checks.splice(state.checks.indexOf(check), 1);
    }

    // Write down changes of mind, but only once they have settled.
    const settled = decision.kind === 'watch' ? LINGER : CONFIRM;
    if (state.run === settled && state.logged !== key && !state.cooldown) {
      state.logged = key;
      write({ serverId: server.id, serverName: server.name, kind: decision.kind, title: decision.title, risk: decision.riskNow, reason: decision.reason });
    }

    let hold = null;
    if (decision.kind === 'act') {
      if (server.source === 'agent') hold = 'This is a real machine, so a person must do it.';
      else if (engine.name !== 'xgboost') hold = 'Only the backup model is running, so a person must decide.';
      else if (state.cooldown) hold = 'Waiting to see what the last fix did.';
      else if (state.tries >= TRIES) hold = `${TRIES} automatic fixes did not hold, so a person must decide.`;
      else if (decision.approval) hold = `${decision.approval}, so a person must approve it.`;
    }
    decision.hold = hold;
    const go = autopilot && decision.kind === 'act' && !hold && state.run >= CONFIRM;
    return { decision, act: go ? decision.action : null };
  }

  // Remember what the model promised, to compare with what really happens.
  function acted(server, actionId, person, automatic) {
    const state = stateOf(server.id);
    const option = server.actions.find((a) => a.id === actionId);
    const line = write({
      serverId: server.id, serverName: server.name, kind: 'done', title: ACTIONS[actionId].label, risk: server.prediction.probability,
      reason: automatic ? 'Applied by the autopilot.' : 'Applied by a person.', by: person, expected: option.riskAfter
    });
    state.checks.push({ left: VERIFY, line });
    state.cooldown = COOLDOWN;
    state.run = 0;
    state.logged = 'wait:';
    if (automatic) state.tries += 1;
  }

  function setCosts(input) {
    const next = structuredClone(costs);
    for (const group of ['outage', 'fix']) {
      for (const [name, value] of Object.entries(input?.[group] || {})) {
        if (!Object.hasOwn(costs[group], name)) return `Unknown cost: ${name}`;
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1e8) return `${name} must be a number from 0 to 100,000,000.`;
        next[group][name] = Math.round(value);
      }
    }
    Object.assign(costs, next);
    return null;
  }

  return {
    review, acted, setCosts,
    decide: (server, engine) => decide(server, engine, costs),
    setAutopilot(on, person) {
      if (autopilot === on) return;
      autopilot = on;
      write({ kind: 'note', title: `Autopilot turned ${on ? 'on' : 'off'}`, reason: '', by: person });
    },
    snapshot: () => ({ autopilot, costs, log, needsApproval: NEEDS_APPROVAL, actions: ACTION_IDS.map((id) => ({ id, label: ACTIONS[id].label })) })
  };
}
