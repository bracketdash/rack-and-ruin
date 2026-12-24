# Rack and Ruin

1. Go here: https://bracketdash.github.io/rack-and-ruin/
2. It's 2023 and you're the founder and CEO of ChipBraid, a neocloud: a company that rents out computers for AI. An old roommate needs a megawatt. The clock starts when you sign your first contract.
3. Your first company starts easy: low prices, long deadlines, no debt, and nothing to pay for sites that aren't running yet. Once you've used every part of the game a few times, it slowly turns into the usual game over two years. New panels and tips turn up as you go.
4. **Your time.** There's no rush. Offers never run out, questions wait for an answer, and time stops whenever your list is empty, until you add something or tap "Let time run". You're one person, so you do one thing at a time. Pitching, hurrying an order, haggling and meeting investors each take weeks. Line up to three more, and cancel any of them with its ×.
5. **Sell.** Choose who to pitch, and two offers come back. One is always a size you could manage. Each says what it would cost to build and whether you can afford it. A contract pays every month for what you serve. Haggling has a good chance of getting 12% more. Once you've grown a bit, you can chase someone enormous, which takes months and might come to nothing.
   Every year more people want GPUs, and the rental price on the Sell panel climbs. Your first customers are people you know. Later it's startups, then big companies, then whole countries, and they come to you without a pitch. Some pay extra to be built first.
6. **Build.** Every contract needs five things: power, data centers, GPUs, CPUs and RAM. Order them in any sequence, and extras whenever you like. The one you're shortest of holds up the rest. Training needs extra GPUs, chatbots extra RAM, and agents extra CPUs. "Need" orders just enough, and "Ahead" orders extra of your own, so slow, cheap things are ready in time.
7. Leasing is cheap to start, but expensive to keep, and more so the more you lease. Buying, or building your own plants and campuses, costs more now and little later. RAM prices swing, so stock up when it's cheap.
8. **Keep your word.** Deliver on time and your reputation grows: offers come sooner and pay more, and chips cost less. Miss dates and it's just the opposite. If yours is past saving, pay to rename the company and start fresh. Pick a silly name or type your own.
9. **Sell some of the company.** Pitch investors 5, 10 or 20% of it for cash. At $10 billion you can go public, once, for a lot of cash. After that there's a stock price. Every three months people check whether your sales grew as much as they hoped. When the stock is high, lenders offer more but buying shares back is expensive. When it's low, it's the other way around.
10. **Stay afloat.** "To spend" is your cash and what lenders would still give you. They go by your signed contracts and your equipment. If it runs out, investors save the company and take a quarter of your shares. With under 20% of it, you're out.
11. **Grow.** Hire teams, and buy upgrades as you get bigger: better lenders, one button that orders everything, your own GPUs, a reactor. You can also hire people who take jobs off your hands: an assistant who pitches, a negotiator, chiefs of finance, operations and sales, a chief of staff and a president. With all of them, the company mostly runs itself. Selling shares is always up to you, and you can switch each of them off. The Grow panel lists everything you've bought and what it does for you.
12. Get the company to a trillion dollars. The two big numbers at the top are what it's worth and what your share of it is worth. You can play on after that.
13. A month takes 10 seconds, or less at 2× and 3×. Time also stops when you pause, open a window or leave the page. Keys: 1 to 5 change panels, P pitches, Space pauses.

Settings (the sliders at the top) has switches for the tips, the "what to do next" line, time waiting for you, coming back paused, and the gentle start for your next company. That one turns itself off once you know the game. Starting over is there too.

The game is saved as you go.

## How it works

Rack and Ruin is one of my own games: a business game where the engine you build is mostly made of debt. There's nothing to tap over and over. What you're short of is time, money and equipment, and the game is in choosing what to spend them on.

For years you owe more than you have, and it tends to get worse while you're doing well, because every contract has to be built before it pays. The chart shows it as depth under water. Two things turn it around, and neither is luck. The going rate, shown as what one GPU rents for by the hour, rises a little faster every year, so old contracts are renewed at better prices on equipment that's already paid for. And offers keep getting bigger, with each doubling coming sooner than the last.

- `catalog.js` has everything there is to buy, sign, hire and be asked about, with its numbers. Change one there and the page and tests follow.
- `company.js` has the rules. A company is one plain object, and `step()` lets a little time pass: who gets served, what's paid, what arrives, and who has had enough.
- `app.js` is the page.

What the company is worth goes by what it earns, what it has signed, and what it owns less what it owes. Once it's public, the stock price moves that up or down with people's mood. The mood follows results and late deliveries, and drifts back to fair.

Worry is meant to come from wondering whether you chose well, never from a clock. So nothing on the page counts down to a missed chance, and the few things that happen at random, about one every year and a half, wait for an answer.

The gentle start is one number, `soft`, that goes from 1 to 0. At 1, parts cost half as much, idle ones cost nothing to run, and nobody lends, so there's no debt to be alarmed by. `LESSONS` in `company.js` says what someone has to have tried, and how often, before it starts to fall. Outgrowing it works too.

The page is the same five panels on every screen, one at a time: Sell, Build, Money, Shares and Grow. A wide one only gives them more room.

Reputation runs from 0 to 100, and 50 makes no difference. Every effect is a straight line through that point, so a good name helps exactly as much as a bad one hurts. Each promise counts once, by its size, being late keeps costing, and it all fades slowly back to 50.

Everything is counted by the megawatt it can serve, chips included, so the five can be compared at a glance. The numbers are loosely based on real ones, bent until the game was good. Real neoclouds also have to worry about cooling, networks, taxes and chips wearing out, which this leaves out. It isn't advice about any company, and the suggested names are only jokes about real ones.

It was balanced with simple computer players, thousands of months at a time, some of them using the page's own buttons:

- Someone new who signs only what they can afford owes nothing for about a year and a half, makes money every month until then, is never rescued, and reaches a trillion after about six years.
- Someone new who signs and buys on impulse, or leases whatever they can, gets there too.
- One who starts with the usual game goes about $20 billion under, is out of debt after about five years, and reaches a trillion after about six. That's about a quarter of an hour at normal speed, plus thinking time.
- One who only ever leases in the usual game is rescued again and again.
- One who hires everybody makes about 40 decisions a year at first, over 100 in the third, and almost none after the fifth.

They can't say whether it's fun, only that it works.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window, the light / dark / system switch, the settings and the rows of choices. Its utils plugin saves the game. It loads from jsDelivr, so the folder is just the page, `styles.css` and the three files above. Open `index.html` straight from disk, or see it live. It's one of the apps in [Hatchlings](https://bracketdash.github.io/hatchlings/).

After changing one of those files, run `npm run stamp`. It updates the `?v=` codes in `index.html`, so nobody's browser mixes the new page with an old file it had saved.

Tests: `npm test` (there's nothing to install). `tests/company.test.js` checks the rules, and that a new founder can pay for the first contract whatever they choose to buy. `tests/balance.test.js` plays whole games with the founder in `tests/bot.js` and checks their shape: in debt for four years or more, then out of it, with a trillion in about a quarter of an hour. `tests/page.test.js` checks that the `?v=` codes are up to date.
