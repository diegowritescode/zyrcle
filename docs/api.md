# Zyrcle API

The reference for engineers who call the Zyrcle backend or change it. It covers every route the
FastAPI app in [`apps/api`](../apps/api/README.md) mounts, how callers sign in, the live WebSocket,
the error format and the rules that make retries safe.

The code is the source of truth. This file was written from the router modules
([`api.py`](../apps/api/src/zyrcle_api/api.py), [`public.py`](../apps/api/src/zyrcle_api/public.py),
[`booking_routes.py`](../apps/api/src/zyrcle_api/booking_routes.py),
[`account_routes.py`](../apps/api/src/zyrcle_api/account_routes.py),
[`setup_routes.py`](../apps/api/src/zyrcle_api/setup_routes.py),
[`collection_routes.py`](../apps/api/src/zyrcle_api/collection_routes.py),
[`sale_routes.py`](../apps/api/src/zyrcle_api/sale_routes.py),
[`center_routes.py`](../apps/api/src/zyrcle_api/center_routes.py),
[`ticket_routes.py`](../apps/api/src/zyrcle_api/ticket_routes.py),
[`bank_routes.py`](../apps/api/src/zyrcle_api/bank_routes.py),
[`impact_routes.py`](../apps/api/src/zyrcle_api/impact_routes.py),
[`payment_routes.py`](../apps/api/src/zyrcle_api/payment_routes.py),
[`operator_auth.py`](../apps/api/src/zyrcle_api/operator_auth.py),
[`report_routes.py`](../apps/api/src/zyrcle_api/report_routes.py),
[`resident_login.py`](../apps/api/src/zyrcle_api/resident_login.py),
[`center_portal.py`](../apps/api/src/zyrcle_api/center_portal.py),
[`role_requests.py`](../apps/api/src/zyrcle_api/role_requests.py),
[`host_payouts.py`](../apps/api/src/zyrcle_api/host_payouts.py),
[`demo.py`](../apps/api/src/zyrcle_api/demo.py)), the services they call, and the tests in
[`apps/api/tests`](../apps/api/tests). If you find a difference, the code wins: fix this file in the
same commit ([ADR 0025](adr/0025-documentation-as-code.md)).

Words used below:

| Word | Meaning |
|---|---|
| Participant | A person who recycles. The code calls them a *resident* (`resident_id`, `role: resident`). |
| Collector | A participant the operator named to empty containers into bags ([ADR 0012](adr/0012-collection-and-bags.md)). |
| Operator | A person who runs Zyrcle from the console (`/console` in the web app) ([ADR 0014](adr/0014-operator-accounts.md)). |
| Admin | An operator with `role: admin`. Only admins manage other operators. |
| Host, site | A host is an institution (a university). A site is a place it runs (a campus). Containers belong to a site ([ADR 0011](adr/0011-hosts-and-sites.md)). |
| Container | The smart bin. It talks to the backend over MQTT, never over HTTP. |
| Phone key | The private key the app keeps on the phone. It signs the sign-in message. |
| Smart account | The on-chain account that holds a participant's ZYR. The phone key controls it ([ADR 0010](adr/0010-smart-accounts-and-recovery.md)). |
| JWT | JSON Web Token: a signed string the API hands out at sign-in and expects back on every call. |
| Advance | What a verified deposit is paid right away, before its material is sold ([ADR 0003](adr/0003-advance-and-settlement.md)). |
| Turn, slot | One local hour at one container. Participants can book one ahead ([ADR 0009](adr/0009-time-slots.md)). |

---

## 1. Overview

### Base URLs

| Environment | API base URL | Where it is set |
|---|---|---|
| Production | `https://zyrcle-backend.deviego.xyz` | [`deploy/README.md`](../deploy/README.md), `API_HOST` in [`deploy/.env.example`](../deploy/.env.example), default `API_URL` in [`apps/mobile/src/lib/config.ts`](../apps/mobile/src/lib/config.ts) |
| Local | `http://127.0.0.1:8000` | `zyrcle-api serve` defaults ([`cli.py`](../apps/api/src/zyrcle_api/cli.py)), default `VITE_API_URL` in [`apps/web/src/lib/config.ts`](../apps/web/src/lib/config.ts) |

The production web app is `https://zyrcle.deviego.xyz`. That host matters to the API twice: it is
the Sign-In with Ethereum domain (`ZYRCLE_SIWE_DOMAIN` is set to `WEB_HOST` in
[`deploy/compose.yml`](../deploy/compose.yml)) and the only allowed browser origin
(`ZYRCLE_CORS_ORIGINS`).

The WebSocket uses the same host with `ws://` or `wss://`. The shared client builds it by replacing
`http` with `ws` in the base URL ([`packages/client/src/api.ts`](../packages/client/src/api.ts),
`liveUrl`).

Who calls the API:

| Client | Code | Calls |
|---|---|---|
| Web app (`apps/web`) and Expo app (`apps/mobile`) | the shared client [`packages/client/src/api.ts`](../packages/client/src/api.ts) | public, participant, collector and demo routes |
| Operator console (`apps/web`, `/console`) | [`apps/web/src/console/api.ts`](../apps/web/src/console/api.ts) | `/v1/operator/*` |
| Collection center portal (`apps/web`, `/center`) | [`apps/web/src/center/api.ts`](../apps/web/src/center/api.ts) | `/v1/center/*` |
| Containers | MQTT only, see [device-protocol.md](device-protocol.md) | no HTTP; operators register them with `POST /v1/operator/devices` |
| Deploy scripts, seed, tests | the shared operator token | `/v1/operator/*` |

### Versioning

Every route lives under `/v1`, except `GET /health` and FastAPI's own docs pages (section 6). There
is no version header and no content negotiation. The `version="0.1.0"` passed to `FastAPI(...)` in
[`main.py`](../apps/api/src/zyrcle_api/main.py) only shows up in the OpenAPI document.

Breaking changes are avoided by keeping old names as aliases until installed apps stop using them.
There are no aliases today: the `residence` ones were removed on 2026-11-27 (section 3.2,
[ADR 0011](adr/0011-hosts-and-sites.md)).

### JSON conventions

Requests and responses are JSON (`Content-Type: application/json`).

| Kind | Convention | Exceptions |
|---|---|---|
| Weight | integer grams, fields end in `_g` | public dashboards also give kilograms as decimals rounded to 3 places: `kg_verified`, `weight_kg`, `activity[].kg` |
| Money | integer Colombian pesos (COP), fields end in `_cop` | `balance_cop` in `GET /v1/me` is a decimal number (on-chain wei divided by 10^18), or `null` |
| Price | integer COP per kilogram: `cop_per_kg` | none |
| Timestamps | ISO-8601 with an offset. Stored times come back in UTC (`+00:00`) | booking and slot times (`starts_at`, `ends_at`) are in the deployment's time zone (`ZYRCLE_TIMEZONE`, default `America/Bogota`, so `-05:00`) |
| Dates | `YYYY-MM-DD` (`day`, `days`, `sold_on`) | local days in the deployment's time zone |
| Addresses | lowercase `0x` hex, 40 characters. Inputs in any case are accepted and lowercased | `address` in `GET /v1/operator/treasury` is the checksummed (mixed-case) form web3 returns |
| Ids | UUID strings | containers and devices use slugs matching `^[a-z0-9-]{3,64}$` (`ctr-0001`); bags use an 8-character code (below) |
| Materials | one of `cardboard`, `glass`, `hdpe`, `metal`, `paper`, `pet` (`GET /v1/materials`) | none |

Two scanned codes appear in request bodies:

- **Container QR:** `zyrcle://c/<container-id>?code=<access-code>`. The container shows it on its
  screen. The access code rotates about every 30 seconds and a code works for at most 60 seconds
  ([`sessions.py`](../apps/api/src/zyrcle_api/sessions.py), `rotate_codes`).
- **Bag code:** 8 characters of Crockford base32 (`0-9` and `A-Z` without `I`, `L`, `O`, `U`). The
  printed QR is `zyrcle://b/<code>`. Every route that takes a bag accepts either form, in any case
  ([`collection.py`](../apps/api/src/zyrcle_api/collection.py), `parse_bag`).

### Errors

Domain errors use one shape: an HTTP status and a body with a stable `code` and an English
`detail` sentence.

```json
{"detail": {"code": "slot_full", "detail": "every spot of this hour is booked"}}
```

Branch on `code`, not on `detail`. The `detail` text is for logs and can change.

Two other shapes exist, and clients must handle all three. Both TypeScript clients read
`body.detail.detail ?? body.detail` for the message and `body.detail.code` for the code.

- **A plain string**, with no code: `{"detail": "missing bearer token"}`. Every 401, and a few
  operator-route checks, use it. The list is below the table.
- **FastAPI request validation**, status 422, when a body or query parameter breaks its model (a
  missing field, a string too long, `days=0`): `{"detail": [{"type", "loc", "msg", "input", ...}]}`.

Error codes ([`errors.py`](../apps/api/src/zyrcle_api/errors.py) plus the routes that write a code
by hand):

| `code` | HTTP | When |
|---|---|---|
| `not_found` | 404 | The thing does not exist, or it is not yours (a session, booking, collection, recovery or bag of someone else answers 404) |
| `forbidden` | 403 | The container's access code is wrong or expired; not a collector; a bag that belongs to another collector; cancelling a turn that was already used; an admin-only route called by a non-admin |
| `conflict` | 409 | The current state does not allow it: container offline, busy or being emptied; you already have an open session or collection; a state change the state machine refuses; a bag that is not sealed or has an open incident; an email that is already an operator; demoting yourself |
| `invalid` | 422, or 413 | A bad QR or bag code; a material the container does not take; booking-time rules; a bag listed twice in a sale; an uploaded photo or statement that is not base64 (422) or is over 5 MB (413); a bank movement of the wrong sign for what it should pay |
| `unavailable` | 503 | The unlock command could not reach the container's broker; ticket reading is off (no Anthropic key); payments need the chain; the Treasury operator key is not configured; the demo simulator does not answer |
| `rate_limited` | 429 | Too many requests from one caller this minute (rate limits below). The `Retry-After` header says how many seconds to wait |
| `consent_required` | 403 | `POST /v1/sessions` while `ZYRCLE_REQUIRE_CONSENT` is on and the participant has not accepted the policy in force |
| `unreadable` | 422 | `POST /v1/operator/bank-statements`: no date and amount columns were found. `detail` says why |
| `closed` | 409 | The site is closed at that hour (deposit or booking). `detail` names the hours: `the container is open from 06:00 to 22:00` |
| `slot_full` | 409 | Every spot of the hour is taken |
| `already_booked` | 409 | You already booked that hour at that container |
| `too_many_bookings` | 409 | You already hold 3 upcoming bookings |
| `too_soon` | 429 | A code was sent to that address less than 60 seconds ago. `detail` says `wait N seconds ...` |
| `too_many_codes` | 429 | The daily code limit for that address (or participant) is reached |
| `code_invalid` | 422, or 401 on `POST /v1/operator/login`, `POST /v1/center/login` and `POST /v1/auth/email` | Wrong, expired, used or never requested code. On `POST /v1/me/email/verify` and `POST /v1/recovery` `detail` ends in `N attempts left`; the sign-in routes say `wrong or expired code` |
| `invalid_email` | 422 | Not an email address |
| `email_taken` | 409 | Another participant already verified that email |
| `phone_in_use` | 409 | This phone already has deposits, bookings or an email, so it cannot receive another account |
| `recovery_pending` | 409 | This phone is waiting for an older account; it cannot deposit or book until the recovery ends |
| `recovery_in_progress` | 409 | This phone is already recovering a different account |
| `recovery_unavailable` | 503 | Email, or account recovery, is not configured on this server |
| `key_retired` | 403 | Sign-in only (`POST /v1/auth/verify`, `POST /v1/auth/email`): this key's account was moved to another phone ([`api.py`](../apps/api/src/zyrcle_api/api.py), `verify`; [`resident_login.py`](../apps/api/src/zyrcle_api/resident_login.py)) |
| `needs_phone` | 403 | An email session ([ADR 0050](adr/0050-participants-sign-in-on-the-web-with-an-emailed-code.md)) on a route that needs the account's key |
| `email_unavailable` | 503 | `POST /v1/auth/email/code` on a server without email |
| `signature_required` | 422 | `POST /v1/auth/email` for an email no account uses, without the browser key's SIWE proof; the code is not spent |
| `has_part` | 409 | `POST /v1/me/requests` for a part the account already has ([ADR 0052](adr/0052-asking-for-a-part.md)) |
| `request_pending` | 409 | A request of that kind is already pending for that account or email |
| `bank_needed` | 422 | A store's request, or an institution paid by transfer, without its bank account while the server takes accounts |
| `bank_not_taken` | 422 | A bank account sent to a server without the bank key |
| `amount_mismatch` | 422 | Confirming a sale with a received amount different from the ticket total ([`sale_routes.py`](../apps/api/src/zyrcle_api/sale_routes.py)), by hand or by matching a bank movement; a bank debit that is not the redemption's amount |
| `simulator` | the simulator's status (404, 409 or 422) | Demo routes only: the container simulator refused the request |

`errors.py` also defines `bad_request` (400), the base class of every domain error, which no route
raises directly. `rate_limited` is the base class of `too_soon` and `too_many_codes`, and the rate
limit middleware answers with it.

Errors that come back as a plain string, without a code:

| HTTP | `detail` | Where |
|---|---|---|
| 401 | `missing bearer token`, `invalid token`, `session ended: sign in again` | participant routes |
| 401 | the sign-in failure reason, for example `wrong domain`, `message expired`, `unknown, expired or already used nonce` | `POST /v1/auth/verify` |
| 401 | `missing bearer token`, `invalid operator token`, `this operator account is not active` | operator routes |
| 401 | `missing bearer token`, `invalid center token`, `this account is not active` | center routes (`/v1/center/*` except the sign-in) |
| 401 | the sign-in failure reason | `POST /v1/auth/email` with a bad SIWE proof |
| 404 | `unknown resident` | `GET /v1/me` (not reachable in practice: the auth check fails first) |
| 409 | `device already registered` | `POST /v1/operator/devices` |
| 422 | the public-key parse error | `POST /v1/operator/devices` |
| 422 | `unknown materials: [...]`, `unknown material '...'` | `POST /v1/operator/containers`, `PUT /v1/operator/prices/{material}`, `POST /v1/operator/bags` |
| 503 | `chain is not configured` | `GET /v1/operator/treasury` |
| 503 | `could not create bags; try again` | `POST /v1/operator/bags` |

Anything else is a bug and comes back as a 500 (see Open questions for the known cases).

### Rate limits and quotas

**At the edge (production only).** Traefik puts the middleware `zyrcle-api-ratelimit` in front of
the API with `average=20` and `burst=60`
([`deploy/compose.yml`](../deploy/compose.yml)). Period and source are not set, so Traefik's
defaults apply (see Open questions). Over the limit, Traefik answers `429` with a plain-text body,
not the JSON error shape. There is no edge limit when you run the API locally; the limits in the
app still apply.

**Per caller, in the app** ([ADR 0035](adr/0035-rate-limits.md),
[`ratelimit.py`](../apps/api/src/zyrcle_api/ratelimit.py)). Every request takes a token from a bucket
that refills steadily. Over the limit the API answers `429` with
`{"detail": {"code": "rate_limited", "detail": "too many requests; try again in N seconds"}}` and a
`Retry-After` header of N, CORS headers included; the apps say "Vas muy rápido: espera unos
segundos e inténtalo de nuevo."

