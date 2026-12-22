# shakilxvs owner guide

How to run shakilxvs.com from the admin. Short answers, task by task.

Admin lives at **shakilxvs.com/admin**. Every change you save there is live on the site within a few seconds. You never need to touch code.

---

## 1. First sign-in

1. Go to **shakilxvs.com/forgot-password**.
2. Enter **hey@shakilxvs.com** and send.
3. Open the email. The link works once and lasts 1 hour.
4. Choose a password (12 characters or more).
5. Sign in at **shakilxvs.com/sign-in**.
6. The site now asks you to set up 2-step sign-in. Scan the code with an authenticator app (Google Authenticator, 1Password, Authy…).
7. **Save the backup codes** somewhere safe. They get you in if you lose your phone.

From now on, every admin sign-in asks for your password and the 6-digit code.

Good to know:
- You stay signed in for up to 12 hours of quiet, and 7 days at most. Then you sign in again.
- Only emails on the admin list can be admins. Google sign-in never works for admin accounts.

---

## 2. Find your way around

The left sidebar has everything (on a phone, tap the menu button at the top left). Press the search box at the top, or Ctrl K (⌘K on a Mac), to jump anywhere by name. The sun/moon button beside it switches light and dark. Your account and **Sign out** stay at the bottom of the sidebar.

- **Case studies** (under Content) = the projects on the public /work page.

---

## 3. Change any words, colours or the look

| I want to… | Go to |
|---|---|
| Change words or sections on a page (home, about, services…) | **Pages** → open the page (the site editor) |
| Make a new page (like a landing page) | Site editor → page menu at the top → **New page** |
| Change the header menu, footer, contact details, announcement bar, or the 404 and error pages | Site editor → **Site** (or click the header or footer in the preview) |
| Change button labels and form messages | Site editor → **Texts** (leave a field empty to keep the built-in text) |
| Change colours, fonts, heading sizes, corner roundness | Site editor → **Theme** (the preview changes as you pick) |
| Change the default search title and description, socials, reply window, contact email | **Settings** |
| Change the studio facts page (`/identity`) | Site editor → page **Identity**: the name, summary, time zone, row labels and **More facts**. The founder, city, services, email and profiles on it come from **People**, **Site → Contact**, **Services** and **Settings**, so they always match the rest of the site |
| Change the studio name and description search engines read, extra profiles, the site-wide share card or image | **Settings** → Search and sharing |

How the site editor works (`/admin/editor`; the old Pages, Site, Texts and Theme screens open it):
1. Pick a page at the top. The big preview is the real page.
2. Click any part of the preview, or a section in the list on the left, and edit its fields on the right. Drag sections to reorder; the eye hides one; **Add section** opens the library.
3. Every change saves as a draft by itself. Visitors don't see it yet. Undo and redo cover everything (⌘Z, ⇧⌘Z).
4. Check it on desktop, tablet and phone with the buttons at the top, and in dark mode with the moon.
5. **Publish** when happy: it puts this page and any header, footer, theme or text changes live together.

The last 20 published versions of each page and area are kept. **History** puts any of them back into the draft.

Drawings beside the headings: Services, Contact and Careers each open with a line drawing in the site's own style. In the site editor, click that page's first section and use **Drawing** (pick another one, or **No drawing** to hide it) and **Logos in the drawing** (the small tiles on it, in order). Careers can show its team hub card there instead. The private /payment page has the same drawing; show or hide it under **Texts** → **Payment page** → **Drawing beside the heading**.

Light and dark: visitors choose **System, Light or Dark** with the switch on the site. The admin has its own switch in the sidebar.

---

## 4. Insights posts and the LogBook

- **Insights** (sidebar) = articles at /insights. New → write → publish.
- **LogBook** = short photo notes at /log.
- Nothing is ever hard-deleted. **Archive** hides a post everywhere and keeps it in history.

---

## 5. Case studies and services

- **Case studies** = the projects at /work.
- **22 case studies came from the old site. They are drafts marked "needs review".** Check each one (client name, practice, industry, summary), then publish.
- Results figures stay hidden until a client confirms them. Add only numbers the client agreed to.
- The old "… Shopify Store" case studies (18 of them) are **archived**: off /work, the sitemap, llms.txt and the assistant. Nothing was deleted. To bring one back, rewrite it around the outcome, then **Publish**.
- A case study also has: **Our role**, **Public repository**, **Project state** (concept, in progress, live, maintained, archived; this is not the same as publishing, and the site never shows "concept"), **Challenges**, **Solutions**, a **Gallery** of extra screenshots and **Related services**. Leave any of them empty if you have nothing true to say.
- **Studio build** tag: a case study with no **Client** shows a small "Studio build" tag on its card and its page, so nobody reads it as client work. Change the wording in **Tag when there is no client** (for example "Own product"), or untick **Show the tag**. It never shows once a client is filled in, and the site refuses the words sample, placeholder and concept there.
- **Services** = the practices at /services. Each can have a **Category**, an **Image**, its own **Questions** (the shared questions still show) and **Related projects**.

