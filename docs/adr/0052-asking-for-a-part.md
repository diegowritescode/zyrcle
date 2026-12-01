# ADR 0052: Asking for a part: requests, a first screen, bank accounts kept encrypted, institutions paid in pesos, and paying part in ZYR

- Status: accepted (2026-11-30)
- Decided by: Diego read the guide of [ADR 0051](0051-everyone-finds-their-part.md) and found it
  told each party what happens after Zyrcle gives them a part, never how to ask for one or what to
  have first: "en ningún rol especificas, primero descarga la app"; "¿tenemos un mecanismo para que
  yo como admin sepa a quién agregar como recolector, o como local?" (2026-11-30). Claude checked
  the code. There was no such mechanism: the operator had to learn about the person on their own and
  paste their account address into the console. Claude also found two gaps behind the guide's
  promises: merchants' bank accounts were stored nowhere, and an institution's 10 % went in ZYR to
  an address it does not have. Claude proposed requests from the app and the web, a console tab to
  approve them, and a guide that says what each party needs. Diego agreed, and added a first screen
  after signing up that asks what the person came for ("la gente va a lo que va"). He decided that
  the bank account is asked for and "guardarlo muy bien y cifrado", that institutions are paid in
  pesos by default with their campus store's account as an option ("A con B opcional"), and that
  paying part of a purchase in ZYR and the rest in pesos goes in this block ("híbrido en este
  bloque"). Claude designed the rules below. Diego confirmed them on 2026-11-30: "ok, confirmo el
  adr, continuemos, con todo eso".

## Context
- Becoming a collector or a merchant took a conversation outside Zyrcle. The person had to install
  the app, sign in, find their account address under Cuenta and send it to the operator, who pasted
  it into the console. Nothing told them to do any of it.
- Institutions and collection centers had no way in at all, except the landing's WhatsApp button.
- A merchant's redemption is paid by bank transfer ([ADR 0029](0029-closed-loop-payments.md)), but
  the account to transfer to was not in Zyrcle: the operator had to ask for it each time.
- A host's share of each sale is minted in ZYR at its `payout_address`
  ([ADR 0013](0013-sale-and-settlement.md)). A university has no such address, and only merchants
  can turn ZYR into pesos ([ADR 0004](0004-closed-loop-first.md)), so an institution had no way to
  receive its 10 % as money.
- A participant whose balance did not cover a price could not pay with it at all: a charge was paid
  in full or not paid.
- The app opened a tapped notification only for the screens in an allow list. The collectors' fill
  alert (`/collect`, [ADR 0042](0042-collector-fill-alerts-and-earnings.md)) and the merchants'
  payment notices (`/shop`) were not in it, so tapping them opened nothing.

## Decision

### Requests
- A **request** (`role_request`) asks for a part. The operator approves or rejects it in a new
  console tab, "Solicitudes". Approving gives the part, with what the request said as the
  starting values, and the welcome of [ADR 0051](0051-everyone-finds-their-part.md) goes out as it
  does today. Rejecting tells the person why, by email (and by push for app users, opening Cuenta).

  | Kind | Asked from | Needs | Approval creates |
  |---|---|---|---|
  | `collector` | the app (Cuenta, or the first screen) | a key session; which institution they want to collect for, and a phone or WhatsApp to reach them | the collector role ([ADR 0012](0012-collection-and-bags.md)) |
  | `merchant` | the app | a key session; the store's name and NIT, where it is (campus, spot, hours, what it sells), a phone, and its bank account | the merchant role, with its bank account |
  | `host` | the web, no account | the institution's name and kind, a contact name, email and phone, its campuses in free text, how it wants its 10 % (below) and, for transfers, its bank account | the host, with its report contact and its bank account; its sites are still created by the operator, with their hours and containers |
  | `center` | the web, no account | the center's name, a contact name, email and phone | the collection center and the contact's portal account ([ADR 0048](0048-center-portal.md)); its prices are still set by the operator |

- One pending request per account and kind, or per email and kind for the web ones.
- Every active admin gets an email when requests arrive, at most one per hour, and the console's
  summary counts the pending ones.
- The web requests are public. They are limited like the emailed codes (per IP address), and a
  person still reviews each one, so a false request costs a click, not a part.

### The first screen of the app
- The first time someone signs in on a phone, before Inicio, the app asks **"¿Qué quieres hacer en
  Zyrcle?"** with three choices that can be combined: recycle and earn, collect, or "tengo una
  tienda", and "Ahora no". It links institutions and collection centers to their web forms.
- Choosing to collect or to sell opens that request's form there. The app says the team reviews it:
  a part is never given by the app.
- It is shown once per phone, to new accounts and to those that existed before this record: Diego
  chose that everyone sees it once ("que la vean todos una vez", 2026-11-30). An account that
  already has both parts skips it. Cuenta keeps the same two buttons and shows a pending request's
  state.

### Bank accounts, encrypted
- A merchant's and a transfer-paid institution's bank account (`bank_account`) holds the bank, the
  kind of account, the holder's name and the last four digits in clear, so the console can show
  which account it is. The account number and the holder's ID number are encrypted with AES-256-GCM.
- The key, `ZYRCLE_BANK_KEY`, is in the server's environment, never in the database or the
  repository, and Diego places it ([ADR 0022](0022-keys-secrets-and-production-changes.md)). Each
  ciphertext is bound to its owner, so it cannot be moved to another row and still decrypt. The
  database dump and its off-site copies therefore carry the numbers only encrypted.
- The console shows the last four digits. Seeing the whole number is a separate action, recorded
  with who did it and when (`bank_reveal`). Only admins and operators can do it.
- Without the key, the forms do not ask for a bank account, and the console says to ask for it by
  other means.

### How an institution receives its 10 %
- **By transfer, the default (`payout_mode = transfer`).** Its share is paid on chain to an address
  Zyrcle holds for institutions (the custody key, `ZYRCLE_CUSTODY_KEY_FILE`). Each month, with the
  certificate, the operator pays it out from the console (nothing schedules it; the guide promises
  a monthly transfer): the custody key hands the ZYR owed to that institution to the Treasury's
  `redeem`, exactly as a merchant redeems ([ADR 0029](0029-closed-loop-payments.md)); the operator
  transfers the pesos to its bank account and enters the bank reference; `settleRedemption` retires
  those ZYR and lowers the backing. Every peso stays traceable on chain and in the bank, and the
  Treasury contract does not change. The institution gets an email with the amount and the
  reference.
- **To an account, the option (`payout_mode = account`).** If the institution runs a store on
  campus, its share goes to that store's account, which spends or redeems it like any merchant.
  This is how `payout_address` worked until now.
- Without the custody key, transfer-paid shares wait, as a share without an address always did, and
  are paid when the key is set.
- Hosts that existed before this record keep `account`; new ones start as `transfer`.

### Paying part in ZYR
- When a participant's balance does not cover a charge, the app offers to pay what the balance
  covers. The rest is paid to the merchant outside Zyrcle, in cash or by Nequi, and Zyrcle never
  handles it: handling pesos between people would make Zyrcle a payment processor, which is
  regulated.
- A charge keeps the price it was made for (`total_cop`). Its `amount_cop` becomes what was paid in
  ZYR, so every total, export and settlement that sums ZYR stays right. Both screens show what is
  left to pay in pesos.

### The guide
- Each party's section in `/guia` says, in this order: what you need (an Android phone and the app,
  or only email and a browser), the first step (install the app and create your account, where it
  applies), how to ask (the request), and what happens next. The forms for institutions and
  collection centers are linked from their sections.

