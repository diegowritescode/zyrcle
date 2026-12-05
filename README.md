<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/mark-on-dark.svg" />
  <img src="apps/web/public/favicon.svg" width="76" alt="Zyrcle" />
</picture>

# Zyrcle

**Recycling that pays, and proves it.**

Smart containers weigh every deposit. An Avalanche L1 pays the person who recycled within seconds,
and every kilo is traced to the buyer who paid for it.

[![CI](https://github.com/diegowritescode/zyrcle/actions/workflows/ci.yml/badge.svg)](https://github.com/diegowritescode/zyrcle/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live-zyrcle.deviego.xyz-17301f)](https://zyrcle.deviego.xyz)
[![Android](https://img.shields.io/github/v/release/diegowritescode/zyrcle?label=android&color=2e7d32)](https://github.com/diegowritescode/zyrcle/releases/latest)
[![Avalanche L1](https://img.shields.io/badge/chain-own%20Avalanche%20L1-e84142)](docs/infrastructure.md)
[![Decision records](https://img.shields.io/badge/decision%20records-52-6a8f3a)](docs/adr/README.md)
[![License](https://img.shields.io/badge/license-proprietary-555)](LICENSE)

🏆 **First place, Avalanche Hackadev 2025.** Rebuilt since then from a one-day prototype into a full
platform.

[**Live demo**](https://zyrcle.deviego.xyz) · [Documentation](docs/README.md) ·
[Architecture](docs/architecture.md) · [Decisions](docs/adr/README.md) ·
[Android app](https://github.com/diegowritescode/zyrcle/releases/latest/download/zyrcle.apk)

<img src="docs/assets/readme/social-preview.png" alt="Zyrcle: recycling that pays, and proves it. The loop from a weighed deposit to ZYR paid, collected, sold and split on chain, around a ZYR coin" width="100%" />

</div>

## What it does

Most recycling programs ask people to trust that their bottle ends up somewhere good. Zyrcle shows
it. Each deposit is weighed by the container itself and paid on the spot. The material is followed
to the collection center that buys it, and when the pesos reach the bank the rest of the money is
split on chain among everyone who made it happen.

| Who | What they get | Where |
|---|---|---|
| **People who recycle** | An advance in ZYR (1 ZYR = 1 Colombian peso) seconds after each deposit, the rest when the material is sold, and their own impact | Android app, or the web |
| **Collectors** | The containers that need emptying first, bags weighed by the container's own scale, and 15 % of every sale of their bags | Android app |
| **Campus stores** | Payment by QR, paid partly in ZYR and partly in cash when a balance falls short, and ZYR turned into pesos by bank transfer | Android app |
| **Institutions** | A dashboard per campus, a monthly impact certificate anyone can verify, UI GreenMetric data, and 10 % of each sale | Web and email |
| **Collection centers** | A portal to register each purchase with their own scale's weight and a photo of the ticket | Web |
| **Operators** | One console for requests, reviews, incidents, sales, bank matching, certificates and payouts | Web |

Anyone can ask for a part: from the app's first screen, or from the web for institutions and
collection centers. An operator approves each request, and the person gets a welcome email that
says where their part lives.

## How the money moves

```mermaid
flowchart LR
    D["Deposit<br/>weighed by the container"] -->|advance in seconds| P((Person))
    D --> C["Collector bags it<br/>container weighs each bag"]
    C --> B["Collection center buys it<br/>pays in pesos"]
    B --> K["Pesos reach the bank<br/>operator confirms the match"]
    K --> T{{"Treasury on ZyrcleChain<br/>mints only against pesos in the bank"}}
    T -->|65 %| P
    T -->|15 %| CO((Collector))
    T -->|10 %| I((Institution))
    K -->|10 %| O((Operations))
    P -->|pays with a QR| S((Campus store))
    S -->|redeems| R["Bank transfer<br/>ZYR retired"]
```

Every ZYR in circulation stands for a peso in the bank. The Treasury contract refuses any mint that
would break that, and a peso that leaves by transfer retires its ZYR.

## Screens

<table>
  <tr>
    <td valign="top"><img src="docs/assets/readme/dashboard.jpg" width="430" alt="An institution's recycling dashboard" /><br/><sub><b>Institution dashboard.</b> Kilos verified by the containers and pesos paid, per campus.</sub></td>
    <td valign="top"><img src="docs/assets/readme/certificate.jpg" width="430" alt="An impact certificate verified in the browser" /><br/><sub><b>Impact certificate.</b> The browser recomputes its Merkle root and checks it against the chain and the IPFS copy.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/assets/readme/console.jpg" width="430" alt="The operator console's requests tab" /><br/><sub><b>Operator console.</b> Requests from institutions, collection centers, collectors and stores, approved or rejected with a reason.</sub></td>
    <td valign="top"><img src="docs/assets/readme/app-start.jpg" width="205" alt="The app's first screen" /> <img src="docs/assets/readme/app-home.jpg" width="205" alt="The app's home screen" /><br/><sub><b>Android app.</b> The first screen asks what you came for; the balance is in pesos.</sub></td>
  </tr>
</table>

## Built to be trusted

- **Money that cannot be invented.** Only seed capital and sales confirmed against the bank statement
  raise the Treasury's backing. Advances are capped per deposit and per person per day.
- **Weights that cannot be faked cheaply.** Containers sign every message with their own key, in
  sequence. Container, collection and bag mass balances open an incident when grams go missing.
- **Accounts without seed phrases.** Each person's ZYR lives in a smart account their phone's key
  controls. Payments are relayed without gas, and a lost phone is recovered by email after a
  48-hour wait the owner can cancel.
- **No single key rules the chain.** A 2-of-3 Safe holds every admin power of ZyrcleChain: minting
  rights, deployers, fees, validators and contract roles.
- **Impact anyone can check.** Certificates count only material that reached a buyer, claim each
  gram once, anchor their root on chain and keep a permanent copy on IPFS.
- **Personal data kept small.** Bank accounts are sealed with AES-256-GCM under a key that never
  touches the database, and every full view is recorded.
- **Operated like production.** Images are pinned by digest, every migration runs after a backup,
  encrypted copies leave the server nightly, and error reports, uptime checks and rate limits are on.

## By the numbers

- **52 decision records**, each with its context, the alternatives and who decided
  ([docs/adr](docs/adr/README.md)).
- **165 API tests and 30 browser journeys**: every party's flow against the whole system, in CI on
  each pull request.
- **47 contract tests** in Foundry, with fuzzing and invariants on the Treasury.
- **9 CI jobs**: API, web, mobile, shared client, contracts, device protocol, infrastructure
  scripts, images, end to end.
- **44 tables and 21 migrations**, each documented and reversible.
- **1 blockchain of its own**: ZyrcleChain, an Avalanche L1 on Fuji with native ZYR.

## Tech

![Python](https://img.shields.io/badge/Python_3.13-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_17-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![MQTT](https://img.shields.io/badge/MQTT-660066?style=flat-square&logo=mqtt&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?style=flat-square&logo=react&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![Expo](https://img.shields.io/badge/Expo_58-000020?style=flat-square&logo=expo&logoColor=white)
![Solidity](https://img.shields.io/badge/Solidity_0.8.30-363636?style=flat-square&logo=solidity&logoColor=white)
![Foundry](https://img.shields.io/badge/Foundry-1C1C1C?style=flat-square)
![Avalanche](https://img.shields.io/badge/Avalanche_L1-E84142?style=flat-square&logo=avalanche&logoColor=white)
![Safe](https://img.shields.io/badge/Safe_multisig-12FF80?style=flat-square&logo=safe&logoColor=black)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)
![Traefik](https://img.shields.io/badge/Traefik-24A1C1?style=flat-square&logo=traefikproxy&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white)
![Sentry](https://img.shields.io/badge/Sentry-362D59?style=flat-square&logo=sentry&logoColor=white)
![IPFS](https://img.shields.io/badge/IPFS-65C2CB?style=flat-square&logo=ipfs&logoColor=white)
![Claude](https://img.shields.io/badge/Claude_API-D4A27F?style=flat-square&logo=anthropic&logoColor=white)

## Repository

```
apps/api          FastAPI backend: deposits, the device link, collection, sales and settlement,
                  payments, certificates, requests, the console's routes, workers, the CLI
apps/web          React web app: the 3D landing, the guide, dashboards, the console, the portals
apps/mobile       Expo app for people who recycle, collectors and campus stores
packages/client   API client, SIWE, QR codes and labels shared by web and mobile
packages/protocol The signed device protocol, shared by the API and the simulator
device/simulator  A simulated container: scale, distance sensor, metal detector, camera, lock
chain             Treasury, AccountFactory and smart accounts (Foundry); Safe v1.4.1 vendored
infra/l1          ZyrcleChain: genesis, validator, scripts, addresses, signed Safe proposals
deploy            The production stack, the deploy script, backups on and off the server
e2e               Every party's journey in a real browser (Playwright)
docs              Architecture, flows, API, database, operation, security, decision records
```

## Run it locally

The backend, with its broker, database and tests ([apps/api/README.md](apps/api/README.md)):

```bash
cd apps/api
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt -r requirements-dev.txt
dev/mosquitto/make-passwd.sh && docker compose -f dev/compose.yml up -d
.venv/bin/alembic upgrade head && .venv/bin/pytest -q
```

The contracts:

```bash
cd chain && forge soldeer install && forge test
```

The whole system in a browser: chain, API, simulator, web and the app's web export
([e2e/README.md](e2e/README.md)):

```bash
(cd apps/web && npm ci) && (cd apps/mobile && npm ci) && (cd e2e && npm ci)
e2e/stack/up.sh && e2e/stack/apps.sh && (cd e2e && npx playwright test)
e2e/stack/down.sh
```

Everything else, part by part: [docs/repository.md](docs/repository.md).

## Documentation

| I want to | Read |
|---|---|
| Understand what Zyrcle is and how its parts fit | [Architecture](docs/architecture.md) |
| Follow a deposit, a sale or a payment step by step | [Flows](docs/flows.md) |
| Call the API | [API reference](docs/api.md) |
| Know every table and who writes it | [Database](docs/database.md) |
| Deploy, operate or rebuild it | [Infrastructure and runbooks](docs/infrastructure.md) |
| See what is protected and how | [Security](docs/security.md) |
| Know why something is the way it is | [Decision records](docs/adr/README.md) |
| See how it got here | [History](docs/history.md) |

<details>
<summary><b>Status, stage by stage</b></summary>

| Stage | Scope | State |
|---|---|---|
| Rebuild, phases 0 to 2 | Monorepo and CI; the deposit session over MQTT with a container simulator; ZyrcleChain v2 (own Avalanche L1, native ZYR = 1 COP), the Treasury and advances paid on chain | done, live on Fuji |
| Rebuild, phase 3 | Resident app (Expo): deposit, wallet, history, hourly turns, push notifications, lost-phone recovery with smart accounts | done; Android builds on the Mac since 2026-11-25 ([ADR 0015](docs/adr/0015-android-builds.md), [ADR 0043](docs/adr/0043-android-builds-on-the-mac.md)) |
| v1 block 1 (M1 to M4) | Hosts and sites, collection into bags weighed by the container, sale and settlement, operator console | deployed ([roadmap](docs/roadmap-v1.md)) |
| v1 block 2 (M5 to M7) | Impact certificates with a permanent copy on IPFS, campus merchants with QR payments and redemptions, pilot readiness | deployed |
| Block 3 (M8 to M17) | Journeys tested in CI, deploys pinned by digest, error reports and an uptime check, encrypted off-site backups, rate limits, collection centers with their prices, scale tickets read from a photo, bank statement matching, the guardian's own key, and a 2-of-3 Safe holding every admin power | deployed 2026-11-23 ([roadmap](docs/roadmap-blocks-3-4.md)); error reports on since 2026-11-26, off-site copies and the guardian's key since 2026-11-29; ticket reading waits for the Anthropic key |
| Block 4 (M18 to M23) | What each party sees: participant, collector, host, merchant, a collection center portal | deployed 2026-11-26 to 2026-11-29 ([ADR 0041](docs/adr/0041-participant-timeline-impact-and-where-to-spend.md), [0042](docs/adr/0042-collector-fill-alerts-and-earnings.md), [0045](docs/adr/0045-merchant-accounting-export.md), [0046](docs/adr/0046-host-monthly-report-goals-and-rankings.md), [0048](docs/adr/0048-center-portal.md)) |
| Landing, brand and web sign-in | The 3D scroll landing, the new mark and type, participants signing in on the web with an emailed code | deployed 2026-11-29 ([ADR 0049](docs/adr/0049-new-landing-and-brand.md), [ADR 0050](docs/adr/0050-participants-sign-in-on-the-web-with-an-emailed-code.md)) |
| Everyone finds their part | Welcome emails by role, the guide at `/guia`, a bar per person, the Android app on GitHub releases | deployed 2026-12-01 ([ADR 0051](docs/adr/0051-everyone-finds-their-part.md)) |
| Asking for a part | Requests from the app and the web, the app's first screen, encrypted bank accounts, institutions paid in pesos, paying part in ZYR | deployed 2026-12-01 (`88cda50`, migration 0021, app `android-5`, [ADR 0052](docs/adr/0052-asking-for-a-part.md)); the bank and custody keys are not placed yet ([runbook 9.16](docs/infrastructure.md#916-turn-on-bank-accounts-and-institutions-payouts)) |

The demo runs on Avalanche Fuji with simulated containers: ZYR has no real value there. Real money
waits for legal review, Google Play and the hardware ([ADR 0028](docs/adr/0028-pilot-readiness.md)).

</details>

## From a hackathon to a platform

Zyrcle won first place at Avalanche Hackadev 2025 as a one-day build. The hackathon code is kept at
tag [`v0-hackathon`](https://github.com/diegowritescode/zyrcle/tree/v0-hackathon), and the original
repositories, [zyrcle-backend](https://github.com/diegowritescode/zyrcle-backend) and
[zyrcle-frontend](https://github.com/diegowritescode/zyrcle-frontend), are archived. Since November
2026 it has been rebuilt here with its own chain, a signed device protocol, smart accounts, a
multisig, an app, a console and the documentation to run it. [History](docs/history.md) tells how.

## License

Proprietary, all rights reserved. The code is public to be read and evaluated, not reused: see
[LICENSE](LICENSE). Third-party libraries keep their own licenses.
