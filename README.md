# Dental admin panel

Web panel for the system administrators of the dental server (`../dental-server`):

- **Plans** (`/plans`): list, create and edit subscription plans (limits, duration, price in rials, on sale or not).
- **Subscriptions** (`/subscriptions`): every subscription bought, newest first and paged, filtered by status
  and searched by the owner's name, username, identification code or phone. Open an owner to see their account,
  clinics, subscriptions (with how each was bought), completed purchases and payments not yet approved; sell a
  subscription from an active plan (it starts when the paid time already bought ends), cancel one, or delete
  one for good (with the payment that bought it).
- **Users** (`/users`): desktop-app accounts, newest first and paged. Delete an account for good, with its
  subscriptions, payments and the clinics it owns (the username must be typed to confirm).
- **Account menu**: the logged-in administrator edits their own name and username, and changes their password
  (their other sessions end).
- **Payments** (`/payments`): payments clinic owners reported in the desktop app, pending ones first as
  a review queue; check each against the bank statement, then approve it (adds the subscription) or
  reject it with a reason the owner sees. Paged; filter by status (`?status=approved|rejected|canceled|all`)
  and search by owner or transfer reference.
- **Payment accounts** (`/payment-accounts`): the bank accounts (card number and/or IBAN) owners transfer to;
  create, edit, order and deactivate them.
- **Patients** (`/patients`): patients synced from every clinic, newest first and paged, searched by name,
  identification code or phone; with how many clinics and treatments each has. Addresses and medical notes
  are never shown. Each patient's treatments (`/patients/$id/treatments`) and appointments
  (`/patients/$id/appointments`, cancelled ones included: when, which clinic and computer, which doctor,
  who booked it and who changed it last) are on their own pages, and the server logs every view of them.
- **App updates** (`/app-releases`): the systems there is an app for, and the version users are offered on each. Add,
  rename and delete systems; a new one alone updates nothing until there is an app that asks with its key. Upload a new
  version with its notes, forced or not: after a forced one, older apps stop until they are updated. For a desktop app
  choose the installer from the desktop's `build/upload`, which has its signature at the end; for Android the APK. The
  notes and the forced minimum of a published version can be changed, and the version can be withdrawn.
- **Settings** (`/settings`): how long the desktop app works offline and how long its sessions last, and the upload
  of a new version of the speech model (Persian speech to text), which every desktop app is then offered.
- **AI overview** (`/ai/overview`): one Persian month of the AI gateway: what AvalAI cost, what clinics are
  charged, the profit in rials and percent, how much of it is still an estimate, and what needs attention. Above it,
  what is left in the AvalAI account and its dollar rate, both read from AvalAI.
- **AI usage** (`/ai/usage`): every use of AvalAI by month or range of days, filtered and split by owner, clinic,
  user, model, device or subscription; the detail of one request, the decision about a cost that looks wrong,
  and a CSV export. The export holds costs and profit: it is internal, never for a clinic.
- **AI statements** (`/ai/statements`): the monthly statement of each owner, made by the server. Finalize it, record
  its payment, void and replace it, or correct the amount. The clinic copy (`/ai/statements/$id/copy`, to print
  or as CSV) is the only version meant for clinics and has no cost, profit or number of requests.
- **AI pricing** (`/ai/pricing`): the profit on AI, with its history, and owners with a price of their own;
  each change has a reason, an example before and after, and may start later.
- **AI providers and routing** (`/ai/providers`): the connection check, the refresh of the model list, and which
  model answers each kind of request. The provider key is set only in the server's environment; the panel shows
  whether it is there, never the key.
- **AI models** (`/ai/models`): what each model can do and costs, and which ones may answer clinics.
- **AI limits** (`/ai/limits`): the switch for everybody, the dollar rate, budgets, spend alarm and other limits, and
  whether AvalAI's account lost only the money the server knows about.
- **AI of one owner**: a card on the subscription's page (`/subscriptions/$id`) with the switch, budget, price,
  consent of each clinic and last statements.

A part of the AI pages the server does not have yet says so quietly. Costs and profit are never shown to clinics.

### Turning AI on for the first time

Update and start the server first, then the panel: an older server ignores the ID of a credit or debit and would book
every retry.

