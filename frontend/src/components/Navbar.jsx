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
    openAiDrawer,
    t,
  } = usePreferences();
  const navigate = useNavigate();
  const location = useLocation();

  const [openMenu, setOpenMenu] = useState('');
  const [quickQuery, setQuickQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  const navMenusRef = useRef(null);
  const searchRef = useRef(null);
  const closeTimerRef = useRef(null);
  const pinnedMenuRef = useRef('');
  const openedByRef = useRef({ menu: '', source: '', at: 0 });

  function clearCloseTimer() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function closeNavMenu() {
    clearCloseTimer();
    pinnedMenuRef.current = '';
    openedByRef.current = { menu: '', source: '', at: 0 };
    setOpenMenu('');
  }

  function handleMenuMouseEnter(menuId) {
    clearCloseTimer();
    if (openMenu !== menuId) {
      pinnedMenuRef.current = '';
      openedByRef.current = { menu: menuId, source: 'hover', at: Date.now() };
      setOpenMenu(menuId);
    }
  }

  function handleMenuMouseLeave(menuId) {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      if (pinnedMenuRef.current !== menuId) {
        setOpenMenu((prev) => (prev === menuId ? '' : prev));
      }
      closeTimerRef.current = null;
    }, 140);
  }

  function handleMenuTriggerClick(menuId) {
    clearCloseTimer();
    if (openMenu !== menuId) {
      pinnedMenuRef.current = menuId;
      openedByRef.current = { menu: menuId, source: 'click', at: Date.now() };
      setOpenMenu(menuId);
      return;
    }
    const justHovered =
      openedByRef.current.menu === menuId &&
      openedByRef.current.source === 'hover' &&
      Date.now() - openedByRef.current.at < 350;
    if (justHovered && pinnedMenuRef.current !== menuId) {
      pinnedMenuRef.current = menuId;
      openedByRef.current = { menu: menuId, source: 'click', at: Date.now() };
      return;
    }
    closeNavMenu();
  }

  useEffect(() => {
    return () => {
      clearCloseTimer();
    };
  }, []);

  useEffect(() => {
    closeNavMenu();
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!openMenu && !searchOpen) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (openMenu && navMenusRef.current && !navMenusRef.current.contains(event.target)) {
        closeNavMenu();
      }
      if (searchOpen && searchRef.current && !searchRef.current.contains(event.target)) {
        setSearchOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        closeNavMenu();
        setSearchOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu, searchOpen]);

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
    closeNavMenu();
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
          <div className="mw-personal-bar" aria-label={t('personalTools')} ref={navMenusRef}>
            {authLoading ? (
              <span className="mw-user-muted">{t('checkingSession')}</span>
            ) : user ? (
              <>
                {user.role === 'admin' && (
                  <div
                    className="mw-nav-menu"
                    onMouseEnter={() => handleMenuMouseEnter('admin')}
                    onMouseLeave={() => handleMenuMouseLeave('admin')}
                  >
                    <button
                      type="button"
                      className={
                        openMenu === 'admin'
                          ? 'mw-button mw-button-active mw-nav-menu-trigger'
                          : 'mw-button mw-nav-menu-trigger'
                      }
                      aria-expanded={openMenu === 'admin'}
                      aria-haspopup="menu"
                      onClick={() => handleMenuTriggerClick('admin')}
                    >
                      <span>{t('adminMenu')}</span>
                      {pendingCount > 0 && <span className="mw-nav-badge">{pendingCount}</span>}
                      <span className="mw-nav-caret" aria-hidden="true">
                        &#9662;
                      </span>
                    </button>

                    {openMenu === 'admin' && (
                      <div className="mw-nav-dropdown" role="menu" aria-label={t('adminMenu')}>
                        <Link
                          to="/admin/review"
                          role="menuitem"
                          className="mw-nav-dropdown-item"
                          onClick={closeNavMenu}
                        >
                          <span>
                            {t('reviewQueue')} ({pendingCount})
                          </span>
                        </Link>
                        <Link
                          to="/admin/users"
                          role="menuitem"
                          className="mw-nav-dropdown-item"
                          onClick={closeNavMenu}
                        >
                          {t('manageUsers')}
                        </Link>
                        <Link
                          to="/admin/genres"
                          role="menuitem"
                          className="mw-nav-dropdown-item"
                          onClick={closeNavMenu}
                        >
                          {t('manageGenres')}
                        </Link>
                      </div>
                    )}
                  </div>
                )}

                <div
                  className="mw-nav-menu"
                  onMouseEnter={() => handleMenuMouseEnter('user')}
                  onMouseLeave={() => handleMenuMouseLeave('user')}
                >
                  <button
                    type="button"
                    className={
                      openMenu === 'user'
                        ? 'mw-button mw-button-active mw-nav-menu-trigger'
                        : 'mw-button mw-nav-menu-trigger'
                    }
                    aria-expanded={openMenu === 'user'}
                    aria-haspopup="menu"
                    onClick={() => handleMenuTriggerClick('user')}
                  >
                    <span className="mw-user-identity">{user.username}</span>
                    {unreadNotifications > 0 && (
                      <span className="mw-nav-badge">{unreadNotifications}</span>
                    )}
                    <span className="mw-nav-caret" aria-hidden="true">
                      &#9662;
                    </span>
                  </button>

                  {openMenu === 'user' && (
                    <div className="mw-nav-dropdown" role="menu" aria-label={user.username}>
                      <Link
                        to={`/users/${encodeURIComponent(user.username)}`}
                        role="menuitem"
                        className="mw-nav-dropdown-item mw-nav-dropdown-profile"
                        onClick={closeNavMenu}
                      >
                        <span>
                          {t('myProfile')}: <strong>{user.username}</strong> ({user.role})
                        </span>
                      </Link>
                      <Link
                        to="/games/new"
                        role="menuitem"
                        className="mw-nav-dropdown-item"
                        onClick={closeNavMenu}
                      >
                        {t('createArticle')}
                      </Link>
                      <Link
                        to="/notifications"
                        role="menuitem"
                        className="mw-nav-dropdown-item"
                        onClick={closeNavMenu}
                      >
                        <span>
                          {t('notifications')} ({unreadNotifications})
                        </span>
                      </Link>
                      <Link
                        to={`/users/${encodeURIComponent(user.username)}?tab=bookmarks`}
                        role="menuitem"
                        className="mw-nav-dropdown-item"
                        onClick={closeNavMenu}
                      >
                        {t('bookmarksTab')}
                      </Link>
                      <Link
                        to="/teams"
                        role="menuitem"
                        className="mw-nav-dropdown-item"
                        onClick={closeNavMenu}
                      >
                        {t('editorialTeams')}
                      </Link>
                      <Link
                        to="/community"
                        role="menuitem"
                        className="mw-nav-dropdown-item"
                        onClick={closeNavMenu}
                      >
                        {t('communityPortal')}
                      </Link>
                      <div className="mw-nav-dropdown-divider" role="separator" />
                      <button
                        type="button"
                        role="menuitem"
                        className="mw-nav-dropdown-item mw-nav-dropdown-danger"
                        onClick={handleLogout}
                      >
                        {t('logOut')}
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div
                className="mw-nav-menu"
                onMouseEnter={() => handleMenuMouseEnter('account')}
                onMouseLeave={() => handleMenuMouseLeave('account')}
              >
                <button
                  type="button"
                  className={
                    openMenu === 'account'
                      ? 'mw-button mw-button-active mw-nav-menu-trigger'
                      : 'mw-button mw-nav-menu-trigger'
                  }
                  aria-expanded={openMenu === 'account'}
                  aria-haspopup="menu"
                  onClick={() => handleMenuTriggerClick('account')}
                >
                  <span>{t('accountMenu')}</span>
                  <span className="mw-nav-caret" aria-hidden="true">
                    &#9662;
                  </span>
                </button>

                {openMenu === 'account' && (
                  <div className="mw-nav-dropdown" role="menu" aria-label={t('accountMenu')}>
                    <Link
                      to="/login"
                      role="menuitem"
                      className="mw-nav-dropdown-item"
                      onClick={closeNavMenu}
                    >
                      {t('logIn')}
                    </Link>
                    <Link
                      to="/register"
                      role="menuitem"
                      className="mw-nav-dropdown-item"
                      onClick={closeNavMenu}
                    >
                      {t('createAccount')}
                    </Link>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              className="mw-button mw-nav-menu-trigger mw-nav-ai-btn"
              onClick={() => {
                closeNavMenu();
                openAiDrawer();
              }}
              aria-label={t('askGameVault')}
              aria-haspopup="dialog"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
                className="mw-nav-ai-icon"
              >
                <path
                  d="M8.5 2.5L10.1 6.9L14.5 8.5L10.1 10.1L8.5 14.5L6.9 10.1L2.5 8.5L6.9 6.9L8.5 2.5Z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M15.2 12.2L16 14.4L18.2 15.2L16 16L15.2 18.2L14.4 16L12.2 15.2L14.4 14.4L15.2 12.2Z"
                  fill="currentColor"
                />
              </svg>
              <span>{t('askGameVault')}</span>
            </button>

            <div
              className="mw-nav-menu mw-appearance-wrap"
              onMouseEnter={() => handleMenuMouseEnter('appearance')}
              onMouseLeave={() => handleMenuMouseLeave('appearance')}
            >
              <button
                type="button"
                className={
                  openMenu === 'appearance'
                    ? 'mw-button mw-button-active mw-nav-menu-trigger mw-appearance-toggle'
                    : 'mw-button mw-nav-menu-trigger mw-appearance-toggle'
                }
                aria-expanded={openMenu === 'appearance'}
                aria-haspopup="true"
                onClick={() => handleMenuTriggerClick('appearance')}
              >
                <span>{t('appearance')}</span>
                <span className="mw-nav-caret" aria-hidden="true">
                  &#9662;
                </span>
              </button>

              {openMenu === 'appearance' && (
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
