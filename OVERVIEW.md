Monid for Paseo lets you find Monid tools, review what they will cost, and approve individual calls or multi-step workflows without leaving Paseo. It is an independent integration, not affiliated with Monid or Paseo.

Use **Find a Tool** to search the catalog and inspect an endpoint’s inputs and published price. In **Flow**, choose an Oh My Pi (OMP) model to draft a workflow. The board shows each endpoint, its inputs, how results are passed between steps, and the combined estimate. Review the plan before selecting **Run all**. Results and receipts are available in **Saved Flows**.

## Setup

Requires Paseo 0.19.2 or later with plugins enabled and Monid CLI 0.2.0 on the daemon host. Configure a workspace API key with the CLI on that host. The Paseo interface does not ask for the key, and the plugin does not install the CLI. The daemon integration has been tested on macOS with Paseo Desktop and the web app. Flow also requires OMP 19.4.1 or later on the daemon PATH, enabled in Paseo, with a configured model. See the [setup guide](https://github.com/Aniket-508/monid-paseo-plugin#install-and-connect).

## Data and charges

- Catalog queries go to Monid. Flow planning sends the task and inspected catalog details to your selected model provider. OMP runs with no built-in tools, extensions, or MCP servers. The plugin performs the catalog lookups and does not submit Monid runs during planning. Your model provider’s usual usage charges may apply.
- Approved inputs go to Monid and the selected tool providers. A Flow can send values from one step’s results to another provider when the approved plan shows that connection. Only fixed per-call pricing is supported for execution; estimates are not spending caps.
- The daemon stores Flow plans, quoted inputs, and run receipts on the selected host. Opening result links or revealing remote media sends a request to the destination. The plugin uses the credentials already configured in the Monid CLI.
