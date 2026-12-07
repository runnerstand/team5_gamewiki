import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { apiFetch } from '../../lib/api.js';

export default function AdminArchivedTab({ onArticlesChanged, setError, setNotice }) {
  const { refreshPendingCount } = useAuth();
  const [archivedGames, setArchivedGames] = useState([]);
  const [loadingArchived, setLoadingArchived] = useState(true);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState('');
  const [busyKey, setBusyKey] = useState('');

  async function loadArchived() {
    setLoadingArchived(true);
    try {
      const data = await apiFetch('/games?includeArchived=true');
      setArchivedGames(data.filter((entry) => entry.archived === true));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingArchived(false);
    }
  }

  useEffect(() => {
    loadArchived();
  }, []);

  async function handleRestoreArticle(slug) {
    setError('');
    setNotice('');
    setConfirmDeleteSlug('');
    setBusyKey(`restore-${slug}`);
    try {
      await apiFetch(`/games/${slug}/restore`, { method: 'POST' });
      await loadArchived();
      await onArticlesChanged();
      setNotice(`Restored article "${slug}".`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handlePermanentDelete(slug) {
    setError('');
    setNotice('');
    setBusyKey(`delete-${slug}`);
    try {
      await apiFetch(`/games/${slug}/permanent`, { method: 'DELETE' });
      setConfirmDeleteSlug('');
      await loadArchived();
      await onArticlesChanged();
      await refreshPendingCount();
      setNotice(`Permanently deleted article "${slug}".`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  if (loadingArchived) {
    return <div className="mw-empty-state">Loading archived articles...</div>;
  }

  if (archivedGames.length === 0) {
    return <div className="mw-empty-state">No archived articles.</div>;
  }

  return (
    <div className="mw-table-wrap">
      <table className="mw-directory-table">
        <thead>
          <tr>
            <th>Article</th>
            <th>Genre</th>
            <th>Developer</th>
            <th>Release</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {archivedGames.map((g) => (
            <tr key={g.slug}>
              <td>
                <Link to={`/games/${g.slug}`} className="mw-article-link">
                  {g.title}
                </Link>
              </td>
              <td>{g.genre?.name || ''}</td>
              <td>{g.developer}</td>
              <td>{g.releaseYear}</td>
              <td>
                <div className="mw-inline-actions">
                  <button
                    type="button"
                    className="mw-button mw-button-primary"
                    disabled={Boolean(busyKey)}
                    onClick={() => handleRestoreArticle(g.slug)}
                  >
                    {busyKey === `restore-${g.slug}` ? 'Restoring...' : 'Restore'}
                  </button>
                  {confirmDeleteSlug === g.slug ? (
                    <>
                      <button
                        type="button"
                        className="mw-button mw-button-danger"
                        disabled={Boolean(busyKey)}
                        onClick={() => handlePermanentDelete(g.slug)}
                      >
                        {busyKey === `delete-${g.slug}` ? 'Deleting...' : 'Confirm delete'}
                      </button>
                      <button
                        type="button"
                        className="mw-button"
                        disabled={Boolean(busyKey)}
                        onClick={() => setConfirmDeleteSlug('')}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="mw-button mw-button-danger"
                      disabled={Boolean(busyKey)}
                      onClick={() => setConfirmDeleteSlug(g.slug)}
                    >
                      Permanently delete
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
