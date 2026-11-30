# GameVault

GameVault is a full-stack video game encyclopedia built with React, Vite, Node.js, Express, and MongoDB. Each game entry combines a wiki-style metadata infobox with a Markdown article body, backed by relational Mongoose schemas for users, genres, and games.

Read [FUNCTIONAL_SPECIFICATION.md](./FUNCTIONAL_SPECIFICATION.md) for the role matrix, collection schemas, feature requirements, and REST API specification.

## Tech stack

- **Frontend:** React 18, Vite, React Router (`react-router-dom`), `react-markdown`, plain JavaScript (ES Modules)
- **Backend:** Node.js, Express, Mongoose, `bcrypt`, `jsonwebtoken`, `express-validator`, `cors`, `dotenv`, plain JavaScript (`"type": "module"`)
- **Database:** MongoDB (`users`, `genres`, and `games` collections with `ObjectId` references)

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
│       ├── models/
│       │   ├── Game.js
│       │   ├── Genre.js
│       │   └── User.js
│       └── server.js
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── index.css
        └── main.jsx
```

## Setup instructions

### Prerequisites

- Node.js 18 or newer
- MongoDB running locally on `mongodb://127.0.0.1:27017/gamevault` or a MongoDB Atlas connection string (the backend server still boots and reports `dbState: "disconnected"` on `/api/health` if MongoDB is offline)

### 1. Configure and start the backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

The API server listens on `http://localhost:5000`. Verify the health endpoint:

```bash
curl http://localhost:5000/api/health
```

Expected response:

```json
{
  "status": "ok",
  "service": "gamevault-api",
  "dbState": "connected"
}
```

### 2. Configure and start the frontend

Open a second terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open the URL printed by Vite (typically `http://localhost:5173`). The navigation bar displays links for all Phase 1 and Phase 2 routes (`/`, `/games/:slug`, `/games/new`, `/login`, `/register`, `/admin/genres`) alongside a live status badge polling `GET /api/health`.

### 3. Production build check

To verify the frontend compiles for production:

```bash
cd frontend
npm run build
```
