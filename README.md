# Rack and Ruin

1. Go here: https://bracketdash.github.io/rack-and-ruin/
2. It's 2023 and you're the founder and CEO of ChipBraid, a neocloud: a company that rents out computers for AI. An old roommate needs a megawatt. The clock starts when you sign your first contract.
3. Your first company starts easy: low prices, long deadlines, no debt, and nothing to pay for sites that aren't running yet. Once you've used every part of the game a few times, it slowly turns into the usual game over two years. New panels and tips turn up as you go.
4. **Your time.** There's no rush. Offers never run out, and you can pause to think, and still sign, order and plan. A question waits until the next one comes, more than a year later, and then the quieter answer is given for you. You're one person, so you do one thing at a time. Pitching, hurrying an order and meeting investors each take weeks. Line up to three more, and cancel any of them with its ×.
5. **Sell.** Choose who to pitch, and two offers come back. One is always a size you could manage. Each says what it would cost to build and whether you can afford it. A contract pays every month for what you serve. Some pay part of it up front. Once you've grown a bit, you can chase someone enormous, which takes months and might come to nothing.
   The Sell panel shows what a GPU rents for. The price climbs slowly at first, then faster as GPUs run short. A contract keeps its price until it’s renewed, and a renewal always pays more, so short contracts catch up sooner and long ones are safer. Your first customers are people you know. Later it's startups, then big companies, then whole countries, and they come to you without a pitch. Some are in a hurry, and pay extra for it.
6. **Build.** Every contract needs four things: data centers, GPUs, CPUs and RAM. Order them in any sequence, and extras whenever you like. The one you're shortest of holds up the rest. Training needs extra GPUs, chatbots extra RAM, and agents extra CPUs. "Need" orders just enough, and "Ahead" orders extra of your own. Data centers come with their power, and waiting for power is what takes the time: a year and a half on the grid, less on your own gas, three years for a reactor. So start them before you need them.
7. Leasing is cheap to start, but expensive to keep, and more so the more you lease. Buying and building cost more now and less later, even though what you own includes replacing chips as they wear out. RAM prices swing, so stock up when it's cheap.
8. **Keep your word.** Deliver on time and your reputation grows: offers come sooner and pay more, and chips cost less. Miss dates and it's just the opposite. If yours is past saving, pay to rename the company and start fresh. Pick a silly name or type your own.
9. **Sell some of the company.** While it's private, pitch investors 5, 10 or 20% of it for cash. At $10 billion you can go public, once, for a lot of cash. After that there are no private deals, only a stock price. You can issue new shares, at most every six months, which leaves you with a smaller part and dips the price. And once a year you can buy 5% back, which gives you a bigger part and lifts it. Every three months people check whether your sales grew as much as they hoped. When the stock is high, lenders offer more and new shares sell for more. When it's low, buying back is cheap and lifts the price most.
10. **See how you're doing.** The Company panel, which is always there on a wide screen, draws it: what comes in each month over what goes out, your debt against your sales, contracts and value, and a timeline of everything being built and promised. Blue is coming to you, orange is what you owe, stripes haven't happened yet, and red won't be ready on time.
11. **Stay afloat.** "To spend" is your cash and what lenders would still give you. They go by your signed contracts and your equipment. If it runs out, investors save the company and take a quarter of your shares. With under 20% of it, you're out.
12. **Grow.** Hire teams, and buy upgrades as you get bigger: better lenders, one button that orders everything, your own GPUs, a reactor. You can also hire people who take jobs off your hands: an assistant who pitches, chiefs of finance, operations and sales, a chief of staff and a president. They're dear, and each waits until you're big enough, so the company only runs itself in the second half of the game. Selling shares is always up to you, and you can switch each of them off. The Grow panel lists everything you've bought and what it does for you.
13. Get the company to a trillion dollars. The two big numbers at the top are what it's worth and what your share of it is worth. You can play on after that.
14. A month takes 10 seconds, or less at 2× and 3×. Time also stops when you pause, open a window or leave the page. Keys: numbers change panels, P pitches, Space pauses.

Settings (the sliders at the top) has switches for the tips, the "what to do next" line, coming back paused, and the gentle start for your next company. That one turns itself off once you know the game. Starting over is there too.

The game is saved as you go.

## How it works

