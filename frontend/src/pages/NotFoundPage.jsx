import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';

export default function NotFoundPage({ games, genres }) {
  const { t } = usePreferences();

  useEffect(() => {
    document.title = `${t('pageNotFound')} - GameVault`;
  }, [t]);

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Special page</span>
          <Link to="/" className="mw-tab-link">
            {t('mainPage')}
          </Link>
        </div>
        <h1 className="mw-article-title">{t('pageNotFound')}</h1>
        <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>
        <div className="mw-not-found-box">
          <p>The requested GameVault page does not exist.</p>
          <p>
            <Link to="/">{t('returnMainPage')}</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
