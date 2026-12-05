# monid-paseo

Monid plugin for [Paseo](https://paseo.sh) — quotes, spend guard, and model comparison for coding agents.

**Status:** scaffolding. Manifest + directory structure only; functional contributions land in later phases.

## Layout

```
paseo-plugin.json      plugin manifest
index.client.tsx       client entry (UI contributions)
index.server.ts        server entry (hooks, RPCs, usage source)
client/                React Native UI (panels, pills, timeline cards, settings)
server/                daemon-side logic (Monid client, auth, hooks, watcher)
shared/                contracts shared by client and server
lib/monid/             vendored Monid core (client, auth, quotes, guard, meter)
assets/                icon + screenshots
```

## Dev

```bash
npm install            # adds @getpaseo/plugin dev dependency for typechecking
npm run typecheck
paseo plugin install /absolute/path/to/monid-paseo
paseo plugin ls        # expect "running"
```

## Roadmap

1. Balance pill + native Usage source (`registerUsageSource`)
2. Flow panel + quote/timeline cards
3. Run launch + MCP injection (`agent.open.before`)
4. Spend guard (`agent.permission.before`) + notifications
5. Studio panel + mobile polish