Rack and Ruin is one of my own games: a business game where the engine you build is mostly made of debt. There's nothing to tap over and over. What you're short of is time, money and equipment, and the game is in choosing what to spend them on.

For years you owe more than you have, and it tends to get worse while you're doing well, because every contract has to be built before it pays. The chart shows it as depth under water. Two things turn it around, and neither is luck. The going rate rises a little faster every year, so old contracts are renewed at better prices on equipment that's already paid for. And offers keep getting bigger: quickly in the first rush, then slowly, then faster again. So the first ten billion comes in about three years, and the rest of the way to a trillion takes about five more.

- `catalog.js` has everything there is to buy, sign, hire and be asked about, with its numbers. Change one there and the page and tests follow.
- `company.js` has the rules. A company is one plain object, and `step()` lets a little time pass: who gets served, what's paid, what arrives, and who has had enough.
- `app.js` is the page.

What the company is worth goes by what it earns, what it has signed, and what it owns less what it owes. Once it's public, the stock price moves that up or down with people's mood. The mood follows results and late deliveries, and drifts back to fair.

Worry is meant to come from wondering whether you chose well, never from a clock. So nothing on the page counts down to a missed chance, and the few things that happen at random, about one every year and a half, can wait more than a year for an answer.

The gentle start is one number, `soft`, that goes from 1 to 0. At 1, parts cost half as much, idle ones cost nothing to run, and nobody lends, so there's no debt to be alarmed by. `LESSONS` in `company.js` says what someone has to have tried, and how often, before it starts to fall. Outgrowing it works too.

There are five panels: Sell, Build, Company, Shares and Grow. A phone shows one at a time. A wide screen keeps Company beside whichever other one is open.

Reputation runs from 0 to 100, and 50 makes no difference. Every effect is a straight line through that point, so a good name helps exactly as much as a bad one hurts. Each promise counts once, by its size, being late keeps costing, and it all fades slowly back to 50.

Everything is counted by the megawatt it can serve, chips included, so the four can be compared at a glance. The starting numbers are close to published ones, rounded until the game was good:

- A megawatt costs about $37 million to build, more than half of it GPUs. Estimates run from about $35 to $55 million.
- It earns about $14 million a year, a little over the $7 to $13 million estimated for real neoclouds.
- A GPU rents for $2.35 an hour in 2023 and close to $3 late in 2026, like real one-year contracts. After that it's a guess. The real price fell for a while in between, and here it only climbs. GPUs cost more when they rent for more, but not by as much.
- Chips are replaced as they wear out, over six or seven years. That's part of their monthly cost, so there's nothing to keep track of.
- Contracts run two to five years, and lenders charge 14% at first and 5.5% in the end.

The rest is bent: waits are shorter than real ones (a grid connection can take three to seven years), demand grows faster, and a founder does everything alone. It leaves out cooling, networks, taxes and one customer being most of the business. It isn't advice about any company, and the suggested names are only jokes about real ones.

It was balanced with simple computer players, thousands of months at a time, some of them using the page's own buttons:

- Someone new who signs only what they can afford owes nothing for about a year and a half, makes money every month until then, is never rescued, and reaches a trillion after about eight years.
- Someone new who signs and buys on impulse gets there too.
- One who starts with the usual game goes about $30 billion under, is out of debt after about seven years, and reaches a trillion a year after that. That's about a quarter of an hour at normal speed, plus thinking time.
- One who only ever leases is rescued again and again, and loses the company.

They can't say whether it's fun, only that it works.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window, the light / dark / system switch, the settings and the rows of choices. Its utils plugin saves the game. It loads from jsDelivr, so the folder is just the page, `styles.css` and the three files above. Open `index.html` straight from disk, or see it live. It's one of the apps in [Hatchlings](https://bracketdash.github.io/hatchlings/).

After changing one of those files, run `npm run stamp`. It updates the `?v=` codes in `index.html`, so nobody's browser mixes the new page with an old file it had saved.

Tests: `npm test` (there's nothing to install). `tests/company.test.js` checks the rules, and that a new founder can pay for the first contract whatever they choose to buy. `tests/balance.test.js` plays whole games with the founder in `tests/bot.js` and checks their shape: in debt for four years or more, then out of it, with a trillion in about a quarter of an hour. `tests/page.test.js` checks that the `?v=` codes are up to date.
