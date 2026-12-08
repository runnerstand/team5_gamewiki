import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import LeadParagraph from '../components/LeadParagraph.jsx';
import WikiMarkdown, {
  extractArticleHeadings,
  hasSpoilerSection,
  splitMarkdownSections,
} from '../components/WikiMarkdown.jsx';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch, resolveMediaUrl } from '../lib/api.js';

const EDIT_POLICY_META = {
  team_only: {
    className: 'mw-status-badge mw-status-account mw-policy-badge mw-policy-team',
    label: 'Team only',
  },
  admin_locked: {
    className: 'mw-status-badge mw-status-rejected mw-policy-badge mw-policy-locked',
    label: 'Admin locked',
  },
};

function buildCreditLink(key, value) {
  return `/?${key}=${encodeURIComponent(value)}&view=timeline`;
}

export default function ArticlePage({ games, genres, onArticlesChanged }) {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const isSourceView = searchParams.get('view') === 'source';
  const navigate = useNavigate();
  const { user, authLoading } = useAuth();
  const { t } = usePreferences();
  const [game, setGame] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [actionError, setActionError] = useState('');
  const [coverFailed, setCoverFailed] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    setCoverFailed(false);
  }, [game?.slug, game?.coverImage]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setCopiedSource(false);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, [slug, isSourceView]);

  useEffect(() => {
    if (!authLoading && !user) {
      setBookmarked(false);
    }
  }, [authLoading, user]);

  useEffect(() => {
    if (!loading) {
      if (!game) {
        document.title = `${t('articleNotFound')} - GameVault`;
      } else if (isSourceView) {
        document.title = `${t('viewSourceTab')}: ${game.title} - GameVault`;
      } else {
        document.title = `${game.title} - GameVault`;
      }
    }
  }, [loading, game, isSourceView, t]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFetchError('');
    setActionError('');

    apiFetch(`/games/${slug}`)
      .then((data) => {
        if (!active) return;
        setGame(data);
        setBookmarked(Boolean(data.bookmarked));
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setGame(null);
        setBookmarked(false);
        if (err.status !== 404) {
          setFetchError(err.message);
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const tocHeadings = useMemo(
    () => extractArticleHeadings(game?.content || ''),
    [game?.content]
  );

  async function handleBookmarkToggle() {
    if (!game) return;
    if (!user) {
      navigate('/login');
      return;
    }
    setActionError('');
    setBookmarkBusy(true);
    try {
      const res = await apiFetch(`/users/me/bookmarks/${game.slug}`, { method: 'POST' });
      setBookmarked(Boolean(res.bookmarked));
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBookmarkBusy(false);
    }
  }

  async function handleCopySource() {
    if (!game) return;
    setActionError('');
    try {
      await navigator.clipboard.writeText(game.content || '');
      setCopiedSource(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedSource(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch (err) {
      setActionError(err?.message || 'Could not copy source to clipboard.');
    }
  }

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
          <div className="mw-empty-state">{t('loadingArticle')}</div>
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
            <p>{t('apiError', { error: fetchError })}</p>
            <p>
              <Link to="/">{t('returnMainPage')}</Link>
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
            <span className="mw-tab active">{t('articleTab')}</span>
            <Link to="/" className="mw-tab-link">
              {t('allArticlesTab')}
            </Link>
          </div>
          <h1 className="mw-article-title">{t('articleNotFound')}</h1>
          <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>
          <div className="mw-not-found-box">
            <p>
              GameVault does not have an encyclopedia article with the slug <code>{slug}</code>.
            </p>
            <p>
              <Link to="/">{t('returnMainPage')}</Link>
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
  const platforms = Array.isArray(game.platforms) ? game.platforms.filter(Boolean) : [];
  const editPolicyMeta = EDIT_POLICY_META[game.editPolicy] || null;
  const creditLinkRow = (key, label, value) => ({
    label,
    content: value ? <Link to={buildCreditLink(key, value)}>{value}</Link> : null,
  });
  const infoboxRows = [
    creditLinkRow('developer', t('developer'), game.developer),
    { label: t('publisher'), content: game.publisher || null },
    creditLinkRow('director', t('director'), game.director),
    creditLinkRow('composer', t('composer'), game.composer),
    { label: t('release'), content: game.releaseYear ? String(game.releaseYear) : null },
    { label: t('genre'), content: game.genre?.name || t('uncategorized') },
    {
      label: t('platforms'),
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
    creditLinkRow('engine', t('engine'), game.engine),
    { label: t('mode'), content: game.modes || null },
    {
      label: 'Editorial team',
      content:
        game.editorialTeam?.slug && game.editorialTeam?.name ? (
          <Link to={`/teams/${encodeURIComponent(game.editorialTeam.slug)}`}>
            {game.editorialTeam.name}
          </Link>
        ) : null,
    },
    {
      label: 'Edit policy',
      content: editPolicyMeta ? (
        <span className={editPolicyMeta.className}>{editPolicyMeta.label}</span>
      ) : null,
    },
  ].filter((row) => Boolean(row.content));
  const resolvedCoverImage = resolveMediaUrl(game.coverImage);
  const rawContent = game.content || '';
  const sourceLineCount = rawContent ? rawContent.split('\n').length : 0;
  const sourceCharCount = rawContent.length;
  const isProtectedPolicy =
    game.editPolicy === 'admin_locked' || game.editPolicy === 'team_only';
  const sourceMetadataRows = [
    { label: 'Title', value: game.title || '-' },
    { label: 'Subtitle', value: game.subtitle || '-' },
    { label: 'Developer', value: game.developer || '-' },
    { label: 'Publisher', value: game.publisher || '-' },
    { label: 'Director', value: game.director || '-' },
    { label: 'Composer', value: game.composer || '-' },
    { label: 'Engine', value: game.engine || '-' },
    {
      label: 'Release year',
      value: game.releaseYear !== undefined && game.releaseYear !== null ? String(game.releaseYear) : '-',
    },
    { label: 'Genre', value: game.genre?.name || '-' },
    { label: 'Platforms', value: platforms.length > 0 ? platforms.join(', ') : '-' },
    { label: 'Modes', value: game.modes || '-' },
    { label: 'Cover image', value: game.coverImage || '-' },
    { label: 'Cover caption', value: game.coverCaption || '-' },
    { label: 'Has spoilers', value: game.hasSpoilers ? 'true' : 'false' },
    { label: 'Editorial team', value: game.editorialTeam?.name || '-' },
    { label: 'Edit policy', value: game.editPolicy || 'open' },
  ];

  const categoryLinks = [];
  if (game.genre?.name) {
    categoryLinks.push({
      key: `genre-${game.genre.name}`,
      label: game.genre.name,
      to: `/?genre=${encodeURIComponent(game.genre.name)}&view=timeline`,
    });
  }
  if (Number.isFinite(Number(game.releaseYear))) {
    const decade = `${Math.floor(game.releaseYear / 10) * 10}s`;
    categoryLinks.push({
      key: `decade-${decade}`,
      label: `${decade} ${t('videoGamesSuffix')}`,
      to: `/?decade=${decade}&view=timeline`,
    });
  }
  if (game.developer) {
    categoryLinks.push({
      key: `developer-${game.developer}`,
      label: `${game.developer} ${t('gamesSuffix')}`,
      to: `/?developer=${encodeURIComponent(game.developer)}&view=timeline`,
    });
  }
  if (game.engine) {
    categoryLinks.push({
      key: `engine-${game.engine}`,
      label: game.engine,
      to: `/?engine=${encodeURIComponent(game.engine)}&view=timeline`,
    });
  }

  return (
    <div className="mw-frame">
      <WikiSidebar
        games={games}
        genres={genres}
        activeGenre={game.genre?.name || 'all'}
        backlinks={game.backlinks}
        tocHeadings={isSourceView ? [] : tocHeadings}
        articleSlug={game.slug}
      />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <div className="mw-tabs-group">
            <span className="mw-tab active">{t('articleTab')}</span>
            <Link to={`/games/${game.slug}/talk`} className="mw-tab-link">
              {t('talkTab')}
            </Link>
          </div>
          <div className="mw-tabs-group">
            {isSourceView ? (
              <Link to={`/games/${game.slug}`} className="mw-tab-link">
                {t('readTab')}
              </Link>
            ) : (
              <span className="mw-tab active">{t('readTab')}</span>
            )}
            {user && (
              <Link to={`/games/${game.slug}/edit`} className="mw-tab-link">
                {t('editTab')}
              </Link>
            )}
            {isSourceView ? (
              <span className="mw-tab active">{t('viewSourceTab')}</span>
            ) : (
              <Link to={`/games/${game.slug}?view=source`} className="mw-tab-link">
                {t('viewSourceTab')}
              </Link>
            )}
            <Link to={`/games/${game.slug}/history`} className="mw-tab-link">
              {t('viewHistory')}
            </Link>
            <Link to="/" className="mw-tab-link">
              {t('allArticlesTab')}
            </Link>
            <button
              type="button"
              className={
                bookmarked
                  ? 'mw-button mw-button-active mw-bookmark-btn'
                  : 'mw-button mw-bookmark-btn'
              }
              aria-pressed={bookmarked}
              disabled={bookmarkBusy}
              onClick={handleBookmarkToggle}
            >
              <span aria-hidden="true">{bookmarked ? '\u2605' : '\u2606'}</span>
              <span>{bookmarked ? t('bookmarkedAction') : t('bookmarkAction')}</span>
            </button>
            {user?.role === 'admin' && (
              <button type="button" className="mw-button" onClick={handleArchiveToggle}>
                {game.archived ? t('restore') : t('archive')}
              </button>
            )}
          </div>
        </div>

        <div className="mw-article-title-row">
          {(game.hasSpoilers || hasSpoilerSection(game.content)) && (
            <span className="mw-warning-tag">{t('spoilerWarning')}</span>
          )}
          <h1 className="mw-article-title">{game.title}</h1>
        </div>
        <p className="mw-tagline-sub">
          From GameVault, the free video game encyclopedia
          {game.subtitle ? ` · ${game.subtitle}` : ''}
          {` · ${t('versionLabel', { version: game.version || 1 })}`}
          {game.author?.username && (
            <>
              {` · ${t('authorLabel')} `}
              <Link to={`/users/${encodeURIComponent(game.author.username)}`}>
                {game.author.username}
              </Link>
            </>
          )}
          {game.pendingCount > 0
            ? ` · ${t('pendingEditsLabel', { count: game.pendingCount })}`
            : ''}
          {editPolicyMeta && (
            <>
              {' · '}
              <span className={editPolicyMeta.className}>
                {`Edit policy: ${editPolicyMeta.label}`}
              </span>
            </>
          )}
        </p>

        {user?.role === 'admin' && game.pendingCount > 0 && (
          <div className="mw-message-box mw-notice-box">
            This article has {game.pendingCount} pending edit(s) awaiting moderation.{' '}
            {game.pendingAdminCount > 0 && (
              <Link to="/admin/review">Review pending changes</Link>
            )}
            {game.pendingAdminCount > 0 &&
              game.pendingTeamCount > 0 &&
              game.editorialTeam?.slug &&
              ' · '}
            {game.pendingTeamCount > 0 && game.editorialTeam?.slug && (
              <Link to={`/teams/${encodeURIComponent(game.editorialTeam.slug)}`}>
                Review team peer queue
              </Link>
            )}
          </div>
        )}

        {actionError && (
          <div className="mw-message-box mw-error-box" role="alert">
            {actionError}
          </div>
        )}

        {isSourceView ? (
          <section className="mw-source-panel" aria-label={t('viewSourceTab')}>
            <div className="mw-message-box mw-notice-box">
              {isProtectedPolicy ? (
                t('protectedSourceNotice', {
                  policy: editPolicyMeta?.label || game.editPolicy,
                })
              ) : (
                <>
                  {t('viewSourceNotice')}
                  {user && (
                    <>
                      {' '}
                      <Link to={`/games/${game.slug}/edit`}>{t('editTab')}</Link>
                    </>
                  )}
                </>
              )}
            </div>

            <div className="mw-source-toolbar">
              <span className="mw-source-meta">
                {t('sourceLinesChars', {
                  lines: sourceLineCount,
                  chars: sourceCharCount,
                })}
              </span>
              <button
                type="button"
                className={copiedSource ? 'mw-button mw-button-active' : 'mw-button'}
                onClick={handleCopySource}
              >
                {copiedSource ? t('copiedSource') : t('copySource')}
              </button>
            </div>

            <textarea
              readOnly
              className="mw-source-textarea"
              rows={18}
              value={rawContent}
              aria-label={t('rawMarkdownSource')}
            />

            <div>
              <h2 className="mw-section-heading">{t('rawInfoboxHeading')}</h2>
              <div className="mw-table-wrap">
                <table className="mw-directory-table mw-source-meta-table">
                  <tbody>
                    {sourceMetadataRows.map((row) => (
                      <tr key={row.label}>
                        <th scope="row">{row.label}</th>
                        <td>{row.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        ) : (
          <div className="mw-article-body">
            <aside className="wiki-infobox" aria-label={`${game.title} infobox`}>
              <div className="wiki-infobox-title">{game.title}</div>
              {resolvedCoverImage && !coverFailed ? (
                <figure className="wiki-infobox-figure">
                  <img
                    src={resolvedCoverImage}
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
              <nav className="wiki-toc" aria-label={t('contents')}>
                <div className="wiki-toc-title">{t('contents')}</div>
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
                warningLabel={t('spoilerWarning')}
              />
            </div>
          </div>
        )}

        {Array.isArray(game.backlinks) && game.backlinks.length > 0 && (
          <section className="mw-backlinks-box" aria-labelledby="backlinks-heading">
            <h2 id="backlinks-heading" className="mw-section-heading">
              {t('pagesThatLinkHere')}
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

        {Array.isArray(game.contributors) && game.contributors.length > 0 && (
          <section className="mw-contributors-strip" aria-label="Article contributors">
            <span className="mw-contributors-label">{t('contributorsLabel')}:</span>
            <div className="mw-contributors-list">
              {game.contributors.map((contributor, index) => (
                <Fragment key={contributor.username}>
                  {index > 0 && (
                    <span className="mw-contributors-sep" aria-hidden="true">
                      &middot;
                    </span>
                  )}
                  <Link
                    to={`/users/${encodeURIComponent(contributor.username)}`}
                    className="mw-contributor-link"
                  >
                    {contributor.username}
                  </Link>
                </Fragment>
              ))}
            </div>
          </section>
        )}

        {categoryLinks.length > 0 && (
          <nav className="mw-categories-bar" aria-label={t('categories')}>
            <span className="mw-categories-label">{t('categories')}:</span>
            {categoryLinks.map((category, index) => (
              <Fragment key={category.key}>
                {index > 0 && (
                  <span className="mw-category-sep" aria-hidden="true">
                    |
                  </span>
                )}
                <Link to={category.to}>{category.label}</Link>
              </Fragment>
            ))}
          </nav>
        )}
      </main>
    </div>
  );
}
