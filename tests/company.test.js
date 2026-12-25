// The rules: selling, buying, lending, who gets served, being late, running out of money.
"use strict";
const { check, eq, section, done } = require("./check.js").suite();
const R = require("../company.js");
const C = require("../catalog.js");
const near = (name, a, b, by = 1e-6) => check(name, Math.abs(a - b) <= by * Math.max(1, Math.abs(b)), { a, b });
/** A company with plenty of cash, and this many MW of everything. */
function rich(n = 0, cash = 1e4, seed = 5) {
  const s = R.found(seed);
  Object.assign(s, { cash, desk: [], nextEvent: 1e9 });
  for (const id of ["campus", "gpuBuy", "cpuBuy", "ramSpot"]) s.own[id] = n;
  s.now = R.flows(s);
  return s;
}
const contract = (s, o) => { s.desk.push({ id: s.next++, name: "Test", job: "training", mw: 1, price: 1, months: 12, due: 4, deposit: 0, until: 1e9, ...o }); R.sign(s, s.desk[s.desk.length - 1].id); return s.books[s.books.length - 1]; };
const pass = (s, months, dt = 0.05) => { for (let i = 0; i < Math.round(months / dt); i++) R.step(s, dt); };

section("selling", () => {
  const s = R.found(3);
  s.desk = [];
  for (let i = 0; i < 4; i++) R.put(s, R.newOffer(s));
  const cash = s.cash;
  const o = s.desk[0];
  o.deposit = 2;
  R.sign(s, o.id);
  near("signing pays the deposit", s.cash - cash, 2 * o.mw * o.price);
  eq("and moves it to the books", [s.desk.length, s.books.length], [3, 1]);
  eq("you can’t sign it twice", R.sign(s, o.id), false);
  R.pass(s, s.desk[0].id);
  eq("passing clears it", s.desk.length, 2);
  pass(s, 30);
  eq("offers wait as long as you like", s.desk.length, 2);
});

section("your time", () => {
  const s = rich(20, 100);
  s.best = 20;
  s.goals.live = 0;
  eq("pitch, for a kind of customer", [R.plan(s, "pitch", "chat"), R.plan(s, "pitch", "nobody")], [true, false]);
  R.plan(s, "pitch", "agents");
  R.plan(s, "raise", 0.1);
  eq("one meeting with investors at a time", R.plan(s, "raise", 0.05), false);
  R.plan(s, "giant", "training");
  eq("four things fit", [s.todo.length, R.plan(s, "pitch", "chat")], [4, false]);
  pass(s, 1);
  eq("nothing yet", s.desk.length, 0);
  eq("and only the first is under way", s.todo.map((x) => x.left < x.total), [true, false, false, false]);
  pass(s, 0.6);
  eq("two offers, both of the kind you asked for", s.desk.map((o) => o.job), ["chat", "chat"]);
  R.drop(s, s.todo[0].id);
  eq("changing your mind", s.todo.map((x) => x.what), ["raise", "giant"]);
  R.order(s, "gpuBuy", 1);
  const slow = s.orders[0];
  s.todo = [];
  eq("hurry an order, once", [R.plan(s, "hurry", slow.id), R.plan(s, "hurry", slow.id)], [true, false]);
  s.orders = [];
  pass(s, 0.05);
  eq("no use hurrying what’s already here", s.todo.length, 0);
  let yes = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const g = rich(20);
    Object.assign(g, { seed, best: 20 });
    R.plan(g, "giant", "chat");
    pass(g, 3.05);
    if (g.desk.some((x) => x.big)) yes++;
    if (seed === 1) eq("and not again straight away", R.canDo(g, "giant", "chat"), false);
  }
  check("someone enormous says yes about as often as it says", Math.abs(yes / 300 - 0.6) < 0.1, yes / 300);
  eq("but not to a beginner", R.canDo(R.found(1), "giant", "chat"), false);
  const full = rich(0);
  for (let i = 0; i < 20; i++) R.put(full, R.newOffer(full));
  eq("a desk holds six", full.desk.length, R.DESK);
  check("the upgrade saves time", R.takes({ ...full, up: { demo: true } }, "pitch") < R.takes(full, "pitch"));
});

