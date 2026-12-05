# ثانوية المتفوقين الثانية — Second High School for Outstanding Students

A complete, production-ready, full-stack bilingual (**Arabic RTL / English LTR**) school website, REST + Socket.IO API server, and **Expo React Native** mobile app for **Grade 2 (Sections A, B, C)**.

---

## Project Structure

```text
/
├── client/          # React + Vite + Tailwind CSS + Framer Motion web app (PWA)
├── server/          # Express + Mongoose + GridFS + Socket.IO + Web/Expo Push backend
├── shared/          # Fixed Grade 2 timetable & 13-subject color tokens (shared by Web, Server & Mobile)
├── mobile/          # Expo React Native TypeScript mobile app (iOS & Android)
├── server.ts        # Unified dev/production server entry point (port 3000)
├── .env.example     # Documented environment variable template
└── package.json     # Web & server scripts + automated test runner
```

---

## Core Sections & Features

- **Home Page**: Clean 3-card layout (**Assignments**, **News** with latest-news preview, **Schedule**) with shared-element & RTL-aware transitions.
- **Assignments**: Daily section viewer (`A` / `B` / `C`), interactive date picker, subject colors & custom SVG icons, 4K WebP banners, "Mark as done" personal progress tracking, due-date urgency badges, searchable Arabic-tolerant archive, print / A4 PDF export, and private student comments (text or voice).
- **News**: Pinned posts, bilingual categories, live search, real-time Socket.IO updates, and private student comments (text or voice).
- **Schedule**: Fixed Sunday–Thursday 6-period Grade 2 timetable (`shared/timetable.js`), teacher names, exam countdowns, and printable schedule export.
- **Student Experience**: Optional passwordless name registration, "My messages" private inbox, opt-in Web Push & Expo Push notifications with quiet hours, and Accessibility controls (text size `A− / A / A+`, High Contrast, Reduce Motion).

---

## 1. Quick Start (Web & Server)

```bash
# 1. Install dependencies
npm install

# 2. Copy the environment template and fill in your values
cp .env.example .env

# 3. Start the full-stack development server on http://localhost:3000
npm run dev
```

If `MONGODB_URI` is left as a placeholder or temporarily unreachable, the server logs a clear warning and starts in built-in in-memory demo mode so you can still preview the site immediately. For persistent production data, connect MongoDB Atlas (see below).

---

## 2. Connecting MongoDB Atlas

