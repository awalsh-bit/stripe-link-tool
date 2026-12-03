# Truck sizes

Andrew, 12/3, with the list of company vehicles in Samsara: "Can you do some research on the approximate point count? I'm looking for points as if 1 point is 1% of a 53' trailer. If you could load that against the vehicles for me, it would be a big help on the next deploy."

This is that research, and how the sizes get onto the vehicles. They are **worked out from published figures and from what Andrew said about the trucks, not measured**. Nobody walked a truck with a tape.

Later the same day Andrew settled the two that mattered most ("the 650 is 26' box truck"; "all 450s are 9ft except truck 4 is 11ft 4in", truck 4 being the 2015 with plate GSW7862) and sent the fleet master sheet, which gave each vehicle's unit name and VIN. The first version of this list assumed a 12 ft bed on every F-450 (15 points); that was wrong and is corrected here.

## What a point is

One point is 1% of a 53-foot trailer. Capacity takes the trailer as 3,800 cubic feet, so **a point is 38 cubic feet** and a full trailer is 100 (`docs/dispatch/capacity-engine.md`). Published figures for a 53-foot dry van run from about 3,800 to 4,200 cubic feet (about 52 ft 6 in long, 8 ft 4 in wide, 9 ft high inside), so 3,800 is the low end of the range.

A vehicle's size is its cargo space in cubic feet, divided by 38, to the nearest half point under 10 and the nearest whole point above.

## The sizes

| Unit | Vehicle | Plate | Sized as | Cubic feet | Points |
| --- | --- | --- | --- | ---: | ---: |
| Box Truck | 2022 Ford F-650 | VJC9696 | 26 ft box (Andrew) | 1,700 | **45** |
| Del 1 | 2021 Ford F-450 | PBR2277 | Open bed, 9 ft (Andrew) | 432 | **11** |
| Del 2 | 2025 Ford F-450 | WKS7238 | Open bed, 9 ft (Andrew) | 432 | **11** |
| Del 3 | 2015 Ford F-450 | DNL9911 | Open bed, 9 ft (Andrew) | 432 | **11** |
| Del 4 | 2015 Ford F-450 | GSW7862 | Open bed, 11 ft 4 in (Andrew) | 544 | **14** |
| Del 5 | 2021 Ford F-450 | PTN2007 | Open bed, 9 ft (Andrew) | 432 | **11** |
| Del 6 | 2021 Ford F-450 | PJK6480 | Open bed, 9 ft (Andrew) | 432 | **11** |
| SV 8 | 2015 Ford Transit 250 | GSW7867 | Medium roof, 148 in wheelbase (VIN) | 357 | **9.5** |
| CAB 1 | 2014 Ford E-250 | HNN1264 | Extended van (VIN) | 278 | **7.5** |
| SV 1 | 2012 Ford E-250 | BH64589 | Regular van (VIN) | 238 | **6.5** |
| SV 3 | 2023 Ford Transit Connect | TWL8711 | Long wheelbase (VIN) | 127 | **3.5** |
| SV 4 | 2020 Ford Transit Connect | NYZ5823 | Long wheelbase (VIN) | 127 | **3.5** |
| SV 6 | 2023 Ford Transit Connect | TWL8712 | Long wheelbase (VIN) | 127 | **3.5** |
| SV 9 | 2018 Ford Transit Connect | LDZ1154 | Long wheelbase (VIN) | 127 | **3.5** |
| Hot Shot | 2017 Ford F-250 | JWJ2918 | 8 ft bed (assumed) | 78 | **2** |
| HVAC 1 | 2017 Ford F-250 | JWJ2397 | 8 ft bed (assumed) | 78 | **2** |
| Brown Truck | 2002 Ford F-250 | AK95276 | 8 ft bed (assumed) | 78 | **2** |
| Warehouse Pickup | 2023 Ford F-150 | VBP7260 | 5.5 or 6.5 ft bed | 53 to 62 | **1.5** |
| HVAC 2 | 2014 Ford F-150 | DHW3593 | 6.5 ft bed (assumed) | 66 | **1.5** |
| Maverick 1 | 2025 Ford Maverick | WTT4021 | 4.5 ft bed | 33.3 | **1** |
| Maverick 2 | 2026 Ford Maverick | XNK5016 | 4.5 ft bed | 33.3 | **1** |
| Maverick 3 | 2026 Ford Maverick | YJR8260 | 4.5 ft bed | 33.3 | **1** |
| (not on the sheet) | 2026 Ford Maverick | YJR8567 | 4.5 ft bed | 33.3 | **1** |

