# SwarmDeck

SwarmDeck is a browser-only control plane for replaying synthetic or recorded
SwarmRelay events. The planned views derive status, counts and charts from an
ordered event stream through a pure reducer.

**Status: in progress.** This initial scaffold displays a dark shell with a
prominent **SIMULATION / REPLAY** label. Event loading, the reducer, replay controls
and operational views are not implemented yet. This is a simulation/replay demo.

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

## Verify

```sh
npm test -- --watch=false
npx ng build
pwsh ./scripts/sync-skills.ps1 -Check
git diff --check
```

Tests use Vitest with jsdom and run without a browser download or watch mode.
The skill mirror check requires PowerShell 7. The production build is written to
`dist/swarm-deck/browser`. CI runs the mirror check, package restore, tests and
production build on Ubuntu.

## License

MIT. See [LICENSE](LICENSE).
