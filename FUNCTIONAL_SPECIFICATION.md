# GameVault functional specification

GameVault is a video game encyclopedia built with React, Vite, Node.js, Express, and MongoDB. Readers explore articles with structured infoboxes, Markdown prose, `[[wikilink]]` cross-references, and revision diffs. Contributors and administrators curate articles through a moderated revision pipeline.

## 1. User roles and permissions

GameVault enforces role-based access control across three roles.

| Role | Description | Permitted actions |
| :--- | :--- | :--- |
| **Guest** | Unauthenticated visitor | Browse and filter the encyclopedia index (`A-Z` bar, Genre Category mode, Evolution timeline), customize Appearance (theme, text size, reading width) and UI language (`EN`/`VI`), read articles with Spoiler Warning tags, inspect infoboxes and **View source** (`?view=source`), view revision history and line diffs, view public contributor profiles (`/users/:username`), browse teams and discussions, comment and reply exclusively on Article Talk pages (`/games/:slug/talk`) after verifying a 6-digit email OTP (with optional reply email notifications and private `guestEmail`), query **Ask GameVault**, and create an account or log in. |
| **User** | Registered community member (`role: "user"`) | Perform all Guest actions, verify email via 6-digit OTP (`/verify-email`), bookmark/unbookmark articles (`POST /api/users/me/bookmarks/:slug`) and manage saved articles under Profile -> **Bookmarks**, read notifications (`/notifications`), edit own profile bio and avatar (`PUT /api/users/me`), join or leave editorial teams (`/teams`), upload JPEG/PNG cover images (`POST /api/uploads/cover`), create new game articles (`/games/new`), submit edits to team peer review (`pending_team`) or admin verification (`pending_admin`, HTTP `202`) once verified, peer-review teammates' `pending_team` edits (`team-approve` / `team-reject`, self-review blocked with `403`), participate in Community Portal / Article Talk / Team Talk (team leads can pin inside their own Team Talk), and revert articles where they are the `author` to any older `approved` revision (respecting `editPolicy`). |
| **Admin** | Platform moderator (`role: "admin"`) | Perform all User actions, publish edits directly (`200`), approve or reject `pending_admin` / `pending` revisions (`/admin/review`), revert any article to an older `approved` revision, manage article governance (`editorialTeam`, `editPolicy`), soft-archive, restore, and permanently delete archived articles, verify/unlock/promote/suspend user accounts and create editorial teams (`/admin/users`), and manage genres (`/admin/genres`). |

## 2. MongoDB collections and schemas

The database uses nine Mongoose collections connected through `ObjectId` references.

### 2.1 `users` collection (`User` model)

