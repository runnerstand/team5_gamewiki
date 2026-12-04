# GameVault functional specification

GameVault is a video game encyclopedia built with React, Vite, Node.js, Express, and MongoDB. Readers explore articles with structured infoboxes, Markdown prose, `[[wikilink]]` cross-references, and revision diffs. Contributors and administrators curate articles through a moderated revision pipeline.

## 1. User roles and permissions

GameVault enforces role-based access control across three roles.

| Role | Description | Permitted actions |
| :--- | :--- | :--- |
| **Guest** | Unauthenticated visitor | Browse and filter the encyclopedia index, switch to the Evolution timeline, read articles with Spoiler-free mode, inspect infoboxes, view revision history and line diffs, and create an account or log in. |
| **User** | Registered community member (`role: "user"`) | Perform all Guest actions, create new game articles (`/games/new`), submit edits to the pending moderation queue (`202`), and revert articles where they are the `author` to any older `approved` revision. |
| **Admin** | Platform moderator (`role: "admin"`) | Perform all User actions, publish edits directly (`200`), approve or reject pending revisions (`/admin/review`), revert any article to an older `approved` revision, soft-archive and restore articles, and manage genres (`/admin/genres`). |

## 2. MongoDB collections and schemas

The database uses four Mongoose collections connected through `ObjectId` references.

### 2.1 `users` collection (`User` model)

Stores account credentials, profile details, and authorization roles.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key. |
| `username` | `String` | Required, unique, trimmed, 3 to 30 chars | Public display handle. |
| `email` | `String` | Required, unique, lowercase, trimmed | Login identifier. |
| `password` | `String` | Required, hashed with `bcrypt` | Encrypted password digest. |
| `role` | `String` | Enum `["user", "admin"]`, default `"user"` | Authorization tier. |
| `avatarUrl` | `String` | Optional, default `""` | Profile avatar image URL. |
| `bio` | `String` | Optional, default `""`, max 300 chars | Short contributor bio. |
| `createdAt` | `Date` | Auto-generated | Account creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Last profile update timestamp. |

### 2.2 `genres` collection (`Genre` model)

Stores canonical game genres managed by administrators.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key referenced by `games.genre` and `revisions.genre`. |
| `name` | `String` | Required, unique, trimmed | Display name such as `"Action RPG"`. |
| `slug` | `String` | Required, unique, lowercase, trimmed | URL-safe identifier such as `"action-rpg"`. |
| `description` | `String` | Optional, default `""` | Summary of the genre's characteristics. |
| `createdAt` | `Date` | Auto-generated | Creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Update timestamp. |

### 2.3 `games` collection (`Game` model)

Stores the currently published encyclopedia article, infobox metadata, version counter, soft-archive flag, and parsed wikilinks.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key referenced by `revisions.article`. |
| `title` | `String` | Required, trimmed | Official game title. |
| `subtitle` | `String` | Optional, default `""`, trimmed | Short encyclopedia descriptor. |
| `slug` | `String` | Required, unique, lowercase, trimmed | URL-safe key used by `/games/:slug`. |
| `summary` | `String` | Required, trimmed, max 500 chars | Lead synopsis paragraph. |
| `content` | `String` | Required | Full article body written in Markdown with `[[Target]]` links. |
| `coverImage` | `String` | Optional, default `""`, valid `http://` or `https://` URL when set | Optional cover art URL displayed in the infobox and timeline thumbnails. |
| `coverCaption` | `String` | Optional, default `""`, trimmed, max 200 chars | Caption displayed beneath the infobox cover image. |
| `developer` | `String` | Required, trimmed | Lead development studio. |
| `publisher` | `String` | Optional, default `""`, trimmed | Publishing company. |
| `director` | `String` | Optional, default `""`, trimmed | Game director credits. |
| `composer` | `String` | Optional, default `""`, trimmed | Soundtrack composer credits. |
| `engine` | `String` | Optional, default `""`, trimmed | Game engine name. |
| `modes` | `String` | Optional, default `""`, trimmed | Supported play modes. |
| `releaseYear` | `Number` | Required, min 1950, max 2100 | Initial release year. |
| `platforms` | `[String]` | Default `[]` | Target platforms such as `["PC", "PlayStation 5"]`. |
| `rating` | `Number` | Min 0, max 10, default 0 | Community or editorial score from 0 to 10. |
| `genre` | `ObjectId` | Required, `ref: "Genre"` | Foreign key pointing to `genres._id`. |
| `author` | `ObjectId` | Required, `ref: "User"` | Foreign key pointing to `users._id`. |
| `currentRevision` | `ObjectId` | Optional, `ref: "Revision"`, default `null` | Points to the active published revision snapshot. |
| `version` | `Number` | Default `1` | Monotonic optimistic concurrency version incremented on live updates. |
| `archived` | `Boolean` | Default `false` | Soft-archive flag hiding articles from public listings. |
| `links` | `[String]` | Default `[]` | Deduplicated target slugs extracted from `[[...]]` syntax in `content`. |
| `createdAt` | `Date` | Auto-generated | Article creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Last revision timestamp. |