section("owning the company", () => {
  const s = rich(100);
  contract(s, { mw: 100, price: 1.5, months: 48, due: 0 });
  pass(s, 0.05);
  R.plan(s, "raise", 0.1);
  pass(s, 1.6);
  const d = s.deals[0];
  const cash = s.cash;
  eq("an investor’s offer, for the slice you named", d.share, 0.1);
  check("near what it’s worth", d.pay > 0.05 * R.worth(s) && d.pay < 0.16 * R.worth(s), [d.pay, R.worth(s)]);
  eq("take it", R.take(s, d.id), true);
  near("cash in", s.cash, cash + d.pay);
  near("and a smaller share", s.stake, 0.72);
  s.stake = 0.26;
  eq("you can’t sell yourself out of the job", R.canDo(s, "raise", 0.05), false);
  s.stake = 0.8;
  eq("too small to go public", R.canList(R.found(1)), false);
  s.cash = 2e4;
  const got = R.listing(s);
  check("a lot of cash at once", got > 0.15 * R.worth(s), got);
  R.plan(s, "raise", 0.1);
  s.deals.push({ id: 999, name: "Somebody", share: 0.1, pay: 1e3 });
  R.list(s);
  near("for 15%", s.stake, 0.8 * 0.85);
  near("sold at $20 a share, and up a tenth on the day", R.share(s), 22);
  eq("only once", R.canList(s), false);
  eq("private deals are off", [s.deals.length, s.todo.some((x) => x.what === "raise"), R.canDo(s, "raise", 0.1)], [0, false, false]);
  const at = (mood) => { s.pub.mood = mood; return [R.limit(s), R.backCost(s), R.worth(s)]; };
  const [low, fair, high] = [0.6, 1, 1.4].map(at);
  check("a high stock: easier to borrow, dearer to buy back", high[0] > fair[0] && high[1] > fair[1]);
  check("a low one: the other way around", low[0] < fair[0] && low[1] < fair[1]);
  near("and by just as much", high[0] - fair[0], fair[0] - low[0]);
  at(1);
  eq("no new shares or buybacks straight away", [R.canIssue(s, 0.1), R.canBuyBack(s)], [false, false]);
  const copy = (mood) => { const x = JSON.parse(JSON.stringify(s)); Object.assign(x.pub, { mood, sell: 0, back: 0 }); return x; };
  for (const mood of [0.45, 0.6, 1, 1.4, 2]) {
    const x = copy(mood);
    const was = { price: R.share(x), stake: x.stake, shares: x.pub.shares, cash: x.cash, back: R.backing(x), cost: R.backCost(x) };
    check(`at a mood of ${mood}, buy some back`, R.buyBack(x));
    near("your part grows", x.stake, was.stake / 0.95);
    near("there are fewer shares", x.pub.shares, was.shares * 0.95);
    near("it costs what they're worth", was.cash - x.cash + x.debt, was.cost);
    check("and the price goes up, as promised", Math.abs(R.share(x) / was.price - 1 - was.back.lift) < 1e-6 && was.back.lift >= 0.03, [was.price, R.share(x), was.back.lift]);
    eq("but not again this year", R.buyBack(x), false);
    for (const more of R.SLICES) {
      const y = copy(mood);
      const [price, shares, stake, cash, plan] = [R.share(y), y.pub.shares, y.stake, y.cash, R.issuing(y, more)];
      check(`or issue ${more * 100}% more`, R.issue(y, more));
      near("there are more shares", y.pub.shares, shares * (1 + more));
      near("your part shrinks", y.stake, stake / (1 + more));
      check("cash comes in, a little under the price", y.cash > cash && Math.abs((y.cash - cash) / (price * shares * more) - 0.96) < 0.01, y.cash - cash);
      check("and the price goes down, as promised", Math.abs(R.share(y) / price - 1 + plan.dip) < 1e-6, [price, R.share(y), plan.dip]);
      eq("but not twice in half a year", R.issue(y, more), false);
    }
  }
  const dear = copy(1);
  dear.pub.shares /= 1000;
  dear.pub.next = dear.t;
  const value = R.worth(dear);
  R.step(dear, 0.001);
  check("a share that costs thousands is split", R.share(dear) < 500 && R.share(dear) >= 45, R.share(dear));
  check("which leaves the company worth about the same", Math.abs(R.worth(dear) / value - 1) < 0.3, [value, R.worth(dear)]);
  const thrice = copy(1);
  thrice.cash = 1e6;
  for (let k = 0; k < 20; k++) { thrice.pub.back = 0; R.buyBack(thrice); }
  check("you never own more than you started with", thrice.stake <= 0.8 && thrice.stake > 0.75, thrice.stake);
  const thin = copy(1);
  for (let k = 0; k < 20; k++) { thin.pub.sell = 0; R.issue(thin, 0.2); }
  check("or issue yourself out of the job", thin.stake >= R.KEEP, thin.stake);
  const old = copy(1);
  delete old.pub.sell; delete old.pub.back;
  old.deals = [{ id: 1, name: "Somebody", share: 0.1, pay: 5 }];
  R.wake(old);
  eq("an older game that's public drops its private deals", [old.deals.length, R.canIssue(old, 0.05)], [0, true]);
  const after = (sales) => { const x = JSON.parse(JSON.stringify(s)); Object.assign(x.pub, { mood: 1, hope: 0.2, sales, next: x.t }); R.step(x, 0.001); return x.pub.mood; };
  check("beat what they expect and it rises", after(s.now.sales / 1.5) > 1.05, after(s.now.sales / 1.5));
  check("fall short and it drops", after(s.now.sales * 1.1) < 0.95, after(s.now.sales * 1.1));
});


