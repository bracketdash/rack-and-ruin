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
     is how long that takes. `lease` can be handed back, and gets dearer the more of the market you use.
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

  const CUSTOMERS = {
    training: ["Moonshot Mules", "Lab Coat Labs", "Big Weights", "Gradient & Sons", "Llama Farm", "Overfit Inc.", "Epoch Records", "Deep Endeavors"],
    chat: ["Small Talk", "Chatterbox", "Dear Diary", "Parrot & Co.", "Ask Me Later", "Talkative", "Second Opinion", "Answer Barn"],
    agents: ["Errand Boys", "Busybody", "Clockwork Clerks", "Do It For Me", "Paperclip Works", "Tireless", "Side Quest", "Intern in a Box"],
  };

  /** Now and then someone enormous calls. Sales chiefs leave these to you. */
  const GIANTS = ["A phone company", "A search engine", "A small country", "A very large bookshop", "Hollywood", "The weather service", "Three banks in a trench coat", "A carmaker", "A bigger neocloud", "Somebody’s space program"];

  /** Names for a company that needs a new one: silly takes on the real thing. */
  const NAMES = ["SnoreWeave", "CoarseWeave", "Nebulous", "Lambada", "Robinson Cruise-O", "N-Scales", "Altogether AI", "RunPodcast", "Voltage Parking", "FluidSnack", "HyperStuck", "TensorWaves Hello", "Misapplied Digital", "Genesis Crowd", "Vast-ish", "CoreLeave", "Lamb, Duh", "Nebbish"];

  /** People you can keep hiring. Each costs more than the last. */
  const STAFF = {
    sales: { name: "Salespeople", each: "Bring in offers while you do other things.", cost: 0.6, grow: 1.65, wage: 0.03, max: 20 },
    crew: { name: "Site managers", each: "Orders arrive 5% sooner with each.", cost: 0.8, grow: 1.75, wage: 0.03, max: 15 },
    engineers: { name: "Engineers", each: "New contracts pay 2% more with each.", cost: 1, grow: 1.75, wage: 0.05, max: 15 },
  };

  /* One-time upgrades. `at` is how many MW you have to be running before anyone takes you seriously. */
  const UPGRADES = {
    demo: { name: "A demo that works", what: "Every pitch counts double.", cost: 1, at: 0 },
    buyer: { name: "Purchasing", what: "One button to order all you need.", cost: 2, at: 3 },
    credit: { name: "Private credit", what: "Borrow more, at 11% instead of 14%.", cost: 3, at: 6, lender: 1 },
    supply: { name: "Supply desk", what: "RAM at a steady price, if you can wait.", cost: 1.5, at: 9 },
    energy: { name: "Energy team", what: "Build gas plants and solar farms.", cost: 3, at: 12 },
    software: { name: "Cluster software", what: "New contracts pay 8% more.", cost: 5, at: 16 },
    builders: { name: "Construction arm", what: "Build your own campuses.", cost: 6, at: 22 },
    liquid: { name: "Liquid cooling", what: "Everything needs 12% less power.", cost: 12, at: 32 },
    cfo: { name: "A finance chief", what: "Pays down debt for you.", cost: 12, at: 45, auto: true },
    schedule: { name: "Smart scheduling", what: "Everything needs 12% less CPU and RAM.", cost: 25, at: 65 },
    volume: { name: "Volume deal", what: "GPUs cost 12% less.", cost: 45, at: 95 },
    bonds: { name: "Chip-backed bonds", what: "Borrow more, at 8%.", cost: 60, at: 150, lender: 2 },
    coo: { name: "An operations chief", what: "Orders what you need for you.", cost: 90, at: 180, auto: true },
    prefab: { name: "Prefab everything", what: "Building is a third quicker.", cost: 100, at: 220 },
    federal: { name: "Government work", what: "Offers are 40% bigger.", cost: 250, at: 450 },
    nuclear: { name: "Nuclear license", what: "Build reactors: cheap to run, slow to build.", cost: 400, at: 600 },
    cro: { name: "A sales chief", what: "Signs good offers, and leaves you the big ones.", cost: 700, at: 900, auto: true },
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
     in `tip`, and `do` does it. If you don't answer, the last choice is taken for you. */
  const EVENTS = {
    pool: {
      title: "The town would like a swimming pool",
      text: () => "Your waste heat could warm it. The mayor has already ordered a towel.",
      size: (s, k) => ({ pay: k.cash(0.4) }),
      choices: [
        { name: "Build it", tip: (e, k) => `Pay ${k.money(e.pay)}, and your name improves`, do: (s, e) => { s.cash -= e.pay; s.rep += 10; } },
        { name: "Not our job", tip: () => "The town remembers", do: (s) => { s.rep -= 4; } },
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
    bubble: {
      title: "“Is AI a bubble?”",
      text: () => "A reporter is in the lobby with that question and a photographer.",
      size: () => ({}),
      choices: [
        { name: "Give a tour", tip: () => "Usually goes well. Not always", do: (s, e, k) => { const good = k.random() < 0.65; s.rep += good ? 9 : -7; return good ? "The story ran with a flattering photo of a cable tray." : "The story ran under “The Emperor’s New Servers”."; } },
        { name: "Out the back door", tip: () => "Nothing changes", do: () => {} },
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
    digger: {
      title: "A digger found your fiber",
      text: () => "It found it with the bucket. A fifth of your data centers can’t be reached.",
      size: (s, k) => ({ pay: k.cash(0.3) }),
      choices: [
        { name: "Fix it tonight", tip: (e, k) => `Pay ${k.money(e.pay)} in overtime`, do: (s, e) => { s.cash -= e.pay; } },
        { name: "Wait your turn", tip: () => "A fifth of your space is cut off for a month", do: (s) => { s.cuts = { part: "space", by: 0.2, until: s.t + 1 }; } },
      ],
    },
    poach: {
      title: "Someone is after your engineers",
      if: (s) => s.staff.engineers > 0,
      text: () => "The offer includes a chef and a second, smaller chef.",
      size: (s, k) => ({ pay: k.cash(0.5) }),
      choices: [
        { name: "Match it", tip: (e, k) => `Pay ${k.money(e.pay)} in bonuses`, do: (s, e) => { s.cash -= e.pay; s.rep += 2; } },
        { name: "Wish them well", tip: () => "One engineer leaves", do: (s) => { s.staff.engineers = Math.max(0, s.staff.engineers - 1); } },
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
    nephew: {
      title: "An investor’s nephew needs an internship",
      text: () => "He is “good with computers”. It says so on the card, which his uncle wrote.",
      size: (s, k) => ({ pay: k.cash(0.5) }),
      choices: [
        { name: "Hire him", tip: () => "He might be good. He might unplug something", do: (s, e, k) => { if (k.random() < 0.5) { s.cash += e.pay; return "The nephew found a billing mistake. It was in your favor."; } s.cuts = { part: "cpu", by: 0.25, until: s.t + 1 }; return "The nephew needed an outlet. A quarter of your CPUs are off for a month."; } },
        { name: "Hire anyone else", tip: () => "The uncle tells people", do: (s) => { s.rep -= 3; } },
      ],
    },
    feud: {
      title: "A rival CEO is posting about you",
      text: () => "Eleven posts so far, and it’s only lunchtime.",
      size: (s, k) => ({ pay: k.cash(0.25) }),
      choices: [
        { name: "Post back", tip: () => "The internet picks a side", do: (s, e, k) => { const good = k.random() < 0.5; s.rep += good ? 10 : -8; return good ? "You won the internet. Nobody knows what that’s worth." : "You lost the internet. Your lawyer has muted you."; } },
        { name: "Buy lunch for the team", tip: (e, k) => `Pay ${k.money(e.pay)}. A photo of it does well`, do: (s, e) => { s.cash -= e.pay; s.rep += 4; } },
      ],
    },
    crash: {
      title: "A RAM maker is clearing its shelves",
      text: () => "The price has fallen by half, and won’t stay there.",
      size: () => ({}),
      choices: [
        { name: "Spread the word", tip: () => "Friends remember. RAM is cheap for a while", do: (s) => { s.ram = 0.55; s.ramTo = 0.6; s.rep += 2; } },
        { name: "Keep it quiet", tip: () => "RAM is cheap for longer", do: (s) => { s.ram = 0.5; s.ramTo = 0.5; } },
      ],
    },
    film: {
      title: "A film crew wants your server room",
      text: () => "It’s a thriller. The servers play the villain.",
      size: (s, k) => ({ pay: k.cash(0.3) }),
      choices: [
        { name: "Action!", tip: (e, k) => `Get ${k.money(e.pay)}. The villain part hurts your name a little`, do: (s, e) => { s.cash += e.pay; s.rep -= 3; } },
        { name: "No thank you", tip: () => "Customers like your discretion", do: (s) => { s.rep += 3; } },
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
    gigawatt: { name: "A gigawatt", what: "Run 1,000 MW at once" },
    dry: { name: "Dry land", what: "Have more cash than debt, after owing $100 million" },
    trillion: { name: "The trillion", what: "Be worth $1 trillion" },
  };

  return { PARTS, OPTIONS, JOBS, SPOT, CUSTOMERS, GIANTS, NAMES, STAFF, UPGRADES, LENDERS, EVENTS, GOALS };
});