Stores account credentials, email verification state, lockout counters, profile details, and authorization roles.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key. |
| `username` | `String` | Required, unique, trimmed, 3 to 30 chars | Public display handle. |
| `email` | `String` | Required, unique, lowercase, trimmed | Login identifier. |
| `password` | `String` | Required, hashed with `bcrypt` | Encrypted password digest. |
| `role` | `String` | Enum `["user", "admin"]`, default `"user"` | Authorization tier. |
| `status` | `String` | Enum `["active", "suspended"]`, default `"active"`, indexed | Account standing (`suspended` blocks login and JWT access with `403`). |
| `isVerified` | `Boolean` | Default `false` | Email verification status required before creating or editing articles. |
| `verificationCodeHash` | `String` | Default `""` | `bcrypt` hash of the active 6-digit OTP (stripped from API responses). |
| `verificationExpiresAt` | `Date` | Optional, default `null` | Expiration timestamp for the active OTP (10 minutes). |
| `lastVerificationSentAt` | `Date` | Optional, default `null` | Timestamp enforcing the 60-second resend cooldown. |
| `failedLoginAttempts` | `Number` | Default `0` | Consecutive failed password counter (stripped from API responses). |
| `lockUntil` | `Date` | Optional, default `null` | Temporary login lockout expiry (+15 minutes after 5 failed attempts). |
| `lastLoginAt` | `Date` | Optional, default `null` | Timestamp of the most recent successful login. |
| `avatarUrl` | `String` | Optional, default `""` | Profile avatar image URL. |
| `bio` | `String` | Optional, default `""`, max 300 chars | Short contributor bio. |
| `bookmarks` | `[ObjectId]` | `ref: "Game"`, default `[]` | Saved encyclopedia articles shown on the user's **Bookmarks** tab. |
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
| `coverImage` | `String` | Optional, default `""`, valid `http://`, `https://`, or `/uploads/<file>` path | Optional cover art URL or uploaded asset path displayed in the infobox and timeline thumbnails. |
| `coverCaption` | `String` | Optional, default `""`, trimmed, max 200 chars | Caption displayed beneath the infobox cover image. |
| `developer` | `String` | Required, trimmed | Lead development studio. |
| `publisher` | `String` | Optional, default `""`, trimmed | Publishing company. |
| `director` | `String` | Optional, default `""`, trimmed | Game director credits. |
| `composer` | `String` | Optional, default `""`, trimmed | Soundtrack composer credits. |
| `engine` | `String` | Optional, default `""`, trimmed | Game engine name. |
| `modes` | `String` | Optional, default `""`, trimmed | Supported play modes. |
| `releaseYear` | `Number` | Required, min 1950, max 2100 | Initial release year. |
| `platforms` | `[String]` | Default `[]` | Target platforms such as `["PC", "PlayStation 5"]`. |
| `hasSpoilers` | `Boolean` | Default `false` | Marks articles containing major plot or ending spoilers for Wikipedia warning tags. |
| `rating` | `Number` | Min 0, max 10, default 0 | Community or editorial score from 0 to 10. |
| `genre` | `ObjectId` | Required, `ref: "Genre"` | Foreign key pointing to `genres._id`. |
| `author` | `ObjectId` | Required, `ref: "User"` | Foreign key pointing to `users._id`. |
| `currentRevision` | `ObjectId` | Optional, `ref: "Revision"`, default `null` | Points to the active published revision snapshot. |
| `version` | `Number` | Default `1` | Monotonic optimistic concurrency version incremented on live updates. |
| `archived` | `Boolean` | Default `false` | Soft-archive flag hiding articles from public listings. |
| `editorialTeam` | `ObjectId` | Optional, `ref: "Team"`, default `null` | Assigned WikiProject editorial team responsible for stage-1 peer review. |
| `editPolicy` | `String` | Enum `["open", "team_only", "admin_locked"]`, default `"open"` | Controls who may submit edits to the article. |
| `links` | `[String]` | Default `[]` | Deduplicated target slugs extracted from `[[...]]` syntax in `content`. |
| `translations.vi` | `Subdocument` | Optional, default `null` (`{ title, subtitle, summary, coverCaption, content, sourceVersion, translatedAt }`) | Write-through cached Vietnamese translation synced to `Game.version` (served straight from MongoDB on cache hits). |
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
| `title`, `subtitle`, `summary`, `content`, `coverImage`, `coverCaption`, `developer`, `publisher`, `director`, `composer`, `engine`, `modes`, `releaseYear`, `platforms`, `hasSpoilers`, `genre` | Snapshot | Matches `Game` snapshot constraints | Complete point-in-time copy of the article and infobox metadata. |
| `editSummary` | `String` | Required, trimmed, max 200 chars | Brief description of what changed and why. |
| `status` | `String` | Enum `["pending_team", "pending_admin", "pending", "approved", "rejected"]`, default `"pending_admin"`, indexed | Two-stage moderation state. |
| `teamReviewedBy` | `ObjectId` | Optional, `ref: "User"`, default `null` | Teammate or admin who verified stage-1 team peer review. |
| `teamReviewedAt` | `Date` | Optional, default `null` | Timestamp when stage-1 team peer review completed. |
| `reviewedBy` | `ObjectId` | Optional, `ref: "User"`, default `null` | Admin or team reviewer who approved or rejected the revision. |
| `rejectReason` | `String` | Optional, default `""`, trimmed, max 300 chars | Explanation recorded when an edit is rejected. |
| `createdAt` | `Date` | Auto-generated | Submission timestamp. |
| `updatedAt` | `Date` | Auto-generated | Review decision timestamp. |

### 2.5 `notifications` collection (`Notification` model)

Stores moderation outcome and account standing alerts for contributors.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key. |
| `recipient` | `ObjectId` | Required, `ref: "User"`, indexed | Target contributor account. |
| `type` | `String` | Enum `["revision_approved", "revision_rejected", "account_status", "team_review_requested", "team_forwarded", "team_membership"]`, required | Event category. |
| `articleSlug` | `String` | Optional, default `""` | Linked article slug when applicable. |
| `articleTitle` | `String` | Optional, default `""` | Display title of the linked article. |
| `revisionNumber` | `Number` | Optional, default `null` | Affected revision number. |
| `message` | `String` | Required, max 400 chars | Human-readable notification text. |
| `read` | `Boolean` | Default `false`, indexed | Read state toggled individually or in bulk. |
| `createdAt` | `Date` | Auto-generated | Creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Last update timestamp. |

### 2.9 `guestverifications` collection (`GuestVerification` model)