---

## 6. Team and the team hub

- **Team** (sidebar) = the people on /team, in order. Use the up and down arrows to reorder.
- Team members sign in and edit their own profile at **/hub/profile**.
- Their changes wait for you. On **Team** → the person → **Approve and publish**, or **Ask for changes** (with a note they see in the hub).
- **Announcements** = short notes that show on every member's hub.
- A former member can be marked **alumni**.

How someone joins the team:
1. They apply through Careers.
2. In **Applications**, move them to **Hired**. Then press **Send team invite**. The email congratulates them on the role and names their application.
3. The invite link works once and lasts 72 hours. They pick their own password. Sending it again (or **Resend invite** on Team) reuses the same team profile, so nobody is listed twice.
4. The application links to their team record, and the team record says which application they were hired from.

---

## 7. Careers and applications

- **Post a role:** Careers → **New role**. Under **Start from**, keep it blank (the Standard questions), **Copy a role** (its page and form; never its applicants) or **Use a form template**. Fill in the **Details** tab (title, intro, full description, responsibilities, what we provide, requirements, pay, deadline), then build the questions on the **Application form** tab before you save. **Save draft** keeps it off the site; **Save and open** puts it on /careers taking applications.
- **Status** (Publish tab): **Draft** (not on the site), **Open** (listed and taking applications), **Paused**, **Under review**, **Filled** or **Closed**. Only Open takes applications. Paused, Under review, Filled and Closed roles leave the /careers list, but their page stays up with a short notice instead of the Apply button ("Hiring for this role is paused for now", "This role has been filled", and so on), so old links still make sense. **Archive** (More card) hides a role everywhere. Every status keeps its applicants. The notices' wording is in **Texts → Apply page**.
- **Deadline:** the Application deadline on the Details tab shows beside the Apply button. When that day ends (Dhaka time) the role leaves the list, its page says "Applications for this role closed on …", and the form stops taking applications. In the console it shows as **Deadline passed**; move or clear the date to open it again.
- **The list** shows each role as Open, Draft, Deadline passed or its closed status (Paused, Under review, Filled, Closed), with its applicant count. The Closed filter includes every role not taking applications. The top line counts only roles that are really on the live site. Roles marked **Sample** came with the site as examples. They are made-up jobs, so they start as **Draft** and never take applications until you publish one (Publish tab → **Open**); untick "Sample listing" there to make one real.
- **Application form tab:** the questions applicants answer, with a live preview beside them (switch to a phone-sized preview with the phone button). Press **Add a field** and pick one:
  - Text and numbers: short text, long text, email, phone, number, money (an amount with the currency and how often, for example 45,000 BDT per month), date, link, address (street, city, region, postcode and country, or only city and country).
  - Choices: radio buttons, checkboxes, choice buttons, multi-choice buttons, dropdown, multi-select dropdown, yes or no, rating scale.
  - Files and consent: file upload (pick the file types, the size and how many files) and a consent checkbox.
  - Layout: a section heading and a text block (a paragraph of instructions).
  Open a question to change its wording, help text, placeholder, Required, full or half width, its limits (shortest and longest answer, lowest and highest number or amount, fewest and most choices, earliest and latest date) and **Show this question** (only when an earlier answer matches, for example "Who referred you?" only after "Yes"). Drag the handle to reorder (or use the arrow keys), and use the icons to duplicate or delete. Every limit is checked again when the form is sent. Press **Save form**; the apply page changes at once. Name and email are always asked first and the privacy checkbox always comes last.
