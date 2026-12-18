Build a complete, modern, mobile-responsive Kuri (Rotating Savings Group) Tracker web application from scratch, ready to deploy directly to **GitHub Pages** using **Basic HTML5, CSS3, Bootstrap 5.3, Vanilla JavaScript (ES Modules)**, and **Supabase** (PostgreSQL + Auth + Storage) as the backend.

Do NOT use React, Vite, Node build steps, or PHP/Laravel. The output must be pure static files that run immediately on GitHub Pages.

---

### 1. Strict Visual Design & Color System
Create a sleek, modern, high-contrast dark fintech UI using **strictly** this color combination across the entire application (do not introduce unrelated accent colors like purple, red, orange, or yellow):

* **Primary Background / Canvas:** `#0B0B0C` (Deep Obsidian Black)
* **Surface / Cards / Sidebar / Modals:** `#093E78` (Deep Royal Blue) and subtle dark-tinted variations using opacity (`rgba(9, 62, 120, 0.25)` to `rgba(9, 62, 120, 0.65)`) with crisp `1px solid rgba(9, 62, 120, 0.8)` borders.
* **Accent / Active / Paid / CTA Highlight:** **Lime Green** (`#A3E635` / `#84CC16`) — use strictly for primary buttons, active tabs/sidebar links, "PAID" badges, checked checkboxes, progress bars, KPI highlights, and winner celebration accents.
* **Typography & Neutrals:** Pure white (`#FFFFFF`) for primary headings/data and soft cool gray (`#CBD5E1` / `#94A3B8`) for muted labels. Use the **Inter** font from Google Fonts.
* **UI Polish:** Smooth transitions, rounded cards (`border-radius: 14px`), subtle glassmorphic borders, responsive bottom/offcanvas drawer navigation on mobile, and clean tabular numbers (`font-variant-numeric: tabular-nums`) for all currency figures.

---

### 2. Project Folder Structure (GitHub Pages Ready)
Generate the following clean folder structure so both `/` and `/admin` work on GitHub Pages with zero 404 errors:

