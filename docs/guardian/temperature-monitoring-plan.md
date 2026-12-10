# Guardian Temperature Monitoring: answers, estimate and plan from Agility

> Saved into the repo on 2026-12-10 from the plan written for Cayden that day, so it travels with the folder.
> The two drawings in the original are given here as a table and a numbered list. Nothing in it has been built.

December 10, 2026

## Where this stands

Agility can host Guardian Temperature Monitoring. The work is about 23 working days, plus a seven-day run of the showroom sensors through Agility beside the pilot server. A first customer home in the last two weeks of January is possible if work starts December 14 and the decisions below are made by December 18. The customer charts page can be live at launch.

Nothing has been built. This plan is written from the December 9 handoff files and Agility's server code.

Four things to settle before building:

- **One warm reading followed by radio silence becomes a dispatch.** Measured with the handoff's own rules file: a single 46°F reading, then 61 minutes with nothing heard, reads as "above 45°F for an hour". With change 10 that opens a red call and texts the customer. The numbers and a guard are under *What the requirements list is missing*.
- **Readings are lost when Agility, or a home's internet, is down.** ChirpStack's documentation describes no retry, and the pilot's second outage lost eleven days. Render's zero-downtime deploys cover deploys only.
- **Agility has no household records on its server.** The maintenance portal's data still lives in the browser. Changes 09 and 10 need households, appliances and alert contacts in the database, so monitoring brings its own.
- **Agility's configuration and the handoff's have forked.** Each holds changes the other lacks, so neither `plan-config.js` can replace the other. "One copy of the rules" needs one agreed file first.

**The showroom sheet.** "January 2027" holds only on the conditions above. If more sheets are printed before December 18, "early 2027" is the safer line. The customer page (v1.2) charts the last 48 hours, so "temperature and history" on the sheet means two days of history unless the page is extended.

## The office dashboard

Agility does not have `guardian.html`. Its Guardian Temp Monitoring page is an earlier screen: the maintenance prototype's monitoring hub, marked v0.9.40 with changes up to v0.9.44, last changed on September 4. Nothing from the v1.x module is in it.

What Agility's page is today:

- **Three files, not one.** `maintenance/monitoring.html`, `assets/monitoring.js` and `assets/temp-monitoring.js`, reading `assets/plan-config.js`. The v1.10 module's own scripts (module, analysis, pre-qualification) are not in Agility.
- **Demo data only.** The fleet is the appliances enrolled in the browser's demo store, each with a simulated 48-hour series, and the page says so on screen. The server has no monitoring routes: nothing serves a feed and nothing receives readings.
- **What it has.** Fleet cards with a 48-hour trace and the warning and dispatch lines, search, status and compartment filters, four sort orders, an open-flags list, and a Dispatch button that writes to the browser's store once per appliance per day.
- **An older rules file.** Its `temp-monitoring.js` stops at v0.9.47. The thresholds are identical to the handoff's. The logic is not: it still uses the "every reading in the window" test that v0.9.62 replaced, and it has no burn-in or battery functions.
- **What v1.10 has that it lacks.** A live feed, OFFLINE and WAITING, burn-in, battery and radio health, the analysis panel, the install desk and key re-issue, sensors grouped by household, pre-qualification, the close-out pipeline with a cause of failure, the dispatch hook, and the rehearsal fence.

So the dashboard work is a fresh install of v1.10 in place of this page, at the same address and the same place in the Wilson Guardian menu. It is not an upgrade of what is there.

What `guardian.html` v1.10 needs from Agility to run on real data:

