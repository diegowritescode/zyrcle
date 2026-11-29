# ADR 0050: Participants sign in on the web with an emailed code; the key stays the account's owner

- Status: accepted (2026-11-29)
- Decided by: Diego asked whether a sign-in and sign-up made sense for a crypto product, and chose
  the emailed code when offered a password-free option, no web sign-in at all, or email and
  password. Claude designed the rules below. Diego confirmed them on 2026-11-29:
  "confirmo las adr 0049 y 0050, sube la rama con su PR".

## Context
A participant is the owner of a smart account, and the account obeys a key
([ADR 0010](0010-smart-accounts-and-recovery.md)). The phone app creates that key and signs in
with it (Sign-In with Ethereum), with a verified email kept for recovery. The web did the same with
a key it created in the browser the moment anyone opened the site, so its bar showed a wallet
address to every visitor, also on the home page. Passwords were never an option: a stored password
is a liability, and people forget them.

## Decision
- **One emailed code signs in and signs up.** `POST /v1/auth/email/code` emails a six-digit code to
  any address. `POST /v1/auth/email` spends it, with the same rules as operators and centers
  (codes stored as HMACs in `operator_code`, audience `resident`, 10 minutes, 5 wrong guesses, one
  a minute and ten a day per address).
- **If an account uses that email,** the code opens an *email session* on it.
- **If no account uses it,** the request must also carry a Sign-In with Ethereum proof from a key
  the browser created for the purpose. That key signs in like a phone does, which creates the
  account, and the code proves the address, which becomes its verified email. The browser keeps the
  key only in that case. Without the proof the answer is `422 signature_required`, before the
  code is spent.
- **An email session can look and deposit, and nothing else.** Its token says `via: email` and
  carries a keyed fingerprint of the email instead of a key. It ends when the account's email
  changes. Participant routes refuse it by default with `403 needs_phone`. The routes open to it
  are reading the participant's data, account, impact and turns; booking turns; and depositing:
  opening a session, following it live and finishing it. Moving money, changing the recovery
  email, recovering an account, collecting and charging still need the key, which is on the phone
  (or in the browser that signed up).
- **The web shows people, not wallets.** Nobody is signed in until they enter. The bar shows
  "Entrar", or the person's initial, email, balance and "Salir". MetaMask and Core remain a way in
  for people who already use them.
- **Codes need email.** On a server without email, `POST /v1/auth/email/code` answers
  `503 email_unavailable`.

## Consequences
- Anyone who reads a participant's mailbox can see their balance and history and deposit for
  them, but cannot spend, change the account or move it; recovery keeps its 48-hour wait and its
  warning to the owner.
- A person who signed up on the web owns their account with a key in that browser. Moving it to
  the phone app is a recovery, as for a lost phone.
- Migration 0020 adds the `resident` audience to the code table.
