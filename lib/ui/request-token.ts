// A request token: only the latest, not cancelled request may apply its result.
export function createRequestTokens() {
  let current = 0;
  return { begin: (): number => ++current, isCurrent: (t: number): boolean => t === current, cancel: (): void => { current++; } };
}
