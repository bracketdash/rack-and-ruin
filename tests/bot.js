/* A simple founder for the tests: signs what they can deliver, orders what they're short of, hires a little.
   `style` is "steady" (buys, and leases only when there's no money to buy) "lease" (never buys), or "careful"
   (someone new, on a gentle start, who tries everything and signs only what they can afford).
   They always have something on their calendar: whatever they're short of offers for, mostly customers. */
"use strict";
const R = require("../company.js");
const C = require("../catalog.js");
const LEASE = { gpu: "gpuLease", space: "colo", power: "grid", cpu: "cpuLease", ram: "ramSpot" };
const JOBS = Object.keys(C.JOBS);

function run(style, seed, months, watch = () => {}) {
  const s = R.found(seed, style === "careful");
  for (let k = 1; s.t < months && !s.over; k++) {
    R.step(s, 0.05);
    watch(s);
    if (k % 5) continue;
    if (s.event && !R.answer(s, 0)) R.answer(s, 1);
    const left = R.lessons(s);
    if (left.length && s.goals.live !== undefined && s.todo.length < 2) {
      if (left.includes("hurry") && s.orders[0]) R.plan(s, "hurry", s.orders[0].id);
      if (left.includes("haggle") && s.desk[0]) R.plan(s, "haggle", s.desk[0].id);
      if (left.includes("raise")) R.plan(s, "raise", 0.05);
    }
    for (const d of s.deals.slice()) R.decline(s, d.id);
    if (s.todo.length < 2) {
      const job = JOBS[k % JOBS.length];
      const slow = s.orders.filter((o) => R.canChase(o) && !R.planned(s, "hurry", o.id) && o.left > 1).sort((a, b) => b.n * b.left - a.n * a.left)[0];
      if (!R.plan(s, "giant", job)) if (s.desk.length < 3) R.plan(s, "pitch", job); else if (slow) R.plan(s, "hurry", slow.id);
    }
    for (const o of s.desk.slice()) if (style === "careful" ? R.afford(s, o).can === "yes" : R.PART_IDS.reduce((n, p) => n + R.short(s, p), 0) <= 2 + 0.2 * R.needed(s, "space")) R.sign(s, o.id);
    if (style === "careful" && !R.roomy(s) && !s.todo.length) R.pass(s, s.desk[0].id);
    for (const part of R.PART_IDS) {
      const n = R.short(s, part);
      if (!n) continue;
      const id = style === "lease" ? LEASE[part] : R.pick(s, part);
      const m = Math.min(n, R.wise(s, id));
      R.order(s, id, m);
      R.order(s, LEASE[part], Math.min(n - m, R.wise(s, LEASE[part])));
    }
    if (style !== "lease") for (const part of R.PART_IDS) if (C.OPTIONS[LEASE[part]].lease) R.handBack(s, LEASE[part], R.spareLease(s, LEASE[part]));
    for (const id in C.UPGRADES) if (!(style === "lease" && C.UPGRADES[id].auto) && C.UPGRADES[id].cost < R.budget(s) * (C.UPGRADES[id].lender ? 0.8 : 0.25)) R.upgrade(s, id);
    for (const id in C.STAFF) if (R.hireCost(s, id) < R.budget(s) * 0.06) R.hire(s, id);
  }
  return s;
}
module.exports = { run };