Stores short-lived 6-digit email OTP challenges for Guests who want to post or reply on Article Talk pages without registering an account. Documents expire automatically via a MongoDB TTL index.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key. |
| `email` | `String` | Required, unique, lowercase, trimmed | Guest email address awaiting OTP verification. |
| `guestName` | `String` | Required, trimmed, 2 to 40 chars | Guest display name carried into the signed guest talk token. |
| `codeHash` | `String` | Required (`bcrypt` hash) | Encrypted 6-digit OTP digest. |
| `expiresAt` | `Date` | Required, TTL index (`expireAfterSeconds: 0`) | Automatic expiration timestamp (+10 minutes). |
| `lastSentAt` | `Date` | Required | Timestamp enforcing the 60-second resend cooldown (`429`). |
| `failedAttempts` | `Number` | Default `0` | Consecutive failed OTP counter (blocks at 5 attempts with `429`). |
| `createdAt` | `Date` | Auto-generated | Creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Last update timestamp. |

### 2.6 `newsitems` collection (`NewsItem` model)

Stores neutral gaming news items displayed in the Main Page **In the news** box and managed by administrators.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key. |
| `title` | `String` | Required, trimmed, max 160 chars | Short news headline. |
| `summary` | `String` | Required, trimmed, max 400 chars | Factual news summary. |
| `category` | `String` | Enum `["release", "update", "milestone", "industry"]`, default `"industry"` | News category badge. |
| `relatedGame` | `ObjectId` | Optional, `ref: "Game"`, default `null` | Linked encyclopedia article when applicable. |
| `author` | `ObjectId` | Required, `ref: "User"` | Administrator who published the item. |
| `publishedAt` | `Date` | Default `Date.now`, indexed | Publication date used for reverse-chronological ordering. |
| `createdAt` | `Date` | Auto-generated | Creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Update timestamp. |

### 2.7 `discussions` collection (`Discussion` model)

Stores Community Portal topics (`article: null, team: null`), WikiProject **Team Talk** threads (`article: null, team: ObjectId`), and per-article **Talk** page threads (`article: ObjectId, team: null`).

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key. |
| `article` | `ObjectId` | Optional, `ref: "Game"`, default `null`, indexed | Linked article (`null` for Community Portal and Team Talk topics). |
| `team` | `ObjectId` | Optional, `ref: "Team"`, default `null`, indexed | Linked editorial team (`null` for Community Portal and Article Talk topics). |
| `author` | `ObjectId` | Optional, `ref: "User"`, default `null` | Verified contributor who started the thread (`null` for email-verified Guest threads). |
| `guestName` | `String` | Optional, trimmed, max 40 chars, default `""` | Display name shown with a **Guest** badge when `author` is `null`. |
| `guestEmail` | `String` | Optional, lowercase, trimmed, default `""` | Private verified Guest email used only for optional reply notifications and always stripped from API responses. |
| `notifyOnReply` | `Boolean` | Default `false` | When `true`, sends a non-blocking email alert to the thread starter when another user or guest replies. |
| `title` | `String` | Required, trimmed, max 140 chars | Topic heading. |
| `body` | `String` | Required, trimmed, max 2000 chars | Initial discussion post. |
| `pinned` | `Boolean` | Default `false` | Admin or team lead pin flag sorting important threads to the top. |
| `replies` | `[Subdocument]` | Each `{ author (optional), guestName, guestEmail (private), body (max 1000), createdAt }` | Embedded chronological replies from verified users or email-verified guests (`guestEmail` stripped on serialization). |
| `createdAt` | `Date` | Auto-generated | Creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Update timestamp. |

### 2.8 `teams` collection (`Team` model)

Stores WikiProject editorial teams that curate assigned articles and run stage-1 peer review before admin verification.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key referenced by `games.editorialTeam`. |
| `name` | `String` | Required, unique, trimmed | Display name such as `"Team Soulslike & RPG"`. |
| `slug` | `String` | Required, unique, lowercase, trimmed | URL-safe key used by `/teams/:slug`. |
| `description` | `String` | Optional, default `""`, trimmed, max 300 chars | Scope of genres and articles curated by the team. |
| `lead` | `ObjectId` | Required, `ref: "User"` | Team lead who can manage members alongside admins. |
| `members` | `[ObjectId]` | `ref: "User"`, default `[]` | Team members (always includes `lead`). |
| `createdAt` | `Date` | Auto-generated | Creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Last update timestamp. |

### 2.9 `guestverifications` collection (`GuestVerification` model)

Stores short-lived 6-digit email OTP challenges for Guests who want to post or reply on Article Talk pages without registering an account. Documents expire automatically via a MongoDB TTL index.

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Primary key. |
| `email` | `String` | Required, unique, lowercase, trimmed | Guest email address awaiting OTP verification. |
| `guestName` | `String` | Required, trimmed, 2 to 40 chars | Guest display name carried into the signed guest talk token. |
| `codeHash` | `String` | Required (`bcrypt` hash) | Encrypted 6-digit OTP digest. |
| `expiresAt` | `Date` | Required, TTL index (`expireAfterSeconds: 0`) | Automatic expiration timestamp (+10 minutes). |
| `lastSentAt` | `Date` | Required | Timestamp enforcing the 60-second resend cooldown (`429`). |
| `failedAttempts` | `Number` | Default `0` | Consecutive failed OTP counter (blocks at 5 attempts with `429`). |
| `createdAt` | `Date` | Auto-generated | Creation timestamp. |
| `updatedAt` | `Date` | Auto-generated | Last update timestamp. |

