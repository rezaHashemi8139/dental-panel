import { useTranslation } from "react-i18next";
import type { RouteImpact } from "@/lib/ai-models";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** Whether some kind of request would get no answer any more. */
export const stopsRequests = (impacts: RouteImpact[] | null) => !!impacts?.some(({ next }) => next === "stops");

interface AiRouteImpactProps {
  /** Null: which model answers what could not be loaded. */
  impacts: RouteImpact[] | null;
  /** What has to be typed to confirm that some requests stop. */
  name: string;
  typed: string;
  onType: (text: string) => void;
}

/**
 * Before a company or a model is switched off: the kinds of request that use it and what takes
 * over. When nothing does, its name has to be typed; the dialog keeps its button off until then.
 */
export function AiRouteImpact({ impacts, name, typed, onType }: AiRouteImpactProps) {
  const { t } = useTranslation();
  if (!impacts) {
    return (
      <Alert variant="warning">
        <AlertDescription>{t("ai.impact.unknown")}</AlertDescription>
      </Alert>
    );
  }
  if (impacts.length === 0) return <p className="text-sm text-muted-foreground">{t("ai.impact.none")}</p>;
  const stops = stopsRequests(impacts);
  return (
    <>
      <Alert variant={stops ? "destructive" : "warning"}>
        <AlertDescription>
          {t("ai.impact.title")}
          <ul className="list-disc ps-5">
            {impacts.map(({ task, next, model }) => (
              <li key={task}>
                {t(`ai.task.${task}`)}: {t(`ai.impact.${next}`)}
                {model && (
                  <>
                    {" "}
                    <bdi className="font-mono text-xs">{model.modelId}</bdi>
                  </>
                )}
              </li>
            ))}
          </ul>
          {stops && <span className="mt-2 block font-medium">{t("ai.impact.stopsForAll")}</span>}
        </AlertDescription>
      </Alert>
      {stops && (
        <FormField
          id="impact-name"
          label={t("ai.impact.type", { name })}
          latin
          autoComplete="off"
          value={typed}
          onChange={(event) => onType(event.target.value)}
        />
      )}
    </>
  );
}
