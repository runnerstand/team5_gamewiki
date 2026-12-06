import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';

export default function WikiSidebar({
  games = [],
  genres = [],
  activeGenre = 'all',
  featuredSlug = 'elden-ring',
  backlinks = [],
  view = 'index',
  tocHeadings = [],
  articleSlug = '',
}) {
  const { user, pendingCount, unreadNotifications } = useAuth();
  const { language, setLanguage, openAiDrawer, sidebarOpen, setSidebarOpen, t } = usePreferences();
  const location = useLocation();
  const [activeHeadingId, setActiveHeadingId] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      setSidebarOpen(false);
    }
  }, [location.pathname, location.search, setSidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape' && typeof window !== 'undefined' && window.innerWidth <= 768) {
        setSidebarOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sidebarOpen, setSidebarOpen]);

  useEffect(() => {
    setActiveHeadingId('');
    if (!Array.isArray(tocHeadings) || tocHeadings.length === 0) {
      return undefined;
    }
    if (typeof IntersectionObserver === 'undefined') {
      return undefined;
    }

    const elements = tocHeadings
      .map((item) => document.getElementById(item.id))
      .filter(Boolean);

    if (elements.length === 0) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const passed = elements.filter((el) => el.getBoundingClientRect().top <= 140);
        if (passed.length > 0) {
          setActiveHeadingId(passed[passed.length - 1].id);
          return;
        }
        const visible = entries.find((entry) => entry.isIntersecting);
        setActiveHeadingId(visible ? visible.target.id : '');
      },
      {
        rootMargin: '0px 0px -70% 0px',
        threshold: [0, 1],
      }
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, [tocHeadings]);

  const hasBacklinks = Array.isArray(backlinks) && backlinks.length > 0;

  return (
    <>
      {sidebarOpen && (
        <div
          className="mw-sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        id="mw-site-sidebar"
        className={sidebarOpen ? 'mw-sidebar mw-sidebar-open' : 'mw-sidebar mw-sidebar-collapsed'}
        aria-label={t('siteNavigation')}
      >
        <div className="mw-sidebar-mobile-header">
          <span className="mw-sidebar-mobile-title">{t('navigation')}</span>
          <button
            type="button"
            className="mw-button"
            onClick={() => setSidebarOpen(false)}
            aria-label={t('closeMenu')}
          >
            {t('closeMenu')}
          </button>
        </div>
        {Array.isArray(tocHeadings) && tocHeadings.length > 0 && (
        <div className="mw-portal mw-portal-sticky">
          <h3 className="mw-portal-heading">{t('contents')}</h3>
          <ul className="mw-portal-list">
            <li>
              <a
                href="#top"
                className={
                  activeHeadingId === '' ? 'mw-sidebar-link mw-toc-active' : 'mw-sidebar-link'
                }
                onClick={() => setActiveHeadingId('')}
              >
                {t('top')}
              </a>
            </li>
            {tocHeadings.map((item) => (
              <li key={item.key} className={item.level === 3 ? 'mw-toc-subitem' : undefined}>
                <a
                  href={`#${item.id}`}
                  className={
                    activeHeadingId === item.id
                      ? 'mw-sidebar-link mw-toc-active'
                      : 'mw-sidebar-link'
                  }
                  onClick={() => setActiveHeadingId(item.id)}
                >
                  {item.heading}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mw-portal">
        <h3 className="mw-portal-heading">{t('navigation')}</h3>
        <ul className="mw-portal-list">
          <li>
            <Link to="/">{t('mainPage')}</Link>
          </li>
          <li>
            <Link to="/?view=timeline">{t('evolutionTimeline')}</Link>
          </li>
          <li>
            <Link to={`/games/${featuredSlug}`}>{t('featuredArticle')}</Link>
          </li>
          <li>
            <button type="button" className="mw-link-button" onClick={openAiDrawer}>
              {t('askGameVault')}
            </button>
          </li>
        </ul>
      </div>

      <div className="mw-portal">
        <h3 className="mw-portal-heading">{t('browseByGenre')}</h3>
        <ul className="mw-portal-list">
          <li>
            <Link
              to={view === 'timeline' ? '/?view=timeline' : '/?genre=all'}
              className={activeGenre === 'all' ? 'mw-sidebar-link active' : 'mw-sidebar-link'}
            >
              {t('allGenres')} ({games.length})
            </Link>
          </li>
          {genres.map((genre) => (
            <li key={genre}>
              <Link
                to={
                  view === 'timeline'
                    ? `/?genre=${encodeURIComponent(genre)}&view=timeline`
                    : `/?genre=${encodeURIComponent(genre)}`
                }
                className={activeGenre === genre ? 'mw-sidebar-link active' : 'mw-sidebar-link'}
              >
                {genre}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="mw-portal">
        <h3 className="mw-portal-heading">{t('community')}</h3>
        <ul className="mw-portal-list">
          <li>
            <Link to="/community">{t('communityPortal')}</Link>
          </li>
          <li>
            <Link to="/teams">{t('editorialTeams')}</Link>
          </li>
          {user ? (
            <>
              <li>
                <Link to="/games/new">{t('createArticle')}</Link>
              </li>
              <li>
                <Link to="/notifications">
                  {t('notifications')} ({unreadNotifications})
                </Link>
              </li>
              {user.role === 'admin' && (
                <>
                  <li>
                    <Link to="/admin/review">
                      {t('reviewQueue')} ({pendingCount})
                    </Link>
                  </li>
                  <li>
                    <Link to="/admin/genres">{t('manageGenres')}</Link>
                  </li>
                  <li>
                    <Link to="/admin/users">{t('manageUsers')}</Link>
                  </li>
                </>
              )}
            </>
          ) : (
            <>
              <li>
                <Link to="/register">{t('createAccount')}</Link>
              </li>
              <li>
                <Link to="/login">{t('logIn')}</Link>
              </li>
            </>
          )}
        </ul>
      </div>

      <div className="mw-portal">
        <h3 className="mw-portal-heading">{t('tools')}</h3>
        <ul className="mw-portal-list">
          {hasBacklinks && (
            <li>
              <span className="mw-tools-subheading">{t('whatLinksHere')}</span>
              <ul className="mw-portal-sublist">
                {backlinks.map((source) => (
                  <li key={source.slug}>
                    <Link to={`/games/${source.slug}`}>{source.title}</Link>
                  </li>
                ))}
              </ul>
            </li>
          )}
          {articleSlug && (
            <li>
              <Link to={`/games/${articleSlug}/history`}>{t('viewHistory')}</Link>
            </li>
          )}
          <li>
            <button type="button" className="mw-link-button" onClick={() => window.print()}>
              {t('printArticle')}
            </button>
          </li>
        </ul>
      </div>

      <div className="mw-portal">
        <h3 className="mw-portal-heading">{t('languages')}</h3>
        <ul className="mw-portal-list mw-lang-list">
          <li>
            <button
              type="button"
              className={language === 'en' ? 'mw-lang-btn active' : 'mw-lang-btn'}
              aria-pressed={language === 'en'}
              onClick={() => setLanguage('en')}
            >
              English
            </button>
          </li>
          <li>
            <button
              type="button"
              className={language === 'vi' ? 'mw-lang-btn active' : 'mw-lang-btn'}
              aria-pressed={language === 'vi'}
              onClick={() => setLanguage('vi')}
            >
              Tiếng Việt
            </button>
          </li>
        </ul>
      </div>
      </aside>
    </>
  );
}
