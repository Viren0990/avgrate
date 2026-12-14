# Gold Avg Tracker

Internal app for logging bullion orders (customers ⇄ us ⇄ distributor) and
seeing weighted average rates per 2-hour slot.

## Screens
- **Summary** (`/`): both sides compared by 2-hour slot, with margin per 10g and open position
- **Customer Orders** (`/customer`): add, edit and delete orders customers booked with us
- **Distributor Orders** (`/distributor`): add, edit and delete orders we placed with the distributor

## How the numbers work
| Item | Formula |
|---|---|
| Order value | grams × rate per 10g ÷ 10 |
| **Average rate / 10g** | Σ value ÷ Σ grams × 10 (weighted by grams, not a simple average) |
| 2-hour slot | 12–2 AM, 2–4 AM … 10 PM–12 AM. An order at exactly 2:00 goes into 2–4 AM. |
| Margin / 10g | customer avg − distributor avg (only when both sides traded in that slot) |
| Open position | grams sold − grams bought (+ = still need to buy from the distributor) |

## Timezones
Order date and time are stored as plain Postgres `date` + `time` (no timezone),
exactly as staff entered them, and are never converted into JS `Date` objects.
The "Now" default is calculated in **Asia/Kolkata** explicitly, so a phone, server
or database set to another timezone cannot shift orders into the wrong slot.

## One-time setup
1. Create a project at https://supabase.com. Choose the **Mumbai (ap-south-1)** region if you can.
2. **SQL Editor** → paste and run [`supabase/schema.sql`](supabase/schema.sql).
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
2. Add the same two `NEXT_PUBLIC_SUPABASE_*` environment variables.
3. Deploy. Staff open the URL on a laptop or phone. On a phone, use "Add to Home Screen" for an app-like icon.

## Security
There is **no login**. Anyone who has the app's URL can view, add, edit and delete
orders, so share the URL only with staff. To add a login later, change the policies
in `supabase/schema.sql` from `anon, authenticated` back to `authenticated`, and add a sign-in page.
# avgrate