- **Form templates:** Careers → **Form templates**. **Save as template** on any role's form keeps a copy of its questions; **Start from** on every role lists your published templates beside the built-in ones and other roles' forms. A role always gets its own copy, so changing a template never changes a role. On a template you can **Publish** or **Unpublish** it (unpublished templates are hidden from Start from), **Duplicate** it, or start a **New role from this template**.
- **Applicants tab:** how many people are at each stage, the latest ones, and a link to all of them.
- **Forms** (in the menu) lists every form saved on the site, and marks templates. Job forms are edited in Careers: on a role's Application form tab, or in Form templates.
- **Applications** = everyone who applied, as a list or a board by stage: Applied → Initial screening → Shortlisted → Interview → Technical assessment → Final review → Offer sent → Hired, or Rejected / Withdrawn from any open stage. Open one to read every answer, move it along, add private notes (only admins see them) and email the applicant; its timeline lists each stage change, note, email and invite. **Export CSV** downloads the applications you are looking at (same role, stage and search), with one column per question.
- The wording on the apply page (buttons, the "What happens next" steps, error messages) is in **Texts → Apply page**.

---

## 8. Testimonials

- Client words are shown **exactly as given**. You can publish, hide or feature them. You can't edit the words.
- The **featured** one shows on the home page. Pick it.
- Right now it's Yassin's review (Electric Gadget).
- 18 came from the old site's approved reviews. Check the published set.

---

## 8b. Selected work and sample photos

- The home page shows six **concept** projects: studio ideas, one per service. They carry the **Concept** tag in the admin only; on the site they read as studio work ("A studio exploration."), with no client name, live link or results, and no public page says "concept". Their addresses are plain (`/work/homeware-storefront`); the old `/work/concept-…` links redirect there. Leave **Client** empty on them: an empty client is not shown. Your client projects are all still in **Work**, just not featured.
- To change what the home page shows, tick or untick **Featured** on a project in **Work**.
- Concept covers and the two About photos are **sample photos** (free stock photos). Replace them with your own when you have them.

---

## 8c. Sample content

- **Published always means on the live site.** The dashboard numbers match what visitors see.
- Some items are **samples** so the pages are full until your own are in: five team members (stock photos, not real people), LogBook posts and shop items. The six sample careers roles start as drafts: they are made-up jobs, so they stay off the site until you publish one. Each shows a **Sample** badge in the admin only. The public site never says sample or placeholder: visitors see them as normal items.
- **Replace** (beside the badge) opens the item: put in your own content and untick **Sample**.
- **Remove all samples** is on the dashboard. It hides them all at once; nothing is deleted.
- **Settings → Show sample content** turns all samples on or off. It starts on.

---

## 9. "Worked with" logos

The strip on the home, about and work pages.

**The strip is off for now.** It shows only logos you add: the 12 made-up sample brands that came with the site are hidden for good (they read as clients we never had), and the list labels them **Sample, never shown**.

1. **Logos** → **New mark** (or open one).
2. Upload or pick the client's logo. Use only a real client's logo, and only if they're happy to be named. With no logo the name shows as a text mark.
3. Untick **Show on the site** to hide a mark.
4. Turn the strip on in **Settings** → **Show the “Worked with” strip**. You change its heading there too.

The old text-only client names are still there, hidden. Tick **Show on the site** to bring one back.

---

## 10. Pictures and files (Media)

- **Media** = images on Cloudinary that every editor can pick from.
- Upload there, or straight from any image field.
- Always write **alt text**: one line saying what the picture shows.

---

## 11. Clients and the client portal

- **Clients** = who you bill. **Inquiries** → open a brief → **Make client** turns a lead into a client.
- To give a client portal access: **Clients** → the client → **Invite to portal**.
  - It goes to their billing email. It works once, for 72 hours.
  - No password. Clients sign in with a link sent to their email.
  - In the portal they see their invoices, pay links and projects.
- **Revoke invite** cancels an unused invite. **Remove portal access** takes access away (you can invite them again later).
- Pick which projects the client sees, then **Save projects**.

---

## 12. Invoices and payments

**Rule: a client's payment proof never marks an invoice paid. You always confirm it yourself.**

Send an invoice:
1. **Payments** → **New invoice**.
2. Add lines, then **Issue and email client**. After this the lines are locked. To fix a mistake, **Void** it and issue a new one.
3. The client gets a pay link (shakilxvs.com/pay/…). No sign-in needed.

When a client sends proof:
1. The invoice shows **Proof received**, and you get an email.
2. **Check your bank or wallet app yourself.** Never trust the screenshot alone.
3. Tick the three checks (money arrived, amount matches, reference matches), then **Confirm**. The client gets a receipt.
4. Or **Reject** with a reason. The client is told why.

Other things:
- Money that came another way: **Record a payment**.
- Late invoices are marked overdue and reminded automatically (at most 3 reminders, 7 days apart). You can also send one by hand.
- **Payment details on the pay page are samples right now.** Put in your real bank, Wise, Payoneer, bKash and Nagad details at **Payments → Methods**.

