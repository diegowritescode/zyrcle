# History

How Zyrcle got from a one-day hackathon build to what is in this repository, with the decisions
taken at each step. Each decision since November 2026 has an [ADR](adr/README.md); the hackathon's
were never written down and are reconstructed here from the code at tag `v0-hackathon`.

```mermaid
timeline
    title Zyrcle
    2025-05 : Hackathon build (one day) : First place and most side prizes
    2025-05 : ZyrcleChain v1 created on Fuji, never used by the app
    2026-06 : Revival - dependencies modernised, contracts rebuilt from their ABI
    2026-11-21 : Monorepo and CI (phase 0) : ZyrcleChain v2 live on Fuji : Deposit cycle (phase 1) : Treasury (phase 2)
    2026-11-22 : Live demo (phase 5) : Resident app with Expo (phase 3) : Turns, push, lost-phone recovery : v1 roadmap and block 1 (hosts, collection, sales, console) : Block 2 built (certificates, pilot readiness, campus payments)
    2026-11-23 : Block 2 deployed : Block 3 built and deployed (tests, deploys, monitoring, backups, rate limits, centers, tickets, bank statements) : Admin powers moved to a 2-of-3 Safe
    2026-11-24 : Block 4 starts - M18 participant and M19 collector built
    2026-11-25 : APKs built on Diego's Mac : M18 and M19 deployed (00:55 UTC on the 26th)
    2026-11-26 : Sentry DSNs placed : One-minute API outage from sentry-sdk 3, fixed by a version cap : A phone's push fixed by a restart; Cuenta shows the registration
    2026-11-27 : The API's dependencies locked : A version code per APK : M21 merchant export and M20 host report, goals and ranking figures built : Diego confirms ADRs 0044 to 0046; deployed at 15:08 UTC : M23, the old residence names removed, deployed at 20:41 UTC
    2026-11-28 : Dependabot's pull requests - new GitHub Actions, nginx 1.31 (deployed on the 29th)
    2026-11-29 : Encrypted backups leave the server for R2 : M22 the collection center portal : The admin key leaves the server : The guardian gets its own key : New landing, mark and web sign-in by emailed code
    2026-11-30 : Everyone finds their part - welcome emails by role, the guide at /guia, a bar per person (deployed on 12-01) : First public APK on GitHub, android-4 : The documentation audited against the code : Asking for a part - requests, a first screen, encrypted bank accounts, institutions paid in pesos, part payments (deployed on 12-01, android-5)
```

## 2025: the hackathon

Built in one day (3 to 5 May 2025) by Diego's team, in two repositories (`zyrcle-frontend` and
`zyrcle-backend`). It won first place and most side prizes, for its technical depth.

**What it was.** A residence dashboard, a recycling page with QR scanning, a collectors' route map, a
marketplace of certificates and an event history, in React with Vite, Tailwind, shadcn/ui and 3D
models. The backend (FastAPI) answered with hard-coded data, except `POST /api/iot/contenedores`,
which wrote to a JSON file without authentication.

**Decisions of that build, reconstructed from the code** (none were recorded at the time):

| Decision | Where it shows | What happened to it |
|---|---|---|
| Avalanche, Fuji C-Chain (chain id 43113) for the contracts | `apps/web/src/lib/network.ts` | Replaced by the project's own L1 (ADR 0002) |
| Three contracts: ZyrcleToken (ERC-20), ZyrcleCertificate (ERC-721), ZyrcleCore | `contracts/`, `deployments.json` | Lost and rebuilt from their ABI in 2026; removed in the rebuild (ADR 0019) |
| An own L1, ZyrcleChain v1, created and converted to an L1 on 4 May 2025 | P-Chain records | Never used by the app; its validator stopped when its fee balance ran out |
| Carbon-credit certificates as NFTs, images on IPFS through Pinata | `VITE_API_PINATA_ENV` | The secret sat in a public `VITE_*` variable. The idea returns as impact certificates (roadmap M5), with their copy on IPFS through Pinata again (ADR 0027, amendment) and the key kept on the server |
| Route optimisation for collectors with Gemini | `apps/api/services/gemini.py` | Not carried over; route optimisation is out of v1 scope. The key was rotated |
| The container: scale, sensors and infrared to check the material, opened from the app at a booked turn | Pitch and design only | Never built. The rebuild simulates it with the same protocol a real one will use (ADR 0016) |

