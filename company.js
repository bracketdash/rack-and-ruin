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
  const { PARTS, OPTIONS, JOBS, SPOT, CUSTOMERS, ERAS, GIANTS, INVESTORS, STAFF, UPGRADES, LENDERS, EVENTS } = C;
  const PART_IDS = Object.keys(PARTS);
  const DESK = 6; // offers that fit on your desk
  const FIRED = 0.2; // with less of the company than this, the board replaces you
  const LATE = 0.15; // what a late contract costs, as a part of its price
  const RAISE = 1.03; // what a renewal pays, against last time, at the very least
  const RENT = 0.25; // office and lawyers, every month
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* ---------- the market ---------- */

  const year = (t) => t / 12;
  /**
   * The going rate for a MW, each month. It only ever climbs, and faster as time goes on: slowly while GPUs can be
   * had, close to the real price by late 2026, and after that it's a guess.
   */
  const rate = (t) => { const y = Math.min(12, year(t)); return 1.2 * (1 + 0.01 * y ** 2.45) * 1.05 ** (year(t) - y); };
  /** What GPUs cost against 2023. Chipmakers charge more when their customers do. */
  const dear = (t) => Math.sqrt(rate(t) / rate(0));
  /**
   * How big a typical offer is, in MW. It doubles in under two years during the first rush, then only every three or
   * so, picking up speed again: that's what makes the way from ten billion to a trillion the longest part.
   */
  const demand = (t) => { const y = Math.min(12, year(t)); const rush = Math.min(2.5, y); const after = y - rush; return 1.4 * 2 ** (0.42 * rush + 0.05 * rush ** 2 + 0.3 * after + 0.03 * after ** 2 + (year(t) - y) * 0.9); };
  /** The same rate the way people quote it: what one GPU rents for, each hour. A megawatt runs about 700. */
  const hourly = (t) => (rate(t) * 1e6) / (700 * 730);
  const era = (t) => ERAS.reduce((n, e, i) => (t >= e.at ? i : n), 0);
  /** How many customers a month come to you without being asked, once there aren't enough GPUs to go around. */
  const pull = (t) => clamp((t - 14) * 0.012, 0, 0.6);
  /** How much there is to lease of anything before it gets expensive. */
  const market = (t) => 18 * demand(t) + 8;

  function random(s) {
    s.seed = (s.seed + 0x6d2b79f5) | 0;
    let x = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  }

  /* ---------- a company ---------- */

  /** `gentle` is for someone new: see "a gentle start". */
  function found(seed = 1, gentle = false) {
    const s = {
      v: 1, rules: 2, seed: seed | 0, t: 0, cash: 16, debt: 0, kit: 0, stake: 0.8, name: "ChipBraid", renames: 0, rep: 50,
      own: Object.fromEntries(Object.keys(OPTIONS).map((id) => [id, 0])), orders: [], desk: [], books: [],
      staff: { sales: 0, crew: 0, engineers: 0 }, up: {}, auto: {},
      ram: 1, ramTo: 1, cuts: null, event: null, nextEvent: 16, seen: [], next: 1,
      soft: gentle ? 1 : 0, used: {},
      month: { in: 0, out: 0 }, past: [], good: 0, goals: {}, rescues: 0, made: 0, deepest: 0, over: false, news: [],
    };
    if (gentle) s.cash = 45;
    wake(s);
    // Someone you know needs a little compute, so there's something to start with.
    s.desk.push({ id: s.next++, name: "Your old roommate", job: "chat", mw: 1, price: 1.4, months: 30, due: 9, deposit: 1 });
    s.now = flows(s);
    return s;
  }

  /** A game from before data centers came with their power, when a MW cost and earned about two thirds as much. */
  function convert(s) {
    const K = 1.55;
    s.rules = 2;
    const { grid = 0, gas = 0, solar = 0, reactor = 0, colo = 0, buyout = 0, campus = 0, ...rest } = s.own;
    // What was your own stays your own, and runs on whichever plants there were.
    let left = buyout + campus;
    const take = (n) => { const m = Math.min(n, left); left -= m; return m; };
    const nuclear = take(reactor);
    const own = take(gas);
    s.own = Object.fromEntries(Object.keys(OPTIONS).map((id) => [id, rest[id] ?? 0]));
    Object.assign(s.own, { colo, reactor: nuclear, gas: own, campus: left });
    s.orders = s.orders.filter((o) => !["grid", "gas", "solar", "reactor"].includes(o.opt));
    for (const o of s.orders) if (o.opt === "buyout") o.opt = "campus";
    if (s.cuts?.part === "power") s.cuts = null;
    s.todo = s.todo?.filter((x) => x.what !== "haggle");
    delete s.up.haggler;
    delete s.auto.haggler;
    for (const k of ["cash", "debt", "kit", "deepest", "rescued"]) if (s[k]) s[k] *= K;
    for (const c of [...s.desk, ...s.books]) { c.price *= K; delete c.first; delete c.usual; delete c.firm; }
    for (const d of s.deals ?? []) { d.pay *= K; delete d.firm; }
    s.past = s.past.map(([cash, debt, profit, live, value]) => [cash * K, debt * K, profit * K, live, value === undefined ? value : value * K]);
    if (s.pub) { s.pub.sales *= K; s.pub.shares *= K; }
    if (s.event?.pay) s.event.pay *= K;
    s.era = era(s.t);
    s.now = flows(s);
  }

  /** Whatever an older saved game is missing. */
  function wake(s) {
    if (!s.rules) convert(s);
    s.deals ??= []; // offers from investors
    if (!s.todo) for (const id in s.staff) s.staff[id] = Math.min(STAFF[id].max, Math.ceil(s.staff[id] / 3)); // they used to be hired one by one
    s.todo ??= []; // what you're doing, and what's next
    if (s.event && !EVENTS[s.event.id]) s.event = null;
    for (const id in UPGRADES) if (UPGRADES[id].auto) s.auto[id] ??= true;
    s.soft ??= 0;
    s.used ??= {};
    s.lead ??= 0; // how close the sales teams are to their next offer
    s.era ??= era(s.t);
    s.asks ??= 0; // how often you've asked lately
    if (s.pub) { goPublic(s); s.pub.sell ??= s.t; s.pub.back ??= s.t; }
    return s;
  }

  /* ---------- a gentle start ----------
     For someone new, `soft` starts at 1: introductory prices, a cheap office, long deadlines, forgiving
     customers, and nobody to borrow from, so there's no debt to be alarmed by. It stays that way until they've
     used every part of the game a few times, or have plainly outgrown it, and then fades to 0 (the usual
     game) over the next year and a half. */
  const LESSONS = { sign: 6, space: 4, gpu: 4, cpu: 4, ram: 4, pitch: 6, hurry: 4, raise: 2, hire: 5 };
  const OUTGROWN = 60; // MW
  const FADE = 24; // months
  let helping = false; // what your people do for you teaches you nothing
  const use = (s, what) => { if (s.soft && !helping) s.used[what] = (s.used[what] ?? 0) + 1; };
  /** The parts of the game they haven't got to know yet. */
  const lessons = (s) => (s.soft === 1 ? Object.keys(LESSONS).filter((id) => (s.used[id] ?? 0) < LESSONS[id] && !(id === "raise" && s.pub)) : []);
  function harden(s, dt) {
    if (!s.soft) return;
    if (s.soft === 1) { if (lessons(s).length && s.best < OUTGROWN) return; say(s, "grown", {}); }
    s.soft = Math.max(0, s.soft - dt / FADE);
  }

  /* What people think of you, from -1 (awful) to 1 (great). At 0 it makes no difference. */
  const standing = (s) => (s.rep - 50) / 50;
  const ease = (s) => 1 + 0.35 * standing(s); // how readily people hear you out
  const favor = (s) => 1 + 0.1 * standing(s); // what they'll pay
  const deal = (s) => 1 - 0.1 * standing(s); // what GPUs, CPUs and RAM cost you
  /** Something good (or bad) for your name. The closer to the end of the scale, the less it moves. */
  function regard(s, n) { if (n < 0) n *= 1 - 0.8 * s.soft; s.rep = clamp(s.rep + n * 2 * (n > 0 ? 1 - s.rep / 100 : s.rep / 100), 0, 100); }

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
    return of.uses[part] * (part === "space" && s.up.liquid ? 0.88 : (part === "cpu" || part === "ram") && s.up.schedule ? 0.88 : 1);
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
    if (o.part === "gpu") cost *= dear(s.t);
    if (o.swings) cost *= s.ram;
    if (o.part === "ram" && s.up.fab) cost = Math.min(cost, o.cost * 0.5);
    if (o.part === "gpu" || o.part === "cpu" || o.part === "ram") cost *= deal(s);
    return cost * (1 - 0.5 * s.soft);
  }
  function runOf(s, id, n = s.own[id]) {
    const o = OPTIONS[id];
    return (o.lease ? o.run * (1 + n / market(s.t)) : o.run) * (o.part === "gpu" ? dear(s.t) : 1) * (1 - 0.45 * s.soft);
  }
  function waitOf(s, id) {
    const o = OPTIONS[id];
    return o.wait * (1 - sooner(s)) * (s.up.prefab && o.wait >= 5 ? 0.67 : 1);
  }
  const open = (s, id) => !OPTIONS[id].needs || !!s.up[OPTIONS[id].needs];

  /* ---------- money ---------- */

  /** What's still to be paid on signed contracts, up to three years ahead. */
  const backlog = (s) => s.books.reduce((n, c) => n + c.mw * c.price * Math.min(36, c.left), 0);
  /** Lenders watch the stock: 0.8 when it's very low, 1.2 when it's very high. */
  const trust = (s) => (s.pub ? clamp(1 + 0.4 * (s.pub.mood - 1), 0.8, 1.2) : 1);
  const credit = (s) => clamp(1.25 - 1.67 * s.soft, 0, 1); // lenders turn up once a gentle start is a quarter over
  const limit = (s) => { const l = lender(s); return (15 + (l.contracts * backlog(s) + l.kit * s.kit) * trust(s)) * credit(s); };
  /** Money you could spend today: cash, and what lenders would still give you. */
  const room = (s) => s.cash + Math.max(0, limit(s) - s.debt);

  /** What's safe to spend: enough stays behind for a few months of bills. */
  const budget = (s) => Math.max(0, room(s) - 4 * Math.max(0, -s.now.profit) - 1.5 * RENT);

  /** What the company would fetch on an ordinary day. */
  function basis(s) {
    const yearly = s.now.sales * 12;
    return Math.max(12, yearly * (3 + 3 * clamp(s.now.margin, 0, 1)) + 0.2 * backlog(s) + (0.4 + 0.6 * s.soft) * s.kit + s.cash - s.debt);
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

  /* ---------- owning ----------
     While it's private, you pitch investors, one at a time. Once it's public there are no more private deals: money
     from owners means issuing new shares, and the price takes a dip. Buying shares back does the opposite. */

  const TABLE = 3; // offers from investors you can hold at once
  const KEEP = 0.25; // you can't sell yourself out of the job
  const SLICES = [0.05, 0.1, 0.2]; // how much of the company you can offer
  /** What a slice is worth to someone putting money in: their cash becomes part of the company they own a slice of. */
  const fair = (s, share) => (share / (1 - share)) * worth(s);
  function newDeal(s, share) {
    const list = INVESTORS[worth(s) >= 1e3 ? 1 : 0].filter((n) => !s.deals.some((d) => d.name === n));
    const going = (0.88 + random(s) * 0.36 - 0.5 * share) * favor(s); // against today's value: big slices go for less
    return { id: s.next++, name: list[Math.floor(random(s) * list.length)], share, pay: +(fair(s, share) * going).toPrecision(2) };
  }
  const canTake = (s, d) => !s.over && !s.pub && s.stake * (1 - d.share) >= KEEP;
  /** Take an investor's money for a slice of the company. */
  function take(s, id) {
    const d = s.deals.find((x) => x.id === id);
    if (!d || !canTake(s, d)) return false;
    s.deals = s.deals.filter((x) => x !== d);
    s.stake *= 1 - d.share;
    s.cash += d.pay;
    say(s, "deal", { name: d.name, share: d.share, n: d.pay });
    return true;
  }
  function decline(s, id) { s.deals = s.deals.filter((d) => d.id !== id); }

  /* Going public happens once. */
  const FLOAT = 0.15; // how much of the company is sold that day
  const PUBLIC = 1e4; // worth this many million, the bankers call
  const canList = (s) => !s.over && !s.pub && basis(s) >= PUBLIC && s.stake * (1 - FLOAT) >= KEEP;
  const listing = (s) => +fair(s, FLOAT).toPrecision(2);
  function list(s) {
    if (!canList(s)) return false;
    const pay = listing(s);
    s.stake *= 1 - FLOAT;
    s.cash += pay;
    // Sold at $20 a share, and up a tenth on the day. New shares and buybacks have to wait a while.
    s.pub = { t: s.t, shares: basis(s) / 20, mood: 1.1, hope: 0.25, sales: s.now.sales, next: s.t + 3, was: 1.1, sell: s.t + SELL_GAP, back: s.t + BACK_GAP };
    goPublic(s);
    s.pub.open = 20;
    s.goals.bell ??= s.t;
    say(s, "listed", { n: pay });
    return true;
  }
  /** Nobody pitches investors for a public company, so what was going on stops. */
  function goPublic(s) { s.deals = []; s.todo = s.todo.filter((x) => x.what !== "raise"); }
  /** What the market thinks of the company, against what it's worth: 1 is fair. */
  function stir(s, by) { if (s.pub) s.pub.mood = clamp(s.pub.mood * by, 0.45, Math.max(2, s.pub.mood)); }
  const share = (s) => worth(s) / s.pub.shares;
  const growth = (s) => s.now.sales / Math.max(1, s.pub.sales) - 1;
  /** Every three months: did sales grow as much as people expected? */
  const SPLIT = 500; // dollars a share
  const HOPE = 0.65; // they expect most of what you've been doing lately
  function results(s) {
    const p = s.pub;
    const grew = growth(s);
    const move = clamp((grew - p.hope) * 0.7, -0.25, 0.25);
    stir(s, 1 + move);
    say(s, "results", { grew, hope: p.hope, move });
    p.hope = clamp(HOPE * (0.5 * (p.hope / HOPE) + 0.5 * grew), 0, 0.5);
    p.sales = s.now.sales;
    // A share that's got too dear for most people is cut into ten. Nobody's any richer.
    let cut = 1;
    while (share(s) >= SPLIT) { p.shares *= 10; cut *= 10; }
    if (cut > 1) p.past = p.past?.map((x) => x / cut);
    if (cut > 1) say(s, "split", { cut });
    p.open = share(s);
    p.next = s.t + 3;
  }
  /** Make the stock's price what it should be after the number of shares, or the cash, has changed. */
  function settle(s, price) { s.pub.mood = clamp((price * s.pub.shares) / basis(s), 0.3, 2.3); }
  /** Issuing new shares: `more` is how many, against those there are. They go for a little under the price, and more
      about means each is worth less. Not twice in half a year. */
  const SELL_GAP = 6;
  const issuing = (s, more) => ({ n: s.pub.shares * more, pay: +(0.96 * more * worth(s)).toPrecision(3), stake: s.stake / (1 + more), dip: 0.02 + 0.3 * more });
  const canIssue = (s, more) => !s.over && !!s.pub && s.t >= s.pub.sell && SLICES.includes(more) && s.stake / (1 + more) >= KEEP;
  function issue(s, more) {
    if (!canIssue(s, more)) return false;
    const x = issuing(s, more);
    const price = share(s);
    s.cash += x.pay;
    s.stake = x.stake;
    s.pub.shares += x.n;
    settle(s, price * (1 - x.dip));
    s.pub.sell = s.t + SELL_GAP;
    use(s, "raise");
    say(s, "issued", { n: x.pay });
    return true;
  }
  /** Buying shares back: fewer of them, so your part grows and each is worth more. It says you think they're cheap,
      and people believe it most when they are. Once a year at most. */
  const BACK_GAP = 12;
  const BACK = 0.05;
  const MOST = 0.8;
  const backCost = (s) => BACK * worth(s);
  const backing = (s) => ({ pay: backCost(s), stake: s.stake / (1 - BACK), lift: clamp(0.18 - 0.1 * s.pub.mood, 0.03, 0.12) });
  const canBuyBack = (s) => !s.over && !!s.pub && s.t >= s.pub.back && s.stake / (1 - BACK) <= MOST && backCost(s) <= room(s);
  function buyBack(s) {
    if (!canBuyBack(s)) return false;
    const x = backing(s);
    const price = share(s);
    spend(s, x.pay);
    s.stake = x.stake;
    s.pub.shares *= 1 - BACK;
    settle(s, price * (1 + x.lift));
    s.pub.back = s.t + BACK_GAP;
    say(s, "bought", { n: x.pay });
    return true;
  }

  /** Who gets served first: late contracts, then the best paid. */
  const queue = (s) => s.books.slice().sort((a, b) => (b.due <= s.t) - (a.due <= s.t) || b.price - a.price);
  /**
   * When each contract that's still being built will be ready, going by what's on order: [{ c, ready, lacks }].
   * `ready` is months from now, or null when something it needs hasn't been ordered, and `lacks` says what.
   */
  function forecast(s) {
    const line = queue(s);
    const out = line.filter((c) => c.served < 0.995).map((c) => ({ c, ready: null, lacks: [] }));
    if (!out.length) return out;
    for (const wait of [...new Set([0, ...s.orders.map((o) => Math.max(0, o.left))])].sort((a, b) => a - b)) {
      const left = Object.fromEntries(PART_IDS.map((p) => [p, have(s, p) + s.orders.reduce((n, o) => n + (OPTIONS[o.opt].part === p && o.left <= wait ? o.n : 0), 0)]));
      for (const c of line) {
        const need = (p) => c.mw * uses(s, p, JOBS[c.job]);
        const f = out.find((x) => x.c === c);
        const lacks = PART_IDS.filter((p) => left[p] < need(p) * 0.995);
        if (f && f.ready === null) { f.lacks = lacks; if (!lacks.length) f.ready = wait; }
        const part = Math.max(0, Math.min(1, ...PART_IDS.map((p) => left[p] / need(p))));
        for (const p of PART_IDS) left[p] -= part * need(p);
      }
    }
    return out;
  }
  /** What everything signed but not running yet will add to a month's sales. */
  const waitingSales = (s) => s.books.reduce((n, c) => n + (1 - c.served) * c.mw * c.price, 0);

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
    for (const c of queue(s)) {
      const n = serve(JOBS[c.job], c.mw);
      c.served = c.mw - n < 1e-6 ? 1 : n / c.mw;
      sales += n * c.price;
      if (c.due <= s.t) fines += (c.mw - n) * c.price * LATE * (1 - s.soft);
    }
    const spare = serve(SPOT, Infinity);
    const spot = spare * SPOT.price * rate(s.t);
    let run = RENT * (1 - s.soft);
    // In a gentle start, what's standing idle costs nothing, so a half-built site can't sink anyone.
    for (const id in OPTIONS) if (s.own[id]) { const p = OPTIONS[id].part; run += s.own[id] * runOf(s, id) * (1 - (s.soft * left[p]) / (all[p] || 1)); }
    for (const id in STAFF) run += s.staff[id] * STAFF[id].wage * (1 - 0.5 * s.soft) * (1 + running0(s) / 60);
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
    const known = CUSTOMERS[job][era(s.t)];
    const names = known.filter((n) => ![...s.desk, ...s.books].some((c) => c.name === n));
    const list = names.length ? names : known;
    const months = [24, 30, 36, 48, 60][Math.floor(random(s) * 5)];
    const good = 1 + 0.4 * standing(s);
    const mw = nice(demand(s.t) * good * 2 ** (random(s) * 3 - 1.4) * (s.up.federal ? 1.4 : 1));
    const deposit = Math.floor(random(s) * 6) + Math.round(3 * s.soft);
    // What's paid up front comes off the months after.
    const price = rate(s.t) * JOBS[job].price * (0.9 + random(s) * 0.26) * (1.06 - months / 600) * favor(s) * priceUp(s) * (1 - deposit / months);
    return { id: s.next++, name: list[Math.floor(random(s) * list.length)], job, mw, price, months, due: 8 + Math.floor(random(s) * 6) + Math.round(3 * s.soft), deposit };
  }
  const priceUp = (s) => (1 + 0.06 * s.staff.engineers) * (s.up.software ? 1.08 : 1) * (s.up.keynote ? 1.1 : 1);
  /** What an offer pays against the going rate, up front money included. */
  const going = (s, o) => o.price / (1 - o.deposit / o.months) / (rate(s.t) * JOBS[o.job].price * priceUp(s));
  /** Someone who's come to you. They pay more, the longer the shortage lasts, and later some of them pay extra for speed. */
  function caller(s) {
    const o = newOffer(s);
    const rich = era(s.t);
    o.came = true;
    o.price *= 1.03 + 0.03 * rich + 0.06 * random(s);
    if (rich >= 2 && random(s) < 0.5) { o.price *= 1.15; o.due = 6; }
    return o;
  }
  /** Someone enormous. */
  function bigOffer(s, job) {
    const mw = nice(Math.max(5 * demand(s.t), 0.1 * needed(s, "space")) * (0.8 + random(s) * 0.5));
    return { id: s.next++, name: GIANTS[Math.floor(random(s) * GIANTS.length)], job, mw, price: rate(s.t) * JOBS[job].price * (1.08 + random(s) * 0.16) * favor(s) * priceUp(s), months: 48, due: 11 + Math.floor(random(s) * 4), deposit: 1 + Math.floor(random(s) * 3), big: true };
  }
  /** A new offer on the desk. Offers wait as long as you like, but when there's no room the oldest makes way. */
  function put(s, o) {
    while (s.desk.length >= DESK) s.desk.shift();
    s.desk.push(o);
    s.made++;
  }

  /* ---------- your time ----------
     You're one person. Pitching, courting investors and hurrying an order each take some of your
     time, one thing at a time, and a few more can wait their turn. */

  const PLANS = 4; // what you're doing, and three more
  const TASKS = { pitch: 1.5, giant: 3, raise: 1.5, hurry: 0.5 }; // months
  const GIANT = 8; // MW you've run before anyone enormous will meet you
  const HURRY = 0.4; // of an order's whole wait
  /** How many months of your time it takes. A good name opens doors. */
  function takes(s, what) {
    const m = TASKS[what];
    if (what === "hurry") return m;
    return (m * (s.up.demo ? 0.67 : 1) * (what === "raise" ? 1 + 0.5 * s.asks : 1)) / ease(s);
  }
  const chance = (s) => 0.6 + 0.3 * standing(s); // that someone enormous says yes
  const canChase = (o) => !o.chased && o.left > 0;
  /** Space on the desk for what another pitch brings, so no offer is lost before it's been answered. */
  const roomy = (s) => s.desk.length + 2 * s.todo.filter((x) => x.what === "pitch").length <= DESK - 2;
  const planned = (s, what, on) => s.todo.some((x) => x.what === what && (on === undefined || x.on === on));
  function canDo(s, what, on) {
    if (s.over || s.todo.length >= PLANS) return false;
    if (what === "pitch") return !!JOBS[on] && roomy(s);
    if (what === "giant") return !!JOBS[on] && (s.best ?? 0) >= GIANT && s.t >= (s.nextBig ?? 0) && !planned(s, "giant");
    if (what === "raise") return !s.pub && SLICES.includes(on) && s.deals.length < TABLE && s.stake * (1 - on) >= KEEP && !planned(s, "raise");
    if (planned(s, what, on)) return false;
    if (what === "hurry") return s.orders.some((o) => o.id === on && canChase(o));
    return false;
  }
  /** Put something on your calendar. `on` is the kind of customer, the slice of the company, or the order it's about. */
  function plan(s, what, on) {
    if (!canDo(s, what, on)) return false;
    const n = takes(s, what);
    if (what !== "giant") use(s, what);
    s.todo.push({ id: s.next++, what, on, left: n, total: n });
    return true;
  }
  const drop = (s, id) => { s.todo = s.todo.filter((x) => x.id !== id); };
  function work(s, dt) {
    // Something that's no longer there to be done frees your time.
    s.todo = s.todo.filter((x) => x.what !== "hurry" || s.orders.some((o) => o.id === x.on));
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
      // Two to choose between. One is whatever's out there.
      put(s, newOffer(s, x.on));
      // The other is a size you could manage, so there's always a way forward.
      const o = newOffer(s, x.on);
      while (o.mw > 1 && afford(s, o).can !== "yes") o.mw = nice(o.mw * 0.6);
      put(s, o);
      say(s, "pitched", {});
    } else if (x.what === "giant") {
      const won = random(s) < chance(s);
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
    }
  }

  function add(s, o) {
    s.books.push({ id: s.next++, name: o.name, job: o.job, mw: o.mw, price: o.price, big: o.big, months: o.months, left: o.months, due: s.t + o.due, served: 0 });
    s.cash += o.deposit * o.mw * o.price;
    s.goals.sign ??= s.t;
    s.now = flows(s);
  }
  /** Take an offer. */
  function sign(s, id) {
    const i = s.desk.findIndex((o) => o.id === id);
    if (i < 0 || s.over) return false;
    add(s, s.desk.splice(i, 1)[0]);
    use(s, "sign");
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
    use(s, OPTIONS[id].part);
    // Two orders placed at about the same time travel together.
    const same = s.orders.find((o) => o.opt === id && !o.chased && o.left > 0.85 * wait);
    if (same) { same.n += n; same.left = wait; same.total = Math.max(same.total, wait); } else s.orders.push({ id: s.next++, opt: id, n, left: wait, total: wait, chased: 0 });
    return true;
  }
  /** What it takes to build everything you've signed, and `extra` as well if there is one: bought, or as cheaply as it can be done today. */
  function building(s, extra) {
    let buy = 0;
    let least = 0;
    for (const part of PART_IDS) {
      const n = Math.max(0, Math.ceil(needed(s, part) + (extra ? extra.mw * uses(s, part, JOBS[extra.job]) : 0) - have(s, part) - coming(s, part) - 1e-6));
      if (!n) continue;
      const costs = Object.keys(OPTIONS).filter((id) => OPTIONS[id].part === part && open(s, id)).map((id) => costOf(s, id));
      buy += n * costOf(s, pick(s, part));
      least += n * Math.min(...costs);
    }
    return { buy, least };
  }
  /** Whether you could pay for an offer today: "yes", "lease" (only by leasing) or "no", and what it adds. */
  function afford(s, o) {
    const now = building(s);
    const then = building(s, o);
    const money = budget(s) + o.deposit * o.mw * o.price;
    return { can: then.buy <= money ? "yes" : then.least <= money ? "lease" : "no", buy: then.buy - now.buy, least: then.least - now.least };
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

  const finds = (s) => s.staff.sales * 0.08 * ease(s); // customers a month, from the sales teams
  const sooner = (s) => 1 - 0.9 ** s.staff.crew; // off every order's wait, from the site crews
  const hireCost = (s, id) => STAFF[id].cost * STAFF[id].grow ** s.staff[id];
  function hire(s, id) {
    if (s.over || s.staff[id] >= STAFF[id].max || hireCost(s, id) > room(s)) return false;
    spend(s, hireCost(s, id));
    s.staff[id]++;
    use(s, "hire");
    s.now = flows(s);
    return true;
  }
  const ready = (s, id) => !s.up[id] && (s.best ?? 0) >= UPGRADES[id].at && !(UPGRADES[id].lender && !credit(s));
  function upgrade(s, id) {
    const u = UPGRADES[id];
    if (!ready(s, id) || s.over || u.cost > room(s)) return false;
    spend(s, u.cost);
    s.up[id] = true;
    use(s, "hire");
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
    s.event = { id, ...EVENTS[id].size(s, kit(s)) };
  }
  /** The quieter choice, for when nobody's choosing. It's always the last. */
  const quiet = (s) => EVENTS[s.event.id].choices.length - 1;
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
    harden(s, dt);

    // RAM drifts toward one price after another, sometimes a silly one. It holds still until you've delivered something.
    s.ram += (s.ramTo - s.ram) * 0.35 * dt;
    if (s.goals.live !== undefined && random(s) < dt / 9) { const x = random(s); s.ramTo = x < 0.3 ? 0.55 + random(s) * 0.25 : x < 0.65 ? 0.8 + random(s) * 0.5 : 1.5 + random(s) * 1.2; }

    for (const o of s.orders) o.left -= dt;
    for (const o of s.orders) if (o.left <= 1e-9) { s.own[o.opt] += o.n; say(s, "arrived", { opt: o.opt, n: o.n }); }
    s.orders = s.orders.filter((o) => o.left > 1e-9);

    // Contracts run only while they're served. A good name brings most of them back, and they pay more than last time.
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
        const was = c.price;
        c.price = Math.max(was * RAISE, rate(s.t) * JOBS[c.job].price * favor(s) * priceUp(s));
        say(s, "renewed", { name: c.name, mw: c.mw, up: c.price / was - 1 });
      } else {
        s.books = s.books.filter((x) => x !== c);
        if (!ended) regard(s, -10);
        say(s, ended ? "ended" : "quit", { name: c.name, mw: c.mw });
      }
    }

    work(s, dt);
    // Sales teams work on their own, and stop when there's plenty to look at.
    if (s.desk.length < DESK - 2) s.lead += finds(s) * dt;
    if (s.lead >= 1) { s.lead = 0; put(s, newOffer(s)); }
    // Later on, people come to you.
    if (s.goals.live !== undefined && s.desk.length < DESK - 2 && random(s) < pull(s.t) * ease(s) * dt) { const o = caller(s); put(s, o); say(s, "came", { name: o.name, mw: o.mw }); }
    if (era(s.t) > (s.era ?? 0)) { s.era = era(s.t); if (s.goals.live !== undefined) say(s, "era", { n: s.era }); }

    s.asks = Math.max(0, s.asks - dt / 4);
    if (s.pub) {
      s.pub.mood += (1 - s.pub.mood) * 0.07 * dt; // it comes back to earth
      if (s.t >= s.pub.next) results(s);
    }

    if (s.cuts && s.cuts.until <= s.t) s.cuts = null;
    if (s.t >= s.nextEvent && s.best > 0 && s.soft < 0.75) {
      if (s.event) answer(s, quiet(s)); // never answered: it goes the quiet way, so the next can be asked
      happen(s);
    }

    helping = true;
    chiefs(s);
    helping = false;

    if (s.cash < 0) borrow(s, -s.cash);
    if (s.cash < -1e-9) rescue(s);
    s.deepest = Math.min(s.deepest, s.cash - s.debt);
    if (Math.floor(s.t + 1e-9) > month) closeMonth(s);
    goals(s);
    return s;
  }

  /** Someone you've hired to do a job for you, unless you've told them not to. */
  const on = (s, id) => !!s.up[id] && s.auto[id] !== false;
  /** The routine runs without you: someone pitches, someone signs and someone orders. */
  const covered = (s) => on(s, "aide") && on(s, "cro") && on(s, "coo");
  /** Whom to pitch: whoever needs most of what you have to spare. */
  function suits(s) {
    const spare = (job) => { const p = PART_IDS.reduce((a, b) => (JOBS[job].uses[b] > JOBS[job].uses[a] ? b : a)); return (have(s, p) + coming(s, p) - needed(s, p)) / Math.max(1, needed(s, p)); };
    const jobs = Object.keys(JOBS);
    const best = jobs.reduce((a, b) => (spare(b) > spare(a) ? b : a));
    return spare(best) > 0.1 ? best : jobs[Math.floor(random(s) * jobs.length)];
  }
  /** Your people do their jobs. */
  function chiefs(s) {
    if (on(s, "president")) {
      if (s.event && !(afforded(s) && answer(s, 0))) answer(s, quiet(s));
      if (s.todo.length < 2 && canDo(s, "giant", "chat")) plan(s, "giant", suits(s));
    }
    if (on(s, "cro")) {
      for (const o of s.desk.slice())
        if ((!o.big || on(s, "president")) && going(s, o) >= 0.95 * favor(s) && afford(s, o).can === "yes") sign(s, o.id);
      // A full desk helps nobody: the worst paid goes, but never one that's yours to decide.
      if (!roomy(s) && !s.todo.length) { const o = s.desk.filter((x) => !x.big || on(s, "president")).sort((a, b) => a.price / JOBS[a.job].price - b.price / JOBS[b.job].price)[0]; if (o) pass(s, o.id); }
    }
    if (on(s, "coo")) {
      // Data centers first, since they take longest, then whatever goes in them.
      for (const part of PART_IDS) {
        const n = short(s, part);
        if (!n) continue;
        const id = pick(s, part);
        order(s, id, Math.min(n, wise(s, id)));
      }
      const due = Math.min(99, ...s.books.filter((c) => c.served < 0.995).map((c) => c.due - s.t));
      for (const o of s.orders) if (canChase(o) && o.left > due) { o.chased = 1; o.left -= HURRY * o.total; } // they make the calls, not you
      for (const id in OPTIONS) if (OPTIONS[id].lease && s.own[id]) { const n = spareLease(s, id); if (n > 0.05 * s.own[id]) handBack(s, id, n); }
    }
    if (on(s, "cfo")) { const keep = 1.5 * (s.now.run + s.now.interest) + 2; if (s.cash > keep && s.debt > 0) repay(s, s.cash - keep); }
    if (on(s, "staff")) {
      for (const id in UPGRADES) if (ready(s, id) && UPGRADES[id].cost < 0.25 * budget(s)) upgrade(s, id);
      for (const id in STAFF) if (hireCost(s, id) < 0.06 * budget(s)) hire(s, id);
    }
    // Your assistant fills your time, but not while there are parts to order: that decision comes first.
    if (on(s, "aide") && !s.todo.length && (on(s, "coo") || !PART_IDS.some((p) => short(s, p)))) plan(s, "pitch", suits(s));
  }
  /** Whether paying for the first answer to what's happened would leave enough for the bills. */
  const afforded = (s) => !s.event.pay || s.event.pay < budget(s) * 0.5;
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
    if (s.soft) {
      // Someone new gets a hand, and keeps their shares.
      const n = +(-s.cash + 6 * Math.max(0, -s.now.profit) + 1).toPrecision(2);
      s.cash = Math.max(0, s.cash + n);
      say(s, "aunt", { n });
      return;
    }
    const need = -s.cash + 8 * Math.max(0, -s.now.profit) + 5;
    const n = Math.max(need, worth(s) * s.stake * 0.3);
    s.stake *= 0.75;
    if (s.pub) s.pub.shares /= 0.75; // theirs are new ones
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
    if (s.pub) s.pub.past = [...(s.pub.past ?? []), +share(s).toPrecision(4)].slice(-60);
    s.month = { in: 0, out: 0 };
  }
  function goals(s) {
    const g = (id, ok) => { if (ok && s.goals[id] === undefined) { s.goals[id] = s.t; say(s, "goal", { id }); } };
    g("live", s.now.live > 0);
    g("deep", s.debt >= 100);
    g("ten", s.now.live >= 10);
    g("plant", s.own.gas + s.own.reactor > 0);
    g("black", s.good >= 6);
    g("hundred", s.now.live >= 100);
    g("hands", covered(s));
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
  /* A name for each thousand times more. The long ones are for companies left running for decades. */
  const SUMS = ["M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  const WATTS = ["MW", "GW", "TW", "PW", "EW", "ZW", "YW", "RW", "QW"];
  function shorten(n, units) {
    let i = 0;
    while (n >= 999.5 && i < units.length - 1) { n /= 1000; i++; }
    return [n, units[i]];
  }
  /** Three figures: $950K, $1.25M, $42.0B, $1.10T. */
  function money(m) {
    const a = Math.abs(m);
    const [x, unit] = a < 0.9995 ? [a * 1e3, "K"] : shorten(a, SUMS);
    const n = unit === "K" ? String(Math.round(x)) : x >= 1000 ? x.toExponential(1).replace("+", "") : x >= 99.95 ? x.toFixed(0) : x >= 9.995 ? x.toFixed(1) : x.toFixed(2);
    return a < 0.0005 ? "$0" : `${m < 0 ? "−" : ""}$${n}${unit}`;
  }
  /** 7.5 MW, 340 MW, 1.25 GW. */
  function mw(n) {
    const [x, unit] = shorten(n, WATTS);
    if (unit !== "MW") return `${+x.toFixed(x >= 99.95 ? 0 : x >= 9.995 ? 1 : 2)} ${unit}`;
    return `${n >= 10 || Number.isInteger(+n.toFixed(1)) ? Math.round(n) : n.toFixed(1)} MW`;
  }

  return { PART_IDS, DESK, FIRED, LATE, priceUp, standing, favor, deal, renameCost, rename, budget, rate, dear, going, demand, market, found, hourly, era, pull, caller, lessons, LESSONS, on, covered, suits, building, afford, credit, roomy, OUTGROWN, step, flows, lender, running, uses, have, coming, needed, short, costOf, runOf, waitOf, open, backlog, limit, room, worth, fortune, wake, trust, basis, TABLE, KEEP, FLOAT, SLICES, TASKS, PLANS, GIANT, takes, chance, canDo, plan, planned, drop, bigOffer, put, canTake, take, decline, canList, listing, list, share, growth, fair, forecast, waitingSales, SELL_GAP, BACK_GAP, issuing, canIssue, issue, backCost, BACK, MOST, backing, canBuyBack, buyBack, borrow, repay, newOffer, sign, pass, most, wise, order, shopping, orderAll, ahead, handBack, spareLease, canChase, finds, sooner, hireCost, hire, ready, upgrade, happen, answer, pick, closeMonth, date, money, mw, nice, kit };
});
