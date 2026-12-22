# Admin and signed-in QA

Pre-launch QA of the owner console, the team hub, the client portal, the pay page proof flow
and the cron and webhook routes. It ran on `fix/qa-admin` against a local PGlite database
seeded with the e2e data plus extra QA rows: 2 Work businesses, 2 team members with different
access, 130 inquiries, 120 clients and invoices, and 150 audit rows. The admin signed in with a
password and TOTP.

## How it was checked

- **Code audit** of every server action and route handler: role checks, IDOR, origin and CSRF,
  upload limits, rate limits, money handling and race conditions.
- **Playwright pass** over every admin page and the first detail page of each list:
  - Admin at 1280 light and 1600 dark.
  - Hub and portal at 375 light, 375 dark, 768 dark and 1280 light, as two team members with
    different access.
  - Each pass took a full-page screenshot and ran axe (WCAG 2.1 AA). It also checked for console
    errors and horizontal overflow.
- **Screenshots** are in `docs/screens/qa-admin/` at the workspace root, outside the repo.
- **Fresh database:** `db:migrate` from zero runs migrations 0000–0012 in order. `drizzle-kit
  generate` reports no drift.
- **Access by hand:**
  - A team member gets a 404 on `/admin` and its actions.
  - A member never sees a business they have no access to.
  - A read-only member can't write.
  - Cron and webhook routes refuse a missing or wrong secret.

## Findings

