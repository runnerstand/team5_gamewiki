# GameVault

GameVault is a full-stack video game encyclopedia built with React, Vite, Node.js, Express, and MongoDB. Articles pair a MediaWiki infobox and table of contents with Markdown prose, `[[wikilink]]` cross-references, revision history diffs, and a moderated editing queue.

Read [FUNCTIONAL_SPECIFICATION.md](./FUNCTIONAL_SPECIFICATION.md) for the role matrix, collection schemas, and REST API specification.

## Tech stack

The application uses these core packages across the client, server, and database layers:

- **Frontend:** React 18, Vite, React Router (`react-router-dom`), `react-markdown`, `diff`, and plain JavaScript (ES Modules).
- **Backend:** Node.js, Express, Mongoose, `bcrypt`, `jsonwebtoken`, `express-validator`, `multer`, `nodemailer`, `cors`, `dotenv`, and plain JavaScript (`"type": "module"`).
- **Database:** MongoDB storing `users`, `genres`, `games`, `revisions`, `notifications`, `newsitems`, `discussions`, `teams`, and `guestverifications` collections connected by `ObjectId` references.

## Features

GameVault supports these encyclopedia and moderation workflows:

- **Hardened authentication and email verification:** Registration issues a 6-digit OTP (delivered via SMTP or console fallback in development), login enforces a 15-minute lockout after 5 failed attempts, and suspended accounts are blocked (`403`).
- **Editorial teams and two-stage review:** WikiProject teams (`/teams`, `/teams/:slug`) curate assigned articles and run stage-1 peer review (`pending_team` with self-review blocked) before forwarding verified edits to admins (`pending_admin` with a **Team verified by** badge in `/admin/review`).
- **Notifications and contributor profiles:** Moderation, team review, membership, and account alerts populate `/notifications`, and `/users/:username` presents a Fandom/Wikipedia masthead with team badges, contribution counters, **Contributed articles**, and **Edit history** tabs.
- **Admin user, article governance, and team controls:** Administrators verify, unlock, promote, demote, suspend, or reactivate accounts, assign **Editorial Team** and **Edit Policy** (`open`, `team_only`, `admin_locked`) across all active and archived articles, create teams, and manage archived articles and news from `/admin/users`.
- **Catalog search, Genre Category mode, A-Z bar, and Evolution timeline:** Visitors filter games by title or developer keyword, `All | 0-9 | A-Z` letter filter, genre, or clickable infobox credit. Selecting a genre or filter switches into Wikipedia Category mode (`Category: <Genre>`), and `/?view=timeline` arranges matching games chronologically by decade with sidebar quick-jump headings.
- **True Wikipedia semi-protection (`Edit` vs. `View source`), Bookmarks, and Cached AI Vietnamese Translation:** `GET /api/games/:slug` computes authoritative `canEdit` from `editPolicy` and team membership so **Article**, **Talk**, and **View history** show **Edit** for authorized editors and automatically switch to **View source** (`?view=source`, with lock indicator, protection notice, Copy Markdown, and raw Infobox metadata) for read-only or protected views. Every article also features a top-right **`English | Tiếng Việt`** switcher backed by write-through cached AI translation (`POST /api/games/:slug/translate` storing `translations.vi` in MongoDB per `game.version`), plus **☆ Bookmark / ★ Bookmarked** (`POST /api/users/me/bookmarks/:slug`) synced with Profile -> **Bookmarks**.
- **Hover navbar boxes, root zoom scaling, collapsible sidebar accordions, and accessibility:** Top-bar features organize into hover/click dropdown boxes (`Admin`, `<username>` / `Account`, `Appearance`) alongside a navbar-docked **Ask GameVault** button, `html[data-font-size]` uses root `%` scaling (`87.5%` / `100%` / `112.5%`) so titles and prose resize cleanly with zoom, the sticky left sidebar uses collapsible `▾`/`▸` accordion portals, and articles display crisp **Spoiler Warning** tags with zero blur and clean black-on-white print CSS from Dark Mode.
- **Database-only AI Navigation Assistant:** The navbar-docked **Ask GameVault** button (and sidebar link) opens a closed-book assistant (`POST /api/ai/ask`) grounded exclusively in GameVault's MongoDB records (via optional Gemini API with automatic Flash model fallback or deterministic local fallback with zero web browsing).
- **Wikipedia In the news and 3-level Talk / Community Portal (with Guest email-verified Article Talk):** The Main Page pairs featured articles with **In the news** (`/api/news`, managed by admins), while discussions follow a clear 3-level hierarchy with Wikipedia-style scope notice banners: **General Forum** and **All Article Talk** at `/community`, WikiProject **Team Talk** tabs inside `/teams/:slug` (pinnable by team leads and admins), and per-article **Talk** tabs at `/games/:slug/talk`. On Article Talk pages only, unauthenticated Guests can verify a 6-digit email OTP (`POST /api/discussions/guest/request-code` and `/guest/verify-code`) to comment and reply with a **Guest** badge and optional email reply notifications, while `guestEmail` is stripped from every public API response and guest permissions remain strictly restricted to Article Talk.
- **VisualEditor toolbar, cover upload modal, compact selectors, and collapsible sidebar:** The article editor provides a Wikipedia VisualEditor-style toolbar (Undo/Redo, Heading, Text style + `Ctrl+B`/`Ctrl+I`, searchable `[[Wiki Link]]` picker, List, Insert), a **Choose / Edit Cover Image** modal (drag-and-drop/browse JPEG/PNG upload up to 2 MB via `/api/uploads/cover` or URL), compact single-box chip selectors (`TagSelectBox`) for Platforms and Modes, and a collapsible `≡` sidebar toggle next to the wordmark.
- **Spoiler warning tags, sticky outline, and accessibility:** Articles with `hasSpoilers` or plot/lore sections display crisp Wikipedia **Spoiler Warning** tags with zero blur, a sticky **Contents** sidebar tracking `##` and `###` sections, an **Appearance** dropdown (theme, text size, width), and **English / Tiếng Việt** UI chrome switching.
- **Cover art and captioned figures:** Articles display verified infobox cover art with a text-plate fallback and render inline Markdown images in bordered Wikipedia figure frames.
- **Clickable Infobox credits:** Selecting a game's developer, director, composer, engine, or platform opens the timeline filtered to matching entries.
- **Revision history and line diffs:** The `/games/:slug/history` page lists every snapshot, compares any two revisions line by line, and lets authors or admins revert to older approved versions.
- **Moderation queue:** Edits from regular users enter `/admin/review` (`202 Accepted`) for admin approval or rejection with a required reason, whereas admin edits publish directly (`200 OK`).
- **Optimistic edit conflict detection:** Sending a stale `baseVersion` returns `409 Conflict`, and the editor displays side-by-side server and local text panes for merging.
- **Internal wikilinks and red links:** Existing `[[wikilink]]` targets link in blue and populate **What links here** backlinks. Missing targets appear as red links that prefill `/games/new?title=...` for logged-in contributors.

