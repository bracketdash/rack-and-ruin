/* Rack and Ruin: the page. The rules are in company.js, and what there is to buy is in catalog.js. */
(function () {
  "use strict";
  const R = Rack;
  const C = RackCatalog;
  const $ = (id) => document.getElementById(id);
  const KEY = "rack-and-ruin";
  const MONTH = 10; // seconds in a month at normal speed
  const { money, mw } = R;

  const saved = Playset.store.read(KEY, {});
  const app = { s: saved.s?.v === 1 ? saved.s : null, speed: [0, 1, 2, 3].includes(saved.speed) ? saved.speed : 1, qty: "need", tab: ["sell", "build", "money", "shares", "grow"].includes(saved.tab) ? saved.tab : "sell", best: saved.best ?? null, told: saved.told ?? 0, won: !!saved.won, tips: saved.tips ?? null, view: saved.view === "net" ? "net" : "worth", job: C.JOBS[saved.job] ? saved.job : "chat", slice: R.SLICES.includes(saved.slice) ? saved.slice : 0.1, set: {} };
  const PREFS = {
    tips: { on: true, name: "Tips", what: "The first time something new turns up" },
    advice: { on: true, name: "What to do next", what: "The line at the top" },
    away: { on: false, name: "Come back paused", what: "When you open the game again" },
    gentle: { on: true, name: "Gentle start", what: "Your next company starts easier. Turns itself off once you know the game" },
  };
  for (const id in PREFS) app.set[id] = typeof saved.set?.[id] === "boolean" ? saved.set[id] : PREFS[id].on;
  if (typeof saved.set?.gentle !== "boolean" && ((saved.best ?? null) !== null || saved.s?.best >= 20)) app.set.gentle = false; // they know the game
  if (app.set.away) app.speed = 0;
  const save = () => Playset.store.write(KEY, app);

  /* ---------- drawing without rebuilding ----------
     The page changes ten times a second, so nothing is thrown away while someone may be about to tap it:
     each element is made once, and only what differs is written. */
  function set(el, text) { if (el.textContent !== text) el.textContent = text; }
  function off(el, is) { if (el.disabled !== is) el.disabled = is; }
  function hide(el, is) { if (el.hidden !== is) el.hidden = is; }
  function cls(el, name, is) { if (el.classList.contains(name) !== !!is) el.classList.toggle(name, !!is); }
  function make(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; }
  /** Keep a list of elements in step with a list of things, matched by id. */
  function sync(box, items, build, update) {
    const old = new Map([...box.children].map((el) => [el.dataset.id, el]));
    items.forEach((item, i) => {
      const id = String(item.id);
      let el = old.get(id);
      if (el) old.delete(id);
      else { el = build(item); el.dataset.id = id; }
      if (box.children[i] !== el) {
        if (el.contains(document.activeElement)) { while (box.children[i] !== el) box.children[i].remove(); } else box.insertBefore(el, box.children[i] ?? null);
      }
      update(el, item);
    });
    for (const el of old.values()) {
      if (el.contains(document.activeElement)) refocus(box);
      el.remove();
    }
  }
  const refocus = (box) => box.closest("section").querySelector("h2").focus({ preventScroll: true });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const months = (n) => (n < 0.25 ? "a week" : n < 0.95 ? `${Math.max(2, Math.ceil(n * 4.3))} weeks` : n < 1.95 ? "1 month" : `${Math.round(n)} months`);
  const width = (el, share) => { const w = `${(Math.max(0, Math.min(1, share || 0)) * 100).toFixed(1)}%`; if (el.style.width !== w) el.style.width = w; };
  const years = (n) => `${Math.floor(n / 12)}${n % 12 ? "½" : ""} years`;
  const S = () => app.s;

  /* ---------- pictures ---------- */
  const ICON = {
    space: '<path d="M3 21V8l9-5 9 5v13z" /><path d="M7 12h10M7 16h10" />',
    gpu: '<rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="8.5" cy="12" r="3" /><circle cx="16" cy="12" r="3" /><path d="M5 18v3M10 18v3" />',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="1.5" /><rect x="10" y="10" width="4" height="4" /><path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5" />',
    ram: '<path d="M2 7h20v9H2z" /><path d="M6 10v3M10 10v3M14 10v3M18 10v3M4 16v3M8 16v3M12 16v3M16 16v3M20 16v3" />',
  };
  const icon = (id) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[id]}</svg>`;

  /* ---------- selling ---------- */

  const moved = (n) => (Math.abs(n) < 0.005 ? "flat" : `${n < 0 ? "down" : "up"} ${pct(n)}`);
  const odds = (s) => `${Math.round(R.chance(s) * 100)}%`;
  /** This many months after the first delivery. New things turn up a few at a time. */
  const later = (s, n) => s.goals.live !== undefined && s.t >= s.goals.live + n;
  const full = (s) => (s.todo.length >= R.PLANS ? "Your list is full" : undefined);
  const EXTRA = { training: "gpu", chat: "ram", agents: "cpu" };
  function offerCard(o) {
    const part = EXTRA[o.job];
    return make(`<article class="offer"><div class="who"><b></b><span class="job">${icon(part)}Extra ${C.PARTS[part].short}</span></div><p class="pay"><span></span><span class="price"></span></p><p class="terms"></p><div class="deal"><span>Pays</span><div class="hbar"><i class="k-in"></i></div><b></b><span>To build</span><div class="hbar"><i class="k-owe"></i></div><b></b></div><p class="needs"></p><div class="ps-row"><button type="button" class="ps-btn--primary ps-btn--sm" data-do="sign"></button><button type="button" class="ps-btn--quiet ps-btn--sm" data-do="pass">Pass</button></div></article>`);
  }
  function renderSell() {
    const s = S();
    const part = EXTRA[app.job];
    const spare = R.have(s, part) + R.coming(s, part) - R.needed(s, part);
    set($("job-what"), `They need extra ${C.PARTS[part].short}.${spare >= 1 ? ` You have ${mw(Math.floor(spare))} to spare.` : ""}`);
    set($("pitch-what"), full(s) ?? (!R.roomy(s) ? (s.desk.length > 2 ? "Answer some offers first" : "Offers are on the way") : undefined) ?? `${months(R.takes(s, "pitch"))} of your time`);
    off($("pitch"), !R.canDo(s, "pitch", app.job));
    hide($("giant"), (s.best ?? 0) < R.GIANT);
    set($("giant-what"), R.planned(s, "giant") ? "On your list" : s.t < (s.nextBig ?? 0) ? `Nobody’s taking calls for ${months(s.nextBig - s.t)}` : full(s) ?? `${months(R.takes(s, "giant"))}, ${odds(s)} chance`);
    off($("giant"), !R.canDo(s, "giant", app.job));
    hide($("desk-h"), !s.desk.length);
    sync($("desk"), s.desk, offerCard, (el, o) => {
      const going = R.going(s, o);
      set(el.querySelector("b"), o.name);
      cls(el, "is-big", o.big);
      cls(el, "is-caller", o.came);
      set(el.querySelector(".pay > span"), `${mw(o.mw)} for ${money(o.mw * o.price)} a month`);
      set(el.querySelector(".terms"), `${o.came ? (o.due <= 6 ? "They came to you, in a hurry. " : "They came to you. ") : ""}For ${years(o.months)}. Build it within ${o.due} months.`);
      const a = R.afford(s, o);
      const cost = el.querySelector(".needs");
      set(cost, a.buy < 0.05 ? "You already have what it takes." : { yes: "You can afford it.", lease: "You’d have to lease some of it.", no: "That’s more than you have." }[a.can]);
      const all = o.mw * o.price * (o.months + o.deposit);
      const [pays, costs] = el.querySelectorAll(".deal i");
      const [n1, n2] = el.querySelectorAll(".deal > b");
      const wide = Math.max(all, a.buy);
      width(pays, all / wide);
      width(costs, a.buy / wide);
      set(n1, money(all));
      set(n2, a.buy < 0.05 ? "$0" : money(a.buy));
      cls(cost, "is-good", a.can === "yes");
      cls(cost, "is-poor", a.can === "no");
      const p = el.querySelector(".price");
      set(p, going > 1.12 ? "Pays well" : going < 0.95 ? "Pays little" : "");
      cls(p, "is-good", going > 1.12);
      cls(p, "is-poor", going < 0.95);
      const b = el.querySelector("[data-do=sign]");
      set(b, o.deposit ? `Sign, get ${money(o.deposit * o.mw * o.price)}` : "Sign");
      if (!el.dataset.named) { el.dataset.named = 1; el.querySelector("[data-do=pass]").setAttribute("aria-label", `Pass on ${o.name}`); }
    });
    const row = () => make('<div class="book"><b></b><span class="amount"></span><i class="track"><i></i></i></div>');
    const on = s.books.filter((c) => c.served >= 0.995).sort((x, y) => x.left - y.left);
    hide($("running"), !on.length);
    set($("running-n"), `${on.length} running, ${mw(on.reduce((n, c) => n + c.mw, 0))}`);
    if ($("running").open) sync($("books"), on.slice(0, 40), row, (el, c) => {
      set(el.querySelector("b"), c.name);
      set(el.querySelector(".amount"), `${mw(c.mw)}, ${months(c.left)} left`);
      cls(el, "is-on", true);
      el.querySelector(".track > i").style.transform = `scaleX(${c.left / c.months})`;
    });
  }
  Playset.choice($("job"), { label: "Who to pitch", value: app.job, options: [{ id: "chat", name: "Chatbots" }, { id: "agents", name: "Agents" }, { id: "training", name: "Training" }], onPick: (id) => { app.job = id; save(); render(); } });
  Playset.choice($("slice"), { label: "How much of the company to offer", value: app.slice, options: R.SLICES.map((n) => ({ id: n, name: `${n * 100}%` })), onPick: (id) => { app.slice = id; save(); render(); } });
  $("pitch").addEventListener("click", () => { R.plan(S(), "pitch", app.job); render(); });
  $("giant").addEventListener("click", () => { R.plan(S(), "giant", app.job); render(); });
  $("woo").addEventListener("click", () => { if (S().pub) R.issue(S(), app.slice); else R.plan(S(), "raise", app.slice); render(); });

  /* What you're doing, and what's next. */
  const MAKERS = { chat: "chatbot makers", agents: "agent makers", training: "AI labs" };
  function doing(s, x) {
    if (x.what === "pitch") return `Pitching ${MAKERS[x.on]}`;
    if (x.what === "giant") return "Chasing someone enormous";
    if (x.what === "raise") return "Pitching investors";
    const o = s.orders.find((y) => y.id === x.on);
    return o ? `Hurrying ${C.PARTS[C.OPTIONS[o.opt].part].short}` : "Hurrying an order";
  }
  function renderTime() {
    const s = S();
    hide($("time"), s.over);
    hide($("free"), s.todo.length > 0);
    sync($("todos"), s.todo, () => make('<li><span class="what"></span><span class="left"></span><button type="button" aria-label="">×</button><i class="track"><i></i></i></li>'), (el, x) => {
      const now = x === s.todo[0];
      cls(el, "is-now", now);
      const what = doing(s, x);
      set(el.querySelector(".what"), what);
      set(el.querySelector(".left"), now ? months(x.left) : "");
      const b = el.querySelector("button");
      if (b.dataset.for !== what) { b.dataset.for = what; b.setAttribute("aria-label", `Cancel: ${what}`); }
      el.querySelector(".track > i").style.transform = `scaleX(${1 - x.left / x.total})`;
    });
  }
  $("todos").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { R.drop(S(), +b.closest("li").dataset.id); render(); } });

  /* What GPUs rent for, so far: the climb that makes holding on pay. */
  let priced = "";
  function renderMarket() {
    const s = S();
    hide($("market"), !later(s, 1));
    const now = R.hourly(s.t);
    const key = `${s.past.length} ${now.toFixed(2)} ${s.up.volume}`;
    if ($("market").hidden || key === priced) return;
    priced = key;
    const span = Math.max(12, s.t);
    const was = Array.from({ length: 41 }, (_, i) => R.hourly((s.t * i) / 40));
    const low = Math.min(...was);
    const y = (v) => 36 - ((v - low) / Math.max(0.6, Math.max(...was) - low)) * 32;
    $("market-line").setAttribute("d", was.map((v, i) => `${i ? "L" : "M"}${(((s.t * i) / 40 / span) * 298 + 1).toFixed(1)} ${y(v).toFixed(1)}`).join(""));
    set($("market-now"), `$${now.toFixed(2)} an hour`);
    const up = now / R.hourly(Math.max(0, s.t - 12)) - 1;
    set($("market-what"), `${up > 0.005 ? `Up ${pct(up)} in a year. ` : ""}${C.ERAS[R.era(s.t)].news ?? "Hardly anyone’s heard of you yet."}`);
  }

  /* Your name, good or bad. */
  const WORDS = ["Awful", "Poor", "Fair", "Good", "Great"];
  function renderRep() {
    const s = S();
    const k = R.standing(s);
    const pay = Math.round(Math.abs(R.favor(s) - 1) * 100);
    const word = WORDS[s.rep < 20 ? 0 : s.rep < 40 ? 1 : s.rep <= 60 ? 2 : s.rep <= 80 ? 3 : 4];
    set($("rep-word"), word);
    hide($("rep"), !later(s, 10) && !(s.stage >= 4 && s.rep < 40));
    cls($("rep"), "is-good", s.rep > 60);
    cls($("rep"), "is-poor", s.rep < 40);
    // The bar grows from the middle: right for good, left for bad.
    const bar = $("rep-scale").firstChild;
    bar.style.left = `${k < 0 ? s.rep : 50}%`;
    bar.style.width = `${Math.abs(k) * 50}%`;
    set($("rep-what"), pay < 2 ? "Deliver on time to build a good one." : k > 0 ? `Offers come sooner and pay ${pay}% more. Chips cost ${pay}% less.` : `Offers take longer and pay ${pay}% less. Chips cost ${pay}% more.`);
    hide($("rename-open"), s.over || s.rep >= 40);
  }
  $("desk").addEventListener("click", (e) => {
    const b = e.target.closest("[data-do]");
    if (!b) return;
    const id = +b.closest(".offer").dataset.id;
    const first = S().goals.sign === undefined;
    if (b.dataset.do === "sign") { if (R.sign(S(), id) && first) go("build"); }
    else R.pass(S(), id);
    render();
  });

  /* ---------- building ---------- */

  /** A handy amount to order for a company this big. */
  const size = (s) => 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, s.best ?? 1))) - 1);
  Playset.choice($("qty"), { label: "How much to order", value: app.qty, options: [{ id: "need", name: "Need" }, { id: "ahead", name: "Ahead" }], onPick: (id) => { app.qty = id; render(); } });
  for (const part of R.PART_IDS) {
    const row = make(`<article class="part" data-part="${part}">
      <div class="head">${icon(part)}<h3>${C.PARTS[part].name}</h3><span class="mood"></span><b class="flag"></b></div>
      <div class="gauge"><div class="level"><div class="bar"><i class="got"></i><i class="soon"></i><i class="mark"></i></div><span class="count"></span></div>
      <button type="button" class="ps-btn--sm hurry" hidden></button>
      <button type="button" class="ps-btn--sm back" hidden></button></div>
      <div class="ways">${Object.keys(C.OPTIONS).filter((id) => C.OPTIONS[id].part === part).map((id) => `<button type="button" class="way" data-opt="${id}"><span class="l1"><b>${C.OPTIONS[id].verb}</b><span class="c1"></span></span><span class="c2"></span></button>`).join("")}</div>
    </article>`);
    $("parts").append(row);
  }
  /** How many MW a tap on this would order. */
  function amount(s, id) {
    const n = app.qty === "ahead" ? R.ahead(s, id) : R.short(s, C.OPTIONS[id].part);
    return Math.max(1, Math.min(n || size(s), R.wise(s, id))); // with nothing short, it's a bit extra
  }
  function renderBuild() {
    const s = S();
    const slow = s.stage < 3 || R.on(s, "coo") ? null : s.orders.filter((o) => R.canChase(o) && o.left > 0.7).sort((x, y) => y.left - x.left)[0];
    for (const row of $("parts").children) {
      const part = row.dataset.part;
      const need = R.needed(s, part);
      const have = R.have(s, part);
      const soon = R.coming(s, part);
      const short = R.short(s, part);
      const top = Math.max(need, have + soon, 1) * 1.04;
      row.querySelector(".got").style.width = `${(have / top) * 100}%`;
      row.querySelector(".soon").style.width = `${(soon / top) * 100}%`;
      const mark = row.querySelector(".mark");
      hide(mark, !need);
      mark.style.left = `${(need / top) * 100}%`;
      set(row.querySelector(".count"), !short && need > have + 1e-6 ? `Here in ${months(Math.max(0, ...s.orders.filter((o) => C.OPTIONS[o.opt].part === part).map((o) => o.left)))}` : need ? `${mw(have)} of ${mw(need)}` : have ? mw(have) : "");
      set(row.querySelector(".flag"), short ? `Need ${mw(short)}` : "");
      hide(row.querySelector(".level"), !need && !have && !soon);
      cls(row, "is-short", short > 0);
      if (part === "ram") {
        const m = row.querySelector(".mood");
        set(m, s.ram < 0.8 ? "Cheap right now" : s.ram > 1.35 ? "Expensive right now" : "");
        cls(m, "is-good", s.ram < 0.8);
        cls(m, "is-poor", s.ram > 1.35);
      }
      for (const b of row.querySelectorAll(".way")) {
        const id = b.dataset.opt;
        hide(b, !R.open(s, id));
        if (b.hidden) continue;
        const n = amount(s, id);
        const show = n || 1;
        const wait = R.waitOf(s, id);
        set(b.querySelector(".c1"), `${mw(show)}, ${money(show * R.costOf(s, id))}`);
        set(b.querySelector(".c2"), `+${money(show * R.runOf(s, id, s.own[id] + show))}/mo, in ${months(wait)}`);
        off(b, s.over || !n || n > R.wise(s, id));
      }
      // Only the slowest order, since that's the one holding things up.
      const hurry = row.querySelector(".hurry");
      const mine = slow && C.OPTIONS[slow.opt].part === part;
      hide(hurry, !mine);
      if (mine) {
        const on = R.planned(s, "hurry", slow.id);
        set(hurry, on ? "Hurrying is on your list" : `Hurry this ${mw(slow.n)}`);
        off(hurry, !R.canDo(s, "hurry", slow.id));
        hurry.dataset.order = slow.id;
      }
      const lease = leaseOf(part);
      const n = lease ? R.spareLease(s, lease) : 0;
      const back = row.querySelector(".back");
      hide(back, !n);
      if (n) set(back, `End ${mw(n)} of leases, save ${money(n * R.runOf(s, lease))} a month`);
    }
    hide($("all"), !s.up.buyer);
    if (s.up.buyer) {
      const plan = R.shopping(s);
      const lack = R.PART_IDS.some((p) => R.short(s, p));
      hide($("all"), !plan.length && !lack);
      set($("all-what"), plan.length ? money(plan.reduce((n, o) => n + o.cost, 0)) : lack ? "Not enough to spend" : "Nothing needed");
      off($("all"), s.over || !plan.length);
    }
    hide($("qty"), (s.best ?? 0) < 5);
    set($("qty-what"), app.qty === "ahead" ? "Extra of your own, for contracts to come and to replace leases." : "");
  }
  const leaseOf = (part) => Object.keys(C.OPTIONS).find((id) => C.OPTIONS[id].part === part && C.OPTIONS[id].lease);
  let bought = 0;
  $("parts").addEventListener("click", (e) => {
    const s = S();
    const way = e.target.closest(".way");
    const back = e.target.closest(".back");
    const hurry = e.target.closest(".hurry");
    if (way) {
      // A double tap shouldn't buy twice.
      if (performance.now() - bought < 300) return;
      bought = performance.now();
      const n = amount(s, way.dataset.opt);
      const part = C.OPTIONS[way.dataset.opt].part;
      if (R.order(s, way.dataset.opt, n)) say(`Ordered ${mw(n)} of ${C.PARTS[C.OPTIONS[way.dataset.opt].part].short}.`);
      render();
      return;
    }
    if (hurry) {
      R.plan(s, "hurry", +hurry.dataset.order);
    } else if (back) {
      const id = leaseOf(back.closest(".part").dataset.part);
      R.handBack(s, id, R.spareLease(s, id));
    } else return;
    render();
  });
  $("all").addEventListener("click", () => { if (R.orderAll(S())) say("Ordered everything you can."); render(); });
  /* ---------- money ---------- */

  /** On a wide screen the company's own panel is always there, beside whichever other one is open. */
  const wide = matchMedia("(min-width: 1160px)");
  const inView = (tab) => tab === app.tab || (tab === "money" && wide.matches && S()?.stage >= 1);
  wide.addEventListener("change", () => { if (S()) render(); });

  function renderMoney() {
    const s = S();
    renderFlow(s);
    renderDebts(s);
    renderWhen(s);
    renderOwners();
  }
  const key = (kind, name, n) => `<li><i class="${kind}"></i>${name} <b>${money(n)}</b></li>`;
  /** A month's money: what comes in, over what goes out, to the same scale. What's signed but not running yet is striped. */
  function renderFlow(s) {
    const f = s.now;
    const soon = R.waitingSales(s);
    const out = f.run + f.interest + f.fines;
    const top = Math.max(f.sales + soon, out, 0.01);
    hide($("flow"), s.stage < 3);
    set($("flow-net"), `${f.profit >= 0 ? "You make" : "You lose"} ${money(Math.abs(f.profit))}`);
    cls($("flow-net"), "is-good", f.profit > 0);
    const [a, b] = $("flow-in").children;
    width(a, f.sales / top);
    width(b, soon / top);
    [f.run, f.interest, f.fines].forEach((n, i) => { const el = $("flow-out").children[i]; hide(el, n <= 0); width(el, n / top); });
    const html = key("k-in", "Customers pay", f.sales) + (soon > 0.005 ? key("k-soon", "Signed, not running yet", soon) : "") + key("k-run", "Running costs", f.run) + (f.interest > 0 ? key("k-owe", "Interest", f.interest) : "") + (f.fines > 0 ? key("k-late", "Late fees", f.fines) : "");
    if ($("flow-keys").dataset.html !== html) { $("flow-keys").dataset.html = html; $("flow-keys").innerHTML = html; }
  }
  const times = (x) => (x >= 10 ? Math.round(x) : x.toFixed(1));
  /** What's owed, and what it's owed against, all to one scale. The line down through them is the debt. */
  function renderDebts(s) {
    hide($("debts"), s.stage < 3);
    const cap = R.limit(s);
    const used = cap > 0 ? s.debt / cap : 0;
    const owes = s.debt > 0.05;
    set($("debt-name"), owes ? "Debt, against what you have" : "What you have");
    set($("debt-word"), !owes ? "No debt" : used < 0.6 ? "Comfortable" : used < 0.85 ? "Heavy" : "▲ Stretched");
    cls($("debt-word"), "is-good", used < 0.6);
    cls($("debt-word"), "is-poor", owes && used >= 0.85);
    const rows = [
      { id: "debt", name: "Debt", n: s.debt, more: cap - s.debt, say: `${Math.round(used * 100)}% of what lenders allow` },
      { id: "sales", name: "Sales in a year", n: s.now.sales * 12, say: "" },
      { id: "signed", name: "Signed, still to be paid", n: R.backlog(s), say: "" },
      { id: "worth", name: s.pub ? "Market cap" : "Company value", n: R.worth(s), say: "" },
    ].filter((x) => x.id !== "debt" || owes);
    const top = Math.max(...rows.map((x) => x.n), owes ? cap : 0, 0.01);
    for (const x of rows) if (owes && x.id !== "debt" && x.n > 0) x.say = s.debt >= x.n * 1.05 ? `debt is ${times(s.debt / x.n)}× this` : `debt is ${Math.max(1, Math.round((s.debt / x.n) * 100))}% of this`;
    sync($("against"), rows, () => make('<div class="row"><span class="n"></span><span class="say"></span><b></b><div class="hbar"><i></i><i class="k-room"></i></div></div>'), (el, x) => {
      set(el.querySelector(".n"), x.name);
      set(el.querySelector(".say"), x.say);
      set(el.querySelector("b"), money(x.n));
      const [a, b] = el.querySelectorAll("i");
      a.className = x.id === "debt" ? "k-owe" : "k-in";
      width(a, x.n / top);
      width(b, Math.max(0, x.more ?? 0) / top);
    });
    cls($("against"), "owes", owes);
    $("against").style.setProperty("--debt", `${((s.debt / top) * 100).toFixed(1)}%`);
    hide($("terms"), !owes);
    hide($("repay"), !owes);
    const r = Math.min(s.debt, Math.max(0, s.cash));
    set($("repay"), r > 0.05 ? `Pay back ${money(r)} of debt` : "Pay back debt");
    off($("repay"), s.over || r <= 0.05);
    set($("terms"), `You borrow as you spend, at ${+(R.lender(s).rate * 100).toFixed(1)}% a year.`);
  }

  /**
   * What's coming, on one line of time. An order starts where it was placed, is solid up to now and striped to the
   * day it arrives. A promise runs from now to when it'll be ready, with a flag on the day it's due.
   */
  const ROWS = 5;
  const brief = (n) => (n < 0.95 ? `${Math.max(1, Math.min(4, Math.ceil(n * 4.3)))} wk` : n < 1.95 ? "1 mo" : `${Math.round(n)} mo`);
  function renderWhen(s) {
    const builds = [];
    for (const o of s.orders.slice().sort((a, b) => a.left - b.left)) {
      const last = builds.find((x) => x.opt === o.opt && o.left - x.left < 1); // the same thing, much the same day
      if (last) { last.n += o.n; last.left = o.left; last.total = Math.max(last.total, o.total); } else builds.push({ id: o.id, opt: o.opt, n: o.n, left: o.left, total: o.total });
    }
    const late = (x) => x.ready === null || x.ready > Math.max(0, x.c.due - s.t) + 0.05;
    const dues = R.forecast(s).map((x) => ({ ...x, id: x.c.id, wait: x.c.due - s.t })).sort((a, b) => late(b) - late(a) || a.wait - b.wait);
    hide($("when"), !builds.length && !dues.length);
    if ($("when").hidden) return;
    const one = builds.slice(0, ROWS);
    const two = dues.slice(0, ROWS);
    const ahead = Math.min(36, Math.max(3, ...one.map((x) => x.left), ...two.map((x) => Math.max(x.wait, x.ready ?? 0)))) * 1.04;
    const past = Math.min(ahead * 0.5, Math.max(0, ...one.map((x) => x.total - x.left), ...two.map((x) => -x.wait)));
    const at = (t) => (Math.max(0, Math.min(1, (t + past) / (ahead + past))) * 100).toFixed(1);
    $("gantt").style.setProperty("--now", at(0) / 100);
    set($("when-end"), `to ${R.date(s.t + ahead)}`);
    const step = ahead > 20 ? 12 : ahead > 9 ? 6 : ahead > 4 ? 3 : 2;
    const marks = [];
    for (let m = step; m < ahead - step * 0.3; m += step) marks.push(`<i style="left:${at(m)}%"><b>${m} mo</b></i>`);
    if ($("ticks").dataset.html !== marks.join("")) { $("ticks").dataset.html = marks.join(""); $("ticks").innerHTML = marks.join(""); }
    const span = (el, a, b) => { el.style.left = `${at(a)}%`; el.style.width = `${Math.max(0, at(b) - at(a)).toFixed(1)}%`; };
    hide($("g-build-h"), !one.length);
    sync($("g-build"), one, () => make('<div class="g"><span class="n"></span><div class="lane"><i class="k-in"></i><i class="k-soon"></i></div><b></b></div>'), (el, x) => {
      set(el.querySelector(".n"), C.PARTS[C.OPTIONS[x.opt].part].name);
      const [done, rest] = el.querySelectorAll("i");
      span(done, x.left - x.total, 0);
      span(rest, 0, x.left);
      set(el.querySelector("b"), `${mw(x.n)}, ${brief(x.left)}`);
      el.title = `${Math.round((1 - x.left / x.total) * 100)}% done. Here in ${R.date(s.t + x.left)}.`;
    });
    hide($("g-due-h"), !two.length);
    sync($("g-due"), two, () => make('<div class="g"><span class="n"></span><div class="lane"><i></i><em></em></div><b></b></div>'), (el, x) => {
      const bad = late(x);
      set(el.querySelector(".n"), x.c.name);
      const bar = el.querySelector("i");
      bar.className = bad ? "k-late" : "k-soon";
      span(bar, 0, x.ready ?? 0);
      el.querySelector("em").style.left = `${at(x.wait)}%`;
      const over = x.ready === null ? 0 : x.ready - Math.max(0, x.wait);
      set(el.querySelector("b"), x.ready === null ? `Order ${C.PARTS[x.lacks[0]].short}` : x.wait <= 0 ? `▲ Late, ${brief(x.ready)}` : bad ? `▲ ${brief(over)} late` : "On time");
      cls(el, "is-late", bad);
      el.title = `${mw(x.c.mw)}, due ${R.date(Math.max(0, x.c.due))}.`;
    });
    const rest = [builds.length > ROWS ? `${builds.length - ROWS} more on order` : "", dues.length > ROWS ? `${dues.length - ROWS} more promised` : ""].filter(Boolean).join(", ");
    set($("when-more"), rest ? `And ${rest}.` : "");
    hide($("when-more"), !rest);
  }
  $("repay").addEventListener("click", () => { R.repay(S(), S().cash); render(); });

  /* ---------- owners ---------- */

  const pct = (n) => `${Math.round(Math.abs(n) * 100)}%`;
  function renderOwners() {
    const s = S();
    // Investors turn up once you've had time to need them.
    if (!s.met && s.stage >= 3 && (s.t >= s.goals.live + 7 || low(s))) s.met = true;
    $("game").dataset.met = !!s.met;
    // The chart of what you owe comes with the first debt.
    if (s.debt > 0) s.owed = true;
    hide($("view"), !s.owed);
    set($("own-name"), `You own ${Math.round(s.stake * 100)}%`);
    width($("own").children[0], s.stake);
    width($("own").children[1], 1 - s.stake);
    const p = s.pub;
    const few = "You’d own too little to stay in charge";
    const x = p && R.issuing(s, app.slice);
    const some = p ? (s.t < p.sell ? `Not again for ${months(p.sell - s.t)}` : x.stake < R.KEEP ? few : `${money(x.pay)}. You’d own ${Math.round(x.stake * 100)}%, and the price would dip ${pct(x.dip)}.`) : R.planned(s, "raise") ? "On your list" : s.deals.length >= R.TABLE ? "Answer the ones you have first" : s.stake * (1 - app.slice) < R.KEEP ? few : full(s) ?? `${months(R.takes(s, "raise"))}, for about ${money(R.fair(s, app.slice))}`;
    set($("woo-name"), p ? "Issue new shares" : "Pitch investors");
    set($("owners-name"), p ? "Raise money" : "Investors");
    $("game").dataset.pub = !!p;
    set($("woo-what"), some);
    off($("woo"), !(p ? R.canIssue(s, app.slice) : R.canDo(s, "raise", app.slice)));
    sync($("deals"), s.deals, () => make('<article class="offer"><div class="who"><b></b></div><p class="pay"><span></span><span class="price"></span></p><p class="terms"></p><div class="ps-row"><button type="button" class="ps-btn--primary ps-btn--sm" data-do="take">Take it</button><button type="button" class="ps-btn--quiet ps-btn--sm" data-do="no">Pass</button></div></article>'), (el, d) => {
      const can = R.canTake(s, d);
      const now = d.pay / R.fair(s, d.share); // against what that slice is worth today
      set(el.querySelector("b"), d.name);
      set(el.querySelector(".pay > span"), `${money(d.pay)} for ${pct(d.share)}`);
      set(el.querySelector(".terms"), can ? `Values the company at ${money(d.pay / d.share)}. You’d own ${Math.round(s.stake * (1 - d.share) * 100)}%.` : `${few}.`);
      off(el.querySelector("[data-do=take]"), !can);
      const p = el.querySelector(".price");
      set(p, now > 1.08 ? "Pays well" : now < 0.92 ? "Pays little" : "");
      cls(p, "is-good", now > 1.08);
      cls(p, "is-poor", now < 0.92);
      if (!el.dataset.named) { el.dataset.named = 1; el.querySelector("[data-do=take]").setAttribute("aria-label", `Take it, from ${d.name}`); el.querySelector("[data-do=no]").setAttribute("aria-label", `Pass on ${d.name}`); }
    });
    sync($("bankers"), R.canList(s) ? [{ id: "float" }] : [], () => make('<article class="offer is-big"><div class="who"><b>Go public</b></div><p class="pay"></p><p class="terms">It only happens once. Wait, and it may be more.</p><div class="ps-row"><button type="button" class="ps-btn--primary ps-btn--sm">Hear the bankers out</button></div></article>'), (el) => set(el.querySelector(".pay"), `${money(R.listing(s))} for ${pct(R.FLOAT)}`));
    hide($("stock"), !p);
    if (!p) return;
    const price = R.share(s);
    const since = price / p.open - 1;
    const k = p.mood - 1;
    set($("stock-price"), `$${price >= 1000 ? Math.round(price).toLocaleString("en-US") : price.toFixed(2)} ${since >= 0.005 ? "▲" : since <= -0.005 ? "▼" : ""} ${pct(since)}`);
    cls($("stock-price"), "is-good", since >= 0.005); // the price goes by its own arrow, the bar by whether it's high or low
    cls($("stock-price"), "is-poor", since <= -0.005);
    cls($("stock"), "is-good", k > 0.1);
    cls($("stock"), "is-poor", k < -0.1);
    const was = [...(p.past ?? []), price];
    const [least, most] = [Math.min(...was), Math.max(...was)];
    document.querySelector(".spark").toggleAttribute("hidden", was.length < 3); // an SVG has no .hidden of its own
    $("stock-line").setAttribute("d", was.map((v, i) => `${i ? "L" : "M"}${((i / Math.max(1, was.length - 1)) * 296 + 2).toFixed(1)} ${(46 - ((v - least) / Math.max(least * 0.1, most - least)) * 42).toFixed(1)}`).join(""));
    const bar = $("stock-scale").firstChild;
    const w = Math.min(1, Math.abs(k) / (k > 0 ? 1 : 0.55)) * 50;
    bar.style.left = `${k < 0 ? 50 - w : 50}%`;
    bar.style.width = `${w}%`;
    const more = R.trust(s) - 1;
    set($("stock-what"), Math.abs(more) < 0.035 ? "A fair price. Lenders are calm." : more > 0 ? `High. Lenders offer ${pct(more)} more, and it’s a good time to issue shares.` : `Low. Lenders offer ${pct(more)} less, but buying shares back is cheap.`);
    const g = R.growth(s);
    set($("stock-next"), `Results in ${months(Math.max(0.1, p.next - s.t))}: they expect sales up ${pct(p.hope)}. So far they’re ${moved(g)}.`);
    const y = R.backing(s);
    set($("buyback-what"), s.t < p.back ? `Not again for ${months(p.back - s.t)}` : y.stake > R.MOST ? "You own as much as you can" : `${money(y.pay)}. You’d own ${Math.round(y.stake * 100)}%, and the price would rise ${pct(y.lift)}.`);
    off($("buyback"), !R.canBuyBack(s));
  }
  /** Under five months of money left. */
  const low = (s) => s.now.profit < 0 && R.room(s) / -s.now.profit < 5;
  $("deals").addEventListener("click", (e) => {
    const b = e.target.closest("[data-do]");
    if (!b) return;
    const id = +b.closest(".offer").dataset.id;
    if (b.dataset.do === "take") R.take(S(), id);
    else R.decline(S(), id);
    render();
  });
  $("buyback").addEventListener("click", () => { R.buyBack(S()); render(); });

  /** The chart: cash less debt against the waterline, or what the company is worth. */
  let drawn = "";
  const viewEl = Playset.choice($("view"), { label: "Chart", value: app.view, options: [{ id: "net", name: "Cash and debt" }, { id: "worth", name: "Value" }], onPick: (id) => { app.view = id; drawn = ""; save(); render(); } });
  let seaData = null;
  function renderSea() {
    const s = S();
    const value = app.view === "worth" || !s.owed;
    const net = value ? R.worth(s) : s.cash - s.debt;
    const key = `${value} ${s.past.length} ${net.toPrecision(3)}`;
    if (key === drawn) return;
    drawn = key;
    const all = value ? [12, ...s.past.map((p) => p[4]).filter(Number.isFinite), net] : [10, ...s.past.map((p) => p[0] - p[1]), net];
    const hi = Math.max(...all, 1);
    const lo = value ? 0 : Math.min(...all, -1);
    const pad = (hi - lo) * 0.12;
    const y = (v) => (value ? 104 - (v / hi) * 92 : 6 + ((hi + pad - v) / (hi - lo + 2 * pad)) * 98);
    const x = (i) => (i / Math.max(1, all.length - 1)) * 288 + 2;
    const line = all.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
    const zero = y(0).toFixed(1);
    cls($("sea"), "is-value", value);
    $("sea-water").setAttribute("d", value ? "" : `M0 ${zero}H300V110H0z`);
    $("sea-under").setAttribute("d", `${line}L${x(all.length - 1)} ${zero}L${x(0)} ${zero}z`);
    $("sea-line").setAttribute("d", line);
    $("sea-top").setAttribute("d", `M0 ${zero}H300`);
    $("boat").style.left = `${x(all.length - 1) / 3}%`;
    $("boat").style.top = `${(y(net) / 110) * 100}%`;
    cls($("depth"), "is-low", !value && net < 0);
    cls($("boat"), "is-dry", net >= 0);
    seaData = { all, value };
    set($("depth"), value ? `Worth ${money(net)}` : net >= 0 ? `${money(net)} above water` : `${money(-net)} under water`);
  }

  // Point at the chart for any month's figure.
  $("sea").addEventListener("pointermove", (e) => {
    if (!seaData || seaData.all.length < 3) return;
    const box = $("sea").getBoundingClientRect();
    if (!box.width) return;
    const i = Math.max(0, Math.min(seaData.all.length - 1, Math.round(((e.clientX - box.left) / box.width) * (seaData.all.length - 1))));
    const v = seaData.all[i];
    set($("depth"), `${R.date(Math.min(i, S().t))}: ${money(v)}`);
  });
  $("sea").addEventListener("pointerleave", () => { drawn = ""; renderSea(); });

  /* ---------- growing ---------- */

  function shopRow(id, name, what) {
    return make(`<button type="button" class="item"><span class="t"><b>${name}</b> <span class="lv"></span></span><span class="cost"></span><span class="d">${what}</span></button>`);
  }
  /* What each kind of team adds up to. */
  const TEAMS = {
    sales: (s) => `Finds a customer about every ${months(1 / R.finds(s)).replace(/^1 month$/, "month")}.`,
    crew: (s) => `Orders arrive ${pct(R.sooner(s))} sooner.`,
    engineers: (s) => `New contracts pay ${6 * s.staff.engineers}% more.`,
  };
  function renderGrow() {
    const s = S();
    sync($("staff"), Object.keys(C.STAFF).filter((id) => s.staff[id] < C.STAFF[id].max).map((id) => ({ id })), ({ id }) => shopRow(id, C.STAFF[id].name, C.STAFF[id].each), (el, { id }) => {
      const full = s.staff[id] >= C.STAFF[id].max;
      set(el.querySelector(".lv"), s.staff[id] ? `× ${s.staff[id]}` : "");
      set(el.querySelector(".cost"), full ? "All hired" : money(R.hireCost(s, id)));
      off(el, s.over || full || R.hireCost(s, id) > R.room(s));
    });
    const ups = Object.keys(C.UPGRADES).filter((id) => R.ready(s, id)).slice(0, 3).map((id) => ({ id }));
    sync($("upgrades"), ups, ({ id }) => shopRow(id, C.UPGRADES[id].name, C.UPGRADES[id].what), (el, { id }) => {
      set(el.querySelector(".cost"), money(C.UPGRADES[id].cost));
      off(el, s.over || C.UPGRADES[id].cost > R.room(s));
    });
    const next = Object.values(C.UPGRADES).find((u) => u.at > (s.best ?? 0));
    set($("nextup"), next ? `More when you run ${mw(next.at)}.` : "");
    hide($("autos-h"), !Object.keys(C.UPGRADES).some((id) => C.UPGRADES[id].auto && s.up[id]));
    sync($("autos"), Object.keys(C.UPGRADES).filter((id) => C.UPGRADES[id].auto && s.up[id]).map((id) => ({ id })), ({ id }) => make(`<label class="ps-switch"><span><b>${C.UPGRADES[id].name}</b><small>${C.UPGRADES[id].what}</small></span><input type="checkbox" data-auto="${id}" /></label>`), (el, { id }) => {
      const i = el.querySelector("input");
      if (i.checked !== s.auto[id]) i.checked = s.auto[id];
    });
    // Everything else that's been bought: teams first, with what they add up to.
    const teams = Object.keys(C.STAFF).filter((id) => s.staff[id]);
    const owned = Object.keys(C.UPGRADES).filter((id) => s.up[id] && !C.UPGRADES[id].auto);
    hide($("owned-h"), !teams.length && !owned.length);
    sync($("owned"), [...teams, ...owned].map((id) => ({ id })), ({ id }) => make(`<li><b>${(C.STAFF[id] ?? C.UPGRADES[id]).name}</b> <span class="lv"></span><small></small></li>`), (el, { id }) => {
      const better = C.UPGRADES[id]?.lender && Object.keys(C.UPGRADES).find((x) => s.up[x] && C.UPGRADES[x].lender && C.LENDERS[C.UPGRADES[x].lender] === R.lender(s) && x !== id);
      set(el.querySelector(".lv"), C.STAFF[id] ? `× ${s.staff[id]}` : "");
      set(el.querySelector("small"), C.STAFF[id] ? TEAMS[id](s) : better ? `Replaced by ${C.UPGRADES[better].name.toLowerCase()}.` : C.UPGRADES[id].what);
    });
    const done = Object.keys(C.GOALS).filter((id) => s.goals[id] !== undefined);
    set($("goals-n"), `${done.length} of ${Object.keys(C.GOALS).length}`);
    sync($("goals"), Object.keys(C.GOALS).map((id) => ({ id })), ({ id }) => make(`<li><b>${C.GOALS[id].name}</b> <span>${C.GOALS[id].what}</span><em></em></li>`), (el, { id }) => {
      cls(el, "is-done", s.goals[id] !== undefined);
      set(el.querySelector("em"), s.goals[id] === undefined ? "" : R.date(s.goals[id]));
    });
    renderNews();
  }
  $("staff").addEventListener("click", (e) => { const b = e.target.closest(".item"); if (b) { R.hire(S(), b.dataset.id); render(); } });
  $("upgrades").addEventListener("click", (e) => { const b = e.target.closest(".item"); if (b) { const id = b.dataset.id; if (R.upgrade(S(), id)) say(`${C.UPGRADES[id].name}: done.`); render(); } });
  $("autos").addEventListener("change", (e) => { S().auto[e.target.dataset.auto] = e.target.checked; });

  /** News worth a glance takes the advice line's place for a few seconds. Nothing is kept. */
  let flash = "";
  let flashUntil = 0;
  function tell(n) {
    switch (n.what) {
      case "arrived": return `${mw(n.n)} of ${C.PARTS[C.OPTIONS[n.opt].part].short} arrived.`;
      case "renewed": return `${n.name} renewed ${mw(n.mw)}${n.up ? `, for ${pct(n.up)} more` : ""}.`;
      case "ended": return `${n.name}’s contract ended, and they moved on.`;
      case "missed": return `You’re late for ${n.name}. Your reputation took a knock.`;
      case "aunt": return `Your aunt covered the bills with ${money(n.n)}. She says you look thin.`;
      case "quit": return `${n.name} got tired of waiting and left. Your reputation took a knock.`;
      case "deal": return `${n.name} put in ${money(n.n)} for ${pct(n.share)}.`;
      case "came": return `${n.name} came to you, asking for ${mw(n.mw)}.`;
      case "era": return C.ERAS[n.n].news;
      case "pitched": return "Two new offers.";
      case "split": return `Your stock split: every share is now ${n.cut}, at ${n.cut === 10 ? "a tenth" : "a fraction"} of the price.`;
      case "issued": return `You issued new shares for ${money(n.n)}.`;
      case "bought": return `You bought back ${money(n.n)} of shares.`;
      case "raised": return "An investor has made an offer.";
      case "giant": return "Someone enormous said yes. The offer’s on your desk.";
      case "snub": return "Someone enormous said no. Try again in a couple of months.";
      case "listed": return `You’re public, and ${money(n.n)} richer.`;
      case "results": return `Sales are ${moved(n.grew)}. They expected ${pct(n.hope)}. The stock is ${moved(n.move)}.`;
      case "rescue": return `You ran out of money. Investors put in ${money(n.n)} and took a quarter of your shares.`;
      case "fired": return "The board thanked you for your service.";
      case "goal": return `Milestone: ${C.GOALS[n.id].name.toLowerCase().replace(/^./, (x) => x.toUpperCase())}.`;
      case "event": return n.after || `${C.EVENTS[n.id].title}: ${C.EVENTS[n.id].choices[n.choice].name.toLowerCase().replace(/!$/, "")}.`;
    }
    return "";
  }
  let logged = "";
  function renderNews() {
    const s = S();
    const top = s.news[0];
    const key = top ? `${top.t} ${top.what} ${s.news.length} ${top.n ?? ""}${top.id ?? ""}` : "none";
    if (key === logged) return;
    const first = logged === "";
    logged = key;
    if (first || !top || top.what === "arrived") return;
    say(tell(top));
    if (["came", "era", "aunt", "missed", "quit", "ended", "renewed", "goal", "deal", "listed", "results", "giant", "snub", "raised", "issued", "bought", "split"].includes(top.what) || top.after) { flash = tell(top); flashUntil = performance.now() + (top.what === "era" ? 9000 : 4500); }
  }
  const say = (text) => set($("say"), text);

  /* ---------- the top of the page ---------- */

  const speedEl = Playset.choice($("speed"), { label: "Speed", value: app.speed, options: [{ id: 0, name: "Pause" }, { id: 1, name: "1×" }, { id: 2, name: "2×" }, { id: 3, name: "3×" }], onPick: (n) => setSpeed(n) });
  let before = app.speed || 1;
  function setSpeed(n) {
    if (n) before = n;
    app.speed = n;
    speedEl.set(n);
    save();
    if (S()) render();
  }

  /** One line on what to do next, for anyone who's not sure. */
  function advice(s) { // "tab>words", when there's somewhere to go
    if (s.over) return "";
    if (waiting(s) && s.stage < 2) return s.desk.length ? "Your old roommate needs computers for a chatbot. It’s a start." : "sell>Pitch for a customer.";
    if (!app.speed) return "Paused. You can still sign, order and plan.";
    const need = R.PART_IDS.filter((p) => R.short(s, p));
    if (!s.books.length) return s.desk.length ? "sell>Sign someone." : s.todo.length ? "Someone will bite soon." : "sell>Pitch for a customer.";
    if (s.goals.live === undefined) {
      if (need.length) return need.length === 4 ? "build>Four parts to order." : `build>${need.length} more to order.`;
      return s.todo.length ? "It’s all on the way." : "sell>It’s all on the way. Pitch for your next customer.";
    }
    const months = s.now.profit < 0 ? R.room(s) / -s.now.profit : 99;
    if (months < 4) return `shares>You’re almost out of money. Sign someone, ${s.pub ? "issue shares" : "pitch investors"}, or end some leases.`;
    if (s.event) return "There’s a question for you. No hurry.";
    const late = s.books.filter((c) => c.due <= s.t && c.served < 0.995).length;
    const has = (id) => R.on(s, id); // someone else's job now
    if ((need.length || late) && has("coo")) return `${late ? "You’re running late, but y" : "Y"}our operations chief is on it.`;
    if (need.length) return `build>${late ? "You’re late! " : ""}Build ${need.length === 4 ? "all four parts" : need.map((p) => C.PARTS[p].short).join(", ").replace(/, ([^,]*)$/, " and $1")} for your contracts.`;
    if (late) return "build>You’re late! Hurry your orders.";
    if (!s.todo.length && !s.desk.length && !has("aide")) return "sell>Pitch your next customer.";
    if (s.desk.some((o) => o.big)) return "sell>Someone enormous has called. Can you build it in time?";
    if (s.best >= 5 && !has("coo") && s.own.gpuLease >= 1 && s.now.profit > 0 && R.wise(s, "gpuBuy") >= s.own.gpuLease) return "build>Leases are eating your profit. Choose Ahead and buy your own GPUs.";
    const next = lesson(s);
    if (next) return next;
    if (R.covered(s)) return "Your people have it covered.";
    if (s.desk.length && has("cro")) return "Your sales chief is going through the offers.";
    if (s.desk.some((o) => R.afford(s, o).can === "yes")) return "sell>You have what you need. Sign someone.";
    if (s.desk.some((o) => R.afford(s, o).can === "lease")) return "sell>You can lease for the next one, or save up to buy.";
    if (s.desk.length) return "sell>Save up for these, or pitch for something smaller.";
    return "build>All good. Is it time to build ahead?";
  }
  /** Something someone new hasn't tried much. */
  function lesson(s) {
    const left = R.lessons(s);
    const is = (id) => left.includes(id);
    if (is("hurry") && s.stage >= 3 && s.orders.some((o) => R.canChase(o) && o.left > 0.7)) return "build>Try hurrying something you’ve ordered.";
    if (is("raise") && s.met && R.canDo(s, "raise", 0.05)) return "shares>See what investors would pay. You can always say no.";
    if (is("hire") && s.stage >= 4 && (Object.keys(C.STAFF).some((id) => R.hireCost(s, id) < 0.4 * R.budget(s)) || Object.keys(C.UPGRADES).some((id) => R.ready(s, id) && C.UPGRADES[id].cost < 0.4 * R.budget(s)))) return "grow>You can afford some help. Have a look.";
    return "";
  }

  /** The clock waits for the first contract, so there's time to look around. */
  const waiting = (s) => s.t === 0 && s.goals.sign === undefined && s.desk.length > 0 && !s.todo.length;

  function render() {
    const s = S();
    if (!s) return;
    if (wide.matches && app.tab === "money") return go("sell"); // it has no tab there
    set($("date"), R.date(s.t));
    // The game opens up as it goes: an offer, building, pitching, money, then hiring. It never closes again.
    const live = s.goals.live;
    if (s.soft > 0 && s.soft < 1 && app.set.gentle) { app.set.gentle = false; document.querySelector("[data-pref=gentle]").checked = false; } // they won't need it again
    s.stage = Math.max(s.stage ?? 0, waiting(s) ? 0 : s.goals.sign === undefined ? 2 : live !== undefined ? (s.t >= live + 3 ? 4 : 3) : s.t >= 3 || !R.PART_IDS.some((p) => R.short(s, p)) ? 2 : 1);
    if ($("game").dataset.stage !== String(s.stage)) $("game").dataset.stage = s.stage;
    set($("s-worth"), money(R.worth(s)));
    set($("s-stake"), `Your ${Math.round(s.stake * 100)}%`);
    set($("s-mine"), money(R.fortune(s)));
    set($("s-room"), money(R.room(s)));
    set($("s-profit"), (s.now.profit > 0 ? "+" : "") + money(s.now.profit));
    cls($("s-profit"), "is-good", s.now.profit > 0);
    cls($("s-profit"), "is-poor", low(s)); // spending more than you make is fine, until the money runs short
    set($("name"), s.name ?? "ChipBraid");
    renderTime();
    renderSell();
    renderMarket();
    renderRep();
    renderBuild();
    renderMoney();
    renderSea();
    renderGrow();
    renderBanner();
    renderTabs();
    renderTip();
    // One thing to read at a time.
    const news = performance.now() < flashUntil;
    const line = tip || s.over ? "" : news ? flash : app.set.advice ? advice(s) : "";
    const [, where, words] = (!news && line.match(/^(\w+)>(.*)/)) || [0, "", line];
    set($("advice"), words);
    const b = $("next-go");
    const go = where && !inView(where) && $("tabs").checkVisibility();
    // A question that's scrolled out of sight gets a way back to it.
    const above = !news && !tip && s.event && $("banner").getBoundingClientRect().bottom < $("game").querySelector(".top").getBoundingClientRect().bottom + 40;
    hide(b, !go && !above);
    if (above) { b.dataset.tab = ""; set(b, "See it"); b.removeAttribute("aria-label"); }
    if (go) { b.dataset.tab = where; set(b, { sell: "Sell", build: "Build", money: "Company", shares: "Shares", grow: "Grow" }[where]); if (b.getAttribute("aria-label") !== `Go to ${b.textContent}`) b.setAttribute("aria-label", `Go to ${b.textContent}`); }
  }

  /* Something that needs an answer, or the end. */
  let shown = "";
  function renderBanner() {
    const s = S();
    const what = s.over ? "over" : s.rescues > (app.told ?? 0) ? `r${s.rescues}` : s.goals.trillion !== undefined && !app.won ? "won" : s.event ? `e${s.event.id}` : "";
    const k = R.kit(s);
    if (what !== shown) {
      const had = $("banner").contains(document.activeElement);
      shown = what;
      if (!what) $("banner").replaceChildren();
      else if (what === "over") {
        $("banner").innerHTML = `<section class="card is-over"><h2 tabindex="-1">The board has replaced you as CEO</h2><p>The new one says ${esc(s.name ?? "ChipBraid")} will “return to its roots”. You lasted until ${R.date(s.t)}, reached ${mw(s.best)}, and leave with ${money(R.fortune(s))} in shares.</p><p>Next time, buy sooner and lease less.</p><button type="button" class="ps-btn--primary" data-end="again">Found another company</button></section>`;
      } else if (what === "won") {
        if (app.best === null || s.goals.trillion < app.best) app.best = s.goals.trillion;
        $("banner").innerHTML = `<section class="card is-won"><h2 tabindex="-1">${esc(s.name ?? "ChipBraid")} is worth a trillion dollars</h2><p>It took until ${R.date(s.goals.trillion)}. ${s.deepest < 0 ? `At the worst of it you were ${money(-s.deepest)} under water. ` : ""}Your ${Math.round(s.stake * 100)}% is worth ${money(R.fortune(s))}, and your old roommate would like to talk about the friends and family rate.</p><div class="ps-row ps-row--start"><button type="button" class="ps-btn--primary" data-end="on">Keep going</button><button type="button" data-end="again">Found another company</button></div></section>`;
        save();
      } else if (what[0] === "r") {
        $("banner").innerHTML = `<section class="card is-over"><h2 tabindex="-1">You ran out of money</h2><p>New investors put in ${money(s.rescued)} and took a quarter of your shares. You own ${Math.round(s.stake * 100)}% now. Under 20%, the board replaces you.</p><button type="button" data-end="told">Understood</button></section>`;
      } else {
        const e = s.event;
        const def = C.EVENTS[e.id];
        $("banner").innerHTML = `<section class="card"><h2 tabindex="-1">${def.title}</h2><p>${esc(def.text(e, k))}</p><div class="answers">${def.choices.map((c, i) => `<button type="button" data-answer="${i}"><b>${c.name}</b><span>${esc(c.tip(e, k))}</span></button>`).join("")}</div></section>`;
        say(`${def.title}. ${def.text(e, k)}`);
      }
      if (what === "over" || what === "won") { say($("banner").querySelector("h2").textContent); $("banner").querySelector("h2").focus({ preventScroll: true }); scrollTo(0, 0); } else if (had) $("advice").focus({ preventScroll: true });
    }
    if (s.event && what[0] === "e") {
      C.EVENTS[s.event.id].choices.forEach((c, i) => off($("banner").querySelector(`[data-answer="${i}"]`), !!c.can && !c.can(s, s.event, k)));
    }
  }
  $("banner").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.answer) R.answer(S(), +b.dataset.answer);
    else if (b.dataset.end === "on") app.won = true;
    else if (b.dataset.end === "told") app.told = S().rescues;
    else return again();
    save();
    render();
  });

  const tabs = Playset.choice($("tabs"), { label: "What to look at", value: app.tab, options: [{ id: "sell", name: "Sell" }, { id: "build", name: "Build" }, { id: "money", name: "Company" }, { id: "shares", name: "Shares" }, { id: "grow", name: "Grow" }], onPick: (id) => go(id) });
  function go(id) { app.tab = id; tabs.set(id); $("game").dataset.tab = id; save(); render(); scrollTo(0, 0); }
  // Each tab has a picture, and a count of what's waiting there.
  const TAB = {
    sell: '<path d="M4 5h16v11H9l-5 4z" /><path d="M8.5 10.5h7" />',
    build: ICON.space,
    money: '<path d="M3 17l5.5-6 4 3.5L21 6" /><path d="M15.5 6H21v5.5" />',
    shares: '<circle cx="12" cy="12" r="9" /><path d="M12 3v9l6.4 6.4" />',
    grow: '<circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M19 8v6M16 11h6" />',
  };
  [...$("tabs").children].forEach((b, i) => {
    const id = Object.keys(TAB)[i];
    b.innerHTML = `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB[id]}</svg><span>${b.textContent}</span><b class="badge" hidden></b>`;
  });
  function renderTabs() {
    const s = S();
    const room = R.budget(s);
    const n = [
      s.desk.length,
      R.PART_IDS.filter((p) => R.short(s, p)).length,
      0,
      s.deals.length + (R.canList(s) ? 1 : 0),
      Object.keys(C.UPGRADES).filter((id) => R.ready(s, id)).slice(0, 3).filter((id) => C.UPGRADES[id].cost <= room).length,
    ];
    const what = [["offer", "offers"], ["part short", "parts short"], ["", ""], ["offer from investors", "offers from investors"], ["upgrade you can afford", "upgrades you can afford"]];
    [...$("tabs").children].forEach((b, i) => {
      const badge = b.querySelector(".badge");
      hide(badge, !n[i]);
      if (badge.dataset.n !== String(n[i])) { badge.dataset.n = n[i]; badge.innerHTML = `${n[i]}<span class="ps-sr-only"> ${what[i][n[i] === 1 ? 0 : 1]}</span>`; }
    });
  }
  /* ---------- tips ----------
     A line or two the first time each new thing turns up, and never again. */
  const TIPS = [
    { id: "build", tab: "build", at: ".part.is-short", when: (s) => s.goals.live === undefined && R.PART_IDS.some((p) => R.short(s, p)), past: (s) => !R.PART_IDS.some((p) => R.short(s, p)), name: "Build it", text: "Every contract needs these four. Leasing is cheap today. Buying is cheaper in the end. Need a moment? Pause." },
    { id: "pitch", tab: "sell", at: "#pitching", when: (s) => s.stage >= 2, past: (s) => s.todo.length > 0 || s.books.length > 1 || s.stage > 2, name: "Find more customers", text: "Pick who to pitch. It takes a few weeks of your time, and brings two offers." },
    { id: "low", tab: "shares", at: "#woo", when: (s) => s.met && low(s), name: "Money’s running low", text: "Raise some here. If you run out, investors save you and take a quarter of your shares." },
    { id: "money", tab: "money", at: ".sea", when: (s) => s.stage >= 3, name: "You’re live!", text: "Money’s coming in. This is your company at a glance: what it’s worth, what comes in and goes out, and what you owe." },
    { id: "when", tab: "money", at: "#when", when: (s) => s.stage >= 2 && s.orders.length > 0, past: (s) => !s.orders.length, name: "What’s coming", text: "Everything on order, and every promise. The flag is the day it’s due." },
    { id: "grow", tab: "grow", at: "#staff", when: (s) => s.stage >= 4, name: "Get some help", text: "Hire people and buy upgrades here. More turn up as you grow." },
    { id: "time", at: "#time", when: (s) => s.todo.length > 0, name: "Your time", text: "You’re one person, so it’s one thing at a time. Line up to three more." },
    { id: "grown", at: ".when", when: (s) => s.soft > 0 && s.soft < 1, name: "You know the ropes", text: "Your introductory prices are ending. Costs climb to normal over the next two years, and lenders will start to back you." },
    { id: "debt", at: "#to-spend", when: (s) => s.stage >= 3 && R.credit(s) > 0 && (s.soft > 0 || s.debt > 0), name: "Lenders like you", text: "To spend now counts what they’d lend. Owing money while you build is normal, and nobody gets big without it." },
    { id: "came", tab: "sell", at: "#desk .is-caller", when: (s) => s.desk.some((o) => o.came), past: (s) => !s.desk.some((o) => o.came), name: "They’re calling you", text: "There aren’t enough GPUs to go around, so customers have started coming to you. They tend to pay more." },
    { id: "giant", tab: "sell", at: "#giant", when: (s) => (s.best ?? 0) >= R.GIANT, name: "Think bigger", text: "Chasing someone enormous takes months and might come to nothing. A good reputation helps." },
    { id: "score", at: ".stats .big", when: (s) => later(s, 2), name: "Keeping score", text: "Company value is the big number, and beside it is what your share is worth. Aim for a trillion." },
    { id: "owners", tab: "shares", at: "#woo", when: (s) => s.met && !s.pub, name: "Investors", text: "They swap cash for a slice of the company. Pick how much, and give them some of your time." },
    { id: "float", tab: "shares", at: "#bankers .offer", when: (s) => R.canList(s), past: (s) => !!s.pub, name: "Bankers have called", text: "You could go public. It’s a lot of cash at once, but no more private investors." },
    { id: "buyback", tab: "shares", at: "#buyback", when: (s) => s.pub && s.pub.mood < 0.88 && R.canBuyBack(s), name: "The stock is low", text: "Lenders are nervous, but it’s a cheap time to buy some of your company back." },
    { id: "rename", tab: "sell", at: "#rename-open", when: (s) => s.stage >= 4 && s.rep < 30, name: "A bad name", text: "You can pay to rename the company. Everyone forgets, and your reputation starts over." },
    { id: "rep", tab: "sell", at: "#rep", when: (s) => !$("rep").hidden, name: "Your reputation", text: "Deliver on time and offers get better and chips get cheaper. Miss a date and it’s the reverse." },
    { id: "hurry", tab: "build", at: ".hurry:not([hidden])", when: (s) => s.stage >= 4 && s.orders.some(R.canChase), name: "Hurry", text: "Two weeks of your time gets this here a lot sooner." },
    { id: "jobs", tab: "sell", at: ".offer .job", when: (s) => later(s, 9) && s.desk.length > 0, name: "Customers differ", text: "This is what they need extra of. Pick customers who suit what you have." },
    { id: "back", tab: "build", at: ".back:not([hidden])", when: (s) => R.PART_IDS.some((p) => leaseOf(p) && R.spareLease(s, leaseOf(p)) > 0), name: "Spare leases", text: "You have more than you need. End a lease and you stop paying for it." },
    { id: "ahead", tab: "build", at: "#qty", when: (s) => (s.best ?? 0) >= 5, name: "Build ahead", text: "Need orders just enough. Ahead orders extra of your own, since data centers take longer than customers will wait." },
    { id: "big", tab: "sell", at: ".offer.is-big", when: (s) => s.desk.some((o) => o.big), past: (s) => !s.desk.some((o) => o.big), name: "A giant said yes", text: "It’s a lot to build, and it pays well. Passing is fine if you’re not ready." },
    { id: "auto", tab: "grow", at: "#autos", when: (s) => Object.keys(C.UPGRADES).some((id) => C.UPGRADES[id].auto && s.up[id]), name: "One less job", text: "Your new hire is doing this for you. Switch it off any time to do it yourself." },
    { id: "covered", tab: "grow", at: "#autos", when: (s) => R.covered(s), name: "It runs itself", text: "Pitching, signing and ordering all happen without you now. Sit back, or save yourself for the big calls." },
  ];
  let tip = null;
  let quiet = 0; // when the next tip may come, so they don't arrive in a pile
  let met = false; // has this tip been beside its thing, in sight?
  let looked = false; // has "Show me" been tapped? It only needs to be once
  /**
   * What a tip is about, or null when it isn't on the page: the offer's been signed, or it isn't time for it yet.
   * It may be under another tab, so that tab's being closed doesn't count.
   */
  function thing(t) {
    const out = (el) => getComputedStyle(el).display === "none";
    if (t.tab && !inView(t.tab) && $("tabs").checkVisibility() && out(tabOf(t))) return null;
    return [...document.querySelectorAll(t.at)].find((el) => {
      for (let e = el; e && e.id !== "game" && !e.matches(".panel"); e = e.parentElement) if (out(e)) return false;
      return true;
    }) ?? null;
  }
  const tabOf = (t) => $("tabs").children[Object.keys(TAB).indexOf(t.tab)];
  function renderTip() {
    const s = S();
    // A game from before there were tips already knows most of this.
    app.tips ??= Object.fromEntries(TIPS.filter((t) => s.t > 1 && !["ahead", "big", "rep", "rename", "score", "owners", "float", "buyback", "time", "giant", "grown", "debt", "covered", "came"].includes(t.id) && t.when(s)).map((t) => [t.id, 1]));
    if (tip?.past?.(s)) read();
    // Its thing has gone. If they never saw the two together, it can come back with the next one.
    if (tip && !thing(tip)) { if (met) read(); else { tip = null; quiet = performance.now() + 1500; } }
    const busy = s.over || shown !== "" || !app.set.tips;
    const next = busy ? null : tip ?? (performance.now() < quiet ? null : TIPS.find((t) => !app.tips[t.id] && t.when(s) && !t.past?.(s) && thing(t)) ?? null);
    if (next && next !== tip) { met = looked = false; say(`${next.name}. ${next.text}`); }
    if (busy) tip = null;
    else tip = next;
    const el = $("tip");
    if (!tip && el.contains(document.activeElement)) $("advice").focus({ preventScroll: true });
    hide(el, !tip);
    if (tip) {
      set($("tip-name"), tip.name);
      set($("tip-text"), tip.text);
    }
    // Point at the thing itself, or at the tab it's under.
    const target = !tip ? null : elsewhere() ? tabOf(tip) : thing(tip);
    for (const x of document.querySelectorAll(".is-new")) if (x !== target) x.classList.remove("is-new");
    if (target) cls(target, "is-new", true);
    if (tip) {
      const seen = place(el, target);
      if (seen && !elsewhere()) met = true;
      set($("tip-ok"), elsewhere() || (!seen && !looked) ? "Show me" : "Got it");
    }
  }
  const elsewhere = () => tip.tab && !inView(tip.tab) && $("tabs").checkVisibility();
  /** Float a tip beside what it's about, with a pointer. Says whether that's in sight; if it isn't, the tip waits at the nearest edge. */
  function place(el, target) {
    const gap = 12;
    const edge = 8;
    const box = el.getBoundingClientRect();
    const t = target?.getBoundingClientRect();
    const W = document.documentElement.clientWidth;
    const zoom = box.width / (el.offsetWidth || box.width) || 1; // the page is drawn bigger on big screens, and so are these positions
    const inBar = !!target?.closest(".top, .tabs");
    const top = inBar ? edge : Math.max(edge, $("game").querySelector(".top").getBoundingClientRect().bottom + 4);
    const bottom = innerHeight - edge - (getComputedStyle($("tabs")).position === "fixed" ? $("tabs").offsetHeight : 0);
    const keep = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    if (!t || !t.width || t.bottom < top + 10 || t.top > bottom - 10 + (inBar ? 80 : 0)) {
      el.dataset.side = "";
      el.style.left = `${keep(t?.width ? t.left : edge, edge, W - box.width - edge) / zoom}px`;
      el.style.top = `${(t && t.bottom < top + 10 ? top : bottom - box.height) / zoom}px`;
      return false;
    }
    const midX = t.left + t.width / 2;
    const midY = keep(t.top + t.height / 2, top + 20, bottom - 20);
    let side = "below";
    if (W >= 920 && t.width < W / 2 && t.right + gap + box.width + edge <= W) side = "right";
    else if (W >= 920 && t.width < W / 2 && t.left - gap - box.width >= edge) side = "left";
    else if (t.bottom + gap + box.height > bottom && t.top - gap - box.height >= top) side = "above";
    else if (t.bottom + gap + box.height > bottom) side = "over";
    const x = side === "right" ? t.right + gap : side === "left" ? t.left - gap - box.width : keep(midX - box.width / 2, edge, W - box.width - edge);
    const y = side === "right" || side === "left" ? keep(midY - box.height / 2, top, bottom - box.height) : side === "below" ? t.bottom + gap : side === "above" ? t.top - gap - box.height : bottom - box.height;
    el.dataset.side = side;
    el.style.left = `${x / zoom}px`;
    el.style.top = `${y / zoom}px`;
    el.style.setProperty("--at", `${(side === "right" || side === "left" ? keep(midY - y, 14, box.height - 14) : keep(midX - x, 14, box.width - 14)) / zoom}px`);
    return true;
  }
  for (const x of ["scroll", "resize"]) addEventListener(x, () => { if (tip && S()) renderTip(); if (!$("nudge").hidden) place($("nudge"), $("speed")); }, { passive: true });
  function read() { app.tips[tip.id] = 1; tip = null; quiet = performance.now() + 9000; save(); }
  $("tip-ok").addEventListener("click", () => {
    if (!tip) return;
    if ($("tip-ok").textContent === "Show me") {
      looked = true;
      if (elsewhere()) go(tip.tab);
      if (tip) thing(tip)?.scrollIntoView({ block: "center" });
      renderTip();
    } else { read(); render(); }
  });

  $("game").dataset.tab = app.tab;
  for (const h of document.querySelectorAll("#game .panels h2")) h.tabIndex = -1;

  /* ---------- starting and stopping ---------- */

  /** A new ChipBraid, from the first day. */
  function begin() {
    app.s = R.found(Math.floor(Math.random() * 2 ** 31), app.set.gentle);
    app.won = false;
    app.told = 0;
    app.tab = "sell";
    tabs.set("sell");
    $("game").dataset.tab = "sell";
    tip = null;
    if (!app.speed) setSpeed(1);
    show();
  }
  function again() {
    begin();
    $("advice").focus({ preventScroll: true });
  }

  /* ---------- settings, starting over, and a new name ---------- */

  const floating = Playset.help($("float"));
  $("bankers").addEventListener("click", (e) => {
    if (!e.target.closest("button")) return;
    const s = S();
    set($("float-what"), `New shares, ${pct(R.FLOAT)} of the company, go on sale for ${money(R.listing(s))}. You’d own ${Math.round(s.stake * (1 - R.FLOAT) * 100)}%.`);
    floating.open();
  });
  $("float-no").addEventListener("click", () => floating.close());
  $("float-go").addEventListener("click", () => { floating.close(); R.list(S()); save(); render(); $("advice").focus({ preventScroll: true }); });
  const settings = Playset.help($("settings"), { opener: $("gear") });
  const sure = Playset.help($("sure"), { opener: $("gear") });
  const naming = Playset.help($("rename"));
  $("prefs").innerHTML = Object.keys(PREFS).map((id) => `<label class="ps-switch"><span><b>${PREFS[id].name}</b><small>${PREFS[id].what}</small></span><input type="checkbox" data-pref="${id}" ${app.set[id] ? "checked" : ""} /></label>`).join("");
  $("prefs").addEventListener("change", (e) => { app.set[e.target.dataset.pref] = e.target.checked; save(); render(); });
  $("gear").addEventListener("click", () => settings.open());
  $("again").addEventListener("click", () => {
    const s = S();
    settings.close();
    if (waiting(s) || s.over) return again(); // nothing to lose
    set($("sure-what"), `You’ll lose ${s.name ?? "ChipBraid"}: ${R.date(s.t)}, ${mw(s.now.live)} running, worth ${money(R.worth(s))}.`);
    sure.open();
    $("stay").focus();
  });
  $("stay").addEventListener("click", () => sure.close());
  $("wipe").addEventListener("click", () => { sure.close(); again(); });

  function ideas() {
    const now = [...$("names").children].map((b) => b.textContent);
    const left = C.NAMES.filter((n) => n !== S().name && !now.includes(n));
    const pick = Array.from({ length: 4 }, () => left.splice(Math.floor(Math.random() * left.length), 1)[0]);
    $("names").innerHTML = pick.map((n) => `<button type="button" class="ps-btn--sm">${n}</button>`).join("");
  }
  const checkName = () => off($("rename-go"), !$("new-name").value.trim() || R.renameCost(S()) > R.room(S()));
  $("rename-open").addEventListener("click", () => {
    const s = S();
    const cost = R.renameCost(s);
    $("new-name").value = "";
    ideas();
    set($("rename-what"), cost > R.room(s) ? `It costs ${money(cost)}, and you only have ${money(R.room(s))} to spend.` : "Nobody will remember a thing. Your reputation goes back to fair.");
    set($("rename-go"), `Rename for ${money(cost)}`);
    checkName();
    naming.open();
  });
  $("more-names").addEventListener("click", ideas);
  $("names").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { $("new-name").value = b.textContent; checkName(); } });
  $("new-name").addEventListener("input", checkName);
  $("rename-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!R.rename(S(), $("new-name").value)) return;
    naming.close();
    save();
    flash = `You’re ${S().name} now. Make it count.`;
    flashUntil = performance.now() + 4500;
    say(flash);
    render();
    $("advice").focus({ preventScroll: true });
  });

  function show() {
    R.wake(S());
    drawn = logged = priced = "";

    shown = "?";
    app.qty = "need";
    flashUntil = 0;
    set($("best"), app.best === null ? "" : `Your fastest trillion: ${R.date(app.best)}.`);
    render();
    save();
    scrollTo(0, 0);
  }

  document.addEventListener("keydown", (e) => {
    const tab = +e.key && [...$("tabs").children].filter((b) => b.checkVisibility())[+e.key - 1];
    if (tab && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector("dialog[open]") && !e.target.closest?.("input")) return go(Object.keys(TAB)[[...$("tabs").children].indexOf(tab)]);
    if (!S() || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || e.target.closest?.("input, summary")) return;
    if (e.key === " " && !e.target.closest("button")) { e.preventDefault(); setSpeed(app.speed ? 0 : before); } else if (e.key.toLowerCase() === "p" && !e.repeat) { if (S().stage >= 2 && !$("pitch").disabled) { R.plan(S(), "pitch", app.job); render(); } }
  });

  $("next-go").addEventListener("click", (e) => {
    const to = e.currentTarget.dataset.tab;
    if (!to) { scrollTo(0, 0); $("banner").querySelector("h2").focus({ preventScroll: true }); return render(); }
    go(to);
    $("advice").focus({ preventScroll: true });
  });

  /* If it's paused and nobody touches anything for a while, say so beside the clock. */
  let touched = performance.now();
  function nudge(s) {
    const busy = !s || app.speed || s.over || waiting(s) || tip || document.hidden || document.querySelector("dialog[open]");
    if (busy) touched = performance.now();
    const on = !busy && performance.now() - touched > 15000;
    if (on === !$("nudge").hidden) return;
    hide($("nudge"), !on);
    if (on) { place($("nudge"), $("speed")); say($("nudge-text").textContent); }
  }
  for (const x of ["pointerdown", "keydown"]) addEventListener(x, () => { touched = performance.now(); hide($("nudge"), true); }, true);

  /* Time goes by only while someone's looking. */
  let last = 0;
  let owed = 0;
  let savedAt = 0;
  setInterval(() => {
    const at = performance.now();
    const gone = Math.min(0.3, (at - last) / 1000);
    last = at;
    const s = S();
    nudge(s);
    if (!s || !app.speed || s.over || waiting(s) || document.hidden || document.querySelector("dialog[open]")) return;
    owed += (gone * app.speed) / MONTH;
    while (owed >= 0.01) {
      R.step(s, Math.min(owed, 0.05));
      owed -= Math.min(owed, 0.05);
    }
    render();
    if (at - savedAt > 5000) { savedAt = at; save(); }
  }, 100);
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
  addEventListener("pagehide", save);

  try { if (S()) show(); else begin(); } catch (e) { begin(); } // a save that no longer fits: start afresh
  window.RackApp = { app, render, show, begin, setSpeed };
})();
