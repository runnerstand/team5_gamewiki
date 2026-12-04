import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';

const STATUS_BADGE_CLASS = {
  approved: 'mw-status-badge mw-status-approved',
  pending: 'mw-status-badge mw-status-pending',
  rejected: 'mw-status-badge mw-status-rejected',
};

function isValidOptionalHttpUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString();
}

function formatTimestamp(iso) {
  return new Date(iso).toLocaleString();
}

export default function UserProfilePage({ games, genres }) {
  const { username } = useParams();
  const { user, updateUser } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileNotice, setProfileNotice] = useState('');

  useEffect(() => {
    document.title = `${username} - GameVault`;
  }, [username]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setProfileError('');
    setProfileNotice('');
    setAvatarFailed(false);

    apiFetch(`/users/${encodeURIComponent(username)}`)
      .then((loaded) => {
        if (!active) return;
        setData(loaded);
        setBio(loaded.profile?.bio || '');
        setAvatarUrl(loaded.profile?.avatarUrl || '');
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setData(null);
        setError(err.message);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [username]);

  async function handleProfileSubmit(event) {
    event.preventDefault();
    const trimmedBio = bio.trim();
    const trimmedAvatarUrl = avatarUrl.trim();

    if (trimmedBio.length > 300) {
      setProfileError('Bio must be at most 300 characters.');
      return;
    }
    if (!isValidOptionalHttpUrl(trimmedAvatarUrl)) {
      setProfileError('Avatar URL must be a valid http:// or https:// URL.');
      return;
    }

    setProfileError('');
    setProfileNotice('');
    setSavingProfile(true);
    try {
      const res = await apiFetch('/users/me', {
        method: 'PUT',
        body: JSON.stringify({
          bio: trimmedBio,
          avatarUrl: trimmedAvatarUrl,
        }),
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                bio: res.user.bio || '',
                avatarUrl: res.user.avatarUrl || '',
              },
            }
          : prev
      );
      setBio(res.user.bio || '');
      setAvatarUrl(res.user.avatarUrl || '');
      setAvatarFailed(false);
      updateUser(res.user);
      setProfileNotice('Profile updated.');
    } catch (err) {
      setProfileError(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  if (loading) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-empty-state">Loading user profile...</div>
        </main>
      </div>
    );
  }

  if (error || !data?.profile) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-tabs">
            <span className="mw-tab active">User page</span>
            <Link to="/" className="mw-tab-link">
              Main Page
            </Link>
          </div>
          <h1 className="mw-article-title">User not found</h1>
          <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>
          <div className="mw-message-box mw-error-box" role="alert">
            <p>{error || 'The requested user profile does not exist.'}</p>
            <p>
              <Link to="/">Return to Main Page</Link>
            </p>
          </div>
        </main>
      </div>
    );
  }

  const { profile, stats, recentEdits } = data;
  const isOwnProfile =
    Boolean(user) && user.username.toLowerCase() === profile.username.toLowerCase();

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">User page</span>
          <Link to="/" className="mw-tab-link">
            Main Page
          </Link>
        </div>

        <h1 className="mw-article-title">User:{profile.username}</h1>
        <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>

        <section className="mw-profile-header" aria-label="Contributor profile">
          {profile.avatarUrl && !avatarFailed ? (
            <img
              src={profile.avatarUrl}
              alt={`${profile.username} avatar`}
              className="mw-profile-avatar"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <div className="mw-profile-avatar mw-profile-avatar-fallback" aria-hidden="true">
              {profile.username.slice(0, 1).toUpperCase()}
            </div>
          )}

          <div className="mw-profile-info">
            <div className="mw-profile-badges">
              <strong>{profile.username}</strong>
              <span className="mw-status-badge mw-status-account">{profile.role}</span>
              <span
                className={
                  profile.isVerified
                    ? 'mw-status-badge mw-status-approved'
                    : 'mw-status-badge mw-status-pending'
                }
              >
                {profile.isVerified ? 'Verified' : 'Unverified'}
              </span>
              {profile.createdAt && <span>Joined {formatDate(profile.createdAt)}</span>}
            </div>
            <p className="mw-profile-bio">
              {profile.bio ? profile.bio : 'No bio provided yet.'}
            </p>
          </div>
        </section>

        <section className="mw-profile-stats" aria-label="Contributor statistics">
          <div className="mw-stat-cell">
            <span className="mw-stat-value">{stats?.articleCount ?? 0}</span>
            <span className="mw-stat-label">Articles authored</span>
          </div>
          <div className="mw-stat-cell">
            <span className="mw-stat-value">{stats?.approvedRevisions ?? 0}</span>
            <span className="mw-stat-label">Approved edits</span>
          </div>
          <div className="mw-stat-cell">
            <span className="mw-stat-value">{stats?.pendingRevisions ?? 0}</span>
            <span className="mw-stat-label">Pending edits</span>
          </div>
          <div className="mw-stat-cell">
            <span className="mw-stat-value">{stats?.rejectedRevisions ?? 0}</span>
            <span className="mw-stat-label">Rejected edits</span>
          </div>
        </section>

        {isOwnProfile && (
          <section aria-labelledby="edit-profile-heading">
            <h2 id="edit-profile-heading" className="mw-section-heading">
              Edit profile
            </h2>
            <form className="mw-form" onSubmit={handleProfileSubmit} noValidate>
              {profileNotice && (
                <div className="mw-message-box mw-notice-box" role="status">
                  {profileNotice}
                </div>
              )}
              {profileError && (
                <div className="mw-message-box mw-error-box" role="alert">
                  {profileError}
                </div>
              )}

              <div className="mw-form-field">
                <label htmlFor="profile-bio">Bio (max 300 characters)</label>
                <textarea
                  id="profile-bio"
                  rows={3}
                  maxLength={300}
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                  placeholder="Tell other contributors about your editing interests"
                />
              </div>

              <div className="mw-form-field">
                <label htmlFor="profile-avatar-url">Avatar URL (optional http:// or https://)</label>
                <input
                  id="profile-avatar-url"
                  type="url"
                  value={avatarUrl}
                  onChange={(event) => setAvatarUrl(event.target.value)}
                  placeholder="https://example.com/avatar.png"
                />
              </div>

              <div className="mw-form-actions">
                <button
                  type="submit"
                  className="mw-button mw-button-primary"
                  disabled={savingProfile}
                >
                  {savingProfile ? 'Saving...' : 'Save profile'}
                </button>
              </div>
            </form>
          </section>
        )}

        <section aria-labelledby="recent-edits-heading">
          <h2 id="recent-edits-heading" className="mw-section-heading">
            Recent edits
          </h2>
          {!recentEdits || recentEdits.length === 0 ? (
            <div className="mw-empty-state">No edits recorded yet.</div>
          ) : (
            <ul className="mw-history-list">
              {recentEdits.map((edit) => (
                <li key={edit._id} className="mw-history-row">
                  <div className="mw-history-details">
                    <div className="mw-history-meta">
                      <Link to={`/games/${edit.article.slug}`} className="mw-article-link">
                        {edit.article.title}
                      </Link>
                      <strong>#{edit.revisionNumber}</strong>
                      <span>{formatTimestamp(edit.createdAt)}</span>
                      <span className={STATUS_BADGE_CLASS[edit.status] || 'mw-status-badge'}>
                        {edit.status}
                      </span>
                      <Link to={`/games/${edit.article.slug}/history`}>History</Link>
                    </div>
                    <div className="mw-history-summary">
                      <em>{edit.editSummary}</em>
                      {edit.status === 'rejected' && edit.rejectReason && (
                        <span className="mw-reject-reason">
                          {' '}
                          &middot; Rejected: {edit.rejectReason}
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
