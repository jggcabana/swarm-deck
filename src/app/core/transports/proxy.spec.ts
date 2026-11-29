import { readFileSync } from 'node:fs';

describe('Local relay proxy boundary', () => {
  afterEach(() => vi.unstubAllEnvs());
  async function proxyRequest() {
    const path = '../../../../proxy.conf.mjs';
    const config = (await import(path)).default['/relay/**'];
    let handler!: (request: { removeHeader: (name: string) => void; setHeader: (name: string, value: string) => void }) => void;
    config.configure({ on: (_: string, callback: typeof handler) => { handler = callback; } });
    const headers = new Map([['authorization', 'browser-supplied']]);
    handler({ removeHeader: name => { headers.delete(name); }, setHeader: (name, value) => { headers.set(name, value); } });
    return { config, headers };
  }
  it('strips browser authorization and injects only the server-side synthetic test credential', async () => {
    vi.stubEnv('SWARM_RELAY_OPERATOR', 'synthetic-operator');
    const { config, headers } = await proxyRequest();
    expect(config.target).toBe('http://127.0.0.1:5080');
    expect(config.rewrite('/relay/events?after=1')).toBe('/events?after=1');
    expect(headers.get('authorization')).toBe('Bearer synthetic-operator');
  });
  it('forwards no authorization when the server variable is absent', async () => {
    vi.stubEnv('SWARM_RELAY_OPERATOR', '');
    expect((await proxyRequest()).headers.has('authorization')).toBe(false);
  });
  it('pins serving to localhost and smoke to the demo build with a live-code leak check', () => {
    const config = JSON.parse(readFileSync('angular.json', 'utf8')).projects['swarm-deck'].architect;
    expect(config.serve.options.host).toBe('localhost');
    expect(config.build.configurations.demo.fileReplacements[0].with).toBe('src/environments/environment.demo.ts');
    const smoke = readFileSync('scripts/smoke.ps1', 'utf8');
    expect(smoke).toContain('npx ng build -c demo'); expect(smoke).toContain('relay/events|LiveSource');
  });
});