## Folder structure

```text
GameVault/
├── .gitignore
├── FUNCTIONAL_SPECIFICATION.md
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── config/
│       │   └── db.js
│       ├── middleware/
│       │   ├── auth.js
│       │   └── validate.js
│       ├── models/
│       │   ├── Discussion.js
│       │   ├── Game.js
│       │   ├── Genre.js
│       │   ├── GuestVerification.js
│       │   ├── NewsItem.js
│       │   ├── Notification.js
│       │   ├── Revision.js
│       │   ├── Team.js
│       │   ├── User.js
│       │   └── snapshot.js
│       ├── routes/
│       │   ├── ai.js
│       │   ├── auth.js
│       │   ├── discussions.js
│       │   ├── games.js
│       │   ├── genres.js
│       │   ├── news.js
│       │   ├── notifications.js
│       │   ├── revisions.js
│       │   ├── teams.js
│       │   ├── uploads.js
│       │   └── users.js
│       ├── utils/
│       │   ├── articles.js
│       │   ├── mailer.js
│       │   └── wikilinks.js
│       ├── seed.js
│       └── server.js
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── components/
        │   ├── AiNavigatorDrawer.jsx
        │   ├── CoverImageModal.jsx
        │   ├── DiffViewer.jsx
        │   ├── DiscussionBoard.jsx
        │   ├── EditConflictBox.jsx
        │   ├── LeadParagraph.jsx
        │   ├── Navbar.jsx
        │   ├── TagSelectBox.jsx
        │   ├── VisualEditorToolbar.jsx
        │   ├── WikiMarkdown.jsx
        │   └── WikiSidebar.jsx
        ├── context/
        │   ├── AuthContext.jsx
        │   └── PreferencesContext.jsx
        ├── lib/
        │   ├── api.js
        │   └── i18n.js
        ├── pages/
        │   ├── admin/
        │   │   ├── AdminAccessGate.jsx
        │   │   ├── AdminArchivedTab.jsx
        │   │   ├── AdminArticlesTab.jsx
        │   │   ├── AdminGenresPage.jsx
        │   │   ├── AdminNewsTab.jsx
        │   │   ├── AdminReviewPage.jsx
        │   │   ├── AdminTeamsTab.jsx
        │   │   └── AdminUsersPage.jsx
        │   ├── ArticleEditorPage.jsx
        │   ├── ArticleHistoryPage.jsx
        │   ├── ArticlePage.jsx
        │   ├── AuthPages.jsx
        │   ├── CommunityPage.jsx
        │   ├── HomePage.jsx
        │   ├── NotFoundPage.jsx
        │   ├── NotificationsPage.jsx
        │   ├── TeamsPage.jsx
        │   └── UserProfilePage.jsx
        ├── utils/
        │   └── wikilinks.js
        ├── App.jsx
        ├── index.css
        └── main.jsx
```