section("what's coming", () => {
  const s = rich(0);
  Object.assign(s.own, { campus: 0, gpuBuy: 9, cpuBuy: 9, ramSpot: 9 });
  const soon = contract(s, { name: "Soon", mw: 2, price: 2, due: 5, months: 24 });
  const later = contract(s, { name: "Later", mw: 2, price: 1, due: 20, months: 24 });
  pass(s, 0.05);
  const by = (c) => R.forecast(s).find((x) => x.c === c);
  eq("nothing on order: no date, and what's missing", [by(soon).ready, by(soon).lacks], [null, ["space"]]);
  s.orders.push({ id: 900, opt: "campus", n: 2, left: 7, total: 10, chased: 0 });
  eq("the first site goes to whoever pays best", [by(soon).ready, by(later).ready], [7, null]);
  s.orders.push({ id: 901, opt: "campus", n: 2, left: 12, total: 18, chased: 0 });
  eq("the second to the other", by(later).ready, 12);
  near("what they'll add when they're running", R.waitingSales(s), 6);
  pass(s, 7.05);
  check("and it comes true", soon.served > 0.995 && later.served < 0.995, [soon.served, later.served]);
  eq("a contract that's running isn't listed", R.forecast(s).map((x) => x.c.name), ["Later"]);
});

section("serving", () => {
  const s = rich(2);
  const c = contract(s, { mw: 1, price: 1.5 });
  eq("served in full", c.served, 1);
  near("and paid", s.now.sales - s.now.spot, 1.5);
  // Training uses 1.2 GPUs, so 0.8 is left; that's what limits the spare hours.
  near("what’s left over is sold by the hour", s.now.spare, 0.8);
  s.own.ramSpot = 0.35; // half the RAM one MW of training needs
  near("the scarcest part holds the rest back", R.flows(s).live, 0.5);
  near("served by half", c.served, 0.5);
  for (const job in C.JOBS) {
    const x = rich(0);
    const k = contract(x, { job, mw: 10 });
    for (const part of R.PART_IDS) { eq(`${job}: short of ${part}`, R.short(x, part), Math.ceil(10 * C.JOBS[job].uses[part])); R.order(x, { space: "colo", gpu: "gpuLease", cpu: "cpuLease", ram: "ramSpot" }[part], R.short(x, part)); eq(`${job}: then not (${part})`, R.short(x, part), 0); }
    pass(x, 2.2);
    eq(`${job}: ordering what’s short is enough`, k.served, 1);
  }
  const two = rich(0);
  Object.assign(two.own, { campus: 5, gpuBuy: 1.2, cpuBuy: 5, ramSpot: 5 });
  const low = contract(two, { mw: 1, price: 1 });
  const high = contract(two, { mw: 1, price: 2 });
  eq("the better paid first", [high.served, low.served], [1, 0]);
  low.due = 0;
  R.flows(two);
  eq("but a late one before that", [high.served, low.served], [0, 1]);
});

