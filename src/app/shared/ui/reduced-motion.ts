import { DestroyRef, inject, signal } from '@angular/core';

/** Preference changes suppress pending feedback too; they never manufacture an arrival. */
export function reducedMotion() {
  const query = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const value = signal(query?.matches ?? false);
  const update = () => value.set(query?.matches ?? false);
  query?.addEventListener?.('change', update);
  inject(DestroyRef).onDestroy(() => query?.removeEventListener?.('change', update));
  return value.asReadonly();
}
