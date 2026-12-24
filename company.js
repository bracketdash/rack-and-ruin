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
  const { PARTS, OPTIONS, JOBS, SPOT, CUSTOMERS, GIANTS, STAFF, UPGRADES, LENDERS, EVENTS } = C;
  const PART_IDS = Object.keys(PARTS);
  const DESK = 4; // offers that fit on your desk
  const FIRED = 0.2; // with less of the company than this, the board replaces you
  const LATE = 0.3; // what a late contract costs, as a part of its price
  const pitches = (s) => Math.min(90, 20 + 7 * s.made); // for the next offer: it's easy to get your first few meetings
  const RENT = 0.25; // office and lawyers, every month
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* ---------- the market ---------- */

  const year = (t) => t / 12;
  /** The going rate for a MW, each month. It rises faster as the years go by. */
  const rate = (t) => { const y = Math.min(12, year(t)); return 0.76 * (1 + 0.02 * y + 0.03 * y ** 2) * 1.05 ** (year(t) - y); };
  /** How big a typical offer is, in MW. It keeps doubling, and until year 12 each doubling comes sooner. */
  const demand = (t) => { const y = Math.min(12, year(t)); return 0.9 * 2 ** (0.42 * y + 0.05 * y ** 2 + (year(t) - y) * 1.2); };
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
      pitch: 0, ram: 1, ramTo: 1, cuts: null, event: null, nextEvent: 9, seen: [], next: 1,
      month: { in: 0, out: 0 }, past: [], good: 0, goals: {}, rescues: 0, made: 0, deepest: 0, over: false, news: [],
    };
    // Someone you know needs a little compute, so there's something to start with.
    s.desk.push({ id: s.next++, name: "Your old roommate", job: "chat", mw: 1, price: 0.9, months: 30, due: 5, deposit: 1, until: 99 });
    s.now = flows(s);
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
    return o.wait * 0.95 ** s.staff.crew * (s.up.prefab && o.wait >= 5 ? 0.67 : 1);
  }
  const open = (s, id) => !OPTIONS[id].needs || !!s.up[OPTIONS[id].needs];

  /* ---------- money ---------- */

  /** What's still to be paid on signed contracts, up to three years ahead. */
  const backlog = (s) => s.books.reduce((n, c) => n + c.mw * c.price * Math.min(36, c.left), 0);
  const limit = (s) => { const l = lender(s); return 10 + l.contracts * backlog(s) + l.kit * s.kit; };
  /** Money you could spend today: cash, and what lenders would still give you. */
  const room = (s) => s.cash + Math.max(0, limit(s) - s.debt);

  /** What's safe to spend: enough stays behind for a few months of bills. */
  const budget = (s) => Math.max(0, room(s) - 4 * Math.max(0, -s.now.profit) - 1.5 * RENT);

  /** What investors would say the whole company is worth. */
  function worth(s) {
    const yearly = s.now.sales * 12;
    return Math.max(12, yearly * (3 + 3 * clamp(s.now.margin, 0, 1)) + 0.2 * backlog(s) + 0.4 * s.kit + s.cash - s.debt);
  }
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
  /** Sell a tenth of your shares, on your own terms. */
  const canSell = (s) => !s.over && s.stake * 0.9 >= 0.25;
  function sell(s) {
    if (!canSell(s)) return 0;
    const n = worth(s) * s.stake * 0.1;
    s.stake *= 0.9;
    s.cash += n;
    say(s, "sold", { n });
    return n;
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
  function newOffer(s) {
    const jobs = Object.keys(JOBS);
    const job = jobs[Math.floor(random(s) * jobs.length)];
    const names = CUSTOMERS[job].filter((n) => ![...s.desk, ...s.books].some((c) => c.name === n));
    const list = names.length ? names : CUSTOMERS[job];
    // Once you're worth calling, someone enormous does every year or so.
    if (s.best >= 8 && s.t >= (s.nextBig ?? 0)) {
      s.nextBig = s.t + 8 + random(s) * 5;
      const mw = nice(Math.max(5 * demand(s.t), 0.45 * needed(s, "space")) * (0.8 + random(s) * 0.5));
      return { id: s.next++, name: GIANTS[Math.floor(random(s) * GIANTS.length)], job, mw, price: rate(s.t) * JOBS[job].price * (1.08 + random(s) * 0.16) * favor(s) * priceUp(s), months: 48, due: 5 + Math.floor(random(s) * 4), deposit: 1 + Math.floor(random(s) * 3), until: s.t + 8, big: true };
    }
    const months = [18, 24, 30, 36, 48][Math.floor(random(s) * 5)];
    const good = 1 + 0.4 * standing(s);
    const mw = nice(demand(s.t) * good * 2 ** (random(s) * 3 - 1.4) * (s.up.federal ? 1.4 : 1));
    const price = rate(s.t) * JOBS[job].price * (0.9 + random(s) * 0.26) * (1.04 - months / 600) * favor(s) * priceUp(s);
    return { id: s.next++, name: list[Math.floor(random(s) * list.length)], job, mw, price, months, due: 4 + Math.floor(random(s) * 6), deposit: Math.floor(random(s) * 4), until: s.t + 4 + random(s) * 3 };
  }
  const priceUp = (s) => (1 + 0.02 * s.staff.engineers) * (s.up.software ? 1.08 : 1) * (s.up.keynote ? 1.1 : 1);
  /** Talk someone into something: `n` pitches' worth. With a full desk it talks up what's on it. */
  function pitch(s, n = 1) {
    if (s.over) return;
    if (s.desk.length >= DESK) {
      for (const o of s.desk) if ((o.up ?? 0) < 0.12) { const by = Math.min(0.002 * n, 0.12 - (o.up ?? 0)); o.price *= (1 + (o.up ?? 0) + by) / (1 + (o.up ?? 0)); o.up = (o.up ?? 0) + by; }
      return;
    }
    s.pitch += (n * ease(s)) / pitches(s);
    while (s.pitch >= 1 && s.desk.length < DESK) { s.pitch--; s.made++; s.desk.push(newOffer(s)); }
    s.pitch = Math.min(s.pitch, 1);
  }
  const click = (s) => pitch(s, s.up.demo ? 2 : 1);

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
  function plan(s) {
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
  const orderAll = (s) => plan(s).filter((o) => order(s, o.id, o.n)).length;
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
  /** Get on the phone about an order. It helps, up to a point. */
  const HURRY = 0.14; // of the whole wait, each time; three times is all they'll take
  const canChase = (o) => o.chased < 2.5 * HURRY && o.left > 0;
  function chase(s, id) {
    const o = s.orders.find((x) => x.id === id);
    if (!o || !canChase(o)) return false;
    o.chased += HURRY;
    o.left = Math.max(0, o.left - HURRY * o.total);
    return true;
  }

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
    s.nextEvent = s.t + 6 + random(s) * 6;
    if (!all.length) { s.seen = []; return; }
    const id = all[Math.floor(random(s) * all.length)];
    s.seen.push(id);
    if (s.seen.length > 6) s.seen.shift();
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
        else if (c.served >= 0.995) { c.kept = true; regard(s, Math.min(4, (30 * c.mw) / total)); } else if (c.due <= s.t) { c.kept = false; regard(s, -clamp((60 * c.mw) / total, 3, 12)); say(s, "missed", { name: c.name }); }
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

    pitch(s, s.staff.sales * 0.085 * pitches(s) * dt);
    s.desk = s.desk.filter((o) => o.until > s.t);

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
    s.past.push([+s.cash.toPrecision(5), +s.debt.toPrecision(5), +profit.toPrecision(4), +s.now.live.toPrecision(4)]);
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

  return { PART_IDS, DESK, FIRED, LATE, pitches, priceUp, standing, favor, deal, renameCost, rename, budget, rate, demand, market, found, step, flows, lender, running, uses, have, coming, needed, short, costOf, runOf, waitOf, open, backlog, limit, room, worth, fortune, borrow, repay, canSell, sell, pitch, click, newOffer, sign, pass, most, wise, order, plan, orderAll, ahead, handBack, spareLease, canChase, chase, hireCost, hire, ready, upgrade, happen, answer, pick, closeMonth, date, money, mw, nice, kit };
});
