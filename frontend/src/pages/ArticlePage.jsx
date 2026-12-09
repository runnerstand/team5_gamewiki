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
  const { language, setLanguage, t } = usePreferences();
  const [game, setGame] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [actionError, setActionError] = useState('');
  const [coverFailed, setCoverFailed] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translationError, setTranslationError] = useState('');
  const [justTranslated, setJustTranslated] = useState(false);
  const [translationRetryKey, setTranslationRetryKey] = useState(0);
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
    setTranslating(false);
    setTranslationError('');
    setJustTranslated(false);
    setTranslationRetryKey(0);
  }, [slug]);

  const cachedVi =
    game?.translations?.vi &&
    game.translations.vi.content &&
    game.translations.vi.sourceVersion === (game.version || 1)
      ? game.translations.vi
      : null;

  const showVi = language === 'vi' && Boolean(cachedVi) && !isSourceView;
  const displayTitle = showVi ? cachedVi.title || game.title : game?.title || '';
  const displaySubtitle = showVi ? cachedVi.subtitle || game.subtitle : game?.subtitle || '';
  const displaySummary = showVi ? cachedVi.summary || game.summary : game?.summary || '';
  const displayContent = showVi ? cachedVi.content : game?.content || '';
  const displayCoverCaption = showVi
    ? cachedVi.coverCaption || game.coverCaption
    : game?.coverCaption || '';

  useEffect(() => {
    if (!loading) {
      if (!game) {
        document.title = `${t('articleNotFound')} - GameVault`;
      } else if (isSourceView) {
        document.title = `${t('viewSourceTab')}: ${game.title} - GameVault`;
      } else {
        document.title = `${displayTitle || game.title} - GameVault`;
      }
    }
  }, [loading, game, isSourceView, displayTitle, t]);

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

  useEffect(() => {
    if (language !== 'vi' || !game?._id || !game?.slug || cachedVi || isSourceView) {
      setTranslating(false);
      if (language !== 'vi') {
        setTranslationError('');
        setJustTranslated(false);
      }
      return undefined;
    }

    const controller = new AbortController();
    let active = true;
    setTranslating(true);
    setTranslationError('');

    apiFetch(`/games/${encodeURIComponent(game.slug)}/translate`, {
      method: 'POST',
      body: JSON.stringify({ lang: 'vi' }),
      signal: controller.signal,
    })
      .then((res) => {
        if (!active) return;
        if (res?.translation) {
          setGame((prev) =>
            prev
              ? {
                  ...prev,
                  translations: {
                    ...(prev.translations || {}),
                    vi: res.translation,
                  },
                }
              : prev
          );
          setJustTranslated(!res.cached);
          setTranslationError('');
        }
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        setTranslationError(err?.message || 'Translation request failed.');
      })
      .finally(() => {
        if (active) {
          setTranslating(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [language, game?._id, game?.slug, game?.version, cachedVi, isSourceView, translationRetryKey]);

  const tocHeadings = useMemo(
    () => extractArticleHeadings(displayContent),
    [displayContent]
  );

  function handleRetryTranslation() {
    setTranslationError('');
    setTranslationRetryKey((prev) => prev + 1);
  }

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

  const headings = splitMarkdownSections(displayContent).filter((section) => section.heading !== null);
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
  const canEdit =
    typeof game.canEdit === 'boolean'
      ? game.canEdit
      : Boolean(
          user &&
            user.isVerified &&
            (user.role === 'admin' || game.editPolicy === 'open')
        );
  const protectionHint =
    game.editPolicy === 'admin_locked'
      ? t('adminLockedHint')
      : game.editPolicy === 'team_only'
        ? t('semiProtectedHint')
        : '';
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
            {isSourceView ? (
              <Link to={`/games/${game.slug}`} className="mw-tab-link">
                {t('articleTab')}
              </Link>
            ) : (
              <span className="mw-tab active">{t('articleTab')}</span>
            )}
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
            {canEdit ? (
              <>
                <Link to={`/games/${game.slug}/edit`} className="mw-tab-link">
                  {t('editTab')}
                </Link>
                {isSourceView && <span className="mw-tab active">{t('viewSourceTab')}</span>}
              </>
            ) : isSourceView ? (
              <span
                className={isProtectedPolicy ? 'mw-tab active mw-tab-protected' : 'mw-tab active'}
                title={protectionHint || undefined}
              >
                {isProtectedPolicy && (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                    className="mw-lock-icon"
                  >
                    <rect
                      x="3"
                      y="7"
                      width="10"
                      height="7"
                      rx="1.2"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                    <path
                      d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                  </svg>
                )}
                <span>{t('viewSourceTab')}</span>
              </span>
            ) : (
              <Link
                to={`/games/${game.slug}?view=source`}
                className={isProtectedPolicy ? 'mw-tab-link mw-tab-protected' : 'mw-tab-link'}
                title={protectionHint || undefined}
              >
                {isProtectedPolicy && (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                    className="mw-lock-icon"
                  >
                    <rect
                      x="3"
                      y="7"
                      width="10"
                      height="7"
                      rx="1.2"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                    <path
                      d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                  </svg>
                )}
                <span>{t('viewSourceTab')}</span>
              </Link>
            )}
            <Link to={`/games/${game.slug}/history`} className="mw-tab-link">
              {t('viewHistory')}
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
            <Link to="/" className="mw-tab-link">
              {t('allArticlesTab')}
            </Link>
            {user?.role === 'admin' && (
              <button type="button" className="mw-button" onClick={handleArchiveToggle}>
                {game.archived ? t('restore') : t('archive')}
              </button>
            )}
          </div>
        </div>

        <div className="mw-article-title-row">
          <div className="mw-article-title-main">
            {(game.hasSpoilers || hasSpoilerSection(game.content)) && (
              <span className="mw-warning-tag">{t('spoilerWarning')}</span>
            )}
            <h1 className="mw-article-title">{displayTitle}</h1>
          </div>
          <div
            className="mw-article-lang-switch"
            role="group"
            aria-label={t('articleLanguageLabel')}
          >
            <button
              type="button"
              className={
                language === 'en' ? 'mw-article-lang-btn active' : 'mw-article-lang-btn'
              }
              aria-pressed={language === 'en'}
              onClick={() => setLanguage('en')}
            >
              English
            </button>
            <button
              type="button"
              className={
                language === 'vi' ? 'mw-article-lang-btn active' : 'mw-article-lang-btn'
              }
              aria-pressed={language === 'vi'}
              onClick={() => setLanguage('vi')}
            >
              Tiếng Việt
            </button>
          </div>
        </div>
        <p className="mw-tagline-sub">
          From GameVault, the free video game encyclopedia
          {displaySubtitle ? ` · ${displaySubtitle}` : ''}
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

        {!isSourceView && language === 'vi' && translating && (
          <div className="mw-message-box mw-notice-box mw-translation-banner" role="status">
            <span>{t('translatingArticle')}</span>
          </div>
        )}

        {showVi && !translating && (
          <div className="mw-message-box mw-notice-box mw-translation-banner" role="status">
            <span>
              {justTranslated
                ? t('translatedFreshNotice')
                : t('translatedCachedNotice', { version: game.version || 1 })}
            </span>
            <button
              type="button"
              className="mw-button"
              onClick={() => setLanguage('en')}
            >
              {t('viewOriginalEnglish')}
            </button>
          </div>
        )}

        {!isSourceView && language === 'vi' && translationError && !cachedVi && !translating && (
          <div className="mw-message-box mw-warning-box mw-translation-banner" role="alert">
            <span>{t('translationFallbackNotice', { reason: translationError })}</span>
            <div className="mw-translation-banner-actions">
              <button
                type="button"
                className="mw-button"
                onClick={handleRetryTranslation}
              >
                {t('retryTranslation')}
              </button>
              <button
                type="button"
                className="mw-button"
                onClick={() => setLanguage('en')}
              >
                {t('viewOriginalEnglish')}
              </button>
            </div>
          </div>
        )}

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
                  {canEdit && (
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
            <aside className="wiki-infobox" aria-label={`${displayTitle} infobox`}>
              <div className="wiki-infobox-title">{displayTitle}</div>
              {resolvedCoverImage && !coverFailed ? (
                <figure className="wiki-infobox-figure">
                  <img
                    src={resolvedCoverImage}
                    alt={displayCoverCaption || displayTitle}
                    onError={() => setCoverFailed(true)}
                  />
                  {displayCoverCaption && <figcaption>{displayCoverCaption}</figcaption>}
                </figure>
              ) : (
                <div className="wiki-infobox-plate">
                  <div className="wiki-plate-inner">
                    <span className="wiki-plate-label">GameVault Archival Record</span>
                    <strong className="wiki-plate-name">{displayTitle}</strong>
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

            <LeadParagraph game={{ ...game, title: displayTitle, summary: displaySummary }} />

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
                key={`${game.slug}-${showVi ? 'vi' : 'en'}`}
                content={displayContent}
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
