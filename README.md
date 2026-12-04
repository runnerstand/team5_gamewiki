# GameVault

GameVault is a full-stack video game encyclopedia built with React, Vite, Node.js, Express, and MongoDB. Articles pair a MediaWiki infobox and table of contents with Markdown prose, `[[wikilink]]` cross-references, revision history diffs, and a moderated editing queue.

Read [FUNCTIONAL_SPECIFICATION.md](./FUNCTIONAL_SPECIFICATION.md) for the role matrix, collection schemas, and REST API specification.

## Tech stack

The application uses these core packages across the client, server, and database layers:

- **Frontend:** React 18, Vite, React Router (`react-router-dom`), `react-markdown`, `diff`, and plain JavaScript (ES Modules).
- **Backend:** Node.js, Express, Mongoose, `bcrypt`, `jsonwebtoken`, `express-validator`, `cors`, `dotenv`, and plain JavaScript (`"type": "module"`).
- **Database:** MongoDB storing `users`, `genres`, `games`, and `revisions` collections connected by `ObjectId` references.

## Features

GameVault supports these encyclopedia and moderation workflows:

- **Role-based authentication:** Registration, login, and session verification use JWT across `Guest`, `User`, and `Admin` roles.
- **Catalog search, filtering, and sorting:** Visitors filter games by title or developer keyword, filter by genre, and sort by release year or title.
- **Light and dark MediaWiki themes:** Readers switch between light and dark palettes from the header, and the choice persists in `localStorage`.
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
│       │   ├── Game.js
│       │   ├── Genre.js
│       │   ├── Revision.js
│       │   ├── User.js
│       │   └── snapshot.js
│       ├── routes/
│       │   ├── auth.js
│       │   ├── games.js
│       │   ├── genres.js
│       │   └── revisions.js
│       ├── utils/
│       │   ├── articles.js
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
        │   ├── DiffViewer.jsx
        │   ├── Navbar.jsx
        │   ├── WikiMarkdown.jsx
        │   └── WikiSidebar.jsx
        ├── context/
        │   └── AuthContext.jsx
        ├── lib/
        │   └── api.js
        ├── pages/
        │   ├── AdminPages.jsx
        │   ├── ArticleEditorPage.jsx
        │   ├── ArticleHistoryPage.jsx
        │   └── AuthPages.jsx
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

Update `MONGODB_URI` and `JWT_SECRET` in `backend/.env` before running `npm run seed` if you connect to MongoDB Atlas. The API server listens on `http://localhost:5000`.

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

Running `npm run seed` populates 6 genres, 8 games, 9 approved revisions, 1 pending revision on Hades, and 3 demo accounts:

| Role | Email | Password |
| :--- | :--- | :--- |
| Admin | `archivist@gamevault.local` | `archivist123` |
| User | `player1@gamevault.local` | `player123` |
| User | `curator2@gamevault.local` | `curator123` |
