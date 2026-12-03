import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";

/**
 * A desktop-app account's username, left to right. An account a clinic created for
 * someone who has not signed up yet has none (User.username is empty): it cannot log
 * in until that person claims it, so a badge says so instead.
 */
export function Username({ username }: { username: string | undefined }) {
  const { t } = useTranslation();
  if (!username) return <Badge variant="outline">{t("users.notRegistered")}</Badge>;
  return <span dir="ltr">{username}</span>;
}