The 23 vehicles in Fleet Management come to 164.5 points: about a trailer and two thirds. The seven install and delivery trucks are 114 of that.

Two more are on the list in case they turn up in Fleet Management: SV 5 (2020 Transit Connect, NYZ5822) and SV 7 (2020 Transit Connect, NTZ3039), 3.5 each.

## Where each figure comes from, and what is still assumed

**F-650, Box Truck (45).** A 26-foot box (Andrew). Rental figures for a 26-foot box: inside about 25 ft 11 in to 26 ft 2 in long, 8 ft 1 in wide, 8 ft 3 in to 8 ft 7 in high; 1,682 cubic feet (U-Haul), "up to 1,700" (Penske), 1,800 (Enterprise). The F-650 listings read had 26-foot bodies 96 to 102 in wide and 97 to 103 in high inside. 1,700 is used; the range is 44 to 47 points. What is not known is this box's own inside height.

**F-450s, Del 1 to Del 6 (11, and 14 for Del 4).** Open beds: 9 ft, except Del 4 at 11 ft 4 in (Andrew). An open bed has no roof, so its volume is its floor times how high it is loaded:

- Width: 8 ft assumed. The F-450 flatbeds read in dealer listings were 96 to 97 in wide.
- Height: 6 ft assumed, about the tallest appliance carton with nothing stacked on it.
- 9 × 8 × 6 = 432 cubic feet = 11 points. 11 ft 4 in × 8 × 6 = 544 cubic feet = 14 points.

That is the whole bed. Gear rides on it too: Will's Install Dispatch board, which calls these trucks D01 to D06, counts a bed as 10 product slots with 2 of them taken by tools, ladders, ducting and dollies.

