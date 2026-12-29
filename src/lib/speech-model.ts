import { adminClient } from "@/api/client";

/** Below the 1 MB that web servers in front of the API commonly accept. */
const PART_BYTES = 512 * 1024;
/** Unpacking the archive takes the server some seconds. */
const PUBLISH_TIMEOUT_MS = 5 * 60_000;
const FIRST_VERSION = "1.0.0";

const parts = (version: string) => version.split(".").map(Number);

/** Whether `version` (major.minor.patch) is newer than `current`; anything is if there is none. */
export function isNewerVersion(version: string, current: string | undefined): boolean {
  if (!current) return true;
  const [a, b] = [parts(version), parts(current)];
  const i = a.findIndex((n, at) => n !== b[at]);
  return i >= 0 && a[i] > b[i];
}

/** The version suggested for the model after `current`. */
export function nextVersion(current: string | undefined): string {
  if (!current) return FIRST_VERSION;
  const [major, minor, patch] = parts(current);
  return `${major}.${minor}.${patch + 1}`;
}

/** Uploads the model's archive and offers it to the desktop apps; `onProgress` gets whole percents. */
export async function publishSpeechModel(file: File, version: string, onProgress: (percent: number) => void) {
  for (let offset = 0; offset < file.size; offset += PART_BYTES) {
    const data = new Uint8Array(await file.slice(offset, offset + PART_BYTES).arrayBuffer());
    await adminClient.uploadSpeechModelPart({ offset: BigInt(offset), data });
    onProgress(Math.floor(((offset + data.length) / file.size) * 100));
  }
  await adminClient.publishSpeechModel({ version }, { timeoutMs: PUBLISH_TIMEOUT_MS });
}
