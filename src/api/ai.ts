import { adminClient } from "@/api/client";
import { unlessUnsupported } from "@/api/errors";
import { AiModelFilter, type AiModel, type AiOwnerPricing } from "@/gen/dental/v1/admin_ai_pb";
import { AiAdjustmentKind } from "@/gen/dental/v1/ai_pb";
import { pageCount } from "@/lib/pagination";
import { uuidToString } from "@/lib/uuid";

/** Answers about AI that take more than one call. */

/** As many as the server allows in one answer. */
const MAX_PAGE_SIZE = 100;

/**
 * Every model of the catalogue (or only those switched on, or whose id contains `query`);
 * null while the server does not have it yet.
 */
export async function listAllAiModels(filter = AiModelFilter.UNSPECIFIED, query = ""): Promise<AiModel[] | null> {
  const load = (page: number) =>
    unlessUnsupported(adminClient.listAiModels({ filter, query, page, pageSize: MAX_PAGE_SIZE }));
  const first = await load(1);
  if (!first) return null;
  const others = pageCount(first.totalCount, MAX_PAGE_SIZE) - 1;
  const rest = await Promise.all(Array.from({ length: others }, (_, i) => load(i + 2)));
  return [first, ...rest].flatMap((response) => response?.models ?? []);
}

/** The ids of the owner's newest credits and debits. */
export async function listAiCorrectionIds(ownerId: Uint8Array): Promise<Set<string>> {
  const { items } = await adminClient.listAiAdjustments({ ownerId, page: 1, pageSize: MAX_PAGE_SIZE });
  return new Set(
    items
      .filter(({ kind }) => kind === AiAdjustmentKind.CREDIT || kind === AiAdjustmentKind.DEBIT)
      .map(({ id }) => uuidToString(id)),
  );
}

/** The owner's own price; none when the general one applies. The server only searches by name. */
export async function findAiOwnerPricing(owner: {
  id: Uint8Array;
  name: string;
}): Promise<AiOwnerPricing | undefined> {
  const found = await unlessUnsupported(
    adminClient.listAiOwnerPricing({ query: owner.name.slice(0, 100), page: 1, pageSize: MAX_PAGE_SIZE }),
  );
  return found?.items.find((item) => uuidToString(item.ownerId) === uuidToString(owner.id));
}