## 3. Core feature specifications

### 3.1 Authentication, email verification, and account protection (`/login`, `/register`, `/verify-email`)
- Registration (`POST /api/auth/register`) validates `username` (3 to 30 chars), `email` (lowercased and trimmed), and `password` (minimum 6 chars). It hashes passwords with `bcrypt`, returns `409` on duplicate accounts, generates a 6-digit OTP (`crypto.randomInt`) hashed with `bcrypt` and expiring in 10 minutes, dispatches it via `nodemailer` SMTP or console fallback (`mailer.js`), and returns `{ token, user, verificationRequired: true }` (plus `devPreviewCode` in non-production console mode).
- Email verification (`POST /api/auth/verify-email`) validates the 6-digit code and marks `isVerified: true`. `POST /api/auth/resend-code` enforces a 60-second cooldown (`429`). Unverified accounts see a header notice linking to `/verify-email` and receive `403` from `requireVerified` on article create/edit routes.
- Login (`POST /api/auth/login`) rejects suspended accounts (`403`), blocks locked accounts when `lockUntil > Date.now()` (`429`), increments `failedLoginAttempts` on invalid passwords and sets a 15-minute lockout after 5 failures, and resets counters while recording `lastLoginAt` on success.
- `requireAuth` strips sensitive fields (`password`, `verificationCodeHash`, `verificationExpiresAt`, `failedLoginAttempts`, `lockUntil`) and rejects `suspended` users with `403`. Frontend `AuthContext` validates persisted tokens on startup via `GET /api/auth/me` and loads unread notification counts.

### 3.2 MediaWiki catalog, accessibility, i18n, and article reader (`/`, `/games/:slug`)
- The main portal (`/`) supports search by `title` or `developer`, an `All | 0-9 | A-Z` quick letter filter bar, genre filtering via `?genre=` synced with the left sidebar, credit and decade filtering via `?developer=`, `?director=`, `?composer=`, `?engine=`, `?platform=`, and `?decade=`, and sorting (`year_desc`, `year_asc`, `title_asc`). Selecting a genre, credit filter, search, or Evolution timeline switches into **Wikipedia Category Mode** (hiding Welcome, Featured article, and In the news boxes and showing a focused `Category: <Genre>` header with description, article count, and **Back to Main page**).
- The **Evolution timeline** view (`/?view=timeline`) displays matching games in a vertical timeline sorted by `releaseYear` ascending and grouped by decade (such as `1980s` through `2020s`), showing cover thumbnails when `coverImage` is present and decade quick-jump headings in the sidebar **Contents**. The sort selector locks to `year_asc` in this view.
- `PreferencesContext` persists `theme` (`light` or `dark`), `fontSize` (`small` 87.5%, `standard` 100%, `large` 112.5% on `<html>` root so all `rem`-sized titles, headings, and text scale proportionally with browser zoom), `readingWidth` (`standard` 1180px or `wide` 1440px), `sidebarOpen`, and UI `language` (`en` or `vi`) in `localStorage`, applying `data-theme`, `data-font-size`, `data-width`, `data-sidebar`, and `lang` on `<html>`. `Navbar` places a collapsible `≡` sidebar toggle left of the **GameVault** wordmark alongside a **Skip to content** link (`#main-content`), `:focus-visible` outlines, a route-aware contextual quick-search bar, a docked **Ask GameVault** button beside **Appearance**, and unified hover/click dropdown boxes (`Admin`, `<username>` / `Account`, and `Appearance`). Every route updates `document.title` dynamically.
- The classic Wikipedia left sidebar (`WikiSidebar`) renders as a single sticky, independently scrollable desktop rail (or mobile slide-over drawer) with collapsible accordion sections (`Contents`, `Navigation`, `Browse by Genre`, `Community`, `Tools`) and a compact single-row `English | Tiếng Việt` toggle. **Contents** tracks headings on Articles, Main Page, Genre Categories, and Evolution Timelines, while **Browse by Genre** and **Tools** start collapsed on article pages.
- Articles with `hasSpoilers: true` or a `##` heading matching `SPOILER_HEADING_PATTERN` (`/\b(?:(?:sub)?plots?|(?:back)?stor(?:y|ies|ylines?)|lore|endings?|narratives?|spoilers?)\b/i`) display a **Spoiler Warning** tag before the `<h1>` title and a compact `[Spoiler Warning]` badge on matching `<h2>` headings. All text renders clearly with zero blur.
- Article pages (`/games/:slug`), Article Talk (`/games/:slug/talk`), and View history (`/games/:slug/history`) share a consistent Wikipedia tab bar enforcing true semi-protection via `canEdit` returned by `GET /api/games/:slug`: authorized editors see **`Edit`**, while read-only or restricted visitors (Guests, unverified users, non-members on `team_only`, non-admins on `admin_locked`) automatically see **`View source`** (`?view=source`, with an inline lock indicator and protection tooltip, Copy Markdown, and raw Infobox table). Article pages also include a top-right **`English | Tiếng Việt`** language switcher backed by write-through cached AI Vietnamese translation (`POST /api/games/:slug/translate`, saving `translations.vi` in MongoDB keyed by `sourceVersion === game.version` and updating sidebar TOC headings to match the active language), **`☆ Bookmark` / `★ Bookmarked`** toggle, Markdown `##`/`###` sections, right-floated infobox (`Editorial team` and `Edit policy`), **Contributors** strip, **Pages that link here**, and bottom **Categories** strip. Admins also see **Archive** and **Restore** controls.
- The infobox renders `<figure>` cover art with an optional `coverCaption` when `coverImage` loads, and falls back to the archival text plate if `coverImage` is empty or fails to load. `Developer`, `Director`, `Composer`, `Engine`, and each `Platform` entry link to `/?<credit>=<value>&view=timeline`.
- Inline Markdown images (`![Caption](https://...)`) render in bordered MediaWiki `<figure>` frames with lazy loading and `<figcaption>` text in both light and dark themes.
- Articles must maintain a neutral, factual encyclopedic tone with no gameplay walkthroughs or strategy guides. The default seed archive (`backend/src/seed.js`) populates 9 genres and 18 landmark titles spanning the 1980s through the 2020s with verified cover images, captioned figures, and `###` subsections on flagship entries (`elden-ring`, `hollow-knight`, `stardew-valley`, `portal-2`).
- Existing `[[Target Title]]` and `[[Target Title|Label]]` links render in blue. Missing targets render as red links (`#ba0000`) that route logged-in contributors to `/games/new?title=<TargetTitle>`.

