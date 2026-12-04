# GameVault

GameVault is a full-stack video game encyclopedia built with React, Vite, Node.js, Express, and MongoDB. Articles pair a MediaWiki infobox and table of contents with Markdown prose, `[[wikilink]]` cross-references, revision history diffs, and a moderated editing queue.

Read [FUNCTIONAL_SPECIFICATION.md](./FUNCTIONAL_SPECIFICATION.md) for the role matrix, collection schemas, and REST API specification.

## Tech stack

The application uses these core packages across the client, server, and database layers:

- **Frontend:** React 18, Vite, React Router (`react-router-dom`), `react-markdown`, `diff`, and plain JavaScript (ES Modules).
- **Backend:** Node.js, Express, Mongoose, `bcrypt`, `jsonwebtoken`, `express-validator`, `nodemailer`, `cors`, `dotenv`, and plain JavaScript (`"type": "module"`).
- **Database:** MongoDB storing `users`, `genres`, `games`, `revisions`, `notifications`, `newsitems`, and `discussions` collections connected by `ObjectId` references.

## Features

GameVault supports these encyclopedia and moderation workflows:

- **Hardened authentication and email verification:** Registration issues a 6-digit OTP (delivered via SMTP or console fallback in development), login enforces a 15-minute lockout after 5 failed attempts, and suspended accounts are blocked (`403`).
- **Notifications and contributor profiles:** Moderation approvals, rejections, and account status updates populate `/notifications`, and public `/users/:username` pages display contributor stats, bio, avatar, and recent edits.
- **Admin user and archive controls:** Administrators promote, demote, suspend, or reactivate users and restore or permanently delete archived articles from `/admin/users`.
- **Catalog search, filtering, and sorting:** Visitors filter games by title or developer keyword, filter by genre or credit, and sort by release year or title.
- **Evolution timeline:** The `/?view=timeline` toggle arranges matching games chronologically by decade with cover thumbnails and a **History & evolution** callout when a genre is selected.
- **Database-only AI Navigation Assistant:** Clicking **Ask GameVault** opens a closed-book assistant (`POST /api/ai/ask`) grounded exclusively in GameVault's MongoDB records (via optional Gemini API or deterministic local fallback with zero web browsing).
- **Wikipedia In the news and Talk / Community Portal:** The Main Page pairs featured articles with **In the news** (`/api/news`, managed by admins), while `/community` and per-article **Talk** tabs (`/games/:slug/talk`) support verified-user threads, replies, and admin pinning.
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
│       │   ├── NewsItem.js
│       │   ├── Notification.js
│       │   ├── Revision.js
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
        │   ├── DiffViewer.jsx
        │   ├── Navbar.jsx
        │   ├── WikiMarkdown.jsx
        │   └── WikiSidebar.jsx
        ├── context/
        │   ├── AuthContext.jsx
        │   └── PreferencesContext.jsx
        ├── lib/
        │   ├── api.js
        │   └── i18n.js
        ├── pages/
        │   ├── AdminPages.jsx
        │   ├── ArticleEditorPage.jsx
        │   ├── ArticleHistoryPage.jsx
        │   ├── AuthPages.jsx
        │   ├── CommunityPage.jsx
        │   ├── NotificationsPage.jsx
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

Update `MONGODB_URI` and `JWT_SECRET` in `backend/.env` before running `npm run seed` if you connect to MongoDB Atlas. Optional SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) enable real verification emails via Nodemailer; leaving them blank logs 6-digit verification codes to the backend console and displays a development preview banner on `/verify-email`. Optional `GEMINI_API_KEY` and `GEMINI_MODEL` enable Gemini-grounded phrasing in **Ask GameVault** (`POST /api/ai/ask`); leaving `GEMINI_API_KEY` blank falls back automatically to deterministic MongoDB navigation search. The API server listens on `http://localhost:5000`.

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

## Seeded demo accounts

Running `npm run seed` populates 9 genres, 18 games, 19 approved revisions, 1 pending revision, 5 news items, 3 discussions, and 3 demo accounts:

| Role | Email | Password |
| :--- | :--- | :--- |
| Admin | `archivist@gamevault.local` | `archivist123` |
| User | `player1@gamevault.local` | `player123` |
| User | `curator2@gamevault.local` | `curator123` |
