# Rack and Ruin

1. Go here: https://bracketdash.github.io/rack-and-ruin/
2. It's 2023 and you're the founder and CEO of ChipBraid, a neocloud: a company that rents out computers for AI. An old roommate needs a megawatt. The clock starts when you sign your first contract.
3. **Sell.** Tap Pitch to bring in offers, then sign the ones you can deliver. A contract pays every month for what you serve. Miss its date and you pay for being late, and your good name suffers. With a full desk, pitching talks the prices up instead.
4. **Build.** Every job needs five things: power, data centers, GPUs, CPUs and RAM. The one you're shortest of holds up the rest. Training needs more GPUs, chatbots more RAM, and agents more CPUs. "What I need" orders just enough for what you've signed, and keeps some money back for the bills.
5. Leasing is quick and cheap to start, but dear to keep, and dearer the more you lease. Buying, or building your own plants and campuses, costs more now and little later. RAM prices swing, so stock up when it's cheap. Tap Hurry to get an order here sooner.
6. **Stay afloat.** Lenders go by your signed contracts and your equipment. If you run out of cash and credit, investors save the company and take a quarter of your shares. With under 20% of it, you're out. You can also sell a tenth of your shares yourself.
7. **Grow.** Hire people, and buy upgrades as you get bigger: better lenders, your own GPUs, a reactor. Later on, chiefs of finance, operations and sales can do the routine work, and you can switch each of them off.
8. Get the company to a trillion dollars. You can play on after that.
9. A month takes 10 seconds, or less at 2× and 3×. Time stops when you pause, open the help or leave the page. Keys: P pitches, Space pauses.

The game is saved as you go.

## How it works

Rack and Ruin is one of my own games: a clicker where the engine you build is mostly made of debt.

For years you owe more than you have, and it gets worse every year you do well, because every contract has to be built before it pays. The chart shows it as depth under water. Two things turn it around, and neither is luck. The going rate rises a little faster every year, so old contracts are renewed at better prices on equipment that's already paid for. And offers keep getting bigger, with each doubling coming sooner than the last.

- `catalog.js` has everything there is to buy, sign, hire and be asked about, with its numbers. Change one there and the page and tests follow.
- `company.js` has the rules. A company is one plain object, and `step()` lets a little time pass: who gets served, what's paid, what arrives, and who has had enough.
- `app.js` is the page.

Everything is counted by the megawatt it can serve, chips included, so the five can be compared at a glance. The numbers are loosely based on real ones, bent until the game was good. Real neoclouds also have to worry about cooling, networks, taxes and chips wearing out, which this leaves out. It isn't advice about any company.

It was balanced with simple computer players, thousands of months at a time, some of them using the page's own buttons:

- One who signs what they can deliver and buys when they can afford to makes money each month after one to three years, goes about $40 billion under, and reaches a trillion after about eight years. That's a quarter of an hour at normal speed.
- One who signs and buys on impulse usually gets there too, after a rescue or two, with a smaller share.
- One who only ever leases is rescued again and again, and sometimes thrown out.
- One who hardly clicks takes about half a year of game time longer.

They can't say whether it's fun, only that it works.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window, the light / dark / system switch, the rows of choices and the two-tap buttons. Its utils plugin saves the game. It loads from jsDelivr, so the folder is just the page, `styles.css` and the three files above. Open `index.html` straight from disk, or see it live. It's one of the apps in [Hatchlings](https://bracketdash.github.io/hatchlings/).

After changing one of those files, run `npm run stamp`. It updates the `?v=` codes in `index.html`, so nobody's browser mixes the new page with an old file it had saved.

Tests: `npm test` (there's nothing to install). `tests/company.test.js` checks the rules. `tests/balance.test.js` plays whole games with the founder in `tests/bot.js` and checks their shape: deeper in debt each year for six years, then out of it, with a trillion in about a quarter of an hour. `tests/page.test.js` checks that the `?v=` codes are up to date.
