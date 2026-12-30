import { adminClient } from "@/api/client";
import type { AppReleaseValues } from "@/auth/schemas";
import { AppPlatform } from "@/gen/dental/v1/admin_pb";
import { PUBLISH_TIMEOUT_MS, uploadInParts } from "@/lib/upload";

/** The systems there is an app for; one app each. */
export const APP_SYSTEMS = ["windows", "android"] as const;
export type AppSystem = (typeof APP_SYSTEMS)[number];

const MEGABYTE = 1024 * 1024;

/** What the server accepts for each system (AppPlatform and PublishAppRelease in admin.proto). */
export const APP_INSTALLERS: Record<AppSystem, { platform: AppPlatform; extension: string; maxBytes: number }> = {
  windows: { platform: AppPlatform.WINDOWS_X86_64, extension: ".exe", maxBytes: 512 * MEGABYTE },
  android: { platform: AppPlatform.ANDROID, extension: ".apk", maxBytes: 64 * MEGABYTE },
};

/** Uploads an installer and offers it to every older app of its system; `onProgress` gets whole percents. */
export async function publishAppRelease(values: AppReleaseValues, onProgress: (percent: number) => void) {
  const { system, installer, description, version, forced, notes } = values;
  await uploadInParts(installer, (part) => adminClient.uploadAppReleasePart(part), onProgress);
  await adminClient.publishAppRelease(
    { platform: APP_INSTALLERS[system].platform, version, forced, notes, signature: description?.signature },
    { timeoutMs: PUBLISH_TIMEOUT_MS },
  );
}