## Setup instructions

### Prerequisites

- Node.js 18 or newer
- MongoDB running locally (`mongodb://127.0.0.1:27017/gamevault`) or a MongoDB Atlas connection string

### 1. Configure, seed, and start the backend

```bash
cd backend
cp .env.example .env
npm install
npm run seed
npm run dev
```

Update `MONGODB_URI` and `JWT_SECRET` in `backend/.env` before running `npm run seed` if you connect to MongoDB Atlas. Optional SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) enable real email delivery via Nodemailer for account verification OTPs, Guest Article Talk 6-digit OTPs, and optional Article Talk reply notifications; leaving them blank logs codes and notification summaries to the backend console and displays a development preview code on `/verify-email` and Article Talk guest verification. For Gmail with 2-Step Verification enabled, generate a Gmail App Password and configure `backend/.env` with placeholder values replaced by your own credentials:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-16-char-app-password
SMTP_FROM="GameVault <your-email@gmail.com>"
```

Never commit `backend/.env` or hardcode real credentials in source files. Optional `GEMINI_API_KEY` and `GEMINI_MODEL` enable Gemini-grounded phrasing in **Ask GameVault** (`POST /api/ai/ask`); leaving `GEMINI_API_KEY` blank falls back automatically to deterministic MongoDB navigation search. The API server listens on `http://localhost:5000`.

### 2. Configure and start the frontend

Open a second terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open the URL printed by Vite (`http://localhost:5173`).

### 3. Production build check

```bash
cd frontend
npm run build
```

### 4. Deploy to Render (Backend) & Vercel (Frontend)

1. **MongoDB Atlas Network Access:** Ensure `0.0.0.0/0` is allowed in Atlas **Network Access** so Render's dynamic outbound IPs can connect, and run `npm run seed` against your `MONGODB_URI` if starting from an empty database.
2. **Backend on Render:** Create a **Web Service** connected to this repository (or use [render.yaml](render.yaml) as a Blueprint):
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Environment Variables:** `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN=1d`, `CORS_ORIGIN=https://<your-vercel-domain>.vercel.app,http://localhost:5173`, `ALLOW_OTP_PREVIEW=true`, plus optional `GEMINI_API_KEY` / `BREVO_API_KEY` + `BREVO_SENDER_EMAIL` (Render Free blocks outbound SMTP ports 25/465/587, so leave `SMTP_*` empty on Render Free and use `BREVO_API_KEY` over HTTPS or `ALLOW_OTP_PREVIEW=true` for on-screen OTP demo verification).
3. **Frontend on Vercel:** Import the same repository in **Vercel** ([frontend/vercel.json](frontend/vercel.json) provides the SPA rewrite rule for client-side routes):
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Environment Variable:** `VITE_API_URL=https://<your-render-service>.onrender.com/api`

> **Free-tier notes:** Render Free services sleep after 15 minutes of inactivity (first request takes ~30–60s to wake), and newly uploaded local images in `backend/uploads/` are ephemeral across container restarts (seeded external cover URLs remain persistent).

## Seeded demo accounts

Running `npm run seed` populates 2 editorial teams, 9 genres, 18 games, 19 approved revisions, 2 pending revisions (1 `pending_team` on Hades and 1 `pending_admin` on Celeste), 5 news items, 5 discussions (1 Community Portal, 2 Article Talk, 2 Team Talk), and 3 demo accounts:

| Role | Email | Password |
| :--- | :--- | :--- |
| Admin | `archivist@gamevault.local` | `archivist123` |
| User | `player1@gamevault.local` | `player123` |
| User | `curator2@gamevault.local` | `curator123` |
