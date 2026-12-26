# Price stamp: the price level and date on every order line

*Andrew, 12/26/2026, on a December sale for a June project that is not ordered until March: "Can we stamp an order line with the price level and date it was saved in NetSuite?" Then: "I can follow instructions so if you can write the script, that will work. I'm planning on having you and I build the quote tool and POS. I don't want quotes to live in netsuite anyway, but sales orders will. We'll need the logic for both quotes and sales orders that need to save to NetSuite. If we have the order line stamped with the price level and date it was added, we can build a report of aging pricing lines anytime we want at the brand level so I can check it and if the pricing is no longer valid or there will be margin compression, I can notify sales to collect so I can preorder and store or know that we'll take a lower margin, etc."*

*Andrew, 12/26/2026 4:02 PM, on the first version, which never moved a stamp: "the date should move when the line is repriced because the pricing is now pulling from the current prices, not historic pricing right? We'll control that in Agility POS, so it should be today's pricing engine and that will override the price and date stamp on the line."* The rule below is the second version.

**The script runs inside NetSuite, not in Agility.** It is `scripts/netsuite/waca_ue_price_stamp.js` in this repo so there is one place to find it. Nothing in Agility loads it. It is not installed until Andrew follows the steps below.

## The rule

**The stamp is the day the line's price was last set, and the level it was set from.** One rule, for NetSuite now and for Agility's quote tool and POS when they are built:

1. **A new line is stamped today** with the name of the price level on it.
2. **A re-priced line is stamped again, today.** Re-pricing reads the current prices, so the line is no longer on the old ones. Re-priced means the line's price level changed, its rate changed, or its product was swapped for another.
3. **A change of quantity alone is not a re-price.** Nor is saving the order again, or adding a line beside it. The stamp stands.
4. **A stamp that comes with the save always stands.** When Agility's POS prices or re-prices a line, its pricing engine sends the price, the date and the level together, and the script leaves all three alone. A date a person types over stands the same way.
5. **A quote's stamp travels with it.** A line quoted in December and saved as an order in February still says December, unless it was re-priced on the way.

That leaves exactly the lines the aging report is for: sold on an old price sheet and not re-priced since.

What a NetSuite order line already kept before this: its price level (which can be changed later), its rate, and a PO rate. What it did not keep: any date of its own.

## What the script does in NetSuite

A user event script on Sales Order, before the order is saved.

