# ADR 0051: Everyone finds their part: welcome emails by role, a guide, a bar per person, the app on GitHub

- Status: accepted (2026-11-30)
- Decided by: Diego pointed out that the deployed parts were disconnected: "no hay manera de que la
  gente que la use sepa que existe" (2026-11-30). Claude listed the gaps and proposed a guide, a bar
  that depends on who is signed in, and a welcome email when someone gets a part. Diego agreed to
  all of it, asked to use Resend "activamente" for new users according to their role, and chose
  GitHub releases for the app "por ahora, porque aún no está en Google Play". Claude designed the
  rules below. Diego confirmed them on 2026-11-30: "confirmo el adr, sube la rama, despliega y
  publica el apk".

## Context
By block 4 every party had a place: participants, collectors and merchants in the Android app,
collection centers in the portal at `/center` ([ADR 0048](0048-center-portal.md)), operators in the
console at `/console` ([ADR 0014](0014-operator-accounts.md)), the Safe's signers at
`/multisig` ([ADR 0040](0040-keys-guardian-and-multisig.md)), hosts by the monthly email
([ADR 0046](0046-host-monthly-report-goals-and-rankings.md)). Nothing led anyone to theirs:

- No page linked to the app. It was handed over as a file.
- The portal and the multisig page were linked from nowhere. The console was in the hackathon's
  menu, shown to every visitor under "Operación".
- The same menu sent collectors and merchants to "Próximamente" pages, although their screens had
  been in the app since [ADR 0012](0012-collection-and-bags.md) and [ADR 0029](0029-closed-loop-payments.md).
- Naming someone collector, merchant, operator or center staff told them nothing. The only email
  they could get was a sign-in code, and only after finding the page on their own.
- The only documentation was `docs/`, written for whoever works on the code.

## Decision
- **A welcome when someone gets a part** (`apps/api/src/zyrcle_api/welcome.py`). Each says what the
  part is, where it lives and how to get in, with one link:

  | Who | When | Channels | Link |
  |---|---|---|---|
  | Participant | the account's first verified email: created on the web (ADR 0050), or a phone account adding its recovery email | email | the guide, `#participantes` |
  | Collector | named, or switched on again | email if the account has one; push if the app registered for it | `#recolectores` |
  | Merchant | the same | the same | `#comercios` |
  | Operator | added, or switched on again | email | `/console` |
  | Center staff | added, or switched on again | email | `/center` |
  | Report recipient | an address starts receiving a host's monthly report | email | `#instituciones` |

  They are written to the existing outboxes (`email_message`, `notification`) in the transaction
  that grants the part, so a grant that rolls back sends nothing. The push is `role_granted` on the
  `account` channel and opens Cuenta, where the collector's and merchant's buttons are: it works
  with the APKs already installed. A part granted again on the same day is welcomed once (the dedupe
  key carries the date). A participant's welcome and a report recipient's are sent once ever.
  Without a Resend key nothing is sent and nothing fails.
- **The console says who was told.** Every grant answers `notified`: the channels used
  (`["email", "push"]`, or `[]`), or for a host's reporting, the addresses told. The console shows
  it in the confirmation. `[]` reads "No pudimos avisarle: díselo tú", because then it is the
  operator's job.
- **A guide at `/guia`**, in Spanish, for everyone who is not writing code: one section per party
  (participants, collectors, merchants, institutions, centers, the team), how to install the APK,
  how to verify a certificate, and which emails Zyrcle sends. The welcome emails link to its
  section ids, so those ids are kept. `/collectors` and `/marketplace` redirect to their sections.
- **A bar per person.** The public part is the same for everyone: the guide, the sites and
  certificates, the app. Then each person sees their own place, read from the sessions this browser
  already holds: Reciclar for a participant, the portal for center staff, the console for an
  operator. Nothing is granted by this: the page behind a link still asks the server. The footer
  lists every door, the portal and the console included, because it is the map. The landing's bar
  gets "Guía", and its footer the same doors.
- **The app is a GitHub release** until it is on Google Play. Every APK goes up as the repository's
  latest release, its asset always named `zyrcle.apk`, so one link always serves the newest:
  `https://github.com/diegowritescode/zyrcle/releases/latest/download/zyrcle.apk`
  (`ZYRCLE_ANDROID_APK_URL` in the API, `ANDROID_APK_URL` in the web).
  `apps/mobile/scripts/release-apk.sh` publishes one. It checks Expo's signing key as
  `build-apk.sh` does ([ADR 0043](0043-android-builds-on-the-mac.md)), tags it `android-<versionCode>`, and writes the install steps and
  the file's SHA-256 into the notes. The guide says not to uninstall before updating, because that
  erases the account's key on the phone.

## Found on the way
Code emails are wiped from the outbox once sent, and dropped once expired. The list of their kinds
named `code_verify`, `code_recover` and `code_operator`. The center portal's codes (`code_center`,
ADR 0048) and the participants' web codes (`code_resident`, ADR 0050) came later and were never
added, so their codes stayed readable in `email_message` after they were sent. Every kind that
starts with `code_` is now a code.

## Consequences
- Resend's free plan sends 100 emails a day. Welcomes are a handful per grant, but a pilot that
  signs up a whole course on its first morning could reach the limit. Codes then wait until the
  quota resets, because the worker retries at midnight UTC. The plan has to be watched on the first
  day of a pilot.
- The APK is public on GitHub, as the code already is. It carries nothing that is not in every
  build: Firebase's client file and Sentry's DSN are public by design.
- `/guia` describes the product, so a change in how a party works changes the guide in the same
  commit. That is the rule `docs/` already follows ([ADR 0025](0025-documentation-as-code.md)).
- A link in the bar can appear from a stale session in storage until the page behind it asks the
  server. It shows a link, never data.
- No iPhone app exists. The guide says so, and points iPhone users to the web.
