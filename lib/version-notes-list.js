// ---------------------------------------------------------------------------
// Version notes: the list (Andrew 12/7).
//
// One entry for each change the team should hear about. Agility numbers each
// one by itself the first time the server starts with it: YY.MM.NNN, the year
// and month it went live and its number that month (26.12.001). The number is
// kept in the database from then on and never changes. Everyone who can open
// one of the entry's pages is shown the note once, in a popup, the next time
// they open any Agility page. See lib/version-notes.js and
// docs/company/version-notes.md.
//
// How an entry gets here: it is written with the change it describes, shown to
// Andrew as the recommended package for that version number, and approved by
// him before it is pushed. Nothing is typed into Agility.
//
// Rules for an entry:
//   id     Lower-case words and hyphens. It is how Agility knows the note, so
//          it never changes once the note is live. Rewording title or text
//          later is fine and does not show the note to anyone again.
//   kind   "new" (a page or feature that was not there), "improved" (something
//          that works better), "fixed" (something that was wrong).
//   title  A few words. What it is called on screen.
//   text   One to three plain sentences: what changed for the person reading.
//   pages  The pages it belongs to. Someone who can open any one of them is
//          told. ["*"] is everyone.
//   link   Optional. The page the note's "Open" link goes to, when it should
//          not be the first of `pages` the reader can open.
//   live   Optional "YYYY-MM-DD", only to file a note under a month that has
//          already gone by. Without it, the month is the month the server
//          first starts with the note, which is what "went live" means.
//
// ADD NEW ENTRIES AT THE END. Numbers within a month follow this order.
// Taking an entry out stops it showing; its number is not reused.
// ---------------------------------------------------------------------------

export const VERSION_NOTES = [
  {
    id: "shop-services-page",
    kind: "new",
    title: "Services, Connectors & Accessories",
    text: "One page now holds what the shop offers with each appliance: services, connectors and accessories, set by brand, merch class or subclass. A change there is live at once on the shop, the checkout and wilsonappliance.com.",
    pages: ["/shop-services.html"]
  },
  {
    id: "capacity-engine",
    kind: "new",
    title: "Capacity Engine",
    text: "For each day, how much more delivery and install work can be taken: by crew time, by skillset and by truck space. Find room here, put the date on the order in ePASS, and the next pull counts it. It sits under one Install Dispatch header with the Install Route Board.",
    pages: ["/capacity.html"]
  },
  {
    id: "install-route-board",
    kind: "new",
    title: "Install Route Board",
    text: "Each crew's route for each day, moved around by dragging. Stop order and timing live here; a ticket's date and status still come from ePASS. Nothing on the board writes to ePASS or contacts a client.",
    pages: ["/route-board.html"]
  },
  {
    id: "site-walk-0990",
    kind: "improved",
    title: "Site Walk v0.9.90",
    text: "Site Walk is on v0.9.90. Its built-in spec library grew from 332 models to 627.",
    pages: ["/site-walk-office.html", "/site-walk.html", "/site-walk-report.html"]
  },
  {
    id: "raffle-prizes",
    kind: "new",
    title: "Raffle Prizes",
    text: "A page every employee can open while a raffle is on: the prizes, with pictures, and the rules. An executive sets the title, the pictures and the last day, and it closes by itself at midnight that night. Executives find it under HR.",
    pages: ["/raffle.html"]
  },
  {
    id: "service-form-card-step",
    kind: "fixed",
    title: "Service request form: the card step",
    text: "Clients are no longer stopped at the card step by a long problem description or two numbers in the phone box. The form says so when the card boxes are slow or fail to load, a dropped connection after the card saves no longer reads as a decline, and 512-894-0907 is on the form throughout.",
    pages: ["/appliance-service-calls.html"]
  },
  {
    id: "shop-card-step",
    kind: "fixed",
    title: "Online shop and checkout: the card step",
    text: "A shopper whose connection drops while placing an order no longer ends up with a saved card and no order, or with two orders. Both pages say so when the card boxes do not load, with a Try again button.",
    pages: ["/shop-orders.html"]
  },
  {
    id: "request-received-text",
    kind: "new",
    title: "Confirmation text for service requests",
    text: "Text Automations has two new triggers, off until switched on: a confirmation text when a client who chose Text completes the appliance or the HVAC service request form. Each can be tried on your own number first with Only text these numbers.",
    pages: ["/message-automations.html"]
  },
  {
    id: "podium-transition-conversation",
    kind: "improved",
    title: "Transition to Podium opens the conversation",
    text: "The Transition to Podium Conversation button now opens the client's conversation itself when Podium has one. Before, it opened the contact's profile, one tap short.",
    pages: ["/appliance-service-calls.html", "/service-estimates.html", "/quote-follow-up.html", "/dispatch.html"]
  },
  {
    id: "version-notes",
    kind: "new",
    title: "Version notes",
    text: "Each change to Agility now comes with a short note and a number such as 26.12.001: the year and month it went live, then its number that month. You see each note once, and only for pages you can open. The Version link in the footer has them all.",
    pages: ["*"]
  },
  {
    id: "ordering-report-order-export",
    kind: "new",
    title: "Ordering Report: Export a sales order",
    text: "Each sales order on the Ordering Report has an Export button beside its margin. It downloads the lines still to be ordered from that supplier as a file for the supplier's order upload: model, quantity, requested date, and a comment with the order number and customer. Returns and lines already marked are left out, and nothing is marked ordered.",
    pages: ["/written-models.html"]
  }
];
