/**
 * Tidies a pasted DATABASE_URL: trims whitespace and one pair of surrounding quotes.
 * Anything else (e.g. a whole `psql '...'` command) stays invalid on purpose.
 */
export function normalizeDbUrl(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  let v = value.trim();
  if (v.length >= 2 && (v[0] === '"' || v[0] === "'") && v.at(-1) === v[0]) v = v.slice(1, -1).trim();
  return v;
}

export function isPostgresUrl(value: string | undefined): boolean {
  return /^postgres(ql)?:\/\/\S+$/.test(normalizeDbUrl(value) ?? "");
}

/** Shape of an invalid value for logs, without revealing it. */
export function describeDbUrl(value: string | undefined): string {
  if (!value) return "empty";
  const v = value.trim();
  const shape = /^psql\b/.test(v)
    ? "a psql command, not a URL"
    : /^postgres(ql)?:\/\//.test(v)
      ? "a postgres URL with spaces or line breaks inside"
      : /^[a-z][a-z0-9+.-]*:\/\//i.test(v)
        ? `a ${v.split(":")[0].toLowerCase()}:// URL`
        : "not a URL";
  return `${shape} (${value.length} characters)`;
}
