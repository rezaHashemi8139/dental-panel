import type { AiRoute, GetAiRoutingResponse } from "@/gen/dental/v1/admin_ai_pb";
// Relative, so that `pnpm test` can load it: Node does not know the "@/" alias.
import { uuidToString } from "./uuid.ts";

/**
 * Whether the topic filter is asked about messages now. The server uses only the model that was
 * chosen for it (planDecision in assistant_topic.go), while the route names a replacement when
 * that model is gone, like for every other kind of request.
 */
export function topicFilterWorks(
  { decisionEngineEnabled, decisionModelId }: Pick<GetAiRoutingResponse, "decisionEngineEnabled" | "decisionModelId">,
  { effectiveModelId }: Pick<AiRoute, "effectiveModelId">,
): boolean {
  return (
    decisionEngineEnabled &&
    decisionModelId.length > 0 &&
    uuidToString(effectiveModelId) === uuidToString(decisionModelId)
  );
}
