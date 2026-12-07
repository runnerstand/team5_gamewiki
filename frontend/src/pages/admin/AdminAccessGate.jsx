import { Link } from 'react-router-dom';
import WikiSidebar from '../../components/WikiSidebar.jsx';

function AdminShell({ games, genres, title, children }) {
  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Special page</span>
          <Link to="/" className="mw-tab-link">
            Main Page
          </Link>
        </div>
        {title && (
          <>
            <h1 className="mw-article-title">{title}</h1>
            <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>
          </>
        )}
        {children}
      </main>
    </div>
  );
}

export function AdminAccessGate({ games, genres, title, authLoading, user, children }) {
  if (authLoading) {
    return (
      <AdminShell games={games} genres={genres}>
        <div className="mw-empty-state">Checking session...</div>
      </AdminShell>
    );
  }
  if (user?.role !== 'admin') {
    return (
      <AdminShell games={games} genres={genres} title={title}>
        <div className="mw-message-box mw-error-box" role="alert">
          <strong>403 Forbidden:</strong> Administrator privileges are required to view this page.
        </div>
      </AdminShell>
    );
  }
  return (
    <AdminShell games={games} genres={genres} title={title}>
      {children}
    </AdminShell>
  );
}