section("being late", () => {
  const s = rich(0);
  const c = contract(s, { mw: 10, price: 1, due: 2 });
  eq("no fee before it’s due", s.now.fines, 0);
  pass(s, 2.1);
  near("a fee after", s.now.fines, 10 * R.LATE);
  const rep = s.rep;
  check("and your reputation takes a knock", rep < 45, rep);
  pass(s, 1);
  check("which gets worse while they wait", s.rep < rep - 3, [rep, s.rep]);
  eq("the time left doesn’t run while nothing’s served", c.left, 12);
  pass(s, 10);
  eq("in the end they leave", s.books.length, 0);
});

section("buying", () => {
  const s = rich(0, 100);
  eq("GPUs for 20 each", R.most(s, "gpuBuy"), 5);
  eq("you can’t order more than you can pay for", R.order(s, "gpuBuy", 6), false);
  check("order two", R.order(s, "gpuBuy", 2));
  eq("paid now", s.cash, 60);
  eq("and lenders like equipment", s.kit, 40);
  eq("not here yet", [R.have(s, "gpu"), R.coming(s, "gpu")], [0, 2]);
  R.order(s, "gpuBuy", 1);
  eq("orders at the same moment travel together", s.orders.map((o) => o.n), [3]);
  const id = s.orders[0].id;
  eq("hurry it, once", [R.plan(s, "hurry", id), R.plan(s, "hurry", id)], [true, false]);
  const left = s.orders[0].left;
  pass(s, 0.5);
  near("two weeks later, two fifths of the wait is gone", s.orders[0].left, left - 0.5 - 0.4 * left);
  eq("and that’s all they’ll do", R.canDo(s, "hurry", id), false);
  pass(s, 2);
  eq("it arrives", [R.have(s, "gpu"), s.orders.length], [3, 0]);
  eq("locked until you have the upgrade", R.order(s, "reactor", 1), false);
  const l = rich(0);
  R.order(l, "colo", 5);
  pass(l, 2.1);
  contract(l, { mw: 2 });
  eq("three of the leases are spare", R.spareLease(l, "colo"), 3);
  R.handBack(l, "colo", 99);
  eq("handing back can’t go below nothing", l.own.colo, 0);
  check("leases get dearer the more you have", R.runOf(l, "colo", 50) > R.runOf(l, "colo", 1));
  eq("what you own can’t be handed back", R.handBack(s, "gpuBuy", 1), false);
});

section("money", () => {
  const s = R.found(1);
  const before = R.limit(s);
  R.sign(s, s.desk[0].id);
  check("lenders lend against a contract", R.limit(s) > before + 10, [before, R.limit(s)]);
  const all = R.room(s);
  R.borrow(s, 1e9);
  near("no more than the limit", s.debt, R.limit(s));
  near("borrowing doesn’t change what you can spend", R.room(s), all);
  R.repay(s, 1e9);
  eq("paying it back", s.debt, 0);
  check("you can start your first contract with what you have", () => {
    for (const [id, n] of [["gpuLease", 1], ["colo", 1], ["cpuLease", 1], ["ramSpot", 2]]) if (!R.order(s, id, n)) return false;
  });
  const b = R.found(1);
  R.sign(b, b.desk[0].id);
  check("or buying it all", () => {
    for (const [id, n] of [["gpuBuy", 1], ["colo", 1], ["cpuBuy", 1], ["ramSpot", 2]]) if (!R.order(b, id, n)) return false;
  });
  check("by borrowing the rest", b.debt > 0 && b.cash === 0, [b.debt, b.cash]);
  const f = rich(0);
  f.up.credit = true;
  f.debt = 1200;
  near("private credit’s interest", R.flows(f).interest, 11);
});

