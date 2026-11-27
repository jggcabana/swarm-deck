# SwarmDeck

SwarmDeck is a browser-only control plane for replaying synthetic or recorded
SwarmRelay events. The views derive status, counts and charts from an
ordered event stream through a pure reducer.

**SIMULATION / REPLAY.** Overview, topology, communications and task/lease views
share a header identifying the scenario source. The bundled scenario is original
synthetic data: a fleet controller and three-machine recovery. Replay controls
step, play, pause and reset the ordered events; no real work is dispatched.

**Public GitHub Pages is not published.** This build is for local use.

## Run locally

Use Node.js 26 LTS (pinned in `.nvmrc`) and npm. With nvm, run `nvm install` and
`nvm use` first; nvm-windows users can install and select Node 26 explicitly.

```sh
npm ci
npm start
```

Open `http://localhost:4200`. Only package restore needs external network access;
the application uses local assets and needs no backend or credentials.
On Windows, use `npm.cmd` / `npx.cmd` if PowerShell wrappers fail.

## Static build and local smoke

```sh
npx ng build
pwsh ./scripts/smoke.ps1
```

The build writes static files to `dist/swarm-deck/browser`. The smoke script
requires PowerShell 7 and Node; it serves that directory on an ephemeral loopback
port, checks the HTML, referenced scripts/styles/favicon and synthetic scenario
over HTTP, then stops the server even if a check fails. It needs no backend,
credentials or external requests. This is an HTTP smoke, not a browser render test.

For an interactive check, serve that directory with a local static server and
open its loopback URL. Confirm the shared **SIMULATION / REPLAY** header and
scenario source above all four views, then use Step or Play to populate them.
The app runs from local assets after the package restore.

## Verify

```sh
npm test -- --watch=false
npx ng build
pwsh ./scripts/sync-skills.ps1 -Check
git diff --check
pwsh ./scripts/smoke.ps1
```

Tests use Vitest with jsdom and run without a browser download or watch mode.
The skill mirror check requires PowerShell 7. The production build is written to
`dist/swarm-deck/browser`. CI runs the mirror check, package restore, tests and
production build on Ubuntu.

## License

MIT. See [LICENSE](LICENSE).