1. Sign in at [MongoDB Atlas](https://cloud.mongodb.com) and create a free **M0** cluster.
2. Under **Database Access**, create a database user with **Read and write to any database** permissions.
3. Under **Network Access**, allow your server IP (or `0.0.0.0/0` for cloud hosts with dynamic IPs).
4. Click **Connect → Drivers → Node.js** and copy the `mongodb+srv://...` connection string.
5. Paste it into `MONGODB_URI` inside `.env` (replace `<password>` with your database user password) and restart the server.

---

## 3. Environment Variables (`.env`)

All configuration is read from `.env` (never hard-coded). Never commit `.env` to Git.

| Variable | Description | Example / Default |
|---|---|---|
| `NODE_ENV` | Runtime mode (`development` or `production`) | `development` |
| `PORT` | Server port | `3000` |
| `CLIENT_URL` | Allowed web origin for CORS & CSRF checks | `http://localhost:3000` |
| `MONGODB_URI` | MongoDB Atlas connection URI (`mongodb+srv://...`) | *(your Atlas URI)* |
| `MONGODB_DB_NAME` | Database name inside MongoDB | `school_site` |
| `JWT_SECRET` | Long random secret (32+ chars) for signing auth tokens | *(random 64-char string)* |
| `JWT_EXPIRES_IN` | Session JWT lifetime | `30d` |
| `OWNER_SETUP_KEY` | One-time secret key used to create the Owner account | *(strong private key)* |
| `VITE_ADMIN_KEY_SEQUENCE` | Hidden desktop keyboard shortcut to open Admin Panel | `kmzx` |
| `SESSION_IDLE_DAYS` | Days of inactivity before a student session expires | `30` |
| `APP_TIMEZONE` | School local timezone for dates, exams & quiet hours | `Asia/Baghdad` |
| `MAX_UPLOAD_MB` | Maximum upload file size in MB | `10` |
| `GEMINI_API_KEY` | *(Optional)* Enables the AI bilingual name helper on registration | *(leave blank to hide)* |
| `VOICE_MAX_SECONDS` | Maximum voice comment length in seconds | `60` |
| `VOICE_RETENTION_DAYS` | Auto-delete old voice files after N days (`0` = keep forever) | `90` |
| `COMMENT_RATE_LIMIT_PER_HOUR` | Max private comments per student per hour | `10` |
| `VAPID_PUBLIC_KEY` | Web Push VAPID public key *(optional — enables browser push)* | *(generated below)* |
| `VAPID_PRIVATE_KEY` | Web Push VAPID private key *(keep secret on server)* | *(generated below)* |
| `VAPID_SUBJECT` | Contact email or URL for Web Push (e.g. `mailto:admin@school.edu`) | `mailto:admin@school.edu` |
| `BACKUP_ENABLED` | Enables automated nightly Owner backups (`true` / `false`) | `true` |
| `BACKUP_RETENTION_COUNT` | Number of automatic nightly backup archives to keep | `7` |
| `EXPO_ACCESS_TOKEN` | *(Optional)* Expo Push access token for high-volume mobile push | *(optional)* |

### Generating Web Push VAPID Keys

```bash
npx web-push generate-vapid-keys
```

Copy the generated `Public Key` into `VAPID_PUBLIC_KEY`, `Private Key` into `VAPID_PRIVATE_KEY`, and set `VAPID_SUBJECT=mailto:your-email@example.com`.

---

## 4. Hidden Admin Panel & First-Run Owner Setup

The Admin Panel is **completely hidden** from regular visitors — there are no public links to it.

### Opening the Admin Panel
- **Desktop Web**: Press the hidden key sequence **`k` `m` `z` `x`** anywhere outside a text input (configurable via `VITE_ADMIN_KEY_SEQUENCE`).
- **Mobile Web**: Tap the school logo in the top header **7 times quickly** (or visit `/admin` directly).
- **Mobile App (`/mobile`)**: Tap the school logo on the Home screen **7 times quickly** within 3 seconds.

### Creating the Owner Account (One-Time Setup)
1. Open the Admin Panel before any Owner account exists — you will automatically see the **First-Run Owner Setup** form.
2. Enter your **`OWNER_SETUP_KEY`** (exact value from `.env`).
3. Choose an Owner **username**, **strong password** (min 6 characters), and bilingual display names (default: **أمير حيدر / Ameer Haider**).
4. Submit to create the Owner account and sign in immediately. Once created, the setup route is permanently locked.

---

## 5. Admin Panel Tabs & Permissions Summary

Every Admin tab is guarded on **both** the client UI and the backend API (`/api/v1/admin/*`). The **Owner** automatically has all permissions plus exclusive access to Owner-only tabs.

| Tab | Required Permission | Capabilities |
|---|---|---|
| **Dashboard** | Any Admin | Live overview of today's assignments, news, upcoming exams, unread private comments, scheduled queue, and online admins |
| **Assignments** | `assignments` | Publish, edit, or delete assignments by date & section (`A/B/C`), attach files/images, save drafts, or schedule future publication |
| **News** | `news` | Create, edit, pin, delete, draft, or schedule bilingual news articles with optimized WebP images |
| **News Categories** | `newsCategories` | Manage bilingual news category names, badge colors, and sort order |
| **Exams** | `exams` | Create, edit, delete, draft, or schedule exam dates, times, sections, and notes |
| **Teachers** | `teachers` | Assign or update bilingual teacher names for each section, day, and period |
| **Notifications** | `notifications` | Broadcast or schedule top-bar & push alerts to Everyone, a Section (`A/B/C`), or a specific student |
| **Login Requests** | `loginRequests` | Approve or reject multi-device student login requests in real time (with optional sign-out of the previous device) |
| **Users (Students)** | `users` | Search registered students, remove accounts, or *(Owner only)* promote a student to Admin |
| **Comments Inbox** | `comments` | Read and reply (text or voice) to private student conversations, claim/take over threads (5-min lock), close/reopen, soft-delete messages, and mute/unmute students |
| **Statistics** | `statistics` | View strictly anonymous daily views, top articles/assignments, and section engagement charts |
| **Scheduled & Drafts** | `scheduled` | Review, publish immediately, or cancel draft and future-scheduled assignments, news, exams, and notifications |
| **Admins & Roles** | **Owner Only** | Create sub-admins, toggle granular permissions per admin, reset passwords, or remove admins |
| **Activity Log** | **Owner Only** | Immutable, read-only audit trail of admin actions (never stores private student comment contents) |
| **Backups & Export** | **Owner Only** | Download complete JSON + CSV ZIP backups (optionally with voice files), inspect nightly backups, or safely restore school content |
| **Settings** | **Owner Only** | Edit school/owner names, footer text, default language, upload a new school logo (auto-extracts theme palette), customize light/dark colors, or change Owner password |

---

## 6. Mobile App (`/mobile` — Expo React Native)

The `/mobile` folder contains a complete iOS & Android Expo React Native app that shares `shared/timetable.js` and `shared/subjectThemes.js` with the website and connects to `/api/v1/*` using `expo-secure-store` Bearer JWT authentication.

### Running Locally with Expo Go

```bash
cd mobile
npm install
cp .env.example .env
```

Edit `mobile/.env` and set `EXPO_PUBLIC_API_URL` to your running server's URL:
- Local Wi-Fi testing on a real phone: `http://<YOUR_COMPUTER_LAN_IP>:3000`
- Production server: `https://your-school-domain.com`

Then launch Expo:

```bash
npx expo start
```

Scan the QR code with the **Expo Go** app (Android/iOS) or press `a` (Android emulator) / `i` (iOS simulator).

### Building Standalone Installers (EAS Build)

```bash
cd mobile
npm install -g eas-cli
eas login

# Preview Android APK / iOS internal build
eas build --profile preview --platform android

# Production store builds
eas build --profile production --platform all
```

---

## 7. Running Automated Tests

The test suite verifies the fixed Grade 2 timetable, all 13 subject color tokens & WCAG AA contrast, Arabic search normalization, input sanitization, moderation & CSV formula protection, and a full end-to-end security & privacy integration suite (cross-student isolation, private voice streaming auth, RBAC, draft/scheduled hiding, backup ZIP hygiene, and instant token revocation):

```bash
npm test
```

Type-check and build the production bundle:

```bash
npm run lint
npm run build
```

---

## 8. Backup & Restore

- **Manual Download**: Sign in as **Owner → Backups → Download Full Backup (ZIP)** to export all school settings, categories, assignments, news, exams, teachers, minimal student directory, and Activity Logs in both JSON and Excel-ready UTF-8 CSV formats. Passwords, secrets, and private comment text are never exported unless voice archives are explicitly opted in.
- **Automated Nightly Backups**: Controlled via `BACKUP_ENABLED=true` and `BACKUP_RETENTION_COUNT=7` in `.env`, stored privately in MongoDB GridFS and downloadable exclusively by the Owner.
- **Safe Restore**: Upload a previously exported `backup-full.json` from the Backups tab to restore categories, exams, and teacher assignments without overwriting admin credentials or the immutable Activity Log.

---

## 9. Production Deployment Checklist

1. Set `NODE_ENV=production`, a strong 64-character `JWT_SECRET`, a private `OWNER_SETUP_KEY`, and your production `CLIENT_URL` (HTTPS).
2. Configure `MONGODB_URI` pointing to your MongoDB Atlas cluster.
3. Generate and configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` for Web Push notifications.
4. Build the frontend bundle and start the unified Node server:
   ```bash
   npm run build
   npm start
   ```
5. Open the hidden Admin Panel (`kmzx`) and complete the one-time Owner setup.
