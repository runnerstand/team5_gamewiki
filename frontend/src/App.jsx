import { useCallback, useEffect, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import Navbar from './components/Navbar.jsx';
import WikiSidebar from './components/WikiSidebar.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { apiFetch } from './lib/api.js';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';
import ArticleEditorPage from './pages/ArticleEditorPage.jsx';
import ArticleHistoryPage from './pages/ArticleHistoryPage.jsx';
import { AdminGenresPage, AdminReviewPage } from './pages/AdminPages.jsx';
import { renderWikiLinksToMarkdown } from './utils/wikilinks.js';

const FEATURED_GAME_SLUG = 'elden-ring';

const SORT_COMPARATORS = {
  year_desc: (a, b) => b.releaseYear - a.releaseYear || a.title.localeCompare(b.title),
  year_asc: (a, b) => a.releaseYear - b.releaseYear || a.title.localeCompare(b.title),
  title_asc: (a, b) => a.title.localeCompare(b.title),
};

function slugifyHeading(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function extractHeadings(markdown) {
  return String(markdown || '')
    .split('\n')
    .filter((line) => line.startsWith('## '))
    .map((line) => {
      const heading = line.slice(3).trim();
      return { id: slugifyHeading(heading), heading };
    });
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

function MainPortalPage({ games, genres, loading, error }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('year_desc');

  const rawGenre = searchParams.get('genre') || 'all';
  const selectedGenre = genres.includes(rawGenre) ? rawGenre : 'all';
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
      return genreMatch && textMatch;
    })
    .sort(SORT_COMPARATORS[sort]);

  function handleGenreChange(event) {
    const nextGenre = event.target.value;
    if (nextGenre === 'all') {
      setSearchParams({});
    } else {
      setSearchParams({ genre: nextGenre });
    }
  }

  function handleResetFilters() {
    setSearch('');
    setSort('year_desc');
    setSearchParams({});
  }

  if (loading) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main className="mw-sheet">
          <div className="mw-empty-state">Loading GameVault encyclopedia...</div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main className="mw-sheet">
          <div className="mw-message-box mw-error-box" role="alert">
            <p>Could not load articles from the backend API ({error}).</p>
            <p>Confirm the Express server is running on port 5000.</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre={selectedGenre} />
      <main className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Main Page</span>
          <span className="mw-tab">Read</span>
        </div>

        <section className="mw-welcome-banner">
          <div className="mw-welcome-text">
            <h1>Welcome to GameVault</h1>
            <p>
              The community video game encyclopedia that anyone can explore. {games.length} articles
              across {genres.length} genres.
            </p>
          </div>
          <div className="mw-welcome-genres">
            {genres.map((genre) => (
              <Link key={genre} to={`/?genre=${encodeURIComponent(genre)}`}>
                {genre}
              </Link>
            ))}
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
              <p className="mw-featured-footer">
                <Link to={`/games/${featuredGame.slug}`}>
                  Read full article: {featuredGame.title}
                </Link>
              </p>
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
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="year_desc">Release year: newest first</option>
                <option value="year_asc">Release year: oldest first</option>
                <option value="title_asc">Title: A to Z</option>
              </select>
            </div>
          </div>

          {matchingGames.length === 0 ? (
            <div className="mw-empty-state">
              <p>No encyclopedia articles matched your current search or genre filter.</p>
              <button type="button" className="mw-button" onClick={handleResetFilters}>
                Reset search and filters
              </button>
            </div>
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
        <main className="mw-sheet">
          <div className="mw-empty-state">Loading article...</div>
        </main>
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main className="mw-sheet">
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
        <main className="mw-sheet">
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

  const headings = extractHeadings(game.content);
  const infoboxRows = [
    ['Developer', game.developer],
    ['Publisher', game.publisher],
    ['Director', game.director],
    ['Release', String(game.releaseYear)],
    ['Genre', game.genre?.name || 'Uncategorized'],
    ['Platforms', (game.platforms || []).join(', ')],
    ['Engine', game.engine],
    ['Mode', game.modes],
  ].filter(([, value]) => Boolean(value));

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre={game.genre?.name || 'all'} />
      <main className="mw-sheet">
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

        <h1 className="mw-article-title">{game.title}</h1>
        <p className="mw-tagline-sub">
          From GameVault, the free video game encyclopedia
          {game.subtitle ? ` · ${game.subtitle}` : ''}
          {` · Version ${game.version || 1}`}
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
            <div className="wiki-infobox-plate">
              <div className="wiki-plate-inner">
                <span className="wiki-plate-label">GameVault Archival Record</span>
                <strong className="wiki-plate-name">{game.title}</strong>
                <span className="wiki-plate-sub">
                  {game.developer} ({game.releaseYear})
                </span>
              </div>
            </div>
            <table className="wiki-infobox-table">
              <tbody>
                {infoboxRows.map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>{value}</td>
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
                  <li key={item.id}>
                    <a href={`#${item.id}`}>
                      <span className="wiki-toc-num">{index + 1}</span> {item.heading}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          <div className="mw-article-section">
            <ReactMarkdown
              components={{
                h2: ({ children }) => (
                  <h2 id={slugifyHeading(children)} className="mw-section-heading">
                    {children}
                  </h2>
                ),
                a: ({ href, children }) =>
                  href && href.startsWith('/games/') ? (
                    <Link to={href}>{children}</Link>
                  ) : (
                    <a href={href}>{children}</a>
                  ),
              }}
            >
              {renderWikiLinksToMarkdown(game.content)}
            </ReactMarkdown>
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
      <main className="mw-sheet">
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadGames = useCallback(async () => {
    try {
      const data = await apiFetch('/games');
      setGames(data);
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

  const genres = Array.from(new Set(games.map((g) => g.genre?.name).filter(Boolean)));

  return (
    <div className="mw-root">
      <Navbar games={games} />
      <Routes>
        <Route
          path="/"
          element={
            <MainPortalPage games={games} genres={genres} loading={loading} error={error} />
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
          element={<ArticlePage games={games} genres={genres} onArticlesChanged={loadGames} />}
        />
        <Route path="/login" element={<LoginPage games={games} genres={genres} />} />
        <Route path="/register" element={<RegisterPage games={games} genres={genres} />} />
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