- **Two line fields, and nothing else, are written:** `custcol_waca_price_date` (Price Date) and `custcol_waca_price_level` (Price Level When Priced).
- **The date is the Central-time calendar date**, whatever time zone NetSuite's server is in.
- **The level is its name as text**: "Wilson Price (Base Price)", "UMRP", "F&P DCS PTP Builder". A rate typed by hand reads "Custom". Text was chosen so the stamp still reads right if a level is later renamed or removed, and so Agility can send the name its own pricing engine used.
- **How it tells a re-price:** it compares each line with the order as it was before the save: the product, the price level and the rate (on a line with no rate, the amount).
- **How it tells a stamp came with the save:** the line is new and already has a Price Date, or its Price Date or its level text is not what the line held before the save.
- **Skipped:** subtotal, discount, markup, description, payment and group lines.
- **A line that was on an order before the script was installed** has no stamp. The first time that order is saved again, the line takes the day the order was first saved (failing that, the order's date), not today. If it is re-priced in that save it takes today. An order never saved again stays unstamped, and the report will read its order date instead.
- **It never stops an order from saving.** If anything goes wrong it writes one line to its own log ("Price stamp skipped") and the order saves as usual.
- **To change a stamp by hand,** type over Price Date on the line. It stands until the line is re-priced.

## Installing it (Andrew, about ten minutes)

You need the Administrator role. If a screen does not read the way a step says, stop and send a screenshot.

### 1. Make the two line fields

**Customization > Lists, Records, & Fields > Transaction Line Fields > New**, twice.

| | First field | Second field |
| --- | --- | --- |
| Label | `Price Date` | `Price Level When Priced` |
| ID | `_waca_price_date` | `_waca_price_level` |
| Type | Date | Free-Form Text |
| Store Value | ticked | ticked |
| Applies To subtab | tick **Sale Item** | tick **Sale Item** |

- **The ID has to be typed exactly.** NetSuite puts `custcol` in front, which makes `custcol_waca_price_date` and `custcol_waca_price_level`, the names the script looks for.
- Leave everything else as it comes. Save each.

### 2. Add the script

1. **Customization > Scripting > Scripts > New.** The Upload Script File page opens.
2. Beside **Script File**, point to the right of the list until a **plus** appears and click it. Choose `C:\dev\wilson-agility\scripts\netsuite\waca_ue_price_stamp.js`, fill in what the pop-up requires, and **Save**.
3. Click **Create Script Record.**
4. **Name:** `Price stamp on order lines`. **ID:** `_waca_price_stamp`.
5. On the **Deployments** subtab add one line:
   - **Applies to:** Sales Order
   - **ID:** `_waca_price_stamp_so`
   - **Deployed:** Yes
   - **Status:** Testing
   - **Log Level:** Error
   - **Execute as Role:** Administrator
   - Click **Add**.
6. **Save.**

*Testing* means NetSuite runs it only for the script's owner, which is you. Nobody else's orders are touched yet.

### 3. Try it on one order

1. Enter a sales order for a test customer with two products. Save it.
2. Open it. On both lines, **Price Date** should be today and **Price Level When Priced** should be the line's price level.
   - If the two columns are not on your order form, the stamp is still saved. Tell Claude the order number and it can try to read the two fields back.
3. Edit the order. On both lines type over **Price Date** with `12/1/2026`. Save. Both lines should still say 12/1/2026.
4. Edit it again. On the first line change the price level. On the second line change only the quantity. Save.
5. The first line should now say today and its new level. The second line should still say 12/1/2026.
6. Delete or close the test order.

### 4. Turn it on for everyone

1. **Customization > Scripting > Scripts**, open *Price stamp on order lines*, and click its deployment on the **Deployments** subtab. **Edit.**
2. **Status:** Released.
3. On the **Audience** subtab choose every role (tick **Select All** beside Roles if it is there).
4. **Save.**

### If the first version is already in NetSuite

The script file changed on 12/26/2026 (the second version, which moves the date on a re-price). The two fields, the script record and the deployment do not need to be made again. Only the file is replaced.

1. **Documents > Files > File Cabinet**, and open the folder the file was saved in (SuiteScripts unless another was chosen).
2. **Add File**, choose `C:\dev\wilson-agility\scripts\netsuite\waca_ue_price_stamp.js` again, and answer **OK** when NetSuite asks whether to overwrite the file.
3. To be sure NetSuite took it: click the file's name in that folder and look for the words `re-priced` near the top.
4. The second field's label can be changed to `Price Level When Priced`, or left as it is. Only its ID matters to the script.

### Turning it off

Open the deployment, untick **Deployed**, save. Stamps already written stay on their lines.

## What comes after

- **The aging report.** Open order lines not yet on a purchase order, by brand, whose Price Date is before that brand's current price sheet date, with what the line was sold at beside today's price and cost at the same level. That is the list Andrew checks to collect and pre-order, or to accept the lower margin. It needs stamps to have built up, and it needs a NetSuite connection that can read sales order lines: neither the chat's connection nor the Agility Link role can today (the Find Transaction permission, and Sales Order at View).
- **Quotes and the POS in Agility.** When they are built, Agility's pricing engine sets a line's price, level and date together, by the rule above, and sends all three to NetSuite every time it prices or re-prices a line. To settle then: Agility should put the level its engine used on the NetSuite line itself, so NetSuite's own level column and the stamp agree. (If it sent a typed rate under its own level name, and re-priced the same line again the same day at the same level, the script would see no new stamp and write "Custom" over that name.)
- **Other transactions.** The script is on Sales Order only. It can be deployed to another sales transaction with a second line on the Deployments subtab.

## Tested

Locally, against a stand-in for NetSuite's script interface, with the script file loaded exactly as it will be uploaded. Made-up orders, items and levels. Nothing reached NetSuite.

- **46 checks, run in six time zones** (Central, Pacific, UTC, Hawaii, Tokyo, Eastern): a new order; subtotal, discount, description and empty lines left alone; nothing but the two fields written; stamps that arrive with a new order kept; a date with no level. Editing: a change of quantity alone, and a line added beside it, leave a stamp alone; a new price level, a new level at the same rate, a rate typed by hand, a rate changed under the same level, a new amount on a line with no rate, and a swapped product each stamp the line again today; a line stamped earlier today takes the new level; a re-priced line that arrives with its own new date or level keeps what was sent; a date typed over by hand stands; a line from before the script takes the order's first-saved day, or today when it is re-priced in the same save; saving twice. The level's name from the line, by lookup, "Custom", and when the lookup is refused. Delete, inline edit and view left alone; a failure inside, and a failing log, never stopping the save. The Central date at midnight, at both clock changes, at new year, on a leap day and at 4,000 other moments from 2026 to 2037.
- **The first version against the second, on the same 6,000 made-up orders (18,841 lines), in the same six time zones.** Every line that was not re-priced came out exactly as the first version stamped it. Every re-priced line came out by the new rule: today and the level now on the line, or the stamp that was sent with it.

### Not tested

- **Inside NetSuite.** It cannot be run there from here. Step 3 above is its first real test.
- Whether NetSuite hands the script a line's rate and price level the same way before and after a save in which nobody touched them. If it did not, an untouched line would be stamped again. The second line in step 3 is the check for this.
- Whether the order line hands the script its level's name at save. If it does not, the script looks the name up, which is why the deployment runs as Administrator.
- Orders saved by a CSV import, by another script, or through the API. NetSuite runs user event scripts for these unless a preference on that import or integration says otherwise.
- What the two columns look like on Wilson's own order form.

## Where things are

- `scripts/netsuite/waca_ue_price_stamp.js`: the script. `scripts/` is not served by Agility.
- NetSuite's own help for the screens above: [Creating a Script Record](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4489062315.html), [Deploying a Script by using the Deployments Sublist](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4490584904.html) and [Editing Files in the File Cabinet](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N542738.html).