| # | Issue | Severity | Fix | Status |
|---|-------|----------|-----|--------|
| 1 | `safeNext` let `/<tab>/evil.example` (and `\n`, `\`) through. The browser removes the tab or line break, or reads `\` as `/`, so after sign-in the user went to another site (open redirect). | Medium | Refuse control characters and backslashes (`src/lib/auth/roles.ts`). | Fixed, tested |
| 2 | Approving a team profile published whatever was pending at click time. That could be an edit made after the review page opened, or a draft the member never submitted. | Medium | The form posts the `pendingAt` it showed, and the update only matches that version. | Fixed, tested |
| 3 | Work comment emails still went to assignees who had lost access to the business or been disabled. They leaked task text. | Medium | `usersWhoCanSee` filters recipients before `notifyComment`. | Fixed, tested |
| 4 | Invoice and receipt numbers took `max()` of the text. After SX-9999, `"SX-9999" > "SX-10000"`, so the next number collided. | Low | Number on the numeric part. The receipt sequence also takes an advisory lock. | Fixed, tested |
| 5 | A huge quantity × price threw a `RangeError` and a 500. | Low | Shown as a form error: "too large". | Fixed, tested |
| 6 | The proof upload read the whole body before checking its size, when no Content-Length was sent (chunked). | Low | The body is read with a 4 MB + 64 KB cap. | Fixed, tested |
| 7 | When a proof was refused after upload (a parallel claim), its screenshot stayed in Cloudinary with nothing pointing at it. | Low | The stored file is deleted after the response. | Fixed, tested |
| 8 | Job application uploads trusted the size and format the browser reported. | Low | The real bytes and format are read back from Cloudinary before the application is saved. | Fixed, tested |
| 9 | Signed applicant and hub photo uploads could overwrite an existing asset with the same id. | Low | `overwrite=false` is signed in. | Fixed, tested |
| 10 | Accepting an invite was not atomic. A failure halfway left a half-made account and a used invite. | Low | The account is undone and the invite stays usable. | Fixed, tested |
| 11 | A team member with two-factor on could skip it with a magic link or Google. | Low | No magic link is sent to them, and the session hook refuses passwordless sessions for them. | Fixed, tested |
| 12 | `markPaid` on a digital order could undo a cancel that landed at the same moment. | Low | The update only matches the status it read. | Fixed, tested |
| 13 | Shop prices could overflow int4: a 2.2 bn total failed with a database error. | Low | Prices are capped at 9,999,999.99, and order totals at the int4 limit. | Fixed, tested |
| 14 | Admin media uploads were signed without a format limit. | Low | `allowed_formats` is signed, so Cloudinary refuses anything else. | Fixed, tested |
| 15 | Slow reads on large tables: a task's history (`entity_id`, `details->>'taskId'`), the daily digest (`actor_id, created_at`) and broadcast stats (`tags->>'broadcast'`). | Low | Indexes in migration `0012_qa_indexes`. | Fixed |
| 16 | Inquiries, clients and invoices stop at the newest 500 with no notice, so older rows look missing. | Low | A note says the list is capped and points to search. | Fixed, tested |
| 17 | Segmented filter links had `aria-pressed`, which links can't carry (axe `aria-allowed-attr`). This was on every admin list and the hub Work app. | Low | Removed. The active style keys off `aria-current="page"`. | Fixed |
| 18 | The green "ok" status pill was 4.38:1 in light mode (axe `color-contrast`). | Low | Tint lowered to 10%, now 4.66:1. | Fixed |
| 19 | New product at 1280: the sizes and stock table ran out of its card and the page. A fieldset is min-content wide, which defeats the scroll wrapper. | Low | `min-width: 0` on admin fieldsets, and smaller inputs. | Fixed |
| 20 | Links in running text on the shop overview were told apart by colour only (axe `link-in-text-block`). | Low | Underlined. | Fixed |
| 21 | The applications board scrolls sideways but couldn't get keyboard focus (axe `scrollable-region-focusable`). | Low | `tabIndex=0` on the board. | Fixed |
| 22 | A member who creates a Work business can set any notification email on it. | Low | By design, matching XVSTask: members are invited, and the owner sees all activity. | Won't fix |
| 23 | Hub photo uploads have no server-side size cap. The format is signed. | Low | Before saving, the stored photo is read back from Cloudinary; one over 5 MB is refused and deleted (`src/modules/people/photo-check.ts`), as the other uploads are. | Fixed, tested (`fix/qa-admin-2`) |
| 24 | `/portal` and the public "Client login" link lead to a sign-in no client can pass. No client accounts exist, and the portal page still says "arrive in Phase 7". Clients pay through pay links today. | Info | "Invite to portal" on a client record: a single-use, hashed, 72-hour invite makes or links a passwordless `client` account tied to that client, then signs them in with a Better Auth magic link. `/portal` lists only their issued invoices (with pay links) and linked projects. Accepting an invite or removing access expires the people tag, so qa-public's `getClientPortalOpen()` shows the public "Client login" link only while a client account exists. | Fixed, tested (`fix/qa-admin-2`) |
| 25 | There is no audit log viewer. Audit rows are only shown per invoice. | Info | `/admin/audit`: read-only, filters by who, action, record type and dates, 50 a page, CSV export (formula-safe, up to 10,000 rows, the export itself logged). | Fixed, tested (`fix/qa-admin-2`) |

## Checked and fine

- **Admin guard:**
  - Every admin page and server action calls `requireAdmin`: admin role, allow-listed email and
    TOTP.
  - Work actions use `workContext` and `ownerContext`.
  - Team users get a 404.
- **IDOR:**
  - Members only see businesses they have access to.
  - Read-only access blocks writes in the service layer.
  - Pay pages need the ref, plus the email cookie when the invoice asks for it.
- **Proof:**
  - A proof never marks an invoice paid. It sets `proof_received` and nothing else.
  - Marking an invoice paid takes the admin's three checks.
- **Money:**
  - Totals are integer minor units, and line totals are checked against the cap.
  - Stock goes down on confirm and comes back on cancel, inside a transaction.
- **Uploads, origin and limits:**
  - Server actions rely on Next's origin check.
  - Upload routes check type and size.
  - Public forms go through honeypot, rate limit and Turnstile.
- **Cron and webhook routes:** they fail closed. With no secret configured they return 503; with a wrong bearer or signature, 401.
- **Pages at every width and theme:**
  - No console errors on admin or hub pages. The sandboxed email preview's "blocked script"
    line comes from axe injecting itself, not from the page.
  - No horizontal overflow after fix 19.