### 2.4 `revisions` collection (`Revision` model)

Stores full historical snapshots of every article creation, direct admin edit, pending user submission, and revert operation. Indexed on `{ article: 1, revisionNumber: -1 }`.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key. |
| `article` | `ObjectId` | Required, `ref: "Game"` | Parent game article. |
| `revisionNumber` | `Number` | Required | Sequential revision counter per article (`1`, `2`, `3`, ...). |
| `editor` | `ObjectId` | Required, `ref: "User"` | User who authored the snapshot. |
| `title`, `subtitle`, `summary`, `content`, `coverImage`, `coverCaption`, `developer`, `publisher`, `director`, `composer`, `engine`, `modes`, `releaseYear`, `platforms`, `genre` | Snapshot | Matches `Game` snapshot constraints | Complete point-in-time copy of the article and infobox metadata. |
| `editSummary` | `String` | Required, trimmed, max 200 chars | Brief description of what changed and why. |
| `status` | `String` | Enum `["pending", "approved", "rejected"]`, default `"pending"`, indexed | Moderation state. |
| `reviewedBy` | `ObjectId` | Optional, `ref: "User"`, default `null` | Admin who approved or rejected the revision. |
| `rejectReason` | `String` | Optional, default `""`, trimmed, max 300 chars | Explanation recorded when an edit is rejected. |
| `createdAt` | `Date` | Auto-generated | Submission timestamp. |
| `updatedAt` | `Date` | Auto-generated | Review decision timestamp. |

## 3. Core feature specifications

### 3.1 Authentication and authorization (`/login`, `/register`)
- Registration (`POST /api/auth/register`) validates `username` (3 to 30 chars), `email` (lowercased and trimmed), and `password` (minimum 6 chars). It hashes passwords with `bcrypt`, returns `409` on duplicate accounts, and issues a signed JWT.
- Login (`POST /api/auth/login`) verifies credentials via `bcrypt.compare` and returns `{ token, user }`.
- Frontend `AuthContext` validates persisted tokens on startup via `GET /api/auth/me` and populates the Wikipedia personal toolbar in the header.

### 3.2 MediaWiki catalog, theme, and article reader (`/`, `/games/:slug`)
- The main portal (`/`) supports search by `title` or `developer`, genre filtering via `?genre=` synced with the left sidebar, credit filtering via `?developer=`, `?director=`, `?composer=`, `?engine=`, and `?platform=`, and sorting (`year_desc`, `year_asc`, `title_asc`). When a credit filter is active, a MediaWiki banner names the active filter and provides a **Clear filter** action.
- The **Evolution timeline** view (`/?view=timeline`) displays matching games in a vertical timeline sorted by `releaseYear` ascending and grouped by decade (such as `1980s` through `2020s`), showing cover thumbnails when `coverImage` is present. The sort selector locks to `year_asc` in this view. Switching between **Index** and **Evolution timeline** keeps active `?genre=` and credit filters, and filtering by a genre shows a **History & evolution of `<genre>`** callout with that genre's `description` from `GET /api/genres`.
- Dark and light MediaWiki palettes toggle from the header and persist in `localStorage`.
- The **Spoiler-free** toggle in `Navbar` defaults to enabled and saves `gamevault-spoiler-free` in `localStorage`. When enabled, `WikiMarkdown` splits article Markdown on `## ` headings outside fenced code blocks and keeps each heading visible for table of contents anchors. It blurs non-empty section bodies whose headings match `SPOILER_HEADING_PATTERN` (`/\b(?:(?:sub)?plots?|(?:back)?stor(?:y|ies|ylines?)|lore|endings?|narratives?|spoilers?)\b/i`) until the reader reveals a section. Navigating to another article or toggling spoiler-free mode resets revealed sections, and article editor previews always render unblurred.
- Article pages (`/games/:slug`) render Markdown content next to the right-floated infobox, a generated table of contents, and **What links here** backlinks in the sidebar and footer. Admins also see **Archive** and **Restore** controls.
- The infobox renders `<figure>` cover art with an optional `coverCaption` when `coverImage` loads, and falls back to the archival text plate if `coverImage` is empty or fails to load. `Developer`, `Director`, `Composer`, `Engine`, and each `Platform` entry link to `/?<credit>=<value>&view=timeline`.
- Inline Markdown images (`![Caption](https://...)`) render in bordered MediaWiki `<figure>` frames with lazy loading and `<figcaption>` text in both light and dark themes.
- Articles must maintain a neutral, factual encyclopedic tone with no gameplay walkthroughs or strategy guides. The default seed archive (`backend/src/seed.js`) populates 9 genres and 18 landmark titles spanning the 1980s through the 2020s with verified cover images and captioned figures.
- Existing `[[Target Title]]` and `[[Target Title|Label]]` links render in blue. Missing targets render as red links (`#ba0000`) that route logged-in contributors to `/games/new?title=<TargetTitle>`.

