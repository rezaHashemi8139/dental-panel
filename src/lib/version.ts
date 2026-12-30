const parts = (version: string) => version.split(".").map(Number);

/** Whether `version` (major.minor.patch) is newer than `current`; anything is if there is none. */
export function isNewerVersion(version: string, current: string | undefined): boolean {
  if (!current) return true;
  const [a, b] = [parts(version), parts(current)];
  const i = a.findIndex((n, at) => n !== b[at]);
  return i >= 0 && a[i] > b[i];
}

/** The version after `current`; `first` if there is none. */
export function nextVersion(current: string | undefined, first: string): string {
  if (!current) return first;
  const [major, minor, patch] = parts(current);
  return `${major}.${minor}.${patch + 1}`;
}