| Class | Routes | Counted by | Per minute |
|---|---|---|---|
| Emailed codes | `POST /v1/me/email`, `/v1/me/email/verify`, `/v1/recovery/code`, `/v1/recovery`, `/v1/auth/email/code`, `/v1/auth/email`, `/v1/operator/login/code`, `/v1/operator/login`, `/v1/center/login/code`, `/v1/center/login`, and the public request form `POST /v1/requests` ([ADR 0052](adr/0052-asking-for-a-part.md)) | IP address | 20 |
| Phone sign-in | `POST /v1/auth/nonce`, `/v1/auth/verify` | IP address | 120 |
| Writes | other `POST`, `PUT`, `PATCH`, `DELETE` | account (a token whose signature checks), else IP address | 120 |
| Reads | other `GET` | account, else IP address | 600 |

`/health`, CORS preflights and the WebSocket are not limited. The IP address is the last entry of
`X-Forwarded-For`, the one Traefik added, so a client cannot choose it. The settings are
`ZYRCLE_RATE_LIMITS_ENABLED` (default on), `ZYRCLE_RATE_LIMIT_CODES_PER_MIN`, `_SIGNIN_PER_MIN`,
`_WRITE_PER_MIN`, `_READ_PER_MIN` and `_PROXY_HOPS` (proxies in front of the API, default 1). The
limits are kept in the API process: enough for one instance, not shared between several.

**Per purpose, in the app.** These limits are enforced in code and apply everywhere:

| What | Limit | Error | Source |
|---|---|---|---|
| Participant email codes (recovery email and recovery) | 1 per 60 s and 5 per 24 h for each address and purpose; 10 per 24 h for each participant, whatever the addresses | `too_soon`, `too_many_codes` | [`email_codes.py`](../apps/api/src/zyrcle_api/email_codes.py) |
| Operator sign-in codes | 1 per 60 s and 10 per 24 h for each address | `too_soon`, `too_many_codes` | [`operator_auth.py`](../apps/api/src/zyrcle_api/operator_auth.py) |
| Wrong guesses of any email code | the 5th wrong guess burns the code | `code_invalid` | same |
| Code lifetime | 10 minutes | `code_invalid` | `CODE_TTL` in [`mail.py`](../apps/api/src/zyrcle_api/mail.py) |
| Sign-in nonce | single use, 5 minutes | 401 | [`auth.py`](../apps/api/src/zyrcle_api/auth.py) |
| Upcoming bookings | 3 per participant (booked ahead, not used yet); up to 7 days ahead, today included | `too_many_bookings`, `invalid` | [`domain/slots.py`](../apps/api/src/zyrcle_api/domain/slots.py) |

Asking for a code counts against the limits even when nothing is emailed, so the answer never
reveals whether an address belongs to someone.

### Timing callers see

Defaults from [`config.py`](../apps/api/src/zyrcle_api/config.py). Each one can be changed with an
environment variable named `ZYRCLE_` plus the setting's name in capitals.

| Setting | Default | Effect |
|---|---|---|
| `code_rotation_s` | 30 | The container's QR changes; a code works for at most 60 s |
| `unlock_ack_timeout_s` | 15 | A session or collection still `authorized` (lid never opened) expires |
| `idle_timeout_s` | 60 | An open deposit with no weight change closes by itself and is still credited |
| `measurement_timeout_s` | 20 | A deposit `closing` without a measurement becomes `failed` |
| `collection_idle_timeout_s` | 600 | An open collection with no activity closes by itself |
| `device_offline_after_s` | 90 | A container not heard from for this long is `online: false` |
| `jwt_ttl_minutes` | 1440 (24 h) | Participant token lifetime |
| `operator_jwt_ttl_minutes` | 480 (8 h) | Operator token lifetime |

### CORS

[`main.py`](../apps/api/src/zyrcle_api/main.py) adds CORS only when `ZYRCLE_CORS_ORIGINS` is set
(comma-separated). It allows those origins, the methods `GET POST PUT PATCH DELETE` and the headers
`Authorization` and `Content-Type`, and lets scripts read `Content-Disposition`, the file name of
an export ([ADR 0045](adr/0045-merchant-accounting-export.md)). It does not allow credentials (cookies); the API does not use
them. Production allows `https://zyrcle.deviego.xyz`. For the web app on your machine, set
`ZYRCLE_CORS_ORIGINS=http://localhost:8080` ([`apps/web/README.md`](../apps/web/README.md)). The
Expo app makes native requests and does not need CORS.

---

## 2. Authentication

There are two kinds of caller, with separate tokens. A participant token never works on an
operator route, and an operator token never works on a participant route
(`test_participant_and_operator_tokens_never_cross` in
[`test_operators.py`](../apps/api/tests/test_operators.py)).

**Header.** Every protected HTTP route reads `Authorization: Bearer <token>`. The prefix must be
exactly `Bearer ` (capital B, one space). A missing or different header gives
`401 missing bearer token`.

| Caller | Token | Lifetime | Get it from |
|---|---|---|---|
| Participant (and collector) | participant JWT, `role: resident` | 24 h | `POST /v1/auth/verify`, or `POST /v1/auth/email` from a browser ([ADR 0050](adr/0050-participants-sign-in-on-the-web-with-an-emailed-code.md)) |
| Operator, admin | operator JWT, `role: operator` | 8 h | `POST /v1/operator/login` |
| Collection center staff | center JWT, `role: center` | 8 h | `POST /v1/center/login` |
| Machines (deploy, seed, tests) | the shared operator token, `ZYRCLE_OPERATOR_TOKEN` | until rotated | deployment secret |

There is no refresh endpoint. When a token expires, sign in again. The shared client's `isFresh`
([`packages/client/src/jwt.ts`](../packages/client/src/jwt.ts)) helps the apps avoid sending a token
that is about to expire; it reads the token but never verifies it.

### Participants: Sign-In with Ethereum

