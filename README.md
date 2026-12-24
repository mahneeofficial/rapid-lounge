# Rapid Lounge Voi — Enterprise Hospitality & Nightlife SaaS Platform

[![License: Proprietary](https://img.shields.io/badge/License-Proprietary-orange.svg)](https://github.com/mahneeofficial/rapid-lounge)
[![Tech Stack](https://img.shields.io/badge/Stack-React_%7C_TypeScript_%7C_Tailwind_%7C_Node.js_%7C_Supabase-blue)](https://github.com/mahneeofficial/rapid-lounge)

**Rapid Lounge Voi** is a production-grade, full-stack digital management and hospitality SaaS platform built specifically for high-end lounges, clubs, and entertainment hubs in Kenya. It features automated M-Pesa Till reconciliation, digital waiter POS dispatch, QR entrance verification, role-based staff portals, and a 15-tab manager command center.

---

## 🌟 Key Features

- **Live M-Pesa Daraja API Integration**: Automated STK Push dispatches and payment verification using Head Office Shortcode (`1346033`) → Buy Goods Till (`1815773`).
- **Digital Waiter POS & KDS**: Real-time order dispatch feed for waiters, bartenders, chefs, and cashiers with role-based PIN login and live presence monitoring.
- **Cashier & Fraud Protection Desk**: M-Pesa vs. Cash shift reconciliation, 1-click "Settle All" waiter handover, CSV export, and automatic **flagged-phone warning alerts** against the `blocked_phones` table.
- **Manager Ops & Z-Report Suite**: Live low-stock alerts, daily expense tracking, shift revenue breakdowns, and end-of-day Z-Report reconciliation.
- **Lounge Pro Tools**: Printable Table QR Code Generator, Waiter Sales & Tip Leaderboard, Bottle-Keep / VIP Locker Tracker, Live DJ Song Request & Shoutout Queue, and 1-click Owner WhatsApp Daily Summary.
- **Back-Office Management Suite**: Supplier Debt ("Deni") Tracker, Room Damage & Linen Inspection Checklists, Lost & Found Register, Staff Advances & Attendance Log, Printable Corporate/Event Invoice Builder, and Generator/Gas/Water Maintenance Schedule.
- **VIP Table, Room & Event Booking**: Interactive floor map, live event poster studio with early-bird ticket caps (`X tickets left!` / `SOLD OUT` scarcity badges), and QR digital entrance passes.
- **Enterprise UI/UX**: Glassmorphism dark/light/system theme toggle, floating WhatsApp quick-order button, cookie compliance banner, and responsive mobile-first design.

---

## 🛠️ Tech Stack

- **Frontend**: React, TypeScript, Tailwind CSS, Vite, Lucide Icons (hosted on **Vercel**).
- **Backend**: Node.js, Express, Axios — Safaricom Daraja API integration (hosted on **Render**).
- **Database & Auth**: Supabase (PostgreSQL tables synced in real time).

---

## 📂 Project Structure

```text
rapid-lounge/
├── server.js                      # Node.js Express backend & M-Pesa Daraja API
├── src/
│   ├── App.tsx                    # Main router, theme manager & hash guards
│   ├── main.tsx                   # React DOM entry point
│   ├── supabaseClient.ts          # Supabase client initialization
│   ├── index.css                  # Tailwind CSS directives & global styling
│   ├── components/
│   │   ├── Navbar.tsx             # Enterprise glassmorphism navigation
│   │   ├── Hero.tsx               # Landing page hero section
│   │   ├── MenuSection.tsx        # Digital waiter menu & sort/filter engine
│   │   ├── VipBooking.tsx         # VIP table, booth & overnight room booking
│   │   ├── EventsSection.tsx      # Public events schedule with ticket caps
│   │   ├── ManagerModal.tsx       # 15-tab Admin Command Center shell
│   │   ├── admin/                 # Ops, Pro Tools, Back-Office, Cashier, KDS, Roster, Events
│   │   ├── booking/               # Unit grid, QR pass & M-Pesa checkout modal
│   │   ├── waiter/                # Role-based staff login & order dispatch feed
│   │   └── ui/                    # Custom modals, Footer, WhatsApp button & Cookie banner
├── package.json
└── README.md


## 🚀 Getting Started Locally

### 1. Clone the Repository

```bash
git clone https://github.com/mahneeofficial/rapid-lounge.git
cd rapid-lounge
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables
Create a `.env` file in the root directory:

```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_API_BASE_URL=http://localhost:5000

SAF_CONSUMER_KEY=your_daraja_consumer_key
SAF_CONSUMER_SECRET=your_daraja_consumer_secret
SAF_PASSKEY=your_daraja_passkey
SAF_SHORTCODE=1346033
SAF_TILL_NUMBER=1815773
SAF_CALLBACK_URL=https://rapid-lounge.onrender.com/api/callback
PORT=5000
```

### 4. Run the Application
Start the backend server:

```bash
node server.js
```

Start the Vite frontend development server in a separate terminal:

```bash
npm run dev
```

## 📦 Production Deployment

* **Frontend (Vercel):** Connected to `mahneeofficial/rapid-lounge` (`main` branch), Vite preset (`npm run build` -> `dist/`). Requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (and `VITE_API_BASE_URL=https://rapid-lounge.onrender.com` if read by the frontend).
* **Backend API (Render):** Web Service running `npm install` -> `node server.js` at https://rapid-lounge.onrender.com. Requires all `SAF_*` environment variables with `SAF_CALLBACK_URL=https://rapid-lounge.onrender.com/api/callback`.
* **Database (Supabase):** Hosted PostgreSQL database containing orders, reservations, menu items, staff roster, bottle-keeps, DJ requests, supplier debts, room inspections, lost & found, advances, and maintenance logs.

### Portal Access Routes
* **Customer Site:** `/`
* **Staff Terminal:** `/#rl-floor-ops-v901`
* **Manager Command Center:** `/#rl-portal-v829`

## ✒️ Author & Contributors

* **Brian Kimani Khalid** — Lead Systems Architect & Full Stack Engineer

© 2026 Rapid Lounge Voi. All Rights Reserved.
