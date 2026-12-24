/* Rack and Ruin: everything there is to buy, sign, hire and be asked about. The numbers are the game:
   change one here and the page and the tests follow. Money is in millions of dollars, sizes are in
   megawatts (MW), and time is in months. GPUs, CPUs and RAM are counted by the megawatt they can serve. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RackCatalog = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /** The five things every job needs. The one you have least of holds up the rest. */
  const PARTS = {
    power: { name: "Power", short: "power" },
    space: { name: "Data centers", short: "data centers" },
    gpu: { name: "GPUs", short: "GPUs" },
    cpu: { name: "CPUs", short: "CPUs" },
    ram: { name: "RAM", short: "RAM" },
  };

  /* How to get them. `cost` is paid when you order, for each MW; `run` every month after it arrives; `wait`
     is how long that takes. `lease` can be handed back, and gets more expensive the more of the market you use.
     `needs` is the upgrade that unlocks it. */
  const OPTIONS = {
    grid: { part: "power", verb: "Grid", cost: 0.1, run: 0.13, wait: 1, lease: true },
    gas: { part: "power", verb: "Gas plant", cost: 1.8, run: 0.07, wait: 6, needs: "energy" },
    solar: { part: "power", verb: "Solar", cost: 4.2, run: 0.012, wait: 10, needs: "energy" },
    reactor: { part: "power", verb: "Reactor", cost: 3.4, run: 0.01, wait: 20, needs: "nuclear" },
    colo: { part: "space", verb: "Lease", cost: 0.3, run: 0.2, wait: 1, lease: true },
    buyout: { part: "space", verb: "Buy", cost: 5.5, run: 0.04, wait: 2 },
    campus: { part: "space", verb: "Build a campus", cost: 3.8, run: 0.025, wait: 9, needs: "builders" },
    gpuLease: { part: "gpu", verb: "Lease", cost: 0.8, run: 0.62, wait: 1, lease: true },
    gpuBuy: { part: "gpu", verb: "Buy", cost: 13, run: 0.02, wait: 3 },
    gpuOwn: { part: "gpu", verb: "Make our own", cost: 7.5, run: 0.02, wait: 5, needs: "silicon" },
    cpuLease: { part: "cpu", verb: "Lease", cost: 0.1, run: 0.1, wait: 1, lease: true },
    cpuBuy: { part: "cpu", verb: "Buy", cost: 2, run: 0.01, wait: 2 },
    ramSpot: { part: "ram", verb: "Buy today", cost: 3, run: 0.005, wait: 1, swings: true },
    ramDeal: { part: "ram", verb: "From the factory", cost: 2.6, run: 0.005, wait: 8, needs: "supply" },
  };

  /** What a megawatt of each kind of work uses. `price` is against the going rate. */
  const JOBS = {
    training: { name: "Training", uses: { power: 1, space: 1, gpu: 1.2, cpu: 0.6, ram: 0.7 }, price: 1.06 },
    chat: { name: "Chatbots", uses: { power: 1, space: 1, gpu: 0.9, cpu: 0.8, ram: 1.5 }, price: 1 },
    agents: { name: "Agents", uses: { power: 1, space: 1, gpu: 0.7, cpu: 1.8, ram: 1.1 }, price: 0.92 },
  };
  /** Hours nobody has a contract for are sold one at a time. */
  const SPOT = { uses: { power: 1, space: 1, gpu: 1, cpu: 1, ram: 1 }, price: 0.4 };

  /* Who wants compute, by era: at first it's people you know and tiny startups, and in the end it's everyone. */
  const CUSTOMERS = {
    training: [
      ["Your cousin’s thesis", "A garage in Ohio", "Two grad students", "The robotics club", "A guy named Dale", "Professor Emeritus"],
      ["Moonshot Mules", "Lab Coat Labs", "Big Weights", "Gradient & Sons", "Llama Farm", "Overfit Inc.", "Epoch Records", "Deep Endeavors"],
      ["Consolidated Drugs", "Amalgamated Motors", "General Generic", "Big Weather", "Universal Cement", "Intercontinental Soup"],
      ["The Ministry of Models", "Four governments, jointly", "The Moon Program", "Everything Corp.", "The World Institute", "Planetary Holdings"],
    ],
    chat: [
      ["Your dentist’s website", "The neighborhood group", "A bakery with questions", "Your aunt’s book club", "The local radio station", "A very lonely blog"],
      ["Small Talk", "Chatterbox", "Dear Diary", "Parrot & Co.", "Ask Me Later", "Talkative", "Second Opinion", "Answer Barn"],
      ["First National Hold Music", "MegaMart", "Transatlantic Air", "Colossal Insurance", "United Phone & Phone", "Burger Dynasty"],
      ["A continent’s help desk", "Every bank at once", "The Postal Union", "Omni-Everything", "The Entire Internet", "Global Small Talk"],
    ],
    agents: [
      ["The pizza place", "Your landlord’s nephew", "A one-person law firm", "The dog walkers’ guild", "A wedding planner", "Lou’s Used Printers"],
      ["Errand Boys", "Busybody", "Clockwork Clerks", "Do It For Me", "Paperclip Works", "Tireless", "Side Quest", "Intern in a Box"],
      ["Enormous Freight", "Grand Central Paperwork", "Standard Forms", "Middle Management Inc.", "Pan-Pacific Boxes", "Titan Accounting"],
      ["The tax office", "A whole stock exchange", "The Department of Departments", "Total Logistics", "The Canal", "World Paperwork"],
    ],
  };
  /** When each era begins, in months, and what people notice. */
  const ERAS = [
    { at: 0 },
    { at: 10, news: "Startups everywhere are looking for GPUs." },
    { at: 30, news: "Big companies want in on AI, and they need GPUs." },
    { at: 52, news: "The whole world wants compute, and there isn’t enough." },
  ];

  /** Now and then someone enormous calls. Sales chiefs leave these to you. */
  const GIANTS = ["A phone company", "A search engine", "A small country", "A very large bookshop", "Hollywood", "The weather service", "Three banks in a trench coat", "A carmaker", "A bigger neocloud", "Somebody’s space program"];

  /** People with money: the early ones, then the ones who come once you're worth a billion. */
  const INVESTORS = [
    ["Your dentist", "An uncle with a boat", "Three friends in vests", "A retired quarterback", "The couple from 4B", "Somebody’s trust fund", "A podcast host", "Your landlord"],
    ["A sovereign fund that won’t say which", "The teachers’ pension", "A chipmaker you buy from", "Two billionaires, not speaking", "A bank with a harbor view", "A fund named after a tree", "An airline, for some reason", "The other sovereign fund"],
  ];

  /** Names for a company that needs a new one: silly takes on the real thing. */
  const NAMES = ["SnoreWeave", "CoarseWeave", "Nebulous", "Lambada", "Robinson Cruise-O", "N-Scales", "Altogether AI", "RunPodcast", "Voltage Parking", "FluidSnack", "HyperStuck", "TensorWaves Hello", "Misapplied Digital", "Genesis Crowd", "Vast-ish", "CoreLeave", "Lamb, Duh", "Nebbish"];

  /** People you can keep hiring. Each costs more than the last. */
  const STAFF = {
    sales: { name: "Sales team", each: "Finds customers while you do other things.", cost: 1.2, grow: 4.5, wage: 0.09, max: 6 },
    crew: { name: "Site crew", each: "Orders arrive 14% sooner with each.", cost: 1.6, grow: 5.4, wage: 0.09, max: 5 },
    engineers: { name: "Engineering team", each: "New contracts pay 6% more with each.", cost: 2, grow: 5.4, wage: 0.15, max: 5 },
  };

  /* One-time upgrades. `at` is how many MW you have to be running before anyone takes you seriously. */
  const UPGRADES = {
    demo: { name: "A demo that works", what: "Pitches take a third less of your time.", cost: 1, at: 0 },
    buyer: { name: "Purchasing", what: "One button to order all you need.", cost: 2, at: 3 },
    credit: { name: "Private credit", what: "Borrow more, at 11% instead of 14%.", cost: 3, at: 6, lender: 1 },
    aide: { name: "An assistant", what: "Finds customers to pitch whenever you’re free.", does: "Pitch when you’re free", cost: 2.5, at: 8, auto: true },
    supply: { name: "Supply desk", what: "RAM at a steady price, if you can wait.", cost: 1.5, at: 9 },
    energy: { name: "Energy team", what: "Build gas plants and solar farms.", cost: 3, at: 12 },
    software: { name: "Cluster software", what: "New contracts pay 8% more.", cost: 5, at: 16 },
    builders: { name: "Construction arm", what: "Build your own campuses.", cost: 6, at: 22 },
    cfo: { name: "A finance chief", what: "Pays down debt for you.", does: "Pay down debt", cost: 6, at: 25, auto: true },
    liquid: { name: "Liquid cooling", what: "Everything needs 12% less power.", cost: 12, at: 32 },
    haggler: { name: "A negotiator", what: "Haggles over every offer, on their own time.", does: "Haggle over offers", cost: 8, at: 38, auto: true },
    coo: { name: "An operations chief", what: "Orders all the parts, and hurries the late ones.", does: "Order parts", cost: 15, at: 55, auto: true },
    schedule: { name: "Smart scheduling", what: "Everything needs 12% less CPU and RAM.", cost: 25, at: 65 },
    volume: { name: "Volume deal", what: "GPUs cost 12% less.", cost: 45, at: 95 },
    cro: { name: "A sales chief", what: "Signs good offers you can afford. The enormous ones are yours.", does: "Sign good offers", cost: 40, at: 110, auto: true },
    bonds: { name: "Chip-backed bonds", what: "Borrow more, at 8%.", cost: 60, at: 150, lender: 2 },
    prefab: { name: "Prefab everything", what: "Building is a third quicker.", cost: 100, at: 220 },
    staff: { name: "A chief of staff", what: "Hires teams and buys upgrades for you.", does: "Hire and upgrade", cost: 100, at: 260, auto: true },
    federal: { name: "Government work", what: "Offers are 40% bigger.", cost: 250, at: 450 },
    nuclear: { name: "Nuclear license", what: "Build reactors: cheap to run, slow to build.", cost: 400, at: 600 },
    president: { name: "A president", what: "Chases the enormous customers and handles surprises.", does: "Handle the big stuff", cost: 900, at: 1000, auto: true },
    grade: { name: "Investment grade", what: "Borrow at 5.5%, like a country.", cost: 800, at: 1200, lender: 3 },
    silicon: { name: "Your own GPU", what: "GPUs for little more than half the price.", cost: 2000, at: 1800 },
    keynote: { name: "The keynote", what: "New contracts pay 10% more. You wear the jacket.", cost: 5000, at: 3500 },
    fab: { name: "Memory factory", what: "RAM costs you half, whatever the market does.", cost: 9000, at: 5000 },
  };

  /** `rate` is a year's interest. `contracts` and `kit` are how much of each they'll lend against. */
  const LENDERS = [
    { name: "The bank", rate: 0.14, contracts: 0.5, kit: 0.55 },
    { name: "Private credit", rate: 0.11, contracts: 0.6, kit: 0.6 },
    { name: "The bond market", rate: 0.08, contracts: 0.7, kit: 0.65 },
    { name: "Everybody", rate: 0.055, contracts: 0.85, kit: 0.7 },
  ];

  /* Things that happen. `if` looks at the state; `size` works out the amounts once; each choice says what it does
     in `tip`, and `do` does it. They wait for an answer, and so does the clock. */
  const EVENTS = {
    short: {
      title: "A short seller has written 90 pages about you",
      if: (s) => !!s.pub,
      text: () => "Page 61 is just a photo of your parking lot.",
      size: () => ({}),
      choices: [
        { name: "Answer every page", tip: () => "The better your reputation, the better it goes", do: (s, e, k) => { const good = k.random() < s.rep / 100; s.pub.mood *= good ? 1.15 : 0.85; return good ? "People believed you. The stock is up 15%." : "People believed page 61. The stock is down 15%."; } },
        { name: "Say nothing", tip: () => "The stock slips 6%", do: (s) => { s.pub.mood *= 0.94; } },
      ],
    },
    meme: {
      title: "You’re a meme stock",
      if: (s) => !!s.pub,
      text: () => "The internet has found you. There are rockets, and a song.",
      size: () => ({}),
      choices: [
        { name: "Sing along", tip: () => "It could soar, or be very embarrassing", do: (s, e, k) => { const good = k.random() < 0.5; s.pub.mood *= good ? 1.35 : 0.8; return good ? "The song charted. The stock is up 35%." : "You can’t sing. The stock is down 20%."; } },
        { name: "Stay serious", tip: () => "The stock edges up 4%", do: (s) => { s.pub.mood *= 1.04; } },
      ],
    },
    call: {
      title: "An analyst keeps asking about the debt",
      if: (s) => !!s.pub && s.debt > s.cash,
      text: () => "It’s the fourth time on this call. He has a follow-up.",
      size: () => ({}),
      choices: [
        { name: "Promise more growth", tip: () => "The stock rises 10%, and so does what they expect", do: (s) => { s.pub.mood *= 1.1; s.pub.hope += 0.1; } },
        { name: "Read the lawyer’s version", tip: () => "The stock slips 3%, and they expect less", do: (s) => { s.pub.mood *= 0.97; s.pub.hope = Math.max(0, s.pub.hope - 0.05); } },
      ],
    },
    rival: {
      title: "A rival has run out of money",
      text: (e, k) => `Their ${k.mw(e.n)} of GPUs are for sale at half price, still warm.`,
      size: (s, k) => ({ n: k.share(0.2), pay: k.share(0.2) * 6.5 }),
      choices: [
        { name: "Buy them", tip: (e, k) => `Pay ${k.money(e.pay)}, delivered now`, can: (s, e, k) => k.room() >= e.pay, do: (s, e) => { s.cash -= e.pay; s.own.gpuBuy += e.n; s.kit += e.pay * 1.5; } },
        { name: "Send flowers", tip: () => "Nothing changes", do: () => {} },
      ],
    },
    heat: {
      title: "A heat wave",
      if: (s) => s.own.grid > 0,
      text: () => "The grid is asking its biggest users to go easy for a while.",
      size: (s, k) => ({ pay: k.cash(0.35) }),
      choices: [
        { name: "Rent generators", tip: (e, k) => `Pay ${k.money(e.pay)}, and everything stays on`, do: (s, e) => { s.cash -= e.pay; s.rep += 3; } },
        { name: "Turn some off", tip: () => "A fifth of your power is off for a month", do: (s) => { s.cuts = { part: "power", by: 0.2, until: s.t + 1 }; } },
      ],
    },
    double: {
      title: "A happy customer wants more",
      if: (s) => s.books.some((c) => c.served > 0.99 && c.left > 6),
      text: (e, k) => `${e.name} would like another ${k.mw(e.n)}, at 15% over what they pay now.`,
      size: (s) => { const c = s.books.filter((x) => x.served > 0.99 && x.left > 6).sort((a, b) => b.mw - a.mw)[0]; return { who: c.id, name: c.name, n: Math.max(1, Math.round(c.mw / 2)) }; },
      choices: [
        { name: "Sign it", tip: () => "A new contract, due in 6 months", do: (s, e, k) => { const c = s.books.find((x) => x.id === e.who); if (c) k.sign({ ...c, mw: e.n, price: c.price * 1.15, months: 30, due: 6, deposit: 0 }); } },
        { name: "Not right now", tip: () => "They understand", do: () => {} },
      ],
    },
    memory: {
      title: "A warehouse full of RAM",
      text: (e, k) => `Someone ordered ${k.mw(e.n)} of it and then stopped answering the phone.`,
      size: (s, k) => ({ n: k.share(0.3), pay: k.share(0.3) * 1.4 }),
      choices: [
        { name: "Take the lot", tip: (e, k) => `Pay ${k.money(e.pay)}, delivered now`, can: (s, e, k) => k.room() >= e.pay, do: (s, e) => { s.cash -= e.pay; s.own.ramSpot += e.n; s.kit += e.pay * 1.5; } },
        { name: "Leave it", tip: () => "Nothing changes", do: () => {} },
      ],
    },
    queue: {
      title: "Everyone wants GPUs this month",
      if: (s) => s.orders.some((o) => o.opt === "gpuBuy" || o.opt === "gpuOwn"),
      text: () => "Yours are somewhere in the line. The line has a food truck now.",
      size: (s, k) => ({ pay: k.cash(0.4) }),
      choices: [
        { name: "Jump the line", tip: (e, k) => `Pay ${k.money(e.pay)}, and GPUs on order arrive now`, do: (s, e) => { s.cash -= e.pay; for (const o of s.orders) if (o.opt === "gpuBuy" || o.opt === "gpuOwn") o.left = 0.01; } },
        { name: "Wait politely", tip: () => "GPUs on order take a month longer", do: (s) => { for (const o of s.orders) if (o.opt === "gpuBuy" || o.opt === "gpuOwn") { o.left += 1; o.total += 1; } } },
      ],
    },
  };

  const GOALS = {
    sign: { name: "Sign a contract", what: "Somebody is counting on you" },
    live: { name: "Switch it on", what: "Get paid for your first compute" },
    deep: { name: "In deep", what: "Owe $100 million" },
    ten: { name: "Ten megawatts", what: "Run 10 MW at once" },
    plant: { name: "Off the grid", what: "Run a power plant of your own" },
    black: { name: "In the black", what: "Make money six months in a row" },
    hundred: { name: "A hundred megawatts", what: "Run 100 MW at once" },
    billion: { name: "Unicorn", what: "Be worth $1 billion" },
    hands: { name: "Hands off", what: "Have people pitching, signing and ordering for you" },
    bell: { name: "Ring the bell", what: "Take the company public" },
    gigawatt: { name: "A gigawatt", what: "Run 1,000 MW at once" },
    dry: { name: "Dry land", what: "Have more cash than debt, after owing $100 million" },
    rich: { name: "A hundred billion of your own", what: "Own $100 billion of the company" },
    trillion: { name: "The trillion", what: "Be worth $1 trillion" },
  };

  return { PARTS, OPTIONS, JOBS, SPOT, CUSTOMERS, ERAS, GIANTS, INVESTORS, NAMES, STAFF, UPGRADES, LENDERS, EVENTS, GOALS };
});
