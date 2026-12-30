import { adminClient } from "@/api/client";
import { PUBLISH_TIMEOUT_MS, uploadInParts } from "@/lib/upload";

/** Uploads the model's archive and offers it to the desktop apps; `onProgress` gets whole percents. */
export async function publishSpeechModel(file: File, version: string, onProgress: (percent: number) => void) {
  await uploadInParts(file, (part) => adminClient.uploadSpeechModelPart(part), onProgress);
  await adminClient.publishSpeechModel({ version }, { timeoutMs: PUBLISH_TIMEOUT_MS });
}
