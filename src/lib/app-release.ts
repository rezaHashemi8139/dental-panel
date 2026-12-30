import { adminClient } from "@/api/client";
import type { AppPlatformValues, AppReleaseValues } from "@/auth/schemas";
import { AppPlatformKind, type AppPlatform } from "@/gen/dental/v1/admin_pb";
import { PUBLISH_TIMEOUT_MS, uploadInParts } from "@/lib/upload";

/** How the installers of a system are checked and how its apps ask for them (AppPlatformKind in admin.proto). */
export const APP_KINDS = ["desktop", "phoneApk", "other"] as const;
export type AppKind = (typeof APP_KINDS)[number];

const PROTO_KINDS: Record<AppKind, AppPlatformKind> = {
  desktop: AppPlatformKind.DESKTOP,
  phoneApk: AppPlatformKind.PHONE_APK,
  other: AppPlatformKind.OTHER,
};

export const APK_EXTENSION = ".apk";

/** The largest installer the server takes, in megabytes; the phone app downloads no larger one. */
export const MAX_INSTALLER_MEGABYTES: Record<AppKind, number> = { desktop: 512, phoneApk: 64, other: 512 };

export function appKind(platform: AppPlatform): AppKind {
  return APP_KINDS.find((kind) => PROTO_KINDS[kind] === platform.kind) ?? "other";
}

/** Adds a system, or changes the name and file extension of the one with this key. */
export async function saveAppPlatform({ key, name, kind, fileExtension }: AppPlatformValues, isNew: boolean) {
  if (isNew) await adminClient.createAppPlatform({ key, name, kind: PROTO_KINDS[kind], fileExtension });
  else await adminClient.updateAppPlatform({ key, name, fileExtension });
}

/** Uploads an installer and offers it to every older app of its system; `onProgress` gets whole percents. */
export async function publishAppRelease(values: AppReleaseValues, onProgress: (percent: number) => void) {
  const { platformKey, installer, description, version, forced, notes } = values;
  const file = description ? installer.slice(0, description.installerSize) : installer;
  await uploadInParts(file, (part) => adminClient.uploadAppReleasePart(part), onProgress);
  await adminClient.publishAppRelease(
    { platformKey, version, forced, notes, signature: description?.signature },
    { timeoutMs: PUBLISH_TIMEOUT_MS },
  );
}
