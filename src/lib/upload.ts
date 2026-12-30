/** Below the 1 MB that web servers in front of the API commonly accept. */
const PART_BYTES = 512 * 1024;
/** Publishing an upload, which the server checks or unpacks first, takes it some seconds. */
export const PUBLISH_TIMEOUT_MS = 5 * 60_000;

/** Sends a file in parts, one after the other; `onProgress` gets whole percents. */
export async function uploadInParts(
  file: Blob,
  send: (part: { offset: bigint; data: Uint8Array<ArrayBuffer> }) => Promise<unknown>,
  onProgress: (percent: number) => void,
) {
  for (let offset = 0; offset < file.size; offset += PART_BYTES) {
    const data = new Uint8Array(await file.slice(offset, offset + PART_BYTES).arrayBuffer());
    await send({ offset: BigInt(offset), data });
    onProgress(Math.floor(((offset + data.length) / file.size) * 100));
  }
}
