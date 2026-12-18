# Kuri (Rotating Savings Group) Tracker

A modern, mobile-responsive, pure-static **Kuri Tracker** web application built with **HTML5, CSS3, Bootstrap 5.3, Vanilla JavaScript (ES Modules)**, and **Supabase** (PostgreSQL + Auth + Storage + Realtime). Ready to deploy directly to **GitHub Pages** with zero build steps.

---

## Business Rules

- **Monthly Pool:** ₹50,000 (`₹5,000 × 10 members`)
- **Duration:** 10 months (`Jan 2027` – `Oct 2027`)
- **Final Payment Date:** 9th of every month
- **Draw Date:** 10th of every month
- **Public View (`/`):** Strictly read-only, live-synced via Supabase Realtime, with automatic month-locking (`month.year_month <= currentYM`) and a Winner Celebration Popup for the latest winner.
- **Admin View (`/admin/`):** Protected by Supabase Email/Password authentication (`shobishpp@gmail.com`) and enforced at the database level via Row Level Security (RLS).

---

## Folder Structure

```text
├── index.html          # Public read-only view (/)
├── admin/
│   └── index.html      # Admin login + full CRUD dashboard (/admin/)
├── css/
│   └── style.css       # Dark fintech theme (#0B0B0C, #093E78, #A3E635)
├── js/
│   ├── config.js       # Supabase URL, Anon Key, and client initialization
│   └── app.js          # Shared UI rendering, month-locking, Realtime & CRUD logic
├── schema.sql          # Complete Supabase SQL setup (Tables + Seed + RLS + Storage)
└── README.md           # Setup & deployment guide
```

---

## Step 1: Supabase Setup

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase Dashboard, paste the entire contents of `schema.sql`, and click **Run**.
   - This creates the `members`, `months` (pre-seeded Jan 2027 – Oct 2027), and `payments` tables.
   - Enables Row Level Security (RLS) with public `SELECT` and write access restricted strictly to `shobishpp@gmail.com`.
   - Enables Realtime (`supabase_realtime` publication) on all three tables.
   - Creates the public `member-photos` Storage bucket and its RLS policies.
3. Configure **Authentication**:
   - Go to **Authentication → Providers → Email** and ensure Email is enabled.
   - Go to **Authentication → Sign In / Providers** (or **Auth Settings**) and **disable "Allow new users to sign up"** so no one else can register.
   - Go to **Authentication → Users → Add User → Create new user**:
     - Email: `shobishpp@gmail.com`
     - Password: *(choose a strong password)*
     - Check **Auto Confirm User** and click **Create user**.

---

## Step 2: Connect Frontend to Supabase

1. In Supabase Dashboard, go to **Project Settings → API**.
2. Copy your **Project URL** and **anon public key**.
3. Open `js/config.js` and replace:
   ```js
   export const SUPABASE_URL = 'https://YOUR_PROJECT_REF.supabase.co';
   export const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';
   ```

---

## Step 3: Deploy to GitHub Pages

1. Push all files in this folder to a GitHub repository.
2. Go to your repository **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**.
4. Choose `main` (or your default branch) and `/ (root)` folder, then click **Save**.
5. Wait ~1 minute for GitHub Pages to publish:
   - Public Dashboard: `https://<username>.github.io/<repo>/`
   - Admin Dashboard: `https://<username>.github.io/<repo>/admin/`

*(Relative paths are used across `index.html` and `admin/index.html`, so both root custom domains and `/<repo>/` subpaths work with zero 404 errors.)*
