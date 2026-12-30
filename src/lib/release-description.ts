/** What the desktop's `pnpm build` writes to build/update/release.json about the installer beside it. */
export interface ReleaseDescription {
  version: string;
  /** The build was made as a forced update. */
  forced: boolean;
  notes: string;
  /** The installer's file name. */
  file: string;
  /** Installed apps accept only an installer with the right one. */
  signature: string;
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Reads a release.json; null if it is not one, or has no installer for the system with this key. */
export function parseReleaseDescription(content: string, platformKey: string): ReleaseDescription | null {
  let json;
  try {
    json = JSON.parse(content);
  } catch {
    return null;
  }
  const installer = json?.platforms?.[platformKey];
  const version = text(json?.version);
  const file = text(installer?.file);
  const signature = text(installer?.signature);
  if (!version || !file || !signature) return null;
  return { version, forced: text(json.minimumVersion) === version, notes: text(json.notes), file, signature };
}
