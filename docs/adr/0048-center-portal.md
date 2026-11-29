# ADR 0048: Collection centers register their purchases as drafts the operator accepts

- Status: accepted (2026-11-29)
- Decided by: the milestone is M22 of block 4 ([ADR 0030](0030-blocks-3-and-4.md)), which Diego
  accepted with the plan. It was planned to wait for a real collection center; on 2026-11-29 Diego
  asked to start it anyway ("empecemos con lo del m22"), so it is built and tested against the
  simulated centers of the demo. Claude chose the rules below. Diego confirmed them on 2026-11-29:
  "confirmo el adr 0048, sube la doc, une la #7 y despliega".

## Context
Today the operator copies each buyer's ticket into the console
([ADR 0013](0013-sale-and-settlement.md)): the center, the ticket number and date, and for each bag
the buyer's weight and the pesos paid. Recording a sale marks the bags sold at once and tells the
participants their material was sold; there is no way to undo it. The roadmap asked for the
center's own staff to register the purchase, with the bag codes, weights, prices and a photo of
the ticket, so that the operator only matches it with the bank, and for the center to see its
history.

## Decision
- **Center staff are named accounts, signed in by email code.** A `center_user` belongs to one
  collection center, has an email and a name, and can be deactivated. Operators add them from the
  console, on the center's row. They sign in at `/center` with a six-digit code sent by email,
  with the same rules as operators ([ADR 0014](0014-operator-accounts.md)): codes stored as HMACs,
  10 minutes, 5 wrong guesses, one a minute and ten a day per address, and the same answer
  whether or not the address belongs to someone. The codes share the `operator_code` table with an
  `audience` column, so an operator's code never opens the center portal or the reverse.
- **Their sessions are a third kind.** The token says `role: center`, lasts 8 hours and is checked
  against the account on every request, so deactivating someone ends the session at once. It is
  never accepted on participant or operator routes, nor theirs on the portal's.
- **A purchase is a draft until an operator accepts it.** The center sends the ticket number, the
  date, a photo of the ticket and, for each bag, its code, the weight on the center's scale and the
  pesos paid. That creates a `center_purchase` in `draft`. Nothing else changes yet: the bags stay
  sealed and no participant is told. Each bag can be in only one open draft.
- **The center only sees what it needs.** It lists the sealed bags of the sites that sell to it
  ([ADR 0037](0037-prices-per-collection-center.md)), every one of the bag's fills coming from
  such a site, with code and material only. It never sees Zyrcle's weight of a bag, so its scale's
  weight stays an independent check of the bag balance, nor the collector or the participants. It
  can also type or scan a bag code, which must belong to the same list.
- **The operator accepts or rejects.** Accepting records the sale exactly as the console does
  (the same checks, the bag-balance incidents and the notice to participants), with the center on
  record as the buyer, the operator as the one who recorded it and the photo attached as the
  ticket. From there the bank match is the usual one, by hand or from the statement
  ([ADR 0039](0039-bank-statement-matching.md)). Rejecting needs a reason, which the center sees;
  the bags are free again.
- **The photo is kept, not read.** It is stored like the console's ticket photos
  ([ADR 0038](0038-reading-scale-tickets-with-ai.md)), in `ticket_scan`, with a new status `kept`:
  the center typed the numbers itself, so nothing is sent to Anthropic.
- **The center sees its history:** each purchase with its status (waiting for Zyrcle, rejected and
  why, accepted, paid once the bank match is confirmed), its lines and its total.

## Consequences
- The operator no longer types tickets for a center that uses the portal; the console's form
  stays for buyers that do not.
- A wrong draft costs nothing: it is rejected and sent again. A wrong accepted sale is the same as
  today's, with the bag-balance incident as the safety net.
- The portal is a page of the web app, built for a phone at the scale.
- With no real center yet, it was tested with the demo's centers and a test account; the first
  real center may ask for changes.