1. In the server's environment, set the provider key and `AI_ALLOWED_CLINICS`: the ID of the only clinic that may use AI,
   the last part of its page's address (`/clinics/<id>`). Restart the server.
2. `/ai/limits`: set the monthly budget, the daily cost cap, the three amounts of the spend alarm and the dollar rate.
3. `/ai/pricing`: set the profit.
4. `/ai/limits`: turn AI on for everybody. Owners stay off until step 7.
5. `/ai/providers`: turn the provider on, check the connection and refresh the model list.
6. `/ai/models`: turn on the models that may answer (new ones arrive turned off; one for voice also needs its audio
   format). For the first clinic turn on exactly one; all other models must be off, also those from earlier. Choose it in
   `/ai/providers` as the fixed model for both kinds of chat.
7. `/subscriptions/$id`: turn AI on for the owner. **For now only for the test owner:** the panel does not stop you from
   turning on a real one.
8. The owner accepts it for each clinic in the desktop app. The panel cannot do this for them.

- **React** 19, **TypeScript**, **Vite**
- **Tailwind CSS** 4 + **shadcn/ui** (radix-nova, RTL), same look and components as `../dental-desktop`
- **TanStack Router**, **react-hook-form** + **zod**, **i18next** (Persian, English, German)
- **Connect-ES** (`@connectrpc/connect-web`): calls the server's `AdminService` with types generated
  from the server's `.proto` files

## Run

Needs Node.js and pnpm, and the dental server running (default `http://localhost:8080`).

```powershell
pnpm install
pnpm dev                 # http://localhost:5173
```

The dev server forwards API calls (`/dental.v1.*`) to the dental server at `SERVER_URL`, set in
[.env](.env). For another address on your machine, override it in `.env.local` (git-ignored):

```dotenv
SERVER_URL=http://192.168.1.10:8080
```

or for a single run:

```powershell
$env:SERVER_URL = "http://192.168.1.10:8080"; pnpm dev
```

Administrators are not regular user accounts. Create the first one on the server:

```powershell
cd ..\dental-server; go run . create-admin -username admin -full-name "Site Admin"
```

(It asks for the password; see `../dental-server/createadmin.go`.)

## Scripts

```powershell
pnpm dev                 # development server with hot reload
pnpm build               # type-check, then production build into dist/
pnpm preview             # serve dist/ locally (API calls forwarded like pnpm dev)
pnpm typecheck           # type-check only
pnpm test                # unit tests
pnpm generate            # regenerate src/gen/ from ../dental-server/proto (after any .proto change)
pnpm check-locales       # every language file has every key of fa.json, same placeholders
```

## Production

`pnpm build` produces static files in `dist/`. The panel calls the API on **its own origin**
(the server sends no CORS headers), so serve it behind a web server that:

- forwards every path starting with `/dental.v1.` to the dental server,
- waits up to 17 minutes for the answer of `/dental.v1.AdminService/RunAiSpendCheck` only (a check of AvalAI's account
  answers when it is over; one that is cut off stores nothing), and
- serves `dist/` for everything else, falling back to `dist/index.html` (the panel uses real URLs such as `/home`).

Use HTTPS: the session's JWT is a `Secure` cookie (browsers only send it over HTTPS, or to
`localhost` in development) and its CSRF token travels in the `X-CSRF-Token` header.
Keep the forwarded paths unchanged: the cookie is only sent to `/dental.v1.AdminService/`.

## Layout

```
src/api/            API clients (session header, timeouts) and error → message mapping
src/auth/           admin session store (sessionStorage), login/logout, form rules
src/components/     app components; ui/ holds shadcn/ui components (shared with dental-desktop)
src/gen/            generated from the server's .proto files — do not edit
src/i18n/           languages, direction (RTL/LTR) and message helpers
src/lib/            helpers: formatting (useFormat), identification codes, subscription periods
src/locales/        one JSON file per language; fa.json is the reference
src/pages/          layouts and pages
src/theme/          light/dark/system theme
src/router.tsx      routes and login guards
```

## Sessions

The session token is kept in `sessionStorage`: it survives a page reload but not closing the tab, and
is not shared between tabs. The session ends when it expires (`SESSION_TTL` on the server, 12h by
default), when the administrator logs out, or when the server refuses it (revoked, administrator
disabled); the login screen then says why.