### Opening tapped notifications
- `/collect` and `/shop` join the allow list. The decision is one function, `notificationRoute`,
  tested with the data each push of the API carries.

## Consequences
- Two new secrets for Diego to place: the bank key, and the custody key file (made on the VPS
  with `zyrcle-api keys new`, like the guardian's). Losing the bank key makes the stored bank
  accounts unreadable, so it goes in the offline inventory and in the encrypted keys bundle
  ([ADR 0034](0034-encrypted-off-site-backups.md)). The custody key holds what is owed to
  institutions until it is paid out, and needs a small gas float like the other hot keys
  ([ADR 0040](0040-keys-guardian-and-multisig.md)).
- Storing bank accounts is personal financial data. It is collected only from people asking to be
  paid, shown whole only on purpose, and listed in the data-processing policy, whose version moves
  to `2026-11-30` (the draft for legal review, [ADR 0028](0028-pilot-readiness.md)): participants
  who accepted the earlier one are asked again.
- Paying institutions in pesos means Zyrcle owes them between payouts. The console shows what is
  owed to each one.
- The app needs a new build for the first screen, the forms and the notifications. That is
  `android-5`.
- Real money still needs legal advice first ([ADR 0004](0004-closed-loop-first.md),
  [ADR 0028](0028-pilot-readiness.md)): the bank transfers, the custody of institutions' shares and
  storing bank accounts are part of that review.
