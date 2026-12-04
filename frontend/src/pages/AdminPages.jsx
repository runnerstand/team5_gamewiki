import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DiffViewer from '../components/DiffViewer.jsx';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch } from '../lib/api.js';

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
    document.title = 'Manage genres - GameVault';
  }, []);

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
    document.title = 'Review queue - GameVault';
  }, []);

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
                      Submitted by{' '}
                      {rev.editor?.username ? (
                        <Link to={`/users/${encodeURIComponent(rev.editor.username)}`}>
                          <strong>{rev.editor.username}</strong>
                        </Link>
                      ) : (
                        <strong>unknown</strong>
                      )}{' '}
                      &middot; Summary: <em>{rev.editSummary}</em>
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

const NEWS_CATEGORY_KEY = {
  release: 'newsCategoryRelease',
  update: 'newsCategoryUpdate',
  milestone: 'newsCategoryMilestone',
  industry: 'newsCategoryIndustry',
};

export function AdminUsersPage({ games, genres, onArticlesChanged }) {
  const { user, authLoading } = useAuth();
  const { t } = usePreferences();
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [archivedGames, setArchivedGames] = useState([]);
  const [newsItems, setNewsItems] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadingArchived, setLoadingArchived] = useState(false);
  const [loadingNews, setLoadingNews] = useState(false);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsCategory, setNewsCategory] = useState('release');
  const [newsRelatedGame, setNewsRelatedGame] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadUsers() {
    setLoadingUsers(true);
    try {
      const data = await apiFetch('/users');
      setUsers(data);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingUsers(false);
    }
  }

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

  async function loadNews() {
    setLoadingNews(true);
    try {
      const data = await apiFetch('/news');
      setNewsItems(Array.isArray(data) ? data : []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingNews(false);
    }
  }

  useEffect(() => {
    document.title = 'User administration - GameVault';
  }, []);

  useEffect(() => {
    if (authLoading || user?.role !== 'admin') {
      return;
    }
    if (activeTab === 'users') {
      loadUsers();
    } else if (activeTab === 'archived') {
      loadArchived();
    } else if (activeTab === 'news') {
      loadNews();
    }
  }, [authLoading, user?.role, activeTab]);

  function handleSelectTab(nextTab) {
    setActiveTab(nextTab);
    setConfirmDeleteSlug('');
    setError('');
    setNotice('');
  }

  async function handleToggleRole(targetUser) {
    const nextRole = targetUser.role === 'admin' ? 'user' : 'admin';
    setError('');
    setNotice('');
    setBusyKey(`role-${targetUser._id}`);
    try {
      const res = await apiFetch(`/users/${targetUser._id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      setUsers((prev) =>
        prev.map((entry) => (entry._id === targetUser._id ? { ...entry, ...res.user } : entry))
      );
      setNotice(`Updated ${targetUser.username} role to ${res.user.role}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleToggleStatus(targetUser) {
    const nextStatus = targetUser.status === 'suspended' ? 'active' : 'suspended';
    setError('');
    setNotice('');
    setBusyKey(`status-${targetUser._id}`);
    try {
      const res = await apiFetch(`/users/${targetUser._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setUsers((prev) =>
        prev.map((entry) => (entry._id === targetUser._id ? { ...entry, ...res.user } : entry))
      );
      setNotice(`Updated ${targetUser.username} status to ${res.user.status}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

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
      setNotice(`Permanently deleted article "${slug}".`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleCreateNews(event) {
    event.preventDefault();
    const title = newsTitle.trim();
    const summary = newsSummary.trim();
    if (!title || title.length > 160) {
      setError('News title must be between 1 and 160 characters.');
      return;
    }
    if (!summary || summary.length > 400) {
      setError('News summary must be between 1 and 400 characters.');
      return;
    }

    setError('');
    setNotice('');
    setBusyKey('create-news');
    try {
      const payload = {
        title,
        summary,
        category: newsCategory,
      };
      if (newsRelatedGame) {
        payload.relatedGame = newsRelatedGame;
      }
      await apiFetch('/news', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setNewsTitle('');
      setNewsSummary('');
      setNewsCategory('release');
      setNewsRelatedGame('');
      await loadNews();
      setNotice('Published news item.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleDeleteNews(id) {
    setError('');
    setNotice('');
    setBusyKey(`delete-news-${id}`);
    try {
      await apiFetch(`/news/${id}`, { method: 'DELETE' });
      await loadNews();
      setNotice('Deleted news item.');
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
      title="User and archive administration"
      authLoading={authLoading}
      user={user}
    >
      <div className="mw-admin-tabs" role="tablist" aria-label="Administration sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'users'}
          className={activeTab === 'users' ? 'mw-button mw-button-active' : 'mw-button'}
          onClick={() => handleSelectTab('users')}
        >
          Users
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'archived'}
          className={activeTab === 'archived' ? 'mw-button mw-button-active' : 'mw-button'}
          onClick={() => handleSelectTab('archived')}
        >
          Archived articles
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'news'}
          className={activeTab === 'news' ? 'mw-button mw-button-active' : 'mw-button'}
          onClick={() => handleSelectTab('news')}
        >
          {t('newsAdminTab')}
        </button>
      </div>

      {notice && (
        <div className="mw-message-box mw-notice-box" role="status">
          {notice}
        </div>
      )}

      {error && (
        <div className="mw-message-box mw-error-box" role="alert">
          {error}
        </div>
      )}

      {activeTab === 'users' ? (
        loadingUsers ? (
          <div className="mw-empty-state">Loading users...</div>
        ) : users.length === 0 ? (
          <div className="mw-empty-state">No users found.</div>
        ) : (
          <div className="mw-table-wrap">
            <table className="mw-directory-table">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Verified</th>
                  <th>Revisions</th>
                  <th>Last login</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u._id === user._id;
                  return (
                    <tr key={u._id}>
                      <td>
                        <Link
                          to={`/users/${encodeURIComponent(u.username)}`}
                          className="mw-article-link"
                        >
                          {u.username}
                        </Link>
                      </td>
                      <td>{u.email}</td>
                      <td>{u.role}</td>
                      <td>{u.status}</td>
                      <td>{u.isVerified ? 'Yes' : 'No'}</td>
                      <td>{u.revisionCount ?? 0}</td>
                      <td>
                        {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                      </td>
                      <td>
                        <div className="mw-inline-actions">
                          <button
                            type="button"
                            className="mw-button"
                            disabled={isSelf || Boolean(busyKey)}
                            onClick={() => handleToggleRole(u)}
                          >
                            {u.role === 'admin' ? 'Demote' : 'Promote'}
                          </button>
                          <button
                            type="button"
                            className={
                              u.status === 'suspended' ? 'mw-button' : 'mw-button mw-button-danger'
                            }
                            disabled={isSelf || Boolean(busyKey)}
                            onClick={() => handleToggleStatus(u)}
                          >
                            {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : activeTab === 'archived' ? (
        loadingArchived ? (
        <div className="mw-empty-state">Loading archived articles...</div>
      ) : archivedGames.length === 0 ? (
        <div className="mw-empty-state">No archived articles.</div>
      ) : (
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
      )
      ) : (
        <>
          <form className="mw-news-admin-form" onSubmit={handleCreateNews} noValidate>
            <div className="mw-form-grid">
              <div className="mw-form-field">
                <label htmlFor="admin-news-title">Headline</label>
                <input
                  id="admin-news-title"
                  type="text"
                  maxLength={160}
                  value={newsTitle}
                  onChange={(event) => setNewsTitle(event.target.value)}
                  placeholder="e.g. Celeste 6th anniversary update"
                  disabled={Boolean(busyKey)}
                />
              </div>
              <div className="mw-form-field">
                <label htmlFor="admin-news-category">Category</label>
                <select
                  id="admin-news-category"
                  value={newsCategory}
                  onChange={(event) => setNewsCategory(event.target.value)}
                  disabled={Boolean(busyKey)}
                >
                  <option value="release">{t('newsCategoryRelease')}</option>
                  <option value="update">{t('newsCategoryUpdate')}</option>
                  <option value="milestone">{t('newsCategoryMilestone')}</option>
                  <option value="industry">{t('newsCategoryIndustry')}</option>
                </select>
              </div>
              <div className="mw-form-field">
                <label htmlFor="admin-news-game">Related article (optional)</label>
                <select
                  id="admin-news-game"
                  value={newsRelatedGame}
                  onChange={(event) => setNewsRelatedGame(event.target.value)}
                  disabled={Boolean(busyKey)}
                >
                  <option value="">None</option>
                  {games.map((game) => (
                    <option key={game._id} value={game._id}>
                      {game.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mw-form-field">
              <label htmlFor="admin-news-summary">Summary</label>
              <textarea
                id="admin-news-summary"
                rows={2}
                maxLength={400}
                value={newsSummary}
                onChange={(event) => setNewsSummary(event.target.value)}
                placeholder="Concise summary for the Main Page In the news box"
                disabled={Boolean(busyKey)}
              />
            </div>
            <div className="mw-form-actions">
              <button
                type="submit"
                className="mw-button mw-button-primary"
                disabled={Boolean(busyKey)}
              >
                {busyKey === 'create-news' ? 'Publishing...' : 'Publish news item'}
              </button>
            </div>
          </form>

          {loadingNews ? (
            <div className="mw-empty-state">Loading news items...</div>
          ) : newsItems.length === 0 ? (
            <div className="mw-empty-state">{t('newsEmpty')}</div>
          ) : (
            <div className="mw-table-wrap">
              <table className="mw-directory-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Title</th>
                    <th>Related article</th>
                    <th>Author</th>
                    <th>Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {newsItems.map((item) => {
                    const catKey = NEWS_CATEGORY_KEY[item.category] || 'newsCategoryIndustry';
                    const rawDate = item.publishedAt || item.createdAt;
                    return (
                      <tr key={item._id}>
                        <td>
                          <span className={`mw-news-cat mw-news-cat-${item.category || 'industry'}`}>
                            {t(catKey)}
                          </span>
                        </td>
                        <td>
                          <strong>{item.title}</strong>
                          <div className="mw-entry-meta">{item.summary}</div>
                        </td>
                        <td>
                          {item.relatedGame?.slug ? (
                            <Link to={`/games/${item.relatedGame.slug}`} className="mw-article-link">
                              {item.relatedGame.title}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>{item.author?.username || '—'}</td>
                        <td>{rawDate ? new Date(rawDate).toLocaleDateString() : '—'}</td>
                        <td>
                          <button
                            type="button"
                            className="mw-button mw-button-danger"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleDeleteNews(item._id)}
                          >
                            {busyKey === `delete-news-${item._id}` ? 'Deleting...' : 'Delete'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </AdminAccessGate>
  );
}