```text
kuri-tracker/
├── index.html          # Public read-only view (/)
├── admin/
│   └── index.html      # Admin login + full CRUD dashboard (/admin)
├── css/
│   └── style.css       # Shared custom dark theme (#0B0B0C, #093E78, Lime Green)
├── js/
│   ├── config.js       # Supabase URL, Anon Key, and client initialization
│   └── app.js          # Shared UI rendering, month-locking, and Supabase logic
├── schema.sql          # Complete Supabase SQL setup (Tables + Seed + RLS + Storage)
└── README.md           # Step-by-step Supabase & GitHub Pages setup guide


3. Kuri Business Rules & Core Specifications
Total Pool: ₹50,000 per month (₹5,000 × 10 members).

Duration: 10 months, from January 2027 to October 2027.

Monthly Schedule:

Due / Final Payment Date: 9th of every month (e.g., 09 Mar 2027).

Draw Date: 10th of every month (e.g., 10 Mar 2027).
4. Routing & Role-Based Permissions (Admin: shobishpp@gmail.com)
Public View (index.html at /):

No login required.

Strictly Read-Only: Members can view the dashboard, past results, current month payments, and winner history, but cannot add, edit, delete, or check/uncheck any payment. All payment checkboxes appear disabled (read-only) with clear Lime Green check styling when paid.

Admin View (admin/index.html at /admin):

Protected by a clean dark-themed Email & Password login screen using supabase.auth.signInWithPassword().

Pre-fill or use shobishpp@gmail.com as the admin email, and authenticate against Supabase Auth (do NOT hardcode the plaintext password directly in the frontend JS file).

Once authenticated, renders the exact same layout and sidebar as the public view, but unlocks all Add / Edit / Delete / Check-to-Pay / Set Winner controls plus a Logout button.

Security must be enforced at the database level via Supabase Row Level Security (RLS) restricted strictly to auth.jwt() ->> 'email' = 'shobishpp@gmail.com'.

5. Sidebar Navigation & Feature Details
Sidebar Item 1: Members
Displays all 10 Kuri members in a clean responsive card grid / table showing:

Member avatar photo (from Supabase Storage member-photos bucket, or a clean #093E78/Lime Green initials circle fallback if no photo is uploaded).

Full Name and Phone number.

Total Months Paid (X / 10) and Total Amount Paid (₹XX,XXX).

Prize Status (Winner - [Month] in Lime Green badge, or Pending Draw).

Admin Only Controls:

+ Add Member button opening a Bootstrap modal (Name, Phone, optional Photo file upload to member-photos).

Edit and Delete buttons on every member row/card (with a confirmation modal before deleting).

Sidebar Item 2: Monthly Payments
Displays horizontal month tabs from Jan 2027 to Oct 2027.

Public Month-Locking Rule (CRITICAL):

Calculate the current year-month (YYYY-MM) from the user's device date (new Date()).

Admin can see and click all 10 month tabs (Jan 2027 – Oct 2027).

Public users can ONLY see tabs for past months and the current active month (month.year_month <= currentYM). Do NOT show future month tabs to public users until that month has actually started. (Include a graceful fallback message if opened before Jan 2027.)

Month Header Bar: Displays the selected month's Final Payment Date (9th), Draw Date (10th), live collection progress bar (Lime Green fill), and X / 10 Paid (₹XX,XXX / ₹50,000).

Prize Winner Section (Per Month):

Displays the Prize Winner for the selected month.

Admin Only: An input/selector where Admin can type or select the member's name as the Prize Winner for that month and click Save Winner.

Payments Table (All 10 Members):

Columns: Member (Avatar + Name) | Amount (₹5,000) | Paid (Checkbox) | Payment Date | Status (Paid in Lime Green / Pending in muted #093E78 outline).

Auto-Date Checkbox Logic (Admin): When Admin checks the Paid checkbox for a member, immediately upsert the record to Supabase with is_paid = true and paid_date = today's date (YYYY-MM-DD). When unchecked, set is_paid = false and paid_date = null. Show a subtle Lime Green toast notification on save.

Live Sync: Subscribe to Supabase Realtime (postgres_changes) so whenever Admin marks someone as paid, public users see the updated checkbox and date instantly without refreshing.

Past Winner History Section (Always Accessible)
Include a concise Prize Winners History table showing all completed months: Month, Draw Date, Winner Name (with avatar if available), and Status so public members can always check who won last month and earlier months.

6. Winner Celebration Popup (Public View)
When a public user opens index.html, automatically check the latest month that has a saved winner_name.

Display a sleek, modern Bootstrap celebration modal featuring:

Subtle Lime Green border glow on #0B0B0C / #093E78 background.

Heading: "🎉 Congratulations — [Month Label] Winner!"

Winner's photo (matched from the members table photo_url if available; if no photo exists, show a large stylized initials avatar).

Winner's full name prominently in Lime Green / White and prize amount (₹50,000).

A clean Close button so users can dismiss the popup and continue using the normal view.

7. Supabase Backend (schema.sql)
Generate a complete, ready-to-run schema.sql file that creates:

members table (id, name, phone, photo_url, created_at).

months table (month_no, year_month, label, due_date, draw_date, winner_name, winner_member_id, updated_at), pre-seeded with Jan 2027 through Oct 2027 (due on the 9th, draw on the 10th).

payments table (id, month_no, member_id, is_paid, paid_date) with UNIQUE(month_no, member_id).

Row Level Security (RLS) enabled on all three tables:

SELECT policy: USING (true) (Public read-only).

ALL (Insert/Update/Delete) policy: restricted strictly to auth.jwt() ->> 'email' = 'shobishpp@gmail.com'.

Comments with instructions for creating the public member-photos Storage bucket and disabling public sign-ups in Supabase Authentication.

8. Output Requirements
Generate the complete, production-ready code for every file (schema.sql, css/style.css, js/config.js, js/app.js, index.html, admin/index.html, and README.md) with no placeholders or // TODO stubs.





## TASK NEED TO UPDATE

each person need an id