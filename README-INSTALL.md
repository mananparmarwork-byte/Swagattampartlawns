# Swagattam: Change password + Share link (customer enquiry → Drafts)

Only these two features are included. Same folder structure as your repo, so you can copy the files over.

## Files

**NEW (just add them)**
| File | What it is |
|---|---|
| `supabase/07-enquiry-link-drafts.sql` (and a copy in `app/supabase/`) | Database part of the share link |
| `app/src/pages/enquiry.tsx` | The page customers open and fill in |
| `app/src/components/share-link-panel.tsx` | Admin "Share link" window (copy, WhatsApp, QR, ON/OFF) |
| `app/src/components/draft-enquiries.tsx` | The Drafts list in the admin panel |
| `app/src/components/change-password.tsx` | Settings → Change password |
| `app/src/lib/enquiry.ts`, `app/src/lib/account.ts` | Small helpers for the two features |

**REPLACE (your existing files, with small changes only)**
| File | What changed |
|---|---|
| `app/src/pages/admin.tsx` | Share link button, Drafts tab, Change password tab |
| `app/src/App.tsx` | `/enquiry` page route, and the bill form can complete a Draft |
| `app/src/lib/supabase-queries.ts` | `draft` status, saving a Draft under a real bill number, auto-refresh |
| `.github/workflows/deploy.yml` | Publishes the `/enquiry` page |

## Steps
1. Supabase → SQL Editor → paste `supabase/07-enquiry-link-drafts.sql` → Run. The last table must say **OK** on all 4 rows.
2. Copy the files above into your repo (same paths) and push to `main`. GitHub Actions rebuilds the site.
3. Open `https://swagattampartylawns.in/enquiry` in a private window, fill the form, press Send.
4. Sign in at `/999`. You will see an orange banner and a **Drafts** tab with the enquiry.

Change password needs **no SQL**.

## How it works
**Change password** (Admin → Settings → *Change password*): asks for the current password, the new one twice, shows a strength bar. The current password is checked first, then the new one is saved, and all *other* devices are signed out.

**Share link** (Admin → *Share link* button): link `…/enquiry` with Copy, Share on WhatsApp, Open and a printable QR code. An ON/OFF switch pauses the link.
Customer form: name, mobile, e-mail (optional), event type, guests, date(s) with optional From/Till time, and a note. No bill number, no GST, no prices. If the hall is already booked at that time the customer sees a gentle notice but can still send.
Each submission becomes a **Draft** (own number like `ENQ-281126-0004`). Drafts are *not* counted as bills, bookings, payments or in the calendar.
In Drafts: **Complete quotation** opens the normal bill form with the customer's details filled in. Enter the Bill No, choose services, press *Save changes* → it becomes a normal quotation under that bill number. Also Call, WhatsApp and Delete buttons.

## Safety
Visitors can only add a draft through one database function. They cannot read, change or delete any bill. It re-checks every field on the server, ignores robots (hidden trap field) and allows 5 requests per mobile number and 100 in total per hour.

## Honest note
There was no internet here, so `npm install` and `npm run build` could not be run. The code was checked with TypeScript against your existing files (no errors in the new code), but please run `npm run build` once and click through: send a test enquiry → see it in Drafts → Complete quotation → change password.
