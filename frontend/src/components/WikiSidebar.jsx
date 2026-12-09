import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { usePreferences } from '../context/PreferencesContext.jsx';

function getDefaultOpenSections(isArticleView) {
  return {
    contents: true,
    navigation: true,
    genres: !isArticleView,
    community: true,
    tools: false,
  };
}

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
  const { language, setLanguage, sidebarOpen, setSidebarOpen, t } = usePreferences();
  const location = useLocation();
  const [activeHeadingId, setActiveHeadingId] = useState('');
  const isArticleView =
    Boolean(articleSlug) || /^\/games\/(?!new(?:\/|$))[^/]+\/?$/.test(location.pathname);
  const [openSections, setOpenSections] = useState(() => getDefaultOpenSections(isArticleView));

  useEffect(() => {
    setOpenSections(getDefaultOpenSections(isArticleView));
  }, [isArticleView]);

  function toggleSection(key) {
    setOpenSections((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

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
            <h3 className="mw-portal-heading-wrap">
              <button
                type="button"
                className="mw-portal-toggle"
                aria-expanded={openSections.contents}
                onClick={() => toggleSection('contents')}
              >
                <span>{t('contents')}</span>
                <span className="mw-portal-caret" aria-hidden="true">
                  {openSections.contents ? '\u25be' : '\u25b8'}
                </span>
              </button>
            </h3>
            {openSections.contents && (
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
            )}
          </div>
        )}

        <div className="mw-portal">
          <h3 className="mw-portal-heading-wrap">
            <button
              type="button"
              className="mw-portal-toggle"
              aria-expanded={openSections.navigation}
              onClick={() => toggleSection('navigation')}
            >
              <span>{t('navigation')}</span>
              <span className="mw-portal-caret" aria-hidden="true">
                {openSections.navigation ? '\u25be' : '\u25b8'}
              </span>
            </button>
          </h3>
          {openSections.navigation && (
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
            </ul>
          )}
        </div>

        <div className="mw-portal">
          <h3 className="mw-portal-heading-wrap">
            <button
              type="button"
              className="mw-portal-toggle"
              aria-expanded={openSections.genres}
              onClick={() => toggleSection('genres')}
            >
              <span>
                {t('browseByGenre')}
                {!openSections.genres ? ` (${genres.length})` : ''}
              </span>
              <span className="mw-portal-caret" aria-hidden="true">
                {openSections.genres ? '\u25be' : '\u25b8'}
              </span>
            </button>
          </h3>
          {openSections.genres && (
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
          )}
        </div>

        <div className="mw-portal">
          <h3 className="mw-portal-heading-wrap">
            <button
              type="button"
              className="mw-portal-toggle"
              aria-expanded={openSections.community}
              onClick={() => toggleSection('community')}
            >
              <span>{t('community')}</span>
              <span className="mw-portal-caret" aria-hidden="true">
                {openSections.community ? '\u25be' : '\u25b8'}
              </span>
            </button>
          </h3>
          {openSections.community && (
            <ul className="mw-portal-list">
              <li>
                <Link to="/community">{t('communityPortal')}</Link>
              </li>
              <li>
                <Link to="/teams">{t('editorialTeams')}</Link>
              </li>
            </ul>
          )}
        </div>

        <div className="mw-portal">
          <h3 className="mw-portal-heading-wrap">
            <button
              type="button"
              className="mw-portal-toggle"
              aria-expanded={openSections.tools}
              onClick={() => toggleSection('tools')}
            >
              <span>{t('tools')}</span>
              <span className="mw-portal-caret" aria-hidden="true">
                {openSections.tools ? '\u25be' : '\u25b8'}
              </span>
            </button>
          </h3>
          {openSections.tools && (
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
          )}
        </div>

        <div className="mw-portal">
          <h3 className="mw-portal-heading">{t('languages')}</h3>
          <div className="mw-lang-row" role="group" aria-label={t('languages')}>
            <button
              type="button"
              className={language === 'en' ? 'mw-lang-btn active' : 'mw-lang-btn'}
              aria-pressed={language === 'en'}
              onClick={() => setLanguage('en')}
            >
              English
            </button>
            <button
              type="button"
              className={language === 'vi' ? 'mw-lang-btn active' : 'mw-lang-btn'}
              aria-pressed={language === 'vi'}
              onClick={() => setLanguage('vi')}
            >
              Tiếng Việt
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
