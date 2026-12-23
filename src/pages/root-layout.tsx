import type { ReactNode } from "react";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { cn } from "cn";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSession } from "@/auth/store";
import { AccountMenu } from "@/components/account-menu";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";

/** Header around every page; the pages fill the rest of the window. */
export function RootLayout() {
  const { t } = useTranslation();
  const session = useSession();
  // A page's data is loading: the current page stays until it is in.
  const loading = useRouterState({ select: (state) => state.status === "pending" });
  return (
    <div className="flex h-svh flex-col print:block print:h-auto">
      <header className="flex items-center justify-between gap-4 border-b px-4 py-2 print:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <img src="/logo.svg" alt="" className="size-6" />
          <h1 className="truncate text-sm font-semibold">{t("app.title")}</h1>
          <span className="hidden text-sm text-muted-foreground sm:inline">· {t("app.panel")}</span>
        </div>
        <div className="flex items-center gap-2">
          {loading && (
            <LoaderCircleIcon className="size-4 animate-spin text-muted-foreground" aria-label={t("common.loading")} />
          )}
          <LanguageSwitcher />
          <ThemeSwitcher />
          {session && <AccountMenu session={session} />}
        </div>
      </header>

      {/* Layouts fill it: a centered PageArea, plus the sidebar once logged in. */}
      <main className="flex min-h-0 flex-1 print:block">
        <Outlet />
      </main>
    </div>
  );
}

/**
 * Scrolls by itself and centers its content across. Down, the content starts at the
 * top (`top`, the logged-in pages) or is centered while it fits; taller content
 * starts at the top instead of being cut off.
 *
 * With `top` the content is at least as tall as the area, so a page can fill it, and
 * grows with what it holds (`self-start` instead of being stretched to the area's
 * height, which squeezed its cards and left nothing to scroll).
 */
export function PageArea({ top, children }: { top?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 overflow-y-auto p-6 print:block print:overflow-visible print:p-0">
      <div className={cn("flex w-full justify-center", top ? "mx-auto min-h-full self-start" : "m-auto")}>
        {children}
      </div>
    </div>
  );
}
