<div align="center">

  <!-- Drop the Monid lockup (light + dark) into docs/assets/ and uncomment:
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/Monid_Lockup_White.svg" />
    <img src="docs/assets/Monid_Lockup_Blue.svg" height="44" alt="Monid logo" />
  </picture>
  -->

  # Monid for Paseo

  **Say it once. Your agents pick the tools, wire them together, and ask before anything runs.**

  A community plugin that connects Paseo — and the Claude Code, Codex, OpenCode, Pi, OMP, Cursor, and other agents it runs — to 4,300+ third-party tools and APIs from 111+ providers through Monid: maps, local reviews, web search and scraping, market data, live news, people and company enrichment, and image, video, and voice models.
  Discovery, schema inspection, and planning are free. Runs are pay-per-call from one prepaid Monid balance with no per-provider sign-ups or subscriptions, and nothing runs until you approve.

  <sub>POWERED BY <a href="https://paseo.sh">PASEO</a> &nbsp;·&nbsp; COMMUNITY THIRD-PARTY PLUGIN &nbsp;·&nbsp; VERSION 0.1.0</sub>

  <br /><br />

  [What it does](#what-it-does) &nbsp;·&nbsp; [Install](#install) &nbsp;·&nbsp; [Pricing and privacy](#pricing-disclosure-and-privacy)

</div>

<br />

<!-- Screenshots go in docs/assets/ and get referenced here once the UI exists.
![Flow in Paseo: one sentence laid out as parallel wired API steps waiting for approval](docs/assets/flow-board.jpg)
-->

## Powered by Paseo

Monid for Paseo is a community-built integration for the Paseo desktop, web, and mobile clients. It bundles the Monid agent skill, free quoting tools, a local spend guard, and native Paseo surfaces built on the Paseo plugin SDK: workspace and agent panels, composer pills, timeline cards, settings screens, and a native balance source in Paseo's Usage pane.

Instead of configuring dozens of separate API keys, accounts, and MCP servers, the agents Paseo runs discover and call tools at runtime from one Monid workspace while showing you what will run and what it will cost before anything executes.

## What it does

| | |
| --- | --- |
| **Flow**<br />Describe a task in plain English. The agent plans the steps, wires tools from different providers in parallel on a live board, and waits for one approval. Results open cleanly as they land and finish as a single readable spread. | **Studio**<br />Write one prompt, pick two to four image or video models with their prices, and send them as one plan so every take comes back side by side. |
| **Find a tool**<br />Browse live categories or search the full catalog from a panel. Compare providers side by side, inspect live health and usual run times, fill a generated input form with real-time price estimates, and pin tools you reuse. | **Quote cards and spend guard**<br />Before a paid run starts, the agent quotes it with the endpoint, input, price estimate, health, typical run time, and projected balance. Local hooks block unquoted runs unless you approved the card or set a per-chat allowance. |

### Live results in the panel and chat

Structured results draw natively inside Flow and chat: interactive maps with linked pins and place photos, customer reviews, news stories, posts, products, generated images and video, and sortable tables.

### Side-by-side model comparison in Studio

Pick two to four image or video models from different providers, check the combined estimate up front, and confirm once to compare every output side by side.

### Quiet mode, spend tracking, and per-chat allowances

- **Pay-per-call pricing with upfront quotes.** Searching tools, inspecting schemas, and planning a Flow are free. Each paid run draws per call from your prepaid Monid balance and reports its actual charge when finished.
- **Per-chat allowances.** Under any quote card you can let that chat spend up to `$0.01`, `$0.05`, or `$0.25` without asking for 24 hours (capped at `$5`). Anything open-ended or above what remains still asks first.
- **Balance pane and status chip.** Track your balance and recent runs in a composer pill and in Paseo's native Usage pane, and stop stoppable runs mid-flight. Toggle **Hide amounts** to mask prices, balances, and spend while screen sharing.

## Install

Enable plugins on your daemon first: **Settings → Plugins → Enable plugins**. Then install from Git:

```sh
paseo plugin add git:Aniket-508/monid-paseo
```

Or open **Settings → Plugins**, paste `git:Aniket-508/monid-paseo` into **Plugin source**, and select **Install plugin**.

The plugin installs into one daemon and its UI runs on every client connected to that daemon — desktop, web, iOS, and Android. If the sidebar items are missing, check that **Enable plugins** is on, the plugin reports `running` in `paseo plugin ls`, and you are viewing the host it was installed into.

After registry approval it becomes a one-liner:

```sh
paseo plugin add Aniket-508/monid-paseo
```

### Connect your Monid account (CLI or MCP)

The bundled Monid skill drives either of two transports:

| Transport | Setup | Notes |
| --- | --- | --- |
| **CLI** (default, required for Desktop views) | With your agreement the agent installs `@monid-ai/cli` (exact pinned version). Create an API key at [app.monid.ai/access/api-keys](https://app.monid.ai/access/api-keys) and add it yourself in your own terminal with `monid keys add`. | Supports writing large outputs to files so they do not fill chat context. Required for the panels (Find a tool, Studio, Flow, balance, and quote estimates). |
| **MCP** (optional) | The plugin injects the hosted server automatically (`agent.open.before` → `mcpServers.monid`). | Uses OAuth 2.1 (PKCE) with no local API key. |

MCP endpoint injected by the plugin:

```text
https://mcp.monid.ai/v1   (OAuth)
```

## Pricing, disclosure, and privacy

```text
Your Paseo daemon  ->  local plugin backend & spend guard (free CLI reads & quote checks)
                   ->  Monid CLI / hosted MCP (only after your approval)
                   ->  Monid (api.monid.ai / mcp.monid.ai)  ->  third-party tool providers
```

Monid ([monid.ai](https://monid.ai)) is a **paid third-party tool marketplace**. Before installing, know how billing, credentials, and network traffic work:

- **Pay-per-call billing.** Discovering tools, inspecting schemas, and laying out plans are free. Running a tool spends your prepaid Monid workspace balance on a pay-per-call basis. The skill requires the agent to state the tool, input, and price and get your explicit approval in the same turn before every paid run and before releasing any provisioned resource (irreversible). Workspace budgets and run caps can be set at [app.monid.ai](https://app.monid.ai).
- **Third-party network calls.** When you run a tool, your request and any files you ask the agent to upload are sent to Monid (`api.monid.ai`, `mcp.monid.ai`, `sfs.monid.ai`) and forwarded to the provider running that tool. Map results load street tiles from OpenStreetMap, and result cards load provider-returned `https` image and video links directly in the renderer.
- **Stored credentials.** The CLI stores your Monid API key in its own local config. You add the key yourself in your own terminal (`monid keys add`). The skill never asks you to paste a key into chat, and the plugin never reads your API key. The MCP transport uses OAuth tokens. Paseo plugin settings are host-side JSON, not a credential vault, so the plugin stores only non-secret preferences there.
- **Free quoting tools.** `monid_quote` and `monid_plan` read published prices from Monid and save quotes locally. Neither can start a paid run.
- **Spend guard.** Local hooks (`agent.permission.before`, `agent.turn.after`) deny unquoted or over-budget paid runs. Confirmed quote cards pass once, unconfirmed quotes route to the provider's approval prompt, and unquoted runs are blocked. It is a guard against skipped quotes, not a sandbox.
- **Allowances and telemetry.** Per-chat allowances are created only by you, stored locally, expire after 24 hours, and are capped at `$5`. Pinned tools, quiet mode, and saved flows stay in plugin metadata/storage. The plugin has no server of its own and sends no telemetry.

## What is in this repo

```text
paseo-plugin.json       Paseo plugin manifest (id: monid)
index.client.tsx        client entry: registers panels, pills, timeline cards, settings
index.server.ts         server entry: registers hooks, usage source, and RPCs
client/                 React Native UI: Flow, Studio, balance pill, quote cards, settings
server/                 daemon-side: Monid CLI/MCP calls, spend guard hooks, balance watcher
shared/contracts.ts     shared types (Quote, Run, Balance, GuardPolicy)
lib/monid/              vendored Monid core: client, auth, quotes, guard, meter
assets/                 plugin icon + screenshots
docs/assets/            README logos + screenshots
tests/                  unit tests for quote estimates, quote store, results, and spend guard
```

## Development and checks

Install the dev dependency for typechecking, then typecheck and load:

```sh
npm install            # adds @getpaseo/plugin for local typechecking
npm run typecheck
paseo plugin install /absolute/path/to/monid-paseo
paseo plugin ls        # expect "running"
paseo plugin logs monid
```

Source changes take effect only after a reload:

```sh
paseo plugin reload monid
```

Run tests:

```sh
npm test               # unit tests (offline, once implemented)
```

## Links

- Monid Dashboard: [app.monid.ai](https://app.monid.ai)
- Monid API keys: [app.monid.ai/access/api-keys](https://app.monid.ai/access/api-keys)
- Monid Tool catalog: [monid.ai/tools](https://monid.ai/tools)
- Monid CLI: [github.com/monid-ai/cli](https://github.com/monid-ai/cli)
- Paseo: [paseo.sh](https://paseo.sh) · [github.com/getpaseo/paseo](https://github.com/getpaseo/paseo)

<br />

<div align="center">
  <strong>Monid for Paseo</strong><br />
  <sub>4,300+ tools, one approval away.</sub>
</div>

<br />

> **Community third-party plugin**
>
> This is an independent, unofficial community third-party plugin. It is not official and is not affiliated with, endorsed by, sponsored by, or associated with [Paseo](https://paseo.sh), [getpaseo](https://github.com/getpaseo), or [Monid](https://monid.ai). Paseo and Monid (including the Monid wordmark and Astrid mark) are names and trademarks belonging to their respective owners.

## License

MIT. See [LICENSE](LICENSE).
