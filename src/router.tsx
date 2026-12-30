import { createRootRoute, createRoute, createRouter, Navigate, redirect } from "@tanstack/react-router";
import { getSession } from "@/auth/store";
import { RouteError } from "@/components/route-error";
import { RootLayout } from "@/pages/root-layout";
import { AppLayout } from "@/pages/app-layout";
import { AiLimitsPage, loadAiLimits } from "@/pages/ai-limits-page";
import { AiModelsPage, loadAiModels } from "@/pages/ai-models-page";
import {
  AiOverviewPage,
  loadAiOverview,
  parseAiOverviewSearch,
  type AiOverviewSearch,
} from "@/pages/ai-overview-page";
import { AiPricingPage, loadAiPricing, parseAiPricingSearch, type AiPricingSearch } from "@/pages/ai-pricing-page";
import { AiProvidersPage, loadAiProviders } from "@/pages/ai-providers-page";
import { AiStatementCopyPage, loadAiStatementCopy } from "@/pages/ai-statement-copy-page";
import { AiStatementPage, loadAiStatement } from "@/pages/ai-statement-page";
import { AiStatementsPage, loadAiStatements } from "@/pages/ai-statements-page";
import { AiUsagePage, loadAiUsage } from "@/pages/ai-usage-page";
import { parseAiModelsSearch, type AiModelsSearch } from "@/lib/ai-models";
import { parseAiStatementsSearch, type AiStatementsSearch } from "@/lib/ai-statement";
import { parseAiUsageSearch, type AiUsageSearch } from "@/lib/ai-usage";
import { AppReleasesPage, loadAppPlatforms } from "@/pages/app-releases-page";
import { HomePage } from "@/pages/home-page";
import { LoginPage } from "@/pages/login-page";
import { loadPlans, PlansPage } from "@/pages/plans-page";
import {
  loadSubscriptions,
  parseSubscriptionsSearch,
  SubscriptionsPage,
  type SubscriptionsSearch,
} from "@/pages/subscriptions-page";
import { loadSubscription, SubscriptionPage } from "@/pages/subscription-page";
import { ClinicPage, loadClinic, parseClinicSearch, type ClinicSearch } from "@/pages/clinic-page";
import { loadPayments, parsePaymentsSearch, PaymentsPage, type PaymentsSearch } from "@/pages/payments-page";
import { loadPaymentAccounts, PaymentAccountsPage } from "@/pages/payment-accounts-page";
import { loadPatients, parsePatientsSearch, PatientsPage, type PatientsSearch } from "@/pages/patients-page";
import { loadPatient, PatientPage } from "@/pages/patient-page";
import { loadPatientAppointments, PatientAppointmentsPage } from "@/pages/patient-appointments-page";
import { loadPatientTreatments, PatientTreatmentsPage } from "@/pages/patient-treatments-page";
import { loadTreatmentTypes, TreatmentTypesPage } from "@/pages/treatment-types-page";
import { loadUsers, parseUsersSearch, UsersPage, type UsersSearch } from "@/pages/users-page";
import { loadSettings, SettingsPage } from "@/pages/settings-page";