---

## 13. The shop (shop.shakilxvs.com)

The shop is **closed** by default. While closed, its pages say "Opening soon" and no link shows on the site.

- **Shop** (sidebar) → **Open the shop** / **Close the shop**.
- **Drops** = product groups (Drop 01, Drop 02…).
- **Products** = items, with photos, sizes and stock. Digital files are emailed to buyers.
- Before opening: replace or archive the **SAMPLE** drop and products, and check the delivery fees and the cash on delivery note in **Shop → Settings**.

Orders are cash on delivery:
1. A new order shows as **placed**.
2. Move it along: confirmed → packed → shipped → delivered (or cancelled / returned).
3. Press **Mark paid** when the cash is in.
4. Add notes (courier, tracking). Tick "Show on the buyer's tracker" if the buyer should see it.
5. Download all orders as a CSV file.

**Opening the shop needs one extra step first: the `shop.` web address.** Ask your developer to do it (it's in the handover notes):
- add `shop.shakilxvs.com` in Vercel,
- add **one** DNS record in Cloudflare and nothing else (never touch the Dais records),
- set the shop address setting, then redeploy.

Then press **Open the shop**.

---

## 14. Email center and newsletter

**Email** (sidebar) has five tabs:
- **Activity**: every email sent, its status, and how much of the free limit is used (100 a day, 3,000 a month).
- **Templates**: see every email the site sends, and change its words (subject, text, button) with a live preview. "Shared footer" adds a line to every email. "Use the built-in text" puts an email back. "Send test to me".
- **Compose**: email a client, a lead, a team member or an applicant.
- **Broadcasts**: newsletters. Write a draft, then Send. It is queued and goes out within the daily limit.
- **Suppressions**: addresses that bounced or complained. They get no more mail.

Newsletter: people sign up in the site footer and must click a confirm link. Only confirmed people get broadcasts. Every broadcast has an unsubscribe link.

---

## 15. The AI assistant ("Ask shakilxvs")

- **Assistant** (sidebar): turn it on or off, set the daily limit, edit all its wording, and read or delete chats.
- **What it can use**: untick a content type (for example Team profiles) or single pages to keep them out of its answers. They stay on the site.
- **Provider**: shows which AI provider and model are set and whether each setting is there (never the key itself). "Check connection" sends one tiny test request.
- It only answers from what's published on your site. Project requests go to **Inquiries**.
- **It costs nothing.** Without an AI key it answers with site search. With the free Cloudflare key it writes short answers, up to the daily limit.

---

## 16. Audit log

- **Audit log** (sidebar) = every admin change and export: who, what and when.
- Filter it, or download it as CSV. Entries can't be edited or removed.
- **System** (sidebar) = is everything working? Database and migrations, which services are set up (shown as on or off, never the keys), the daily job's last run, email waiting to send, recent errors, owner accounts with two-factor, and who is signed in now.

---

## 17. Undo a bad update to the site

If the site breaks right after an update:
1. Go to **vercel.com** → project **shakilxvs** → **Deployments**.
2. Find the last one that worked (marked Production, before the bad one).
3. Open its **⋯** menu → **Promote to Production**.

The site is back in seconds. Then tell your developer.

This undoes code only. Your content in the admin is not changed. The old site (before the rebuild) can also be brought back the same way, but only in an emergency: ask your developer first.

---

## 18. Your to-do list

Content:
- [ ] Review and publish the **22 draft case studies** (Case studies).
- [ ] Pick the **featured testimonial** and check the published ones.
- [ ] Add real client logos in **Logos**, then turn the **"Worked with" strip** on in Settings (it is off until then).
- [ ] Add **verified results** to case studies.
- [ ] Put your real **payment details** in Payments → Methods.
- [ ] Fill in the **Terms** (governing law), **About** timeline years, and **Careers** pay and benefits. Those lines stay hidden until filled.
- [ ] **Settings**: reply window, contact email, social links.

Accounts and services (your developer can help):
- [ ] **Resend webhook secret**: add the webhook in Resend and put its secret in Vercel. Until then, email status stays at "sent".
- [ ] **Google Search Console**: add shakilxvs.com and submit the sitemap.
- [ ] **Turnstile** (optional): the forms are already protected by Vercel BotID.
- [ ] **XVSTask on Render (`taskxvs`)**: you now manage tasks in another app. Your spreadsheet export has all its data, and XVSTask's own database still holds it; this site no longer does. You may **suspend** XVSTask when you're done with it. **Never delete it.**