**Economic model, as Diego described it.** The money comes from selling the material to a collection
center, which pays per material and kilo. Those pesos enter the chain and fill the reward pool. The
2025 design stopped where the collector unloads at the collection center; nobody had worked out how
to close the chain from there.

## June 2026: revival

On 11 June 2026 Diego revived both repositories (commits `106095a`, `3842980`): modern dependencies,
a working QR scanner, a network guard for the wallet, contract addresses and ABIs in one place, and
the three contracts rebuilt from the frontend's ABIs with Hardhat and OpenZeppelin 5 and deployed to
Fuji. The backend moved to FastAPI with Pydantic v2 on Python 3.13. It still served mock data.

## 21 November 2026: the rebuild starts

- **Monorepo.** Both repositories imported with their history into one (ADR 0001), tagged
  `v0-hackathon` at the import point. Architecture document and first ADRs written (`278fe00`).
- **Phase 0, cleanup.** API security holes closed and weights returned as grams (`c6c3a6b`); the
  web app's generator leftovers removed and its broken flows fixed (`6b0bb27`); CI for API, web and
  contracts (`41d58f5`). Goal and approach: ADR 0016.
- **ZyrcleChain v2 on Fuji** (ADR 0002): genesis, validator container and runbook (`0a29a42`),
  P-Chain work with `platform-cli` because Avalanche CLI 1.9.7 broke against AvalancheGo v1.15
  (ADR 0021), live the same evening (`d5798be`). Chain id 20261121, native coin ZYR, 1 ZYR = 1 COP.
- **Phase 1, the deposit cycle** (`af6b0d3` to `7d788df`): the signed device protocol
  (`docs/device-protocol.md`, ADR 0005), a simulator that speaks it, and the deposit-session backend
  with Postgres and MQTT. The hackathon API moved to `apps/api-legacy`.
- **Phase 2, the Treasury** (ADR 0007, ADR 0003): a contract that mints ZYR only against recorded
  pesos, and the backend paying advances through an outbox (`f45fd93`, `dda7ab5`). Deployed on Fuji
  with 1,000,000 COP of simulated seed capital (ADR 0023, `5080e3e`).

## 22 November 2026

- **Phase 5, the live demo.** Production stack on the VPS, images by commit SHA, idempotent deploy
  script (ADR 0020, `ed642e8`). The hackathon web app, with its design kept (ADR 0018), wired to the
  new API (`6467976`). The minimal demo page and the legacy API removed (`9c0b705`), then the
  Hardhat contracts (`fa1f0d1`, ADR 0019). Proprietary license (ADR 0017).
- **Phase 3, the resident app.** `packages/client` shared by web and mobile (`018b6ca`, ADR 0024);
  the Expo app with an embedded wallet (`b38e1f2`, ADR 0006). Diego tested it in Expo Go on Android.
- **Turns and push** (`f06078f` to `29e783c`): hourly slots with walk-ins (ADR 0009) and push
  notifications through an outbox and Expo (ADR 0008).
- **Lost-phone recovery** (`9f4395e`, `6490d28`): smart accounts with a guardian and a 48-hour wait,
  identity proven by an email code sent with Resend (ADR 0010). AccountFactory deployed on Fuji
  (`bd757af`). Deployed to production with Diego's approval.
- **Android build** (ADR 0015): EAS project and Firebase for push (`0bff9b4`). The first APK
  re-registered its push token ten times a second, which made the app slow; fixed, and the APK
  shrank from 132 to 67 MB by dropping x86 code (`f01b8e5`).
- **v1 roadmap** (`90738d0`, ADR 0026): one university campus closing the loop, delivered in two
  blocks that Diego reviews. Hosts get a share of each sale and impact certificates; tradable carbon
  credits wait for v2.
- **Block 1** of v1, built and verified locally, then pushed:
  - M1, hosts and sites (`34db0fe`, ADR 0011);
  - M2, collection with bags weighed by the container (`65b83b2`, ADR 0012);
  - M3, sale, bank match and settlement with a host share (`0b3d2d8`, ADR 0013);
  - M4, operator accounts and the console (`51ebd58`, ADR 0014).