/**
 * Pages.
 *
 * /                  → /home or /login
 * /login             only when logged out
 * /home              ┐ "app" layout (sidebar): only when logged in; pages read the
 *                    │ session with useSession() and their data with
 *                    │ getRouteApi("<route id>").useLoaderData()
 * /users             │   ?q=… &page=…
 *                    │   ?user=… (an account's UUID) opens the clinics it works or worked at
 * /plans             │
 * /subscriptions     │
 *                    │   ?status=active|upcoming|ended|canceled (none: all) &q=… &page=… (the list), or
 *                    │   ?code=… (one owner's account, by identification code)
 * /subscriptions/$id │ one subscription in full ($id: its UUID), with AI for its owner, and the
 *                    │   search above kept to go back where it was opened from
 * /clinics/$id       │ one clinic in full ($id: its UUID), with every member and device
 *                    │   ?member=… (a member's UUID) opens that member's employment history
 * /payments          │   ?status=approved|rejected|canceled|all (none: pending, the queue to review) &q=… &page=…
 * /payment-accounts  │
 * /patients          │   ?q=… &page=…
 * /patients/$id      │ one patient ($id: its UUID), with their medical alerts and every change to them
 *   …/treatments     │ that patient's treatments from every clinic (each load is logged by the server)
 *   …/appointments   │ that patient's appointments from every clinic (each load is logged by the server)
 * /treatment-types   │ the treatment types every clinic chooses from (never deleted, only deactivated)
 * /app-releases      │ the systems there is an app for, the version users are offered on each, and the upload of a new one
 * /settings          │ settings of the whole server (offline access, desktop session length, speech model)
 * /ai/overview       │ one billing month of AI: use, cost, charges, profit and what needs attention
 *                    │   ?month=1405-09 (a Persian month; none: this month)
 * /ai/usage          │ every use of AvalAI, its totals and the CSV export (internal: with cost and profit)
 *                    │   filters: see AiUsageSearch in src/lib/ai-usage.ts; ?turn=… opens one request
 * /ai/statements     │ the owners' monthly usage statements
 *                    │   ?month=1405-09 (none: all) &status=… (none: all) &q=… &page=…
 * /ai/statements/$id │ one statement with every figure ($id: its UUID), with the search above kept to go back
 *   …/copy           │ what the clinic gets of it, to print or save as CSV: no cost, no profit
 * /ai/pricing        │ the profit on AI: the general price, and owners with their own
 *                    │   ?q=… &page=… (the owners' list)
 * /ai/providers      │ the AI companies, their list of models, and which model answers what
 * /ai/models         │ every model: what it can do and costs, and whether clinic requests may go to it
 *                    │   ?q=… &vendor=… &capability=… &state=enabled|notListed (none: all) &page=…
 * /ai/limits         ┘ the switch of the whole AI gateway, the dollar rate, budgets and limits
 * anything else      → /
 *
 * Data is loaded by each route's loader, again on every visit; after a change, pages
 * reload it with router.invalidate(). A failed load shows RouteError instead of the page.
 */

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => <Navigate to="/" replace />,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: getSession() ? "/home" : "/login" });
  },
});

// --- Logged out -------------------------------------------------------------

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "login",
  beforeLoad: () => {
    if (getSession()) throw redirect({ to: "/home" });
  },
  component: LoginPage,
});

// --- Logged in --------------------------------------------------------------

const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  beforeLoad: () => {
    if (!getSession()) throw redirect({ to: "/login" });
  },
  component: AppLayout,
});

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "home",
  component: HomePage,
});

const usersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "users",
  validateSearch: (search: Record<string, unknown>): UsersSearch => parseUsersSearch(search),
  loaderDeps: ({ search }) => ({ q: search.q, page: search.page, user: search.user }),
  loader: ({ deps }) => loadUsers(deps),
  component: UsersPage,
});

const plansRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "plans",
  loader: loadPlans,
  component: PlansPage,
});

const subscriptionsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "subscriptions",
  validateSearch: (search: Record<string, unknown>): SubscriptionsSearch => parseSubscriptionsSearch(search),
  loaderDeps: ({ search }) => ({ code: search.code, status: search.status, q: search.q, page: search.page }),
  loader: ({ deps }) => loadSubscriptions(deps),
  component: SubscriptionsPage,
});

const subscriptionRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "subscriptions/$subscriptionId",
  // Where it was opened from: the list's filters, or an owner's account (?code=…).
  validateSearch: (search: Record<string, unknown>): SubscriptionsSearch => parseSubscriptionsSearch(search),
  loader: ({ params }) => loadSubscription(params.subscriptionId),
  component: SubscriptionPage,
});

const clinicRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "clinics/$clinicId",
  validateSearch: (search: Record<string, unknown>): ClinicSearch => parseClinicSearch(search),
  loaderDeps: ({ search }) => ({ member: search.member }),
  loader: ({ params, deps }) => loadClinic(params.clinicId, deps),
  component: ClinicPage,
});

const paymentsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "payments",
  validateSearch: (search: Record<string, unknown>): PaymentsSearch => parsePaymentsSearch(search),
  loaderDeps: ({ search }) => ({ status: search.status, q: search.q, page: search.page }),
  loader: ({ deps }) => loadPayments(deps),
  component: PaymentsPage,
});

const paymentAccountsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "payment-accounts",
  loader: loadPaymentAccounts,
  component: PaymentAccountsPage,
});

const patientsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "patients",
  validateSearch: (search: Record<string, unknown>): PatientsSearch => parsePatientsSearch(search),
  loaderDeps: ({ search }) => ({ q: search.q, page: search.page }),
  loader: ({ deps }) => loadPatients(deps),
  component: PatientsPage,
});

const patientRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "patients/$patientId",
  loader: ({ params }) => loadPatient(params.patientId),
  component: PatientPage,
});

const patientTreatmentsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "patients/$patientId/treatments",
  loader: ({ params }) => loadPatientTreatments(params.patientId),
  component: PatientTreatmentsPage,
});

const patientAppointmentsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "patients/$patientId/appointments",
  loader: ({ params }) => loadPatientAppointments(params.patientId),
  component: PatientAppointmentsPage,
});

const treatmentTypesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "treatment-types",
  loader: loadTreatmentTypes,
  component: TreatmentTypesPage,
});

const appReleasesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "app-releases",
  loader: loadAppPlatforms,
  component: AppReleasesPage,
});

const settingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "settings",
  loader: loadSettings,
  component: SettingsPage,
});

const aiOverviewRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "ai/overview",
  validateSearch: (search: Record<string, unknown>): AiOverviewSearch => parseAiOverviewSearch(search),
  loaderDeps: ({ search }) => ({ month: search.month }),
  loader: ({ deps }) => loadAiOverview(deps),
  component: AiOverviewPage,
});

const aiUsageRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "ai/usage",
  validateSearch: (search: Record<string, unknown>): AiUsageSearch => parseAiUsageSearch(search),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => loadAiUsage(deps),
  component: AiUsagePage,
});

const aiStatementsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "ai/statements",
  validateSearch: (search: Record<string, unknown>): AiStatementsSearch => parseAiStatementsSearch(search),
  loaderDeps: ({ search }) => ({ month: search.month, status: search.status, q: search.q, page: search.page }),
  loader: ({ deps }) => loadAiStatements(deps),
  component: AiStatementsPage,
});

const aiStatementRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "ai/statements/$statementId",
  // The list's filters, to go back to it.
  validateSearch: (search: Record<string, unknown>): AiStatementsSearch => parseAiStatementsSearch(search),
  loader: ({ params }) => loadAiStatement(params.statementId),
  component: AiStatementPage,
});

const aiStatementCopyRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "ai/statements/$statementId/copy",
  validateSearch: (search: Record<string, unknown>): AiStatementsSearch => parseAiStatementsSearch(search),
  loader: ({ params }) => loadAiStatementCopy(params.statementId),
  component: AiStatementCopyPage,
});

const aiPricingRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "ai/pricing",
  validateSearch: (search: Record<string, unknown>): AiPricingSearch => parseAiPricingSearch(search),
  loaderDeps: ({ search }) => ({ q: search.q, page: search.page }),
  loader: ({ deps }) => loadAiPricing(deps),
  component: AiPricingPage,
});

const aiProvidersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "ai/providers",
  loader: loadAiProviders,
  component: AiProvidersPage,
});

const aiModelsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "ai/models",
  validateSearch: (search: Record<string, unknown>): AiModelsSearch => parseAiModelsSearch(search),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => loadAiModels(deps),
  component: AiModelsPage,
});

const aiLimitsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "ai/limits",
  loader: loadAiLimits,
  component: AiLimitsPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  appRoute.addChildren([
    homeRoute,
    usersRoute,
    plansRoute,
    subscriptionsRoute,
    subscriptionRoute,
    clinicRoute,
    paymentsRoute,
    paymentAccountsRoute,
    patientsRoute,
    patientRoute,
    patientTreatmentsRoute,
    patientAppointmentsRoute,
    treatmentTypesRoute,
    appReleasesRoute,
    settingsRoute,
    aiOverviewRoute,
    aiUsageRoute,
    aiStatementsRoute,
    aiStatementRoute,
    aiStatementCopyRoute,
    aiPricingRoute,
    aiProvidersRoute,
    aiModelsRoute,
    aiLimitsRoute,
  ]),
]);

export const router = createRouter({
  routeTree,
  defaultErrorComponent: RouteError,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