| Part of the module | In the pilot | In Agility |
| --- | --- | --- |
| Fleet, tiers, 48-hour charts | Polls `/status.json` every 60 seconds | Same shape, served from Postgres |
| Analyze temperature history | `/history.json`, `/history.csv` | Same contract, from the readings table. Statistics stay at full resolution. |
| Pre-qualification | `/prequal.json` | Same contract |
| Install a sensor, re-issue a key | `/admin/*` with one shared token kept in the browser | Agility's sign-in and page permission replace the token |
| Alert cases and close-out | Opened by the browser, kept in the browser's storage | Opened and kept by the server |
| Dispatch button | Calls `WILSON_GUARDIAN_DISPATCH` | Returns the call the server already created (change 10) |
| Feed address | `?feed=` in the address, or a constant edited into the file | Fixed to Agility, with `?feed=` off |
| Rehearsal fence (v1.10) | One `rehearsal` flag for the whole feed | Kept: test households get their own feed, flagged `rehearsal` |

Three of these need a rebuilt file from Cayden, because the file is generated and must not be patched in Agility:

1. **Cases come from the server.** v1.10 opens a case in whichever browser first sees a dispatch, one per sensor per UTC day. Two office computers would each open one, and no case exists while nobody has the page open. The server should open the incident, and the module should read it and post each step.
2. **A hook for the feed address**, set before the scripts run like the other two hooks.
3. **A build without `?feed=`.** A link carrying `?feed=` makes the office page show another server's data inside Agility.

Until that rebuild, v1.10 can run unchanged through its adapter seam: `load` returns the server's cases and `save` posts the one case that changed. That is enough for a pilot with one office user.

## Estimate

About 23 working days of building and testing. A day here is a day spent on this alone, ending with Andrew pushing the change and a check on the live site. Agility has other work most days, so the calendar runs longer than the count.

| Piece | Working days | What it covers |
| --- | --- | --- |
| Database tables, and the install desk behind them | 2 | Households, alert contacts, appliances, gateways, sensors, customer keys |
| Ingest route and authentication | 1.5 | One secret per gateway, stored hashed. Each reading stored once. Other events answered and ignored. The Protobuf message. |
| The rules job | 2.5 | `evaluateFlags` and the thresholds, unchanged. Each sensor's tier kept in the database. Burn-in, offline, battery, late readings. |
| Staff alerts | 1.5 | One alert per change of state, through Resend and Podium. A home's gateway gone silent. Low battery. |
| Office dashboard on real data | 3 | Status, history and pre-qualification feeds. Install desk. Cases kept by the server. The dispatch hook. |
| Customer charts page | 1.5 | Public page, hashed key, the customer feed, a limit on wrong keys, home-screen files |
| Outside watchdog | 0.5 | The health address. The outside service itself is an account Andrew opens. |
| **The seven pieces asked for** | **12.5** |  |
| Customer alerts (change 09) | 3 | Six messages, business hours and holidays, contacts and consent, the message record, email, the eight cases and five checks |
| Automatic priority call (change 10) | 3 | Priority in the queue, pin, red label, acknowledge, the repeat notice, notes, the nine checks |
| Sales wording (change 08) | 0.5 |  |
| Late-reading test rig and the side-by-side run | 1.5 | Then seven days of running, which need no work |
| Landing and registration page | 2 | The separate line asked for |
| **Everything** | **22.5** |  |

The office dashboard is a fresh install of v1.10 in place of Agility's present page. The service request queue already takes calls created by another module, the installers' damage reports, and already pins some rows to the top. Change 10 adds priority, the red label, acknowledge, the header count and the repeat notice to that pattern. The call shows the latest reading by looking it up when the queue loads, so the call itself is not rewritten every 20 minutes.

**Schedule if work starts Monday, December 14.** It assumes December 24, 25 and January 1 are not worked.

| Phase | Dates | Work | Working days |
| --- | --- | --- | --- |
| 1. Readings in | Dec 14 to Dec 23 | Tables, ingest route, rules job, staff alerts, watchdog | 8 |
| **Gate A**, December 23 | | Showroom sensors post to Agility and to the shop PC, side by side for seven days | |
| 2. Screens | Dec 28 to Jan 5 | Office dashboard, customer charts page, late-reading test rig | 6 |
| 3. Customers | Jan 6 to Jan 14 | Customer alerts (09), priority call (10), wording (08) | 6.5 |
| **Gate B**, January 14 | | Every check in changes 09 and 10 passes on a test household. Jack has seen the queue. | |
| 4. First home | Jan 15 to Jan 29 | Staff practice, landing page, first install and its burn-in | 2 |

