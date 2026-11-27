// Minimal test-only API surface: the browser app does not depend on Node types.
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
}
