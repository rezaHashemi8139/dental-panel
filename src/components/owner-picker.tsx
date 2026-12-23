import { useState } from "react";
import { LoaderCircleIcon, SearchIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import type { UserListItem } from "@/gen/dental/v1/admin_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { fromPersonIdentity } from "@/lib/identity";
import { uuidToString } from "@/lib/uuid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** As many as fit without scrolling a dialog; a longer search text narrows them down. */
const RESULTS = 8;

/** Someone who owns clinics, chosen in a dialog. */
export interface PickedOwner {
  id: Uint8Array;
  name: string;
}

/**
 * Finds a clinic owner by name, username, identification code, phone or email. Accounts
 * that own no clinic are listed too, but cannot be chosen. Meant to sit inside another
 * form, so Enter searches instead of submitting it.
 */
export function OwnerPicker({ onPick }: { onPick: (owner: PickedOwner) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<Message | null>(null);
  const [found, setFound] = useState<UserListItem[] | null>(null);

  async function search() {
    const query = text.trim();
    if (!query || searching) return;
    setSearching(true);
    setError(null);
    try {
      setFound((await adminClient.listUsers({ query, page: 1, pageSize: RESULTS })).users);
    } catch (e) {
      setFound(null);
      setError(toMessage(e));
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="owner-search">{t("ai.owner.label")}</Label>
      <div className="flex gap-2">
        <Input
          id="owner-search"
          type="search"
          autoFocus
          placeholder={t("ai.owner.placeholder")}
          value={text}
          maxLength={100}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void search();
          }}
        />
        <Button type="button" variant="secondary" disabled={searching} onClick={() => void search()}>
          {searching ? (
            <LoaderCircleIcon className="animate-spin" data-icon="inline-start" />
          ) : (
            <SearchIcon data-icon="inline-start" />
          )}
          {t("common.search")}
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{translateMessage(error)}</p>}
      {found?.length === 0 && <p className="text-xs text-muted-foreground">{t("ai.owner.noResults")}</p>}
      {found && found.length > 0 && (
        <ul className="flex flex-col gap-1">
          {found.map((item) => {
            const { user } = item;
            if (!user) return null;
            const isOwner = item.ownedClinicCount > 0;
            const code = fromPersonIdentity(item.identity);
            return (
              <li key={uuidToString(user.id)}>
                <Button
                  type="button"
                  variant="outline"
                  className="h-auto w-full justify-between py-1.5"
                  disabled={!isOwner}
                  onClick={() => onPick({ id: user.id, name: user.fullName || code || user.username })}
                >
                  <span>{user.fullName || code}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {isOwner ? <span dir="ltr">{code}</span> : t("ai.owner.notOwner")}
                  </span>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