section("running out", () => {
  const s = rich(0, 1);
  s.own.colo = 50;
  pass(s, 1);
  check("investors step in", s.rescues === 1 && s.stake === 0.8 * 0.75 && s.cash > 0, [s.rescues, s.stake, s.cash]);
  pass(s, 120);
  check("until you’re out", s.over && s.stake < R.FIRED, s.stake);
  const t = s.t;
  pass(s, 1);
  eq("and then time stops", s.t, t);
  eq("no more pitching", R.plan(s, "pitch", "chat"), false);
});

section("the first contract", () => {
  // Whatever mix a new founder picks, in whatever order, and however long they dither, they can pay for all four parts.
  const ways = R.PART_IDS.map((p) => Object.keys(C.OPTIONS).filter((id) => C.OPTIONS[id].part === p && !C.OPTIONS[id].needs));
  const mixes = ways.reduce((all, w) => all.flatMap((m) => w.map((id) => [...m, id])), [[]]);
  for (const wait of [0, 0.3]) for (const back of [false, true]) {
    const stuck = mixes.filter((mix) => {
      const s = R.found(7);
      R.sign(s, s.desk[0].id);
      return !(back ? mix.slice().reverse() : mix).every((id) => { pass(s, wait); const n = R.short(s, C.OPTIONS[id].part); return R.wise(s, id) >= n && R.order(s, id, n); });
    });
    eq(`every one of ${mixes.length} mixes can be paid for (${wait} months between${back ? ", backward" : ""})`, stuck, []);
  }
});

section("reputation", () => {
  const at = (rep) => { const s = rich(0, 100); s.rep = rep; return s; };
  for (const [what, of] of [["what customers pay", R.favor], ["what chips cost", R.deal], ["how fast offers come", (s) => R.TASKS.pitch / R.takes(s, "pitch")]]) {
    const [bad, fair, good] = [10, 50, 90].map((rep) => of(at(rep)));
    near(`${what}: fair makes no difference`, fair, 1);
    near(`${what}: good helps as much as bad hurts`, good - fair, fair - bad);
  }
  check("chips cost less with a good one", R.costOf(at(90), "gpuBuy") < R.costOf(at(10), "gpuBuy"));
  eq("but data centers cost the same", R.costOf(at(90), "colo"), R.costOf(at(10), "colo"));
  const kept = rich(20);
  contract(kept, { mw: 5, due: 2 });
  R.step(kept, 0.05);
  check("being on time helps", kept.rep > 52, kept.rep);
  const s = at(20);
  const cost = R.renameCost(s);
  eq("no name, no change", R.rename(s, "   "), false);
  eq("a new name", [R.rename(s, "  Snore   Weave  "), s.name, s.rep], [true, "Snore Weave", 50]);
  near("is paid for", s.cash, 100 - cost);
  eq("and isn’t for sale while yours is fair", R.rename(s, "Nebulous"), false);
  s.rep = 20;
  check("the next one costs more", R.renameCost(s) > cost * 1.3);
  s.cash = 0;
  s.debt = 1e6;
  eq("and takes money", R.rename(s, "Nebulous"), false);
  check("a long one is cut", R.rename(at(20), "x".repeat(50)) && C.NAMES.every((n) => n.length <= 20));
});

