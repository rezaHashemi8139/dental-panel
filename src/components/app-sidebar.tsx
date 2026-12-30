import { useId } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import {
  BanknoteIcon,
  BoxesIcon,
  ChartColumnIcon,
  CircleUserRoundIcon,
  GaugeIcon,
  HouseIcon,
  LandmarkIcon,
  ListIcon,
  MonitorSmartphoneIcon,
  PackageIcon,
  PercentIcon,
  ReceiptIcon,
  ReceiptTextIcon,
  RouteIcon,
  SettingsIcon,
  TagsIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

interface NavItem {
  to: LinkProps["to"];
  icon: LucideIcon;
  label: string;
}

/**
 * Side navigation of the logged-in pages (src/router.tsx), grouped by job and with the look of the
 * desktop app's: daily work, finance, AI, system. Every group but the first starts with its small
 * label and line. Link marks the current page with data-status="active", also on the pages below it.
 */
export function AppSidebar() {
  const { t } = useTranslation();
  return (
    <aside className="flex w-60 shrink-0 flex-col overflow-y-auto border-e bg-muted/40 p-3 print:hidden">
      <nav aria-label={t("nav.label")} className="flex flex-col gap-3">
        <NavItems
          items={[
            { to: "/home", icon: HouseIcon, label: t("nav.home") },
            { to: "/users", icon: CircleUserRoundIcon, label: t("nav.users") },
            { to: "/patients", icon: UsersIcon, label: t("nav.patients") },
          ]}
        />
        <LabelledNavGroup
          label={t("nav.groups.finance")}
          items={[
            { to: "/payments", icon: BanknoteIcon, label: t("nav.payments") },
            { to: "/subscriptions", icon: ReceiptTextIcon, label: t("nav.subscriptions") },
            { to: "/plans", icon: PackageIcon, label: t("nav.plans") },
            { to: "/payment-accounts", icon: LandmarkIcon, label: t("nav.paymentAccounts") },
          ]}
        />
        <LabelledNavGroup
          label={t("nav.groups.ai")}
          items={[
            { to: "/ai/overview", icon: ChartColumnIcon, label: t("nav.ai.overview") },
            { to: "/ai/usage", icon: ListIcon, label: t("nav.ai.usage") },
            { to: "/ai/statements", icon: ReceiptIcon, label: t("nav.ai.statements") },
            { to: "/ai/pricing", icon: PercentIcon, label: t("nav.ai.pricing") },
            { to: "/ai/providers", icon: RouteIcon, label: t("nav.ai.providers") },
            { to: "/ai/models", icon: BoxesIcon, label: t("nav.ai.models") },
            { to: "/ai/limits", icon: GaugeIcon, label: t("nav.ai.limits") },
          ]}
        />
        <LabelledNavGroup
          label={t("nav.groups.system")}
          items={[
            { to: "/treatment-types", icon: TagsIcon, label: t("nav.treatmentTypes") },
            { to: "/app-releases", icon: MonitorSmartphoneIcon, label: t("nav.appReleases") },
            { to: "/settings", icon: SettingsIcon, label: t("nav.settings") },
          ]}
        />
      </nav>
    </aside>
  );
}

/** A group named by its small label, which ends in a decorative line; a screen reader announces it on entering. */
function LabelledNavGroup({ label, items }: { label: string; items: NavItem[] }) {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className="flex shrink-0 flex-col gap-0.5">
      <div className="flex min-h-4.5 cursor-default items-center gap-2 ps-2 pe-1 text-[11px]/[18px] font-medium text-muted-foreground select-none after:h-px after:flex-[1_0_16px] after:bg-border">
        <span id={labelId} className="min-w-0 wrap-anywhere">
          {label}
        </span>
      </div>
      <NavItems items={items} />
    </div>
  );
}

function NavItems({ items }: { items: NavItem[] }) {
  return (
    <div className="flex shrink-0 flex-col gap-1">
      {items.map((item) => (
        <SidebarLink key={String(item.to)} {...item} />
      ))}
    </div>
  );
}

/**
 * The current page's item: the logo's deep blue with white text. Its hover keeps the fill (the ghost variant's dark
 * hover would replace it), and its focus ring stands off the fill by a gap in the page background, because the
 * default ring hardly shows against the blue.
 */
const ACTIVE_ITEM_CLASSES = [
  "data-[status=active]:bg-brand-end data-[status=active]:text-primary-foreground",
  "dark:data-[status=active]:hover:bg-brand-end",
  "data-[status=active]:focus-visible:border-transparent data-[status=active]:focus-visible:ring-2",
  "data-[status=active]:focus-visible:ring-ring data-[status=active]:focus-visible:ring-offset-2",
  "data-[status=active]:focus-visible:ring-offset-background",
].join(" ");

function SidebarLink({ to, icon: Icon, label }: NavItem) {
  return (
    <Button asChild variant="ghost" className={`w-full justify-start ${ACTIVE_ITEM_CLASSES}`}>
      <Link to={to}>
        <Icon data-icon="inline-start" />
        <span className="truncate">{label}</span>
      </Link>
    </Button>
  );
}
