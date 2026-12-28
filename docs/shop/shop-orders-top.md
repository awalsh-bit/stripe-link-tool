# Online Shop Orders: the top of the page

*Changed 12/27. Andrew, with a picture of the page: "this header is dated - I think we can retire clearance hit list as the information is available via inventory lookup now".*

## What was there

- The note under the heading sent people to the **hit list** and spoke of "hit-list locks". The Clearance Hit List page was retired on 11/11: its address forwards to Inventory Lookup with Closeouts switched on. The link and the words were left behind.
- The two lines beside the buttons read like a log: "Snapshot: ePASS feed 2026-12-27T21:00:02 · 2,843 serials · condition flags live · written-to excluded", and a price line naming the price list's layout and its columns.

## What it says now

| Was | Now |
| --- | --- |
| Web orders from shop.wilsonappliance.com — claim one, build the ticket in ePASS, then complete it here to flip its hit-list locks to Sold. Canceling releases them. Client account admin moved to Shopper Profiles. | Orders placed on wilsonappliance.com and the Outlet. Claim one, build the ticket in ePASS, then complete it here, which marks its units sold. Canceling an order puts them back on sale. Client accounts are on Shopper Profiles. |
| Snapshot: ePASS feed … · 2,843 serials · condition flags live · written-to excluded · 12/27/26, 9:05 PM | Stock from ePASS: 2,843 units · 12/27/26, 9:05 PM |
| **Rebuild from ePASS feed** | **Update stock now** |
| **Upload ExportModel .xlsx** | **Upload a stock file** |
| MAP/UMRP floor prices: 9,305 models · fetched … · RetailDeck layout (streamed) · … · thumbnails: 95,270 models (same fetch) | Advertised prices (MAP): 9,305 models · 12/27/26, 2:31 AM · Photos: 95,270 models |
| **Refresh MAP prices** | **Update advertised prices** |

- **When stock is more than 48 hours old:** "Online ordering is paused: stock from ePASS is more than 48 hours old. Press **Update stock now**. If ordering stays paused, ePASS has stopped sending stock."
- **An uploaded file** is named on the stock line. One without the Serial Type column says what that costs and what to do.
- **How the price list was read** (its layout and columns) is no longer on the page. An executive sees it by resting the pointer on the price line.
- **On an order:** "RF100 could not be held for this order: someone took it first." and, when cancelling, "Its units go back on sale right away."
- **Upload Center:** the Serialized Inventory card says it feeds Inventory Lookup and the Online Shop.

Every button asks the server for exactly what it asked before. Only words changed, plus the colours below.

## Dark scheme

Reading the page in the dark scheme showed four things that could not be read, all there before this change: the upload button and the unselected filter buttons (light text on white), an order's lines (dark text on a dark card), and the red warnings. They are readable now. The other three schemes look as they did. The cards further down the page were not gone through in dark.

## The hit list itself

- The page was already retired (11/11). `clearance.html` was still in the folder, never shown, because its address forwards. It is moved to `_to_delete/`.
- **The holds are not retired.** When an order is placed online its units are held so the floor cannot sell them twice; completing the order marks them sold and cancelling frees them. That is what "hit-list locks" meant, and it works as before.
- **Left in `server.js`:** `GET /api/clearance`, `POST /api/clearance/status` and `POST /api/clearance/price` have no page calling them since 11/11. `POST /api/clearance/release` is used by the Express Assortment Catalog. None was touched.

## Checked before delivery

In a real browser against a stand-in with made-up orders, stock and prices (65 checks), the new page beside the page as it was, signed in as a salesperson:

- the words above, and that nothing at the top uses a word `docs/DEV-NOTES.md` keeps off a screen;
- the order list under each filter, the filter counts and every card below, word for word as they were, and no element's id changed;
- each state of the stock line and the price line: none yet, stale, an uploaded file, a file name and an error message with markup in them shown as text, prices not set up, not in yet, a failed update;
- the three buttons asking for the same thing as before and saying what came back; a made-up stock file read to the same number of units by the old page and the new;
- cancelling an order still sends the reason;
- green, red, purple and dark, on a desktop and a phone: nothing runs off the side, and every line at the top, the filter buttons and an order's lines can be read.

## Not tested

The real server and real orders. No request, address or permission changed.

## Where the code is

`shop-orders.html` (words, `.ws-alert`, three dark-scheme lines of CSS), `epass-uploads.html` (one line), `lib/version-notes-list.js` (`shop-orders-plain-top`). `clearance.html` moved to `_to_delete/`.
