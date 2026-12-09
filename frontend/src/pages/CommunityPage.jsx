import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DiscussionBoard, { sortDiscussions } from '../components/DiscussionBoard.jsx';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch } from '../lib/api.js';

export default function CommunityPage({ games = [], genres = [] }) {
  const { slug } = useParams();
  const isTalkPage = Boolean(slug);
  const { user } = useAuth();
  const { t } = usePreferences();

  const [portalTab, setPortalTab] = useState('general');
  const [talkSearch, setTalkSearch] = useState('');
  const [article, setArticle] = useState(null);
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isTalkPage) {
      document.title = `${t('communityPortal')} - GameVault`;
      return;
    }
    if (!loading && notFound) {
      document.title = `${t('articleNotFound')} - GameVault`;
      return;
    }
    const displayTitle = article?.title || slug;
    document.title = `${t('talkPageTitle', { title: displayTitle })} - GameVault`;
  }, [isTalkPage, loading, notFound, article?.title, slug, t]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setError('');
    setArticle(null);
    setThreads([]);

    const loadData = isTalkPage
      ? Promise.all([
          apiFetch(`/games/${encodeURIComponent(slug)}`),
          apiFetch(`/discussions?articleSlug=${encodeURIComponent(slug)}`),
        ]).then(([gameData, discussionList]) => ({ gameData, discussionList }))
      : portalTab === 'talk'
        ? apiFetch('/discussions?scope=articles').then((discussionList) => ({
            gameData: null,
            discussionList,
          }))
        : apiFetch('/discussions?scope=community').then((discussionList) => ({
            gameData: null,
            discussionList,
          }));

    loadData
      .then(({ gameData, discussionList }) => {
        if (!active) return;
        setArticle(gameData);
        setThreads(sortDiscussions(Array.isArray(discussionList) ? discussionList : []));
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 404) {
          setNotFound(true);
        } else {
          setError(err.message);
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isTalkPage, slug, portalTab]);

  const sidebarProps = {
    games,
    genres,
    activeGenre: article?.genre?.name || 'all',
    articleSlug: isTalkPage ? slug : '',
  };

  if (loading) {
    return (
      <div className="mw-frame">
        <WikiSidebar {...sidebarProps} />
        <main id="main-content" className="mw-sheet">
          <div className="mw-empty-state">{t('loadingDiscussions')}</div>
        </main>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mw-frame">
        <WikiSidebar {...sidebarProps} />
        <main id="main-content" className="mw-sheet">
          <div className="mw-tabs">
            <div className="mw-tabs-group">
              <span className="mw-tab active">{t('talkTab')}</span>
            </div>
            <div className="mw-tabs-group">
              <Link to="/" className="mw-tab-link">
                {t('allArticlesTab')}
              </Link>
            </div>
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
          </div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mw-frame">
        <WikiSidebar {...sidebarProps} />
        <main id="main-content" className="mw-sheet">
          <div className="mw-message-box mw-error-box" role="alert">
            <p>{error}</p>
            <p>
              <Link to="/">{t('returnMainPage')}</Link>
            </p>
          </div>
        </main>
      </div>
    );
  }

  const pageHeading = isTalkPage
    ? t('talkPageTitle', { title: article?.title || slug })
    : t('communityPortal');
  const isAdmin = user?.role === 'admin';
  const canEdit =
    typeof article?.canEdit === 'boolean'
      ? article.canEdit
      : Boolean(
          user &&
            user.isVerified &&
            (user.role === 'admin' || article?.editPolicy === 'open')
        );
  const isProtectedPolicy =
    article?.editPolicy === 'admin_locked' || article?.editPolicy === 'team_only';
  const protectionHint =
    article?.editPolicy === 'admin_locked'
      ? t('adminLockedHint')
      : article?.editPolicy === 'team_only'
        ? t('semiProtectedHint')
        : '';
  const showArticleTalkTab = !isTalkPage && portalTab === 'talk';
  const searchNeedle = talkSearch.trim().toLowerCase();
  const visibleThreads =
    showArticleTalkTab && searchNeedle
      ? threads.filter((thread) => {
          return (
            String(thread.title || '').toLowerCase().includes(searchNeedle) ||
            String(thread.body || '').toLowerCase().includes(searchNeedle) ||
            String(thread.article?.title || '').toLowerCase().includes(searchNeedle)
          );
        })
      : threads;

  const scopeNotice = isTalkPage
    ? t('articleTalkScopeNotice', { title: article?.title || slug })
    : showArticleTalkTab
      ? t('allArticleTalkScopeNotice')
      : t('communityScopeNotice');

  return (
    <div className="mw-frame">
      <WikiSidebar {...sidebarProps} />
      <main id="main-content" className="mw-sheet">
        {isTalkPage ? (
          <div className="mw-tabs">
            <div className="mw-tabs-group">
              <Link to={`/games/${slug}`} className="mw-tab-link">
                {t('articleTab')}
              </Link>
              <span className="mw-tab active">{t('talkTab')}</span>
            </div>
            <div className="mw-tabs-group">
              <Link to={`/games/${slug}`} className="mw-tab-link">
                {t('readTab')}
              </Link>
              {canEdit ? (
                <Link to={`/games/${slug}/edit`} className="mw-tab-link">
                  {t('editTab')}
                </Link>
              ) : (
                <Link
                  to={`/games/${slug}?view=source`}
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
              <Link to={`/games/${slug}/history`} className="mw-tab-link">
                {t('viewHistory')}
              </Link>
              <Link to="/" className="mw-tab-link">
                {t('allArticlesTab')}
              </Link>
            </div>
          </div>
        ) : (
          <div className="mw-tabs">
            <div className="mw-tabs-group">
              <span className="mw-tab active">{t('communityPortal')}</span>
            </div>
            <div className="mw-tabs-group">
              <Link to="/" className="mw-tab-link">
                {t('mainPage')}
              </Link>
            </div>
          </div>
        )}

        <h1 className="mw-article-title">{pageHeading}</h1>
        <p className="mw-tagline-sub">
          From GameVault, the free video game encyclopedia
          {isTalkPage && article ? ` · ${article.releaseYear} · ${article.developer}` : ''}
        </p>

        {!isTalkPage && (
          <div className="mw-admin-tabs" role="tablist" aria-label="Community discussion views">
            <button
              type="button"
              role="tab"
              aria-selected={portalTab === 'general'}
              className={portalTab === 'general' ? 'mw-button mw-button-active' : 'mw-button'}
              onClick={() => setPortalTab('general')}
            >
              {t('generalForumTab')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portalTab === 'talk'}
              className={portalTab === 'talk' ? 'mw-button mw-button-active' : 'mw-button'}
              onClick={() => setPortalTab('talk')}
            >
              {t('allArticleTalkTab')}
            </button>
          </div>
        )}

        <div className="mw-talk-scope-banner" role="note">
          {scopeNotice}
        </div>

        {showArticleTalkTab && (
          <div className="mw-talk-search-bar">
            <div className="mw-control-group">
              <label htmlFor="talk-search-input">Search article talk threads</label>
              <input
                id="talk-search-input"
                type="search"
                value={talkSearch}
                onChange={(event) => setTalkSearch(event.target.value)}
                placeholder="Filter by article title, thread title, or message..."
              />
            </div>
          </div>
        )}

        <DiscussionBoard
          resetKey={isTalkPage ? `article:${slug}` : `portal:${portalTab}`}
          threads={visibleThreads}
          onThreadsChange={setThreads}
          createPayload={isTalkPage ? { articleSlug: slug } : {}}
          allowCreate={!showArticleTalkTab}
          allowGuestTalk={isTalkPage}
          canPin={isAdmin}
          showArticleBadge={showArticleTalkTab}
          emptyMessage={
            showArticleTalkTab && searchNeedle
              ? 'No article talk threads match your search.'
              : t('noDiscussions')
          }
        />
      </main>
    </div>
  );
}
