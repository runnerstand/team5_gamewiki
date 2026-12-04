import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import WikiMarkdown, {
  extractArticleHeadings,
  hasSpoilerSection,
  splitMarkdownSections,
} from './components/WikiMarkdown.jsx';
import WikiSidebar from './components/WikiSidebar.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { apiFetch } from './lib/api.js';
import { LoginPage, RegisterPage, VerifyEmailPage } from './pages/AuthPages.jsx';
import ArticleEditorPage from './pages/ArticleEditorPage.jsx';
import ArticleHistoryPage from './pages/ArticleHistoryPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';
import UserProfilePage from './pages/UserProfilePage.jsx';
import { AdminGenresPage, AdminReviewPage, AdminUsersPage } from './pages/AdminPages.jsx';

const FEATURED_GAME_SLUG = 'elden-ring';

const SORT_COMPARATORS = {
  year_desc: (a, b) => b.releaseYear - a.releaseYear || a.title.localeCompare(b.title),
  year_asc: (a, b) => a.releaseYear - b.releaseYear || a.title.localeCompare(b.title),
  title_asc: (a, b) => a.title.localeCompare(b.title),
};

const CREDIT_FILTER_DEFS = [
  { key: 'developer', label: 'Developer' },
  { key: 'director', label: 'Director' },
  { key: 'composer', label: 'Composer' },
  { key: 'engine', label: 'Engine' },
  { key: 'platform', label: 'Platform' },
];

function buildCreditLink(key, value) {
  return `/?${key}=${encodeURIComponent(value)}&view=timeline`;
}

