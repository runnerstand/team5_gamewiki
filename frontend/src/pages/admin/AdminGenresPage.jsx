import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { apiFetch } from '../../lib/api.js';
import { AdminAccessGate } from './AdminAccessGate.jsx';

export default function AdminGenresPage({ games, genres, onArticlesChanged }) {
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