- **Documentation** as part of the code (ADR 0025): decision log with who decided each record
  (`2a40718`), decisions from before the log recorded as ADRs 0016 to 0024, this history, the
  flows, the API, the database and the infrastructure. Writing them turned up a dozen bugs and
  gaps, fixed the same day (migration `0009`, the settlement of advances paid by the first
  Treasury, the WebSocket key check, clearer errors).
- **Block 1 deployed** with Diego's approval: Treasury with the host share on Fuji, migrations
  `0005` to `0008`, the demo turned into a university with two campuses, Diego's console account.
  The fixes found while documenting followed (migration `0009`). The two original repositories
  were archived.

## 22 November 2026, evening: block 2 of v1, built locally

- **M5, impact certificates** (`1dec632`, ADR 0027): monthly per host or site, sold material only,
  EPA WARM v16 factors, one claim per gram, the Merkle root anchored on ZyrcleChain and verified in
  the browser.
- **M7, pilot readiness** (`bce7113`, ADR 0028): backups with a restore check, health and email
  alerts, consent under Ley 1581 with the policy and terms as drafts, API docs off in production,
  Slither review ([security.md](security.md)).
- **M6, spending on campus** (`b393faa`, ADR 0029): merchants, QR payments signed by the phone and
  relayed without gas, redemptions of ZYR for pesos, and a Treasury with redemptions (to deploy).
- **Certificates on IPFS** (ADR 0027, amendment): Diego recalled that the 2025 project kept
  certificates on IPFS through Pinata and chose to bring that back. Each certificate is now pinned
  as a JSON document and its CID is anchored with the root, so it can be checked without Zyrcle.

## 23 November 2026: block 2 deployed

Just after midnight, with Diego's approval, naming each step: the commits pushed to `main`; a
database backup checked by restoring it; Treasury v3 with redemptions deployed on ZyrcleChain
(`0xd7052201140224018b123ecFF7b83B4251790Aeb`) and the simulated seed recorded again; migrations
`0010` to `0013` and the images of `a3f395e` deployed; 20 ZYR of gas each for the oracle and
operator keys; the two earlier Treasuries taken off the NativeMinter allow list; the daily backup
installed in cron. Diego placed the Pinata JWT on the server himself.

## 23 November 2026: block 3 built and deployed

Diego asked for everything missing, for every party and for the engineering, in two large blocks.
Claude proposed the split and the order, and Diego confirmed it the same day (ADR 0030,
`e068f14`). The [roadmap](roadmap-blocks-3-4.md) has what each milestone built.

- **A quiet chain is not a stalled one** (`d69b62c`, ADR 0028, amendment). On the night of the
  block 2 deploy the alert "no block for 10 minutes" fired on a healthy chain: ZyrcleChain makes a
  block only when there is a transaction. The warning now needs work that has waited for the chain
  as long as the last block is old, and the health report asks the validator node itself
  (`/ext/health`).
- **Block 3, built in one session** (`a5e49fb` to `e328ac4`): every party's journey tested in a
  browser in CI (M8, ADR 0031), deploys pinned by digest and backed up before migrating (M9,
  0032), error reports and an uptime check (M10, 0033), encrypted off-site backups (M11, 0034),
  rate limits (M12, 0035), modules split by responsibility (M13, 0036), prices per collection
  center (M14, 0037), scale tickets read from a photo with Claude (M15, 0038), the bank statement
  matched to sales and redemptions (M16, 0039), and the guardian's own key with the multisig
  designed (M17, 0040).
- **Block 3 deployed.** Diego confirmed every record, said who would sign the multisig (his
  MetaMask, his phone and a paper key) and authorized the merge and the deploy (`ac09179`):
  migrations `0014` to `0016`, images pinned by digest and recorded in `deploy/history.log`.
- **The multisig code** followed the same day with his approval (`48fd1d1`): Safe v1.4.1, the
  `zyrcle-api safe` commands and the web app's `/multisig` signing page.
- **The handover** (`fd05fa7`, ADR 0040, amendment). With his approval the Safe
  `0x607c011C6921eA75C1e38223a5E5514eDbA7E43b` was deployed on ZyrcleChain with his Core wallet,
  his phone's MetaMask and a paper key, threshold two. He signed both proposals, with Core on the
  multisig page and with the paper key on the command line. Since 2026-11-23 the Safe holds all
  eight admin powers of ZyrcleChain, and the L1 admin key that held them all has none. The signed
  proposals are kept in `infra/l1/safe/`.
