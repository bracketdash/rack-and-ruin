/* Rack and Ruin: the page. The rules are in company.js, and what there is to buy is in catalog.js. */
(function () {
  "use strict";
  const R = Rack;
  const C = RackCatalog;
  const $ = (id) => document.getElementById(id);
  const KEY = "rack-and-ruin";
  const MONTH = 10; // seconds in a month at normal speed
  const { money, mw } = R;
  const IDEAS = ["Hot Aisle", "Cumulus & Sons", "Big Warm Room", "Probably Compute", "Rackety", "Fan Noise", "Second Mortgage Cloud", "Megawatt Season"];

  const saved = Playset.store.read(KEY, {});
  const app = { s: saved.s?.v === 1 ? saved.s : null, name: String(saved.name || ""), speed: [0, 1, 2, 3].includes(saved.speed) ? saved.speed : 1, qty: "need", tab: ["sell", "build", "money", "grow"].includes(saved.tab) ? saved.tab : "sell", best: saved.best ?? null, told: saved.told ?? 0, won: !!saved.won };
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

  const OPEN_JOB = { training: "GPUs", chat: "RAM", agents: "CPUs" };
  function offerCard() {
    return make(`<article class="offer"><div class="who"><b></b><span class="job"></span></div><p class="terms"></p><p class="terms when"></p><div class="ps-row ps-row--nowrap"><button type="button" class="ps-btn--primary ps-btn--sm" data-do="sign">Sign</button><button type="button" class="ps-btn--quiet ps-btn--sm" data-do="pass">Pass</button><span class="price"></span></div></article>`);
  }
  function renderSell() {
    const s = S();
    const full = s.desk.length >= R.DESK;
    set($("pitch-what"), full ? "Your desk is full: talk the prices up" : `to bring in an offer${s.up.demo ? " · counts double" : ""}`);
    $("pitch-fill").style.transform = `scaleX(${full ? 1 : s.pitch})`;
    set($("desk-n"), `${s.desk.length} of ${R.DESK}`);
    hide($("desk-empty"), s.desk.length > 0);
    sync($("desk"), s.desk, offerCard, (el, o) => {
      const going = o.price / (R.rate(s.t) * C.JOBS[o.job].price * R.priceUp(s));
      set(el.querySelector("b"), o.name);
      set(el.querySelector(".job"), `${C.JOBS[o.job].name}: more ${OPEN_JOB[o.job]}`);
      set(el.querySelector(".terms"), `${mw(o.mw)} for ${o.months} months, ${money(o.mw * o.price)} a month`);
      set(el.querySelector(".when"), `Due ${o.due} months after you sign${o.deposit ? `, ${money(o.deposit * o.mw * o.price)} up front` : ""}`);
      const p = el.querySelector(".price");
      set(p, going > 1.06 ? "Pays well" : going < 0.95 ? "Pays little" : "Fair price");
      cls(p, "is-good", going > 1.06);
      cls(p, "is-poor", going < 0.95);
      const b = el.querySelector("[data-do=sign]");
      if (!b.hasAttribute("aria-label")) { b.setAttribute("aria-label", `Sign ${o.name}`); el.querySelector("[data-do=pass]").setAttribute("aria-label", `Pass on ${o.name}`); }
    });
    const booked = s.books.reduce((n, c) => n + c.mw, 0);
    set($("books-n"), s.books.length ? `${s.books.length}, ${mw(booked)}` : "");
    hide($("books-empty"), s.books.length > 0);
    const list = s.books.slice().sort((a, b) => a.served - b.served || a.due - b.due).slice(0, 40);
    sync($("books"), list, () => make('<div class="book"><b></b><span class="amount"></span><span class="state"></span><i class="track"><i></i></i></div>'), (el, c) => {
      const done = c.served >= 0.995;
      const late = c.due <= s.t && !done;
      set(el.querySelector("b"), c.name);
      set(el.querySelector(".amount"), `${mw(c.mw)} ${C.JOBS[c.job].name.toLowerCase()}`);
      set(el.querySelector(".state"), late ? `Late: ${Math.floor(c.served * 100)}% served` : done ? `${money(c.mw * c.price)}/mo, ${months(c.left)} left` : `Due in ${months(c.due - s.t)}`);
      cls(el, "is-late", late);
      cls(el, "is-on", done);
      el.querySelector(".track > i").style.transform = `scaleX(${done ? c.left / c.months : c.served})`;
    });
  }
  $("pitch").addEventListener("click", (e) => {
    const s = S();
    if (!s || s.over) return;
    const n = s.desk.length;
    R.click(s);
    if (!Playset.calm()) {
      const dot = make(`<i class="pop" aria-hidden="true">${s.desk.length > n ? "An offer!" : s.up.demo ? "+2" : "+1"}</i>`);
      const box = $("pitch").getBoundingClientRect();
      dot.style.left = `${e.detail ? ((e.clientX - box.left) / box.width) * 100 : 50}%`;
      if ($("pitch").querySelectorAll(".pop").length < 12) { $("pitch").append(dot); dot.addEventListener("animationend", () => dot.remove()); }
    }
    renderSell();
  });
  $("desk").addEventListener("click", (e) => {
    const b = e.target.closest("[data-do]");
    if (!b) return;
    const id = +b.closest(".offer").dataset.id;
    if (b.dataset.do === "sign") R.sign(S(), id);
    else R.pass(S(), id);
    render();
  });

  /* ---------- building ---------- */

  let sizes = "";
  function renderSizes() {
    const s = S();
    const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, s.best ?? 1))) - 1);
    const list = [p, p * 10, p * 100];
    if (list.join() === sizes) return;
    sizes = list.join();
    if (app.qty !== "need" && !list.includes(app.qty)) app.qty = list.reduce((a, b) => (Math.abs(b - app.qty) < Math.abs(a - app.qty) ? b : a));
    const el = document.createElement("div");
    $("qty").replaceChildren(el);
    Playset.choice(el, { label: "How much to order", value: app.qty, options: [{ id: "need", name: "What I need" }, ...list.map((n) => ({ id: n, name: mw(n) }))], onPick: (id) => { app.qty = id; render(); } });
  }
  for (const part of R.PART_IDS) {
    const row = make(`<article class="part" data-part="${part}">
      <div class="head">${icon(part)}<h3>${C.PARTS[part].name}</h3><span class="mood"></span><b class="flag"></b></div>
      <div class="gauge"><div class="bar"><i class="got"></i><i class="soon"></i><i class="mark"></i></div>
      <p class="count"></p>
      <button type="button" class="ps-btn--sm back" hidden></button></div>
      <div class="ways">${Object.keys(C.OPTIONS).filter((id) => C.OPTIONS[id].part === part).map((id) => `<button type="button" class="way" data-opt="${id}"><b>${C.OPTIONS[id].verb}</b><span class="c1"></span><span class="c2"></span></button>`).join("")}</div>
    </article>`);
    $("parts").append(row);
  }
  /** How many MW a tap on this would order. */
  function amount(s, id) {
    if (app.qty !== "need") return app.qty;
    const n = R.short(s, C.OPTIONS[id].part);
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
      set(row.querySelector(".count"), `${mw(have)} here${soon ? `, ${mw(soon)} on the way` : ""}. Contracts need ${need ? mw(need) : "none yet"}.`);
      const flag = row.querySelector(".flag");
      set(flag, short ? `Short ${mw(short)}` : need > have + 1e-6 ? "Waiting" : need ? "Covered" : "");
      cls(row, "is-short", short > 0);
      if (part === "ram") {
        const m = row.querySelector(".mood");
        set(m, s.ram < 0.8 ? "Cheap right now" : s.ram > 1.35 ? "Dear right now" : "");
        cls(m, "is-good", s.ram < 0.8);
        cls(m, "is-poor", s.ram > 1.35);
      }
      for (const b of row.querySelectorAll(".way")) {
        const id = b.dataset.opt;
        const open = R.open(s, id);
        hide(b, !open);
        if (!open) continue;
        const n = amount(s, id);
        const show = n || 1;
        set(b.querySelector(".c1"), `${mw(show)} for ${money(show * R.costOf(s, id))}`);
        set(b.querySelector(".c2"), `then ${money(show * R.runOf(s, id, s.own[id] + show))}/mo, in ${R.waitOf(s, id).toFixed(R.waitOf(s, id) < 9.95 ? 1 : 0).replace(".0", "")} mo`);
        off(b, s.over || !n || n > (app.qty === "need" ? R.wise(s, id) : R.most(s, id)));
      }
      const lease = leaseOf(part);
      const n = lease ? R.spareLease(s, lease) : 0;
      const back = row.querySelector(".back");
      hide(back, !n);
      if (n) set(back, `Hand back ${mw(n)} of leases, save ${money(n * R.runOf(s, lease))}/mo`);
    }
    const list = s.orders.slice().sort((a, b) => a.left - b.left);
    set($("orders-n"), list.length ? String(list.length) : "");
    hide($("orders-empty"), list.length > 0);
    sync($("orders"), list.slice(0, 8), (o) => make(`<div class="order">${icon(C.OPTIONS[o.opt].part)}<span class="what"></span><button type="button" class="ps-btn--sm">Hurry</button><i class="track"><i></i></i></div>`), (el, o) => {
      set(el.querySelector(".what"), `${mw(o.n)} of ${C.PARTS[C.OPTIONS[o.opt].part].short}, ${months(o.left)}`);
      const b = el.querySelector("button");
      if (!b.hasAttribute("aria-label")) b.setAttribute("aria-label", `Hurry ${mw(o.n)} of ${C.PARTS[C.OPTIONS[o.opt].part].short}`);
      off(b, !R.canChase(o));
      el.querySelector(".track > i").style.transform = `scaleX(${1 - o.left / o.total})`;
    });
  }
  const leaseOf = (part) => Object.keys(C.OPTIONS).find((id) => C.OPTIONS[id].part === part && C.OPTIONS[id].lease);
  $("parts").addEventListener("click", (e) => {
    const s = S();
    const way = e.target.closest(".way");
    const back = e.target.closest(".back");
    if (way) {
      const n = amount(s, way.dataset.opt);
      if (R.order(s, way.dataset.opt, n)) say(`Ordered ${mw(n)} of ${C.PARTS[C.OPTIONS[way.dataset.opt].part].short}.`);
    } else if (back) {
      const id = leaseOf(back.closest(".part").dataset.part);
      R.handBack(s, id, R.spareLease(s, id));
    } else return;
    render();
  });
  $("orders").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) { R.chase(S(), +b.parentNode.dataset.id); renderBuild(); }
  });

  /* ---------- money ---------- */

  $("bills").innerHTML = ["Contracts", "Sold by the hour", "Late fees", "Running costs", "Interest"].map((x) => `<div><dt>${x}</dt><dd></dd></div>`).join("");
  const lump = (s) => Math.max(1, (R.limit(s) - s.debt) / 4);
  function renderMoney() {
    const s = S();
    const f = s.now;
    const rows = $("bills").querySelectorAll("dd");
    [f.sales - f.spot, f.spot, -f.fines, -f.run, -f.interest].forEach((x, i) => { set(rows[i], money(x)); hide(rows[i].parentNode, i === 2 && !f.fines); });
    const left = Math.max(0, R.limit(s) - s.debt);
    const b = Math.min(left, lump(s));
    set($("borrow"), b > 0.05 ? `Borrow ${money(b)}` : "Borrow");
    off($("borrow"), s.over || b <= 0.05);
    const r = Math.min(s.debt, Math.max(0, s.cash));
    set($("repay"), r > 0.05 ? `Pay back ${money(r)}` : "Pay back");
    off($("repay"), s.over || r <= 0.05);
    const sells = R.canSell(s);
    set($("sell"), sells ? `Sell a tenth of your shares for ${money(R.worth(s) * s.stake * 0.1)}` : "You can’t sell more shares safely");
    off($("sell"), !sells);
    const l = R.lender(s);
    set($("terms"), `${l.name} asks ${+(l.rate * 100).toFixed(1)}% a year. You own ${Math.round(s.stake * 100)}% of the company, worth ${money(R.fortune(s))}.`);
  }
  $("borrow").addEventListener("click", () => { R.borrow(S(), lump(S())); render(); });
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
    const ups = Object.keys(C.UPGRADES).filter((id) => !s.up[id] && (s.best ?? 0) >= C.UPGRADES[id].at).map((id) => ({ id }));
    sync($("upgrades"), ups, ({ id }) => shopRow(id, C.UPGRADES[id].name, C.UPGRADES[id].what), (el, { id }) => {
      set(el.querySelector(".cost"), money(C.UPGRADES[id].cost));
      off(el, s.over || C.UPGRADES[id].cost > R.room(s));
    });
    const next = Object.values(C.UPGRADES).find((u) => u.at > (s.best ?? 0));
    set($("nextup"), next ? `Next at ${mw(next.at)} running: ${next.name.toLowerCase()}.` : "");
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
    renderLog();
  }
  $("staff").addEventListener("click", (e) => { const b = e.target.closest(".item"); if (b) { R.hire(S(), b.dataset.id); render(); } });
  $("upgrades").addEventListener("click", (e) => { const b = e.target.closest(".item"); if (b) { const id = b.dataset.id; if (R.upgrade(S(), id)) say(`${C.UPGRADES[id].name}: done.`); render(); } });
  $("autos").addEventListener("change", (e) => { S().auto[e.target.dataset.auto] = e.target.checked; });

  function tell(n) {
    switch (n.what) {
      case "arrived": return `${mw(n.n)} of ${C.PARTS[C.OPTIONS[n.opt].part].short} arrived.`;
      case "renewed": return `${n.name} renewed ${mw(n.mw)} at today’s price.`;
      case "ended": return `${n.name}’s contract ended, and they moved on.`;
      case "quit": return `${n.name} got tired of waiting and left.`;
      case "sold": return `You sold a tenth of your shares for ${money(n.n)}.`;
      case "rescue": return `You ran out of money. Investors put in ${money(n.n)} and took a quarter of your shares.`;
      case "fired": return "The board thanked you for your service.";
      case "goal": return `${C.GOALS[n.id].name}! ${C.GOALS[n.id].what}.`;
      case "event": return n.after || `${C.EVENTS[n.id].title}: ${C.EVENTS[n.id].choices[n.choice].name.toLowerCase().replace(/!$/, "")}.`;
    }
    return "";
  }
  let logged = "";
  function renderLog() {
    const s = S();
    const top = s.news[0];
    const key = top ? `${top.t} ${top.what} ${s.news.length} ${top.n ?? ""}${top.id ?? ""}` : "none";
    if (key === logged) return;
    const first = logged === "";
    logged = key;
    $("log").innerHTML = s.news.map((n) => `<li><span>${R.date(n.t)}</span> ${esc(tell(n))}</li>`).join("");
    if (!first && top && top.what !== "arrived") say(tell(top));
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
    if (!app.speed) return "Paused. You can still sign, order and hire.";
    const need = R.PART_IDS.filter((p) => R.short(s, p));
    const names = (list) => list.map((p) => C.PARTS[p].short).join(list.length > 2 ? ", " : " and ").replace(/, ([^,]*)$/, " and $1");
    if (!s.books.length && s.desk.length) return "Sign a contract. Lenders will lend against it.";
    if (!s.books.length) return "Pitch until someone makes an offer.";
    const months = s.now.profit < 0 ? R.room(s) / -s.now.profit : 99;
    if (months < 4) return `At this rate your money lasts ${months < 1 ? "less than a month" : months < 2 ? "a month or so" : `${Math.floor(months)} months`}. Sign something, sell shares, or hand back leases.`;
    const late = s.books.filter((c) => c.due <= s.t && c.served < 0.995).length;
    if (need.length) return `${late ? `${late === 1 ? "A contract is" : `${late} contracts are`} late. ` : ""}You’re short of ${names(need)}.${need.every((p) => !Object.keys(C.OPTIONS).some((id) => C.OPTIONS[id].part === p && R.open(s, id) && R.wise(s, id) >= 1)) ? " What money you have left has to cover the bills." : ""}`;
    if (late) return "You’re late with a contract, but what it needs is on the way. Hurry the orders along.";
    if (s.orders.length && s.books.some((c) => c.served < 0.995)) return "Everything you need is on the way. Hurry it along, or find the next customer.";
    if (s.own.gpuLease >= 1 && s.now.profit > 0 && R.wise(s, "gpuBuy") >= s.own.gpuLease) return "Every contract is covered, but you still lease GPUs. Pick a size, buy your own, then hand the leases back.";
    if (s.desk.length) return "Every contract is covered. Time to sign another.";
    return "Every contract is covered. Pitch for more.";
  }

  function render() {
    const s = S();
    if (!s) return;
    set($("date"), R.date(s.t));
    set($("s-cash"), money(s.cash));
    set($("s-debt"), money(s.debt));
    set($("s-profit"), (s.now.profit > 0 ? "+" : "") + money(s.now.profit));
    cls($("s-profit"), "is-good", s.now.profit > 0);
    cls($("s-profit"), "is-poor", s.now.profit < 0);
    set($("s-room"), money(Math.max(0, R.limit(s) - s.debt)));
    set($("s-worth"), money(R.worth(s)));
    set($("advice"), advice(s));
    renderSell();
    renderBuild();
    renderMoney();
    renderSea();
    renderGrow();
    renderBanner();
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
        $("banner").innerHTML = `<section class="card is-over"><h2 tabindex="-1">The board has replaced you as CEO</h2><p>The new one says ${esc(app.name)} will “return to its roots”. You lasted until ${R.date(s.t)}, reached ${mw(s.best)}, and leave with ${money(R.fortune(s))} in shares.</p><p>Next time, sign a contract before you buy, and swap leases for things you own before the rent adds up.</p><button type="button" class="ps-btn--primary" data-end="again">Found another company</button></section>`;
      } else if (what === "won") {
        if (app.best === null || s.goals.trillion < app.best) app.best = s.goals.trillion;
        $("banner").innerHTML = `<section class="card is-won"><h2 tabindex="-1">${esc(app.name)} is worth a trillion dollars</h2><p>It took until ${R.date(s.goals.trillion)}. At the worst of it you were ${money(-s.deepest)} under water. Your ${Math.round(s.stake * 100)}% is worth ${money(R.fortune(s))}, and your old roommate would like to talk about the friends and family rate.</p><div class="ps-row ps-row--start"><button type="button" class="ps-btn--primary" data-end="on">Keep going</button><button type="button" data-end="again">Found another company</button></div></section>`;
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
      C.EVENTS[s.event.id].choices.forEach((c, i) => off($("banner").querySelector(`[data-answer="${i}"]`), !!c.can && !c.can(s, s.event, k)));
    }
  }
  $("banner").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.answer) R.answer(S(), +b.dataset.answer);
    else if (b.dataset.end === "on") app.won = true;
    else if (b.dataset.end === "told") app.told = S().rescues;
    else return leave();
    save();
    render();
  });

  const tabs = Playset.choice($("tabs"), { label: "What to look at", value: app.tab, options: [{ id: "sell", name: "Sell" }, { id: "build", name: "Build" }, { id: "money", name: "Money" }, { id: "grow", name: "Grow" }], onPick: (id) => { app.tab = id; $("game").dataset.tab = id; save(); } });
  $("game").dataset.tab = app.tab;
  for (const h of document.querySelectorAll("#game .cols h2")) h.tabIndex = -1;

  /* ---------- starting and stopping ---------- */

  $("found").addEventListener("submit", (e) => {
    e.preventDefault();
    app.name = $("name").value.trim() || $("name").placeholder;
    app.s = R.found(Math.floor(Math.random() * 2 ** 31));
    app.won = false;
    app.told = 0;
    app.tab = "sell";
    tabs.set("sell");
    $("game").dataset.tab = "sell";
    if (!app.speed) setSpeed(1);
    show();
    $("advice").focus({ preventScroll: true });
  });
  function leave() {
    app.s = null;
    save();
    show();
    $("start-title").focus({ preventScroll: true });
  }
  Playset.confirm($("again"), { again: "Tap again to leave this company", when: () => S() && !S().over, onConfirm: leave });

  function show() {
    const on = !!S();
    $("start").hidden = on;
    $("game").hidden = !on;
    drawn = logged = sizes = "";
    shown = "?";
    app.qty = "need";
    if (on) { set($("company"), app.name); render(); } else {
      $("name").value = app.name;
      $("name").placeholder = IDEAS[Math.floor(Math.random() * IDEAS.length)];
      set($("best"), app.best === null ? "" : `Your fastest trillion: ${R.date(app.best)}.`);
    }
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
    if (!s || !app.speed || s.over || document.hidden || document.querySelector("dialog[open]")) return;
    owed += (gone * app.speed) / MONTH;
    while (owed >= 0.01) { R.step(s, Math.min(owed, 0.05)); owed -= Math.min(owed, 0.05); }
    render();
    if (at - savedAt > 5000) { savedAt = at; save(); }
  }, 100);
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
  addEventListener("pagehide", save);

  try { show(); } catch (e) { app.s = null; show(); } // a save that no longer fits: start afresh
  window.RackApp = { app, render, show, setSpeed };
})();
