// The shape of a game: years in debt, then a take-off. Played by a simple founder, with fixed seeds.
"use strict";
const { check, section, done } = require("./check.js").suite();
const R = require("../company.js");
const { run } = require("./bot.js");
const mid = (list) => list.slice().sort((a, b) => a - b)[list.length >> 1];

section("a steady founder", () => {
  const all = [1, 2, 3, 4, 5].map((seed) => {
    let sum = true;
    const s = run("steady", seed * 101, 130, (x) => {
      if (![x.cash, x.debt, x.rep, x.stake, x.now.profit].every(Number.isFinite) || x.cash < -1e-6 || x.debt < 0 || Object.values(x.own).some((n) => n < 0)) sum = false;
    });
    check(`game ${seed}: the numbers stay sound`, sum);
    return s;
  });
  check("nobody is fired", all.every((s) => !s.over));
  check("everyone is in deep within a year or two", all.every((s) => s.goals.deep < 24), all.map((s) => s.goals.deep));
  const net = (s, year) => s.past[year * 12 - 1][0] - s.past[year * 12 - 1][1];
  const years = all.map((s) => [1, 2, 3, 4, 5].map((y) => net(s, y)));
  check("under water at the end of each of the first five years", years.every((y) => y.every((n) => n < 0)), years);
  check("and at some point far deeper than after the first", years.every((y) => Math.min(...y) < 4 * y[0]), years);
  check("over $10 billion under at the worst", all.every((s) => s.deepest < -1e4), all.map((s) => s.deepest));
  check("and out of the water in the end", all.every((s) => s.goals.dry > 64), all.map((s) => s.goals.dry));
  const t = mid(all.map((s) => s.goals.trillion ?? 999));
  check("a trillion takes 75 to 110 months: about a quarter of an hour", t > 75 && t < 110, t);
});
section("a founder who only leases", () => {
  const all = [1, 2, 3].map((seed) => run("lease", seed * 101, 60));
  check("needs rescuing again and again", all.every((s) => s.rescues >= 2), all.map((s) => s.rescues));
});
section("the market", () => {
  const grows = [0, 24, 48, 72, 96].map((t) => R.demand(t + 12) / R.demand(t));
  check("demand grows faster each year", grows.every((g, i) => !i || g > grows[i - 1]), grows);
  const rises = [0, 24, 48, 72, 96].map((t) => R.rate(t + 12) - R.rate(t));
  check("and so do prices", rises.every((g, i) => !i || g > rises[i - 1]), rises);
});
section("the same seed", () => check("gives the same game", JSON.stringify(run("steady", 9, 30)) === JSON.stringify(run("steady", 9, 30))));
done();
