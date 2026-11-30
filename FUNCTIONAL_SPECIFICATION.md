# GameVault functional specification

GameVault is a community-driven video game encyclopedia built with React, Vite, Node.js, Express, and MongoDB. Users browse game articles featuring structured metadata infoboxes and Markdown write-ups, while contributors and administrators curate the catalog.

## 1. User roles and permissions

GameVault enforces role-based access control across three roles.

| Role | Description | Permitted actions |
| :--- | :--- | :--- |
| **Guest** | Unauthenticated visitor | Browse the game catalog, search, filter by genre or platform, sort listings, view game detail pages (infobox and Markdown article), and register or log in. |
| **User** | Registered community member (`role: "user"`) | All Guest actions, plus create new game entries, edit or delete game entries where they are the `author`, and view their profile. |
| **Admin** | Platform moderator (`role: "admin"`) | All User actions, plus edit or delete any game entry regardless of author, and create, update, or delete genres in the genre administration panel. |

## 2. MongoDB collections and schemas

The database uses three Mongoose collections connected through `ObjectId` references.

### 2.1 `users` collection (`User` model)

Stores account credentials, profile details, and authorization roles.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key. |
| `username` | `String` | Required, unique, trimmed, 3 to 30 chars | Public display handle. |
| `email` | `String` | Required, unique, lowercase, trimmed | Login identifier. |
| `password` | `String` | Required, hashed with `bcrypt` | Encrypted password digest. |
| `role` | `String` | Required, enum `["user", "admin"]`, default `"user"` | Authorization tier. |
| `avatarUrl` | `String` | Optional, default `""` | Profile avatar image URL. |
| `bio` | `String` | Optional, default `""`, max 300 chars | Short contributor bio. |
| `createdAt` | `Date` | Auto-generated | Account creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Last profile update timestamp. |

### 2.2 `genres` collection (`Genre` model)

Stores canonical game genres managed by administrators.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key referenced by `games.genre`. |
| `name` | `String` | Required, unique, trimmed | Display name such as `"Action RPG"`. |
| `slug` | `String` | Required, unique, lowercase, trimmed, indexed | URL-safe identifier such as `"action-rpg"`. |
| `description` | `String` | Optional, default `""` | Summary of the genre's characteristics. |
| `createdAt` | `Date` | Auto-generated | Creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Update timestamp. |

### 2.3 `games` collection (`Game` model)

Stores encyclopedia articles, infobox facts, and relational links to `Genre` and `User`.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key. |
| `title` | `String` | Required, trimmed | Official game title. |
| `slug` | `String` | Required, unique, lowercase, trimmed, indexed | URL-safe key used by `/games/:slug`. |
| `summary` | `String` | Required, trimmed, max 500 chars | Short synopsis shown on catalog cards. |
| `content` | `String` | Required | Full encyclopedia article written in Markdown. |
| `coverImage` | `String` | Optional, default `""` | URL for the infobox cover art. |
| `developer` | `String` | Required, trimmed | Lead development studio. |
| `publisher` | `String` | Optional, default `""`, trimmed | Publishing company. |
| `releaseYear` | `Number` | Required, min 1950, max 2100 | Initial release year. |
| `platforms` | `[String]` | Default `[]` | Target platforms such as `["PC", "PS5"]`. |
| `rating` | `Number` | Min 0, max 10, default 0 | Community or editorial score from 0 to 10. |
| `genre` | `ObjectId` | Required, `ref: "Genre"` | Foreign key pointing to `genres._id`. |
| `author` | `ObjectId` | Required, `ref: "User"` | Foreign key pointing to `users._id`. |
| `createdAt` | `Date` | Auto-generated | Article creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Last revision timestamp. |

## 3. Core feature specifications

### 3.1 Authentication and authorization
- Registration (`POST /api/auth/register`) validates email format, username length, and password strength via `express-validator`, hashes passwords with `bcrypt`, and issues a signed JWT.
- Login (`POST /api/auth/login`) verifies credentials and returns the user payload with a signed JWT expiring according to `JWT_EXPIRES_IN`.
- Protected routes read `Authorization: Bearer <token>`, attach `req.user`, and enforce ownership or admin status before mutating records.

### 3.2 Search, filter, and sort catalog (`/`)
- Keyword search matches game `title` and `summary` case-insensitively.
- Filters narrow results by `genre` (`ObjectId` or slug), `platform`, and `releaseYear`.
- Sorting orders results by `rating` (descending), `releaseYear` (newest first), `createdAt`, or `title` (alphabetical).
- Pagination supports `page` and `limit` query parameters with total count metadata.

### 3.3 Game detail infobox and Markdown viewer (`/games/:slug`)
- Displays a two-column encyclopedia layout.
- The main column renders the `content` field as formatted HTML using `react-markdown`.
- The sidebar infobox presents cover art, developer, publisher, release year, populated `genre.name`, platform tags, score badge, and populated `author.username`.

### 3.4 Game CRUD (`/games/new` and edit flows)
- Authenticated users create games with automatic slug generation from `title`.
- Authors and administrators can update infobox fields and Markdown content or delete the entry.
- Referential integrity checks verify that the submitted `genre` ID exists in the `genres` collection.

### 3.5 Genre administration (`/admin/genres`)
- Administrators create, rename, edit descriptions for, and delete genres.
- Slug uniqueness is enforced at both validation and database index levels.
- Deleting a genre checks whether existing games reference that genre first.

### 3.6 Input validation and UI states
- Backend endpoints validate payloads at the HTTP boundary with `express-validator` and normalize errors through a centralized error middleware.
- Frontend views handle four explicit states for network operations: loading indicator, populated data view, empty state when filters match zero games, and error banner with retry action.
- A persistent header status badge queries `GET /api/health` to display live API and MongoDB connectivity.

## 4. REST API routes

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns service health and Mongoose connection state (`dbState`). |
| `POST` | `/api/auth/register` | Public | Creates a new user account and returns a JWT. |
| `POST` | `/api/auth/login` | Public | Authenticates credentials and returns a JWT. |
| `GET` | `/api/auth/me` | User, Admin | Returns the currently authenticated user's profile. |
| `GET` | `/api/genres` | Public | Lists all genres sorted alphabetically. |
| `POST` | `/api/genres` | Admin | Creates a new genre with a unique name and slug. |
| `PUT` | `/api/genres/:id` | Admin | Updates a genre's name, slug, or description. |
| `DELETE` | `/api/genres/:id` | Admin | Deletes a genre if no games reference it. |
| `GET` | `/api/games` | Public | Lists games with `search`, `genre`, `platform`, `sort`, `page`, and `limit` query support. |
| `GET` | `/api/games/:slug` | Public | Fetches a single game by slug with populated `genre` and `author`. |
| `POST` | `/api/games` | User, Admin | Creates a new game entry linked to `req.user._id` as `author`. |
| `PUT` | `/api/games/:id` | Author, Admin | Updates an existing game entry. |
| `DELETE` | `/api/games/:id` | Author, Admin | Deletes a game entry. |
