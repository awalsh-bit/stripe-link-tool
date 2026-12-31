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
// How an entry gets here: it is written with the change it describes and added
// here with it (Andrew 12/26: "I'm good with you just adding them as long as
// they don't sound weird (and especially restrictive) for any users"). He is
// told what was added. Nothing is typed into Agility.
//
// Rules for an entry:
//   id     Lower-case words and hyphens. It is how Agility knows the note, so
//          it never changes once the note is live. Rewording title or text
//          later is fine and does not show the note to anyone again.
//   kind   "new" (a page or feature that was not there), "improved" (something
//          that works better), "fixed" (something that was wrong).
//   title  A few words. What it is called on screen.
//   text   One short sentence, two at most, about 140 characters: what changed
//          for the person reading, in words they would use themselves. No
//          explaining how Agility works inside. Read it as someone on the
//          line would before it is added (docs/DEV-NOTES.md). Never say who
//          can't do something; if a change is only for some of the people on
//          a page, pick `pages` so only they are told.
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
    text: "One page now sets the services, connectors and accessories the shop offers with each appliance.",
    pages: ["/shop-services.html"]
  },
  {
    id: "capacity-engine",
    kind: "new",
    title: "Capacity Engine",
    text: "Shows how much more delivery and install work each day can take.",
    pages: ["/capacity.html"]
  },
  {
    id: "install-route-board",
    kind: "new",
    title: "Install Route Board",
    text: "Each crew's route for each day. Drag a stop to reorder it; the date still comes from ePASS.",
    pages: ["/route-board.html"]
  },
  {
    id: "site-walk-0990",
    kind: "improved",
    title: "Site Walk v0.9.90",
    text: "The spec library grew from 332 models to 627.",
    pages: ["/site-walk-office.html", "/site-walk.html", "/site-walk-report.html"]
  },
  {
    id: "service-form-card-step",
    kind: "fixed",
    title: "Service request form: the card step",
    text: "Fixed two things that stopped clients at the card step. The form now shows 512-894-0907 throughout.",
    pages: ["/appliance-service-calls.html"]
  },
  {
    id: "shop-card-step",
    kind: "fixed",
    title: "Online shop and checkout: the card step",
    text: "A dropped connection while placing an order no longer loses the order or doubles it.",
    pages: ["/shop-orders.html"]
  },
  {
    id: "request-received-text",
    kind: "new",
    title: "Confirmation text for service requests",
    text: "Clients can get a confirmation text after sending a service request. It is off until switched on in Text Automations.",
    pages: ["/message-automations.html"]
  },
  {
    id: "podium-transition-conversation",
    kind: "improved",
    title: "Transition to Podium opens the conversation",
    text: "The button now goes straight to the client's conversation instead of their profile.",
    pages: ["/appliance-service-calls.html", "/service-estimates.html", "/quote-follow-up.html", "/dispatch.html"]
  },
  {
    id: "version-notes",
    kind: "new",
    title: "Version notes",
    text: "You'll see a short note like this when something changes in Agility. The Version link at the bottom of any page has them all.",
    pages: ["*"]
  },
  {
    id: "ordering-report-order-export",
    kind: "new",
    title: "Ordering Report: Export a sales order",
    text: "Each sales order has an Export button. It downloads the lines still to order as a file for the supplier's order upload.",
    pages: ["/written-models.html"]
  },
  {
    id: "shop-brand-grid",
    kind: "new",
    title: "Online Shop Orders: Brands on the website",
    text: "Set what the website shows for each brand, and exclude a brand from promo codes. Sub-Zero, Wolf, Cove and Gaggenau now show open box only.",
    pages: ["/shop-orders.html"]
  },
  {
    id: "ach-verify-hold-email",
    kind: "new",
    title: "Payment Links: Bank verification email",
    text: "When a bank payment needs verifying, whoever made the link gets an email with what to tell the customer.",
    pages: ["/dashboard.html"]
  },
  {
    id: "service-dashboard",
    kind: "new",
    title: "Service Dashboard",
    text: "Open service orders by type, and what each type billed and collected this month.",
    pages: ["/service-dashboard.html"]
  },
  {
    id: "ordering-report-szwc-dates",
    kind: "new",
    title: "Ordering Report: Sub-Zero delivery dates",
    text: "Upload Sub-Zero's dates to see which to move and which lines stock could cover.",
    pages: ["/written-models.html"]
  },
  {
    id: "po-eta-szwc-trucks",
    kind: "improved",
    title: "PO ETA Import Builder: Sub-Zero trucks",
    text: "Sub-Zero dates now go to the truck they make, holiday trucks included.",
    pages: ["/po-eta-import.html"]
  },
  {
    id: "site-walk-storage",
    kind: "improved",
    title: "Site Walk: more room on the phone",
    text: "Walks are kept in the phone's larger storage, so the 5 MB room limit is gone, and the phone is asked to keep them.",
    pages: ["/site-walk-office.html", "/site-walk.html", "/site-walk-report.html"]
  },
  {
    id: "service-request-duplicates",
    kind: "improved",
    title: "Service requests: likely duplicates",
    text: "A client sending a request we already have is told so. One that still comes through is marked Possible duplicate on the queue.",
    pages: ["/appliance-service-calls.html"]
  },
  {
    id: "site-walk-archive",
    kind: "improved",
    title: "Site Walks: archive, and Agility's header",
    text: "Walks can be archived from the list and restored from Show archived walks. The site walk pages now have Agility's header and footer.",
    pages: ["/site-walk-office.html", "/site-walk.html", "/site-walk-report.html"]
  },
  {
    id: "waivers",
    kind: "new",
    title: "Waivers",
    text: "Send a client or builder a waiver to sign online, and look up and email signed copies.",
    pages: ["/waivers.html"]
  },
  {
    id: "inventory-lookup-unit-list",
    kind: "improved",
    title: "Inventory Lookup: salesperson and unique price",
    text: "Each unit now shows its salesperson by name and its unique price, with the customer behind the [i] by the order number.",
    pages: ["/inventory-lookup.html"]
  },
  {
    id: "paid-history-send-rows",
    kind: "fixed",
    title: "Paid History: Text and Email boxes",
    text: "The Text and Email boxes under a payment no longer close by themselves while you're typing.",
    pages: ["/dashboard.html"]
  },
  {
    id: "commissions-paid-on-ticket",
    kind: "fixed",
    title: "Sales Commissions: paid invoices held as Unpaid",
    text: "An invoice with a deposit more than 13 months old no longer shows as Unpaid.",
    pages: ["/commissions.html"]
  },
  {
    id: "cosmetic-damage-photos",
    kind: "fixed",
    title: "Cosmetic Damage Form: photos",
    text: "Portrait photos no longer come out sideways, and very large photos open. A photo that can't be opened says why and can be retaken.",
    pages: ["/install-damage.html"]
  },
  {
    id: "service-form-empty-boxes",
    kind: "fixed",
    title: "Service request forms: a missed box",
    text: "If a client misses a required box, the form now outlines it, says what's missing and scrolls to it.",
    pages: ["/appliance-service-calls.html"]
  },
  {
    id: "ordering-report-export-templates",
    kind: "improved",
    title: "Ordering Report: Export templates",
    text: "Export asks which supplier template to use, starting with the order's own supplier, and now makes Composition Brands' Excel order file.",
    pages: ["/written-models.html"]
  },
  {
    id: "service-queue-copy-in-view",
    kind: "fixed",
    title: "Service Request Queue: fits the screen",
    text: "The SetupIntent and its Copy button no longer go off the right edge on smaller screens.",
    pages: ["/appliance-service-calls.html"]
  },
  {
    id: "service-commission-week-tickets",
    kind: "improved",
    title: "My Service Commission: tickets by week",
    text: "Open any week to see the tickets behind it, including credits, and what each one adds.",
    pages: ["/my-service-commissions.html", "/service-commissions.html"]
  },
  {
    id: "service-dashboard-attainment-dial",
    kind: "improved",
    title: "Service Dashboard: department attainment",
    text: "A dial at the top shows dollars collected this quarter against quota.",
    pages: ["/service-dashboard.html"]
  },
  {
    id: "service-commission-two-decimals",
    kind: "improved",
    title: "Service Commissions: attainment to two decimals",
    text: "Attainment is now worked out to two decimal places (87.34%, not 87%), and the commission follows it.",
    pages: ["/my-service-commissions.html", "/service-commissions.html"]
  },
  {
    id: "service-dashboard-age-turn-time",
    kind: "improved",
    title: "Service Dashboard: median age and turn time",
    text: "Open orders now show their median age, and finished orders their median turn time, by type and by technician.",
    pages: ["/service-dashboard.html"]
  },
  {
    id: "ordering-report-unit-rows",
    kind: "improved",
    title: "Ordering Report: one row per unit",
    text: "A line for more than one unit is now one row per unit, each with its own buttons.",
    pages: ["/written-models.html"]
  },
  {
    id: "text-automations-template-reason",
    kind: "fixed",
    title: "Text Automations: template list",
    text: "Says why when Podium won't hand over the templates, and has a Reconnect Podium link.",
    pages: ["/message-automations.html"]
  },
  {
    id: "catalog-check-website-view",
    kind: "new",
    title: "Catalog Check: website vs NetSuite",
    text: "A second view compares the website with NetSuite: models missing from either one, and brands or categories that differ.",
    pages: ["/catalog-check.html"]
  },
  {
    id: "website-brand-rules-page",
    kind: "new",
    title: "Website Brand Rules",
    text: "One table for every brand: what the website shows, what we carry and the brand's links. Archive the ones you don't need.",
    pages: ["/website-brand-rules.html"]
  },
  {
    id: "checkout-pickup-no-install",
    kind: "improved",
    title: "Website checkout: pickup orders",
    text: "When a client chooses pickup, installation comes off the order and the checkout tells them why.",
    pages: ["/shop-orders.html"]
  },
  {
    id: "services-scope-of-work",
    kind: "improved",
    title: "Services: scope of work",
    text: "Write what each installation, connector and delivery includes, then show it to clients at checkout.",
    pages: ["/shop-services.html"]
  },
  {
    id: "inventory-lookup-weeks-of-supply",
    kind: "improved",
    title: "Inventory Lookup: weeks of supply",
    text: "Manager mode now shows how many weeks a model's available units should last, based on the last 12 months.",
    pages: ["/written-models.html"], // Manager mode is for the people who have this page, so only they are told
    link: "/inventory-lookup.html"
  },
  {
    id: "ordering-report-stock-sku-check",
    kind: "improved",
    title: "Ordering Report: Stock SKU Check",
    text: "Each supplier has a Stock SKU Check button. Pick brands and merch classes to see the top sellers and how many weeks of stock are left.",
    pages: ["/written-models.html"]
  },
  {
    id: "netsuite-link",
    kind: "new",
    title: "NetSuite Link",
    text: "Agility can now read from NetSuite. The NetSuite Link page shows the connection and the price levels by brand.",
    pages: ["/netsuite-link.html"]
  },
  {
    id: "brand-pricing-strategy",
    kind: "new",
    title: "Brand Pricing Strategy",
    text: "Set how each brand's price levels are priced: from the price sheet, cost plus, or a percent off another level.",
    pages: ["/brand-pricing.html"]
  },
  {
    id: "brand-pricing-price-files",
    kind: "improved",
    title: "Brand Pricing Strategy: price files",
    text: "Add a brand's price file, pick the column for its cost and each price level, and see every price before it's used.",
    pages: ["/brand-pricing.html"]
  },
  {
    id: "brand-pricing-send",
    kind: "improved",
    title: "Brand Pricing Strategy: send to NetSuite",
    text: "Send a brand's prices and costs to NetSuite. Every change is shown first and checked in NetSuite afterwards.",
    pages: ["/brand-pricing.html"]
  },
  {
    id: "model-replacements-netsuite",
    kind: "improved",
    title: "Model Replacements: NetSuite",
    text: "Mark a retired model in NetSuite from its row: pick a status and press Send. Its replacement goes with it.",
    pages: ["/brand-sales.html"], // Model Replacements rides the Brand Sales grant
    link: "/model-replacements.html"
  },
  {
    id: "items-from-netsuite",
    kind: "improved",
    title: "Items come from NetSuite",
    text: "Agility now gets its item list from NetSuite by itself every few minutes. No more uploading the items export.",
    pages: ["/written-models.html"]
  },
  {
    id: "shop-details-from-netsuite",
    kind: "improved",
    title: "Shop: product details from NetSuite",
    text: "A shop tile's details now come from the item's long description in NetSuite, for every model that has one.",
    pages: ["/shop-orders.html"]
  },
  {
    id: "shop-outlet-deals-only",
    kind: "improved",
    title: "The shop is Outlet Deals",
    text: "The shop now lists open box, floor models and closeouts only. New appliances are bought on wilsonappliance.com.",
    pages: ["/shop-orders.html"]
  },
  {
    id: "shop-orders-plain-top",
    kind: "improved",
    title: "Online Shop Orders: a plainer top",
    text: "The top of the page is shorter. The Clearance Hit List link is gone: those units are in Inventory Lookup, under Closeouts.",
    pages: ["/shop-orders.html"]
  },
  {
    id: "brand-pricing-website",
    kind: "new",
    title: "Brand Pricing Strategy: the website",
    text: "A brand's Online Price can be the website's price. Pick a Strikethrough price in the brand's drawer and switch it on.",
    pages: ["/brand-pricing.html"]
  },
  {
    id: "brand-pricing-under-cost",
    kind: "improved",
    title: "Brand Pricing Strategy: under cost",
    text: "A price under its cost is now sent to NetSuite like any other. It is still shown in red.",
    pages: ["/brand-pricing.html"]
  },
  {
    id: "commission-exception-from-notice",
    kind: "improved",
    title: "Commission exceptions: fix it from the request",
    text: "The notice now goes straight to the request on Sales Commissions, and each line can be corrected right there.",
    pages: ["/commissions.html"]
  },
  {
    id: "service-longer-warranty",
    kind: "improved",
    title: "Service requests: longer warranties",
    text: "The request form asks no card inside a brand's longer warranty. Warranty brands on the queue keeps the brands and their months.",
    pages: ["/appliance-service-calls.html"]
  },
  {
    id: "service-duplicate-unknown",
    kind: "fixed",
    title: "Service queue: false Possible duplicate marks",
    text: "Requests are no longer marked as duplicates just because both had Unknown typed as the serial number.",
    pages: ["/appliance-service-calls.html"]
  },
  {
    id: "service-recall",
    kind: "new",
    title: "Service queue: recalls",
    text: "A request with the same serial as a call scheduled in the last 90 days is marked Recall once the client confirms we have been out.",
    pages: ["/appliance-service-calls.html"]
  },
  {
    id: "service-brands",
    kind: "new",
    title: "Service queue: Service brands",
    text: "Warranty brands is now Service brands. Tick the brands we service: the request form lists those, named as in NetSuite.",
    pages: ["/appliance-service-calls.html"]
  },
  {
    id: "order-export-ge",
    kind: "new",
    title: "Ordering Report: GE order file",
    text: "Ordering Report: Export has a GE CustomerNet template, with a drop-down for the sales agreement. The list is kept in the same box.",
    pages: ["/written-models.html"]
  },
  {
    id: "order-export-bsh",
    kind: "new",
    title: "Ordering Report: BSH order file",
    text: "Ordering Report: Export has a BSH template, picked to start with on Bosch, Thermador and Gaggenau orders.",
    pages: ["/written-models.html"]
  },
  {
    id: "retail-order-export",
    kind: "new",
    title: "Ordering Report: Retail Order Export",
    text: "Ordering Report: the green cart adds a line to its supplier's Retail Order Export. Exporting makes one file and marks those lines ordered.",
    pages: ["/written-models.html"]
  },
  {
    id: "thermador-builder-quote",
    kind: "new",
    title: "Promotion Maximizer",
    text: "New on the Sales menu: Promotion Maximizer. Build a Thermador builder package, or upload a quote PDF to check prices and gifts.",
    pages: ["/thermador-quote.html"]
  },
  {
    id: "promotion-maximizer-build",
    kind: "improved",
    title: "Promotion Maximizer: search, gifts and full UMRP",
    text: "Search each group to add models and drag Gift onto one. A package that misses the Preferred Builder rules is priced at full UMRP.",
    pages: ["/thermador-quote.html"]
  },
  {
    id: "brand-sales-netsuite-lists",
    kind: "improved",
    title: "Brand Sales: NetSuite's brands and suppliers",
    text: "The Brand and Supplier lists on Brand Sales now come from NetSuite. Anything sold that NetSuite does not list is under its own heading.",
    pages: ["/brand-sales.html"]
  }
];
