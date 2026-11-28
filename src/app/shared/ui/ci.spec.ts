import { readFileSync } from 'node:fs';

it('runs the pinned Impeccable detector after the build without ignoring its failure exit', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  expect(workflow).toMatch(/run: npx ng build\s+- name: Impeccable detector\s+run: npx --yes impeccable@4\.11\.1 detect --github src\//);
  expect(workflow).not.toMatch(/continue-on-error|impeccable[^\n]*(?:\|\||exit 0)/);
});