- **A lost lid-open update** (`c2e0d67`, 2026-11-24). The browser journey in CI caught the deposit
  page stuck on "Abriendo la tapa…". The session's live socket read the state and only then
  subscribed to updates, so a lid that opened in between was announced to nobody, and the page,
  which only polls while the socket is down, waited forever. The socket now subscribes first. A
  test races a change against every read; with Diego's approval it was deployed the same night.

## 2026-11-24 and 25: block 4 starts

Diego asked what code was left and chose to start block 4 with the two parties who use Zyrcle every
day in the pilot: "listo, empieza con eso" (2026-11-24).

- **M18, the participant** ([ADR 0041](adr/0041-participant-timeline-impact-and-where-to-spend.md)).
  Each deposit shows its steps from the lid to the settlement: deposited, verified, advance,
  collected, sold (to whom) and paid (how much on top of the advance). A push when the material is
  sold, and the existing one when the share is paid. "Mi impacto" counts verified and sold kilograms
  and the CO2e of what was sold, with the certificates' factors. Merchants got a campus, a place,
  hours and what they sell, and a public list: "Dónde gastar" on the web and in the app.
- **M19, the collector** ([ADR 0042](adr/0042-collector-fill-alerts-and-earnings.md)). Collections
  keep the fill sensor's reading, so an emptied container no longer shows full (the site dashboard
  had that bug). A push to the host's collectors when a container passes 80 %, once until it is
  emptied; collectors may belong to one host. The collection screen lists the containers fullest
  first and what each collection paid, split among the collections that filled each bag.
- Migration `0017`. 130 backend tests and the 19 browser journeys pass, which now check the steps
  after a sale, the impact, the collector's board and the merchant in "Dónde gastar".
- **Decisions confirmed** on 2026-11-25 ("si, confirmo, documenta todo"): a deposit counts as sold
  when the ticket is recorded, since a recorded sale cannot be deleted; no second push when the
  advance already covered the share; personal CO2e only on what was sold and called indicative; one
  fill alert per container until it is emptied; collectors without a host see every host; a bag's
  collector share split by grams; merchants' place and hours as free text.
- Built on the branch `block4-m18-m19`. Merged into main and deployed on 2026-11-26 at 00:55 UTC
  (evening of the 25th in Colombia) with Diego's approval: "autorizo unir la rama a main y
  desplegarla en produccion". Commit `72a875b`, migration 0017 behind a fresh backup. The app's
  changes reach phones with the next Android build (M23).

Still waiting for Diego: the backup bucket and its `age` key, the Anthropic key, the guardian's own
key (runbook 9.13), installing the new Android build, the legal review, Google Play and the chain for
real money. M20 to M23 of block 4 are planned.

## 2026-11-25: APKs built on the Mac

Diego asked to build the APKs on his Mac, reusing what his other Expo project does there: "quiero
que compilemos nuestros propios apks aqui en la mac". The Mac already had the toolchain (Java 21,
Android's command-line tools, the SDK and the NDK). The other project calls Gradle directly and
signs with Android's debug key; Zyrcle cannot, because the APKs on the phones carry the key Expo
keeps, Android installs updates only with the same key, and uninstalling would erase each phone's
key. So the build runs EAS's own runner on the Mac (`eas build --local`), which fetches Expo's key
for the duration of the build ([ADR 0043](adr/0043-android-builds-on-the-mac.md)). Diego confirmed
it the same day: "confirmo el adr".

The first build took about 8 minutes and gave a 68 MB APK, signed with the same key as the last
cloud APK. Its own check said the Firebase app ID was missing when it was there: `aapt2 … | grep
-q` under `pipefail` fails when grep stops reading early. The checks now read each tool's output
whole, and were tried on the local APK, the last cloud APK and a copy signed with the debug key,
which they refuse. That APK includes M18 and M19, so it waits for the backend deploy.

## 2026-11-26: Sentry turned on, and a one-minute outage

