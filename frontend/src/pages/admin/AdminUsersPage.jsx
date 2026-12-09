import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { apiFetch } from '../../lib/api.js';
import { AdminAccessGate } from './AdminAccessGate.jsx';
import AdminArchivedTab from './AdminArchivedTab.jsx';
import AdminArticlesTab from './AdminArticlesTab.jsx';
import AdminNewsTab from './AdminNewsTab.jsx';
import AdminTeamsTab from './AdminTeamsTab.jsx';

export default function AdminUsersPage({ games, genres, onArticlesChanged }) {
  const { user, authLoading } = useAuth();
  const { t } = usePreferences();
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadUsers() {
    setLoadingUsers(true);
    try {
      const data = await apiFetch('/users');
      setUsers(Array.isArray(data) ? data : []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingUsers(false);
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
    }
  }, [authLoading, user?.role, activeTab]);

  function handleSelectTab(nextTab) {
    setActiveTab(nextTab);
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

  async function handleVerifyUser(targetUser) {
    setError('');
    setNotice('');
    setBusyKey(`verify-${targetUser._id}`);
    try {
      const res = await apiFetch(`/users/${targetUser._id}/verify`, {
        method: 'PATCH',
      });
      setUsers((prev) =>
        prev.map((entry) => (entry._id === targetUser._id ? { ...entry, ...res.user } : entry))
      );
      setNotice(`Verified email for ${targetUser.username}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleUnlockUser(targetUser) {
    setError('');
    setNotice('');
    setBusyKey(`unlock-${targetUser._id}`);
    try {
      const res = await apiFetch(`/users/${targetUser._id}/unlock`, {
        method: 'PATCH',
      });
      setUsers((prev) =>
        prev.map((entry) =>
          entry._id === targetUser._id
            ? { ...entry, ...res.user, isLocked: false, lockUntil: null }
            : entry
        )
      );
      setNotice(`Unlocked account for ${targetUser.username}.`);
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
          aria-selected={activeTab === 'articles'}
          className={activeTab === 'articles' ? 'mw-button mw-button-active' : 'mw-button'}
          onClick={() => handleSelectTab('articles')}
        >
          Articles
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'teams'}
          className={activeTab === 'teams' ? 'mw-button mw-button-active' : 'mw-button'}
          onClick={() => handleSelectTab('teams')}
        >
          Teams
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
                  const isLocked = Boolean(
                    u.isLocked || (u.lockUntil && new Date(u.lockUntil).getTime() > Date.now())
                  );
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
                      <td>
                        <div className="mw-status-cell">
                          <span>{u.status}</span>
                          {isLocked && (
                            <span className="mw-status-badge mw-status-rejected">Locked</span>
                          )}
                        </div>
                      </td>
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
                          {!u.isVerified && (
                            <button
                              type="button"
                              className="mw-button mw-button-primary"
                              disabled={Boolean(busyKey)}
                              onClick={() => handleVerifyUser(u)}
                            >
                              {busyKey === `verify-${u._id}` ? 'Verifying...' : 'Verify'}
                            </button>
                          )}
                          {isLocked && (
                            <button
                              type="button"
                              className="mw-button"
                              disabled={Boolean(busyKey)}
                              onClick={() => handleUnlockUser(u)}
                            >
                              {busyKey === `unlock-${u._id}` ? 'Unlocking...' : 'Unlock'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : activeTab === 'articles' ? (
        <AdminArticlesTab
          onArticlesChanged={onArticlesChanged}
          setError={setError}
          setNotice={setNotice}
        />
      ) : activeTab === 'teams' ? (
        <AdminTeamsTab
          users={users}
          onUsersLoaded={setUsers}
          setError={setError}
          setNotice={setNotice}
        />
      ) : activeTab === 'archived' ? (
        <AdminArchivedTab
          onArticlesChanged={onArticlesChanged}
          setError={setError}
          setNotice={setNotice}
        />
      ) : (
        <AdminNewsTab games={games} setError={setError} setNotice={setNotice} />
      )}
    </AdminAccessGate>
  );
}