### 3.3 Create, edit, and `409` edit conflict resolution (`/games/new`, `/games/:slug/edit`)
- The editor collects infobox credits (`Developer`, `Publisher`, `Director`, `Composer`, `Engine`, `Modes`, `Platforms`), optional `Cover image URL` (validated as `http://` or `https://` with a live thumbnail preview), and optional `Cover caption` (up to 200 characters). An inline editor hint reminds authors of `![Caption](https://...)` image syntax and neutral encyclopedic style.
- Creating an article (`POST /api/games`) extracts `links`, creates approved Revision `#1`, and links `currentRevision`.
- Editing an article (`PUT /api/games/:slug`) sends `baseVersion` and `editSummary`. If `baseVersion` differs from `game.version`, the API returns `409 Conflict` with `{ serverVersion, serverGame }`.
- On a `409 Conflict`, the editor displays side-by-side **Latest saved version on server** and **Your unsaved text** panes with **Reload latest version and re-apply**.
- Edits by `admin` publish immediately (`200`). Edits by `user` create a `pending` revision (`202`) without modifying the live article.

### 3.4 Revision history, color diff, and revert (`/games/:slug/history`)
- The history page displays all revisions newest first with **From** and **To** comparison radio buttons, timestamps, editor identity, status badge, edit summary, and rejection reason.
- Selecting two revisions renders `DiffViewer` using `diffLines` from `diff` to show changed infobox metadata rows (including `composer`, `coverImage`, and `coverCaption`) and line-by-line `+` and `-` diffs.
- Article authors and admins can click **Revert** on any older `approved` revision (`POST /api/games/:slug/revert/:revisionId`), creating a new approved revision and incrementing `game.version`.

### 3.5 Admin moderation queue and genre management (`/admin/review`, `/admin/genres`)
- `/admin/review` lists `pending` revisions (`GET /api/revisions/pending`) and renders an expandable `DiffViewer` comparing the live article against the proposed snapshot. Moderators choose **Approve and publish** (`POST /api/revisions/:id/approve`) or **Reject with reason** (`POST /api/revisions/:id/reject`).
- `/admin/genres` provides inline genre creation, renaming, description updates, and deletion. Deleting a genre returns `409` if any game still references it.

## 4. REST API routes

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns service status and Mongoose `dbState`. |
| `POST` | `/api/auth/register` | Public | Creates a new `user` account and returns `{ token, user }`. |
| `POST` | `/api/auth/login` | Public | Authenticates credentials and returns `{ token, user }`. |
| `GET` | `/api/auth/me` | User, Admin | Returns the authenticated user profile without `password`. |
| `GET` | `/api/genres` | Public | Lists all genres sorted by name. |
| `POST` | `/api/genres` | Admin | Creates a genre with unique name and slug. |
| `PUT` | `/api/genres/:id` | Admin | Updates a genre name, slug, or description. |
| `DELETE` | `/api/genres/:id` | Admin | Deletes a genre if no games reference it (`409` if in use). |
| `GET` | `/api/games` | Public | Lists non-archived games (or all when admin passes `?includeArchived=true`) with `search`, `genre`, `developer`, `director`, `composer`, `engine`, `platform`, and `sort`. |
| `GET` | `/api/games/:slug` | Public | Fetches a single game with populated `genre`, `author`, `currentRevision`, `backlinks`, and `pendingCount`. |
| `POST` | `/api/games` | User, Admin | Creates a new article (`version: 1`) and approved Revision `#1`. |
| `PUT` | `/api/games/:slug` | User, Admin | Checks `baseVersion` (`409` on conflict); applies live (`200`) for admins or queues pending revision (`202`) for users. |
| `GET` | `/api/games/:slug/revisions` | Public | Lists all revisions for an article sorted newest first. |
| `POST` | `/api/games/:slug/revert/:revisionId` | Author, Admin | Copies an older `approved` revision into a new approved revision and updates the live game. |
| `DELETE` | `/api/games/:slug` | Admin | Soft-archives an article (`archived: true`). |
| `POST` | `/api/games/:slug/restore` | Admin | Restores a soft-archived article (`archived: false`). |
| `GET` | `/api/revisions/pending` | Admin | Lists all `pending` revisions sorted oldest first for moderation. |
| `POST` | `/api/revisions/:id/approve` | Admin | Approves a pending revision, applies its snapshot, and increments `game.version`. |
| `POST` | `/api/revisions/:id/reject` | Admin | Rejects a pending revision with a required `rejectReason`. |