section("things that happen", () => {
  for (const id in C.EVENTS) {
    const e = C.EVENTS[id];
    e.choices.forEach((_, i) => {
      const s = rich(20, 500);
      s.own.colo = 5;
      s.staff.engineers = 2;
      contract(s, { mw: 10, months: 30 });
      R.step(s, 0.05);
      R.order(s, "gpuBuy", 2);
      if (e.if && !e.if(s)) { s.debt = 1e5; s.pub = { mood: 1, hope: 0.2, sales: 1, next: 1e9, shares: 100, open: 20, was: 1, t: 0 }; }
      check(`${id} can happen`, !e.if || e.if(s));
      s.event = { id, until: s.t + 1, ...e.size(s, R.kit(s)) };
      const words = [e.title, e.text(s.event, R.kit(s)), e.choices[i].name, e.choices[i].tip(s.event, R.kit(s))].join(" ");
      check(`${id} reads well`, !/undefined|NaN|\[object/.test(words), words);
      check(`${id}, choice ${i}`, R.answer(s, i) && s.event === null);
      check(`${id} leaves good numbers`, [s.cash, s.debt, s.rep].every(Number.isFinite) && s.rep >= 0 && s.rep <= 100);
    });
  }
  const s = rich(5);
  s.event = { id: "heat", pay: 1 };
  pass(s, 5);
  eq("left alone, it waits", s.event.id, "heat");
  const later = rich(5);
  later.best = 5;
  later.event = { id: "heat", pay: 1 };
  later.nextEvent = 1;
  pass(later, 0.9);
  eq("right up to the next one", later.event.id, "heat");
  pass(later, 0.2);
  check("then the quiet answer is given", later.cuts?.part === "space" && later.event?.id !== "heat", [later.cuts, later.event]);
  const space = R.have(s, "space");
  R.answer(s, 1);
  near("a fifth of the data centers going dark", R.have(s, "space"), space * 0.8);
  pass(s, 1.1);
  eq("lasts a month, and no more", R.have(s, "space"), space);
});

section("a market that grows", () => {
  check("a GPU rents for about $2.35 an hour at first", Math.abs(R.hourly(0) - 2.35) < 0.05, R.hourly(0));
  const rent = [0, 12, 24, 36, 48, 60, 72].map(R.hourly);
  check("and for more every year", rent.every((x, i) => !i || x > rent[i - 1]), rent);
  check("about $3 late in 2026", Math.abs(R.hourly(46) - 2.95) < 0.1, R.hourly(46));
  check("GPUs cost more when they earn more, but not by as much", R.dear(72) > 1.2 && R.dear(72) < rent[6] / rent[0], R.dear(72));
  eq("nobody comes to a beginner", R.pull(6), 0);
  check("then more and more do", R.pull(24) > 0 && R.pull(48) > R.pull(24));
  const at = (t) => { const s = rich(20, 1e4); s.t = t; return Array.from({ length: 60 }, () => R.caller(s)); };
  const names = (t) => new Set(at(t).map((o) => o.name));
  const [early, late] = [names(2), names(70)];
  check("different people, later on", [...early].every((n) => !late.has(n)));
  const mean = (t) => at(t).reduce((n, o) => n + o.price / R.rate(t), 0) / 60;
  check("who pay more for what they get", mean(70) > mean(2) * 1.04, [mean(2), mean(70)]);
  eq("nobody’s in a hurry early on", at(20).some((o) => o.due <= 6), false);
  const some = at(70);
  const pay = (list) => list.reduce((n, o) => n + R.going(late0, o), 0) / list.length;
  const late0 = rich(20, 1e4);
  late0.t = 70;
  check("later some are, and pay for it", pay(some.filter((o) => o.due <= 6)) > 1.08 * pay(some.filter((o) => o.due > 6)));
  const quick = { ...some[0], deposit: 0 };
  near("money up front counts as part of what they pay", R.going(late0, { ...quick, deposit: 6, price: quick.price * (1 - 6 / quick.months) }), R.going(late0, quick));
  const c = contract(s0(), { price: 9, months: 1, due: 0 });
  function s0() { const s = rich(20, 1e4); s.t = 30; s.rep = 100; return s; }
  check("a contract is signed at its own price", c.price === 9);
  const renew = (price, seeds = 12) => { // the price after one renewal, for those who stayed
    const out = [];
    for (let i = 0; i < seeds; i++) {
      const s = rich(20, 1e4, 100 + i);
      s.t = 30;
      const k = contract(s, { price, months: 1, due: 3 });
      for (let j = 0; j < 400 && k.price === price && s.books.includes(k); j++) R.step(s, 0.05);
      if (s.books.includes(k)) out.push(k.price);
    }
    return out;
  };
  const [cheap, dear] = [renew(0.5), renew(9)];
  check("an old bargain is renewed at the going rate", cheap.length > 3 && cheap.every((p) => p > 1), cheap);
  check("and even a high price goes up", dear.length > 3 && dear.every((p) => p > 9 && p < 9.5), dear);
});

section("a game from before", () => {
  const s = R.found(3);
  delete s.rules;
  s.own = { grid: 6, gas: 3, solar: 0, reactor: 0, colo: 2, buyout: 1, campus: 6, gpuLease: 0, gpuBuy: 9, gpuOwn: 0, cpuLease: 0, cpuBuy: 9, ramSpot: 9, ramDeal: 0 };
  Object.assign(s, { cash: 10, debt: 100, books: [{ id: 9, name: "X", job: "agents", mw: 8, price: 1, months: 30, left: 20, due: 2, served: 1, usual: 1 }], todo: [{ id: 8, what: "haggle", on: 1, left: 1, total: 1 }], orders: [{ id: 7, opt: "solar", n: 1, left: 3, total: 9 }, { id: 6, opt: "buyout", n: 1, left: 1, total: 2 }], past: [[10, 100, 1, 8]] });
  s.up.haggler = true;
  R.wake(s);
  eq("keeps its data centers, on the power it had", [s.own.colo, s.own.gas, s.own.campus, R.have(s, "space")], [2, 3, 4, 9]);
  eq("has nothing on order or planned that’s gone", [s.orders.map((o) => o.opt), s.todo.length, s.up.haggler], [["campus"], 0, undefined]);
  near("owes as much, against what it earns", s.debt / s.books[0].price, 100);
  const debt = s.debt;
  R.wake(s);
  eq("and is only moved once", s.debt, debt);
  pass(s, 6);
  check("then carries on", [s.cash, s.debt, s.now.profit].every(Number.isFinite) && !s.rescues);
});

section("a gentle start", () => {
  const s = R.found(4, true);
  const usual = R.found(4);
  check("cheaper to build", R.costOf(s, "gpuBuy") === 0.5 * R.costOf(usual, "gpuBuy"));
  eq("nobody lends yet, so there’s no debt", R.room(s), s.cash);
  R.sign(s, s.desk[0].id);
  R.order(s, "colo", 1);
  const cash = s.cash;
  pass(s, 4);
  near("a half-built site costs nothing to run", s.cash, cash);
  s.cash = 0;
  s.staff.sales = 3;
  pass(s, 2);
  eq("running out costs no shares", [s.stake, s.rescues, s.debt, s.cash >= 0], [0.8, 0, 0, true]);
  for (const id in R.LESSONS) s.used[id] = R.LESSONS[id];
  s.used.hurry--;
  pass(s, 3);
  eq("it lasts until everything’s been tried a few times", [s.soft, R.lessons(s)], [1, ["hurry"]]);
  s.used.hurry++;
  pass(s, 3);
  check("then fades", s.soft < 1 && s.soft > 0.8, s.soft);
  eq("lenders wait a little longer", R.credit(s), 0);
  pass(s, 9);
  check("then come", R.credit(s) > 0);
  pass(s, 13);
  eq("and in two years it’s the usual game", [s.soft, Math.round(R.costOf(s, "gpuBuy") / R.deal(s) / R.dear(s.t) * 1e6) / 1e6, R.credit(s)], [0, 20, 1]);
  const big = R.found(4, true);
  Object.assign(big.own, { colo: 200, gpuBuy: 200, cpuBuy: 300, ramSpot: 300 });
  big.books.push({ id: 5, name: "X", job: "chat", mw: 100, price: 1, months: 20, left: 20, due: 9, served: 0 });
  pass(big, 1);
  check("someone who’s outgrown it moves on too", big.soft < 1);
});

section("what an offer would take", () => {
  const s = rich(0);
  Object.assign(s, { cash: 45, books: [], desk: [] });
  const o = { id: 1, job: "chat", mw: 1, price: 1, deposit: 0, months: 30, due: 9 };
  eq("enough to buy it all", R.afford(s, o).can, "yes");
  near("which is what the parts cost", R.afford(s, o).buy, R.building(s, o).buy);
  s.cash = 0;
  eq("only by leasing", R.afford(s, o).can, "lease");
  eq("too much", R.afford(s, { ...o, mw: 50 }).can, "no");
});

section("people who do it for you", () => {
  const s = rich(300, 1e5);
  s.best = 2000;
  s.desk = [];
  for (const id of ["aide", "coo", "cro", "staff", "president"]) s.up[id] = true;
  R.wake(s);
  const all = s.made;
  pass(s, 24);
  check("offers come, get signed and get built", s.made > all && s.books.length > 5 && s.books.some((c) => c.served > 0.99), s.books.length);
  check("teams are hired and upgrades bought", s.staff.sales > 0 && s.up.demo);
  eq("the routine is covered", [R.covered(s), s.goals.hands !== undefined], [true, true]);
  s.event = { id: "memory", n: 1, pay: 1 };
  pass(s, 0.05);
  eq("surprises are dealt with", s.event, null);
  const stake = s.stake;
  check("your shares are never sold for you", stake === s.stake && s.deals.length === 0 && !s.pub);
  for (const id in s.auto) s.auto[id] = false;
  s.todo = [];
  s.desk = [];
  const books = s.books.length;
  s.staff.sales = 0;
  pass(s, 2);
  eq("switched off, they leave it all to you", [s.todo.length, s.desk.length, R.covered(s)], [0, 0, false]);
});

section("chiefs", () => {
  const s = rich(0, 1e5);
  Object.assign(s.up, { coo: true, cro: true, cfo: true });
  s.debt = 50;
  const c = contract(s, { mw: 10, due: 6 });
  R.step(s, 0.05);
  eq("operations orders everything", R.PART_IDS.map((p) => R.short(s, p)), [0, 0, 0, 0]);
  eq("finance pays the debt", s.debt, 0);
  pass(s, 5.9);
  eq("in time", c.served, 1);
  s.desk.push({ id: 999, name: "Good", job: "chat", mw: 1, price: 5, months: 24, due: 6, deposit: 0, until: 1e9 });
  R.step(s, 0.05);
  check("sales signs a good one", s.books.some((x) => x.name === "Good"));
  s.auto.cro = false;
  s.desk.push({ id: 1000, name: "Off", job: "chat", mw: 1, price: 5, months: 24, due: 6, deposit: 0, until: 1e9 });
  R.step(s, 0.05);
  check("not when it’s switched off", !s.books.some((x) => x.name === "Off"));
});

section("in words", () => {
  eq("money", [0, 0.25, 0.9996, 1.25, 42, 420, 999.7, 1100, 999600, 1.1e6, -3.5].map(R.money), ["$0", "$250K", "$1.00M", "$1.25M", "$42.0M", "$420M", "$1.00B", "$1.10B", "$1.00T", "$1.10T", "−$3.50M"]);
  eq("sizes", [0, 1, 0.9, 1.5, 9.96, 12.4, 999, 1000, 1250, 2500, 12500, 100000, 1.5e6].map(R.mw), ["0 MW", "1 MW", "0.9 MW", "1.5 MW", "10 MW", "12 MW", "999 MW", "1 GW", "1.25 GW", "2.5 GW", "12.5 GW", "100 GW", "1.5 TW"]);
  eq("money for a company left running for decades", [4.77e9, 3.2e13].map(R.money), ["$4.77Qa", "$32.0Qi"]);
  eq("and its size", [6.03e9, 2.4e12].map(R.mw), ["6.03 PW", "2.4 EW"]);
  eq("dates", [0, 11.99, 12, 100].map(R.date), ["Jan 2023", "Dec 2023", "Jan 2024", "May 2031"]);
});
done();
