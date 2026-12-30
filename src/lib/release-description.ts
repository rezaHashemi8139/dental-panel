/** What the desktop's `pnpm build` writes at the end of the installer in build/upload. */
export interface ReleaseDescription {
  version: string;
  /** The build was made as a forced update. */
  forced: boolean;
  notes: string;
  /** Installed apps accept only an installer with the right one. */
  signature: string;
  /** Where the installer ends in the file; what follows is not part of it and not uploaded. */
  installerSize: number;
}

/** The last bytes of the file: the description, its length (unsigned, 32 bits, little-endian) and this mark. */
const MARK = "DENTAL-RELEASE-1";
const LENGTH_BYTES = 4;
const MAX_DESCRIPTION_BYTES = 64 * 1024;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Reads the end of an installer; null if it has no description, or none for the system with this key. */
export async function readReleaseDescription(file: Blob, platformKey: string): Promise<ReleaseDescription | null> {
  const footerStart = file.size - LENGTH_BYTES - MARK.length;
  if (footerStart <= 0) return null;
  const footer = await file.slice(footerStart).arrayBuffer();
  if (new TextDecoder().decode(footer.slice(LENGTH_BYTES)) !== MARK) return null;
  const length = new DataView(footer).getUint32(0, true);
  const installerSize = footerStart - length;
  if (length === 0 || length > MAX_DESCRIPTION_BYTES || installerSize <= 0) return null;
  const description = parseDescription(await file.slice(installerSize, footerStart).text(), platformKey);
  return description && { ...description, installerSize };
}

function parseDescription(content: string, platformKey: string): Omit<ReleaseDescription, "installerSize"> | null {
  let json;
  try {
    json = JSON.parse(content);
  } catch {
    return null;
  }
  const version = text(json?.version);
  const signature = text(json?.platforms?.[platformKey]?.signature);
  if (!version || !signature) return null;
  return { version, forced: text(json.minimumVersion) === version, notes: text(json.notes), signature };
}
