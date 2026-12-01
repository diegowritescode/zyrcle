# Flows

Each flow below is drawn from the code as it is. Participant = a resident, student or staff member
who recycles. Operator = a person running Zyrcle from the console. Container = the device with the
scale and sensors (simulated until hardware exists). Treasury = the contract that mints ZYR
(1 ZYR = 1 COP) on ZyrcleChain.

Every HTTP request in these flows, though not the live WebSocket, goes through the API's rate
limits (ADR 0035): too many in a minute get a `429` with `Retry-After`, and the apps say so in
Spanish.

- [Sign in](#sign-in)
  - [On the web, with an emailed code](#on-the-web-with-an-emailed-code)
- [Deposit](#deposit)
- [Advance priced by the site's center](#advance-priced-by-the-sites-center)
- [Booking a turn](#booking-a-turn)
- [Collection](#collection)
- [Sale and settlement](#sale-and-settlement)
- [From a ticket photo to a sale](#from-a-ticket-photo-to-a-sale)
- [A purchase registered by the collection center](#a-purchase-registered-by-the-collection-center)
- [Matching the bank statement](#matching-the-bank-statement)
- [Impact certificate](#impact-certificate)
- [Paying a campus merchant](#paying-a-campus-merchant)
- [Lost-phone recovery](#lost-phone-recovery)
- [Signing a Safe proposal](#signing-a-safe-proposal)
- [Asking for a part](#asking-for-a-part)
- [Welcome when someone gets a part](#welcome-when-someone-gets-a-part)
- [An institution paid in pesos](#an-institution-paid-in-pesos)
- [Push notifications](#push-notifications)
- [The money](#the-money)

## Sign in

The phone generates a key on first launch and keeps it in secure storage (ADR 0006). There is no
password and no seed phrase.

```mermaid
sequenceDiagram
    autonumber
    participant App as App (phone or web)
    participant API
    participant DB as Postgres
    App->>API: POST /v1/auth/nonce
    API->>DB: store nonce (expires)
    API-->>App: nonce
    App->>App: build a Sign-In with Ethereum message, sign it with the phone key
    App->>API: POST /v1/auth/verify {message, signature}
    API->>API: check domain, chain id, nonce, expiry, signature
    API->>DB: find the participant by key, or create one with its smart account address
    API-->>App: JWT {sub, key}, account address, key
    Note over App,API: Every request checks the JWT's key still owns the account (ADR 0010)
```

Operators sign in differently: a six-digit code sent to their email, then a JWT with
`role: operator` that lasts 8 hours (ADR 0014). Center staff sign in the same way in the portal
(`POST /v1/center/login/code`, `POST /v1/center/login`): a JWT with `role: center`, 8 hours,
checked against the account and its center on every request (ADR 0048).

### On the web, with an emailed code

ADR 0050. MetaMask or Core sign in with `/v1/auth/nonce` and `/v1/auth/verify`, as a phone does.
Everyone else signs in at `/entrar` with a code sent to their email.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant API
    participant DB as Postgres
    B->>API: POST /v1/auth/email/code {email}
    API->>DB: code (audience resident), code_resident email in the outbox
    B->>API: POST /v1/auth/email {email, code, message, signature}
    alt an account already has that verified email
        API-->>B: JWT {via: email, em: keyed fingerprint of the email}
    else no account has it
        API->>API: the SIWE proof from the browser's key is required (422 signature_required, code not spent)
        API->>DB: create the account for that key, the email becomes its verified email
        API->>DB: welcome_resident email in the outbox (ADR 0051)
        API-->>B: JWT {via: key}, created: true
    end
```

An email session lasts as long as a key session (24 hours). It can read, book turns and deposit;
every other participant route answers `403 needs_phone`. It ends when the account's email
changes. Without email on the server, `POST /v1/auth/email/code` answers `503 email_unavailable`.

## Deposit

```mermaid
sequenceDiagram
    autonumber
    actor P as Participant
    participant App
    participant API
    participant C as Container
    participant W as Payout worker
    participant T as Treasury
    C->>C: shows a QR with a code that rotates every 30 s
    P->>App: scans the QR, picks the material
    App->>API: POST /v1/sessions {qr, material}
    API->>API: lock the container row, code valid, online, accepts material, no other session or collection, a turn or walk-in spot
    API-->>App: session (authorized)
    API->>C: MQTT command unlock (after commit)
    C->>API: event lock_opened {tare}
    App->>API: WebSocket /v1/sessions/{id}/live
    loop every 500 ms while open
        C->>API: reading {weight, fill, metal}
        API-->>App: live weight
    end
    P->>App: "Terminé" (or idle timeout)
    App->>API: POST /v1/sessions/{id}/finish
    API->>C: MQTT command lock
    C->>API: measurement {tare, final, fill before/after, metal, camera label}
    API->>API: verification score: density, metal, camera (architecture, section 6)
    alt score high
        API->>API: state verified, payout row written in the same transaction (outbox)
        W->>T: payAdvance(deposit, account, amount)
        T-->>W: ZYR minted to the participant's account
        W->>API: payout confirmed, push "Te pagamos"
    else score low
        API->>API: state review, push "en revisión"
        Note over API: an operator approves (advance paid) or rejects in the console
    end
```

Every device message is signed with the container's key and carries a sequence number; unsigned,
replayed or out-of-order messages are dropped (`docs/device-protocol.md`). The advance's amount
depends on the price of the collection center the site sells to
([next flow](#advance-priced-by-the-sites-center)).

## Advance priced by the site's center

ADR 0037. Only the advance depends on this price; the final payment follows the real sale.

```mermaid
sequenceDiagram
    autonumber
    actor Op as Operator
    participant Console
    participant API
    participant DB as Postgres
    Op->>Console: Precios, Centros de acopio, adds a center {name, NIT, address, contact}
    Console->>API: POST /v1/operator/centers
    Op->>Console: picks the center each site sells to
    Console->>API: PUT /v1/operator/sites/{id}/center
    Console->>API: GET /v1/operator/centers/{id}/suggested-prices
    API->>DB: confirmed sales to that center in the last 90 days
    API-->>Console: median COP per kg of each material, from the buyer's weights
    Op->>Console: accepts the suggestion or types another price
    Console->>API: PUT /v1/operator/centers/{id}/prices/{material} {cop_per_kg, source}
    API->>DB: price, source sales or manual, who and when
    Note over API,DB: later, a deposit at one of that center's sites is verified
    API->>DB: the price of the site's center for the declared material
    alt the center has a price for it
        API->>API: advance = ratio x center price x kg, capped
    else no center, or no price for that material
        API->>API: advance = ratio x general table price x kg, capped
    end
    API->>DB: payout row in the same transaction (outbox), paid as in Deposit
```

A suggestion never changes a price by itself. A sale can also name the center that bought, which
is what the next suggestions are computed from.

## Booking a turn

```mermaid
flowchart LR
    A[Participant opens Turnos] --> B[GET /v1/containers/id/slots]
    B --> C{Spot free this hour?}
    C -- yes --> D[POST /v1/bookings: spot guaranteed]
    C -- no --> E[Pick another hour]
    D --> F[Phone schedules a local reminder 10 min before]
    G[Participant arrives without a turn] --> H{Hour has room?}
    H -- yes --> I[Walk-in spot taken at deposit start]
    H -- no --> J[409 slot_full: offer to book]
```

ADR 0009. Spots per container and hour, and opening hours, belong to the site (ADR 0011).

## Collection

ADR 0012. Nobody types a weight: the container's own scale weighs every bag.

```mermaid
sequenceDiagram
    autonumber
    actor Co as Collector
    participant App
    participant API
    participant C as Container
    Co->>App: scans the container QR
    App->>API: POST /v1/collections {qr}
    API->>API: collector role? lock container, no deposit or other collection active
    API->>C: unlock (the container sees one more session)
    C->>API: lock_opened {weight}
    API->>API: container balance: weight vs previous collection + deposits since
    opt does not balance (50 g or 2 %)
        API->>API: incident container_balance
    end
    loop one material at a time
        Co->>App: scans a bag QR
        App->>API: POST /v1/collections/{id}/fills {bag}
        API->>API: start = latest scale reading
        Co->>C: takes that material out
        Co->>App: "Listo"
        App->>API: POST /v1/collections/{id}/fills/{fill}/done
        API->>API: bag grams += start - latest reading (below 10 g counts as empty)
    end
    Co->>App: "Sacar residuo", then "Terminar y cerrar"
    App->>API: POST /v1/collections/{id}/finish
    API->>C: lock
    C->>API: measurement {tare, final}
    API->>API: link the deposits made here since the last collection, collection balance: removed vs bags + residue
    opt does not balance
        API->>API: incident collection_balance naming the bags
    end
    Co->>App: seals a full bag
    App->>API: POST /v1/bags/{code}/seal
```

## Sale and settlement

ADR 0013. Nothing reaches the chain before the money reaches the bank. The ticket can be typed or
filled from a photo ([next flow](#from-a-ticket-photo-to-a-sale)), and the bank match can be typed
or confirmed from an uploaded statement
([matching the bank statement](#matching-the-bank-statement)).

```mermaid
sequenceDiagram
    autonumber
    actor Op as Operator
    participant Console
    participant API
    participant W as Settlement worker
    participant T as Treasury
    Op->>Console: the buyer's ticket, typed or read from a photo: per bag, buyer's weight and pesos
    Console->>API: POST /v1/operator/sales {buyer, center, ticket, lines}
    API->>API: bags sealed and free of incidents, bags become sold
    opt buyer's weight differs from the bag's (the larger of 100 g and 5 %)
        API->>API: incident bag_balance (line waits)
    end
    alt typed by hand
        Op->>Console: sees the transfer in the bank, enters reference and amount
        Console->>API: POST /v1/operator/sales/{id}/confirm
    else from the bank statement
        Op->>Console: confirms the credit the API proposed for this sale
        Console->>API: POST /v1/operator/bank-lines/{id}/match
    end
    API->>API: amount equals the ticket total? sale confirmed
    loop each bag (sale line), checking the chain before every step
        W->>W: wait if an incident names the bag, a deposit is in review, or an advance is being paid
        W->>T: recordSale(line, amount, evidence hash) with the operator key
        W->>T: settleResidents(deposits, accounts, shares) in chunks of 40
        Note right of T: each deposit gets its share minus the advance it already got
        W->>T: payCollector(collector account, 15 %)
        W->>T: payHost(host address, 10 % pro rata to grams from its sites)
        W->>API: line settled, bag settled, push "Se vendió tu material"
    end
```

Shares: 65 % participants (pro rata to verified grams), 15 % collector, 10 % host, 10 % operations
(stays in pesos). A host without a payout address waits; its part is paid when it is set.
`recordSale` is signed with the operator key; the residents', collector's and host's parts with the
oracle key.

## From a ticket photo to a sale

ADR 0038. The model reads; the API checks and proposes; a person records the sale. Without an
Anthropic key the API answers `503` and the operator types the ticket.

```mermaid
sequenceDiagram
    autonumber
    actor Op as Operator
    participant Console
    participant API
    participant C as Anthropic API
    participant DB as Postgres
    Op->>Console: Ventas, takes a photo of the collection center's scale ticket
    Console->>Console: shrink the long side to 1600 px at most, as JPEG
    Console->>API: POST /v1/operator/ticket-scans {image, media type}
    API->>C: the photo, a fixed JSON schema, model claude-opus-5-5
    alt the ticket is readable
        C-->>API: center, ticket number, date, lines {material, kg, COP per kg, amount}, total
        API->>DB: ticket_scan read: photo, hash, model, request id, reading, who sent it
        API->>API: check kg x price against each amount and the lines against the total
        API->>API: propose the sealed bag of each line's material closest in weight, each bag once
        API->>API: match the center by name
        API-->>Console: reading, warnings, proposed bags, center
        Console->>Console: fill the sale form
    else unreadable, or the call fails
        API->>DB: ticket_scan failed: photo and the reason
        API-->>Console: the reason, and the operator types the ticket
    end
    Op->>Console: reviews and corrects every line
    Console->>API: POST /v1/operator/sales {center, ticket, lines, ticket scan id}
    API->>DB: sale recorded, the scan linked to it, bags sold
    Note over Op,DB: the sale then waits for its bank match, as in Sale and settlement
```

## A purchase registered by the collection center

ADR 0048. The center's staff type their own ticket in the portal; it is a draft until an operator
accepts it. The center never sees Zyrcle's weight of a bag, so its scale stays an independent check.

```mermaid
sequenceDiagram
    autonumber
    actor S as Center staff
    participant Portal as Portal (/center)
    participant API
    participant DB as Postgres
    actor Op as Operator
    participant Console
    S->>Portal: signs in with a code sent to their email
    Portal->>API: GET /v1/center/bags
    API-->>Portal: sealed bags of the sites that sell to this center, code and material only
    S->>Portal: marks the bags, types the kilograms on their scale and the pesos paid, takes a photo
    Portal->>API: POST /v1/center/purchases {ticket, date, lines, photo}
    API->>DB: ticket_scan kept (the photo), center_purchase draft; bags stay sealed
    Op->>Console: Ventas, the purchases sent by the centers
    Console->>API: GET /v1/operator/purchases?status=draft
    API-->>Console: each line with the center's weight beside Zyrcle's, and the photo
    alt the operator accepts
        Console->>API: POST /v1/operator/purchases/{id}/accept
        API->>DB: sale recorded as the console's form would: bags sold, bag-balance incidents, participants told
        Note over Op,DB: the sale then waits for its bank match, as in Sale and settlement
    else the operator returns it
        Console->>API: POST /v1/operator/purchases/{id}/reject {reason}
        API->>DB: center_purchase rejected with the reason; its bags are free again
    end
    Portal->>API: GET /v1/center/purchases
    API-->>Portal: each purchase: under review, returned and why, accepted, or paid
```

## Matching the bank statement

ADR 0039. The API proposes; nothing is confirmed until the operator clicks.

```mermaid
sequenceDiagram
    autonumber
    actor Op as Operator
    participant Console
    participant API
    participant W as Settlement worker
    participant T as Treasury
    Op->>Console: Ventas, uploads the statement exported from the bank, CSV or Excel
    Console->>API: POST /v1/operator/bank-statements {file name, content}
    API->>API: find the columns by their headers, read Colombian numbers and dates
    API->>API: a movement seen in an earlier statement is kept once, by its fingerprint
    API->>API: propose matches, each movement and each target once, best score first
    Note right of API: a credit for a sale waiting for its match, same amount, from a day before to ten days after the sale, more points for the ticket number or the buyer's name
    Note right of API: a debit for a redemption waiting for its transfer, same amount, up to ten days after the request, more points for the merchant's name or tax id
    API-->>Console: proposals with their score and reasons
    alt a credit for a sale
        Op->>Console: Confirmar
        Console->>API: POST /v1/operator/bank-lines/{id}/match {sale}
        API->>API: the same rule as confirming by hand, the movement's reference as bank reference
        W->>T: the sale settles bag by bag, as in Sale and settlement
    else a debit for a redemption
        Op->>Console: Confirmar
        Console->>API: POST /v1/operator/bank-lines/{id}/match {redemption}
        API->>T: settleRedemption(ref, bank reference) with the operator key
        API-->>Console: redemption settled, push "Te pagamos" to the merchant
    end
    API->>API: the movement records what it paid and who matched it
```

## Impact certificate

ADR 0027. Only material that reached a buyer counts, and each gram is claimed once. With Pinata
configured, a public copy is pinned on IPFS first and its CID goes on chain with the root
(amendment of 2026-11-22); without it, steps 6 and 7 and the IPFS reads are skipped and the data
starts with `ZYRCLE-CERT-1`.

```mermaid
sequenceDiagram
    autonumber
    actor Op as Operator
    participant API
    participant W as Anchor worker
    participant P as Pinata / IPFS
    participant L1 as ZyrcleChain
    actor V as Anyone
    Op->>API: preview {host, site?, month}
    API->>API: credited deposits of that host whose bag's sale settled in the month, co2e not claimed
    API-->>Op: kg per material, CO2e avoided (EPA WARM v16), Merkle root
    Op->>API: issue
    API->>API: certificate + one impact_claim per deposit, in one transaction
    W->>P: pin the certificate document (JSON, no personal data)
    P-->>W: CID, stored before anything goes on chain
    W->>L1: transaction to itself, data = ZYRCLE-CERT-2 + certificate id + root + CID
    W->>API: anchored, tx hash
    V->>API: GET /v1/certificates/{id} (leaves included)
    V->>V: recompute the root in the browser
    V->>L1: read the anchor transaction from the public RPC
    V->>V: same root? verified on chain
    V->>P: GET gateway/ipfs/CID, the CID read from the chain
    V->>V: the copy's own leaves give the anchored root too
```

Hosts that opted in also get one without anyone asking: in the first days of each month the
`MonthlyReportWorker` issues the previous month's certificate and, once it is anchored, emails its
PDF to the host's contacts (ADR 0046).

## Paying a campus merchant

ADR 0029. The participant needs no gas and no deployed account; the backend cannot change what was
signed.

```mermaid
sequenceDiagram
    autonumber
    actor M as Merchant
    actor P as Participant
    participant App as Participant's app
    participant API
    participant R as Relay worker (guardian key)
    participant A as Participant's smart account
    participant T as Treasury
    M->>API: POST /v1/merchant/charges {amount, concept}
    API-->>M: QR zyrcle://p/<id> (10 min)
    P->>App: scans the QR
    App->>API: POST /v1/payments/{id}/intent
    API-->>App: EIP-712 Execute: send amount to the merchant's account, nonce, deadline
    App->>App: sign with the phone key
    App->>API: POST /v1/payments/{id}/pay {signature}
    API->>API: recover the signer, must be the payer's key
    R->>A: deploy the account first if needed (factory)
    R->>A: executeSigned(calls, deadline, signature)
    A->>A: check owner signature and nonce, transfer ZYR to the merchant
    API-->>M: push "Recibiste" (and "Faltan N" when paid in part)
    Note over M,T: later, to get pesos
    M->>API: redeem X (signed Execute calling Treasury.redeem)
    R->>A: executeSigned
    A->>T: redeem(ref) with X ZYR: pending
    actor Op as Operator
    Op->>API: reveal the merchant's bank account (recorded)
    Op->>Op: transfers X pesos to the merchant's bank
    Op->>API: settle {bank_ref}, typed or from a statement match
    API->>T: settleRedemption(ref) with the operator key: backing -X, X retired
```

## Lost-phone recovery

ADR 0010. The balance never moves; only the key that controls the smart account changes.

```mermaid
sequenceDiagram
    autonumber
    actor P as Participant
    participant Old as Old phone
    participant New as New phone
    participant API
    participant G as Guardian (backend key)
    participant A as Smart account
    P->>Old: confirms a recovery email (6-digit code via Resend)
    Note over P,New: phone lost
    P->>New: installs the app (new key, new empty participant)
    New->>API: POST /v1/recovery/code {email}
    API-->>P: code by email (same answer whether or not the email has an account)
    New->>API: POST /v1/recovery {email, code}
    G->>A: startRecovery(new key) (deploys the account if needed)
    API-->>Old: push and email: your account moves in 48 h, cancel if it was not you
    alt the owner cancels within 48 h
        Old->>API: DELETE /v1/recovery/{id}
        G->>A: cancelRecovery()
    else 48 h pass
        G->>A: finishRecovery()
        API->>API: fold the new participant into the account, old key retired
    end
```

The guardian also relays signed payments. In production it has had its own key since 2026-11-29
(runbook 9.13, ADR 0040); since the handover, naming a new guardian is a Safe proposal.

## Signing a Safe proposal

ADR 0040. Since 2026-11-23 a Safe with three owners (Diego's Core wallet, his phone's MetaMask and
a paper key) holds every admin power of ZyrcleChain, and two must sign each change. The handover
itself was signed this way: the proof that the Safe acts, then the removal of the admin key from
the precompiles, both kept in `infra/l1/safe/`.

```mermaid
sequenceDiagram
    autonumber
    actor A as Proposer
    participant CLI as zyrcle-api safe
    actor O1 as Owner with a wallet
    participant Page as Web page /multisig
    actor O2 as Owner with the paper key
    participant S as Safe on ZyrcleChain
    A->>CLI: safe propose --what proof, revoke, guardian or call --out FILE
    CLI->>S: read the chain id and the Safe's nonce
    CLI-->>A: proposal file, EIP-712 data and the Safe's transaction hash
    A->>O1: passes the file
    O1->>Page: loads or pastes the proposal
    Page->>Page: refuse it if a changed byte no longer gives its hash
    Page->>S: owners, threshold and nonce from the public RPC
    O1->>Page: Firmar con mi billetera
    Page->>O1: eth_signTypedData_v4, adding the ZyrcleChain network if needed
    Page->>Page: the signer must be an owner
    Page-->>O1: signed proposal, downloaded or copied
    O1->>O2: passes the file on
    O2->>CLI: safe sign --proposal FILE --key-file -
    CLI->>O2: asks for the key without showing it or writing it anywhere
    CLI->>CLI: the signer must be an owner, now 2 of 3
    A->>CLI: safe exec --proposal FILE --key-file of any funded key
    CLI->>S: same hash and nonce as on chain? execTransaction with both signatures
    S->>S: checks the signatures again, then runs the call
    Note over A,S: the executed proposal is committed in infra/l1/safe/
```

Either owner may sign first, on the page or on the command line.

**Paying part in ZYR** (ADR 0052). When the participant's balance is short, the app asks for an
intent with `amount_cop` = what the balance covers, and sends the same amount with the signature.
The charge keeps its price in `total_cop`; `amount_cop` becomes what moved in ZYR. The participant
pays the rest to the merchant in cash or by Nequi, outside Zyrcle, and both screens show it.

## Asking for a part

ADR 0052. Collectors and merchants ask from the app, signed in with the phone's key; institutions
and collection centers from the web, with no account.

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant App as App or web form
    participant API
    participant M as email_message outbox
    actor Op as Operator
    participant Console
    P->>App: first screen after signing up (or Cuenta): Recolectar / Tengo una tienda
    App->>API: GET /v1/requests/options (campuses; does the server take bank accounts?)
    App->>API: POST /v1/me/requests (app) or POST /v1/requests (web)
    API->>API: one pending per account or email and kind; the bank account sealed
    API->>M: request_new to every admin (once an hour); request_received to a web contact
    Op->>Console: Solicitudes
    Console->>API: GET /v1/operator/requests
    alt approve, with corrections
        Console->>API: POST /v1/operator/requests/{id}/approve
        API->>API: grant the part (collector, merchant, host, center + portal account)
        API->>API: move the bank account to the merchant or host, sealed to its new owner
        API->>M: the welcome of ADR 0051
    else reject, with a note
        Console->>API: POST /v1/operator/requests/{id}/reject {note}
        API->>M: request_rejected, with the note (and a push for app users)
        API->>API: delete the bank account given with it
    end
```

The first screen of the app shows once per phone. It never gives a part: choosing to collect or
to sell opens the request form.

## Welcome when someone gets a part

ADR 0051. The same outboxes as every other email and push, written in the transaction that grants
the part.

```mermaid
sequenceDiagram
    autonumber
    actor Op as Operator
    participant Console
    participant API
    participant M as email_message outbox
    participant N as notification outbox
    Op->>Console: names a collector (or merchant, operator, center staff, report recipient)
    Console->>API: POST /v1/operator/collectors {address, name, host}
    API->>API: was the role off before? (a rename welcomes no one)
    opt the account has a verified email
        API->>M: welcome_collector: what it is, "Abrir recolección", the APK, /guia#recolectores
    end
    opt the account's app registered for push
        API->>N: role_granted, opens Cuenta
    end
    API-->>Console: 201 {..., notified: ["email", "push"]}
    Console-->>Op: "Le avisamos por correo y en su app", or "Díselo tú" when notified is []
```

Who gets which: a participant when the account first gets a verified email (web sign-up or the
phone's recovery email), once ever; a collector or merchant when the role starts, by email and push;
an operator or center staff member when added or switched on again, by email, with the link to the
console or the portal; each address newly added to a host's monthly report, once per host. A part
granted again the same day is welcomed once. Without a Resend key (or log-only mode) no email is
written; a collector or merchant whose app registered for push still gets the push
(`notified: ["push"]`), and everyone else gets `[]`.

## An institution paid in pesos

ADR 0052. A host with `payout_mode = transfer` has its share of each sale paid on chain to the
custody key, the same `payHost` as any host. The payout reuses the merchants' redemption: the
Treasury contract does not change.

```mermaid
sequenceDiagram
    autonumber
    actor Op as Operator
    participant API
    participant C as Custody key
    participant T as Treasury
    participant B as Operator's bank
    Note over API,T: each sale: payHost(institution's part) to the custody address
    Op->>API: GET /v1/operator/hosts/{id}/payouts
    API-->>Op: owed = host parts paid to custody - payouts settled or pending
    Op->>API: POST /v1/operator/hosts/{id}/payouts
    C->>T: redeem(ref) with the ZYR owed: pending
    Op->>API: reveal the institution's bank account (recorded)
    Op->>B: transfer the pesos
    Op->>API: POST /v1/operator/host-payouts/{id}/settle {bank_ref}
    API->>T: settleRedemption(ref) with the operator key: backing -X, X retired
    API-->>Op: host_payout email to the institution's report addresses
```

If the transfer cannot be made, `refund` gives the ZYR back to the custody key and they are owed
again. Without the custody key, transfer-paid shares wait, as a share without an address always
did. An institution paid at an account (`payout_mode = account`, its campus store's, for
example) gets its share there in ZYR, and spends or redeems it like any merchant.

## Push notifications

ADR 0008.

```mermaid
flowchart LR
    E[Event in a DB transaction: payout confirmed, review and its verdict, material sold, settlement, recovery, payment received, redemption, container filling up, role granted, request rejected] --> O[(notification outbox)]
    O --> W[Notification worker]
    W -->|batch of 100| X[Expo push service]
    X --> F[Firebase / APNs] --> Ph[Phone]
    W -->|15 min later| R[Expo receipts]
    R -->|DeviceNotRegistered| D[disable the token]
```

Turn reminders are not pushed by the server: the phone schedules them locally from its bookings.

## The money

```mermaid
flowchart LR
    S[Seed capital recorded] --> B[(Treasury backing)]
    Sale[Sale confirmed against the bank] -->|65 + 15 + 10 %| B
    Sale -->|10 % operations| Ops[Pesos kept by operations]
    B -->|mint| Adv[Advance at deposit time]
    B -->|mint| Set[Settlement: share minus advance]
    B -->|mint| Col[Collector part]
    B -->|mint| H[Host part]
    Adv & Set --> Acc[Participant smart accounts]
    Col --> CA[Collector account]
    H --> HA[Host address, or the custody key for institutions paid in pesos]
    HA -->|custody: redeem, then the operator transfers| T3[Treasury: ZYR retired, backing lowered]
    Acc -->|pay with a QR| M[Campus merchants]
    M -->|redeem| T2[Treasury: ZYR retired, backing lowered when the pesos are paid]
```

The Treasury refuses any mint that would put more ZYR in circulation (`minted - retired`) than
`backing` (ADR 0007, ADR 0029).