Sign-In with Ethereum (SIWE, [EIP-4361](https://eips.ethereum.org/EIPS/eip-4361)) is a standard
text message that a wallet signs to prove it holds a key. Here the wallet is the phone key. There is
no password ([ADR 0006](adr/0006-expo-mobile.md), [ADR 0010](adr/0010-smart-accounts-and-recovery.md)).

```mermaid
sequenceDiagram
    autonumber
    participant App as App (phone or web)
    participant Key as Phone key
    participant API
    participant DB as Postgres
    App->>API: POST /v1/auth/nonce
    API->>DB: store a nonce that expires in 5 minutes
    API-->>App: nonce, expires_at
    App->>App: build the SIWE message with domain, address, chain id, nonce, issued at
    App->>Key: sign the message (EIP-191 personal_sign)
    Key-->>App: signature
    App->>API: POST /v1/auth/verify with message and signature
    API->>API: check domain, chain id, version 1, issued at, expiry, signature
    API->>DB: burn the nonce, it works once
    API->>DB: find the participant by key, or create one with its smart account address
    alt the key's account was moved to another phone
        API-->>App: 403 key_retired
    else
        API-->>App: token, resident_id, address, owner
    end
    App->>API: any participant route with Authorization Bearer token
    API->>DB: the token's key must still own the account
```

The message must match, byte for byte, what
[`auth.py`](../apps/api/src/zyrcle_api/auth.py) (`build_siwe`) and
[`packages/client/src/siwe.ts`](../packages/client/src/siwe.ts) (`buildSiweMessage`) produce. Lines
are joined with `\n`; lines 3 and 5 are empty. An example, with the production domain and chain:

```text
zyrcle.deviego.xyz wants you to sign in with your Ethereum account:
0x52908400098527886E0F7030069857D2E4169EE7

Sign in to Zyrcle.

URI: https://zyrcle.deviego.xyz
Version: 1
Chain ID: 20261121
Nonce: 3f9c2a7b8e1d4c6f0a5b9e2d7c4f1a8b
Issued At: 2026-11-22T15:04:05.000Z
```

The second line is the phone key's address, and the nonce is the one `POST /v1/auth/nonce` returned.

`POST /v1/auth/verify` accepts the message only if all of these hold:

- The first line's domain equals `ZYRCLE_SIWE_DOMAIN` (default `zyrcle.deviego.xyz`; `localhost` in
  [`apps/api/.env.example`](../apps/api/.env.example)).
- `Chain ID` equals `ZYRCLE_CHAIN_ID` (default `20261121`) and `Version` is `1`.
- `Issued At` carries a time zone and is no more than 2 minutes in the future and 5 minutes in the
  past. An optional `Expiration Time` must not have passed.
- The signature recovers to the address on the second line (compared in lowercase).
- The nonce exists, is unused and has not expired. It is burned in the same statement, so a second
  use of the message fails.

The `URI` line must be present, but the server does not check its value. The address is accepted
in any case (EIP-4361 asks for the checksummed form).

What the answer means:

- `owner` is the phone key, lowercase. `address` is where the participant's ZYR lives. With smart
  accounts on (`ZYRCLE_ACCOUNT_FACTORY_ADDRESS` set, plus the chain), it is the smart account's
  predicted address. Without them, `address` equals `owner`.
- A key seen for the first time creates a participant. When smart accounts are on, a participant
  from before them gets their account address on their next sign-in.

**Participant JWT claims** (HS256, signed with `ZYRCLE_JWT_SECRET`, [`auth.py`](../apps/api/src/zyrcle_api/auth.py) `issue_token`):

| Claim | Value |
|---|---|
| `sub` | the participant's id (UUID) |
| `addr` | the account address (where ZYR lives) |
| `key` | the phone key that signed in (lowercase) |
| `role` | `resident` |
| `iat`, `exp` | issued at and expiry, Unix seconds; `exp` is 24 h later by default |

**Every participant request** (`resident_dep` in [`deps.py`](../apps/api/src/zyrcle_api/deps.py)):

1. The token must decode with the secret, carry `exp` and `sub`, and have `role: resident`.
2. The participant must still exist.
3. If the token has a `key` claim, it must equal the account's current owner. Otherwise the answer
   is `401 session ended: sign in again`. Tokens from before smart accounts have no `key` and skip
   this check.

**The `key` claim and `key_retired`.** A lost-phone recovery hands the account to a new phone key
([ADR 0010](adr/0010-smart-accounts-and-recovery.md)). When it completes:

- the old phone's token fails step 3 at once (401);
- the new phone's temporary participant is folded into the account and deleted, so its token fails
  step 2 (401). The new phone signs in again and gets the old `resident_id`, balance and history;
- if the old phone ever signs in again, `POST /v1/auth/verify` answers `403 key_retired`.

### Participants on the web: emailed code

From a browser, a participant signs in or signs up with a six-digit code sent to their email
([ADR 0050](adr/0050-participants-sign-in-on-the-web-with-an-emailed-code.md)). There is no
password, and the account still belongs to a key.

- `POST /v1/auth/email/code` with `{email}` emails a code to any address and answers `202` with
  `{sent_to, expires_in_s, resend_in_s}` (`sent_to` is masked). The codes follow the operators'
  rules, with their own audience, `resident`. Without email on the server: `503 email_unavailable`.
- `POST /v1/auth/email` with `{email, code, message?, signature?}`:
  - **An account uses that email:** the code opens an *email session* on it. The answer has
    `via: "email"`.
  - **No account uses it:** `message` and `signature` must be a Sign-In with Ethereum proof (as in
    `POST /v1/auth/verify`) from a key the browser created. That key signs in, which creates the
    account, and the email becomes its verified email. The answer has `via: "key"`, and
    `created` says whether the account is new. Without the proof the answer is
    `422 signature_required` and the code is not spent.
  - Either way the answer is `{token, resident_id, address, owner, email, via, created}`. A wrong
    or expired code gives `401 code_invalid`.
  - The account's first verified email also gets a one-time welcome email with the guide's link
    ([ADR 0051](adr/0051-everyone-finds-their-part.md)).

**Email sessions.** Their token carries `via: "email"` and `em`, a keyed fingerprint of the email,
instead of `key`. Every request checks that the account's email still has that fingerprint, so a
changed email ends them (`401 session ended: sign in again`). Participant routes refuse them by
default with `403 needs_phone`; the routes open to them say so in section 3.3.

### Operators: email code

Operators sign in with a six-digit code sent to their email ([ADR 0014](adr/0014-operator-accounts.md)).
Codes go out through the email outbox and Resend, so an operator cannot sign in on a server without
email configured (`ZYRCLE_RESEND_API_KEY`, or `ZYRCLE_EMAIL_LOG_ONLY` for local development). The
shared token still works there.

```mermaid
sequenceDiagram
    autonumber
    participant Op as Operator
    participant Console as Console (web)
    participant API
    participant DB as Postgres
    participant Mail as Email worker and Resend
    Op->>Console: types their email
    Console->>API: POST /v1/operator/login/code with email
    API->>DB: store an HMAC of a new code, valid 10 minutes, older codes die
    alt the email belongs to an active operator
        API->>DB: queue the email in the outbox
        Mail->>Op: email with the code
    end
    API-->>Console: 202 sent_to, expires_in_s, resend_in_s (same answer either way)
    Op->>Console: types the code
    Console->>API: POST /v1/operator/login with email and code
    API->>DB: compare HMACs, the 5th wrong guess burns the code
    API-->>Console: token (role operator, 8 hours) and the operator
    Console->>API: any operator route with Authorization Bearer token
    API->>DB: the operator row must exist and be active
```

**Operator JWT claims** (HS256, same secret, `issue_operator_token` in
[`operator_auth.py`](../apps/api/src/zyrcle_api/operator_auth.py)): `sub` (the operator's id),
`role: operator`, `iat`, `exp` (8 h later by default).

**Every operator request** (`operator_who`): the bearer token is first compared, in constant time,
with the shared operator token. If it is not that, it must be an operator JWT whose operator row
exists and is `active`. Deactivating an operator ends their session on their next request.

**The shared operator token.** `ZYRCLE_OPERATOR_TOKEN` (24 characters at least) acts as an admin
named `token` with no operator id. Deploy scripts, the demo seed and the tests use it; people use
their own accounts. The first admin is added with it. Whatever an operator does is recorded with
their email, or `token` for the shared token (`reviewed_by`, `resolved_by`, `recorded_by`,
`confirmed_by`).

### Collection center staff: email code

A collection center's staff sign in to the portal at `/center` the same way
([ADR 0048](adr/0048-center-portal.md)): `POST /v1/center/login/code`, then `POST /v1/center/login`,
with the same limits, lifetime and same-answer rule as operators. Their codes live in
`operator_code` with `audience: center`, and the HMAC includes the audience, so an operator's code
never opens the portal or the reverse. The token's claims are `sub` (the `center_user` id),
`role: center`, `iat` and `exp`; every request checks that the account and its center are still
active. The shared operator token is refused on these routes.

### WebSocket authentication

Browsers cannot set headers on a WebSocket, so the live socket takes the participant JWT in the
query string: `/v1/sessions/{session_id}/live?token=<JWT>`. Section 4 covers the checks.

### Who may call what

| Audience | Token | Extra condition |
|---|---|---|
| Public | none | none |
| Participant | participant JWT | none |
| Collector | participant JWT | an active collector row for that participant (only checked where noted) |
| Operator | operator JWT or shared token | operator is active |
| Admin | admin operator JWT or shared token | `role: admin` |
| Collection center staff | center JWT | the account and its center are active |

---

## 3. Endpoint reference

144 endpoints when demo mode is on: 143 HTTP operations and 1 WebSocket. Without demo mode, the 5
`/v1/demo` routes are not mounted, which leaves 139. Each section opens with a table of all its
routes; the details follow. Success codes are 200 unless the table says otherwise.

The "Session", "Collection", "Bag", "Booking", "Recovery" and "Sale" objects that several routes
return are described once, after the routes that use them.

The Safe that holds ZyrcleChain's admin powers ([ADR 0040](adr/0040-keys-guardian-and-multisig.md))
has no API routes: proposals are made and executed with `zyrcle-api safe …` and signed on the web
app's `/multisig` page, which talks only to the wallet and the public RPC.

### 3.1 Health

| Method and path | Who | Returns |
|---|---|---|
| `GET /health` | public | `{"ok": true, "mqtt": <bool>}` |

It runs `select 1` on the database, so a database outage fails the request (500). `mqtt` says
whether the API's broker connection is up. The production compose health check calls it
([`deploy/compose.yml`](../deploy/compose.yml)).

### 3.2 Public

No token. These views never show an access code or anything that identifies a participant
([`public.py`](../apps/api/src/zyrcle_api/public.py)).

| Method and path | Returns | ADR |
|---|---|---|
| `GET /v1/materials` | the material list | [0005](adr/0005-device-link-mqtt.md) |
| `GET /v1/stats` | platform totals | [0011](adr/0011-hosts-and-sites.md) |
| `GET /v1/containers` | every container with its site and host | [0009](adr/0009-time-slots.md), [0011](adr/0011-hosts-and-sites.md) |
| `GET /v1/containers/{container_id}` | one container: what the app shows after a scan | [0011](adr/0011-hosts-and-sites.md) |
| `GET /v1/hosts` | every host with its sites | [0011](adr/0011-hosts-and-sites.md) |
| `GET /v1/sites` | every site with its host | [0011](adr/0011-hosts-and-sites.md) |
| `GET /v1/hosts/{host_id}/dashboard?days=` | a host's totals, each site's totals, daily series | [0011](adr/0011-hosts-and-sites.md) |
| `GET /v1/sites/{site_id}/dashboard?days=` | a site's totals, each container's state, daily series | [0011](adr/0011-hosts-and-sites.md) |
| `GET /v1/hosts/{host_id}/certificates` | a host's impact certificates | [0027](adr/0027-impact-certificates.md) |
| `GET /v1/certificates/{certificate_id}` | one certificate with its leaves, to verify it | [0027](adr/0027-impact-certificates.md) |
| `GET /v1/certificates/{certificate_id}/pdf` | the certificate as a PDF with a QR to its verification page | [0046](adr/0046-host-monthly-report-goals-and-rankings.md) |
| `GET /v1/hosts/{host_id}/progress?months=` | this month against the goals, and each site's last months | [0046](adr/0046-host-monthly-report-goals-and-rankings.md) |
| `GET /v1/merchants` | the campus merchants that take ZYR: where they are and what they sell | [0041](adr/0041-participant-timeline-impact-and-where-to-spend.md) |

**`GET /v1/materials`** returns `["cardboard", "glass", "hdpe", "metal", "paper", "pet"]`.

**`GET /v1/stats`** returns a Totals object:

| Field | Meaning |
|---|---|
| `containers` | number of containers |
| `deposits_verified` | deposits in state `verified` or `approved` |
| `kg_verified` | their weight, in kilograms (3 decimals) |
| `residents` | distinct participants with at least one such deposit |
| `payouts_confirmed`, `paid_cop` | advances confirmed on chain (count), and pesos paid in total: those advances plus what sales added on top of them (ADR 0013) |

**`GET /v1/containers`** returns a list ordered by host name, site name and container id. Each item:
`id`, `name`, `site_id`, `site_name`, `host_id`, `host_name`, `accepted_materials`, `online`,
`busy` (a deposit session is active on it), `last_seen_at`.

**`GET /v1/containers/{container_id}`** returns the same object for one container.
Errors: `404 not_found`.

**`GET /v1/hosts`** returns `[{id, name, kind, sites: [{id, name, containers}]}]`, where `kind` is
`university`, `residential`, `business` or `public` and `containers` is a count.

**`GET /v1/sites`** returns `[{id, name, host: {id, name, kind}, containers}]`.

**`GET /v1/hosts/{host_id}/dashboard`**

- Query: `days`, integer 1 to 90, default 14.
- Returns `{host, timezone, totals, sites: [{id, name, totals}], activity, payouts}`.
- Errors: `404 not_found`, FastAPI 422 for `days` out of range.

**`GET /v1/sites/{site_id}/dashboard`**

- Query: `days`, integer 1 to 90, default 14.
- Returns `{site, host, timezone, totals, containers, activity, payouts}`.
- Each container carries the public container fields plus `fill_pct` (0 to 100, from the latest
  closed lid, a deposit's or a collection's, or `null`; [ADR 0042](adr/0042-collector-fill-alerts-and-earnings.md)),
  `weight_kg` (the scale's reading after that lid closed), `deposits_verified`,
  `kg_verified`, `paid_cop` and `last_deposit_at`.
- Errors: `404 not_found`, FastAPI 422 for `days` out of range.

The daily series cover the last `days` local days, today included, in `ZYRCLE_TIMEZONE`:
`activity: [{day, kg: {<material>: <kg>}}]` (credited deposits by declared material) and
`payouts: [{day, cop}]` (confirmed advances).

**`GET /v1/merchants`** returns the active merchants that belong to a host, ordered by host, site
and name: `{name, host: {id, name}, site: {id, name} or null, place, hours, offer}`. `place`, `hours`
and `offer` are free text the operator wrote, or null. It never shows the tax id or the account
address ([ADR 0041](adr/0041-participant-timeline-impact-and-where-to-spend.md)).

#### Removed aliases

[ADR 0011](adr/0011-hosts-and-sites.md) renamed *residence* to *site* and added hosts. The old names
stayed as aliases while installed apps read them, and were removed on 2026-11-27 (M23), once no
installed app did. A client that still calls them gets these answers:

| Old | Now | Use instead |
|---|---|---|
| `GET /v1/residences` | 404 | `GET /v1/sites` |
| `GET /v1/residences/{id}/dashboard` | 404 | `GET /v1/sites/{id}/dashboard` |
| field `residence_id` on containers | not sent | `site_id` |
| field `residence_name` on containers, bookings and slots | not sent | `site_name` |
| field `residence` on the site dashboard | not sent | `site` |

Site ids are the old residence ids, so ids handed out earlier still work. Operator routes were
renamed outright in ADR 0011, because only Zyrcle's own tools call them.


#### Requests for a part (public)

[ADR 0052](adr/0052-asking-for-a-part.md). The forms for institutions and collection centers, and what every request form needs.

| Method and path | Body | Returns |
|---|---|---|
| `GET /v1/requests/options` | | `{bank, hosts: [{id, name, sites: [{id, name}]}]}`: whether the server takes bank accounts, and where someone can collect or sell |
| `POST /v1/requests` | `{kind: host or center, name, email, phone, org_name, host_kind?, campuses?, tax_id?, address?, payout_mode?, note?, bank?}`: `host_kind` is required for an institution; `bank` (as in the bank account routes) is required for an institution paid by `transfer` when the server takes accounts, and refused when it does not | 201, `{id, kind, status, note, created_at, reviewed_at}`. The contact gets a confirmation email, and every admin a notice (at most one an hour). 409 `request_pending` if that email already has a pending request of that kind; 422 `invalid_email`, `bank_needed`, `bank_not_taken` or a missing field. Limited like the emailed codes |

#### Impact certificates (public)

[ADR 0027](adr/0027-impact-certificates.md), [`impact_routes.py`](../apps/api/src/zyrcle_api/impact_routes.py).

| Method and path | Returns |
|---|---|
| `GET /v1/hosts/{host_id}/certificates` | The host's certificates, newest month first: host, site, period, totals, `by_material`, `merkle_root`, `status`, `anchor_tx`, `ipfs_cid` and `ipfs_url` (the permanent public copy on IPFS and where to read it; null until pinned or when Pinata is off) |
| `GET /v1/certificates/{id}` | One certificate plus `leaves: [{deposit_id, material, grams}]`, from which anyone recomputes `merkle_root` (`packages/client/src/certificate.ts` does it in the browser). 404 if unknown |
| `GET /v1/certificates/{id}/pdf` | `application/pdf`, `Content-Disposition: inline; filename="zyrcle-certificado-<host>-<period>.pdf"`: one A4 page with the figures, the table by material, how they were counted, and how to verify them, with a QR to `ZYRCLE_PUBLIC_WEB_URL/certificates/<id>` ([ADR 0046](adr/0046-host-monthly-report-goals-and-rankings.md)). The same PDF the monthly report emails. 404 if unknown |

**`GET /v1/hosts/{host_id}/progress?months=6`** ([ADR 0046](adr/0046-host-monthly-report-goals-and-rankings.md),
[`report_routes.py`](../apps/api/src/zyrcle_api/report_routes.py)) returns `{host, timezone, period,
goal_kg, kg, participants, progress_pct, months, sites}`. `period` is this month (local, still
running); `kg` counts credited deposits made in it, `participants` the distinct people (once per
person across sites), `progress_pct` is `kg` against `goal_kg` (null without a goal), and `months`
the last 1 to 12 months (`months`, default 6), oldest first, each `{period, kg, participants}`.
`sites` has the same per site plus `id`, `name` and `kg_per_participant`, ordered by `kg`. 404 for
an unknown host.

### 3.3 Participant

All routes need a participant JWT, except the sign-in routes. Routes marked **email** also accept an
email session (section 2); the others answer it `403 needs_phone`, because they need the account's
key.

| Method and path | Success | What it does | ADR |
|---|---|---|---|
| `POST /v1/auth/nonce` | 200 | a single-use sign-in nonce (public) | [0010](adr/0010-smart-accounts-and-recovery.md) |
| `POST /v1/auth/verify` | 200 | SIWE sign-in, returns the JWT (public) | [0010](adr/0010-smart-accounts-and-recovery.md) |
| `POST /v1/auth/email/code` | 202 | email a sign-in code to any address (public) | [0050](adr/0050-participants-sign-in-on-the-web-with-an-emailed-code.md) |
| `POST /v1/auth/email` | 200 | sign in or sign up with that code (public) | [0050](adr/0050-participants-sign-in-on-the-web-with-an-emailed-code.md) |
| `POST /v1/sessions` | 201 | open a container to deposit (**email**) | [0005](adr/0005-device-link-mqtt.md), [0009](adr/0009-time-slots.md) |
| `GET /v1/sessions/{session_id}` | 200 | one of your sessions (**email**) | [0005](adr/0005-device-link-mqtt.md) |
| `POST /v1/sessions/{session_id}/finish` | 200 | "done": close the lid (**email**) | [0005](adr/0005-device-link-mqtt.md) |
| `WS /v1/sessions/{session_id}/live` | | live readings and states (section 4) (**email**) | [0005](adr/0005-device-link-mqtt.md) |
| `GET /v1/me` | 200 | your account, balance, payouts, history with each deposit's steps (**email**) | [0003](adr/0003-advance-and-settlement.md), [0010](adr/0010-smart-accounts-and-recovery.md), [0013](adr/0013-sale-and-settlement.md), [0041](adr/0041-participant-timeline-impact-and-where-to-spend.md) |
| `GET /v1/me/impact` | 200 | your verified and sold kilograms and the CO2e avoided, per material and month (**email**) | [0027](adr/0027-impact-certificates.md), [0041](adr/0041-participant-timeline-impact-and-where-to-spend.md) |
| `PUT /v1/me/push-token` | 204 | where to send your push notifications | [0008](adr/0008-push-notifications.md) |
| `GET /v1/containers/{container_id}/slots?day=` | 200 | one day of a container's hours (**email**) | [0009](adr/0009-time-slots.md) |
| `GET /v1/bookings` | 200 | your upcoming bookings (**email**) | [0009](adr/0009-time-slots.md) |
| `POST /v1/bookings` | 201 | book an hour (**email**) | [0009](adr/0009-time-slots.md) |
| `DELETE /v1/bookings/{booking_id}` | 200 | cancel a booking (**email**) | [0009](adr/0009-time-slots.md) |
| `GET /v1/me/account` | 200 | recovery email and recoveries you are part of (**email**) | [0010](adr/0010-smart-accounts-and-recovery.md) |
| `POST /v1/me/email` | 202 | email a code to confirm a recovery email | [0010](adr/0010-smart-accounts-and-recovery.md) |
| `POST /v1/me/email/verify` | 200 | confirm the recovery email with the code | [0010](adr/0010-smart-accounts-and-recovery.md) |
| `POST /v1/recovery/code` | 202 | email a code to recover an older account | [0010](adr/0010-smart-accounts-and-recovery.md) |
| `POST /v1/recovery` | 201 | start moving that account to this phone | [0010](adr/0010-smart-accounts-and-recovery.md) |
| `DELETE /v1/recovery/{recovery_id}` | 200 | cancel a recovery (either side) | [0010](adr/0010-smart-accounts-and-recovery.md) |
| `POST /v1/me/consent` | 200 | accept the data-processing policy in force (**email**) | [0028](adr/0028-pilot-readiness.md) |
| `GET /v1/payments/{payment_id}` | 200 | a merchant's charge, after scanning its QR | [0029](adr/0029-closed-loop-payments.md) |
| `POST /v1/payments/{payment_id}/intent` | 200 | the typed data to sign to pay it, or part of it | [0029](adr/0029-closed-loop-payments.md), [0052](adr/0052-asking-for-a-part.md) |
| `POST /v1/payments/{payment_id}/pay` | 200 | pay it with that signature | [0029](adr/0029-closed-loop-payments.md), [0052](adr/0052-asking-for-a-part.md) |
| `GET /v1/merchant` | 200 | merchants only: name, charges, redemptions | [0029](adr/0029-closed-loop-payments.md) |
| `POST /v1/merchant/charges` | 201 | merchants only: charge with a QR | [0029](adr/0029-closed-loop-payments.md) |
| `POST /v1/merchant/redemptions` | 201 | merchants only: start turning ZYR into pesos | [0029](adr/0029-closed-loop-payments.md) |
| `POST /v1/merchant/redemptions/{redemption_id}/sign` | 200 | merchants only: sign that redemption | [0029](adr/0029-closed-loop-payments.md) |
| `GET /v1/merchant/export` | 200 | merchants only: charges and redemptions for the bookkeeping, CSV or Excel | [0045](adr/0045-merchant-accounting-export.md) |
| `GET /v1/merchant/bank` | 200 | merchants only: the account Zyrcle pays them at, last four digits | [0052](adr/0052-asking-for-a-part.md) |
| `PUT /v1/merchant/bank` | 200 | merchants only: change that account | [0052](adr/0052-asking-for-a-part.md) |
| `GET /v1/me/requests` | 200 | your requests for a part and their answers | [0052](adr/0052-asking-for-a-part.md) |
| `POST /v1/me/requests` | 201 | ask to collect or to sell | [0052](adr/0052-asking-for-a-part.md) |

#### Sign-in

**`POST /v1/auth/nonce`** takes no body and returns `{nonce, expires_at}`. The nonce is 32 hex
characters and lasts 5 minutes.

**`POST /v1/auth/verify`**

- Body: `message` (string, up to 2000 characters), `signature` (hex string, up to 200).
- Returns `{token, resident_id, address, owner}`.
- Errors: 401 with the reason as a plain string; `403 key_retired`.

Section 2 has the message format and the checks.

#### Deposit sessions

A *session* is one participant using one container once. Its life is the state machine in
[`domain/session_machine.py`](../apps/api/src/zyrcle_api/domain/session_machine.py) (also
[architecture.md](architecture.md), section 5, and [flows.md](flows.md)).

**`POST /v1/sessions`** opens a container.

- Body: `qr` (string, up to 200: the container QR), `material` (one of the materials).
- Returns `201` and a Session in state `authorized`. After the commit the API sends `unlock` to the
  container. The session moves to `open` when the container reports the lid opened.
- The deposit uses your booking for this hour if you have one. Otherwise it takes a walk-in spot if
  the hour has room ([ADR 0009](adr/0009-time-slots.md)).

Errors, in the order they are checked:

| Status and code | `detail` |
|---|---|
| `422 invalid` | `not a Zyrcle container code` |
| `409 recovery_pending` | this phone is waiting for an older account |
| `403 consent_required` | `accept the data-processing policy before depositing` (only with `ZYRCLE_REQUIRE_CONSENT` on) |
| `404 not_found` | `unknown container` |
| `409 conflict` | `container is offline` |
| `403 forbidden` | `access code is invalid or expired; scan the container again` |
| `422 invalid` | `this container does not accept <material>` |
| `409 conflict` | `this container is being emptied; try again in a few minutes` |
| `409 conflict` | `you already have an open session` |
| `409 closed` | the site's hours |
| `409 slot_full` | every spot of this hour is booked |
| `409 conflict` | `container is busy with another resident` (another session holds it) |
| `503 unavailable` | `could not reach the container; it will expire shortly` |

After a 503 the session exists but the container never got the command. It stays `authorized`
until the unlock timeout (15 s) expires it, and until then a new attempt gets
`you already have an open session`.

**`GET /v1/sessions/{session_id}`** returns the Session. Someone else's session answers
`404 not_found`.

**`POST /v1/sessions/{session_id}/finish`** is the "done" button.

- It moves the session from `open` or `depositing` to `closing`, records `close_reason:
  resident_finished`, and then sends `lock` to the container.
- Returns the Session.
- Errors: `404 not_found` (unknown session, or someone else's: the API does not say which); `409 conflict` in any other state,
  including a second call (section 5).

**Session object** (`session_view` in [`sessions.py`](../apps/api/src/zyrcle_api/sessions.py)):

| Field | Type | Meaning |
|---|---|---|
| `id` | UUID | |
| `container_id` | string | |
| `state` | string | see below |
| `declared_material` | string | what the participant said they would deposit |
| `tare_g` | int or null | the scale when the lid opened. Live reading minus `tare_g` = grams so far |
| `deposited_g` | int or null | the verified weight, set when the measurement arrives |
| `score` | number or null | verification confidence, 0 to 1 |
| `reasons` | string[] | why the score dropped |
| `close_reason` | string or null | `resident_finished`, `idle`, or null |
| `created_at`, `updated_at` | timestamp | |

| State | Meaning | Final? |
|---|---|---|
| `authorized` | unlock sent, lid not open yet | no |
| `open` | lid open, nothing deposited yet | no |
| `depositing` | the weight moved | no |
| `closing` | lid closing, waiting for the measurement | no |
| `verified` | measured and credited; the advance is queued | yes |
| `review` | measured but suspicious; waits for an operator | no (an operator decides) |
| `approved` | an operator approved it; credited | yes |
| `rejected` | an operator rejected it | yes |
| `empty` | nothing was deposited | yes |
| `expired` | the lid never opened | yes |
| `failed` | no measurement arrived | yes |

#### Profile

**`GET /v1/me`** returns:

| Field | Meaning |
|---|---|
| `resident_id`, `address`, `owner`, `email` | as in sign-in; `email` is the verified recovery email or null |
| `collector` | your collector name if an operator named you an active collector, else null ([ADR 0012](adr/0012-collection-and-bags.md)) |
| `balance_cop` | your on-chain ZYR balance shown as pesos (a decimal), or null if the chain is not configured or does not answer |
| `payouts` | your last 50 payouts: `{session_id, kind, amount_cop, status, tx_hash, created_at}`. `kind` is `advance`; `status` is `pending`, `submitting`, `confirmed`, `deferred` or `failed` |
| `sessions` | your last 20 deposits: a Session plus `container_name`, `payout` (`{amount_cop, status, tx_hash}` or null), `settled_cop` (what the sales of its bags paid on top of the advance, summed over every line, or null; [ADR 0013](adr/0013-sale-and-settlement.md)) and `steps` |
| `sessions[].steps` | empty for deposits never measured; otherwise six steps in order, `deposited`, `verified`, `advance`, `collected`, `sold`, `paid`, each `{key, status, at, amount_cop, share_cop, tx_hash, note}`. `status` is `done`, `pending`, `failed` or `skipped`. `amount_cop` is the advance, or for `paid` what came on top of it; `share_cop` is the deposit's whole share; `note` is the buyer (`sold`), the review note (rejected `verified`), or `approved_after_review`, `deferred`, `covered_by_advance` ([ADR 0041](adr/0041-participant-timeline-impact-and-where-to-spend.md)) |

**`GET /v1/me/impact`** returns `{factors_version, deposits, totals, materials, months}`. `totals` is
`{verified_g, sold_g, co2e_g}` over all time; `materials` adds `material` to the same figures;
`months` holds the last 12 months, oldest first, each with `month` (`YYYY-MM`, deployment time zone).
Verified grams count by the month of the deposit; sold grams and CO2e by the month the first sale
line holding the deposit settled. CO2e uses the certificates' factors and is computed only on sold
grams ([ADR 0027](adr/0027-impact-certificates.md), [ADR 0041](adr/0041-participant-timeline-impact-and-where-to-spend.md)).
It is a view, not a claim: nothing is written to `impact_claim`.

**`PUT /v1/me/push-token`**

- Body: `token` matching `^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,}\]$` (up to 200 characters),
  `platform` (`ios` or `android`).
- Returns `204` with no body.
- The app calls it on every start. A token another participant registered moves to you. A disabled
  token is enabled again ([ADR 0008](adr/0008-push-notifications.md)).

#### Bookings (turns)

Slots are whole local hours. A site is open over `[opens_hour, closes_hour)`. Each container takes
`slot_capacity` participants per hour ([`bookings.py`](../apps/api/src/zyrcle_api/bookings.py)).

**`GET /v1/containers/{container_id}/slots`**

- Query: `day` (`YYYY-MM-DD`, optional, defaults to today in the deployment's time zone).
- Returns `{container_id, container_name, site_name, timezone,
  opens_hour, closes_hour, capacity, days, day, slots}`. `days` lists the 7 bookable days, today
  first.
- Each slot: `{starts_at, ends_at, hour, taken, capacity, mine, state, available}`. `state` is
  `past`, `now` or `future`. `available` is true when the hour has not ended, has room, and is not
  already yours.
- Errors: `404 not_found`; `422 invalid` when `day` is outside the 7 bookable days; FastAPI 422 for
  a malformed date.

**`GET /v1/bookings`** returns your booked hours that have not ended, soonest first. Walk-ins are
left out.

**`POST /v1/bookings`**

- Body: `container_id` (string, up to 64), `starts_at` (ISO-8601 with an offset, on a local hour).
- Returns `201` and a Booking.
- Errors: FastAPI 422 for a time without an offset; `409 recovery_pending`; `404 not_found`;
  `422 invalid` (`a slot starts on the hour`, `that hour is over`, `bookings open up to 7 days
  ahead`); `409 closed`; `409 already_booked`; `409 too_many_bookings`; `409 slot_full`.

**`DELETE /v1/bookings/{booking_id}`**

- Returns the Booking with `state: cancelled`.
- Errors: `404 not_found`; `403 forbidden` (`this spot was already used`: a walk-in, or a booking a
  deposit already used); `409 conflict` (`that hour is over`).

**Booking object** (`booking_view`): `id`, `container_id`, `container_name`, `site_name`,
`starts_at`, `ends_at`, `day`, `hour`, `state` (`upcoming`, `now`,
`used`, `missed` or `cancelled`), `walk_in`.

#### Recovery email and lost-phone recovery

A participant confirms an email while they still have their phone. On a new phone, that email
proves who they are. After 48 hours the account obeys the new phone's key, unless someone cancels
([ADR 0010](adr/0010-smart-accounts-and-recovery.md), [flows.md](flows.md)). The email routes need
email configured. The recovery routes also need smart accounts (`recovery_enabled` in
[`config.py`](../apps/api/src/zyrcle_api/config.py)). Otherwise they answer
`503 recovery_unavailable`.

**`GET /v1/me/account`** returns:

| Field | Meaning |
|---|---|
| `address`, `owner`, `email`, `email_verified_at` | the account and its recovery email |
| `email_available`, `recovery_available` | what this server has configured |
| `can_recover` | this phone may recover an older account: recovery is on, the phone has no deposits, bookings or email, and is not already waiting |
| `incoming` | a live recovery moving this account to another phone, or null |
| `outgoing` | this phone's own request, live or ended in the last 3 days, or null |
| `recovered_at` | set during the day after this account arrived on this phone |

**`POST /v1/me/email`**

- Body: `email` (up to 254).
- Returns `202` and `{sent_to, expires_in_s, resend_in_s}`. `sent_to` is masked (`d•••@gmail.com`);
  `expires_in_s` is 600 and `resend_in_s` is 60.
- Errors: `503 recovery_unavailable`, `422 invalid_email`, `429 too_soon`, `429 too_many_codes`.

**`POST /v1/me/email/verify`**

- Body: `email`, `code` (6 to 12 characters).
- Returns `{email, email_verified_at}`.
- The account's first verified email also gets a one-time welcome email with the guide's link
  ([ADR 0051](adr/0051-everyone-finds-their-part.md)).
- Errors: `503 recovery_unavailable`, `422 invalid_email`, `422 code_invalid`, `409 email_taken`.

**`POST /v1/recovery/code`**

- Body: `email`.
- Returns `202` and the same `{sent_to, expires_in_s, resend_in_s}`, whether or not an account uses
  that email. A code is emailed only if another participant verified that address.
- Errors: `503 recovery_unavailable`, `422 invalid_email`, `429 too_soon`, `429 too_many_codes`.

**`POST /v1/recovery`**

- Body: `email`, `code`.
- Returns `201` and a Recovery: a new one is in status `starting`, ready 48 hours later.
- The current owner gets a push notification and an email and can cancel. A newer verified request
  replaces a pending one for the same account (that one ends with `cancelled_by: replaced`).
- While the recovery is live, this phone gets `409 recovery_pending` on deposits and bookings.
- Errors: `422 invalid_email`, `422 code_invalid`, `409 phone_in_use`, `409 recovery_in_progress`,
  `503 recovery_unavailable`.

**`DELETE /v1/recovery/{recovery_id}`**

- Either side may call it: the account's owner ("no fui yo") or the phone that asked.
- Returns the Recovery in status `cancelling`; a worker then cancels it on chain.
- Errors: `404 not_found` (not a party to it), `409 conflict` (`the recovery is already <status>`).

**Recovery object** (`recovery_view`): `id`, `status` (`starting`, `waiting`, `cancelling`, `done`,
`cancelled` or `failed`), `ready_at`, `ready_label` (the date in Spanish, for display),
`cancelled_by` (`owner`, `new_phone`, `chain`, `replaced` or null), `created_at`.

#### Consent (Ley 1581)

[ADR 0028](adr/0028-pilot-readiness.md). `GET /v1/me` also returns `privacy_version` (accepted, or
null) and `privacy_current` (in force).

| Method and path | Body | Returns |
|---|---|---|
| `POST /v1/me/consent` | `{version}` | `{privacy_version}`. 409 if `version` is not the policy in force |

With `require_consent` on, `POST /v1/sessions` answers 403 `consent_required` until the participant
accepts the policy in force.

#### Paying a campus merchant

[ADR 0029](adr/0029-closed-loop-payments.md), [`payment_routes.py`](../apps/api/src/zyrcle_api/payment_routes.py).
The phone signs an EIP-712 `Execute` for its own smart account; the backend relays it.

| Method and path | Body | Returns |
|---|---|---|
| `GET /v1/payments/{id}` | | The charge: merchant, `amount_cop` (what is paid in ZYR), `total_cop` (its price), `rest_cop` (what is paid to the merchant outside Zyrcle), `concept`, `status` (`open`, `paying`, `paid`, `failed`, `expired`), `qr`, `tx_hash` |
| `POST /v1/payments/{id}/intent` | `{amount_cop?}`: pay only this much in ZYR, 1 to the charge's price | The typed data to sign: domain `Zyrcle Account` v1 with the payer's account as verifying contract, one call sending the amount (the whole charge, or `amount_cop`) to the merchant, `nonce`, `deadline` (10 min). Numbers as strings. 409 if the charge is not open or the balance is short; 422 for a merchant's own charge or an amount above the price |
| `POST /v1/payments/{id}/pay` | `{signature, deadline, nonce, amount_cop?}`: the same `amount_cop` as the intent | The charge, now `paying`. With a part, `amount_cop` becomes that part and `total_cop` keeps the price. 403 if the signature is not from the payer's key (or was for another amount); 409 if another payment of theirs is in flight |

**Paying part in ZYR** ([ADR 0052](adr/0052-asking-for-a-part.md)). When the balance does not cover the price, the payer pays what
it covers and the rest to the merchant in cash or by Nequi; Zyrcle never handles that part. The
merchant's notice says what is left (`Faltan N pesos por fuera de Zyrcle`).

`GET /v1/me` also returns `merchant` (business name or null).

#### Asking for a part (participants)

[ADR 0052](adr/0052-asking-for-a-part.md). Needs the phone's key (an email session answers `403 needs_phone`): the part is given to
this account.

| Method and path | Body | Returns |
|---|---|---|
| `GET /v1/me/requests` | | Your last 10 requests, newest first: `{id, kind, status, note, created_at, reviewed_at}`; `note` says why one was rejected |
| `POST /v1/me/requests` | `{kind: collector or merchant, name, phone, host_id?, store_name?, nit?, site_id?, place?, hours?, offer?, bank?}`: a store needs `store_name`, `nit` and `host_id`, and `bank` when the server takes accounts | 201, the request, `pending`. Every admin gets a notice. 409 `has_part` or `request_pending`; 404 unknown host; 422 a site of another host, a missing field, `bank_needed` or `bank_not_taken` |

#### Merchants (participants with the role)

A participant JWT whose participant an operator named a merchant (`POST /v1/operator/merchants`).
The first three answer `403 forbidden` to anyone else, an inactive merchant included (the export
does not); signing works
only on your own redemption (404 otherwise), and a second signature returns it unchanged.

| Method and path | Body | Returns |
|---|---|---|
| `GET /v1/merchant` | | `{name, charges, redemptions}`: the last 20 charges and the last 20 redemptions (not `signing`), newest first. 403 for non-merchants |
| `POST /v1/merchant/charges` | `{amount_cop, concept?}`: 1 to 1,000,000 pesos, a concept up to 120 characters | 201, the charge with its QR `zyrcle://p/<id>`, valid 10 minutes |
| `POST /v1/merchant/redemptions` | `{amount_cop}`: 1 to 100,000,000 | 201, `{id, typed_data}`: an `Execute` that sends that ZYR to the Treasury's `redeem(ref)` |
| `POST /v1/merchant/redemptions/{id}/sign` | `{signature, deadline, nonce}` | The redemption, `requested`; the relay worker puts it on chain (`pending`). 403 if the signature is not from this phone's key |
| `GET /v1/merchant/bank` | | `{bank, account_type, holder_name, holder_id_type, last4, updated_at, updated_by}` or null; never the number |
| `PUT /v1/merchant/bank` | `{bank, account_type, number, holder_name, holder_id_type, holder_id}` (below) | That view. `503 unavailable` without the server's bank key |
| `GET /v1/merchant/export?start=&end=&format=` | | A file, `csv` (the default) or `xlsx`, with `Content-Disposition: attachment; filename="zyrcle-<merchant>-<start>-a-<end>.<format>"`: one row per paid charge (dated when paid) and per redemption whose ZYR left the account (`pending`, `settled`, `refunded`; dated when requested), with date, type, status, pesos, concept, reference, transaction, transfer date, bank reference, closing transaction, name and NIT. `start` and `end` are local days (`ZYRCLE_TIMEZONE`), both included, at most 366 days apart. Excel adds a header and totals; CSV is UTF-8 with a byte order mark. Text that starts like a formula is never one ([ADR 0045](adr/0045-merchant-accounting-export.md)). 403 for non-merchants; an inactive merchant still gets theirs. 422 for a backwards or too long range |

### 3.4 Collector

A collector is a participant with an active collector row, named by an operator
(`POST /v1/operator/collectors`). They use their participant JWT. A *collection* is one collector
emptying one container. The container's own scale weighs every bag: the collector scans a bag,
takes that material out, and taps "done"; the bag gets the difference between two signed readings
([ADR 0012](adr/0012-collection-and-bags.md), [`collection.py`](../apps/api/src/zyrcle_api/collection.py)).

| Method and path | Success | What it does | ADR |
|---|---|---|---|
| `GET /v1/collector` | 200 | your name, collection in progress, bags and containers fullest first | [0012](adr/0012-collection-and-bags.md), [0042](adr/0042-collector-fill-alerts-and-earnings.md) |
| `GET /v1/collector/earnings` | 200 | what each of your collections paid, per month | [0042](adr/0042-collector-fill-alerts-and-earnings.md) |
| `POST /v1/collections` | 201 | open a container to empty it | [0012](adr/0012-collection-and-bags.md) |
| `GET /v1/collections/{collection_id}` | 200 | one of your collections | [0012](adr/0012-collection-and-bags.md) |
| `POST /v1/collections/{collection_id}/fills` | 201 | start filling a bag, or taking out residue | [0012](adr/0012-collection-and-bags.md), [0013](adr/0013-sale-and-settlement.md) |
| `POST /v1/collections/{collection_id}/fills/{fill_id}/done` | 200 | that bag is done: weigh it | [0012](adr/0012-collection-and-bags.md) |
| `POST /v1/collections/{collection_id}/finish` | 200 | close the lid | [0012](adr/0012-collection-and-bags.md) |
| `POST /v1/bags/{code}/seal` | 200 | seal a bag for delivery | [0012](adr/0012-collection-and-bags.md) |

The collector check happens on `GET /v1/collector` and `POST /v1/collections`. The other routes
check that the collection or bag is yours, so a collector deactivated during a collection can still
finish it.

**`GET /v1/collector`**

- Returns `{name, current, bags, containers}`: `current` is your collection still in progress (a
  Collection) or null; `bags` are your `open` and `sealed` bags; `containers` are your host's
  containers (every host's if you have none), each `{id, name, site: {id, name}, accepted_materials,
  fill_pct, last_emptied_at, deposits_since}`, fullest first (unknown last), then the longest since
  emptied ([ADR 0042](adr/0042-collector-fill-alerts-and-earnings.md)).
- Errors: `403 forbidden` (`not a collector`).

**`GET /v1/collector/earnings`**

- Returns `{collections, months, total_cop}`. `collections` are your closed collections of the last
  6 months, newest first: `{id, container_name, closed_at, grams, earned_cop, pending_g, month}`.
  `grams` went into bags; `earned_cop` is your settlement share of those bags, split among the
  collections that filled each bag by grams, so the collections add up to what the settlement report
  paid you; `pending_g` is still waiting for a sale. `months` has the last 6 months, oldest first:
  `{month, collections, grams, earned_cop}` ([ADR 0042](adr/0042-collector-fill-alerts-and-earnings.md)).
- Errors: `403 forbidden` (`not a collector`).

**`POST /v1/collections`**

- Body: `qr` (the container QR, up to 200).
- Returns `201` and a Collection in state `authorized`; the API then sends `unlock`.
- Errors: `422 invalid` (bad QR); `403 forbidden` (`only collectors can empty containers`);
  `404 not_found`; `409 conflict` (`container is offline`); `403 forbidden` (bad access code);
  `409 conflict` (`someone is depositing in this container; try again in a minute`, `you already
  have a collection open`, `this container is already being emptied`); `503 unavailable`.

**`GET /v1/collections/{collection_id}`** returns the Collection. Someone else's answers
`404 not_found`.

**`POST /v1/collections/{collection_id}/fills`**

- Body: `bag` (the bag's QR or code, up to 200), or `null` to take out residue (material that goes
  in no bag, such as a stone in the PET bin).
- The fill starts at the scale's latest reading.
- Returns `201` and the Collection.

Errors:

| Status and code | `detail` |
|---|---|
| `404 not_found` | `unknown collection` (also when it is not yours) |
| `409 conflict` | `the container is not open` |
| `409 conflict` | `waiting for the container's scale; try again in a second` |
| `409 conflict` | `finish the bag in progress first` |
| `422 invalid` | `that is not a Zyrcle bag code` |
| `404 not_found` | `unknown bag` |
| `409 conflict` | `this bag is already sealed` |
| `403 forbidden` | `this bag belongs to another collector` |
| `422 invalid` | `this container holds no <material>` |
| `409 conflict` | `the <material> of this container already went into bag <code>` (one bag per material per collection) |

**`POST /v1/collections/{collection_id}/fills/{fill_id}/done`**

- Ends the fill at the scale's latest reading and adds the grams to the bag. A difference below
  10 g counts as empty (an amendment to [ADR 0012](adr/0012-collection-and-bags.md)).
- Returns the Collection. A second call returns it unchanged.
- Errors: `404 not_found` (`unknown bag in this collection`), `409 conflict` (`the container is not
  open`).

**`POST /v1/collections/{collection_id}/finish`**

- Ends any open fill, moves the collection to `closing` and sends `lock`.
- The container's final measurement closes it (`closed`), links the deposits made since the
  previous collection, and checks the mass balances. A breach opens an incident.
- Returns the Collection.
- Errors: `404 not_found`, `409 conflict` (`the container is not open`).

**`POST /v1/bags/{code}/seal`**

- `code` is the bag code, or its QR URL-encoded.
- Returns the Bag with `status: sealed`. Sealing a sealed bag returns it unchanged.
- Errors: `422 invalid` (bad code); `404 not_found` (unknown, or not your bag); `409 conflict`
  (`this bag was already sold`, `this bag is still being filled`, `this bag is empty`).

**Collection object** (`_view` in [`collection.py`](../apps/api/src/zyrcle_api/collection.py)):

| Field | Meaning |
|---|---|
| `id`, `container_id`, `container_name`, `accepted_materials` | |
| `state` | `authorized`, `open`, `closing`, `closed`, `expired` or `failed` |
| `tare_g` | the scale when the lid opened |
| `weight_g` | the scale's latest reading |
| `final_g` | the scale after the lid closed |
| `expected_g` | what the container should have weighed when it opened |
| `removed_g` | `tare_g - final_g`, once closed |
| `fills` | `[{id, bag_code, material, residue, start_g, end_g, grams, done}]` |
| `open_fill_id` | the fill in progress, or null |
| `created_at`, `closed_at` | |

**Bag object** (`bag_view`): `id`, `code`, `qr`, `material`, `status` (`open`, `sealed`, `sold` or
`settled`), `grams`, `created_at`, `sealed_at`.

### 3.5 Operator

Every route here needs an operator JWT or the shared token, except the two login routes. All of
them are under `/v1/operator`.

| Method and path | Success | What it does | ADR |
|---|---|---|---|
| `POST /v1/operator/login/code` | 202 | email a sign-in code (public) | [0014](adr/0014-operator-accounts.md) |
| `POST /v1/operator/login` | 200 | sign in with the code (public) | [0014](adr/0014-operator-accounts.md) |
| `GET /v1/operator/me` | 200 | who you are | [0014](adr/0014-operator-accounts.md) |
| `POST /v1/operator/hosts` | 201 | create a host | [0011](adr/0011-hosts-and-sites.md) |
| `GET /v1/operator/hosts` | 200 | hosts with payout addresses | [0013](adr/0013-sale-and-settlement.md) |
| `PATCH /v1/operator/hosts/{host_id}` | 200 | set how a host is paid: by transfer, or at an address | [0013](adr/0013-sale-and-settlement.md), [0052](adr/0052-asking-for-a-part.md) |
| `POST /v1/operator/sites` | 201 | create a site | [0011](adr/0011-hosts-and-sites.md), [0009](adr/0009-time-slots.md) |
| `GET /v1/operator/sites` | 200 | sites with schedules and host names | [0011](adr/0011-hosts-and-sites.md) |
| `PUT /v1/operator/sites/{site_id}/schedule` | 200 | set hours and capacity | [0009](adr/0009-time-slots.md) |
| `POST /v1/operator/devices` | 201 | register a container's public key | [0005](adr/0005-device-link-mqtt.md) |
| `POST /v1/operator/containers` | 201 | create a container on a site | [0005](adr/0005-device-link-mqtt.md), [0011](adr/0011-hosts-and-sites.md) |
| `GET /v1/operator/review` | 200 | deposits waiting for review | [0003](adr/0003-advance-and-settlement.md) |
| `POST /v1/operator/sessions/{session_id}/review` | 200 | approve or reject a deposit | [0003](adr/0003-advance-and-settlement.md) |
| `PUT /v1/operator/prices/{material}` | 200 | set a material's reference price | [0003](adr/0003-advance-and-settlement.md), [0023](adr/0023-testnet-economics.md) |
| `GET /v1/operator/prices` | 200 | every material's price | [0003](adr/0003-advance-and-settlement.md) |
| `GET /v1/operator/treasury` | 200 | the Treasury contract's balances | [0007](adr/0007-on-chain-treasury.md) |
| `POST /v1/operator/collectors` | 201 | name (or rename, or deactivate) a collector | [0012](adr/0012-collection-and-bags.md) |
| `GET /v1/operator/collectors` | 200 | every collector | [0012](adr/0012-collection-and-bags.md) |
| `POST /v1/operator/bags` | 201 | create a batch of bags to print | [0012](adr/0012-collection-and-bags.md) |
| `GET /v1/operator/bags` | 200 | bags, newest first | [0012](adr/0012-collection-and-bags.md) |
| `GET /v1/operator/collections` | 200 | collections, newest first | [0012](adr/0012-collection-and-bags.md) |
| `GET /v1/operator/incidents` | 200 | mass-balance incidents | [0012](adr/0012-collection-and-bags.md), [0013](adr/0013-sale-and-settlement.md) |
| `POST /v1/operator/incidents/{incident_id}/resolve` | 200 | resolve an incident with a note | [0012](adr/0012-collection-and-bags.md) |
| `GET /v1/operator/containers/balance` | 200 | each container's last collection and open incidents | [0012](adr/0012-collection-and-bags.md) |
| `POST /v1/operator/sales` | 201 | record a buyer's ticket | [0013](adr/0013-sale-and-settlement.md) |
| `POST /v1/operator/sales/{sale_id}/confirm` | 200 | the money reached the bank | [0013](adr/0013-sale-and-settlement.md) |
| `GET /v1/operator/sales` | 200 | the last 100 sales | [0013](adr/0013-sale-and-settlement.md) |
| `GET /v1/operator/sales/{sale_id}` | 200 | a sale with its settlement report | [0013](adr/0013-sale-and-settlement.md) |
| `POST /v1/operator/merchants` | 201 | name (or update) a merchant | [0029](adr/0029-closed-loop-payments.md) |
| `GET /v1/operator/merchants` | 200 | every merchant | [0029](adr/0029-closed-loop-payments.md) |
| `GET /v1/operator/merchants/{resident_id}/export` | 200 | a merchant's bookkeeping export | [0045](adr/0045-merchant-accounting-export.md) |
| `GET /v1/operator/redemptions` | 200 | redemptions, by status | [0029](adr/0029-closed-loop-payments.md) |
| `POST /v1/operator/redemptions/{redemption_id}/settle` | 200 | the pesos were transferred | [0029](adr/0029-closed-loop-payments.md) |
| `POST /v1/operator/redemptions/{redemption_id}/refund` | 200 | give the ZYR back instead | [0029](adr/0029-closed-loop-payments.md) |
| `GET /v1/operator/health` | 200 | the system's health and its warnings | [0028](adr/0028-pilot-readiness.md) |
| `GET /v1/operator/centers` | 200 | collection centers with prices and sites | [0037](adr/0037-prices-per-collection-center.md) |
| `POST /v1/operator/centers` | 201 | add a collection center | [0037](adr/0037-prices-per-collection-center.md) |
| `PUT /v1/operator/centers/{center_id}/prices/{material}` | 200 | set a center's price for a material | [0037](adr/0037-prices-per-collection-center.md) |
| `GET /v1/operator/centers/{center_id}/suggested-prices` | 200 | the median of its recent confirmed sales | [0037](adr/0037-prices-per-collection-center.md) |
| `PUT /v1/operator/sites/{site_id}/center` | 200 | the center a site sells to | [0037](adr/0037-prices-per-collection-center.md) |
| `POST /v1/operator/ticket-scans` | 201 | read a scale ticket's photo with Claude | [0038](adr/0038-reading-scale-tickets-with-ai.md) |
| `GET /v1/operator/ticket-scans/{scan_id}` | 200 | one ticket scan | [0038](adr/0038-reading-scale-tickets-with-ai.md) |
| `GET /v1/operator/ticket-scans/{scan_id}/image` | 200 | its photo | [0038](adr/0038-reading-scale-tickets-with-ai.md) |
| `POST /v1/operator/bank-statements` | 201 | upload a bank statement | [0039](adr/0039-bank-statement-matching.md) |
| `GET /v1/operator/bank-proposals` | 200 | what each unmatched movement may pay | [0039](adr/0039-bank-statement-matching.md) |
| `POST /v1/operator/bank-lines/{line_id}/match` | 200 | confirm that a movement pays a sale or a redemption | [0039](adr/0039-bank-statement-matching.md) |
| `POST /v1/operator/certificates/preview` | 200 | what a certificate would hold | [0027](adr/0027-impact-certificates.md) |
| `POST /v1/operator/certificates` | 201 | issue a certificate | [0027](adr/0027-impact-certificates.md) |
| `GET /v1/operator/certificates` | 200 | every certificate | [0027](adr/0027-impact-certificates.md) |
| `GET /v1/operator/hosts/{host_id}/reporting` | 200 | a host's monthly report settings, goals and last reports | [0046](adr/0046-host-monthly-report-goals-and-rankings.md) |
| `PUT /v1/operator/hosts/{host_id}/reporting` | 200 | opt in or out of the monthly report, its emails, the host's goal | [0046](adr/0046-host-monthly-report-goals-and-rankings.md) |
| `PUT /v1/operator/sites/{site_id}/goal` | 200 | a site's monthly goal | [0046](adr/0046-host-monthly-report-goals-and-rankings.md) |
| `GET /v1/operator/hosts/{host_id}/greenmetric?year=` | 200 | the year's figures for UI GreenMetric, as Excel | [0046](adr/0046-host-monthly-report-goals-and-rankings.md) |
| `GET /v1/operator/requests?status=` | 200 | requests for a part, pending first | [0052](adr/0052-asking-for-a-part.md) |
| `GET /v1/operator/requests/pending-count` | 200 | how many wait | [0052](adr/0052-asking-for-a-part.md) |
| `POST /v1/operator/requests/{request_id}/approve` | 200 | give the part the request asks for | [0052](adr/0052-asking-for-a-part.md) |
| `POST /v1/operator/requests/{request_id}/reject` | 200 | say no, and why | [0052](adr/0052-asking-for-a-part.md) |
| `GET /v1/operator/bank-accounts/{owner_kind}/{owner_id}` | 200 | which account it is, never the number | [0052](adr/0052-asking-for-a-part.md) |
| `POST /v1/operator/bank-accounts/{owner_kind}/{owner_id}/reveal` | 200 | the whole account, recorded | [0052](adr/0052-asking-for-a-part.md) |
| `PUT /v1/operator/bank-accounts/{owner_kind}/{owner_id}` | 200 | set or replace an account | [0052](adr/0052-asking-for-a-part.md) |
| `GET /v1/operator/hosts/{host_id}/payouts` | 200 | how an institution is paid, what is owed, its payouts | [0052](adr/0052-asking-for-a-part.md) |
| `POST /v1/operator/hosts/{host_id}/payouts` | 201 | redeem what is owed to it, from the custody key | [0052](adr/0052-asking-for-a-part.md) |
| `POST /v1/operator/host-payouts/{payout_id}/settle` | 200 | the pesos were transferred | [0052](adr/0052-asking-for-a-part.md) |
| `POST /v1/operator/host-payouts/{payout_id}/refund` | 200 | give the ZYR back to the custody key | [0052](adr/0052-asking-for-a-part.md) |

#### Sign-in and self

**`POST /v1/operator/login/code`**

- Body: `email` (up to 254).
- Returns `202` and `{sent_to, expires_in_s: 600, resend_in_s: 60}`, the same whether or not the
  address is an operator's. Only an active operator gets an email. A new code kills older unused
  ones.
- Errors: `422 invalid_email`, `429 too_soon`, `429 too_many_codes`.

**`POST /v1/operator/login`**

- Body: `email`, `code` (6 to 12 characters).
- Returns `{token, operator}`, where `operator` is `{id, email, name, role, active, last_login_at}`.
- Errors: `401 code_invalid` (`wrong or expired code`) for a wrong, expired, burned or unknown code
  and for an inactive operator.

**`GET /v1/operator/me`** returns `{name, role, id}`. `name` is the email, or `token` with `id: null`
for the shared token.

#### Places and devices

**`POST /v1/operator/hosts`**

- Body: `name` (1 to 200), `kind` (`university`, `residential`, `business` or `public`),
  `payout_address` (optional `0x` address).
- Returns `201` and `{id, name, kind, payout_address}`.

**`GET /v1/operator/hosts`** returns that object for every host, by name.

**`PATCH /v1/operator/hosts/{host_id}`**

- Body: `payout_address` (`0x` address or null). The field defaults to null, so a body of `{}`
  clears the address.
- When an address is set, sale lines waiting for an address are retried at once.
- Returns the host. Errors: `404 not_found`.

**`POST /v1/operator/sites`**

- Body: `host_id`, `name` (1 to 200), `opens_hour` (0 to 23, default 0), `closes_hour` (1 to 24,
  default 24), `slot_capacity` (1 to 1000, default 20). `opens_hour` must be before `closes_hour`.
- Returns `201` and `{id, host_id, name, opens_hour, closes_hour, slot_capacity}`.
- Errors: `404 not_found` (unknown host), FastAPI 422.

**`GET /v1/operator/sites`** returns that object plus `host_name` and `center_id` (the collection
center it sells to, or null), for every site, by host and site name.

**`PUT /v1/operator/sites/{site_id}/schedule`**

- Body: `opens_hour`, `closes_hour`, `slot_capacity`, with the same rules and defaults.
- Returns the site schedule (without `host_name`). Errors: `404 not_found`.

**`POST /v1/operator/devices`**

- Body: `id` (`^[a-z0-9-]{3,64}$`), `public_key_pem` (the device's ECDSA P-256 public key, up to
  1000 characters). The API checks every MQTT message against this key
  ([device-protocol.md](device-protocol.md)).
- Returns `201` and `{id}`.
- Errors: 422 (plain string) for an unreadable key; 409 (plain string) `device already registered`.

**`POST /v1/operator/containers`**

- Body: `id` (`^[a-z0-9-]{3,64}$`), `site_id`, `device_id` (a registered device not used by another
  container), `name` (up to 200), `accepted_materials` (at least one material), `area_mm2` and
  `depth_mm` (positive integers, used for the volume and fill estimates).
- Returns `201` and `{id}`.
- Errors: 422 (plain string) for unknown materials; `404 not_found` (`unknown site`, `unknown
  device`); `409 conflict` (`that container id exists`, `that device is already container <id>`).

#### Deposits and money

**`GET /v1/operator/review`** returns the Sessions in state `review`, oldest first.

**`POST /v1/operator/sessions/{session_id}/review`**

- Body: `approve` (boolean), `note` (up to 1000, optional).
- Moves the session to `approved` or `rejected` and records who decided. An approved deposit gets
  its advance queued, if its material has a price.
- Returns the Session.
- Errors: `404 not_found`; `409 conflict` when the session is not in `review`.

**`PUT /v1/operator/prices/{material}`**

- Body: `cop_per_kg` (integer, 0 to 1,000,000).
- Returns `{material, cop_per_kg, source: "manual"}`.
- Errors: 422 (plain string) for an unknown material.
- The advance for a credited deposit is
  `floor(deposited_g x cop_per_kg x ZYRCLE_ADVANCE_RATIO_BPS / 10,000,000)`, capped at
  `ZYRCLE_MAX_ADVANCE_COP` (defaults 5,000 bps = 50 % and 5,000 COP;
  [`pricing.py`](../apps/api/src/zyrcle_api/pricing.py)). `cop_per_kg` is the price of the
  collection center the container's site sells to, when it has one for that material, else this
  general table ([`centers.py`](../apps/api/src/zyrcle_api/centers.py), `reference_price`). No
  price, no advance.

**`GET /v1/operator/prices`** returns `[{material, cop_per_kg, source}]` for every material, with
nulls where no price is set.

**`GET /v1/operator/treasury`**

- Returns `{address, backing_cop, minted_cop, available_cop, seed_capital_cop,
  operations_revenue_cop}`, read from the chain.
- Errors: 503 (plain string) `chain is not configured`.

#### Collection

**`POST /v1/operator/collectors`**

- Body: `address` (the participant's account address or phone key), `name` (1 to 200), `active`
  (default true), `host_id` (the host whose containers they empty; null or absent: every host's;
  [ADR 0042](adr/0042-collector-fill-alerts-and-earnings.md)).
- It creates the collector, or updates the name, `active` flag and host of an existing one; send
  `active: false` to take the role away. The participant must have signed in at least once.
- Returns `201` and `{resident_id, address, name, active, host_id, notified}`, also on an update.
  `notified` lists how the participant was welcomed when the role started: `email` (the account
  has a verified email), `push` (its app registered for notifications), both, or `[]` when nobody
  could be told or the role was already on ([ADR 0051](adr/0051-everyone-finds-their-part.md)).
- Errors: `404 not_found` (`no participant has signed in with that`, `unknown host`).

**`GET /v1/operator/collectors`** returns that object, without `notified`, for every collector, by
name.

**`POST /v1/operator/bags`**

- Body: `material`, `count` (1 to 200, default 1).
- Returns `201` and a list of new open Bags, each with its `qr` to print.
- Errors: 422 (plain string) for an unknown material; 503 (plain string) if code collisions repeat.

**`GET /v1/operator/bags`**

- Query: `status` (`open`, `sealed`, `sold` or `settled`, optional), `limit` (1 to 500, default 100).
- Returns Bags plus `collector` (the collector's name or null), newest first.

**`GET /v1/operator/collections`**

- Query: `limit` (1 to 200, default 50).
- Returns Collections plus `collector`, newest first.

**`GET /v1/operator/incidents`**

- Query: `status` (`open` or `resolved`, default `open`). There is no way to list both at once.
- Returns up to 200 incidents, newest first.

Incident object (`incident_view` in [`collection_routes.py`](../apps/api/src/zyrcle_api/collection_routes.py)):

| Field | Meaning |
|---|---|
| `id`, `status` | `status` is `open` or `resolved` |
| `kind` | `container_balance` (the container's weight when opened), `collection_balance` (bags vs what left the container), `bag_balance` (the buyer's weight vs the bag's) |
| `container_id`, `collection_id`, `bag_ids` | what it names; a `bag_balance` incident names only the bag |
| `expected_g`, `measured_g`, `difference_g` | `difference_g = measured_g - expected_g` |
| `detail` | JSON with `tolerance_g`; a `bag_balance` incident adds `sale_id` and `bag_code` |
| `created_at`, `resolved_at`, `resolved_by`, `resolution_note` | |

Tolerances: the larger of 50 g and 2 % for container and collection balances
([ADR 0012](adr/0012-collection-and-bags.md)); the larger of 100 g and 5 % for bag balances
([ADR 0013](adr/0013-sale-and-settlement.md)).

**`POST /v1/operator/incidents/{incident_id}/resolve`**

- Body: `note` (1 to 2000).
- Marks it resolved with your name. Sale lines waiting on its bags are retried at once.
- Returns the incident. A resolved incident is returned unchanged (the new note is not saved).
- Errors: `404 not_found`.

**`GET /v1/operator/containers/balance`** returns `[{container_id, name, last_collection_at,
left_after_g, open_incidents}]` for every container.

#### Sales

A sale is a buyer's ticket, one line per bag. Nothing goes on chain until an operator confirms that
the pesos reached the bank. Then a worker settles each bag on chain: it records the sale, pays the
deposits pro rata minus their advance, then the collector, then the hosts
([ADR 0013](adr/0013-sale-and-settlement.md), [`settlement.py`](../apps/api/src/zyrcle_api/settlement.py)).
The worker runs only when the chain and `ZYRCLE_OPERATOR_KEY_FILE` are configured.

**`POST /v1/operator/sales`**

- Body: `buyer` (1 to 200), `ticket_ref` (1 to 100), `sold_on` (`YYYY-MM-DD`), `lines` (1 to 100 of
  `{bag, buyer_g, amount_cop}`, where `bag` is a QR or code, `buyer_g` is 1 to 1,000,000 and
  `amount_cop` is 1 to 100,000,000), and optionally `center_id` (the collection center that
  bought, [ADR 0037](adr/0037-prices-per-collection-center.md)) and `ticket_scan_id` (the photo
  it was read from, [ADR 0038](adr/0038-reading-scale-tickets-with-ai.md)).
- Every bag must be `sealed` and free of open incidents. Bags become `sold`.
- A line whose `buyer_g` differs from the bag's grams beyond tolerance is still recorded, and a
  `bag_balance` incident holds it until resolved.
- `total_cop` is the sum of the lines. `evidence_hash` is `0x` plus the SHA-256 of the ticket's
  canonical JSON (sorted keys, no spaces, bag codes normalized).
- Returns `201` and a Sale with `status: recorded`.
- Errors: `422 invalid` (bad bag code, `a bag appears twice`); `404 not_found` (`unknown bag ...`,
  `unknown or inactive collection center`); `409 conflict` (`bag ... is <status>, not sealed`,
  `bag ... has an open incident to resolve`, `unknown ticket scan, or already a sale`).

**`POST /v1/operator/sales/{sale_id}/confirm`**

- Body: `bank_ref` (1 to 100), `received_cop` (integer, more than 0).
- `received_cop` must equal the sale's `total_cop` exactly. Correct the sale first if it does not.
- Returns the Sale with `status: confirmed`, `bank_ref`, `confirmed_by`, `confirmed_at`.
- Errors: `404 not_found`; `422 amount_mismatch`.

**`GET /v1/operator/sales`** returns the last 100 Sales, newest first.

**`GET /v1/operator/sales/{sale_id}`** returns the Sale, with `settlements` added to each line:
`[{party, ref, address, grams, share_cop, paid_cop, tx_hash}]`, where `party` is `deposit`,
`collector` or `host`. Errors: `404 not_found`.

**Sale object** (`sale_view`): `id`, `buyer`, `center_id`, `ticket_ref`, `sold_on`, `total_cop`,
`evidence_hash`, `status` (`recorded` or `confirmed`), `recorded_by`, `bank_ref`, `confirmed_by`,
`confirmed_at`, `created_at`, `lines`. Each line: `id`, `bag_code`, `material`, `bag_g`, `buyer_g`,
`amount_cop`, `status` (`pending`, `waiting`, `settling`, `settled` or `failed`), `reason`,
`residents_cop`, `collector_cop`, `host_cop`, `report_hash`, `txs` (`[{step, tx, at}]`),
`settled_at`.


#### Merchants and redemptions (operator)

| Method and path | Body | Returns |
|---|---|---|
| `POST /v1/operator/merchants` | `{address, name, nit, host_id?, active?, site_id?, place?, hours?, offer?}`: the participant's account address or phone key; the last four say where participants find it ([ADR 0041](adr/0041-participant-timeline-impact-and-where-to-spend.md)) | 201, `{resident_id, address, name, nit, host_id, active, site_id, place, hours, offer, notified}`, also when it updates an existing merchant (every field is replaced; blank texts become null). `notified` is how the merchant was welcomed when the role started: `email`, `push`, both or `[]` ([ADR 0051](adr/0051-everyone-finds-their-part.md)). The NIT is the KYC reference, checked off line. 404 if nobody signed in with that address, or for an unknown host; 422 if the site is not the merchant's host's |
| `GET /v1/operator/merchants` | | Every merchant, by name, in the same shape without `notified` |
| `GET /v1/operator/merchants/{resident_id}/export?start=&end=&format=` | | The same file as `GET /v1/merchant/export` for that merchant. 404 for an unknown one |
| `GET /v1/operator/redemptions` | `?status=` (`requested`, `pending`, `settled`, `refunded` or `failed`) | The last 100 redemptions, newest first, with merchant name, NIT and `merchant_id` (to find the account to transfer to, ADR 0052). Redemptions still `signing` are left out |
| `POST /v1/operator/redemptions/{id}/settle` | `{bank_ref}` | The pesos were transferred: `settleRedemption` on chain lowers `backing` and retires the ZYR. 409 unless `pending`; 503 without the Treasury operator key |
| `POST /v1/operator/redemptions/{id}/refund` | | `refundRedemption` returns the ZYR to the merchant's account. 404 if unknown; 409 unless `pending`; 503 without the Treasury operator key |

#### Health

| Method and path | Returns |
|---|---|
| `GET /v1/operator/health` | `{checked_at, ok, warnings: [{kind, text}], outboxes: [{name, pending, failed, oldest_pending_min, stuck}], devices: {online, total}, mqtt, chain: {block, block_age_s, waiting_s, available_cop, keys: {role: {address, zyr}}, node_healthy, error}}` ([ADR 0028](adr/0028-pilot-readiness.md)). `chain` is null without a chain; `waiting_s` is how long the oldest work for the chain has waited (null when none); `node_healthy` appears when `ZYRCLE_CHAIN_HEALTH_URL` is set; `error` when the chain could not be read. Warnings are in Spanish |

The chain warning (`chain_stale`) needs both an old last block and work that has waited as long:
ZyrcleChain makes blocks only when there are transactions, so a quiet chain is not a stalled one
(ADR 0028, amendment). `node_unhealthy` comes from the validator node's own `/ext/health`.

#### Collection centers (operator)

[ADR 0037](adr/0037-prices-per-collection-center.md),
[`center_routes.py`](../apps/api/src/zyrcle_api/center_routes.py). A site's advances use the price
of the center it sells to, else the general table (`/v1/operator/prices`).

| Method and path | Body | Returns |
|---|---|---|
| `GET /v1/operator/centers` | | Every center, by name: `{id, name, tax_id, address, contact, active, prices: {material: {cop_per_kg, source, updated_by, updated_at}}, sites: [{id, name}]}` |
| `POST /v1/operator/centers` | `{name, tax_id?, address?, contact?}`: up to 200, 32, 300 and 200 characters | 201, the center. 409 `conflict` if the name exists |
| `PUT /v1/operator/centers/{id}/prices/{material}` | `{cop_per_kg, source?: "manual" \| "sales"}`: 0 to 1,000,000, default `manual` | The center. `sales` means the operator took the suggested median; the price records who set it. 404 for an unknown center, 422 for an unknown material |
| `GET /v1/operator/centers/{id}/suggested-prices` | | `{material: {cop_per_kg, lines}}`: the median COP per kg in the center's confirmed sales of the last 90 days, from the buyer's weights. 404 for an unknown center |
| `PUT /v1/operator/sites/{site_id}/center` | `{center_id \| null}` | `{site_id, center_id}`. `null` takes the site off any center. 404 for an unknown site or center |

`POST /v1/operator/sales` takes an optional `center_id` (404 if unknown or inactive), and sales and
`GET /v1/operator/sites` show it. The general table stays the fallback, and `PUT
/v1/operator/prices/{material}` still sets it.

#### Reading scale tickets (operator)

[ADR 0038](adr/0038-reading-scale-tickets-with-ai.md),
[`ticket_routes.py`](../apps/api/src/zyrcle_api/ticket_routes.py). Off without an Anthropic key (503
`unavailable`).

| Method and path | Body | Returns |
|---|---|---|
| `POST /v1/operator/ticket-scans` | `{image_base64, media_type: "image/jpeg" \| "image/png" \| "image/webp"}`, at most 5 MB once decoded | 201: `{id, status: "read" \| "failed", reading: {readable, center_name, ticket_ref, date, lines: [{material, label, kg, cop_per_kg, amount_cop}], total_cop, notes}, checks: [{kind, detail, line?}], proposed_bags: [code \| null], center_id, error, model, created_by, created_at, sale_id}`. `proposed_bags` are sealed bags, one per line; `center_id` is the center whose name matches. A failed reading keeps the photo and says why. 422 `invalid` if not base64, 413 if over 5 MB, 503 `unavailable` without a key |
| `GET /v1/operator/ticket-scans/{id}` | | The same view. 404 if unknown |
| `GET /v1/operator/ticket-scans/{id}/image` | | The photo, with its media type. 404 if unknown |

`POST /v1/operator/sales` takes an optional `ticket_scan_id`; the scan then names the sale it became
(409 if it already did).

#### Bank statements (operator)

[ADR 0039](adr/0039-bank-statement-matching.md),
[`bank_routes.py`](../apps/api/src/zyrcle_api/bank_routes.py).

| Method and path | Body | Returns |
|---|---|---|
| `POST /v1/operator/bank-statements` | `{filename, content_base64}`: the CSV or `.xlsx` export, at most 5 MB once decoded | 201: `{statement_id, movements, added, already_known, proposals}` (`proposals` as below). A movement already uploaded is kept once. 422 `unreadable` when no date and amount columns are found; 422 `invalid` if not base64; 413 if over 5 MB |
| `GET /v1/operator/bank-proposals` | | `[{line, kind: "sale" \| "redemption", target_id, target, score, why}]`, best first, each movement and each target once. `line` is a movement (below); `target` is `{ticket_ref, buyer, amount_cop}` for a sale waiting for its match, `{merchant, nit, amount_cop}` for a `pending` redemption |
| `POST /v1/operator/bank-lines/{id}/match` | `{kind: "sale" \| "redemption", target_id}` | Confirms the sale (same rules as `/confirm`, with the movement's reference as `bank_ref`) or settles the redemption (same as `/settle`), then marks the movement. Returns the movement. A sale needs a credit and a redemption a debit (422 `invalid`); the amount must match (422 `amount_mismatch`). 404 for an unknown movement or sale; 409 if the movement is matched already |

A movement: `{id, posted_on, description, reference, amount_cop, matched_kind, matched_id,
matched_by}`. Credits are positive and debits negative.

#### Impact certificates (operator)

[ADR 0027](adr/0027-impact-certificates.md),
[`impact_routes.py`](../apps/api/src/zyrcle_api/impact_routes.py).

| Method and path | Body | Returns |
|---|---|---|
| `POST /v1/operator/certificates/preview` | `{host_id, site_id?, period: "YYYY-MM"}` | What a certificate would hold now, claiming nothing |
| `POST /v1/operator/certificates` | same | 201, the certificate (`issued`); the anchor worker anchors it. 409 `conflict` if nothing sold is left to certify in that month, or if another certificate just claimed some of it; 404 for an unknown host or a site of another host; 422 for a bad period |
| `GET /v1/operator/certificates` | | Every certificate |
| `GET /v1/operator/hosts/{host_id}/reporting` | | `{host_id, monthly_report, report_emails, monthly_goal_kg, sites: [{id, name, monthly_goal_kg}], reports}`; `reports` are the last twelve monthly reports, newest first, `{period, status, certificate_id, recipients, sent_at, last_error}` (`waiting`, `sent`, `empty`, `failed`). 404 for an unknown host |
| `PUT /v1/operator/hosts/{host_id}/reporting` | `{monthly_report, report_emails?, monthly_goal_kg?}`: up to 10 emails, a goal from 1 to 10,000,000 kg or null | The same view. Emails are trimmed, lowercased and deduplicated. With the report on, each address that starts receiving it gets an email saying what it will get, once per host and address, and `notified` lists them ([ADR 0051](adr/0051-everyone-finds-their-part.md)). 422 `invalid_email` for one that is not an email; 422 `invalid` when the report is on without an email |
| `PUT /v1/operator/sites/{site_id}/goal` | `{monthly_goal_kg?}` | `{id, name, monthly_goal_kg}`. Null or absent clears it. 404 for an unknown site |
| `GET /v1/operator/hosts/{host_id}/greenmetric?year=` | | An `.xlsx` (`attachment; filename="zyrcle-greenmetric-<host>-<year>.xlsx"`) with four sheets: `Resumen` (figures mapped to UI GreenMetric's WS.1, WS.2 and WS.4, with what they cover), `Por mes`, `Por material` and `Certificados` (each with its verification page, IPFS copy and transaction). Kilograms received count credited deposits by the month they were made; recycled ones, material whose sale settled in the year. 422 for a year that has not started |

#### Requests for a part (operator)

[ADR 0052](adr/0052-asking-for-a-part.md), [`role_requests.py`](../apps/api/src/zyrcle_api/role_requests.py). Approving gives the part
with what the request said, corrected by any field the body sets, and the welcome of
[ADR 0051](adr/0051-everyone-finds-their-part.md) goes out as it does when the part is given by hand.

| Method and path | Body | Returns |
|---|---|---|
| `GET /v1/operator/requests?status=` | `pending`, `approved` or `rejected` | The last 100, pending first, newest first: `{id, kind, status, note, created_at, reviewed_at, name, email, phone, details, host_name, account: {resident_id, address, email} or null, bank: the masked view or null, reviewed_by, result_ref}` |
| `GET /v1/operator/requests/pending-count` | | `{pending}` |
| `POST /v1/operator/requests/{id}/approve` | `{name?, host_id?, nit?, site_id?, place?, hours?, offer?, host_kind?, payout_mode?, monthly_report}` (`monthly_report` defaults to true) | `{request, notified}`. A collector or merchant gets the role (and a merchant its bank account); an institution becomes a host paid as it asked, with the request's email on its monthly report; a center becomes a collection center with a portal account for the contact. `notified` as in the other grants. 404 unknown; 409 `request_reviewed` if not pending, `center_name_taken`, `center_email_taken`; 503 `no_bank_key` if the request carries a bank account and the server has no bank key, `bank_unreadable` if it does not open |
| `POST /v1/operator/requests/{id}/reject` | `{note}`: 3 to 1,000 characters, shown to the person | `{request, notified}`: email (and push for app users) with the note. A bank account given with the request is deleted. 409 `request_reviewed` if not pending |

#### Bank accounts (operator)

[ADR 0052](adr/0052-asking-for-a-part.md), [`bank_vault.py`](../apps/api/src/zyrcle_api/bank_vault.py). `owner_kind` is `merchant`
(the merchant's resident id), `host` or `request`. The account number and the holder's ID number
are stored encrypted with the server's bank key; these routes show them only through `reveal`.

| Method and path | Body | Returns |
|---|---|---|
| `GET …/bank-accounts/{owner_kind}/{owner_id}` | | `{bank, account_type, holder_name, holder_id_type, last4, updated_at, updated_by}` or null |
| `POST …/reveal` | | That view plus `number` and `holder_id`. Each call is recorded (`bank_reveal`) with the operator. 404 `no_bank_account`; 503 `no_bank_key`, or `bank_unreadable` when it does not open with the server's key |
| `PUT …/bank-accounts/{owner_kind}/{owner_id}` | `{bank, account_type, number, holder_name, holder_id_type, holder_id}`: `ahorros` or `corriente`; `CC`, `CE`, `NIT` or `PP`; spaces, dots and dashes are dropped from the number and the ID | The view. 404 for an unknown owner; 503 `no_bank_key` |

#### Institutions paid in pesos (operator)

[ADR 0052](adr/0052-asking-for-a-part.md), [`host_payouts.py`](../apps/api/src/zyrcle_api/host_payouts.py). A host with
`payout_mode = transfer` has its share paid on chain to the custody key. Paying it out redeems
what is owed from that key, as a merchant redeems; settling retires those ZYR once the pesos are
transferred. `PATCH /v1/operator/hosts/{id}` takes `{payout_mode?, payout_address?}`: setting
an address without a mode means `account`, as before.

| Method and path | Body | Returns |
|---|---|---|
| `GET /v1/operator/hosts/{id}/payouts` | | `{host_id, payout_mode, payout_address, custody, owed_cop, bank, payouts}`: `custody` says whether the custody key is configured; `owed_cop` is the host parts paid to it minus the payouts settled or pending, or null without the custody key; the last 24 payouts |
| `POST /v1/operator/hosts/{id}/payouts` | | 201, the payout `{id, host_id, amount_cop, status: pending, request_tx, …}`. 409 `paid_at_account`, `no_bank_account`, `payout_pending`, `nothing_owed`, `custody_short` or `treasury_refused`; 503 `no_custody` without the custody key |
| `POST /v1/operator/host-payouts/{id}/settle` | `{bank_ref}` | The payout, `settled`, with `notified`: the addresses of the host's monthly report that were emailed the amount and reference. 409 `payout_closed` unless pending, `treasury_refused` |
| `POST /v1/operator/host-payouts/{id}/refund` | | The payout, `refunded`: the ZYR are back with the custody key and owed again. 409 `payout_closed` unless pending, `treasury_refused` |

### 3.6 Admin only

These need an admin operator JWT or the shared token. Anyone else gets `403 forbidden`
(`only admins can do this`).

| Method and path | Success | What it does | ADR |
|---|---|---|---|
| `GET /v1/operator/operators` | 200 | every operator, oldest first | [0014](adr/0014-operator-accounts.md) |
| `POST /v1/operator/operators` | 201 | add an operator | [0014](adr/0014-operator-accounts.md) |
| `PATCH /v1/operator/operators/{operator_id}` | 200 | rename, promote, demote, deactivate | [0014](adr/0014-operator-accounts.md) |

**`POST /v1/operator/operators`**

- Body: `email` (up to 254), `name` (1 to 200), `role` (`admin` or `operator`, default `operator`).
- Returns `201` and `{id, email, name, role, active, last_login_at, notified}`. The new operator gets
  a welcome email with the console's link and how to sign in; `notified` is `["email"]`, or `[]`
  with email off ([ADR 0051](adr/0051-everyone-finds-their-part.md)).
- Errors: `422 invalid_email`; `409 conflict` (`that email is an operator`).

**`PATCH /v1/operator/operators/{operator_id}`**

- Body: any of `name`, `role`, `active`.
- An admin cannot demote or deactivate themselves, so one admin always remains. (The shared token
  has no operator row, so the rule does not apply to it.)
- Deactivation ends that operator's session on their next request.
- Returns the operator, with `notified`: switching an inactive operator on sends the welcome again
  (once a day).
- Errors: `404 not_found`; `409 conflict` (`you cannot demote or deactivate yourself`).

### 3.7 Demo

Mounted only when `ZYRCLE_DEMO_SIMULATOR_URL` is set ([`main.py`](../apps/api/src/zyrcle_api/main.py)).
Production sets it to the simulator (`http://sim:8090` in [`deploy/compose.yml`](../deploy/compose.yml)),
so these routes are live on the public site. They let a visitor play the participant, or the
collector, in front of a simulated container: the API checks that the visitor owns the session or
collection, then asks the simulator's control panel
([`device/simulator/src/zyrcle_sim/control.py`](../device/simulator/src/zyrcle_sim/control.py)) to
drop or take out items.

| Method and path | Who | What it does |
|---|---|---|
| `GET /v1/demo/containers` | public | every container with its live QR |
| `GET /v1/demo/bags` | public | up to 30 open bags nobody has started, standing in for printed labels |
| `GET /v1/demo/items` | public | the simulator's item catalog |
| `POST /v1/demo/sessions/{session_id}/drop` | participant who owns the session (an email session too) | drop items into the container |
| `POST /v1/demo/collections/{collection_id}/take-out` | collector who owns the collection | take material out |

**`GET /v1/demo/containers`** returns `[{id, name, accepted_materials, online, busy, qr}]`, sorted
by id. `qr` is the container QR, or null when the container is offline or has no valid code.

**`GET /v1/demo/bags`** returns Bags.

**`GET /v1/demo/items`** returns `[{name, weight_g, volume_ml, label}]`.

**`POST /v1/demo/sessions/{session_id}/drop`**

- Body: `item` (a catalog name, up to 40), `count` (1 to 20, default 1).
- Returns `{"ok": true}`.
- Errors: `404 not_found` (not your session); `409 conflict` (`the lid is not open`); the
  simulator's status with code `simulator` (for example 422 for an unknown item).

**`POST /v1/demo/collections/{collection_id}/take-out`**

- Body: `kind` (a camera label such as `pet`, up to 32), or null for everything left.
- Returns the simulator's answer: `{ok, kind, grams, contents_g}`.
- Errors: `404 not_found`, `409 conflict` (`the lid is not open`), `simulator`.

### 3.8 Collection center portal

[ADR 0048](adr/0048-center-portal.md), [`center_portal.py`](../apps/api/src/zyrcle_api/center_portal.py).
The center's routes need a center JWT, except the two login routes; the operator's need an operator
JWT or the shared token.

| Method and path | Body | Returns |
|---|---|---|
| `POST /v1/center/login/code` | `{email}` | 202 `{sent_to, expires_in_s, resend_in_s}`, the same whether or not the address is a center's |
| `POST /v1/center/login` | `{email, code}` | `{token, user}`. 401 `code_invalid` for a wrong code, or an inactive account or center |
| `GET /v1/center/me` | | `{name, email, center: {id, name}}` |
| `GET /v1/center/bags` | | The sealed bags the center can buy: every fill from a site that sells to it, and in no open draft. `[{code, material, sealed_at}]`, never Zyrcle's weight |
| `POST /v1/center/purchases` | `{ticket_ref, bought_on, lines: [{bag, buyer_g, amount_cop}], photo: {image_base64, media_type}}`: 1 to 100 lines, the bag as a code or its QR, the photo at most 5 MB | 201, the purchase as a draft: `{id, center_id, submitted_by, ticket_ref, bought_on, lines, total_cop, status, stage, reason, reviewed_at, paid_at, created_at}`. 409 `conflict` if a bag is not one the center can buy or is already in a draft; 422 if a bag appears twice or the photo is not base64; 413 over 5 MB. The photo is stored as a `ticket_scan` with status `kept` |
| `GET /v1/center/purchases` | | The center's last 100 purchases, newest first. `stage` is `draft`, `rejected` (with `reason`), `accepted`, or `paid` once the sale's bank match is confirmed |
| `GET /v1/center/purchases/{id}` | | One of them. 404 for another center's |
| `GET /v1/operator/centers/{id}/users` | | The center's staff: `[{id, center_id, email, name, active, added_by, last_login_at, created_at}]` |
| `POST /v1/operator/centers/{id}/users` | `{email, name}` | 201, the account with `notified` (`["email"]`: a welcome with the portal's link and how to sign in; `[]` with email off, [ADR 0051](adr/0051-everyone-finds-their-part.md)). 404 for an unknown center, 409 if the email already has a center account, `422 invalid_email` |
| `PATCH /v1/operator/center-users/{id}` | `{name?, active?}` | The account, with `notified`. Deactivating it ends the session at once; switching it on again sends the welcome again (once a day). 404 for an unknown account |
| `GET /v1/operator/purchases?status=` | | The last 100 purchases of every center (`draft`, `accepted` or `rejected`), each with `center_name`, `ticket_scan_id`, `reviewed_by`, `sale_id`, and per line the bag's `material`, Zyrcle's `bag_g` and `bag_status` |
| `GET /v1/operator/purchases/{id}` | | One of them |
| `POST /v1/operator/purchases/{id}/accept` | | `{purchase, sale}`: the sale recorded exactly as `POST /v1/operator/sales` would (same checks, bag-balance incidents, notices to participants), with the center as buyer and the photo as its ticket scan. 409 if the purchase is not a draft or a bag is no longer sealed |
| `POST /v1/operator/purchases/{id}/reject` | `{reason}`: 3 to 500 characters | The purchase, `rejected`; its bags are free again. 409 if it is not a draft |

The photo is read with `GET /v1/operator/ticket-scans/{id}/image`.

---

## 4. The live WebSocket for a deposit session

`WS /v1/sessions/{session_id}/live?token=<participant JWT>`
([`api.py`](../apps/api/src/zyrcle_api/api.py), `live`; [ADR 0005](adr/0005-device-link-mqtt.md)).

**Handshake.** The token must be a valid participant JWT, and the session must exist and belong to
that participant. Otherwise the server closes the socket before accepting it. The code passes close
code 4401 (bad token, unknown session, or a session that ended) or 4404 (someone else's session),
but because the socket
was never accepted, the client sees the handshake refused with HTTP 403, not a close code
(`test_websocket_rejects_other_residents` in [`test_e2e.py`](../apps/api/tests/test_e2e.py)). Like
the HTTP routes, the socket checks that the token's `key` still owns the account, or that an email
session's email has not changed, so a phone whose account moved elsewhere cannot open it.

**Messages.** The server only sends. It never reads what the client sends.

| `type` | When | Body |
|---|---|---|
| `state` | right after connecting, with the session as it is | `{"type": "state", ...Session}` |
| `reading` | each scale reading while the session is `open` or `depositing` (the container sends one about every 500 ms) | `{"type": "reading", "weight_g": <int>, "fill_mm": <int or null>}` |
| `state` | after every state change | `{"type": "state", ...Session}` |

To show grams deposited so far, subtract the session's `tare_g` from `weight_g`. `fill_mm` is the
distance from the sensor down to the contents, so it shrinks as the container fills.

**When it closes.** The server closes the socket normally right after it sends a `state` message
whose state is not `authorized`, `open`, `depositing` or `closing`. In practice that means
`verified`, `review`, `approved`, `rejected`, `empty`, `expired` or `failed`.

Notes:

- A session that goes to `review` closes the socket. The operator's later decision is not streamed.
  Read `GET /v1/sessions/{id}` or `GET /v1/me`, or wait for the push notification
  ([ADR 0008](adr/0008-push-notifications.md)).
- If you connect after the session is already final, you get the one `state` message and the
  server closes the socket.

---

## 5. Idempotency and concurrency

The API has no `Idempotency-Key` header. Safety on retry comes from each route's own rules. Know
which calls are safe to repeat.

**Safe to repeat: a second call returns the same result.**

| Call | Second call |
|---|---|
| `POST /v1/collections/{id}/fills/{fill_id}/done` | returns the collection unchanged ("tapping twice is harmless") |
| `POST /v1/bags/{code}/seal` | returns the sealed bag |
| `DELETE /v1/bookings/{id}` | returns the cancelled booking |
| `DELETE /v1/recovery/{id}` | returns the recovery while it is `cancelling` |
| `POST /v1/operator/sales/{id}/confirm` | returns the confirmed sale; the body is ignored |
| `POST /v1/operator/incidents/{id}/resolve` | returns the resolved incident; the first note stays |
| `PUT /v1/me/push-token`, `PUT /v1/operator/prices/{m}`, `PUT /v1/operator/sites/{id}/schedule`, `PUT /v1/operator/centers/{id}/prices/{m}`, `PUT /v1/operator/sites/{id}/center`, `PATCH` routes | overwrite with the same values |
| `POST /v1/operator/collectors`, `POST /v1/operator/merchants` | creates or updates the same collector or merchant |
| `POST /v1/merchant/redemptions/{id}/sign` | returns the redemption unchanged once it is signed |
| `POST /v1/operator/bank-statements` | records another upload, but each movement is kept once (`already_known`) |

**Not safe to repeat: a second call fails or creates something new.**

| Call | Second call |
|---|---|
| `POST /v1/sessions/{id}/finish` | `409 conflict`: the session is already `closing`. Treat a 409 after a finish as "already closing" and read the session |
| `POST /v1/collections/{id}/finish` | `409 conflict` (`the container is not open`) |
| `POST /v1/sessions` | `409 conflict` (`you already have an open session`) while the first is active |
| `POST /v1/collections` | `409 conflict` (`you already have a collection open`) |
| `POST /v1/auth/verify`, `POST /v1/auth/email`, `POST /v1/operator/login`, `POST /v1/center/login` | 401: the nonce or code was used |
| `POST /v1/recovery` | `422 code_invalid`: the first call used the code. With a new code for the same account, it returns the live recovery |
| `POST /v1/operator/sales` | `409 conflict`: the bags are already `sold` |
| `POST /v1/me/requests`, `POST /v1/requests` | `409 request_pending`: a request of that kind is pending |
| `POST /v1/operator/requests/{id}/approve`, `/reject` | `409 conflict` (`this request is <status>`) |
| `POST /v1/operator/hosts/{id}/payouts` | `409 conflict`: a payout is pending |
| `POST /v1/operator/host-payouts/{id}/settle`, `/refund` | `409 conflict` (`this payout is <status>`) |
| `POST /v1/center/purchases` | `409 conflict`: the bags are already in a purchase |
| `POST /v1/operator/purchases/{id}/accept`, `/reject` | `409 conflict` (`this purchase is <status>`) |
| `POST /v1/operator/operators`, `POST /v1/operator/centers/{id}/users` | `409 conflict`: the email already has an account |
| `POST /v1/operator/bags`, `/hosts`, `/sites` | creates another batch, host or site; nothing checks for duplicates |
| `POST /v1/operator/centers` | `409 conflict`: a center with that name exists |
| `POST /v1/operator/ticket-scans` | reads the photo again and stores another scan (and calls the model again) |
| `POST /v1/operator/bank-lines/{id}/match` | `409 conflict`: the movement is matched |
| `POST /v1/operator/certificates` | `409 conflict`: the month's grams are already claimed |

**Concurrency rules callers will meet.**

- **One deposit session per container.** A partial unique index on active sessions enforces it. A
  second participant gets `409 conflict` (`container is busy with another resident`).
- **Deposits and collections exclude each other.** Both lock the container row before checking for
  the other. A deposit during a collection gets `409` (`this container is being emptied; try again
  in a few minutes`). A collection during a deposit gets `409` (`someone is depositing in this
  container; try again in a minute`). Only one collection per container can be active (another
  partial unique index).
- **One active session per participant**, and one open collection per collector.
- **The last spot of an hour goes to one person.** Counting spots and taking one happen under the
  container row lock; the loser gets `409 slot_full`.
- **One fill at a time per collection, one bag per material per collection.** Each deposit then ends
  up in exactly one bag and one sale.
- **Commands to containers go out after the commit.** If the broker refuses the unlock, the call
  answers `503 unavailable` and the session or collection expires after 15 s.
- **Sales confirm only with the exact amount.** `received_cop` must equal `total_cop`
  (`422 amount_mismatch`). Nothing goes on chain before that. The settlement worker checks the chain
  before every step, and the contract refuses double payments.
- **Advances are paid exactly once.** The payout is written in the same transaction that credits the
  deposit (an outbox), and the worker checks the chain before resending.
- **A phone waiting for a recovery cannot earn or book** (`409 recovery_pending`), so nothing lands
  in the wrong account.

---

## 6. Working on the API

### Interactive OpenAPI docs

[`main.py`](../apps/api/src/zyrcle_api/main.py) creates `FastAPI(title="Zyrcle API",
version="0.1.0", ...)` with FastAPI's default docs pages, unless `ZYRCLE_DOCS_ENABLED=false`, which
production sets ([ADR 0028](adr/0028-pilot-readiness.md)):

| Path | What |
|---|---|
| `/docs` | Swagger UI: try requests in the browser |
| `/redoc` | ReDoc: read-only reference |
| `/openapi.json` | the OpenAPI document |

Locally, follow [`apps/api/README.md`](../apps/api/README.md) ("Run locally") and open
`http://127.0.0.1:8000/docs`. The routes read the token as a plain `authorization` header parameter
(there is no security scheme), so Swagger shows that field on each protected route: type
`Bearer <token>` there.

Know what the generated docs leave out:

- Routes return plain dictionaries, so the OpenAPI document has request models but no response
  schemas. Section 3 is the reference for responses.
- The WebSocket is not in it.
- The demo routes appear only when `ZYRCLE_DEMO_SIMULATOR_URL` is set.

To read the schema without running a server, Postgres or MQTT, build it in Python from
`apps/api` (the values are dummies, and `_env_file=None` keeps your `.env` out of it):

```bash
.venv/bin/python -c '
import json
from zyrcle_api.config import Settings
from zyrcle_api.main import create_app
s = Settings(_env_file=None, jwt_secret="x" * 32, operator_token="y" * 24,
             demo_simulator_url="http://sim")
print(json.dumps(create_app(s).openapi(), indent=2))'
```

### Adding an endpoint

1. **Pick the router module by audience and area.** Public reads go in `public.py`; deposits and
   the original participant routes in `api.py`; the operator's setup routes in `setup_routes.py`;
   bookings in `booking_routes.py`; recovery in `account_routes.py`; collection in
   `collection_routes.py`; sales in `sale_routes.py`; collection centers in `center_routes.py`;
   ticket scans in `ticket_routes.py`; bank statements in `bank_routes.py`; certificates in
   `impact_routes.py`; payments and merchants in `payment_routes.py`; operator accounts in
   `operator_auth.py`; host reports and goals in `report_routes.py`; participants' web sign-in in
   `resident_login.py`; the center portal in `center_portal.py`; requests for a part and bank
   accounts in `role_requests.py`; institutions' payouts in `host_payouts.py`; demo-only routes
   in `demo.py`. A new area gets a new module with
   `APIRouter(prefix="/v1/...", tags=[...])`, included in `create_app` in `main.py`. A new route is
   rate limited by its class on its own; a new route that sends emailed codes must be added to
   `CODE_ROUTES` in `ratelimit.py`.
2. **Declare who may call it** with the existing dependencies: `Resident` (from `deps.py`) for a
   participant signed in with their key, `ResidentAny` for routes an email session may also use
   ([ADR 0050](adr/0050-participants-sign-in-on-the-web-with-an-emailed-code.md)), `Operator` for
   any operator (it gives the email to record), `AdminWho` (from `operator_auth.py`) for admins,
   `Center` (from `center_portal.py`) for center staff, nothing for public. Do not read the header yourself.
3. **Model the request with Pydantic**, with limits on every field (`Field(max_length=...)`,
   `ge`/`le`, patterns for ids and addresses). Lowercase addresses on the way in.
4. **Shape the response with a `*_view` function** that follows section 1: integer grams and pesos,
   ISO-8601 timestamps, lowercase addresses, UUIDs as strings. Reuse an existing view when the
   object already has one.
5. **Raise errors from `errors.py`.** Services raise a `SessionError` subclass; routes turn it into
   `HTTPException(e.status, {"code": e.code, "detail": e.detail})` with the module's `_http` or
   `_raise`. If a client must react to a new case, add a class with its own `code`. Do not add new
   plain-string errors.
6. **Keep the guarantees.** Lock the row you change (`with_for_update`), send device commands and
   live updates only after the commit, and put calls to the outside world (chain, push, email)
   through an outbox and a worker ([repository.md](repository.md), "Conventions").
7. **Update the client** that calls it: [`packages/client/src/api.ts`](../packages/client/src/api.ts)
   for public, participant, collector and demo routes, or
   [`apps/web/src/console/api.ts`](../apps/web/src/console/api.ts) for operator routes, or
   [`apps/web/src/center/api.ts`](../apps/web/src/center/api.ts) for center routes. Add the
   TypeScript types, and a Spanish message in the client's error helpers if users can hit the error.
8. **Test it** in [`apps/api/tests`](../apps/api/tests). The suite runs end to end against Postgres
   and Mosquitto; tests marked `integration` need `docker compose -f dev/compose.yml up -d` first
   ([`apps/api/README.md`](../apps/api/README.md)). Use the helpers in `tests/helpers.py`:
   `sign_in`, `headers`, and `OPS` for the shared operator token.
9. **Document it in the same commit**: this file, the module table in
   [`apps/api/README.md`](../apps/api/README.md) if you added a module, and an ADR or an amendment
   if it sets a rule or a number that moves money, weight or trust ([adr/README.md](adr/README.md)).
   A schema change also needs an Alembic migration in `apps/api/migrations`; the "Where a change
   goes" table in [repository.md](repository.md) lists the rest.

---

## Differences and open questions found while writing this

Found on 2026-11-22 by comparing the routes with the two TypeScript clients and the tests.

| # | Finding | Resolution |
|---|---|---|
| 1 | The console typed `createSite` and `setSchedule` as returning `host_name` | Fixed: typed without it |
| 2 | The shared client's `Me` type lacked `payouts` | Fixed |
| 3 | `balance_cop` is a decimal, unlike every other `_cop` field | Documented: it is an on-chain balance and may hold fractions of a peso |
| 4 | The console's `incidents(null)` gets the server's default (`open`), never "all" | Documented; no screen passes `null` |
| 5 | `code_invalid` is 422 on participant routes and 401 on operator login | Kept: a failed sign-in is an authentication failure (401); a wrong code while signed in is invalid input (422) |
| 6 | No Spanish text for "being emptied" and "already have an open session" | Fixed in `startErrorMessage` |
| 7 | The WebSocket did not check the `key` claim | Fixed: it checks, like the HTTP routes |
| 8 | The WebSocket stayed open on a session that was already final | Fixed: it sends the state and closes |
| 9 | 500s: demo drop on an unknown session, demo items with the simulator down, registering a container with an unknown or used device | Fixed: 404, 503 and 404/409 |
| 10 | Public `paid_cop` counted advances only | Fixed: it adds what sales paid; the daily chart too |
| 11 | Finishing someone else's session answered 403, revealing it exists | Fixed: 404, as reading it does |
| 12 | `/docs`, `/redoc` and `/openapi.json` are served in production | Fixed: off in production (ADR 0028) |
| 13 | The demo router runs in production and `GET /v1/demo/containers` lists every container's live QR | Decided (ADR 0028): a pilot deployment with real containers runs without the demo router |
| 14 | Plain-string errors without a `code` (section 1) | Open: move them to `{"code", "detail"}` when touched |
| 15 | The edge rate limit's period and source are Traefik's defaults, not checked on the running proxy | Open, M7 |
| 16 | When the `residence` aliases go (ADR 0011) | Done on 2026-11-27 (M23, [roadmap-blocks-3-4.md](roadmap-blocks-3-4.md)): removed once Diego confirmed no one else has the app; recorded in ADR 0011 |