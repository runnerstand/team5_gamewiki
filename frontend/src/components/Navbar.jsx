import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const THEME_STORAGE_KEY = 'gamevault-theme';

const THEME_NEXT = {
  light: 'dark',
  dark: 'light',
};

const THEME_LABEL = {
  light: 'Dark mode',
  dark: 'Light mode',
};

function getInitialTheme() {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'dark';
}

export default function Navbar({ games }) {
  const [theme, setTheme] = useState(getInitialTheme);
  const { user, authLoading, logout, pendingCount } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <header className="mw-header">
      <div className="mw-header-inner">
        <div className="mw-brand">
          <Link to="/" className="mw-wordmark">
            GameVault
          </Link>
          <span className="mw-tagline">The Free Video Game Encyclopedia</span>
        </div>

        <div className="mw-header-right">
          <div className="mw-personal-bar" aria-label="Personal tools">
            {authLoading ? (
              <span className="mw-user-muted">Checking session...</span>
            ) : user ? (
              <>
                <span className="mw-user-identity">
                  {user.username} ({user.role})
                </span>
                <span aria-hidden="true">&middot;</span>
                <Link to="/games/new">Create article</Link>
                {user.role === 'admin' && (
                  <>
                    <span aria-hidden="true">&middot;</span>
                    <Link to="/admin/review">Review queue ({pendingCount})</Link>
                    <span aria-hidden="true">&middot;</span>
                    <Link to="/admin/genres">Manage genres</Link>
                  </>
                )}
                <span aria-hidden="true">&middot;</span>
                <button type="button" className="mw-link-button" onClick={handleLogout}>
                  Log out
                </button>
              </>
            ) : (
              <>
                <span className="mw-user-muted">Not logged in</span>
                <span aria-hidden="true">&middot;</span>
                <Link to="/register">Create account</Link>
                <span aria-hidden="true">&middot;</span>
                <Link to="/login">Log in</Link>
              </>
            )}
            <button
              type="button"
              className="mw-button"
              onClick={() => setTheme(THEME_NEXT[theme])}
            >
              {THEME_LABEL[theme]}
            </button>
          </div>

          <nav className="mw-top-nav" aria-label="Encyclopedia navigation">
            <Link to="/">Main Page</Link>
            <Link to="/?genre=all">All Games</Link>
            {games.slice(0, 6).map((game) => (
              <Link key={game.slug} to={`/games/${game.slug}`}>
                {game.title}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
}
