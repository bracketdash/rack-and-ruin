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
  const app = { s: saved.s?.v === 1 ? saved.s : null, speed: [0, 1, 2, 3].includes(saved.speed) ? saved.speed : 1, qty: "need", tab: ["sell", "build", "money", "grow"].includes(saved.tab) ? saved.tab : "sell", best: saved.best ?? null, told: saved.told ?? 0, won: !!saved.won, tips: saved.tips ?? null, set: {} };
  const PREFS = {
    tips: { on: true, name: "Tips", what: "The first time something new turns up" },
    advice: { on: true, name: "What to do next", what: "The line at the top" },
    pause: { on: false, name: "Pause for decisions", what: "Time stops until you choose" },
    away: { on: false, name: "Come back paused", what: "When you open the game again" },
    hold: { on: true, name: "Hold to pitch", what: "Keep the button down instead of tapping" },
    pops: { on: true, name: "Little numbers", what: "The +1s when you pitch" },
  };
  for (const id in PREFS) app.set[id] = typeof saved.set?.[id] === "boolean" ? saved.set[id] : PREFS[id].on;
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
  const S = () => app.s;

  /* ---------- pictures ---------- */
  const ICON = {
    power: '<path d="M13 2.5L5 13.5h5.5L9.5 21.5 19 10h-6z" />',
    space: '<path d="M3 21V8l9-5 9 5v13z" /><path d="M7 12h10M7 16h10" />',
    gpu: '<rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="8.5" cy="12" r="3" /><circle cx="16" cy="12" r="3" /><path d="M5 18v3M10 18v3" />',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="1.5" /><rect x="10" y="10" width="4" height="4" /><path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5" />',
    ram: '<path d="M2 7h20v9H2z" /><path d="M6 10v3M10 10v3M14 10v3M18 10v3M4 16v3M8 16v3M12 16v3M16 16v3M20 16v3" />',
  };
  const icon = (id) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[id]}</svg>`;

  /* ---------- selling ---------- */

  const EXTRA = { training: "gpu", chat: "ram", agents: "cpu" };
  function offerCard(o) {
    const part = EXTRA[o.job];
    return make(`<article class="offer"><div class="who"><b></b><span class="job">${icon(part)}Extra ${C.PARTS[part].short}</span></div><p class="pay"></p><p class="terms"></p><div class="ps-row ps-row--nowrap"><button type="button" class="ps-btn--primary ps-btn--sm" data-do="sign"></button><button type="button" class="ps-btn--quiet ps-btn--sm" data-do="pass">Pass</button><span class="price"></span></div></article>`);
  }
  function renderSell() {
    const s = S();
    const full = s.desk.length >= R.DESK;
    hide($("pitch"), waiting(s) && s.desk.length > 0);
    set($("pitch-what"), full ? "Too many offers: talk up their prices" : "Find customers");
    $("pitch-fill").style.transform = `scaleX(${full ? 1 : s.pitch})`;
    hide($("desk-h"), !s.desk.length);
    sync($("desk"), s.desk, offerCard, (el, o) => {
      const going = o.price / (R.rate(s.t) * C.JOBS[o.job].price * R.priceUp(s));
      set(el.querySelector("b"), o.name);
      cls(el, "is-big", o.big);
      set(el.querySelector(".pay"), `${mw(o.mw)} for ${money(o.mw * o.price)} a month`);
      set(el.querySelector(".terms"), `${o.months} months. Due in ${o.due}.`);
      const p = el.querySelector(".price");
      set(p, going > 1.06 ? "Pays well" : going < 0.95 ? "Pays little" : "");
      cls(p, "is-good", going > 1.06);
      cls(p, "is-poor", going < 0.95);
      const b = el.querySelector("[data-do=sign]");
      set(b, o.deposit ? `Sign, get ${money(o.deposit * o.mw * o.price)}` : "Sign");
      if (!el.dataset.named) { el.dataset.named = 1; el.querySelector("[data-do=pass]").setAttribute("aria-label", `Pass on ${o.name}`); }
    });
    const row = () => make('<div class="book"><b></b><span class="amount"></span><i class="track"><i></i></i></div>');
    const todo = s.books.filter((c) => c.served < 0.995).sort((x, y) => x.due - y.due);
    hide($("todo-h"), !todo.length);
    sync($("todo"), todo.slice(0, 6), row, (el, c) => {
      const late = c.due <= s.t;
      set(el.querySelector("b"), c.name);
      set(el.querySelector(".amount"), `${mw(c.mw)}, ${late ? "late!" : `due in ${months(c.due - s.t)}`}`);
      cls(el, "is-late", late);
      el.querySelector(".track > i").style.transform = `scaleX(${c.served})`;
    });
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
  /* Held down, Pitch goes on by itself, about as fast as tapping. */
  let holding = 0;
  const letGo = () => { clearInterval(holding); holding = 0; };
  $("pitch").addEventListener("pointerdown", (e) => {
    letGo();
    if (!app.set.hold || e.button) return;
    const at = { clientX: e.clientX, detail: 1 };
    const from = performance.now();
    holding = setInterval(() => { if (document.querySelector("dialog[open]") || !$("pitch").offsetParent) letGo(); else if (performance.now() - from > 400) press(at); }, 220);
  });
  for (const x of ["pointerup", "pointercancel", "blur"]) addEventListener(x, letGo);
  $("pitch").addEventListener("pointerleave", letGo);
  $("pitch").addEventListener("contextmenu", (e) => { if (holding) e.preventDefault(); });
  $("pitch").addEventListener("click", (e) => press(e));
  function press(e) {
    const s = S();
    if (!s || s.over) return;
    const n = s.desk.length;
    R.click(s);
    if (app.set.pops && !Playset.calm()) {
      const dot = make(`<i class="pop" aria-hidden="true">${s.desk.length > n ? "An offer!" : s.up.demo ? "+2" : "+1"}</i>`);
      const box = $("pitch").getBoundingClientRect();
      dot.style.left = `${e.detail ? ((e.clientX - box.left) / box.width) * 100 : 50}%`;
      if ($("pitch").querySelectorAll(".pop").length < 12) { $("pitch").append(dot); dot.addEventListener("animationend", () => dot.remove()); }
    }
    renderSell();
  }

  /* Your name, good or bad. */
  const WORDS = ["Awful", "Poor", "Fair", "Good", "Great"];
  function renderRep() {
    const s = S();
    const k = R.standing(s);
    const pay = Math.round(Math.abs(R.favor(s) - 1) * 100);
    const word = WORDS[s.rep < 20 ? 0 : s.rep < 40 ? 1 : s.rep <= 60 ? 2 : s.rep <= 80 ? 3 : 4];
    set($("rep-word"), word);
    cls($("rep"), "is-good", s.rep > 60);
    cls($("rep"), "is-poor", s.rep < 40);
    // The bar grows from the middle: right for good, left for bad.
    const bar = $("rep-scale").firstChild;
    bar.style.left = `${k < 0 ? s.rep : 50}%`;
    bar.style.width = `${Math.abs(k) * 50}%`;
    set($("rep-what"), pay < 2 ? "Deliver on time to build a good one." : k > 0 ? `Offers come easier and pay ${pay}% more. Chips cost ${pay}% less.` : `Offers are harder to get and pay ${pay}% less. Chips cost ${pay}% more.`);
    hide($("rename-open"), s.over || s.rep >= 40);
  }
  $("desk").addEventListener("click", (e) => {
    const b = e.target.closest("[data-do]");
    if (!b) return;
    const id = +b.closest(".offer").dataset.id;
    const first = waiting(S());
    if (b.dataset.do === "sign") { if (R.sign(S(), id) && first) go("build"); }
    else R.pass(S(), id);
    render();
  });

  /* ---------- building ---------- */

  let sizes = "";
  function renderSizes() {
    const s = S();
    const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, s.best ?? 1))) - 1);
    const list = [p, p * 10];
    if (list.join() === sizes) return;
    sizes = list.join();
    if (typeof app.qty === "number" && !list.includes(app.qty)) app.qty = list.reduce((a, b) => (Math.abs(b - app.qty) < Math.abs(a - app.qty) ? b : a));
    const el = document.createElement("div");
    $("qty").replaceChildren(el);
    Playset.choice(el, { label: "How much to order", value: app.qty, options: [{ id: "need", name: "Need" }, { id: "ahead", name: "Ahead" }, ...list.map((n) => ({ id: n, name: mw(n) }))], onPick: (id) => { app.qty = id; render(); } });
  }
  for (const part of R.PART_IDS) {
    const row = make(`<article class="part" data-part="${part}">
      <div class="head">${icon(part)}<h3>${C.PARTS[part].name}</h3><span class="mood"></span><b class="flag"></b></div>
      <div class="gauge"><div class="bar"><i class="got"></i><i class="soon"></i><i class="mark"></i></div>
      <p class="count"></p>
      <button type="button" class="ps-btn--sm hurry" hidden></button>
      <button type="button" class="ps-btn--sm back" hidden></button></div>
      <div class="ways">${Object.keys(C.OPTIONS).filter((id) => C.OPTIONS[id].part === part).map((id) => `<button type="button" class="way" data-opt="${id}"><span class="l1"><b>${C.OPTIONS[id].verb}</b><span class="c1"></span></span><span class="c2"></span></button>`).join("")}</div>
    </article>`);
    $("parts").append(row);
  }
  /** How many MW a tap on this would order. */
  function amount(s, id) {
    if (typeof app.qty === "number") return app.qty;
    const n = app.qty === "ahead" ? R.ahead(s, id) : R.short(s, C.OPTIONS[id].part);
    return n ? Math.max(1, Math.min(n, R.wise(s, id))) : 0;
  }
  function renderBuild() {
    const s = S();
    renderSizes();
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
      set(row.querySelector(".count"), need ? (have ? `${mw(have)} of ${mw(need)}` : "") : have ? mw(have) : "Not needed yet");
      const flag = row.querySelector(".flag");
      set(flag, short ? `Need ${mw(short)}` : need > have + 1e-6 ? "On the way" : need ? "Enough" : "");
      cls(row, "is-short", short > 0);
      if (part === "ram") {
        const m = row.querySelector(".mood");
        set(m, s.ram < 0.8 ? "Cheap right now" : s.ram > 1.35 ? "Dear right now" : "");
        cls(m, "is-good", s.ram < 0.8);
        cls(m, "is-poor", s.ram > 1.35);
      }
      // Nothing to choose while there's enough.
      const quiet = app.qty === "need" && !short;
      hide(row.querySelector(".ways"), quiet);
      if (!quiet) for (const b of row.querySelectorAll(".way")) {
        const id = b.dataset.opt;
        const open = R.open(s, id);
        hide(b, !open);
        if (!open) continue;
        const n = amount(s, id);
        const show = n || 1;
        const wait = R.waitOf(s, id);
        set(b.querySelector(".c1"), `${n && n === short && app.qty === "need" ? "" : `${mw(show)}, `}${money(show * R.costOf(s, id))}`);
        set(b.querySelector(".c2"), `+${money(show * R.runOf(s, id, s.own[id] + show))} a month, here in ${months(wait)}`);
        off(b, s.over || !n || n > (typeof app.qty === "string" ? R.wise(s, id) : R.most(s, id)));
      }
      const orders = s.orders.filter((o) => C.OPTIONS[o.opt].part === part).sort((x, y) => x.left - y.left);
      const hurry = row.querySelector(".hurry");
      hide(hurry, !orders.length || s.stage < 3);
      if (orders.length) {
        const can = orders.find(R.canChase);
        const o = can ?? orders[0];
        set(hurry, `${can ? "Hurry: " : ""}${mw(o.n)} in ${months(o.left)}`);
        off(hurry, !can);
      }
      const lease = leaseOf(part);
      const n = lease ? R.spareLease(s, lease) : 0;
      const back = row.querySelector(".back");
      hide(back, !n);
      if (n) set(back, `End ${mw(n)} of leases, save ${money(n * R.runOf(s, lease))} a month`);
    }
    hide($("all"), !s.up.buyer);
    if (s.up.buyer) {
      const plan = R.plan(s);
      const lack = R.PART_IDS.some((p) => R.short(s, p));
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
      // Choices close up once there's enough, so a quick second tap could land on the next part's.
      if (performance.now() - bought < 300) return;
      bought = performance.now();
      const n = amount(s, way.dataset.opt);
      if (R.order(s, way.dataset.opt, n)) say(`Ordered ${mw(n)} of ${C.PARTS[C.OPTIONS[way.dataset.opt].part].short}.`);
      render();
      if (!way.offsetParent) $("advice").focus({ preventScroll: true });
      return;
    }
    if (hurry) {
      const part = hurry.closest(".part").dataset.part;
      const o = s.orders.filter((x) => C.OPTIONS[x.opt].part === part && R.canChase(x)).sort((x, y) => x.left - y.left)[0];
      if (o) R.chase(s, o.id);
    } else if (back) {
      const id = leaseOf(back.closest(".part").dataset.part);
      R.handBack(s, id, R.spareLease(s, id));
    } else return;
    render();
  });
  $("all").addEventListener("click", () => { if (R.orderAll(S())) say("Ordered everything you can."); render(); });
  /* ---------- money ---------- */

  $("bills").innerHTML = ["Customers pay", "Late fees", "Running costs", "Interest", "Company worth", "Your share"].map((x) => `<div><dt>${x}</dt><dd></dd></div>`).join("");
  function renderMoney() {
    const s = S();
    const f = s.now;
    const rows = $("bills").querySelectorAll("dd");
    [f.sales, -f.fines, -f.run, -f.interest].forEach((x, i) => { set(rows[i], money(x)); hide(rows[i].parentNode, i === 1 && !f.fines); });
    set(rows[4], money(R.worth(s)));
    set(rows[5], `${Math.round(s.stake * 100)}%`);
    const r = Math.min(s.debt, Math.max(0, s.cash));
    set($("repay"), r > 0.05 ? `Pay back ${money(r)} of debt` : "Pay back debt");
    off($("repay"), s.over || r <= 0.05);
    const sells = R.canSell(s);
    set($("sell"), sells ? `Sell some shares for ${money(R.worth(s) * s.stake * 0.1)}` : "No more shares to sell safely");
    off($("sell"), !sells);
    const l = R.lender(s);
    set($("terms"), `You borrow as you spend, at ${+(l.rate * 100).toFixed(1)}% a year.`);
  }
  $("repay").addEventListener("click", () => { R.repay(S(), S().cash); render(); });
  Playset.confirm($("sell"), { again: "Tap again to sell them", onConfirm: () => { R.sell(S()); render(); } });

  /** Cash less debt, month by month, against the waterline. */
  let drawn = "";
  function renderSea() {
    const s = S();
    const net = s.cash - s.debt;
    const key = `${s.past.length} ${net.toPrecision(3)}`;
    if (key === drawn) return;
    drawn = key;
    const all = [10, ...s.past.map((p) => p[0] - p[1]), net];
    const hi = Math.max(...all, 1);
    const lo = Math.min(...all, -1);
    const pad = (hi - lo) * 0.12;
    const y = (v) => 6 + ((hi + pad - v) / (hi - lo + 2 * pad)) * 98;
    const x = (i) => (i / Math.max(1, all.length - 1)) * 288 + 2;
    const line = all.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
    const zero = y(0).toFixed(1);
    $("sea-water").setAttribute("d", `M0 ${zero}H300V110H0z`);
    $("sea-under").setAttribute("d", `${line}L${x(all.length - 1)} ${zero}L${x(0)} ${zero}z`);
    $("sea-line").setAttribute("d", line);
    $("sea-top").setAttribute("d", `M0 ${zero}H300`);
    $("boat").style.left = `${x(all.length - 1) / 3}%`;
    $("boat").style.top = `${(y(net) / 110) * 100}%`;
    cls($("boat"), "is-dry", net >= 0);
    cls($("depth"), "is-low", net < 0);
    set($("depth"), net >= 0 ? `${money(net)} above water` : `${money(-net)} under water`);
  }

  /* ---------- growing ---------- */

  function shopRow(id, name, what) {
    return make(`<button type="button" class="item"><span class="t"><b>${name}</b> <span class="lv"></span></span><span class="cost"></span><span class="d">${what}</span></button>`);
  }
  function renderGrow() {
    const s = S();
    sync($("staff"), Object.keys(C.STAFF).map((id) => ({ id })), ({ id }) => shopRow(id, C.STAFF[id].name, C.STAFF[id].each), (el, { id }) => {
      const full = s.staff[id] >= C.STAFF[id].max;
      set(el.querySelector(".lv"), s.staff[id] ? `× ${s.staff[id]}` : "");
      set(el.querySelector(".cost"), full ? "All hired" : money(R.hireCost(s, id)));
      off(el, s.over || full || R.hireCost(s, id) > R.room(s));
    });
    const ups = Object.keys(C.UPGRADES).filter((id) => !s.up[id] && (s.best ?? 0) >= C.UPGRADES[id].at).slice(0, 4).map((id) => ({ id }));
    sync($("upgrades"), ups, ({ id }) => shopRow(id, C.UPGRADES[id].name, C.UPGRADES[id].what), (el, { id }) => {
      set(el.querySelector(".cost"), money(C.UPGRADES[id].cost));
      off(el, s.over || C.UPGRADES[id].cost > R.room(s));
    });
    const next = Object.values(C.UPGRADES).find((u) => u.at > (s.best ?? 0));
    set($("nextup"), next ? `More when you run ${mw(next.at)}.` : "");
    sync($("autos"), Object.keys(C.UPGRADES).filter((id) => C.UPGRADES[id].auto && s.up[id]).map((id) => ({ id })), ({ id }) => make(`<label class="ps-switch"><input type="checkbox" data-auto="${id}" />${{ cfo: "Pay down debt", coo: "Order what we need", cro: "Sign good offers" }[id]}</label>`), (el, { id }) => {
      const i = el.querySelector("input");
      if (i.checked !== s.auto[id]) i.checked = s.auto[id];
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
      case "renewed": return `${n.name} renewed ${mw(n.mw)} at today’s price.`;
      case "ended": return `${n.name}’s contract ended, and they moved on.`;
      case "missed": return `You’re late for ${n.name}. Your reputation took a knock.`;
      case "quit": return `${n.name} got tired of waiting and left. Your reputation took a knock.`;
      case "sold": return `You sold a tenth of your shares for ${money(n.n)}.`;
      case "rescue": return `You ran out of money. Investors put in ${money(n.n)} and took a quarter of your shares.`;
      case "fired": return "The board thanked you for your service.";
      case "goal": return `${C.GOALS[n.id].name}! ${C.GOALS[n.id].what}.`;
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
    if (["missed", "quit", "ended", "goal"].includes(top.what) || top.after) { flash = tell(top); flashUntil = performance.now() + 4500; }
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
  function advice(s) {
    if (s.over) return "";
    if (waiting(s)) return s.desk.length ? "Your old roommate needs computers for a chatbot. It’s a start." : "Tap Pitch until someone makes an offer.";
    if (!app.speed) return "Paused. You can still sign and order.";
    const need = R.PART_IDS.filter((p) => R.short(s, p));
    if (s.goals.live === undefined) {
      if (need.length) return need.length === 5 ? "Order one of each." : `${need.length} more to order.`;
      return "It’s all on the way. Pitch for your next customer.";
    }
    if (!s.books.length) return s.desk.length ? "Sign someone." : "Pitch for a customer.";
    const months = s.now.profit < 0 ? R.room(s) / -s.now.profit : 99;
    if (months < 4) return "You’re almost out of money. Sign someone, sell shares, or end some leases.";
    const late = s.books.filter((c) => c.due <= s.t && c.served < 0.995).length;
    if (need.length) return `${late ? "You’re late! " : ""}Build ${need.length === 5 ? "all five parts" : need.map((p) => C.PARTS[p].short).join(", ").replace(/, ([^,]*)$/, " and $1")} for your contracts.`;
    if (late) return "You’re late! Hurry your orders.";
    if (s.desk.some((o) => o.big)) return "Someone enormous has called. Can you build it in time?";
    if (s.own.gpuLease >= 1 && s.now.profit > 0 && R.wise(s, "gpuBuy") >= s.own.gpuLease) return "Leases are eating your profit. Under Build, choose Ahead and buy your own GPUs.";
    if (s.desk.length) return "You have what you need. Sign someone.";
    return "You have what you need. Pitch for more.";
  }

  /** The clock waits for the first contract, so there's time to look around. */
  const waiting = (s) => s.t === 0 && s.goals.sign === undefined;

  function render() {
    const s = S();
    if (!s) return;
    set($("date"), R.date(s.t));
    // The game opens up as it goes: an offer, building, pitching, money, then hiring. It never closes again.
    const live = s.goals.live;
    s.stage = Math.max(s.stage ?? 0, waiting(s) ? 0 : live !== undefined ? (s.t >= live + 1.5 ? 4 : 3) : s.t >= 3 || !R.PART_IDS.some((p) => R.short(s, p)) ? 2 : 1);
    if ($("game").dataset.stage !== String(s.stage)) $("game").dataset.stage = s.stage;
    set($("s-room"), money(R.room(s)));
    set($("s-debt"), money(s.debt));
    set($("s-profit"), (s.now.profit > 0 ? "+" : "") + money(s.now.profit));
    cls($("s-profit"), "is-good", s.now.profit > 0);
    cls($("s-profit"), "is-poor", s.now.profit < 0);
    set($("name"), s.name ?? "ChipBraid");
    renderSell();
    renderRep();
    renderBuild();
    renderMoney();
    renderSea();
    renderGrow();
    renderBanner();
    renderTabs();
    renderTip();
    set($("advice"), tip || s.over ? "" : performance.now() < flashUntil ? flash : app.set.advice ? advice(s) : ""); // one thing to read at a time
  }

  /* Something that needs an answer, or the end. */
  let shown = "";
  function renderBanner() {
    const s = S();
    const what = s.over ? "over" : s.rescues > (app.told ?? 0) ? `r${s.rescues}` : s.goals.trillion !== undefined && !app.won ? "won" : s.event ? `e${s.event.id}${s.event.until}` : "";
    const k = R.kit(s);
    if (what !== shown) {
      const had = $("banner").contains(document.activeElement);
      shown = what;
      if (!what) $("banner").replaceChildren();
      else if (what === "over") {
        $("banner").innerHTML = `<section class="card is-over"><h2 tabindex="-1">The board has replaced you as CEO</h2><p>The new one says ${esc(s.name ?? "ChipBraid")} will “return to its roots”. You lasted until ${R.date(s.t)}, reached ${mw(s.best)}, and leave with ${money(R.fortune(s))} in shares.</p><p>Next time, buy sooner and lease less.</p><button type="button" class="ps-btn--primary" data-end="again">Found another company</button></section>`;
      } else if (what === "won") {
        if (app.best === null || s.goals.trillion < app.best) app.best = s.goals.trillion;
        $("banner").innerHTML = `<section class="card is-won"><h2 tabindex="-1">${esc(s.name ?? "ChipBraid")} is worth a trillion dollars</h2><p>It took until ${R.date(s.goals.trillion)}. At the worst of it you were ${money(-s.deepest)} under water. Your ${Math.round(s.stake * 100)}% is worth ${money(R.fortune(s))}, and your old roommate would like to talk about the friends and family rate.</p><div class="ps-row ps-row--start"><button type="button" class="ps-btn--primary" data-end="on">Keep going</button><button type="button" data-end="again">Found another company</button></div></section>`;
        save();
      } else if (what[0] === "r") {
        $("banner").innerHTML = `<section class="card is-over"><h2 tabindex="-1">You ran out of money</h2><p>New investors put in ${money(s.rescued)} and took a quarter of your shares. You own ${Math.round(s.stake * 100)}% now. Under 20%, the board replaces you.</p><button type="button" data-end="told">Understood</button></section>`;
      } else {
        const e = s.event;
        const def = C.EVENTS[e.id];
        $("banner").innerHTML = `<section class="card"><h2 tabindex="-1">${def.title}</h2><p>${esc(def.text(e, k))}</p><div class="answers">${def.choices.map((c, i) => `<button type="button" data-answer="${i}"><b>${c.name}</b><span>${esc(c.tip(e, k))}</span></button>`).join("")}</div><i class="track"><i></i></i></section>`;
        say(`${def.title}. ${def.text(e, k)}`);
      }
      if (what === "over" || what === "won") { say($("banner").querySelector("h2").textContent); $("banner").querySelector("h2").focus({ preventScroll: true }); scrollTo(0, 0); } else if (had) $("advice").focus({ preventScroll: true });
    }
    if (s.event && what[0] === "e") {
      $("banner").querySelector(".track > i").style.transform = `scaleX(${Math.max(0, (s.event.until - s.t) / 2.5)})`;
      hide($("banner").querySelector(".track"), app.set.pause);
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

  const tabs = Playset.choice($("tabs"), { label: "What to look at", value: app.tab, options: [{ id: "sell", name: "Sell" }, { id: "build", name: "Build" }, { id: "money", name: "Money" }, { id: "grow", name: "Grow" }], onPick: (id) => go(id) });
  function go(id) { app.tab = id; tabs.set(id); $("game").dataset.tab = id; save(); render(); scrollTo(0, 0); }
  // Each tab has a picture, and a count of what's waiting there.
  const TAB = {
    sell: '<path d="M4 5h16v11H9l-5 4z" /><path d="M8.5 10.5h7" />',
    build: ICON.space,
    money: '<path d="M3 17l5.5-6 4 3.5L21 6" /><path d="M15.5 6H21v5.5" />',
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
      Object.keys(C.UPGRADES).filter((id) => !s.up[id] && (s.best ?? 0) >= C.UPGRADES[id].at).slice(0, 4).filter((id) => C.UPGRADES[id].cost <= room).length,
    ];
    const what = [["offer", "offers"], ["part short", "parts short"], ["", ""], ["upgrade you can afford", "upgrades you can afford"]];
    [...$("tabs").children].forEach((b, i) => {
      const badge = b.querySelector(".badge");
      hide(badge, !n[i]);
      if (badge.dataset.n !== String(n[i])) { badge.dataset.n = n[i]; badge.innerHTML = `${n[i]}<span class="ps-sr-only"> ${what[i][n[i] === 1 ? 0 : 1]}</span>`; }
    });
  }
  /* ---------- tips ----------
     A line or two the first time each new thing turns up, and never again. */
  const TIPS = [
    { id: "build", tab: "build", at: ".part.is-short .ways", when: (s) => s.stage >= 1, past: (s) => s.stage >= 2, name: "Build it", text: "Every contract needs all five parts. Leasing is cheap today. Buying is cheap every month after." },
    { id: "pitch", tab: "sell", at: "#pitch", when: (s) => s.stage >= 2, past: (s) => s.desk.length || s.books.length > 1 || s.stage > 2, name: "Find more customers", text: "Your parts are on the way. Tap Pitch for the next offer, and sign what you can build in time." },
    { id: "low", tab: "money", at: "#sell", when: (s) => s.stage >= 3 && s.now.profit < 0 && R.room(s) / -s.now.profit < 5, name: "Money’s running low", text: "Selling shares brings in cash. If you run out, investors save you and take a quarter of the company." },
    { id: "money", tab: "money", at: ".sea", when: (s) => s.stage >= 3, name: "You’re live!", text: "Money’s coming in. The chart is your cash less your debt. Being under water for years is normal." },
    { id: "grow", tab: "grow", at: "#staff", when: (s) => s.stage >= 4, name: "Get some help", text: "Hire people and buy upgrades here. More turn up as you grow." },
    { id: "rename", tab: "sell", at: "#rename-open", when: (s) => s.stage >= 4 && s.rep < 30, name: "A bad name", text: "You can pay to rename the company. Everyone forgets, and your reputation starts over." },
    { id: "rep", tab: "sell", at: "#rep", when: (s) => s.stage >= 4 && (Math.abs(s.rep - 50) > 8 || s.t > s.goals.live + 4), name: "Your reputation", text: "Deliver on time and offers get better and chips get cheaper. Miss a date and it’s the reverse." },
    { id: "hurry", tab: "build", at: ".hurry:not([hidden])", when: (s) => s.stage >= 4 && s.orders.some(R.canChase), name: "Hurry", text: "Tap Hurry, up to three times, to get an order here sooner." },
    { id: "jobs", tab: "sell", at: ".offer .job", when: (s) => s.stage >= 4 && s.desk.some((o) => o.job !== "chat"), name: "Customers differ", text: "The corner of an offer shows what it needs extra of: GPUs, CPUs or RAM." },
    { id: "back", tab: "build", at: ".back:not([hidden])", when: (s) => R.PART_IDS.some((p) => leaseOf(p) && R.spareLease(s, leaseOf(p)) > 0), name: "Spare leases", text: "You have more than you need. End a lease and you stop paying for it." },
    { id: "ahead", tab: "build", at: "#qty", when: (s) => (s.best ?? 0) >= 5, name: "Build ahead", text: "Need orders just enough. Ahead orders extra of your own, so slow, cheap things are ready in time." },
    { id: "big", tab: "sell", at: ".offer.is-big", when: (s) => s.desk.some((o) => o.big), past: (s) => !s.desk.some((o) => o.big), name: "A giant calls", text: "It’s a lot to build, and it pays well. Passing is fine: another will call." },
    { id: "auto", tab: "grow", at: "#autos", when: (s) => Object.keys(C.UPGRADES).some((id) => C.UPGRADES[id].auto && s.up[id]), name: "It runs itself", text: "Your new hire is at work. The switch under Grow turns that off." },
  ];
  let tip = null;
  let quiet = 0; // when the next tip may come, so they don't arrive in a pile
  function renderTip() {
    const s = S();
    // A game from before there were tips already knows most of this.
    app.tips ??= Object.fromEntries(TIPS.filter((t) => s.t > 1 && !["ahead", "big", "rep", "rename"].includes(t.id) && t.when(s)).map((t) => [t.id, 1]));
    if (tip?.past?.(s)) read();
    const busy = s.over || shown !== "" || !app.set.tips;
    const next = busy ? null : tip ?? (performance.now() < quiet ? null : TIPS.find((t) => !app.tips[t.id] && t.when(s) && !t.past?.(s)) ?? null);
    if (next && next !== tip) say(`${next.name}. ${next.text}`);
    if (busy) tip = null;
    else tip = next;
    const el = $("tip");
    if (!tip && el.contains(document.activeElement)) $("advice").focus({ preventScroll: true });
    hide(el, !tip);
    if (tip) {
      set($("tip-name"), tip.name);
      set($("tip-text"), tip.text);
      set($("tip-ok"), elsewhere() ? "Show me" : "Got it");
    }
    // Point at the thing itself, or at the tab it's under.
    const target = !tip ? null : elsewhere() ? $("tabs").children[Object.keys(TAB).indexOf(tip.tab)] : document.querySelector(tip.at);
    for (const x of document.querySelectorAll(".is-new")) if (x !== target) x.classList.remove("is-new");
    if (target) cls(target, "is-new", true);
  }
  const elsewhere = () => tip.tab !== app.tab && $("tabs").checkVisibility();
  function read() { app.tips[tip.id] = 1; tip = null; quiet = performance.now() + 5000; save(); }
  $("tip-ok").addEventListener("click", () => {
    if (!tip) return;
    if (elsewhere()) {
      go(tip.tab);
      document.querySelector(tip.at)?.scrollIntoView({ block: "center" });
    } else { read(); render(); }
  });

  $("game").dataset.tab = app.tab;
  for (const h of document.querySelectorAll("#game .cols h2")) h.tabIndex = -1;

  /* ---------- starting and stopping ---------- */

  /** A new ChipBraid, from the first day. */
  function begin() {
    app.s = R.found(Math.floor(Math.random() * 2 ** 31));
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
    drawn = logged = sizes = "";
    shown = "?";
    app.qty = "need";
    flashUntil = 0;
    set($("best"), app.best === null ? "" : `Your fastest trillion: ${R.date(app.best)}.`);
    render();
    save();
    scrollTo(0, 0);
  }

  document.addEventListener("keydown", (e) => {
    if (!S() || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || e.target.closest?.("input, summary")) return;
    if (e.key === " " && !e.target.closest("button")) { e.preventDefault(); setSpeed(app.speed ? 0 : before); } else if (e.key.toLowerCase() === "p" && !e.repeat) $("pitch").click();
  });

  /* Time goes by only while someone's looking. */
  let last = 0;
  let owed = 0;
  let savedAt = 0;
  setInterval(() => {
    const at = performance.now();
    const gone = Math.min(0.3, (at - last) / 1000);
    last = at;
    const s = S();
    if (!s || !app.speed || s.over || waiting(s) || document.hidden || document.querySelector("dialog[open]")) return;
    if (app.set.pause && s.event) return;
    owed += (gone * app.speed) / MONTH;
    while (owed >= 0.01) {
      if (app.set.pause && s.event) { owed = 0; scrollTo(0, 0); break; } R.step(s, Math.min(owed, 0.05)); owed -= Math.min(owed, 0.05); }
    render();
    if (at - savedAt > 5000) { savedAt = at; save(); }
  }, 100);
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
  addEventListener("pagehide", save);

  try { if (S()) show(); else begin(); } catch (e) { begin(); } // a save that no longer fits: start afresh
  window.RackApp = { app, render, show, begin, setSpeed };
})();
