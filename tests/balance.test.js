// The shape of a game: years in debt, then a take-off. Played by a simple founder, with fixed seeds.
"use strict";
const { check, section, done } = require("./check.js").suite();
const R = require("../company.js");
const { run } = require("./bot.js");
const mid = (list) => list.slice().sort((a, b) => a - b)[list.length >> 1];

section("a steady founder", () => {
  const all = [1, 2, 3, 4, 5].map((seed) => {
    let sum = true;
    let ten = 0;
    const s = run("steady", seed * 101, 130, (x) => {
      if (!ten && R.worth(x) >= 1e4) ten = x.t;
      if (![x.cash, x.debt, x.rep, x.stake, x.now.profit].every(Number.isFinite) || x.cash < -1e-6 || x.debt < 0 || Object.values(x.own).some((n) => n < 0)) sum = false;
    });
    check(`game ${seed}: the numbers stay sound`, sum);
    check(`game ${seed}: ten billion comes within three and a half years`, ten < 42, ten);
    check(`game ${seed}: and a trillion takes four and a half more, or longer`, s.goals.trillion - ten > 54, [ten, s.goals.trillion]);
    check(`game ${seed}: it doesn't run itself until past halfway`, s.goals.hands > 0.5 * s.goals.trillion, s.goals.hands);
    return s;
  });
  check("nobody is fired", all.every((s) => !s.over));
  check("everyone is in deep within a year or two", all.every((s) => s.goals.deep < 24), all.map((s) => s.goals.deep));
  const net = (s, year) => s.past[year * 12 - 1][0] - s.past[year * 12 - 1][1];
  const years = all.map((s) => [1, 2, 3, 4].map((y) => net(s, y)));
  check("under water at the end of each of the first four years", years.every((y) => y.every((n) => n < 0)), years);
  check("and at some point far deeper than after the first", years.every((y) => Math.min(...y) < 4 * y[0]), years);
  check("over $10 billion under at the worst", all.every((s) => s.deepest < -1e4), all.map((s) => s.deepest));
  check("and out of the water in the end", all.every((s) => s.goals.dry > 54), all.map((s) => s.goals.dry));
  const t = mid(all.map((s) => s.goals.trillion ?? 999));
  check("a trillion takes 70 to 110 months: about a quarter of an hour", t > 70 && t < 110, t);
});
section("a founder who only leases", () => {
  const all = [1, 2, 3].map((seed) => run("lease", seed * 101, 60));
  check("needs rescuing again and again", all.every((s) => s.rescues >= 2), all.map((s) => s.rescues));
});
section("someone new", () => {
  const all = [1, 2, 3].map((seed) => {
    let owed = 0;
    let lost = 0;
    let soft = 0;
    const s = run("careful", seed * 101, 110, (x) => { if (x.soft === 1) { soft = x.t; owed = Math.max(owed, x.debt); if (x.goals.live !== undefined && x.now.profit < 0) lost += 0.05; } });
    return { owed, lost, soft, s };
  });
  check("owes nothing while they’re learning", all.every((x) => x.owed === 0), all.map((x) => x.owed));
  check("and makes money every month they’re live", all.every((x) => x.lost < 1), all.map((x) => x.lost));
  check("for a year or more", all.every((x) => x.soft >= 12), all.map((x) => x.soft));
  check("and the usual game doesn’t knock them over", all.every((x) => !x.s.rescues && x.s.goals.trillion), all.map((x) => [x.s.rescues, x.s.goals.trillion]));
});
section("the market", () => {
  const grows = [0, 12, 36, 48, 60, 72, 84, 96].map((t) => R.demand(t + 12) / R.demand(t));
  check("offers get bigger every year", grows.every((g) => g > 1.2), grows);
  check("slower after the first rush, then faster each year", grows[2] < grows[1] && grows.slice(2).every((g, i, a) => !i || g > a[i - 1]), grows);
  const rises = [0, 12, 24, 36, 48, 60, 72, 84, 96].map((t) => R.rate(t + 12) - R.rate(t));
  check("and so do prices", rises.every((g, i) => g > 0 && (!i || g > rises[i - 1])), rises);
});
section("the same seed", () => check("gives the same game", JSON.stringify(run("steady", 9, 30)) === JSON.stringify(run("steady", 9, 30))));
done();
