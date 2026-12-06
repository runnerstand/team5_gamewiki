import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';

export default function Navbar({ games = [] }) {
  const { user, authLoading, logout, pendingCount, unreadNotifications } = useAuth();
  const {
    theme,
    setTheme,
    fontSize,
    setFontSize,
    readingWidth,
    setReadingWidth,
    sidebarOpen,
    toggleSidebar,
    t,
  } = usePreferences();
  const navigate = useNavigate();
  const location = useLocation();

  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  const appearanceRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    setAppearanceOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!appearanceOpen && !searchOpen) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (appearanceOpen && appearanceRef.current && !appearanceRef.current.contains(event.target)) {
        setAppearanceOpen(false);
      }
      if (searchOpen && searchRef.current && !searchRef.current.contains(event.target)) {
        setSearchOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setAppearanceOpen(false);
        setSearchOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [appearanceOpen, searchOpen]);

  const historyMatch = location.pathname.match(/^\/games\/([^/]+)\/history\/?$/);
  const historySlug = historyMatch?.[1] || '';
  const isAdminRoute = location.pathname.startsWith('/admin');

  const searchPlaceholder = historySlug
    ? t('searchHistoryPlaceholder')
    : isAdminRoute
      ? t('searchAdminPlaceholder')
      : t('searchArticlesPlaceholder');

  const trimmedQuery = quickQuery.trim();
  const lowerQuery = trimmedQuery.toLowerCase();
  const quickMatches = lowerQuery
    ? games
        .filter((game) => {
          const title = String(game.title || '').toLowerCase();
          const developer = String(game.developer || '').toLowerCase();
          return title.includes(lowerQuery) || developer.includes(lowerQuery);
        })
        .slice(0, 6)
    : [];

  function handleClearQuickSearch() {
    setQuickQuery('');
    setSearchOpen(false);
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    if (!trimmedQuery) {
      return;
    }
    const exactMatch = games.find(
      (game) =>
        String(game.title || '').toLowerCase() === lowerQuery ||
        String(game.slug || '').toLowerCase() === lowerQuery
    );
    const targetGame = exactMatch || quickMatches[0];
    handleClearQuickSearch();
    if (targetGame) {
      navigate(`/games/${targetGame.slug}`);
    } else {
      navigate(`/?search=${encodeURIComponent(trimmedQuery)}`);
    }
  }

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <header className="mw-header">
      <a href="#main-content" className="mw-skip-link">
        {t('skipToContent')}
      </a>
      <div className="mw-header-inner">
        <div className="mw-brand">
          <button
            type="button"
            className="mw-menu-toggle"
            aria-expanded={sidebarOpen}
            aria-controls="mw-site-sidebar"
            aria-label={t('toggleSidebar')}
            onClick={toggleSidebar}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M2.5 4.5H15.5M2.5 9H15.5M2.5 13.5H15.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="square"
              />
            </svg>
          </button>
          <Link to="/" className="mw-wordmark">
            GameVault
          </Link>
        </div>

        <div className="mw-header-search" ref={searchRef}>
          <form className="mw-header-search-form" role="search" onSubmit={handleSearchSubmit}>
            <input
              type="search"
              className="mw-header-search-input"
              value={quickQuery}
              onChange={(event) => {
                setQuickQuery(event.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => {
                if (trimmedQuery) {
                  setSearchOpen(true);
                }
              }}
              placeholder={searchPlaceholder}
              aria-label={t('quickSearchLabel')}
            />
          </form>

          {historySlug && (
            <div className="mw-quick-context-links">
              <Link to={`/games/${historySlug}`}>{t('readTab')}</Link>
            </div>
          )}

          {isAdminRoute && (
            <div className="mw-quick-context-links" aria-label={t('adminQuickNav')}>
              <span className="mw-quick-context-label">{t('adminQuickNav')}:</span>
              <Link
                to="/admin/review"
                className={location.pathname === '/admin/review' ? 'active' : undefined}
              >
                {t('reviewQueue')}
              </Link>
              <Link
                to="/admin/users"
                className={location.pathname === '/admin/users' ? 'active' : undefined}
              >
                {t('manageUsers')}
              </Link>
              <Link
                to="/admin/genres"
                className={location.pathname === '/admin/genres' ? 'active' : undefined}
              >
                {t('manageGenres')}
              </Link>
            </div>
          )}

          {searchOpen && trimmedQuery.length > 0 && (
            <div className="mw-quick-results" role="listbox" aria-label={t('quickSearchLabel')}>
              {quickMatches.length > 0 ? (
                quickMatches.map((game) => (
                  <Link
                    key={game.slug}
                    to={`/games/${game.slug}`}
                    className="mw-quick-result-item"
                    onClick={handleClearQuickSearch}
                  >
                    <span className="mw-quick-result-title">{game.title}</span>
                    <span className="mw-quick-result-meta">
                      {game.releaseYear} &middot; {game.developer}
                    </span>
                  </Link>
                ))
              ) : (
                <div className="mw-quick-empty">{t('noQuickMatches')}</div>
              )}
              <Link
                to={`/?search=${encodeURIComponent(trimmedQuery)}`}
                className="mw-quick-result-all"
                onClick={handleClearQuickSearch}
              >
                {t('viewAllResults')}
              </Link>
            </div>
          )}
        </div>

        <div className="mw-header-right">
          <div className="mw-personal-bar" aria-label={t('personalTools')}>
            {authLoading ? (
              <span className="mw-user-muted">{t('checkingSession')}</span>
            ) : user ? (
              <>
                <span>
                  <Link
                    to={`/users/${encodeURIComponent(user.username)}`}
                    className="mw-user-identity"
                  >
                    {user.username}
                  </Link>{' '}
                  ({user.role})
                </span>
                <span aria-hidden="true">&middot;</span>
                <Link to="/notifications">
                  {t('notifications')} ({unreadNotifications})
                </Link>
                <span aria-hidden="true">&middot;</span>
                <Link to="/games/new">{t('createArticle')}</Link>
                {user.role === 'admin' && (
                  <>
                    <span aria-hidden="true">&middot;</span>
                    <Link to="/admin/review">
                      {t('reviewQueue')} ({pendingCount})
                    </Link>
                    <span aria-hidden="true">&middot;</span>
                    <Link to="/admin/users">{t('manageUsers')}</Link>
                    <span aria-hidden="true">&middot;</span>
                    <Link to="/admin/genres">{t('manageGenres')}</Link>
                  </>
                )}
                <span aria-hidden="true">&middot;</span>
                <button type="button" className="mw-link-button" onClick={handleLogout}>
                  {t('logOut')}
                </button>
              </>
            ) : (
              <>
                <span className="mw-user-muted">{t('notLoggedIn')}</span>
                <span aria-hidden="true">&middot;</span>
                <Link to="/register">{t('createAccount')}</Link>
                <span aria-hidden="true">&middot;</span>
                <Link to="/login">{t('logIn')}</Link>
              </>
            )}

            <div className="mw-appearance-wrap" ref={appearanceRef}>
              <button
                type="button"
                className="mw-button mw-appearance-toggle"
                aria-expanded={appearanceOpen}
                aria-haspopup="true"
                onClick={() => setAppearanceOpen((prev) => !prev)}
              >
                {t('appearance')}
              </button>

              {appearanceOpen && (
                <div className="mw-appearance-popover" role="dialog" aria-label={t('appearance')}>
                  <div className="mw-appearance-group">
                    <span className="mw-appearance-label">{t('theme')}</span>
                    <div className="mw-appearance-options" role="group" aria-label={t('theme')}>
                      <button
                        type="button"
                        className={theme === 'light' ? 'mw-button mw-button-active' : 'mw-button'}
                        aria-pressed={theme === 'light'}
                        onClick={() => setTheme('light')}
                      >
                        {t('light')}
                      </button>
                      <button
                        type="button"
                        className={theme === 'dark' ? 'mw-button mw-button-active' : 'mw-button'}
                        aria-pressed={theme === 'dark'}
                        onClick={() => setTheme('dark')}
                      >
                        {t('dark')}
                      </button>
                    </div>
                  </div>

                  <div className="mw-appearance-group">
                    <span className="mw-appearance-label">{t('textSize')}</span>
                    <div className="mw-appearance-options" role="group" aria-label={t('textSize')}>
                      <button
                        type="button"
                        className={fontSize === 'small' ? 'mw-button mw-button-active' : 'mw-button'}
                        aria-pressed={fontSize === 'small'}
                        onClick={() => setFontSize('small')}
                      >
                        {t('small')}
                      </button>
                      <button
                        type="button"
                        className={
                          fontSize === 'standard' ? 'mw-button mw-button-active' : 'mw-button'
                        }
                        aria-pressed={fontSize === 'standard'}
                        onClick={() => setFontSize('standard')}
                      >
                        {t('standard')}
                      </button>
                      <button
                        type="button"
                        className={fontSize === 'large' ? 'mw-button mw-button-active' : 'mw-button'}
                        aria-pressed={fontSize === 'large'}
                        onClick={() => setFontSize('large')}
                      >
                        {t('large')}
                      </button>
                    </div>
                  </div>

                  <div className="mw-appearance-group">
                    <span className="mw-appearance-label">{t('width')}</span>
                    <div className="mw-appearance-options" role="group" aria-label={t('width')}>
                      <button
                        type="button"
                        className={
                          readingWidth === 'standard' ? 'mw-button mw-button-active' : 'mw-button'
                        }
                        aria-pressed={readingWidth === 'standard'}
                        onClick={() => setReadingWidth('standard')}
                      >
                        {t('standard')}
                      </button>
                      <button
                        type="button"
                        className={
                          readingWidth === 'wide' ? 'mw-button mw-button-active' : 'mw-button'
                        }
                        aria-pressed={readingWidth === 'wide'}
                        onClick={() => setReadingWidth('wide')}
                      >
                        {t('wide')}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {user && !user.isVerified && (
        <div className="mw-unverified-bar" role="status">
          <span>{t('unverifiedNotice')}</span>
          <Link to="/verify-email">{t('verifyEmail')}</Link>
        </div>
      )}
    </header>
  );
}
