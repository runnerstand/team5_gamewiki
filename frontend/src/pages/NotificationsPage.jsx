import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';

const NOTIFICATION_BADGES = {
  revision_approved: { label: 'Approved', className: 'mw-status-badge mw-status-approved' },
  revision_rejected: { label: 'Rejected', className: 'mw-status-badge mw-status-rejected' },
  account_status: { label: 'Account', className: 'mw-status-badge mw-status-account' },
  team_review_requested: { label: 'Team review', className: 'mw-status-badge mw-status-pending' },
  team_forwarded: { label: 'Forwarded', className: 'mw-status-badge mw-status-account' },
  team_membership: { label: 'Team', className: 'mw-status-badge mw-status-account' },
};

function formatTimestamp(iso) {
  return new Date(iso).toLocaleString();
}

export default function NotificationsPage({ games, genres }) {
  const { user, authLoading, unreadNotifications, setUnreadNotifications } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch('/notifications');
      setNotifications(data.notifications || []);
      setUnreadNotifications(data.unreadCount || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [setUnreadNotifications]);

  useEffect(() => {
    document.title = 'Notifications - GameVault';
  }, []);

  useEffect(() => {
    if (authLoading || !user?._id) {
      return;
    }
    loadNotifications();
  }, [authLoading, user?._id, loadNotifications]);

  async function handleMarkAllRead() {
    setError('');
    setBusyKey('all');
    try {
      const data = await apiFetch('/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
      setUnreadNotifications(data?.unreadCount ?? 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleMarkRead(id) {
    setError('');
    setBusyKey(id);
    try {
      const data = await apiFetch(`/notifications/${id}/read`, { method: 'POST' });
      setNotifications((prev) =>
        prev.map((item) =>
          item._id === id ? data.notification || { ...item, read: true } : item
        )
      );
      setUnreadNotifications(data?.unreadCount ?? 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  if (authLoading) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-empty-state">Checking session...</div>
        </main>
      </div>
    );
  }

  if (!user) {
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
          <h1 className="mw-article-title">Notifications</h1>
          <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>
          <div className="mw-message-box mw-warning-box">
            <p>You must be logged in to view your notifications.</p>
            <p>
              <Link to="/login">Log in</Link> or <Link to="/register">create an account</Link> to
              continue.
            </p>
          </div>
        </main>
      </div>
    );
  }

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

        <h1 className="mw-article-title">Notifications</h1>
        <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>

        {error && (
          <div className="mw-message-box mw-error-box" role="alert">
            {error}
          </div>
        )}

        <div className="mw-notif-toolbar">
          <span>
            <strong>{unreadNotifications}</strong> unread{' '}
            {unreadNotifications === 1 ? 'notification' : 'notifications'}
          </span>
          <button
            type="button"
            className="mw-button"
            disabled={unreadNotifications === 0 || Boolean(busyKey)}
            onClick={handleMarkAllRead}
          >
            {busyKey === 'all' ? 'Marking read...' : 'Mark all read'}
          </button>
        </div>

        {loading ? (
          <div className="mw-empty-state">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <div className="mw-empty-state">You have no notifications yet.</div>
        ) : (
          <ul className="mw-notif-list">
            {notifications.map((item) => {
              const badge = NOTIFICATION_BADGES[item.type] || {
                label: 'Account',
                className: 'mw-status-badge mw-status-account',
              };

              return (
                <li
                  key={item._id}
                  className={item.read ? 'mw-notif-item' : 'mw-notif-item mw-notif-unread'}
                >
                  <div className="mw-notif-body">
                    <div className="mw-notif-meta">
                      <span className={badge.className}>{badge.label}</span>
                      <span>{formatTimestamp(item.createdAt)}</span>
                    </div>
                    <p className="mw-notif-message">{item.message}</p>
                    {item.articleSlug && (
                      <div className="mw-notif-links">
                        <Link to={`/games/${item.articleSlug}`}>
                          {item.articleTitle || item.articleSlug}
                        </Link>
                        <Link to={`/games/${item.articleSlug}/history`}>View history</Link>
                      </div>
                    )}
                  </div>
                  {!item.read && (
                    <button
                      type="button"
                      className="mw-button"
                      disabled={Boolean(busyKey)}
                      onClick={() => handleMarkRead(item._id)}
                    >
                      {busyKey === item._id ? 'Marking...' : 'Mark read'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
