import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DiffViewer from '../components/DiffViewer.jsx';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';

function AdminShell({ games, genres, title, children }) {
  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main className="mw-sheet">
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

function AdminAccessGate({ games, genres, title, authLoading, user, children }) {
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

export function AdminGenresPage({ games, genres, onArticlesChanged }) {
  const { user, authLoading } = useAuth();
  const [genreList, setGenreList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');

  async function loadGenres() {
    setLoading(true);
    try {
      const data = await apiFetch('/genres');
      setGenreList(data);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!authLoading && user?.role === 'admin') {
      loadGenres();
    }
  }, [authLoading, user?.role]);

  async function handleCreate(event) {
    event.preventDefault();
    if (!newName.trim()) {
      setError('Genre name is required.');
      return;
    }
    setError('');
    setBusyKey('create');
    try {
      await apiFetch('/genres', {
        method: 'POST',
        body: JSON.stringify({ name: newName.trim(), description: newDescription.trim() }),
      });
      setNewName('');
      setNewDescription('');
      await loadGenres();
      await onArticlesChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  function startEdit(genre) {
    setEditingId(genre._id);
    setEditName(genre.name);
    setEditDescription(genre.description || '');
    setError('');
  }

  async function handleSaveEdit(id) {
    if (!editName.trim()) {
      setError('Genre name is required.');
      return;
    }
    setError('');
    setBusyKey(id);
    try {
      await apiFetch(`/genres/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name: editName.trim(), description: editDescription.trim() }),
      });
      setEditingId(null);
      await loadGenres();
      await onArticlesChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleDelete(id) {
    setError('');
    setBusyKey(id);
    try {
      await apiFetch(`/genres/${id}`, { method: 'DELETE' });
      await loadGenres();
      await onArticlesChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  return (
    <AdminAccessGate
      games={games}
      genres={genres}
      title="Genre management"
      authLoading={authLoading}
      user={user}
    >
      {error && (
        <div className="mw-message-box mw-error-box" role="alert">
          {error}
        </div>
      )}

      <form className="mw-inline-form" onSubmit={handleCreate}>
        <div className="mw-control-group">
          <label htmlFor="new-genre-name">Genre name</label>
          <input
            id="new-genre-name"
            type="text"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="e.g. Immersive Sim"
          />
        </div>
        <div className="mw-control-group">
          <label htmlFor="new-genre-desc">Description</label>
          <input
            id="new-genre-desc"
            type="text"
            value={newDescription}
            onChange={(event) => setNewDescription(event.target.value)}
            placeholder="Short taxonomy description"
          />
        </div>
        <button
          type="submit"
          className="mw-button mw-button-primary"
          disabled={Boolean(busyKey)}
        >
          {busyKey === 'create' ? 'Adding...' : 'Add genre'}
        </button>
      </form>

      {loading ? (
        <div className="mw-empty-state">Loading genres...</div>
      ) : (
        <div className="mw-table-wrap">
          <table className="mw-directory-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Slug</th>
                <th>Description</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {genreList.map((genre) => (
                <tr key={genre._id}>
                  <td>
                    {editingId === genre._id ? (
                      <input
                        type="text"
                        className="mw-table-input"
                        value={editName}
                        onChange={(event) => setEditName(event.target.value)}
                      />
                    ) : (
                      genre.name
                    )}
                  </td>
                  <td>
                    <code>{genre.slug}</code>
                  </td>
                  <td>
                    {editingId === genre._id ? (
                      <input
                        type="text"
                        className="mw-table-input"
                        value={editDescription}
                        onChange={(event) => setEditDescription(event.target.value)}
                      />
                    ) : (
                      genre.description
                    )}
                  </td>
                  <td>
                    <div className="mw-inline-actions">
                      {editingId === genre._id ? (
                        <>
                          <button
                            type="button"
                            className="mw-button mw-button-primary"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleSaveEdit(genre._id)}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="mw-button"
                            disabled={Boolean(busyKey)}
                            onClick={() => setEditingId(null)}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="mw-button"
                            disabled={Boolean(busyKey)}
                            onClick={() => startEdit(genre)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="mw-button"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleDelete(genre._id)}
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminAccessGate>
  );
}

export function AdminReviewPage({ games, genres, onArticlesChanged }) {
  const { user, authLoading, setPendingCount } = useAuth();
  const [pending, setPending] = useState([]);
  const [expandedIds, setExpandedIds] = useState({});
  const [reasons, setReasons] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  async function loadPending() {
    setLoading(true);
    try {
      const data = await apiFetch('/revisions/pending');
      const activeIds = new Set(data.map((item) => item._id));

      setPending(data);
      setPendingCount(data.length);
      setExpandedIds((prev) => {
        const next = {};
        for (const id of Object.keys(prev)) {
          if (activeIds.has(id) && prev[id]) {
            next[id] = true;
          }
        }
        if (Object.keys(next).length === 0 && data.length > 0) {
          next[data[0]._id] = true;
        }
        return next;
      });
      setReasons((prev) => {
        const next = {};
        for (const id of Object.keys(prev)) {
          if (activeIds.has(id)) {
            next[id] = prev[id];
          }
        }
        return next;
      });
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!authLoading && user?.role === 'admin') {
      loadPending();
    }
  }, [authLoading, user?.role]);

  function toggleExpanded(id) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleApprove(revisionId) {
    setError('');
    setBusyId(revisionId);
    try {
      await apiFetch(`/revisions/${revisionId}/approve`, { method: 'POST' });
      await loadPending();
      await onArticlesChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  }

  async function handleReject(revisionId) {
    const rejectReason = (reasons[revisionId] || '').trim();
    if (!rejectReason) {
      setError('Enter a rejection reason before rejecting an edit.');
      return;
    }
    setError('');
    setBusyId(revisionId);
    try {
      await apiFetch(`/revisions/${revisionId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejectReason }),
      });
      await loadPending();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  }

  return (
    <AdminAccessGate
      games={games}
      genres={genres}
      title="Pending edit review queue"
      authLoading={authLoading}
      user={user}
    >
      {error && (
        <div className="mw-message-box mw-error-box" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mw-empty-state">Loading pending revisions...</div>
      ) : !error && pending.length === 0 ? (
        <div className="mw-empty-state">No pending edits awaiting review</div>
      ) : (
        <div className="mw-review-list">
          {pending.map((rev) => {
            const isExpanded = Boolean(expandedIds[rev._id]);
            const liveGame = games.find((entry) => entry._id === rev.article?._id);
            const oldSnapshot = liveGame?.genre
              ? { ...rev.article, genre: liveGame.genre }
              : rev.article;

            return (
              <article key={rev._id} className="mw-review-card">
                <div className="mw-review-header">
                  <div>
                    <h2>
                      <Link to={`/games/${rev.article?.slug}`}>{rev.article?.title}</Link>
                    </h2>
                    <p className="mw-entry-meta">
                      Submitted by <strong>{rev.editor?.username}</strong> &middot; Summary:{' '}
                      <em>{rev.editSummary}</em>
                    </p>
                  </div>
                  <button
                    type="button"
                    className="mw-button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpanded(rev._id)}
                  >
                    {isExpanded ? 'Hide diff' : 'Inspect diff'}
                  </button>
                </div>

                {isExpanded && (
                  <DiffViewer
                    oldSnapshot={oldSnapshot}
                    newSnapshot={rev}
                    oldLabel={`Live v${rev.article?.version}`}
                    newLabel={`Proposed #${rev.revisionNumber}`}
                  />
                )}

                <div className="mw-review-actions">
                  <button
                    type="button"
                    className="mw-button mw-button-primary"
                    disabled={Boolean(busyId)}
                    onClick={() => handleApprove(rev._id)}
                  >
                    {busyId === rev._id ? 'Processing...' : 'Approve and publish'}
                  </button>
                  <input
                    type="text"
                    maxLength={300}
                    className="mw-reject-input"
                    value={reasons[rev._id] || ''}
                    onChange={(event) =>
                      setReasons((prev) => ({ ...prev, [rev._id]: event.target.value }))
                    }
                    placeholder="Reason if rejecting..."
                  />
                  <button
                    type="button"
                    className="mw-button"
                    disabled={Boolean(busyId)}
                    onClick={() => handleReject(rev._id)}
                  >
                    {busyId === rev._id ? 'Processing...' : 'Reject with reason'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </AdminAccessGate>
  );
}
