# Vendored SwarmViz packages

`swarmviz-{core,relay,elements}-0.0.0.tgz` are `npm pack` outputs of `@swarmviz/core`, `@swarmviz/relay` and `@swarmviz/elements`, packed from the swarm-viz checkout at commit **4384615** (main). They exist so `npm ci` works in hosted CI and the Pages build, where no sibling swarm-viz checkout exists. `package.json` points the three dependencies here, and an `overrides` entry makes the `@swarmviz/core` that elements and relay require resolve to the vendored core (no registry lookup).

## Refresh

1. In the swarm-viz checkout: `npm run build`.
2. `npm pack -w packages/<name> --pack-destination <deck>/vendor/swarmviz` for core, relay and elements.
3. In Deck: `npm install` (regenerates the lockfile; restore unrelated lockfile churn such as dropped `libc` fields), then `npx ng build` and `npx ng build -c demo`.
4. Update the commit above.

## Replacement

These tarballs are replaced by registry packages after SwarmViz is published with `npm publish`; then delete this directory and the `overrides` entry.
