# What the server does when it is told to stop (12/4)

Every push to GitHub makes Render start a new copy of Agility and then tell the old one to stop. Render sends the
old one a signal (SIGTERM) and kills it 30 seconds later if it is still running.

## Before

Node's own answer to that signal is to die on the spot. Whoever was mid-request at that instant got no answer at
all: a salesperson saving a ticket, a client saving a card, a shopper placing an order. In the browser that is
"Load failed" (iPhone) or "Failed to fetch" (Chrome). Reproduced locally: a card-entry request in flight when the
server was told to stop was cut off.

## Now

When it is told to stop, the server:

1. takes no new connections (the new copy has the traffic by then);
2. finishes and answers every request it already has;
3. closes each connection as it comes to rest, and tells the other end to open a new one for its next request;
4. waits a second and a half more for what follows an answer (the audit line, a notice to the office);
5. stops.

A request that will not finish does not hold it for ever: after 25 seconds it stops anyway. `STOP_WAIT_MS` in
Render's environment changes that limit; it must stay under Render's own 30 seconds.

The log says what happened. With nothing in flight:

```
SIGTERM: taking no new connections, finishing the requests in flight.
Stopped cleanly after 1 ms.
```

The number is how long the requests in flight took to finish.

or, when the limit was reached, `Stopping after 25000 ms with requests still unfinished.`

## Checked (local copy)

- A card-entry request held in flight for three seconds, the server told to stop one second in: the request was
  answered normally, a new connection was refused meanwhile, and the server stopped by itself seconds later with
  the "Stopped cleanly" line.
- A request that never finishes, with the limit set to four seconds: the server stopped at four seconds.
- The same run on the server as it was: the request in flight got no answer.

## Not checked

- Render itself: how long it actually waits, and whether it sends the signal as its documentation says. The first
  push after this one shows it: the old copy's log should end with the two lines above.

## For developers

`stopGracefully()` at the foot of `server.js`; `serverStopping` and the small middleware that adds
`Connection: close` sit beside `app.set("trust proxy", true)`. `server.closeIdleConnections()` needs Node 18.2 or
newer; on an older Node the time limit still applies.
