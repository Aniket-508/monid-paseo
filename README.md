# Monid for Paseo

A community plugin for browsing the [Monid catalog](https://monid.ai/tools), reviewing estimated costs, and approving individual calls or multi-step workflows in Paseo. Requires Paseo 0.19.2 or later.

![Monid Flow board in Paseo awaiting approval for two free searches](assets/flow-board.png)

[View rich search results](assets/rich-results.png) · [Watch the demo](assets/monid-demo.mp4)

## Install and connect

1. On the **daemon host**, install the pinned CLI and add a workspace API key from the [Monid dashboard](https://app.monid.ai/access/api-keys) in your own terminal:

   ```sh
   npm install -g @monid-ai/cli@0.2.0
   monid keys add
   ```

2. Enable plugins for the host in **Paseo → Settings → Plugins**. Install from the public Git repository:

   ```sh
   paseo plugin add git:Aniket-508/monid-paseo-plugin
   ```

   To develop locally, use `paseo plugin install /absolute/path/to/monid-paseo-plugin` instead.

3. Allow this plugin in the Paseo app and open **Monid** from the sidebar.

The CLI needs to be on the daemon's PATH. For a custom installation, set `MONID_CLI_PATH` to its absolute executable path in the daemon's environment before starting it. The app does not collect API keys; the CLI reads its own login.

## Quote and run

Open **Find a Tool** and search the catalog. Cards show published pricing, health, and typical run time when Monid reports them. Select a tool and fill in the form; switch to **Raw JSON** for advanced inputs (`body`, `queryParams`, and/or `pathParams`). **Create quote** is free. Only fixed per-call pricing is supported for execution; other endpoints can still be inspected.

**Approve and run** submits the saved input once. Quotes expire after 30 minutes. A changed estimate or Monid workspace requires a fresh quote. The receipt shows the Monid run ID, status, result, and actual charge when reported. If submission can't be confirmed, check Monid run history before trying again; the plugin will not retry it automatically.

Recognized results render as cards in the receipt and in chat. You can still inspect the original output as JSON. When recording a quote or receipt, hide workspace names and run IDs using its privacy control; the approval price and result contents remain visible.

For a supported agent, opt in at launch with `--label monid/enabled=true` (for example, `paseo run --label monid/enabled=true "Use Monid to find and quote a tool for my task"`). The agent can call the free `monid_discover`, `monid_inspect`, and `monid_quote` tools. The quote appears in its conversation for you to approve. No paid tool is exposed to the agent by this plugin.

## Flow

Open **Monid → Flow**, choose an Oh My Pi (OMP) model, and describe a task with two or more steps. Flow requires OMP 19.4.1 or later on the daemon PATH, enabled in Paseo. Planning runs OMP without built-in tools, extensions, or MCP servers. The plugin performs free Monid catalog searches and inspections between model calls. Your model provider’s normal usage may apply. Review the inputs, bindings, and combined estimate before selecting **Run all**.

Independent steps run in parallel. A dependent step waits for the earlier result it is wired to; if the upstream step or binding fails, it will not make an unapproved substitute run. Use **Show result** for each receipt. **Saved Flows** reopens earlier plans and receipts. If Paseo stops tracking an approved Flow, check the existing receipts and Monid run history; nothing is automatically resubmitted.

## Pricing and privacy

- Monid quotes are estimates, not provider-enforced spending caps. Approved requests are sent to Monid and its tool provider and can charge your prepaid Monid workspace.
- The daemon stores the exact quoted inputs and run receipts under `$PASEO_HOME/plugin-data/monid`. Only enter inputs you're comfortable keeping on that host.
- Result links open only when selected. Showing a remote media preview makes a request to the provider's URL from the app.
- Paseo plugins are trusted code. This approval gate covers runs submitted through this plugin, not an agent's independent Monid access.

## Development

```sh
npm ci
npm run typecheck
npm test
paseo plugin reload monid
```

## Registry submission

Place English screenshots with sample data in `assets/` and add their paths to `media` in `paseo-plugin.json`. Put the Flow board screenshot first; it becomes the listing thumbnail. Crop or redact account details, workspace names, run IDs, and any private inputs. An MP4 or WebM demo can follow the images.

Push the tested version and screenshots to GitHub. On a test host, reinstall from Git with `--ref` set to the pushed tag or commit and verify the plugin is `running`. Submit that same source to the [Paseo plugin registry](https://github.com/getpaseo/plugins/issues/new?template=submit-plugin.yml) under **Orchestration** and **Utils**. The reviewer pins the approved commit.

This is an independent integration, not affiliated with Paseo or Monid. MIT; see [LICENSE](LICENSE).

The [Monid icon](https://monid.ai/android-icon-192x192.png) identifies the service and is not part of the plugin's MIT license.
