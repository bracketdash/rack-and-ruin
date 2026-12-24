/* Rack and Ruin: the rules. A company is one plain object, so it can be saved as it is, and these functions
   change it: step() lets time pass, and the rest are things the player does. What there is to buy is in
   catalog.js. Works in the page and in Node, and never touches the page.

   Money is in millions of dollars, sizes in megawatts and time in months, from January 2023.
   A company is { t, cash, debt, kit, stake, rep, own, orders, desk, books, staff, up, auto, … }:
     kit     what lenders think your equipment is worth; it wears off a little every month
     stake   your share of the company, 0 to 1
     rep     your reputation, 0 to 100. Above 50 helps exactly as much as below 50 hurts
     own     MW that has arrived, by option
     orders  { id, opt, n, left, total, chased }: MW on the way
     desk    offers waiting for an answer
     books   signed contracts: { id, name, job, mw, price, left (months still to serve), due, served (0 to 1) } */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./catalog.js"));
  else root.Rack = factory(root.RackCatalog);
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";
  const { PARTS, OPTIONS, JOBS, SPOT, CUSTOMERS, GIANTS, INVESTORS, STAFF, UPGRADES, LENDERS, EVENTS } = C;
  const PART_IDS = Object.keys(PARTS);
  const DESK = 6; // offers that fit on your desk
  const FIRED = 0.2; // with less of the company than this, the board replaces you
  const LATE = 0.3; // what a late contract costs, as a part of its price
  const RENT = 0.25; // office and lawyers, every month
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* ---------- the market ---------- */

  const year = (t) => t / 12;
  /** The going rate for a MW, each month. It rises faster as the years go by. */
  const rate = (t) => { const y = Math.min(12, year(t)); return 0.76 * (1 + 0.02 * y + 0.03 * y ** 2) * 1.05 ** (year(t) - y); };
  /** How big a typical offer is, in MW. It keeps doubling, and until year 12 each doubling comes sooner. */
  const demand = (t) => { const y = Math.min(12, year(t)); return 1.4 * 2 ** (0.42 * y + 0.05 * y ** 2 + (year(t) - y) * 1.2); };
  /** How much there is to lease of anything before it gets dear. */
  const market = (t) => 18 * demand(t) + 8;

  function random(s) {
    s.seed = (s.seed + 0x6d2b79f5) | 0;
    let x = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  }

  /* ---------- a company ---------- */

  function found(seed = 1) {
    const s = {
      v: 1, seed: seed | 0, t: 0, cash: 10, debt: 0, kit: 0, stake: 0.8, name: "ChipBraid", renames: 0, rep: 50,
      own: Object.fromEntries(Object.keys(OPTIONS).map((id) => [id, 0])), orders: [], desk: [], books: [],
      staff: { sales: 0, crew: 0, engineers: 0 }, up: {}, auto: { cfo: true, coo: true, cro: true },
      ram: 1, ramTo: 1, cuts: null, event: null, nextEvent: 16, seen: [], next: 1,
      month: { in: 0, out: 0 }, past: [], good: 0, goals: {}, rescues: 0, made: 0, deepest: 0, over: false, news: [],
    };
    wake(s);
    // Someone you know needs a little compute, so there's something to start with.
    s.desk.push({ id: s.next++, name: "Your old roommate", job: "chat", mw: 1, price: 0.9, months: 30, due: 5, deposit: 1, until: 99 });
    s.now = flows(s);
    return s;
  }

  /** Whatever a game saved before there were investors is missing. */
  function wake(s) {
    s.deals ??= []; // offers from investors
    if (!s.todo) for (const id in s.staff) s.staff[id] = Math.min(STAFF[id].max, Math.ceil(s.staff[id] / 3)); // they used to be hired one by one
    s.todo ??= []; // what you're doing, and what's next
    if (s.event && !EVENTS[s.event.id]) s.event = null;
    s.lead ??= 0; // how close the sales teams are to their next offer
    s.asks ??= 0; // how often you've asked lately
    return s;
  }

  /* What people think of you, from -1 (awful) to 1 (great). At 0 it makes no difference. */
  const standing = (s) => (s.rep - 50) / 50;
  const ease = (s) => 1 + 0.35 * standing(s); // how readily people hear you out
  const favor = (s) => 1 + 0.1 * standing(s); // what they'll pay
  const deal = (s) => 1 - 0.1 * standing(s); // what GPUs, CPUs and RAM cost you
  /** Something good (or bad) for your name. The closer to the end of the scale, the less it moves. */
  function regard(s, n) { s.rep = clamp(s.rep + n * 2 * (n > 0 ? 1 - s.rep / 100 : s.rep / 100), 0, 100); }

  /** A new name: nobody remembers the old one, so your reputation starts over. Each one costs more. */
  const renameCost = (s) => +(Math.max(3, 0.02 * worth(s)) * 1.6 ** (s.renames ?? 0)).toPrecision(2);
  function rename(s, name) {
    name = String(name).replace(/\s+/g, " ").trim().slice(0, 20);
    if (s.over || !name || s.rep >= 40 || renameCost(s) > room(s)) return false;
    spend(s, renameCost(s));
    s.name = name;
    s.renames = (s.renames ?? 0) + 1;
    s.rep = 50;
    return true;
  }

  const lender = (s) => LENDERS[Math.max(0, ...Object.keys(s.up).map((id) => UPGRADES[id].lender ?? 0))];
  const running = (s) => s.now.live;

  /** What each MW of a job uses, with your upgrades. */
  function uses(s, part, of) {
    return of.uses[part] * (part === "power" && s.up.liquid ? 0.88 : (part === "cpu" || part === "ram") && s.up.schedule ? 0.88 : 1);
  }
  const have = (s, part) => {
    let n = 0;
    for (const id in OPTIONS) if (OPTIONS[id].part === part) n += s.own[id];
    return s.cuts?.part === part ? n * (1 - s.cuts.by) : n;
  };
  const coming = (s, part) => s.orders.reduce((n, o) => n + (OPTIONS[o.opt].part === part ? o.n : 0), 0);
  const needed = (s, part) => s.books.reduce((n, c) => n + c.mw * uses(s, part, JOBS[c.job]), 0);
  /** How many MW to order so every signed contract can be served. */
  const short = (s, part) => Math.max(0, Math.ceil(needed(s, part) - have(s, part) - coming(s, part) - 1e-6));

  /** A MW now: the price to order it, and to keep it going each month. */
  function costOf(s, id) {
    const o = OPTIONS[id];
    let cost = o.cost;
    if (o.part === "gpu" && !o.lease && s.up.volume) cost *= 0.88;
    if (o.swings) cost *= s.ram;
    if (o.part === "ram" && s.up.fab) cost = Math.min(cost, o.cost * 0.5);
    if (o.part === "gpu" || o.part === "cpu" || o.part === "ram") cost *= deal(s);
    return cost;
  }
  function runOf(s, id, n = s.own[id]) {
    const o = OPTIONS[id];
    return o.lease ? o.run * (1 + n / market(s.t)) : o.run;
  }
  function waitOf(s, id) {
    const o = OPTIONS[id];
    return o.wait * 0.86 ** s.staff.crew * (s.up.prefab && o.wait >= 5 ? 0.67 : 1);
  }
  const open = (s, id) => !OPTIONS[id].needs || !!s.up[OPTIONS[id].needs];

  /* ---------- money ---------- */

  /** What's still to be paid on signed contracts, up to three years ahead. */
  const backlog = (s) => s.books.reduce((n, c) => n + c.mw * c.price * Math.min(36, c.left), 0);
  /** Lenders watch the stock: 0.8 when it's very low, 1.2 when it's very high. */
  const trust = (s) => (s.pub ? clamp(1 + 0.4 * (s.pub.mood - 1), 0.8, 1.2) : 1);
  const limit = (s) => { const l = lender(s); return 10 + (l.contracts * backlog(s) + l.kit * s.kit) * trust(s); };
  /** Money you could spend today: cash, and what lenders would still give you. */
  const room = (s) => s.cash + Math.max(0, limit(s) - s.debt);

  /** What's safe to spend: enough stays behind for a few months of bills. */
  const budget = (s) => Math.max(0, room(s) - 4 * Math.max(0, -s.now.profit) - 1.5 * RENT);

  /** What the company would fetch on an ordinary day. */
  function basis(s) {
    const yearly = s.now.sales * 12;
    return Math.max(12, yearly * (3 + 3 * clamp(s.now.margin, 0, 1)) + 0.2 * backlog(s) + 0.4 * s.kit + s.cash - s.debt);
  }
  /** What people say it's worth today. Once it's public, that's the stock market's opinion. */
  const worth = (s) => basis(s) * (s.pub ? s.pub.mood : 1);
  const fortune = (s) => worth(s) * s.stake;

  function spend(s, amount) {
    s.cash -= amount;
    if (s.cash < 0) borrow(s, -s.cash);
  }
  function borrow(s, amount) {
    const n = clamp(amount, 0, Math.max(0, limit(s) - s.debt));
    s.debt += n;
    s.cash += n;
    return n;
  }
  function repay(s, amount) {
    const n = clamp(amount, 0, Math.min(s.debt, Math.max(0, s.cash)));
    s.debt -= n;
    s.cash -= n;
    return n;
  }

  /* ---------- owning ---------- */

  const TABLE = 3; // offers from investors you can hold at once
  const KEEP = 0.25; // you can't sell yourself out of the job
  const SLICES = [0.05, 0.1, 0.2]; // how much of the company you can offer
  function newDeal(s, share) {
    const list = INVESTORS[worth(s) >= 1e3 ? 1 : 0].filter((n) => !s.deals.some((d) => d.name === n));
    const going = (0.88 + random(s) * 0.36 - 0.5 * share) * favor(s); // against today's value: big slices go for less
    return { id: s.next++, name: list[Math.floor(random(s) * list.length)], share, pay: +(share * worth(s) * going).toPrecision(2), until: s.t + 4 + random(s) * 2 };
  }
  const canTake = (s, d) => !s.over && s.stake * (1 - d.share) >= KEEP;
  /** Take an investor's money for a slice of the company. */
  function take(s, id) {
    const d = s.deals.find((x) => x.id === id);
    if (!d || !canTake(s, d)) return false;
    s.deals = s.deals.filter((x) => x !== d);
    s.stake *= 1 - d.share;
    s.cash += d.pay;
    if (s.pub) { s.pub.shares /= 1 - d.share; stir(s, 1 - d.share / 2); } // more shares about, so each is worth less
    say(s, "deal", { name: d.name, share: d.share, n: d.pay });
    return true;
  }
  function decline(s, id) { s.deals = s.deals.filter((d) => d.id !== id); }

  /* Going public happens once: a fifth of the company, for more than it's worth. */
  const FLOAT = 0.2;
  const PUBLIC = 1e4; // worth this many million, the bankers call
  const canList = (s) => !s.over && !s.pub && basis(s) >= PUBLIC && s.stake * (1 - FLOAT) >= KEEP;
  const listing = (s) => +(FLOAT * basis(s) * 1.25).toPrecision(2);
  function list(s) {
    if (!canList(s)) return false;
    const pay = listing(s);
    s.stake *= 1 - FLOAT;
    s.cash += pay;
    s.pub = { t: s.t, mood: 1.1, hope: 0.25, sales: s.now.sales, next: s.t + 3, was: 1.1 };
    s.pub.shares = worth(s) / 20; // so it opens at $20
    s.pub.open = 20;
    s.goals.bell ??= s.t;
    say(s, "listed", { n: pay });
    return true;
  }
  /** What the market thinks of the company, against what it's worth: 1 is fair. */
  function stir(s, by) { if (s.pub) s.pub.mood = clamp(s.pub.mood * by, 0.45, 2); }
  const share = (s) => worth(s) / s.pub.shares;
  const growth = (s) => s.now.sales / Math.max(1, s.pub.sales) - 1;
  /** Every three months: did sales grow as much as people expected? */
  const HOPE = 0.65; // they expect most of what you've been doing lately
  function results(s) {
    const p = s.pub;
    const grew = growth(s);
    const move = clamp((grew - p.hope) * 0.7, -0.25, 0.25);
    stir(s, 1 + move);
    say(s, "results", { grew, hope: p.hope, move });
    p.hope = clamp(HOPE * (0.5 * (p.hope / HOPE) + 0.5 * grew), 0, 0.5);
    p.sales = s.now.sales;
    p.open = share(s);
    p.next = s.t + 3;
  }
  /** Buying back shares: there are fewer of them, so your part of the company grows. */
  const BACK = 0.05;
  const MOST = 0.8;
  const backCost = (s) => BACK * worth(s);
  const canBuyBack = (s) => !s.over && !!s.pub && s.stake / (1 - BACK) <= MOST && backCost(s) <= room(s);
  function buyBack(s) {
    if (!canBuyBack(s)) return false;
    spend(s, backCost(s));
    s.stake /= 1 - BACK;
    s.pub.shares *= 1 - BACK;
    return true;
  }

  /** What's coming in and going out each month, as things are now. Works out who gets served, too. */
  function flows(s) {
    const left = {};
    const all = {};
    for (const part of PART_IDS) all[part] = left[part] = have(s, part);
    let sales = 0;
    let fines = 0;
    let live = 0;
    const serve = (of, mw) => {
      let f = mw;
      for (const part of PART_IDS) f = Math.min(f, left[part] / uses(s, part, of));
      f = Math.max(0, f);
      for (const part of PART_IDS) left[part] -= f * uses(s, part, of);
      live += f;
      return f;
    };
    // Late contracts first, then the best paid.
    for (const c of s.books.slice().sort((a, b) => (b.due <= s.t) - (a.due <= s.t) || b.price - a.price)) {
      const n = serve(JOBS[c.job], c.mw);
      c.served = c.mw - n < 1e-6 ? 1 : n / c.mw;
      sales += n * c.price;
      if (c.due <= s.t) fines += (c.mw - n) * c.price * LATE;
    }
    const spare = serve(SPOT, Infinity);
    const spot = spare * SPOT.price * rate(s.t);
    let run = RENT;
    for (const id in OPTIONS) if (s.own[id]) run += s.own[id] * runOf(s, id);
    for (const id in STAFF) run += s.staff[id] * STAFF[id].wage * (1 + running0(s) / 60);
    const interest = (s.debt * lender(s).rate) / 12;
    const total = sales + spot;
    return { sales: total, spot, spare, fines, run, interest, live, profit: total - fines - run - interest, margin: total ? (total - run) / total : 0 };
  }
  const running0 = (s) => s.now?.live ?? 0; // wages grow with the company

  /* ---------- selling ---------- */

  const NICE = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80];
  /** A round number near x. */
  function nice(x) {
    if (x <= 1) return 1;
    const p = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1);
    return NICE.reduce((a, b) => (Math.abs(b * p - x) < Math.abs(a - x) ? b * p : a), p);
  }
  function newOffer(s, want) {
    const jobs = Object.keys(JOBS);
    const job = want ?? jobs[Math.floor(random(s) * jobs.length)];
    const names = CUSTOMERS[job].filter((n) => ![...s.desk, ...s.books].some((c) => c.name === n));
    const list = names.length ? names : CUSTOMERS[job];
    const months = [18, 24, 30, 36, 48][Math.floor(random(s) * 5)];
    const good = 1 + 0.4 * standing(s);
    const mw = nice(demand(s.t) * good * 2 ** (random(s) * 3 - 1.4) * (s.up.federal ? 1.4 : 1));
    const price = rate(s.t) * JOBS[job].price * (0.9 + random(s) * 0.26) * (1.04 - months / 600) * favor(s) * priceUp(s);
    return { id: s.next++, name: list[Math.floor(random(s) * list.length)], job, mw, price, months, due: 4 + Math.floor(random(s) * 6), deposit: Math.floor(random(s) * 4), until: s.t + 4 + random(s) * 3 };
  }
  const priceUp = (s) => (1 + 0.06 * s.staff.engineers) * (s.up.software ? 1.08 : 1) * (s.up.keynote ? 1.1 : 1);
  /** Someone enormous. */
  function bigOffer(s, job) {
    const mw = nice(Math.max(5 * demand(s.t), 0.45 * needed(s, "space")) * (0.8 + random(s) * 0.5));
    return { id: s.next++, name: GIANTS[Math.floor(random(s) * GIANTS.length)], job, mw, price: rate(s.t) * JOBS[job].price * (1.08 + random(s) * 0.16) * favor(s) * priceUp(s), months: 48, due: 6 + Math.floor(random(s) * 4), deposit: 1 + Math.floor(random(s) * 3), until: s.t + 8, big: true };
  }
  /** A new offer on the desk. When there's no room, the one that would lapse first makes way. */
  function put(s, o) {
    while (s.desk.length >= DESK) s.desk.splice(s.desk.reduce((a, x, i) => (x.until < s.desk[a].until ? i : a), 0), 1);
    s.desk.push(o);
    s.made++;
  }

  /* ---------- your time ----------
     You're one person. Pitching, courting investors, hurrying an order and haggling each take some of your
     time, one thing at a time, and a few more can wait their turn. */

  const PLANS = 4; // what you're doing, and three more
  const TASKS = { pitch: 1.5, giant: 3, raise: 1.5, hurry: 0.5, haggle: 0.4 }; // months
  const GIANT = 8; // MW you've run before anyone enormous will meet you
  const HURRY = 0.4; // of an order's whole wait
  const HAGGLE = 1.12;
  /** How many months of your time it takes. A good name opens doors. */
  function takes(s, what) {
    const m = TASKS[what];
    if (what === "hurry" || what === "haggle") return m;
    return (m * (s.up.demo ? 0.67 : 1) * (what === "raise" ? 1 + 0.5 * s.asks : 1)) / ease(s);
  }
  const chance = (s, what) => (what === "giant" ? 0.6 : 0.65) + 0.3 * standing(s);
  const canChase = (o) => !o.chased && o.left > 0;
  const planned = (s, what, on) => s.todo.some((x) => x.what === what && (on === undefined || x.on === on));
  function canDo(s, what, on) {
    if (s.over || s.todo.length >= PLANS) return false;
    if (what === "pitch") return !!JOBS[on];
    if (what === "giant") return !!JOBS[on] && (s.best ?? 0) >= GIANT && s.t >= (s.nextBig ?? 0) && !planned(s, "giant");
    if (what === "raise") return SLICES.includes(on) && s.deals.length < TABLE && s.stake * (1 - on) >= KEEP && !planned(s, "raise");
    if (planned(s, what, on)) return false;
    if (what === "hurry") return s.orders.some((o) => o.id === on && canChase(o));
    if (what === "haggle") return [...s.desk, ...s.deals].some((o) => o.id === on && !o.firm);
    return false;
  }
  /** Put something on your calendar. `on` is the kind of customer, the slice of the company, or the order or offer it's about. */
  function plan(s, what, on) {
    if (!canDo(s, what, on)) return false;
    const n = takes(s, what);
    s.todo.push({ id: s.next++, what, on, left: n, total: n });
    return true;
  }
  const drop = (s, id) => { s.todo = s.todo.filter((x) => x.id !== id); };
  function work(s, dt) {
    // Something that's no longer there to be done frees your time.
    s.todo = s.todo.filter((x) => (x.what === "hurry" ? s.orders.some((o) => o.id === x.on) : x.what === "haggle" ? [...s.desk, ...s.deals].some((o) => o.id === x.on) : true));
    while (dt > 1e-9 && s.todo.length) {
      const x = s.todo[0];
      const n = Math.min(dt, x.left);
      x.left -= n;
      dt -= n;
      if (x.left > 1e-9) return;
      s.todo.shift();
      finish(s, x);
    }
  }
  function finish(s, x) {
    if (x.what === "pitch") {
      // Two to choose between.
      for (let i = 0; i < 2; i++) put(s, newOffer(s, x.on));
      say(s, "pitched", {});
    } else if (x.what === "giant") {
      const won = random(s) < chance(s, "giant");
      s.nextBig = s.t + (won ? 6 : 2);
      if (won) put(s, bigOffer(s, x.on));
      say(s, won ? "giant" : "snub", {});
    } else if (x.what === "raise") {
      s.asks++;
      s.deals.push(newDeal(s, x.on));
      say(s, "raised", {});
    } else if (x.what === "hurry") {
      const o = s.orders.find((y) => y.id === x.on);
      o.chased = 1;
      o.left = Math.max(0, o.left - HURRY * o.total);
    } else if (x.what === "haggle") {
      const o = [...s.desk, ...s.deals].find((y) => y.id === x.on);
      const won = random(s) < chance(s, "haggle");
      o.firm = true;
      if (won) { if (o.pay) o.pay *= HAGGLE; else o.price *= HAGGLE; }
      say(s, won ? "haggled" : "firm", { name: o.name });
    }
  }

  function add(s, o) {
    s.books.push({ id: s.next++, name: o.name, job: o.job, mw: o.mw, price: o.price, big: o.big, months: o.months, left: o.months, due: s.t + o.due, served: 0 });
    s.cash += o.deposit * o.mw * o.price;
    s.goals.sign ??= s.t;
    s.now = flows(s);
  }
  function sign(s, id) {
    const i = s.desk.findIndex((o) => o.id === id);
    if (i < 0 || s.over) return false;
    add(s, s.desk.splice(i, 1)[0]);
    return true;
  }
  function pass(s, id) { s.desk = s.desk.filter((o) => o.id !== id); }

  /* ---------- buying ---------- */

  /** The most MW of this you could pay for now. */
  const most = (s, id) => Math.max(0, Math.floor((room(s) + 1e-9) / costOf(s, id)));
  /** The most you could pay for and still have the bills covered. */
  const wise = (s, id) => Math.max(0, Math.floor((budget(s) + 1e-9) / costOf(s, id)));
  function order(s, id, n) {
    n = Math.floor(n);
    if (s.over || !open(s, id) || !(n > 0) || n > most(s, id)) return false;
    const cost = n * costOf(s, id);
    const wait = waitOf(s, id);
    spend(s, cost);
    if (!OPTIONS[id].lease) s.kit += cost;
    // Two orders placed at about the same time travel together.
    const same = s.orders.find((o) => o.opt === id && !o.chased && o.left > 0.85 * wait);
    if (same) { same.n += n; same.left = wait; same.total = Math.max(same.total, wait); } else s.orders.push({ id: s.next++, opt: id, n, left: wait, total: wait, chased: 0 });
    return true;
  }
  /** What to order now so nothing's short, in the order it matters: [{ id, n, cost }]. It never spends the money for the bills. */
  function shopping(s) {
    const out = [];
    let left = budget(s);
    for (const part of PART_IDS) {
      let n = short(s, part);
      if (!n) continue;
      for (const id of new Set([pick(s, part), Object.keys(OPTIONS).find((x) => OPTIONS[x].part === part)])) {
        const m = Math.min(n, Math.floor((left + 1e-9) / costOf(s, id)));
        if (m < 1) continue;
        const cost = m * costOf(s, id);
        out.push({ id, n: m, cost });
        left -= cost;
        n -= m;
      }
    }
    return out;
  }
  const orderAll = (s) => shopping(s).filter((o) => order(s, o.id, o.n)).length;
  /** For building ahead: enough of your own for every contract and 30% more, whatever you lease. */
  function ahead(s, id) {
    const part = OPTIONS[id].part;
    const mine = (x) => OPTIONS[x].part === part && !OPTIONS[x].lease;
    let own = 0;
    for (const x in OPTIONS) if (mine(x)) own += s.own[x];
    for (const o of s.orders) if (mine(o.opt)) own += o.n;
    return OPTIONS[id].lease ? short(s, part) : Math.max(0, Math.ceil(1.3 * needed(s, part) - own - 1e-6));
  }
  /** Hand back something leased. */
  function handBack(s, id, n) {
    n = Math.min(Math.floor(n), s.own[id]);
    if (!OPTIONS[id].lease || !(n > 0)) return false;
    s.own[id] -= n;
    s.now = flows(s);
    return true;
  }
  /** Leased MW you could hand back with every contract still served. */
  const spareLease = (s, id) => Math.max(0, Math.min(s.own[id], Math.floor(have(s, OPTIONS[id].part) - needed(s, OPTIONS[id].part) + 1e-6)));

  const hireCost = (s, id) => STAFF[id].cost * STAFF[id].grow ** s.staff[id];
  function hire(s, id) {
    if (s.over || s.staff[id] >= STAFF[id].max || hireCost(s, id) > room(s)) return false;
    spend(s, hireCost(s, id));
    s.staff[id]++;
    s.now = flows(s);
    return true;
  }
  const ready = (s, id) => !s.up[id] && s.best >= UPGRADES[id].at;
  function upgrade(s, id) {
    const u = UPGRADES[id];
    if (s.over || s.up[id] || (s.best ?? 0) < u.at || u.cost > room(s)) return false;
    spend(s, u.cost);
    s.up[id] = true;
    s.now = flows(s);
    return true;
  }

  /* ---------- things that happen ---------- */

  const say = (s, what, more = {}) => { s.news.unshift({ t: s.t, what, ...more }); s.news.length = Math.min(s.news.length, 3); };
  const kit = (s) => ({
    random: () => random(s),
    room: () => room(s),
    cash: (n) => +(n * Math.max(0.5, s.now.sales)).toPrecision(2),
    share: (n) => Math.max(1, nice(n * Math.max(3, needed(s, "space")))),
    sign: (o) => add(s, o),
    money, mw,
  });
  function happen(s) {
    const all = Object.keys(EVENTS).filter((id) => !s.seen.includes(id) && (!EVENTS[id].if || EVENTS[id].if(s)));
    s.nextEvent = s.t + 14 + random(s) * 8; // rare enough to be news
    if (!all.length) { s.seen = []; return; }
    const id = all[Math.floor(random(s) * all.length)];
    s.seen.push(id);
    if (s.seen.length > 3) s.seen.shift();
    s.event = { id, until: s.t + 2.5, ...EVENTS[id].size(s, kit(s)) };
  }
  function answer(s, i) {
    const e = s.event;
    if (!e || s.over) return false;
    const c = EVENTS[e.id].choices[i];
    if (c.can && !c.can(s, e, kit(s))) return false;
    s.event = null;
    const after = c.do(s, e, kit(s));
    if (s.cash < 0) borrow(s, -s.cash);
    s.rep = clamp(s.rep, 0, 100);
    stir(s, 1);
    s.now = flows(s);
    say(s, "event", { id: e.id, choice: i, after });
    return true;
  }

  /* ---------- time ---------- */

  /** Let `dt` months go by. Keep it small: the page and the tests use a tenth of a month at most. */
  function step(s, dt) {
    if (s.over) return s;
    const month = Math.floor(s.t + 1e-9);
    s.t += dt;
    s.now = flows(s);
    const f = s.now;
    s.cash += f.profit * dt;
    s.month.in += (f.sales - f.fines) * dt;
    s.month.out += (f.run + f.interest) * dt;
    s.kit *= 1 - 0.014 * dt;
    s.best = Math.max(s.best ?? 0, f.live);

    // RAM drifts toward one price after another, sometimes a silly one. It holds still until you've delivered something.
    s.ram += (s.ramTo - s.ram) * 0.35 * dt;
    if (s.goals.live !== undefined && random(s) < dt / 9) { const x = random(s); s.ramTo = x < 0.3 ? 0.55 + random(s) * 0.25 : x < 0.65 ? 0.8 + random(s) * 0.5 : 1.5 + random(s) * 1.2; }

    for (const o of s.orders) o.left -= dt;
    for (const o of s.orders) if (o.left <= 1e-9) { s.own[o.opt] += o.n; say(s, "arrived", { opt: o.opt, n: o.n }); }
    s.orders = s.orders.filter((o) => o.left > 1e-9);

    // Contracts run only while they're served. A good name brings most of them back, at today's price.
    const total = s.books.reduce((n, c) => n + c.mw, 0) || 1;
    let late = 0;
    for (const c of s.books) {
      c.left -= dt * c.served;
      // Each promise counts once: there on time, or not.
      if (c.kept === undefined) {
        if (c.due <= s.t - dt) c.kept = true; // signed before promises were counted
        else if (c.served >= 0.995) { c.kept = true; regard(s, Math.min(4, (30 * c.mw) / total)); } else if (c.due <= s.t) { c.kept = false; regard(s, -clamp((60 * c.mw) / total, 3, 12)); say(s, "missed", { name: c.name }); stir(s, 1 - Math.min(0.1, c.mw / total)); }
      }
      if (c.due <= s.t) { if (c.served < 0.995) late += c.mw * (1 - c.served); }
    }
    regard(s, (-6 * dt * late) / total);
    s.rep += (50 - s.rep) * 0.04 * dt; // people forget, good and bad
    for (const c of s.books.filter((x) => x.left <= 0 || (x.due + 10 < s.t && x.served < 0.5))) {
      const ended = c.left <= 0;
      if (ended && random(s) < 0.65 + 0.3 * standing(s)) {
        c.left = c.months;
        c.price = Math.max(c.price, rate(s.t) * JOBS[c.job].price * favor(s) * priceUp(s));
        say(s, "renewed", { name: c.name, mw: c.mw });
      } else {
        s.books = s.books.filter((x) => x !== c);
        if (!ended) regard(s, -10);
        say(s, ended ? "ended" : "quit", { name: c.name, mw: c.mw });
      }
    }

    work(s, dt);
    // Sales teams work on their own, and stop when there's plenty to look at.
    if (s.desk.length < DESK - 2) s.lead += s.staff.sales * 0.08 * ease(s) * dt;
    if (s.lead >= 1) { s.lead = 0; put(s, newOffer(s)); }
    s.desk = s.desk.filter((o) => o.until > s.t);

    s.deals = s.deals.filter((d) => d.until > s.t);
    s.asks = Math.max(0, s.asks - dt / 4);
    if (s.pub) {
      s.pub.mood += (1 - s.pub.mood) * 0.07 * dt; // it comes back to earth
      if (s.t >= s.pub.next) results(s);
    }

    if (s.event && s.event.until <= s.t) answer(s, EVENTS[s.event.id].choices.length - 1);
    if (!s.event && s.t >= s.nextEvent && s.best > 0) happen(s);

    chiefs(s);

    if (s.cash < 0) borrow(s, -s.cash);
    if (s.cash < -1e-9) rescue(s);
    s.deepest = Math.min(s.deepest, s.cash - s.debt);
    if (Math.floor(s.t + 1e-9) > month) closeMonth(s);
    goals(s);
    return s;
  }

  /** The chiefs you've hired do their jobs. */
  function chiefs(s) {
    if (s.up.cro && s.auto.cro)
      for (const o of s.desk.slice())
        if (!o.big && o.price >= rate(s.t) * JOBS[o.job].price * 0.97 * favor(s) * priceUp(s) && PART_IDS.reduce((n, p) => n + Math.max(0, needed(s, p) - have(s, p) - coming(s, p)), 0) < 0.3 * needed(s, "space") + 5) sign(s, o.id);
    if (s.up.coo && s.auto.coo) {
      // Data centers and power first, since they take longest, then whatever goes in them.
      for (const part of PART_IDS) {
        const n = short(s, part);
        if (!n || n < 0.02 * needed(s, part)) continue;
        const id = pick(s, part);
        order(s, id, Math.min(n, wise(s, id)));
      }
      for (const id in OPTIONS) if (OPTIONS[id].lease && s.own[id]) { const n = spareLease(s, id); if (n > 0.05 * s.own[id]) handBack(s, id, n); }
    }
    if (s.up.cfo && s.auto.cfo) { const keep = 1.5 * (s.now.run + s.now.interest) + 2; if (s.cash > keep && s.debt > 0) repay(s, s.cash - keep); }
  }
  /** The operations chief's choice: the cheapest over five years, unless the contracts can't wait for it. */
  function pick(s, part) {
    const soon = Math.min(...s.books.filter((c) => c.served < 0.995).map((c) => c.due - s.t), 99);
    let best = null;
    let low = Infinity;
    for (const id in OPTIONS) {
      if (OPTIONS[id].part !== part || !open(s, id)) continue;
      const wait = waitOf(s, id);
      const cost = costOf(s, id) * (1 + lender(s).rate * 2.5) + runOf(s, id, s.own[id]) * 60 + Math.max(0, wait - Math.max(1, soon)) * rate(s.t) * 0.7;
      if (cost < low) { low = cost; best = id; }
    }
    return best;
  }

  /** Out of money, and out of lenders: new investors save the company, and take a good part of it. */
  function rescue(s) {
    const need = -s.cash + 8 * Math.max(0, -s.now.profit) + 5;
    const n = Math.max(need, worth(s) * s.stake * 0.3);
    s.stake *= 0.75;
    s.cash += n;
    s.rescues++;
    s.rescued = n;
    say(s, "rescue", { n });
    if (s.stake < FIRED) { s.over = true; say(s, "fired"); }
  }

  function closeMonth(s) {
    const profit = s.month.in - s.month.out;
    s.good = profit > 0 ? s.good + 1 : 0;
    s.past.push([+s.cash.toPrecision(5), +s.debt.toPrecision(5), +profit.toPrecision(4), +s.now.live.toPrecision(4), +worth(s).toPrecision(4)]);
    stir(s, 0.95 + random(s) * 0.1); // some months it just moves
    s.month = { in: 0, out: 0 };
  }
  function goals(s) {
    const g = (id, ok) => { if (ok && s.goals[id] === undefined) { s.goals[id] = s.t; say(s, "goal", { id }); } };
    g("live", s.now.live > 0);
    g("deep", s.debt >= 100);
    g("ten", s.now.live >= 10);
    g("plant", s.own.gas + s.own.solar + s.own.reactor > 0);
    g("black", s.good >= 6);
    g("hundred", s.now.live >= 100);
    const w = worth(s);
    g("billion", w >= 1e3);
    g("gigawatt", s.now.live >= 1000);
    g("dry", s.goals.deep !== undefined && s.cash > s.debt);
    g("rich", w * s.stake >= 1e5);
    g("trillion", w >= 1e6);
  }

  /* ---------- in words ---------- */

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const date = (t) => `${MONTHS[Math.floor(t + 1e-9) % 12]} ${2023 + Math.floor((t + 1e-9) / 12)}`;
  /** Three figures: $950K, $1.25M, $42.0B, $1.10T. */
  function money(m) {
    const a = Math.abs(m);
    const [x, unit] = a >= 999.5e3 ? [a / 1e6, "T"] : a >= 999.5 ? [a / 1e3, "B"] : a >= 0.9995 ? [a, "M"] : [a * 1e3, "K"];
    const n = unit === "K" ? String(Math.round(x)) : x >= 1000 ? Math.round(x).toLocaleString("en-US") : x >= 99.95 ? x.toFixed(0) : x >= 9.995 ? x.toFixed(1) : x.toFixed(2);
    return a < 0.0005 ? "$0" : `${m < 0 ? "−" : ""}$${n}${unit}`;
  }
  /** 7.5 MW, 340 MW, 1.25 GW. */
  function mw(n) {
    if (n >= 999.5e3) return `${(n / 1e6).toFixed(1)} TW`;
    if (n >= 999.5) return `${+(n / 1000).toFixed(n >= 99950 ? 0 : n >= 9995 ? 1 : 2)} GW`;
    return `${n >= 10 || Number.isInteger(+n.toFixed(1)) ? Math.round(n) : n.toFixed(1)} MW`;
  }

  return { PART_IDS, DESK, FIRED, LATE, priceUp, standing, favor, deal, renameCost, rename, budget, rate, demand, market, found, step, flows, lender, running, uses, have, coming, needed, short, costOf, runOf, waitOf, open, backlog, limit, room, worth, fortune, wake, trust, basis, TABLE, KEEP, FLOAT, SLICES, TASKS, PLANS, GIANT, HAGGLE, takes, chance, canDo, plan, planned, drop, bigOffer, put, canTake, take, decline, canList, listing, list, share, growth, backCost, BACK, MOST, canBuyBack, buyBack, borrow, repay, newOffer, sign, pass, most, wise, order, shopping, orderAll, ahead, handBack, spareLease, canChase, hireCost, hire, ready, upgrade, happen, answer, pick, closeMonth, date, money, mw, nice, kit };
});
