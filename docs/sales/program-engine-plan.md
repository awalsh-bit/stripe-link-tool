# A plan for one program engine

*Written 12/30/2026. A plan only: nothing here is built. It starts from Cayden's Thermador Builder Quote (named Promotion Maximizer from 12/31), which is installed as he delivered it (`docs/thermador-quote/IN-AGILITY.md`).*

## What Andrew asked

Andrew, 12/30/2026, 10:28 PM: "this type of program where we need to optimize programs by grouping items is going to be a theme for a lot of brands and will include house offers and I'd love for it to include out online/mail-in rebates at some point too because this logic will need to exist for Agility POS. ... how the code should be built in a way that it can be reshaped for all sorts of discount codes, promo codes, showing a direct price or showing a discount line etc".

Asked which kind of program should come second, so the engine is shaped by a real case: another maker's package program.

## What Cayden's tool already proves

His `engine.js` is pure functions with no screen code, and it already has the four parts any program has:

| Part | In his engine | What is fixed to Thermador today |
|---|---|---|
| A price list | `models.json`: model, brand, a category, list and program price | One brand family, one price column |
| What earns | `giftsEarned`: counts by category, then "a bottom-freezer, or two columns" and so on | The rules are written as code |
| What it gives | `giftOptions`: free, a fixed upgrade price, half off, a bundled accessory, a gift that costs two or three | The four kinds are written as code |
| The best use | `bestGifts`: tries every allowed combination and keeps the one that takes the most off | Nothing. This part is general already |

It also has two things worth keeping in any engine: it says **what is missing** to earn the next tier, and it **checks a quote that is already written** against the rules.

## The shape

Rules become data. One engine reads them. Five kinds of thing:

1. **Program.** A name, who funds it (the maker or Wilson), who it is for (retail, builder, trade partner, employee), where it applies (showroom quote, the shop, POS), its dates, and whether it needs a code.
2. **Groups.** A named set of items: a list of models, or a brand with a merch class or subclass (Agility already has these from NetSuite), with an optional price floor. "Any Thermador bottom-freezer" and "these 14 models" are both groups.
3. **Earning.** What a cart must hold: counts from groups, joined by all-of and any-of. "One from A, or two from B" earns one. Tiers stack: "and one more from C" earns another. A cart can also qualify by spend.
4. **Rewards.** What an earned unit buys: an item free, an item at a fixed price, a percentage or an amount off an item or off the order, an instant rebate, or a rebate claimed later (mail-in or online, with its form and deadline). A reward can cost more than one earned unit, and can bring a second item with it.
5. **Showing.** For each reward, how it reads on a quote, an order and a receipt: as the item's own price, as a discount line under the item, or as a separate line at the bottom. A rebate claimed later never lowers what the client pays today, so it is always its own line with what to do next.

Plus **stacking**: which programs can be used together, and which wins when they cannot.

## What the engine answers

Given a cart, who the client is, the date and any code typed:

- every program that applies, and the best allowed combination of them;
- the lines to show, already in the form each program asks for;
- what the client pays today, and what comes back later;
- what is missing for the next tier, in words;
- why, for each line, so a salesperson or an auditor can follow it.

The server works it out and has the final say. A page may run the same code to feel instant, but a price is never taken from the page.

## What it must not do

- No cost or margin in anything it sends to a screen the sales floor sees. Margin after a program is an executive view.
- A price the maker does not let us advertise is never sent to a shop page. A program can change a price only where that price may be shown.
- A code is private until someone switches it on.
- It stores nothing about a client by itself. A saved quote or an order is where the result lives.

## Steps

1. **Now, done:** Cayden's tool in Agility as he built it, for builders' Thermador packages.
2. **The second case.** One more maker's package program, written as data from the start, with a small engine that reads it. Then Thermador's rules written as the same kind of data, and both run through the one engine. The engine is right when it gives Cayden's answers on his own test packages. Until it does, his page stays as it is.
3. **A page to keep programs on**, so a new quarter is typed in or uploaded by the office, not rebuilt as files. Dates start and end programs by themselves.
4. **House offers and promo codes.** The shop's codes move onto the same engine, one at a time, each checked against what it gives today.
5. **Rebates claimed later.** The engine already lists them (step 2's shape has them). This step adds the paperwork: the form, the deadline, and a reminder for the client.
6. **Where a result goes.** A saved quote in Agility, then lines sent to NetSuite, then POS. Each of those reads the engine's lines and adds nothing of its own.

## Open questions for Andrew

- Which maker's package program is the second case, and where its rules are written down.
- Whether builders and retail clients ever get the same program at different prices, or always different programs.
- Whether a quote priced under a program should be saved in Agility at once, or stay a thing to read and copy for now.
- Who keeps the programs up to date each quarter.
