import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import LeadParagraph from '../components/LeadParagraph.jsx';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch, resolveMediaUrl } from '../lib/api.js';

const FEATURED_GAME_SLUG = 'elden-ring';

const NEWS_CATEGORY_KEY = {
  release: 'newsCategoryRelease',
  update: 'newsCategoryUpdate',
  milestone: 'newsCategoryMilestone',
  industry: 'newsCategoryIndustry',
};

const SORT_COMPARATORS = {
  year_desc: (a, b) => b.releaseYear - a.releaseYear || a.title.localeCompare(b.title),
  year_asc: (a, b) => a.releaseYear - b.releaseYear || a.title.localeCompare(b.title),
  title_asc: (a, b) => a.title.localeCompare(b.title),
};

const CREDIT_FILTER_DEFS = [
  { key: 'developer', labelKey: 'developer' },
  { key: 'director', labelKey: 'director' },
  { key: 'composer', labelKey: 'composer' },
  { key: 'engine', labelKey: 'engine' },
  { key: 'platform', labelKey: 'platform' },
  { key: 'decade', labelKey: 'decadeLabel' },
];

const AZ_BUCKETS = ['0-9', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

function getTitleBucket(title) {
  const cleaned = String(title || '').trim().toUpperCase();
  const match = cleaned.match(/[A-Z0-9]/);
  if (!match) {
    return '0-9';
  }
  const ch = match[0];
  return ch >= 'A' && ch <= 'Z' ? ch : '0-9';
}

function TimelineCoverThumb({ src, alt }) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveMediaUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return null;
  }

  return (
    <img
      src={resolvedSrc}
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

export default function HomePage({ games, genres, genreRecords, loading, error }) {
  const { language, t } = usePreferences();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || '';
  const [search, setSearch] = useState(urlSearch);
  const [sort, setSort] = useState('year_desc');
  const [selectedLetter, setSelectedLetter] = useState('all');
  const [newsItems, setNewsItems] = useState([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [newsError, setNewsError] = useState('');

  useEffect(() => {
    setSearch(urlSearch);
  }, [urlSearch]);

  useEffect(() => {
    let active = true;
    setNewsLoading(true);
    setNewsError('');

    apiFetch('/news')
      .then((data) => {
        if (!active) return;
        setNewsItems(Array.isArray(data) ? data : []);
        setNewsLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setNewsError(err.message);
        setNewsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const rawGenre = searchParams.get('genre') || 'all';
  const selectedGenre = genres.includes(rawGenre) ? rawGenre : 'all';
  const view = searchParams.get('view') === 'timeline' ? 'timeline' : 'index';

  useEffect(() => {
    if (view === 'timeline') {
      document.title =
        selectedGenre !== 'all'
          ? `${selectedGenre}: ${t('timelineView')} - GameVault`
          : `${t('timelineView')} - GameVault`;
    } else {
      document.title = selectedGenre !== 'all' ? `${selectedGenre} - GameVault` : 'GameVault';
    }
  }, [view, selectedGenre, t]);

  const activeCreditFilters = CREDIT_FILTER_DEFS.map((def) => ({
    ...def,
    value: (searchParams.get(def.key) || '').trim(),
  })).filter((item) => Boolean(item.value));
  const creditFilterKey = activeCreditFilters.map((f) => `${f.key}=${f.value}`).join('&');
  const featuredGame = games.find((g) => g.slug === FEATURED_GAME_SLUG) || games[0];
  const query = search.trim().toLowerCase();
  const isFilteredView =
    selectedGenre !== 'all' ||
    activeCreditFilters.length > 0 ||
    view === 'timeline' ||
    query.length > 0;

  useEffect(() => {
    setSelectedLetter('all');
  }, [selectedGenre, view, search, creditFilterKey]);

  const baseMatchingGames = useMemo(
    () =>
      games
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
            if (key === 'decade') {
              return `${Math.floor(game.releaseYear / 10) * 10}s`.toLowerCase() === target;
            }
            return String(game[key] || '').trim().toLowerCase() === target;
          });
          return genreMatch && textMatch && creditMatch;
        })
        .sort(SORT_COMPARATORS[sort]),
    [games, selectedGenre, query, creditFilterKey, sort]
  );

  const availableLetters = useMemo(
    () => new Set(baseMatchingGames.map((game) => getTitleBucket(game.title))),
    [baseMatchingGames]
  );

  const displayedGames = useMemo(
    () =>
      view === 'index' && selectedLetter !== 'all'
        ? baseMatchingGames.filter((game) => getTitleBucket(game.title) === selectedLetter)
        : baseMatchingGames,
    [view, selectedLetter, baseMatchingGames]
  );

  const activeGenreRecord =
    selectedGenre !== 'all' ? genreRecords.find((g) => g.name === selectedGenre) : null;

  const categoryHeadingText =
    selectedGenre !== 'all' && view === 'timeline'
      ? t('historyEvolutionOf', { genre: selectedGenre })
      : selectedGenre !== 'all'
        ? t('categoryPrefix', { name: selectedGenre })
        : view === 'timeline'
          ? t('timelineView')
          : t('filteredResultsHeading');

  const decadeGroups = useMemo(
    () => (view === 'timeline' ? groupGamesByDecade(baseMatchingGames) : []),
    [view, baseMatchingGames]
  );

  const tocHeadings = useMemo(() => {
    if (!isFilteredView) {
      return [
        featuredGame
          ? { key: 'featured', id: 'featured-heading', heading: t('featuredHeading'), level: 2 }
          : null,
        { key: 'news', id: 'news-heading', heading: t('inTheNewsHeading'), level: 2 },
        { key: 'index', id: 'directory-heading', heading: t('indexHeading'), level: 2 },
      ].filter(Boolean);
    }

    if (view === 'timeline') {
      return [
        { key: 'category', id: 'category-heading', heading: categoryHeadingText, level: 2 },
        ...decadeGroups.map((group) => ({
          key: group.decade,
          id: `decade-${group.decade}`,
          heading: t('decadeLabel', { decade: group.decade.replace(/s$/i, '') }),
          level: 3,
        })),
      ];
    }

    return [
      { key: 'category', id: 'category-heading', heading: categoryHeadingText, level: 2 },
      { key: 'index', id: 'directory-heading', heading: t('indexHeading'), level: 2 },
    ];
  }, [isFilteredView, view, featuredGame, categoryHeadingText, decadeGroups, t]);

  function updateSearchQuery(
    nextGenre,
    nextView,
    nextCreditFilters = activeCreditFilters,
    nextSearch = search.trim()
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
    setSelectedLetter('all');
    updateSearchQuery('all', 'index', [], '');
  }

  if (loading) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" view={view} />
        <main id="main-content" className="mw-sheet">
          <div className="mw-empty-state">{t('loadingCatalog')}</div>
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
            <p>{t('apiError', { error })}</p>
            <p>{t('apiErrorHint')}</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="mw-frame">
      <WikiSidebar
        games={games}
        genres={genres}
        activeGenre={selectedGenre}
        view={view}
        tocHeadings={tocHeadings}
      />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">{t('mainPage')}</span>
        </div>

        {isFilteredView ? (
          <section className="mw-category-header" aria-labelledby="category-heading">
            <h1 id="category-heading" className="mw-category-title">
              {categoryHeadingText}
            </h1>
            {selectedGenre !== 'all' && activeGenreRecord?.description && (
              <p className="mw-category-desc">{activeGenreRecord.description}</p>
            )}
            <div className="mw-category-meta">
              <span>
                {displayedGames.length === 1
                  ? t('articleCountSingular', { count: 1 })
                  : t('articlesCount', { count: displayedGames.length })}
              </span>
              <button type="button" className="mw-link-button" onClick={handleResetFilters}>
                {t('backToMainPage')}
              </button>
            </div>
          </section>
        ) : (
          <>
            <section className="mw-welcome-banner">
              <div className="mw-welcome-text">
                <h1>{t('welcomeTitle')}</h1>
                <p>{t('welcomeSubtitle', { articles: games.length, genres: genres.length })}</p>
              </div>
            </section>

            <div
              className={featuredGame ? 'mw-portal-grid' : 'mw-portal-grid mw-portal-grid-single'}
            >
              {featuredGame && (
                <section className="mw-featured-box" aria-labelledby="featured-heading">
                  <h2 id="featured-heading" className="mw-box-header">
                    {t('featuredHeading')}
                  </h2>
                  <div className="mw-featured-body">
                    <h3>
                      <Link to={`/games/${featuredGame.slug}`}>{featuredGame.title}</Link>
                      <span className="mw-featured-meta">
                        {' '}
                        ({featuredGame.releaseYear}, {featuredGame.developer},{' '}
                        {featuredGame.genre?.name})
                      </span>
                    </h3>
                    <LeadParagraph game={featuredGame} />
                  </div>
                </section>
              )}

              <section className="mw-news-box" aria-labelledby="news-heading">
                <h2 id="news-heading" className="mw-box-header">
                  {t('inTheNewsHeading')}
                </h2>
                {newsLoading ? (
                  <p className="mw-news-empty">{t('loadingCatalog')}</p>
                ) : newsError ? (
                  <div className="mw-message-box mw-error-box" role="alert">
                    {newsError}
                  </div>
                ) : newsItems.length === 0 ? (
                  <p className="mw-news-empty">{t('newsEmpty')}</p>
                ) : (
                  <ul className="mw-news-list">
                    {newsItems.map((item) => {
                      const catKey = NEWS_CATEGORY_KEY[item.category] || 'newsCategoryIndustry';
                      const rawDate = item.publishedAt || item.createdAt;
                      const formattedDate = rawDate
                        ? new Date(rawDate).toLocaleDateString(
                            language === 'vi' ? 'vi-VN' : 'en-US'
                          )
                        : '';

                      return (
                        <li key={item._id} className="mw-news-item">
                          <div className="mw-news-item-header">
                            <span
                              className={`mw-news-cat mw-news-cat-${item.category || 'industry'}`}
                            >
                              {t(catKey)}
                            </span>
                            {formattedDate && <span className="mw-news-date">{formattedDate}</span>}
                          </div>
                          <strong className="mw-news-title">{item.title}</strong>
                          <p className="mw-news-summary">{item.summary}</p>
                          {item.relatedGame?.slug && (
                            <Link
                              to={`/games/${item.relatedGame.slug}`}
                              className="mw-news-related"
                            >
                              {t('newsRelatedArticle')}: {item.relatedGame.title}
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}

        <section aria-labelledby="directory-heading">
          <h2 id="directory-heading" className="mw-section-heading">
            {t('indexHeading')}
          </h2>

          <div className="mw-controls" role="search">
            <div className="mw-control-group">
              <label htmlFor="wiki-search">{t('searchLabel')}</label>
              <input
                id="wiki-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('searchPlaceholder')}
              />
            </div>

            <div className="mw-control-group">
              <label htmlFor="wiki-genre">{t('genreLabel')}</label>
              <select id="wiki-genre" value={selectedGenre} onChange={handleGenreChange}>
                <option value="all">{t('allGenres')}</option>
                {genres.map((genre) => (
                  <option key={genre} value={genre}>
                    {genre}
                  </option>
                ))}
              </select>
            </div>

            <div className="mw-control-group">
              <label htmlFor="wiki-sort">{t('sortLabel')}</label>
              <select
                id="wiki-sort"
                value={view === 'timeline' ? 'year_asc' : sort}
                onChange={(event) => setSort(event.target.value)}
                disabled={view === 'timeline'}
              >
                <option value="year_desc">{t('sortYearDesc')}</option>
                <option value="year_asc">{t('sortYearAsc')}</option>
                <option value="title_asc">{t('sortTitleAsc')}</option>
              </select>
            </div>

            <div className="mw-control-group">
              <span id="wiki-view-label" className="mw-control-label">
                {t('viewLabel')}
              </span>
              <div className="mw-view-toggle" role="group" aria-labelledby="wiki-view-label">
                <button
                  type="button"
                  className={view === 'index' ? 'mw-button mw-button-active' : 'mw-button'}
                  aria-pressed={view === 'index'}
                  onClick={() => handleViewChange('index')}
                >
                  {t('indexView')}
                </button>
                <button
                  type="button"
                  className={view === 'timeline' ? 'mw-button mw-button-active' : 'mw-button'}
                  aria-pressed={view === 'timeline'}
                  onClick={() => handleViewChange('timeline')}
                >
                  {t('timelineView')}
                </button>
              </div>
            </div>
          </div>

          {activeCreditFilters.length > 0 && (
            <div className="mw-credit-filter-banner" role="status">
              <span>
                {t('filteredBy')}{' '}
                {activeCreditFilters.map((filter, index) => (
                  <Fragment key={filter.key}>
                    {index > 0 && ' \u00b7 '}
                    {filter.key === 'decade' ? (
                      <strong>
                        {t(filter.labelKey, { decade: filter.value.replace(/s$/i, '') })}
                      </strong>
                    ) : (
                      <>
                        <strong>{t(filter.labelKey)}</strong>: {filter.value}
                      </>
                    )}
                  </Fragment>
                ))}
              </span>
              <button type="button" className="mw-button" onClick={handleClearCreditFilters}>
                {t('clearFilter')}
              </button>
            </div>
          )}

          {view === 'index' && (
            <nav className="mw-az-bar" aria-label={t('azFilterLabel')}>
              <button
                type="button"
                className={
                  selectedLetter === 'all' ? 'mw-az-btn mw-az-btn-all active' : 'mw-az-btn mw-az-btn-all'
                }
                aria-pressed={selectedLetter === 'all'}
                onClick={() => setSelectedLetter('all')}
              >
                {t('allLetters')}
              </button>
              {AZ_BUCKETS.map((letter) => {
                const isAvailable = availableLetters.has(letter);
                const isActive = selectedLetter === letter;
                return (
                  <button
                    key={letter}
                    type="button"
                    className={isActive ? 'mw-az-btn active' : 'mw-az-btn'}
                    disabled={!isAvailable}
                    aria-pressed={isActive}
                    onClick={() => setSelectedLetter(isActive ? 'all' : letter)}
                  >
                    {letter}
                  </button>
                );
              })}
            </nav>
          )}

          {displayedGames.length === 0 ? (
            <div className="mw-empty-state">
              <p>{t('emptyCatalog')}</p>
              <button type="button" className="mw-button" onClick={handleResetFilters}>
                {t('resetFilters')}
              </button>
            </div>
          ) : view === 'timeline' ? (
            <>
              {decadeGroups.map((group) => (
                <section key={group.decade} className="mw-timeline-decade">
                  <h3 id={`decade-${group.decade}`} className="mw-timeline-decade-heading">
                    {t('decadeLabel', { decade: group.decade.replace(/s$/i, '') })}
                  </h3>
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
                      <th>{t('tableArticle')}</th>
                      <th>{t('tableGenre')}</th>
                      <th>{t('tableDeveloper')}</th>
                      <th>{t('tableRelease')}</th>
                      <th>{t('tablePlatforms')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedGames.map((game) => (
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
                {displayedGames.map((game) => (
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