Diego created the Sentry organization and its three projects, and placed each DSN where its part
reads it: the API's in `deploy/.env` on the server, the web's as a GitHub repository variable, and
the app's as an EAS variable with visibility sensitive. The checks compared the DSNs without
printing them, and caught the API's DSN pasted into the web's variable; Diego replaced it.

When the API restarted with its DSN it crashed on start: `TypeError: Unknown option
'send_default_pii'`. The image installs the newest version of each Python library, and sentry-sdk
3.0.1 had just moved that option to `data_collection`; the Mac and CI had 2.75, and the only test of
the start replaced `sentry_sdk.init`. The API was started again without the DSN about a minute later.
The fix caps sentry-sdk below 3 and adds a test that calls the real `init` with a DSN; an image built
with it starts Sentry (2.77.0). That the API image has no lock file is now a known gap
([infrastructure.md](infrastructure.md), section 10).

With Diego's approval ("si, autorizo subir los commits y desplegar") the fix went to production at
05:36 UTC as commit `0d41852`, with the web image that carries its own DSN. A test error sent from
the API reached Sentry. The APK built the same day carries the app's DSN.

## 2026-11-26: the phone that said "Activadas" and got no push

Diego installed the APK built on the Mac and tried the whole cycle. The app had started a new
account: Android showed the app installed from scratch that night, so the old one had been
uninstalled first, which erases the phone's key (the signing key was not the cause). Approving that
account's deposits in the console gave no push. The server had queued them and skipped them: it had
no token for the account, and the app had not sent one in two hours of use.

The device log, read over wireless debugging, showed why: Google services on the phone answered every
token request with `SERVICE_NOT_AVAILABLE`, while the network, the Firebase configuration (tested
from the Mac) and the app were fine. A restart of the phone fixed it; the token reached the server
and a deposit's payment push arrived. The app had said "Activadas" the whole time, because it shows
the OS permission, and the failure only reached the console. Cuenta now shows whether the phone is
registered, or which step failed and why, with a retry button and a report to Sentry (`9e69e26`).

## 2026-11-27: one block overnight

Diego asked for the remaining work in one block, in the order Claude proposed, and went to sleep.
On the branch `block4-m20-m21`:

- **The API's dependencies are locked** ([ADR 0044](adr/0044-api-dependencies-locked.md)). The
  image had taken the newest release of every Python library, which is how sentry-sdk 3 crashed
  the API the day before. `apps/api/requirements.txt` now pins all of them with their hashes, at
  the versions production ran (checked against the running image with `pip freeze`), and
  `scripts/lock.sh` updates it on purpose.
- **Each APK gets its own version code.** EAS raises it on every build, Cuenta shows it as
  "compilación N", and Sentry receives it with each report.
- **M21:** merchants export their charges and redemptions as Excel or CSV, from the app and the
  console ([ADR 0045](adr/0045-merchant-accounting-export.md)).
- **M20:** hosts that opt in get the previous month's certificate by email, as a PDF with a QR, in
  the first days of each month; goals per site with a comparison on the host's panel; and an Excel
  workbook for UI GreenMetric's Waste questionnaire
  ([ADR 0046](adr/0046-host-monthly-report-goals-and-rankings.md)).

M22 (the collection center's portal) waits for a center that wants it, and M23 (removing the old
`residence` routes) for Diego to confirm that no phone runs an older APK.