The first customer home is the week of January 18 at the earliest. An open decision that slips a week moves that date a week.

## Database tables

Ten tables in Agility's Postgres. Nothing a restart or a deploy could lose is kept in memory or on disk.

| Table | One row is | What it holds |
| --- | --- | --- |
| `guardian_households` | A home | Name, service address, and a **test** flag. A test household never texts a real phone and never opens a call. |
| `guardian_contacts` | An alert contact, up to three a home | Name, role, mobile, email. Whether they agreed to texts, the exact wording they agreed to, and when. When they opted out. |
| `guardian_appliances` | A monitored appliance | Brand, type, model, where it is in the home |
| `guardian_gateways` | A home's gateway | The hash of its secret, never the secret. Issued, revoked, last heard from. Two secrets can be live while one is being swapped. |
| `guardian_sensors` | A sensor, by DevEUI in lower case | Home, appliance, compartment, label, when installed (starts burn-in), when removed |
| `guardian_readings` | One reading | Sensor, time taken, °F, probe or internal, battery, signal, time received, gateway. The key is sensor plus time taken, so the database itself refuses a repeat. |
| `guardian_sensor_state` | A sensor's standing now | Tier, when it began, what the rules say underneath burn-in, battery level, the open incident |
| `guardian_incidents` | One problem on one appliance | When it began by reading time, the peak, each change of tier, recovery, the close-out steps and cause, the queue call it opened. The database allows one open temperature incident per appliance. |
| `guardian_messages` | One alert to one person | Incident, person, text or email, which message, the words sent, whether Podium or Resend accepted it. The key is incident, message, person and channel. It is both the send-once guard and the record shown on the household. |
| `guardian_customer_keys` | A home's charts key | The hash of the key. The key is shown once, when issued. Re-issuing retires the old one at once. |

Business hours, holidays, the time zone and the staff alert list are settings an executive edits on a page. Until Cayden supplies them they are Monday to Friday, 8:00 am to 5:00 pm, no holidays, marked as a placeholder.

A sensor adds about 26,000 readings a year. Two hundred sensors add about 5.3 million a year, which Postgres holds without special handling. The system never deletes a reading.

## Routes

Four addresses are public. Everything else needs an Agility sign-in and permission for the Guardian Temp Monitoring page.

**How a reading travels.**

