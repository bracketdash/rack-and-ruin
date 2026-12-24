/* A simple founder for the tests: signs what they can deliver, orders what they're short of, hires a little.
   `style` is "steady" (buys, and leases only when there's no money to buy) or "lease" (never buys). */
"use strict";
const R = require("../company.js");
const C = require("../catalog.js");
const LEASE = { gpu: "gpuLease", space: "colo", power: "grid", cpu: "cpuLease", ram: "ramSpot" };

function run(style, seed, months, watch = () => {}) {
  const s = R.found(seed);
  for (let k = 1; s.t < months && !s.over; k++) {
    R.step(s, 0.05);
    R.click(s);
    if (k % 2) R.click(s); // about three taps a second
    watch(s);
    if (k % 5) continue;
    if (s.event && !R.answer(s, 0)) R.answer(s, 1);
    for (const o of s.orders) R.chase(s, o.id);
    for (const o of s.desk.slice()) if (R.PART_IDS.reduce((n, p) => n + R.short(s, p), 0) <= 2 + 0.2 * R.needed(s, "space")) R.sign(s, o.id);
    for (const part of R.PART_IDS) {
      const n = R.short(s, part);
      if (!n) continue;
      const id = style === "lease" ? LEASE[part] : R.pick(s, part);
      const m = Math.min(n, R.wise(s, id));
      R.order(s, id, m);
      R.order(s, LEASE[part], Math.min(n - m, R.wise(s, LEASE[part])));
    }
    if (style !== "lease") for (const part of R.PART_IDS) if (C.OPTIONS[LEASE[part]].lease) R.handBack(s, LEASE[part], R.spareLease(s, LEASE[part]));
    for (const id in C.UPGRADES) if (C.UPGRADES[id].cost < R.budget(s) * (C.UPGRADES[id].lender ? 0.8 : 0.25)) R.upgrade(s, id);
    for (const id in C.STAFF) if (R.hireCost(s, id) < R.budget(s) * 0.06) R.hire(s, id);
  }
  return s;
}
module.exports = { run };