### 3.3 Create, edit, cover upload modal, VisualEditor toolbar, and `409` edit conflict resolution (`/games/new`, `/games/:slug/edit`)
- The editor collects infobox credits (`Developer`, `Publisher`, `Director`, `Composer`, `Engine`), compact single-box chip selectors (`TagSelectBox`) for `Platforms` (12 standard options + inline custom add) and `Modes` (`Single-player`, `Multiplayer`, `Cooperative multiplayer`, `MMO` + inline custom add), a matching compact `Genre` dropdown, a `Contains major plot or ending spoilers` (`hasSpoilers`) checkbox, and a thumbnail card + **Choose / Edit Cover Image** modal supporting drag-and-drop or browse `.jpg`/`.png` upload (`POST /api/uploads/cover`, up to 2 MB with magic-byte verification) OR pasting an `http(s)://` / `/uploads/...` URL, with live preview and optional `Cover caption` (up to 200 characters).
- Above the Markdown textarea, a Wikipedia VisualEditor-style toolbar provides **Undo / Redo** (local history stack), **Heading** dropdown (`Paragraph`, `## Section`, `### Subsection`), **`A` Text style** dropdown (`Bold` `Ctrl+B`, `Italic` `Ctrl+I`, `Strikethrough`, `Code`, `Clear formatting`), searchable **`[[Link]]`** picker of existing GameVault articles, **List** dropdown (`Bullet`, `Numbered`), and **Insert** dropdown (`Captioned image`, `Spoiler heading`), alongside keyboard shortcuts (`Ctrl+B` / `Ctrl+I`) and a neutral-tone reminder.
- Creating an article (`POST /api/games`) extracts `links`, creates approved Revision `#1`, and links `currentRevision`.
- Editing an article (`PUT /api/games/:slug`) enforces `editPolicy` (`admin_locked` requires `admin`; `team_only` requires `admin` or `editorialTeam` membership), then checks `baseVersion` (`409 Conflict` with `{ serverVersion, serverGame }` on mismatch).
- On a `409 Conflict`, the editor displays side-by-side **Latest saved version on server** and **Your unsaved text** panes with **Reload latest version and re-apply**.
- Edits by `admin` publish immediately (`200`). Edits by `user` enter `pending_team` (`202`, notifying other team members with `team_review_requested`) when `game.editorialTeam` is set, or `pending_admin` (`202`) when no team is assigned.

### 3.4 Revision history, color diff, and revert (`/games/:slug/history`)
- The history page displays all revisions newest first with **From** and **To** comparison radio buttons, timestamps, editor identity, status badge, edit summary, and rejection reason.
- Selecting two revisions renders `DiffViewer` using `diffLines` from `diff` to show changed infobox metadata rows (including `composer`, `coverImage`, `coverCaption`, and `hasSpoilers`) and line-by-line `+` and `-` diffs.
- Article authors and admins can click **Revert** on any older `approved` revision (`POST /api/games/:slug/revert/:revisionId`), creating a new approved revision and incrementing `game.version`.