In the morning Diego confirmed the four decisions and approved the deploy ("confirmo los adrs y
autorizo unir a main y desplegar"). The branch went to `main` as `67684e3`; CI and the release
passed, and `deploy.sh` backed up the database, ran migration `0018` and started the new images at
15:08 UTC. The API came back healthy with no errors in its log, the public progress endpoint and
the export and workbook routes answered (the last two refuse a request without a login), and the
web bundle carries the new screens. Production has no certificate yet, so the PDF was checked only
in the tests. The APK with version code 2 is meant to be installed after this deploy.

Diego then said no one else has Zyrcle installed ("nadie más lo tiene, haz M23"), so the
`residence` aliases kept since [ADR 0011](adr/0011-hosts-and-sites.md) were removed: the two old
routes answer 404 and the old fields are no longer sent. The page address `/residence` on the web
still leads to `/sites`. With Diego's approval ("si, autorizo subirlo a main y desplegar") it went
to production at 20:41 UTC as `47e7fee`, with a backup first and no migration; production answered
404 on both old routes and sent none of the old fields.

## 2026-11-28: the update pull requests

Diego asked for Dependabot's pull requests #2 and #3 to be reviewed and merged. #3 moved the
GitHub Actions to their new major versions; their release notes break nothing the workflows use.
It was brought up to date with `main`, passed all nine CI jobs, and went to `main` as `a46645d`;
the release that followed built and published both images with the new actions. #2 was closed
with Diego's approval: it moved Python from 3.13 to 3.15 and Node from 22 to 26, and the API image
no longer built because the lock file holds the hashes of the Python 3.13 files. Dependabot now
skips those version jumps ([ADR 0032](adr/0032-deploys-pinned-recorded-and-backed-up.md),
amendment). #4, which moved Postgres from 17 to 19, was closed the same way: a new major version
needs the database dumped and restored, so Dependabot skips those too. Under the new rules
Dependabot opened #5 at once, with only nginx from 1.29 to 1.31; it passed all nine CI jobs and
was merged with Diego's approval. With his approval ("si, despliega 66f3f00 a producción") the
images of `66f3f00` went to production on 2026-11-29 at 00:43 UTC, with a backup first and no
migration: the web app is served by nginx 1.31.7, every page and security header answered as
before, and the four demo containers came back online.

## 2026-11-29: backups leave the server

Diego set up the off-site copies of [ADR 0034](adr/0034-encrypted-off-site-backups.md) himself,
following a step-by-step guide: a Cloudflare R2 bucket `zyrcle-backups` with lifecycle and lock
rules (30 days for `db/`, 84 for `keys/`), a token for that bucket only, and an `age` key pair made
on his Mac. He placed the five `OFFSITE_*` settings on the server and ran `offsite.sh`. They were
checked without printing any value. The first restore drill passed: the copy downloaded from R2
decrypted on the Mac to the exact bytes of the server's dump, and it restored into a throwaway
database at migration `0018`. The drill also found a bug in `backup.sh --check`, which asked a
socket that the image's temporary init server already answers, before the database exists; it now
waits over TCP and removes its container when it fails. With Diego's approval ("si, programa el
cron y sube todo a main") the daily copy runs from cron at 03:40 UTC.

Diego then confirmed [ADR 0047](adr/0047-node-26.md) and asked for the move to Node 26 to be
merged and deployed ("confirmo el adr 0047, une la #6 y despliega"). Pull request #6 went to
`main` as `da7343f` after its nine CI jobs passed, and production ran it from 02:57 UTC, with a
backup first and no migration. The same deploy brought the fixed `backup.sh --check` to the server.

## 2026-11-29: the collection center portal

M22 was planned to wait for a real collection center. Diego asked to start it anyway ("empecemos
con lo del m22"), so it was built against test centers ([ADR 0048](adr/0048-center-portal.md),
proposed). A center's staff sign in at `/center` with an emailed code and register a purchase from
a phone: the bags, the weight on their own scale, the pesos paid and a photo of the ticket. They
never see Zyrcle's weight, so their scale stays an independent check. The purchase is a draft
until an operator accepts it, which records the sale through the same code as the console's form,
or returns it with a reason the center sees. Writing the first test found that the draft was
saved before the photo it points to; the photo is now flushed first. On a phone the page header
hides the center's name, so the greeting carries it. 143 API tests and 23 browser journeys pass,
three of them new.

Diego confirmed the ADR and asked for it to be merged and deployed ("confirmo el adr 0048, sube la
doc, une la #7 y despliega"). On `main` as `12c0af2`, one API test failed once: the check that an
advance is never paid twice read the payout while the app's own worker was still sending it. It
passed on a re-run, and the test was fixed afterwards to wait for the payout to settle. Production
ran `12c0af2` from 03:53 UTC, with a backup first and migration `0019`; the portal answers at
`/center`, its routes refuse a request without a token, and the four demo containers came back
online. The first nightly off-site copy had gone out at 03:40 UTC.

## 2026-11-29: the admin key leaves the server

The L1 admin key had held no power since the Safe took them on 2026-11-23, only the genesis gas
float. With Diego's approval ("manda los ZYR a mi Core y borra la llave") the float, 47.62 ZYR, went
to his Core wallet, one of the Safe's owners, and the key file was deleted from the VPS after its
offline copy was checked to be identical ([ADR 0040](adr/0040-keys-guardian-and-multisig.md),
amendment). The command line on the VPS first needed its virtualenv refreshed from the locked
requirements: it lacked `openpyxl`, added in M21. Hot keys are now topped up from the Core wallet,
and `safe exec` is paid by the operator key.

## 2026-11-29: the guardian gets its own key

The last key that shared a job was the oracle's, which was also the guardian of the residents'
accounts. With Diego's approval ("si, hagamos lo de la llave del guardián") runbook 9.13 ran: a new
key on the VPS, copied to the offline inventory, a Safe proposal signed with the paper key and with
Core, 10 ZYR of gas from Core, and the execution paid by the operator key. The factory now names
`0xd77a…75C7` and the API relays with it. Writing the new path into `deploy/.env` first left a
literal `$HOME` in it; it was corrected to the absolute path before compose read it, and the
runbook now says so. The deploy of `7a7370b` at 05:21 UTC carried the change.

## 2026-11-29: a new landing, a new mark, and signing in with an email

Diego asked for a landing that would impress a university: a 3D story that moves with the scroll.
It was researched (references from award sites, recycling and payments), built as a separate page,
reviewed, given 2D scroll illustrations and a mobile pass, and then he asked to make it the
official one at `/`, replacing the hackathon home, with a new logo and type for the whole
platform, the app included (ADR 0049). The hackathon look of ADR 0018 ends there; its palette and
copy rules stay. In the same request he asked whether a crypto product needs a sign-in; he chose
an emailed code, which signs people in or up without passwords while the account keeps belonging
to a key (ADR 0050). Until then the web created a wallet for every visitor and showed its address.

Diego confirmed both records and asked for the branch and its pull request ("confirmo las adr 0049
y 0050, sube la rama con su PR"); CI passed, and he set the repository variable for the pilot's
WhatsApp and asked to merge and deploy ("une la #8 y despliega"). Production ran `c4a10bf` from
16:52 UTC, with a backup first and migration `0020`. The VPS checkout had the guardian proposal
`infra/l1/safe/3-guardian.json` as an untracked file, identical to the committed one, which stopped
`git checkout`; it was moved to `~/backups/zyrcle/moved/`. In the live site Chrome reported one
font blocked by the Content-Security-Policy: Vite had inlined a JetBrains Mono subset under 4 KB
(Cyrillic, never shown) as a `data:` URL, which `default-src 'self'` refuses. Fonts are no longer
inlined, and CI checks the built CSS for it. Diego also saw that the landing's illustrations no longer stayed
on screen while the text scrolled past them: the prototype set `overflow-x: hidden` on the page's
body, and scoped under `.landing` it made that element a scroll container, where nothing sticks.
It is `overflow-x: clip` now, and the landing's end-to-end test checks it.
Both fixes were merged as `e86a171` and deployed at 17:21 UTC with Diego's go-ahead ("sube la
rama, abre pr y mergea y despliega").

He then asked to replace the sections below the 3D scene with something more visual, told with the
scroll ("quiero algo más dinámico, visual... puro scroll, impactante"). A first version grew a root
and a vine down the page. He turned it down the same day: the sideways scene held the scroll at each
title, its dark background in the middle broke the page, and roots are not what Zyrcle is about.
The version he chose uses the ring of the mark for every scene, on the light theme until the pilot
(amendment to ADR 0049). Two traps from building it: Framer Motion hands opacity and transforms that
follow a scroll value to the browser's own scroll timeline, which measured the pinned scenes wrongly
and faded things out, so each scene's progress goes through a plain function first; and on SVG
elements Framer sets opacity as an attribute, which any CSS opacity overrides.
The ring went to production as `572d02d` at 18:31 UTC, after CI passed on the pull request and on
`main`, with a backup first; the live site showed no console errors and the WhatsApp button in place.

## 2026-11-30: everyone finds their part

Diego saw that the deployed parts did not lead to each other: there was no central guide for
the web, and nobody could know the console existed unless they built it. He asked to use Resend
actively, welcoming each new person according to their role, and to publish the app on GitHub
"por ahora, porque aún no está en google play" ([ADR 0051](adr/0051-everyone-finds-their-part.md)). One block built it:

- the API welcomes whoever gets a part, by email and, for collectors and merchants, by push,
  written in the same transaction as the grant; each grant answers `notified`, so the console
  says whether the person was told or the operator has to tell them (`376e465`);
- the web has a guide at `/guia` with a section per party, and its bar shows each person their
  own places and nobody else's; the hackathon's "Próximamente" pages became redirects to the
  guide (`a8a03ca`);
- `apps/mobile/scripts/release-apk.sh` publishes an APK as the latest GitHub release, always
  named `zyrcle.apk`, so the link in the guide and the emails never changes (`822be1c`).

Writing the welcomes found a leak: the sign-in codes of the center portal and of the web were
left readable in the email outbox after sending, because only three named kinds were blanked.
Every kind that starts with `code_` is blanked now. Diego confirmed the record and asked to ship
it ("confirmo el adr, sube la rama, despliega y publica el apk"): pull request #11 passed CI,
the release `android-4` was published at 23:58 UTC, and the images of `aacc8a8` went to
production on 2026-12-01 at 00:03 UTC, with a backup first and no migration.

## 2026-11-30: asking for a part

Diego asked whether the documentation was all up to date. It was not: an audit against the code
found about 150 statements left behind, most of them lists that span modules, and fixed them
(pull request #12). It also found that tapping a collector's fill alert or a merchant's payment
notice opened nothing: their screens were missing from the app's allow list.

Reading the guide, Diego saw it never said how to become a collector or a store, nor that the app
comes first, and asked whether the admin had any way to know who to add. There was none.
Checking it also showed that merchants' bank accounts were stored nowhere, and that an
institution's 10 % went in ZYR to an address it does not have. He decided the answers in
[ADR 0052](adr/0052-asking-for-a-part.md):

- requests from the app and from the web, approved or rejected in a new console tab;
- a first screen in the app that asks what the person came for, shown once to everyone ("que la
  vean todos una vez");
- bank accounts "cifrado de preferencia": AES-256-GCM under a key only the server holds;
- institutions paid in pesos by default through a custody key that reuses the merchants'
  redemption, with their campus store's account as the option ("A con B opcional");
- paying part of a purchase in ZYR and the rest in cash or Nequi, outside Zyrcle.

The block was built in one go, the app and the web by two agents in parallel against an API
contract fixed first. CI caught a test that had been waiting for this date: the journey asked for
"this month's" certificate in the runner's time zone, and at 03:37 UTC on December 1 it was still
November in Bogotá. Diego confirmed the record ("ok, confirmo el adr, continuemos, con todo eso");
pull request #13 passed CI, and the images of `88cda50` went to production on 2026-12-01 at
04:18 UTC, with a backup first and migration `0021`. The release `android-5` followed. The bank
key and the custody key wait for Diego (runbook 9.16): until then no one is asked for a bank
account, and transfer-paid institutions' shares wait.

## Where the old things are

| What | Where |
|---|---|
| The hackathon code, as imported | tag `v0-hackathon` |
| The two original repositories | `github.com/diegowritescode/zyrcle-frontend`, `zyrcle-backend`: archived on 2026-11-22, each with a notice pointing here |
| Hackathon contracts (2026 rebuild of them) | Fuji C-Chain, addresses in `contracts/deployments.json` at tag `v0-hackathon` |
| ZyrcleChain v1 (2025) | Fuji P-Chain, inactive |
| Treasury before the host share | `0xB843946A42F2791B8b932F8c0205C9D277E351B1` on ZyrcleChain v2, replaced on 2026-11-22 by `0xBc5035341C075CBd75508ff1a3a5EC0241e58201` (ADR 0013) |
| Treasury before redemptions | `0xBc5035341C075CBd75508ff1a3a5EC0241e58201`, replaced on 2026-11-23 by `0xd7052201140224018b123ecFF7b83B4251790Aeb` (ADR 0029). Both old ones are off the NativeMinter allow list |
| ZyrcleChain's admin powers before the Safe | Held by the single L1 admin key until 2026-11-23; since then by the 2-of-3 Safe `0x607c011C6921eA75C1e38223a5E5514eDbA7E43b`, with the signed handover proposals in `infra/l1/safe/` (ADR 0040) |