1. In the home, sensors read every 20 minutes. The home's gateway pushes each reading out over HTTPS. Nothing connects inward.
2. Agility's ingest route (public) checks that gateway's secret, stores each reading once, and answers.
3. Postgres holds the readings, each sensor's tier, incidents, messages, gateways and customer keys.
4. The rules job, every 30 seconds, runs `evaluateFlags` unchanged and writes a change of tier together with its messages. A dispatch also opens one priority call in the service request queue, pinned and marked red.
5. The sender, every 15 seconds, sends each message once through Podium and Resend to staff and customers.
6. The office dashboard (signed in) and the customer charts page (public, by the home's key) read from Postgres.
7. An outside watchdog calls the public health address, which fails if Agility is down or no reading has arrived for an hour.

The ingest route only stores. Judging and sending run on timers from the database, so a restart or a deploy repeats nothing.

| Address | Who can call it | What it does |
| --- | --- | --- |
| `POST /api/guardian/ingest/chirpstack` | Public, with a gateway's secret in the `x-guardian-gateway` header | `?event=up` stores the reading and answers `SUCCESS`. Any other event is answered 200 and ignored. A body that is not JSON gets 400 and the Protobuf message. No valid secret gets 401 and stores nothing. |
| `GET /guardian` | Public | The customer charts page and its home-screen files |
| `GET /api/guardian/customer.json` | Public, with a household's key | That home's sensors in customer wording. Every wrong key gets the same bare 404. |
| `GET /api/guardian/health` | Public | For the outside watchdog: 200 or 503 and one word of reason. No customer data. |
| `GET /api/guardian/status.json`, `history.json`, `history.csv`, `prequal.json` | Signed in | The office module's feeds, in the pilot's shapes |
| `/api/guardian/households`, `install`, `reissue-key` | Signed in | The install desk. A new key is shown once. |
| `/api/guardian/gateways`, `gateways/:id/revoke` | Signed in | Issue a gateway's secret, shown once, and revoke it, one gateway at a time |
| `/api/guardian/cases` | Signed in | The close-out steps, in order, with a cause from the fixed list |
| `/api/guardian/contacts`, `messages` | Signed in | Alert contacts and consent. The record of messages sent. |
| `/api/guardian/settings` | Executives | Business hours, holidays, the staff alert list |

On the ingest route:

- **The secret is checked first.** A bad one gets 401, nothing stored, no reason given. Repeated failures from one address are slowed down.
- **A gateway can post only its own home's sensors.** A reading for a sensor bound to another home is not stored. A leaked secret then reaches one home, and revoking it re-keys one home.
- **An unregistered sensor is answered 200 and noted.** The gateway logs no error, and the install desk can show "heard a sensor nobody has registered".
- **Storing is all the route does.** The pilot re-judges every sensor on every request. In Agility the route writes one row and answers, and the rules job does the judging.
- **A reading timed more than ten minutes ahead of Agility's clock** is stored, flagged, and kept out of alerts. A gateway with a wrong clock would otherwise invent fresh readings.

The landing and registration page adds one more public address.

## Timed jobs, alerts and the watchdog

Four timed jobs run inside Agility. Each takes a database lock first. Two copies of Agility run side by side for a minute or more during every deploy, and the lock stops both from doing the work.

| Job | How often | What it does |
| --- | --- | --- |
| Rules | Every 30 seconds | Judges each sensor with `evaluateFlags` from its stored readings. Writes a change of tier, its incident and the messages it calls for in one database transaction. |
| Sender | Every 15 seconds | Sends each waiting message through Podium or Resend and records the answer |
| Silence watch | Every 5 minutes | A home's gateway unheard for an hour: one staff alert. Unheard for three hours: its sensors read OFFLINE and the home gets message 4, once. |
| Queue reminder | Every 15 minutes in business hours | Notifies the staff list again about a temperature alert nobody has acknowledged (change 10) |

**One copy of the rules.** `evaluateFlags`, `commissioningState`, `batteryState` and the `tempMonitoring` block are loaded from Cayden's two files as they are, the way the pilot server loads them. A new threshold arrives as a new file, never as an edit in Agility. That needs one agreed configuration first, because Agility's copy and the handoff's have forked. Burn-in, OFFLINE and WAITING keep the pilot's order of precedence.

**Sent once.** A change of tier and its messages are written together, so a message exists exactly when the change does. The sender claims a message before sending and marks it after. A restart between those two steps leaves it "unconfirmed". An unconfirmed customer message is not sent again, and the incident is flagged for a phone call. An unconfirmed staff alert is sent once more, marked as a possible repeat.

**Agility's downtime is not a home's silence.** After a restart, or any stretch when the rules job did not run, the three-hour silence clock counts only the time Agility was listening. Otherwise every sensor would read OFFLINE the moment Agility came back.

**Many homes silent at once.** If most gateways go quiet in the same half hour, the fault is probably on Wilson's side. Staff are alerted and the customers' message 4 is held.

**Customer texts start switched off.** They use Agility's existing Text Automations switch and its "only text these numbers" list, and an executive turns them on. That is Agility's standing rule for every automated text.

**The watchdog.** `/api/guardian/health` answers 503 when the database cannot be reached, when the rules job or the sender has not run for two minutes, or when no reading has arrived from any live sensor for an hour. An outside service calls it about once a minute and alerts the out-of-hours list by its own text and email, which do not pass through Agility or Render.

**Deploys.** Render starts the new copy and keeps sending traffic to the old one until the new one is up. The old copy is told to stop 60 seconds later and has 30 seconds to finish ([Render: deploys](https://render.com/docs/deploys)). Agility already completes the requests it is holding when told to stop. So a deploy drops no readings, provided the service has no persistent disk attached, which turns this off. A crash, a Render fault or a database outage still can drop them.

## Testing late and repeated readings

Late and repeated readings are tested three ways before any customer's gateway is given a secret.

**How a late reading is handled.** A reading is late when it arrives more than ten minutes after it was taken. While late readings are arriving for a sensor, and for two minutes after the last one, the sensor is "catching up": its chart fills in and its tier does not change. Then it is judged once, on everything stored, by the times the readings were taken.

An alert goes out only if the problem is still there at the newest reading. A problem that began and ended inside the gap is recorded as an incident marked "seen late", with no alert. If the customer was told of a problem before the gap and it has ended, they get message 3 and nothing else.

**1. A test rig with a made-up clock.** The rules job takes the time as an input, so a week replays in seconds and a Friday at 9 pm is a test, not a wait. The rig posts recorded showroom events to a test database through the real ingest route. Each case states what must be stored and which messages must exist.

| Case | What must hold |
| --- | --- |
| The same events posted twice | Rows unchanged. No message. |
| Seven days at once, oldest first, holding a warm spell that began and ended | No alert. The chart shows the spell. One incident marked "seen late". |
| The same seven days, with the rules job running between batches | No alert while they arrive. The pilot's logic can alert here. |
| Seven days at once, the warm spell still going at the newest reading | One alert, timed from the readings |
| Newest first, and shuffled | The same result as oldest first |
| Customer told before the outage, spell over when the readings return | Message 3 only |
| Server stopped mid-replay and mid-send, then started | Nothing stored twice. Nothing sent twice. |
| Two readings with the same time and different temperatures | The first is kept. The second is logged. |
| A reading timed in the future | Stored, flagged, not used |

**2. The showroom sensors, side by side.** ChirpStack accepts more than one event address ([ChirpStack: HTTP integration](https://chirpstack.io/docs/chirpstack/integrations/http.html)). The showroom gateway posts to Agility and to the shop PC for seven days. The two are compared reading for reading and tier for tier, and every difference has to be explained.

**3. Real outages on the showroom gateway.** Its network cable is pulled for three hours, then for a day, with one sensor's bottle warmed in between. That shows what the gateway gives back, in what order and with what times.

The eight cases in change 09, and the checks in changes 09 and 10, become automated tests on the same rig.

## What is not carried over from the pilot server

| Pilot piece | Why it stays behind |
| --- | --- |
| `/ubibot` and the UbiBot poller | Retired with the hardware |
| `/drill`, `/drills`, `/export.*`, the training file | Lab tools. Not ported unless asked. |
| `/rehearsal/register` and the fake-sensor rig | Not ported as it is. Staff still need a way to practise: see the questions. |
| The status page at `/` | The office module replaces it |
| `Access-Control-Allow-Origin: *` on every feed | In Agility the pages and their feeds share one address, so no other site needs to read them |
| The shared admin token, kept in the browser | Agility's sign-in and permissions replace it |
| `?feed=` on both pages | On the customer page, a link carrying `?feed=` sends the customer's saved key to whatever server the link names |
| Keys stored readable, and sent in the address | Stored as hashes. Sent in a header once the customer page is rebuilt for it. |
| Tier and battery level remembered in memory | Kept in the database, so a restart re-sends nothing |
| The customer wording in `notifyCustomer` | Replaced by change 09's messages |
| Judging every sensor on every request | Moved to the rules job |
| A sensor that never reported, timed from server start | Timed from when it was installed |

## What the requirements list is missing

**1. A reading followed by silence counts as "sustained".** `evaluateFlags` measures how long ago the oldest warm reading in the current run was taken. It does not check that later readings exist. Run against the handoff's own two files, for fresh food:

| Readings | Result |
| --- | --- |
| Four readings above 45°F across an hour, the last one now | dispatch, as intended |
| One reading of 42°F, then nothing for 46 minutes | warn |
| One reading of 46°F, then nothing for 61 minutes | dispatch: "sustained past the dispatch line" |
| One reading of 42°F, then nothing for 121 minutes | dispatch: "not recovering" |

Silence does not read OFFLINE until three hours, so one warm reading and a radio gap reaches dispatch first. Pre-qualification passes gaps of up to an hour. A guard that leaves the rules file untouched: a sensor's tier can rise only while its newest reading is at most 25 minutes old, one reporting interval plus five minutes. Otherwise it holds its tier until the next reading arrives or OFFLINE takes over. It changes when an alert can fire, so it is Cayden's decision.

**2. A half-arrived replay looks like a long warm run.** It is the same measurement. The catching-up rule under *Testing late and repeated readings* covers it.

**3. An outage loses readings, and nothing documented gives them back.** ChirpStack's HTTP integration page describes no retry, and forum replies say a failed post is logged and dropped ([2023](https://forum.chirpstack.io/t/http-server-re-transmit-api-requests-if-server-is-down/16944), [2024](https://forum.chirpstack.io/t/event-re-transmission/22947)). The pilot did get days of readings back, so something stores them: the gateway, or the sensors. An LHT65N holds up to 3,328 readings, about 46 days' worth, and can re-send what was never acknowledged ([LHT65N manual](https://cdn.shopify.com/s/files/1/0067/0249/7890/files/LHT65N_User_Manual.pdf)). Which one, and its limit, sets how long Agility or a home's internet can be down without loss. One way to depend on it less is a second receiver: ChirpStack can post each event to two addresses, and a small receiver outside Render would keep the raw events and hand Agility what it missed. That is about 1.5 days and is not in the estimate.

**4. Household records.** Agility's maintenance module has three server pieces: sign-in, invoice import and photos. Households, equipment and plans are still the prototype's browser store. Monitoring gets its own household, appliance and contact tables now, and the wider portal can move onto them later. Until registration saves to the server, the office enters each home's alert contacts and consent.

**5. The customer page forgets the key on any error.** v1.2 clears the saved key whenever the feed fails, including a dropped connection or a deploy. The customer then needs their link again. Only a 404 should clear it.

**6. Replies to texts.** Agility sends texts through Podium and does not receive replies. It cannot see a STOP unless Podium reports it.

**7. What the readings say about a home.** Door openings show when a house is in use. Who at Wilson can open a household's charts, and how long readings are kept after a customer cancels, belong in the plan terms.

**8. The name and the promise in the files.** Both pages and the configuration still say "Wilson Refrigeration Guardian", and `responseCopy` still promises "the same or next business day". A rebuild with the decided name and change 08's wording is needed before a customer sees either page.

**9. Battery notices.** The pilot alerts staff once when a cell crosses 2.6 V and once at 2.5 V. The list does not mention them. They are kept, for staff only.

**10. Two copies of the configuration have forked.** Agility's `plan-config.js` holds changes Cayden asked for in September that the handoff's copy lacks: the program named Wilson Guardian, the service named Wilson Guardian Temp Monitoring, two sensors included on Estate Concierge, and the HVAC measurement steps. The handoff's copy holds what Agility's lacks: burn-in, battery, pre-qualification, the report trend and the eleven failure causes. The two also disagree on the HVAC plan prices, $199 and $399 in Agility against $200 and $400. Both files label a change v0.9.51, and they are different changes. The flag thresholds are the same in both. Either Cayden's repository takes in Agility's changes and sends one file, or the monitoring settings move into a small file of their own that the server and both generated pages are built from.

## Questions

The first four for Cayden and the first three for Andrew decide whether work can start December 14.

**For Cayden**

1. The stale-reading guard: may a tier rise only while the newest reading is at most 25 minutes old?
2. What gave the pilot its readings back after the two outages, the gateway or the sensors? Which ChirpStack version is on the gateway, and are the sensors set to confirmed uplinks?
3. Can the gateway's HTTP integration send a custom header, and post to two addresses? Both are assumed here and need confirming on the gateway itself.
4. Which `plan-config.js` is the master? One merged file from Cayden's repository, or the monitoring settings in a small file of their own?
5. A rebuilt `guardian.html`: cases read from the server, a hook for the feed address, no `?feed=`. When could it come?
6. A rebuilt `guardian-customer.html`: no `?feed=`, the key sent in a header, the key cleared only on a 404, the decided name. Should it also chart more than 48 hours, to match "history" on the sheet?
7. Business hours, the holiday list and the staff alert list, already owed.
8. An incident "seen late" sent no alert. Does it still need the close-out with a cause?
9. A send interrupted by a restart: a customer message is not sent again and the incident is flagged for a call, and a staff alert is sent once more. Agreed?
10. Are texts meant to go at any hour? Message 1 can fire at 3 am.
11. For the first homes, before a registration page exists, how does a contact agree to texts? A signed install form the office keys in would work.
12. Change 10 is one call per appliance. The install desk then needs an appliance picker beside the compartment. Agreed?
13. Staff practice before launch: port the fake-sensor rig for test households (about a day), or practise with a showroom sensor in a warm bottle?
14. Has Jack seen the queue example, and who shows him?

**For Andrew**

1. Render: the instance type and database plan, whether a persistent disk is attached, whether one copy runs or more, and the database's backup window. None of it is visible from the code.
2. Who receives staff alerts outside working hours, and the watchdog's alerts.
3. Automated texts to customers. Agility's rule is no surprise automated contact. These go only to contacts who ticked the consent box, and they start switched off. Is that acceptable?
4. The address. The sheet says "Wilson's website". The charts page and the gateways' fixed address would sit on an Agility address: the shop's, or a new name such as guardian.wilsonappliance.com.
5. The outside watchdog needs an account with a monitoring service that can text. Who owns it?
6. Can about 23 working days be set aside from December 14?
7. The plan terms are with counsel. The text-consent wording in change 09 should go with them.

## Sources

- The December 9 handoff: `PROMPT_for_Agility.md`, `reference/`, `change_pack_2/`. The rule results under *What the requirements list is missing* come from running `assets/plan-config.js` and `assets/temp-monitoring.js` as supplied.
- Agility's `server.js` and `lib/` as of December 9, and its `maintenance/monitoring.html`, `assets/monitoring.js`, `assets/temp-monitoring.js`, `assets/plan-config.js` and `appliance-service-calls.html`, read December 10.
- [ChirpStack: HTTP integration](https://chirpstack.io/docs/chirpstack/integrations/http.html), and forum threads on failed posts from [2020](https://forum.chirpstack.io/t/http-integration-retries/9846), [2023](https://forum.chirpstack.io/t/http-server-re-transmit-api-requests-if-server-is-down/16944) and [2024](https://forum.chirpstack.io/t/event-re-transmission/22947). The forum replies are from users, not the maintainer.
- [Render: deploys](https://render.com/docs/deploys), [health checks](https://render.com/docs/health-checks), [uptime best practices](https://render.com/docs/uptime-best-practices).
- [Dragino LHT65N user manual](https://cdn.shopify.com/s/files/1/0067/0249/7890/files/LHT65N_User_Manual.pdf), sections 1.2 and 2.6.
