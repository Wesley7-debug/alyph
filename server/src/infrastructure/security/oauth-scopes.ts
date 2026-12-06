/**
 * OAuth scopes are space-delimited, but AT Protocol scopes can contain a
 * namespace plus a space-delimited value (for example
 * `atproto transition:generic`). Check both individual tokens and the raw
 * string so provider-specific scope formats keep working.
 */
export function hasAnyScope(
  grantedScope: string,
  requiredScopes: readonly string[],
): boolean {
  const tokens = new Set(
    grantedScope
      .split(/\s+/)
      .map((value) => value.trim())
      .filter(Boolean),
  );

  return requiredScopes.some(
    (scope) => tokens.has(scope) || grantedScope.includes(scope),
  );
}