**Transit 250, SV 8 (9.5).** Its VIN begins 1FTNR2C, which is the medium roof on the 148-inch wheelbase: 357 cubic feet. (Ford's 2015 range runs from 247 to 487.)

**E-250s (7.5 and 6.5).** 237.8 cubic feet for the regular van, 278.3 for the extended. CAB 1's VIN begins 1FTNS2E, the extended van; SV 1's begins 1FTNE2E, the regular one.

**Transit Connects (3.5).** Cargo van, behind the seats: 127.4 cubic feet long wheelbase, 104.8 short (2020; the 2018 figures are 128.6 and 103.9). Every one of these has a VIN beginning NM0LS7, the long wheelbase.

**F-250s (2).** Pickup bed: 65 cubic feet with the 6¾ ft bed, 78 to 79 with the 8 ft (2002 and 2017 are within a cubic foot of each other). **The bed length is assumed (8 ft); the 6¾ ft bed is 1.5.** A VIN does not give it. A service body in place of the bed is not accounted for.

**F-150s (1.5).** 2023: 52.8 cubic feet (5.5 ft bed), 62.3 (6.5 ft), 77.4 (8 ft), from Ford's sheet for the 2021 to 2024 body. Either short bed is 1.5; the 8 ft bed is 2. 2014: about 66 (6.5 ft) and 81 (8 ft); 6.5 ft assumed.

**Mavericks (1).** 33.3 cubic feet. It comes with one bed.

## How the sizes get onto the vehicles

`lib/fleet-capacity-estimates.js` holds the list, by licence plate. `lib/fleet-postgres.js` applies it:

- **When:** the first time Fleet Management or Capacity is opened after a deploy, and after each Samsara sync (for a vehicle that turns up later).
- **Only where there is no size.** A size somebody entered is never touched.
- **Once.** A size somebody sets back to 0 stays 0.
- A plate is matched whatever its case, spaces or dashes.
- A filled size is marked **Estimate** and carries a note saying how it was arrived at and what is assumed. Capacity, Trucks shows the mark and the note under each vehicle; Fleet Management shows them under Capacity points.
- The audit log gets one entry, `fleet_truck_sizes_estimated`, in nobody's name, listing each vehicle and its points.

**To correct or confirm one:**

- Capacity, Trucks: type the measured size (or leave the number) and press Save. Either way the mark goes.
- Fleet Management: change Capacity points and save; or tick "it is right" and save. Saving the form for some other reason leaves the estimate as it is.

**To correct the list itself:** change it in `lib/fleet-capacity-estimates.js` and change `FLEET_ESTIMATE_VERSION`. At the next deploy a size that is still the earlier list's estimate takes the new number and note; one that a person measured, confirmed or took off is left alone. That is how the 12/3 correction reaches a database the first list had already filled (version `2026-12-03`, then `2026-12-03b`).

## Things to know

- **Loading sizes can switch the truck check on.** Capacity only checks truck space once a crew has a truck with a size. If crews already had trucks, the day's state can now be decided by space as well as time.
- **Points measure volume, and a load of appliances is limited by floor.** Capacity adds up carton sizes against the truck's cubic feet. Appliances stand side by side, so a bed fills up by floor positions before it fills up by volume. A 9 ft bed is 72 square feet: about eight refrigerator-sized places, less whatever the gear takes.
- **Vehicle class and truck codes were not changed.** The Samsara sync files every new vehicle as a box truck unless its model has "van" in it, so pickups, open beds and Transit Connects probably still say Box truck in Fleet. The unit names on the fleet master (Del 1, SV 3 and so on) are not in Fleet's truck-code box.
- **Only delivery and install trucks matter to Capacity.** The service vans and pickups are sized because they were asked for; a vehicle with no crew adds nothing to any day.
- **Where the fleet master and Fleet Management differ (12/3):** the sheet has SV 5 (NYZ5822) as in Samsara, and it was not in Fleet's list; Fleet has a fourth Maverick (YJR8567) that is not on the sheet; the sheet gives Del 4 as a 2016, while Samsara and the truck's VIN say 2015. The trailers have no plates on the sheet, so they are not on this list.
- **Only the sheet's vehicle page was used.** Its second page lists insured drivers with licence numbers and birth dates. None of that was used, copied or stored, and the workbook itself is not in this repository and should not be.

## Sources

Read 12/3. Manufacturer and rental-company figures, as printed.

- 53-foot trailer: [Hale Trailer, dry van dimensions and capacity](https://haletrailer.com/blog/dry-van-dimensions-capacities/); [O Trucking, 53-foot dry van dimensions](https://otrucking.com/resources/guides/53-foot-dry-van-dimensions/)
- 26-foot box: [Penske, 22 to 26 foot box trucks](https://www.pensketruckrental.com/commercial-truck-rental/commercial-trucks/medium-duty-trucks/22-26-box-non-cdl/); [U-Haul, 26 ft truck](https://www.uhaul.com/Trucks/26ft-Moving-Truck/FN); [Enterprise, 26 ft straight truck](https://enterprisetrucks.com/truckrental/en_US/vehicles/straight-trucks/26--straight-business.html); F-650 listings with 26 ft bodies: [Morgan](https://morgancorp.worktrucksolutions.com/work-truck/2024-Ford-F-650-box-truck-10317412), [Friendship Ford](https://friendshipford.worktrucksolutions.com/work-truck/new-2026-ford-f-650-regular-cab-26-morgan-truck-body-box-truck-16352906), [Dorsch Ford](https://dorschford.worktrucksolutions.com/work-truck/new-2026-ford-f-650-regular-cab-26-box-truck-with-liftgate-15953962)
- F-450 flatbed widths: [Cronin, 11 ft 4 in flatbed](https://croninauto.worktrucksolutions.com/work-truck/new-2026-ford-f-450-super-cab-steel-flatbed-truck-19790218); [Parks Ford, 11 ft 4 in flatbed](https://parksfordhendersonville.worktrucksolutions.com/work-truck/new-2024-ford-f-450-xl-crew-cab-4x4-11-4-cm-truck-beds-steel-flatbed-truck-15011780). The bed lengths are Andrew's; the slot count is from Will's Install Dispatch board.
- Transit Connect: [Ford, 2020 tech specs](https://media.ford.com/content/dam/fordmedia/North%20America/US/product/2020/transit-connect-van/2020_Ford_Transit_Connect_Tech_Specs.pdf); [Ford, 2018 specs](https://media.ford.com/content/dam/fordmedia/North%20America/US/product/2018/transit-connect/18-Transit-Connect-Van.pdf); [Edmunds, 2023](https://www.edmunds.com/ford/transit-connect-cargo-van/2023/features-specs)
- E-250: [KBB, 2014](https://www.kbb.com/ford/e250-cargo/2014/specs); [KBB, 2012](https://www.kbb.com/ford/e250-cargo/2012/specs/)
- 2015 Transit: [KBB, 2015 Transit 250](https://www.kbb.com/ford/transit-250-van/2015/specs/)
- Maverick: [Ford, 2026 specs](https://www.ford.com/trucks/maverick/2026/specs/)
- F-150: [Ford, 2024 tech specs](https://media.ford.com/content/dam/fordmedia/North%20America/US/product/2024/f150/2024%20Ford%20F-150%20Tech%20Specs.pdf) (the 2021 to 2024 body); [KBB, 2014](https://www.kbb.com/ford/f150-regular-cab/2014/specs)
- F-250: [Cars.com, 2017, 6¾ ft bed](https://www.cars.com/research/ford-f_250-2017/specs/385447/) and [8 ft bed](https://www.cars.com/research/ford-f_250-2017/specs/385474/); [Cars.com, 2002](https://www.cars.com/research/ford-f_250-2002/specs/7151/)
- What the VIN beginnings mean, checked on pages for other vehicles with the same beginnings: E-250 1FTNS2E is "Extended Van" ([Bumper, 2014 E-250](https://bumper.com/vin-decoder/ford/e-250/2014)) and a 2014 with it shows 278.3 cubic feet ([J.D. Power](https://www.jdpower.com/cars/vin-lookup-and-decoder/1ftns2ew7eda28001-vehicle-history-report)); Transit Connect NM0LS7 is "LWB" ([TrueVIN](https://truevin.com/vin/ford/transit-connect/2021/NM0LS7E2XM1)) and NM0LS6 is the short wheelbase ([Bumper](https://bumper.com/vin-decoder/ford/transit-connect)); 2015 Transit 1FTNR2C is medium roof, 148 in wheelbase ([Comvoy](https://comvoy.com/work-van/Wexford-PA/used-2015-Ford-transit-250-empty-cargo-van-15025427)).

Not found on any page read: a page that says in so many words that E-250 1FTNE2E is the regular van (it is taken to be, as the other of the two lengths), and Ford's own cubic-feet figure for the 2014 F-150 bed (the 66 and 81 are KBB's).

## Tested

12/3, on made-up vehicles carrying the list's plates, put in the database before the new code first ran: each listed vehicle gets its size and the mark on first read; one sized by hand beforehand is untouched; a plate stored as "vjc-9696" matches; nothing is filled twice; a size set to 0 by hand stays 0; a vehicle arriving by a Samsara sync is sized then; Save in Capacity and "it is right" in Fleet take the mark off; the code before this change still reads the same database. A database the first list had already filled is corrected by this one (a 15 comes down to 11, truck 4 to 14, and a 15 somebody had confirmed stays). The list itself is checked against the pasted vehicle list, plate for plate.