### 3.5 Editorial teams, two-stage moderation, and admin controls (`/teams`, `/admin/review`, `/admin/users`, `/admin/genres`)
- `/teams` and `/teams/:slug` (`TeamsPage`) let readers browse WikiProject teams, verified users join or leave teams (team leads require admin reassignment before leaving), team members/leads review `pending_team` edits using `<DiffViewer />` with **Team Agree & Forward to Admin** (`POST /api/revisions/:id/team-approve`) or **Return with Reason** (`POST /api/revisions/:id/team-reject`, blocking self-review with `403`), and contributors coordinate in each team's **Team Talk** tab (`GET/POST /api/discussions?teamSlug=...`, pinnable by admins or the team lead).
- `/admin/review` lists `pending_admin` and `pending` revisions (`GET /api/revisions/pending`), highlights stage-1 peer endorsements with a **Team verified by `<username>`** badge, and renders an expandable `DiffViewer` comparing the live article against the proposed snapshot. Moderators choose **Approve and publish** (`POST /api/revisions/:id/approve`) or **Reject with reason** (`POST /api/revisions/:id/reject`), creating a `Notification` for the revision editor.
- `/admin/users` provides five tabs: **Users** (list sanitized accounts with lock badge, revision counts, **Verify** via `PATCH /api/users/:id/verify`, **Unlock** via `PATCH /api/users/:id/unlock`, promote/demote role, and suspend/activate status), **Articles** (all active and archived entries with search, inline Editorial Team & Edit Policy governance via `PATCH /api/games/:slug/governance`, and Edit/Archive/Restore), **Teams** (create WikiProject teams and assign leads), **Archived articles** (restore or permanently delete archived entries), and **News** (publish or delete items shown in the Main Page **In the news** box).
- `/admin/genres` provides inline genre creation, renaming, description updates, and deletion. Deleting a genre returns `409` if any game still references it.

### 3.6 Notifications, contributor profiles, Talk pages, and AI Navigator (`/notifications`, `/users/:username`, `/community`, `/games/:slug/talk`)
- `/notifications` displays the latest 30 moderation, team review, membership, and account alerts (`GET /api/notifications`) with links to affected articles and revision histories plus **Mark read** and **Mark all read** controls.
- `/users/:username` displays a Fandom/Wikipedia contributor masthead (`username`, `role`, `bio`, `avatarUrl`, `isVerified`, join date, editorial team badges), four summary counters (`Articles created`, `Contributed articles`, `Approved edits`, `Forum posts`), an inline bio/avatar edit form (`PUT /api/users/me`) for the signed-in owner, and tabs for **Contributed articles** (every unique non-archived game created or edited via approved revisions with `Creator` vs `Contributor` badges), **Edit history**, and (for the signed-in owner) **Bookmarks** (`?tab=bookmarks`, listing saved articles with quick **Read** and **Remove** buttons).
- `/community` (**Community Portal**) provides **General Forum** (`?scope=community`) and **All Article Talk** (`?scope=articles` with article links and keyword search) tabs, while `/games/:slug/talk` (**Talk** tab next to **Article**) hosts article-specific threads and `/teams/:slug` hosts **Team Talk**. All three spaces share `DiscussionBoard` with Wikipedia-style 1-line scope notice banners; verified users start topics, post replies, pin threads (admins globally, team leads in their Team Talk), or delete their own threads. On `/games/:slug/talk` only, unauthenticated Guests can verify a 6-digit email OTP (`POST /api/discussions/guest/request-code` and `/guest/verify-code`) to receive a scoped 2-hour `X-Guest-Token` (`purpose: "guest_talk"`, no `sub` claim so it can never authenticate `requireAuth` routes) and post Article Talk topics or replies with a **Guest** badge. Guest tokens are strictly rejected (`403`) on Community Portal and Team Talk, cannot pin or delete threads, and `guestEmail` is stripped from every API response by `serializeDiscussion`. Both verified users and verified guests can opt into non-blocking email reply notifications (`notifyOnReply`) on Article Talk topics.
- **Database-Only AI Navigation Assistant** (`AiNavigatorDrawer`, opened from the navbar-docked **Ask GameVault** button beside **Appearance** or from the sidebar) sends questions to `POST /api/ai/ask`. The backend retrieves only non-archived `Game` and `Genre` records from MongoDB, optionally grounds Gemini (`GEMINI_API_KEY`, `GEMINI_MODEL` with automatic fallback across `gemini-flash-lite-latest`, `gemini-flash-latest`, and `gemini-3.5-flash-lite`) strictly on those records with zero web browsing (`mode: "ai-grounded"`), and falls back cleanly to deterministic database search (`mode: "database-local"`) when no key is set or the upstream request fails.
- The Main Page displays a Wikipedia **In the news** box (`GET /api/news`) alongside **From today's featured article**, seeded with 5 neutral gaming news items linked to catalog articles.