function TimelineCoverThumb({ src, alt }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return null;
  }

  return (
    <img
      src={src}
      alt={alt}
      className="mw-timeline-thumb"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function groupGamesByDecade(entries) {
  const sorted = [...entries].sort(SORT_COMPARATORS.year_asc);
  const byDecade = new Map();
  for (const game of sorted) {
    const decade = `${Math.floor(game.releaseYear / 10) * 10}s`;
    if (!byDecade.has(decade)) {
      byDecade.set(decade, []);
    }
    byDecade.get(decade).push(game);
  }
  return Array.from(byDecade, ([decade, items]) => ({ decade, items }));
}

function LeadParagraph({ game }) {
  if (game.summary.toLowerCase().startsWith(game.title.toLowerCase())) {
    return (
      <p className="mw-lead">
        <strong>{game.summary.slice(0, game.title.length)}</strong>
        {game.summary.slice(game.title.length)}
      </p>
    );
  }
  return <p className="mw-lead">{game.summary}</p>;
}

function MainPortalPage({ games, genres, genreRecords, loading, error }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || '';
  const [search, setSearch] = useState(urlSearch);
  const [sort, setSort] = useState('year_desc');

  useEffect(() => {
    setSearch(urlSearch);
  }, [urlSearch]);

  const rawGenre = searchParams.get('genre') || 'all';
  const selectedGenre = genres.includes(rawGenre) ? rawGenre : 'all';
  const view = searchParams.get('view') === 'timeline' ? 'timeline' : 'index';
  const activeCreditFilters = CREDIT_FILTER_DEFS.map((def) => ({
    ...def,
    value: (searchParams.get(def.key) || '').trim(),
  })).filter((item) => Boolean(item.value));
  const featuredGame = games.find((g) => g.slug === FEATURED_GAME_SLUG) || games[0];
  const query = search.trim().toLowerCase();

  const matchingGames = games
    .filter((game) => {
      const genreName = game.genre?.name || '';
      const genreMatch = selectedGenre === 'all' || genreName === selectedGenre;
      const textMatch =
        query.length === 0 ||
        game.title.toLowerCase().includes(query) ||
        game.developer.toLowerCase().includes(query);
      const creditMatch = activeCreditFilters.every(({ key, value }) => {
        const target = value.toLowerCase();
        if (key === 'platform') {
          return (game.platforms || []).some(
            (platform) => String(platform || '').trim().toLowerCase() === target
          );
        }
        return String(game[key] || '').trim().toLowerCase() === target;
      });
      return genreMatch && textMatch && creditMatch;
    })
    .sort(SORT_COMPARATORS[sort]);

  function updateSearchQuery(
    nextGenre,
    nextView,
    nextCreditFilters = activeCreditFilters,
    nextSearch = urlSearch
  ) {
    const nextParams = {};
    if (nextGenre && nextGenre !== 'all') {
      nextParams.genre = nextGenre;
    }
    if (nextView === 'timeline') {
      nextParams.view = 'timeline';
    }
    if (nextSearch) {
      nextParams.search = nextSearch;
    }
    for (const { key, value } of nextCreditFilters) {
      if (value) {
        nextParams[key] = value;
      }
    }
    setSearchParams(nextParams);
  }

  function handleGenreChange(event) {
    updateSearchQuery(event.target.value, view);
  }

  function handleViewChange(nextView) {
    updateSearchQuery(selectedGenre, nextView);
  }

  function handleClearCreditFilters() {
    updateSearchQuery(selectedGenre, view, []);
  }

  function handleResetFilters() {
    setSearch('');
    setSort('year_desc');
    updateSearchQuery('all', view, [], '');
  }

  if (loading) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" view={view} />
        <main id="main-content" className="mw-sheet">
          <div className="mw-empty-state">Loading GameVault encyclopedia...</div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" view={view} />
        <main id="main-content" className="mw-sheet">
          <div className="mw-message-box mw-error-box" role="alert">
            <p>Could not load articles from the backend API ({error}).</p>
            <p>Confirm the Express server is running on port 5000.</p>
          </div>
        </main>
      </div>
    );
  }

  const activeGenreRecord =
    selectedGenre !== 'all' ? genreRecords.find((g) => g.name === selectedGenre) : null;
  const decadeGroups = view === 'timeline' ? groupGamesByDecade(matchingGames) : [];

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre={selectedGenre} view={view} />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Main Page</span>
        </div>

        <section className="mw-welcome-banner">
          <div className="mw-welcome-text">
            <h1>Welcome to GameVault</h1>
            <p>
              The community video game encyclopedia that anyone can explore. {games.length} articles
              across {genres.length} genres.
            </p>
          </div>
        </section>

        {featuredGame && (
          <section className="mw-featured-box" aria-labelledby="featured-heading">
            <h2 id="featured-heading" className="mw-box-header">
              From today&apos;s featured article
            </h2>
            <div className="mw-featured-body">
              <h3>
                <Link to={`/games/${featuredGame.slug}`}>{featuredGame.title}</Link>
                <span className="mw-featured-meta">
                  {' '}
                  ({featuredGame.releaseYear}, {featuredGame.developer}, {featuredGame.genre?.name})
                </span>
              </h3>
              <LeadParagraph game={featuredGame} />
            </div>
          </section>
        )}

        <section aria-labelledby="directory-heading">
          <h2 id="directory-heading" className="mw-section-heading">
            Encyclopedia index
          </h2>

          <div className="mw-controls" role="search">
            <div className="mw-control-group">
              <label htmlFor="wiki-search">Search title or developer</label>
              <input
                id="wiki-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search GameVault (e.g. FromSoftware, Portal 2)..."
              />
            </div>

            <div className="mw-control-group">
              <label htmlFor="wiki-genre">Genre</label>
              <select id="wiki-genre" value={selectedGenre} onChange={handleGenreChange}>
                <option value="all">All genres</option>
                {genres.map((genre) => (
                  <option key={genre} value={genre}>
                    {genre}
                  </option>
                ))}
              </select>
            </div>

            <div className="mw-control-group">
              <label htmlFor="wiki-sort">Sort order</label>
              <select
                id="wiki-sort"
                value={view === 'timeline' ? 'year_asc' : sort}
                onChange={(event) => setSort(event.target.value)}
                disabled={view === 'timeline'}
              >
                <option value="year_desc">Release year: newest first</option>
                <option value="year_asc">Release year: oldest first</option>
                <option value="title_asc">Title: A to Z</option>
              </select>
            </div>

            <div className="mw-control-group">
              <span id="wiki-view-label" className="mw-control-label">
                View
              </span>
              <div className="mw-view-toggle" role="group" aria-labelledby="wiki-view-label">
                <button
                  type="button"
                  className={view === 'index' ? 'mw-button mw-button-active' : 'mw-button'}
                  aria-pressed={view === 'index'}
                  onClick={() => handleViewChange('index')}
                >
                  Index
                </button>
                <button
                  type="button"
                  className={view === 'timeline' ? 'mw-button mw-button-active' : 'mw-button'}
                  aria-pressed={view === 'timeline'}
                  onClick={() => handleViewChange('timeline')}
                >
                  Evolution timeline
                </button>
              </div>
            </div>
          </div>

          {activeCreditFilters.length > 0 && (
            <div className="mw-credit-filter-banner" role="status">
              <span>
                Filtered by{' '}
                {activeCreditFilters.map((filter, index) => (
                  <Fragment key={filter.key}>
                    {index > 0 && ' \u00b7 '}
                    <strong>{filter.label}</strong>: {filter.value}
                  </Fragment>
                ))}
              </span>
              <button type="button" className="mw-button" onClick={handleClearCreditFilters}>
                Clear filter
              </button>
            </div>
          )}

          {matchingGames.length === 0 ? (
            <div className="mw-empty-state">
              <p>No encyclopedia articles matched your current search or genre filter.</p>
              <button type="button" className="mw-button" onClick={handleResetFilters}>
                Reset search and filters
              </button>
            </div>
          ) : view === 'timeline' ? (
            <>
              {selectedGenre !== 'all' && (
                <div className="mw-timeline-genre-callout">
                  <h3>History &amp; evolution of {selectedGenre}</h3>
                  {activeGenreRecord?.description && <p>{activeGenreRecord.description}</p>}
                </div>
              )}

              {decadeGroups.map((group) => (
                <section key={group.decade} className="mw-timeline-decade">
                  <h3 className="mw-timeline-decade-heading">{group.decade}</h3>
                  <ol className="mw-timeline">
                    {group.items.map((game) => {
                      const metaParts = [
                        game.developer,
                        game.engine,
                        game.platforms?.join(', '),
                      ].filter(Boolean);

                      return (
                        <li key={game.slug} className="mw-timeline-item">
                          <div className="mw-timeline-year">{game.releaseYear}</div>
                          <div className="mw-timeline-card">
                            <div className="mw-timeline-card-layout">
                              <TimelineCoverThumb
                                src={game.coverImage}
                                alt={game.coverCaption || game.title}
                              />
                              <div className="mw-timeline-card-body">
                                <div className="mw-timeline-card-header">
                                  <Link to={`/games/${game.slug}`} className="mw-article-link">
                                    {game.title}
                                  </Link>
                                  {game.genre?.name && (
                                    <span className="mw-timeline-genre-tag">{game.genre.name}</span>
                                  )}
                                </div>
                                {metaParts.length > 0 && (
                                  <div className="mw-timeline-meta">
                                    {metaParts.join(' \u00b7 ')}
                                  </div>
                                )}
                                <p className="mw-entry-excerpt">{game.summary}</p>
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
            </>
          ) : (
            <>
              <div className="mw-table-wrap">
                <table className="mw-directory-table">
                  <thead>
                    <tr>
                      <th>Article</th>
                      <th>Genre</th>
                      <th>Developer</th>
                      <th>Release</th>
                      <th>Platforms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matchingGames.map((game) => (
                      <tr key={game.slug}>
                        <td>
                          <Link to={`/games/${game.slug}`} className="mw-article-link">
                            {game.title}
                          </Link>
                        </td>
                        <td>{game.genre?.name}</td>
                        <td>{game.developer}</td>
                        <td>{game.releaseYear}</td>
                        <td>{game.platforms.join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mw-entry-list">
                {matchingGames.map((game) => (
                  <article key={game.slug} className="mw-entry-item">
                    <div className="mw-entry-header">
                      <h3>
                        <Link to={`/games/${game.slug}`}>{game.title}</Link>
                      </h3>
                      <span className="mw-entry-meta">
                        {game.releaseYear} &middot; {game.genre?.name} &middot; {game.developer}{' '}
                        &middot; {game.platforms.join(', ')}
                      </span>
                    </div>
                    <p className="mw-entry-excerpt">{game.summary}</p>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

function ArticlePage({ games, genres, onArticlesChanged }) {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [game, setGame] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [actionError, setActionError] = useState('');
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
  }, [game?.slug, game?.coverImage]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFetchError('');
    setActionError('');

    apiFetch(`/games/${slug}`)
      .then((data) => {
        if (!active) return;
        setGame(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setGame(null);
        if (err.status !== 404) {
          setFetchError(err.message);
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  async function handleArchiveToggle() {
    if (!game) return;
    setActionError('');
    try {
      if (game.archived) {
        const result = await apiFetch(`/games/${game.slug}/restore`, { method: 'POST' });
        setGame((prev) => ({ ...prev, archived: result.game.archived }));
        await onArticlesChanged();
      } else {
        await apiFetch(`/games/${game.slug}`, { method: 'DELETE' });
        await onArticlesChanged();
        navigate('/');
      }
    } catch (err) {
      setActionError(err.message);
    }
  }

  if (loading) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-empty-state">Loading article...</div>
        </main>
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-message-box mw-error-box" role="alert">
            <p>Could not load article ({fetchError}).</p>
            <p>
              <Link to="/">Return to Main Page</Link>
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-tabs">
            <span className="mw-tab active">Article</span>
            <Link to="/" className="mw-tab-link">
              All articles
            </Link>
          </div>
          <h1 className="mw-article-title">Article not found</h1>
          <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>
          <div className="mw-not-found-box">
            <p>
              GameVault does not have an encyclopedia article with the slug <code>{slug}</code>.
            </p>
            <p>
              Return to the <Link to="/">Main Page</Link> or select an existing article below:
            </p>
            <ul>
              {games.map((entry) => (
                <li key={entry.slug}>
                  <Link to={`/games/${entry.slug}`}>{entry.title}</Link> ({entry.releaseYear},{' '}
                  {entry.developer})
                </li>
              ))}
            </ul>
          </div>
        </main>
      </div>
    );
  }

  const headings = splitMarkdownSections(game.content).filter((section) => section.heading !== null);
  const tocHeadings = extractArticleHeadings(game.content);
  const platforms = Array.isArray(game.platforms) ? game.platforms.filter(Boolean) : [];
  const creditLinkRow = (key, label, value) => ({
    label,
    content: value ? <Link to={buildCreditLink(key, value)}>{value}</Link> : null,
  });
  const infoboxRows = [
    creditLinkRow('developer', 'Developer', game.developer),
    { label: 'Publisher', content: game.publisher || null },
    creditLinkRow('director', 'Director', game.director),
    creditLinkRow('composer', 'Composer', game.composer),
    { label: 'Release', content: game.releaseYear ? String(game.releaseYear) : null },
    { label: 'Genre', content: game.genre?.name || 'Uncategorized' },
    {
      label: 'Platforms',
      content:
        platforms.length > 0
          ? platforms.map((platform, index) => (
              <Fragment key={`${platform}-${index}`}>
                {index > 0 && ', '}
                <Link to={buildCreditLink('platform', platform)}>{platform}</Link>
              </Fragment>
            ))
          : null,
    },
    creditLinkRow('engine', 'Engine', game.engine),
    { label: 'Mode', content: game.modes || null },
  ].filter((row) => Boolean(row.content));

  return (
    <div className="mw-frame">
      <WikiSidebar
        games={games}
        genres={genres}
        activeGenre={game.genre?.name || 'all'}
        backlinks={game.backlinks}
        tocHeadings={tocHeadings}
        articleSlug={game.slug}
      />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Article</span>
          <div className="mw-tabs-group">
            <span className="mw-tab active">Read</span>
            {user && (
              <Link to={`/games/${game.slug}/edit`} className="mw-tab-link">
                Edit
              </Link>
            )}
            <Link to={`/games/${game.slug}/history`} className="mw-tab-link">
              View history
            </Link>
            <Link to="/" className="mw-tab-link">
              All articles
            </Link>
            {user?.role === 'admin' && (
              <button type="button" className="mw-button" onClick={handleArchiveToggle}>
                {game.archived ? 'Restore' : 'Archive'}
              </button>
            )}
          </div>
        </div>

        <div className="mw-article-title-row">
          {(game.hasSpoilers || hasSpoilerSection(game.content)) && (
            <span className="mw-warning-tag">Spoiler Warning</span>
          )}
          <h1 className="mw-article-title">{game.title}</h1>
        </div>
        <p className="mw-tagline-sub">
          From GameVault, the free video game encyclopedia
          {game.subtitle ? ` · ${game.subtitle}` : ''}
          {` · Version ${game.version || 1}`}
          {game.author?.username && (
            <>
              {' · Created by '}
              <Link to={`/users/${encodeURIComponent(game.author.username)}`}>
                {game.author.username}
              </Link>
            </>
          )}
          {game.pendingCount > 0 ? ` · ${game.pendingCount} pending edit(s)` : ''}
        </p>

        {user?.role === 'admin' && game.pendingCount > 0 && (
          <div className="mw-message-box mw-notice-box">
            This article has {game.pendingCount} pending edit(s) awaiting moderation.{' '}
            <Link to="/admin/review">Review pending changes</Link>
          </div>
        )}

        {actionError && (
          <div className="mw-message-box mw-error-box" role="alert">
            {actionError}
          </div>
        )}

        <div className="mw-article-body">
          <aside className="wiki-infobox" aria-label={`${game.title} infobox`}>
            <div className="wiki-infobox-title">{game.title}</div>
            {game.coverImage && !coverFailed ? (
              <figure className="wiki-infobox-figure">
                <img
                  src={game.coverImage}
                  alt={game.coverCaption || game.title}
                  onError={() => setCoverFailed(true)}
                />
                {game.coverCaption && <figcaption>{game.coverCaption}</figcaption>}
              </figure>
            ) : (
              <div className="wiki-infobox-plate">
                <div className="wiki-plate-inner">
                  <span className="wiki-plate-label">GameVault Archival Record</span>
                  <strong className="wiki-plate-name">{game.title}</strong>
                  <span className="wiki-plate-sub">
                    {game.developer} ({game.releaseYear})
                  </span>
                </div>
              </div>
            )}
            <table className="wiki-infobox-table">
              <tbody>
                {infoboxRows.map(({ label, content }) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>{content}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </aside>

          <LeadParagraph game={game} />

          {headings.length > 0 && (
            <nav className="wiki-toc" aria-label="Contents">
              <div className="wiki-toc-title">Contents</div>
              <ol className="wiki-toc-list">
                {headings.map((item, index) => (
                  <li key={item.key}>
                    <a href={`#${item.id}`}>
                      <span className="wiki-toc-num">{index + 1}</span> {item.heading}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          <div className="mw-article-section">
            <WikiMarkdown
              key={game.slug}
              content={game.content}
              games={games}
              user={user}
            />
          </div>
        </div>

        {Array.isArray(game.backlinks) && game.backlinks.length > 0 && (
          <section className="mw-backlinks-box" aria-labelledby="backlinks-heading">
            <h2 id="backlinks-heading" className="mw-section-heading">
              Pages that link here
            </h2>
            <ul className="mw-portal-list">
              {game.backlinks.map((source) => (
                <li key={source.slug}>
                  <Link to={`/games/${source.slug}`}>{source.title}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}

function NotFoundPage({ games, genres }) {
  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Special page</span>
          <Link to="/" className="mw-tab-link">
            Main Page
          </Link>
        </div>
        <h1 className="mw-article-title">Page not found</h1>
        <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>
        <div className="mw-not-found-box">
          <p>The requested GameVault page does not exist.</p>
          <p>
            Return to the <Link to="/">Main Page</Link>.
          </p>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const [games, setGames] = useState([]);
  const [genreRecords, setGenreRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadGames = useCallback(async () => {
    try {
      const [gamesData, genresData] = await Promise.all([
        apiFetch('/games'),
        apiFetch('/genres'),
      ]);
      setGames(gamesData);
      setGenreRecords(genresData);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGames();
  }, [loadGames]);

  const genres =
    genreRecords.length > 0
      ? genreRecords.map((g) => g.name)
      : Array.from(new Set(games.map((g) => g.genre?.name).filter(Boolean)));

  return (
    <div id="top" className="mw-root">
      <Navbar games={games} />
      <Routes>
        <Route
          path="/"
          element={
            <MainPortalPage
              games={games}
              genres={genres}
              genreRecords={genreRecords}
              loading={loading}
              error={error}
            />
          }
        />
        <Route
          path="/games/new"
          element={
            <ArticleEditorPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route
          path="/games/:slug/edit"
          element={
            <ArticleEditorPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route
          path="/games/:slug/history"
          element={
            <ArticleHistoryPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route
          path="/games/:slug"
          element={
            <ArticlePage
              games={games}
              genres={genres}
              onArticlesChanged={loadGames}
            />
          }
        />
        <Route path="/login" element={<LoginPage games={games} genres={genres} />} />
        <Route path="/register" element={<RegisterPage games={games} genres={genres} />} />
        <Route path="/verify-email" element={<VerifyEmailPage games={games} genres={genres} />} />
        <Route path="/notifications" element={<NotificationsPage games={games} genres={genres} />} />
        <Route path="/users/:username" element={<UserProfilePage games={games} genres={genres} />} />
        <Route
          path="/admin/users"
          element={
            <AdminUsersPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route
          path="/admin/genres"
          element={
            <AdminGenresPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route
          path="/admin/review"
          element={
            <AdminReviewPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route path="*" element={<NotFoundPage games={games} genres={genres} />} />
      </Routes>
    </div>
  );
}
