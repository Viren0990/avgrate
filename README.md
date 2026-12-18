# Gold Avg Tracker

Internal app for logging bullion orders (customers ⇄ us ⇄ distributor) and
seeing weighted average rates per 2-hour slot.

## The page
A single page, with one entry form and one flow of every order in time order.

- **Customer order = minus** (we owe gold). **Distributor order = plus** (we bought it).
- Columns: time, name, order date, payment date, grams (+/−), rate per 10g, running average, position, and a checkbox ("Delivered" for customer orders, "Received" for distributor orders).
- **Rounds:** when the position comes back to exactly 0 (for example, 300 g sold and then 300 g bought), the round closes and averages start fresh from the next order. Closed rounds fold up underneath and show their profit.

## How the numbers work
| Item | Formula |
|---|---|
| Order value | grams × rate per 10g ÷ 10 |
| Average rate / 10g | Σ value ÷ Σ grams × 10, per side, within the current round (weighted by grams) |
| Position | Σ distributor grams − Σ customer grams (minus = still need to buy) |
| Margin / 10g | customer avg − distributor avg, current round |
| Round profit | customer value − distributor value, once the round is closed |

## Timezones
Order date and time are stored as plain Postgres `date` + `time` (no timezone),
exactly as staff entered them, and are never converted into JS `Date` objects.
The "Now" default is calculated in **Asia/Kolkata** explicitly, so a phone, server
or database set to another timezone cannot shift orders into the wrong slot.

## One-time setup
1. Create a project at https://supabase.com. Choose the **Mumbai (ap-south-1)** region if you can.
2. **SQL Editor** → paste and run [`supabase/schema.sql`](supabase/schema.sql).
   (Existing project from before the single-page update: run [`supabase/002-payment-date-and-done.sql`](supabase/002-payment-date-and-done.sql) instead.)
3. **Project Settings → API Keys**: copy the Project URL and the publishable (or anon) key.
4. `cp .env.local.example .env.local` and paste both values in.

## Run locally
```bash
npm install
npm run dev      # http://localhost:3000
npm test         # calculation tests
```

## Deploy (Vercel)
1. Push this folder to a private GitHub repo and import it in Vercel.
2. Add the same two `NEXT_PUBLIC_SUPABASE_*` environment variables, plus `PROFIT_PASSWORD`.
3. Deploy. Staff open the URL on a laptop or phone. On a phone, use "Add to Home Screen" for an app-like icon.

## Owner-only profits
Margin and round profits are hidden unless the device is unlocked with
`PROFIT_PASSWORD`. That setting is server-only (no `NEXT_PUBLIC_`), so it never reaches the browser.
Click the 🔒 tile and enter the password. The device stays unlocked for 12 hours, or until you click
"Hide profits". Changing the password locks every device. If `PROFIT_PASSWORD` isn't set, profits can't be shown.
Staff can still see the customer and distributor rates themselves.

## Security
There is **no login**. Anyone who has the app's URL can view, add, edit and delete
orders, so share the URL only with staff. To add a login later, change the policies
in `supabase/schema.sql` from `anon, authenticated` back to `authenticated`, and add a sign-in page.
# avgrate