## 4. REST API routes

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns service status and Mongoose `dbState`. |
| `POST` | `/api/auth/register` | Public | Creates an unverified `user` account, sends a 6-digit OTP, and returns `{ token, user, verificationRequired }`. |
| `POST` | `/api/auth/verify-email` | User, Admin | Verifies the 6-digit OTP and marks the account `isVerified: true`. |
| `POST` | `/api/auth/resend-code` | User, Admin | Issues a new 6-digit OTP after the 60-second cooldown (`429` if too soon). |
| `POST` | `/api/auth/login` | Public | Enforces suspension (`403`) and 5-attempt lockout (`429`), authenticates credentials, and returns `{ token, user }`. |
| `GET` | `/api/auth/me` | User, Admin | Returns the sanitized authenticated user profile. |
| `GET` | `/api/notifications` | User, Admin | Lists latest 30 notifications and `unreadCount` for the current user. |
| `POST` | `/api/notifications/:id/read` | User, Admin | Marks a single notification as read. |
| `POST` | `/api/notifications/read-all` | User, Admin | Marks all notifications for the current user as read. |
| `GET` | `/api/users` | Admin | Lists all sanitized accounts sorted newest first with revision counts. |
| `PUT` | `/api/users/me` | User, Admin | Updates the signed-in user's `bio` and optional `avatarUrl`. |
| `GET` | `/api/users/me/bookmarks` | User, Admin | Lists non-archived articles bookmarked by the signed-in user (populated with `genre` and `editorialTeam`). |
| `POST` | `/api/users/me/bookmarks/:slug` | User, Admin | Toggles a non-archived article in the signed-in user's bookmarks and returns `{ bookmarked }`. |
| `PATCH` | `/api/users/:id/role` | Admin | Updates a user's role (`user` or `admin`), rejecting self-demotion (`400`). |
| `PATCH` | `/api/users/:id/status` | Admin | Updates a user's status (`active` or `suspended`), rejecting self-suspension (`400`) and sending a notification. |
| `PATCH` | `/api/users/:id/verify` | Admin | Marks a user verified (`isVerified: true`), clears pending OTP fields, and notifies the user. |
| `PATCH` | `/api/users/:id/unlock` | Admin | Resets `failedLoginAttempts` to `0` and clears `lockUntil`. |
| `GET` | `/api/users/:username` | Public | Returns a public contributor profile, editorial teams, forum post count, contributed articles, revision statistics, and recent edits. |
| `GET` | `/api/genres` | Public | Lists all genres sorted by name. |
| `POST` | `/api/genres` | Admin | Creates a genre with unique name and slug. |
| `PUT` | `/api/genres/:id` | Admin | Updates a genre name, slug, or description. |
| `DELETE` | `/api/genres/:id` | Admin | Deletes a genre if no games reference it (`409` if in use). |
| `GET` | `/api/games` | Public | Lists non-archived games (or all when admin passes `?includeArchived=true`) with `search`, `genre`, `developer`, `director`, `composer`, `engine`, `platform`, and `sort`. |
| `GET` | `/api/games/:slug` | Public | Fetches a single game with populated `genre`, `author`, sanitized `editorialTeam`, `currentRevision`, `translations`, `contributors`, `backlinks`, `bookmarked`, `canEdit` (authoritative semi-protection flag), and pending counts. |
| `POST` | `/api/games/:slug/translate` | Public | Returns cached Vietnamese translation (`translations.vi`) when `sourceVersion === game.version` (`cached: true`), or translates once via Gemini preserving Markdown and `[[wikilinks]]`, persists to MongoDB (`cached: false`), and returns `200` (`400` unsupported lang, `404` missing article, `503` missing key). |
| `POST` | `/api/games` | Verified User, Admin | Creates a new article (`version: 1`) and approved Revision `#1`. |
| `PUT` | `/api/games/:slug` | Verified User, Admin | Enforces `editPolicy` (`403`) and `baseVersion` (`409`); applies live (`200`) for admins or queues `pending_team`/`pending_admin` revision (`202`) for users. |
| `PATCH` | `/api/games/:slug/governance` | Admin | Updates an article's `editorialTeam` (`teamId` or `null`) and `editPolicy` (`open`, `team_only`, `admin_locked`). |
| `GET` | `/api/games/:slug/revisions` | Public | Lists all revisions for an article sorted newest first. |
| `POST` | `/api/games/:slug/revert/:revisionId` | Author, Admin | Copies an older `approved` revision into a new approved revision and updates the live game. |
| `DELETE` | `/api/games/:slug` | Admin | Soft-archives an article (`archived: true`). |
| `DELETE` | `/api/games/:slug/permanent` | Admin | Permanently deletes an already archived article and its revisions (`409` if still active). |
| `POST` | `/api/games/:slug/restore` | Admin | Restores a soft-archived article (`archived: false`). |
| `GET` | `/api/revisions/pending` | Admin | Lists `pending_admin` and `pending` revisions sorted oldest first for admin verification. |
| `POST` | `/api/revisions/:id/team-approve` | Team Member, Admin | Endorses a teammate's `pending_team` revision (blocking self-review `403`), sets `status: "pending_admin"`, and notifies the editor. |
| `POST` | `/api/revisions/:id/team-reject` | Team Member, Admin | Rejects a teammate's `pending_team` revision with a required `rejectReason` (blocking self-review `403`) and notifies the editor. |
| `POST` | `/api/revisions/:id/approve` | Admin | Approves a `pending_admin` or `pending` revision, applies its snapshot, increments `game.version`, and notifies the editor. |
| `POST` | `/api/revisions/:id/reject` | Admin | Rejects a `pending_admin` or `pending` revision with a required `rejectReason` and notifies the editor. |
| `GET` | `/api/teams` | Public | Lists all editorial teams with populated `lead`, `members`, and assigned `articleCount`. |
| `GET` | `/api/teams/:slug` | Public / Member | Returns team details, assigned articles, and `pending_team` revisions when authenticated as a member, lead, or admin. |
| `POST` | `/api/teams` | Admin | Creates a new WikiProject editorial team ensuring `lead` is included in `members`. |
| `PATCH` | `/api/teams/:slug` | Lead, Admin | Updates team description, lead (admin only), or membership and emits `team_membership` notifications. |
| `POST` | `/api/teams/:slug/join` | Verified User, Admin | Adds the signed-in user to the editorial team. |
| `POST` | `/api/teams/:slug/leave` | Verified User, Admin | Removes the signed-in user from the team (`400` if the user is the current team lead). |
| `POST` | `/api/uploads/cover` | Verified User, Admin | Accepts a `.jpg` or `.png` cover image (`multipart/form-data`, field `cover`, max 2 MB, magic-byte verified) and returns `{ url: "/uploads/..." }`. |
| `POST` | `/api/ai/ask` | Public | Answers navigation questions strictly from MongoDB `Game` and `Genre` records (Gemini grounded when `GEMINI_API_KEY` is configured, deterministic fallback otherwise). |
| `GET` | `/api/news` | Public | Lists the latest 6 news items populated with `relatedGame` and `author`. |
| `POST` | `/api/news` | Admin | Publishes a new item for the Main Page **In the news** box. |
| `DELETE` | `/api/news/:id` | Admin | Deletes a news item by ID. |
| `GET` | `/api/discussions` | Public | Lists discussions filtered by `?articleSlug=`, `?teamSlug=`, `?scope=community`, `?scope=articles`, or recent 50, sorted pinned first then newest (`guestEmail` always stripped; `isGuest` included). |
| `POST` | `/api/discussions/guest/request-code` | Public | Validates `name` (2 to 40 chars) and `email`, enforces a 60-second cooldown (`429`), upserts a 10-minute `GuestVerification` OTP hash, and sends a 6-digit email via `nodemailer` (returns `devPreviewCode` in non-production console fallback). |
| `POST` | `/api/discussions/guest/verify-code` | Public | Verifies the 6-digit guest OTP (max 5 failed attempts -> `429`), deletes the challenge record, and returns a 2-hour scoped `{ guestToken, guest: { name, email } }` (`purpose: "guest_talk"`, no `sub`). |
| `POST` | `/api/discussions` | Verified User, Admin, or Verified Guest (Article Talk only) | Creates a Community Portal, Team Talk (`teamSlug`), or Article Talk (`articleSlug`) thread with optional `notifyOnReply` (`400` if both slugs are sent; `403` if a Guest posts outside Article Talk; strips `guestEmail`). |
| `POST` | `/api/discussions/:id/replies` | Verified User, Admin, or Verified Guest (Article Talk only) | Appends a reply to an existing discussion thread (`403` if a Guest replies outside Article Talk), sends a non-blocking reply email when `notifyOnReply` is enabled (skipping self-replies), and strips `guestEmail`. |
| `PATCH` | `/api/discussions/:id/pin` | Admin, Team Lead (own team) | Toggles a discussion thread's `pinned` state (team leads may pin inside their own Team Talk; Guests cannot pin). |
| `DELETE` | `/api/discussions/:id` | Author, Admin | Deletes a discussion thread (Admins can delete any Guest thread; `403` for non-author users; Guests cannot delete). |
