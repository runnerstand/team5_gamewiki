import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch, resolveMediaUrl } from '../lib/api.js';

const STATUS_BADGE_CLASS = {
  approved: 'mw-status-badge mw-status-approved',
  pending_team: 'mw-status-badge mw-status-pending',
  pending_admin: 'mw-status-badge mw-status-pending',
  pending: 'mw-status-badge mw-status-pending',
  rejected: 'mw-status-badge mw-status-rejected',
};

const STATUS_LABELS = {
  approved: 'Approved',
  pending_team: 'Pending team review',
  pending_admin: 'Pending admin review',
  pending: 'Pending review',
  rejected: 'Rejected',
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
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const { user, updateUser } = useAuth();
  const { t } = usePreferences();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileNotice, setProfileNotice] = useState('');
  const [activeTab, setActiveTab] = useState('articles');
  const [bookmarks, setBookmarks] = useState([]);
  const [bookmarksLoading, setBookmarksLoading] = useState(false);
  const [bookmarksError, setBookmarksError] = useState('');
  const [removingSlug, setRemovingSlug] = useState('');

  const isOwnProfile =
    Boolean(user) &&
    user.username.toLowerCase() === (data?.profile?.username || username || '').toLowerCase();

  useEffect(() => {
    document.title = `${username} - GameVault`;
  }, [username]);

  useEffect(() => {
    if (tabParam === 'bookmarks' && isOwnProfile) {
      setActiveTab('bookmarks');
    } else if (tabParam === 'history') {
      setActiveTab('history');
    } else {
      setActiveTab('articles');
    }
  }, [username, tabParam, isOwnProfile]);

  useEffect(() => {
    if (!isOwnProfile) {
      setBookmarks([]);
      setBookmarksError('');
      setBookmarksLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;
    setBookmarksLoading(true);
    setBookmarksError('');

    apiFetch('/users/me/bookmarks', { signal: controller.signal })
      .then((items) => {
        if (!active) return;
        setBookmarks(Array.isArray(items) ? items : []);
        setBookmarksLoading(false);
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        setBookmarksError(err.message);
        setBookmarksLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isOwnProfile, username]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError('');
    setProfileError('');
    setProfileNotice('');
    setAvatarFailed(false);

    apiFetch(`/users/${encodeURIComponent(username)}`, { signal: controller.signal })
      .then((loaded) => {
        if (!active) return;
        setData(loaded);
        setBio(loaded.profile?.bio || '');
        setAvatarUrl(loaded.profile?.avatarUrl || '');
        setLoading(false);
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        setData(null);
        setError(err.message);
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [username]);

  function handleTabChange(nextTab) {
    setActiveTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'articles') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', nextTab);
    }
    setSearchParams(nextParams, { replace: true });
  }

  async function handleRemoveBookmark(slugToRemove) {
    setBookmarksError('');
    setRemovingSlug(slugToRemove);
    try {
      await apiFetch(`/users/me/bookmarks/${encodeURIComponent(slugToRemove)}`, {
        method: 'POST',
      });
      setBookmarks((prev) => prev.filter((item) => item.slug !== slugToRemove));
    } catch (err) {
      setBookmarksError(err.message);
    } finally {
      setRemovingSlug('');
    }
  }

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

  const { profile, stats, recentEdits, teams = [], contributedArticles = [] } = data;
  const resolvedAvatar = resolveMediaUrl(profile.avatarUrl);
  const contributedCount = stats?.contributedArticleCount ?? contributedArticles.length;
  const forumPostCount = data.discussionCount ?? stats?.discussionCount ?? 0;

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

        <section className="mw-profile-header mw-profile-masthead" aria-label="Contributor profile">
          {resolvedAvatar && !avatarFailed ? (
            <img
              src={resolvedAvatar}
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
            {teams.length > 0 && (
              <div className="mw-profile-teams" aria-label="Editorial teams">
                <span className="mw-profile-teams-label">Editorial teams:</span>
                {teams.map((team) => (
                  <Link
                    key={team._id || team.slug}
                    to={`/teams/${encodeURIComponent(team.slug)}`}
                    className="mw-status-badge mw-status-account mw-team-badge"
                  >
                    {team.name}
                    {team.isLead ? ' (Lead)' : ''}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="mw-profile-stats" aria-label="Contributor statistics">
          <div className="mw-stat-cell">
            <span className="mw-stat-value">{stats?.articleCount ?? 0}</span>
            <span className="mw-stat-label">Articles created</span>
          </div>
          <div className="mw-stat-cell">
            <span className="mw-stat-value">{contributedCount}</span>
            <span className="mw-stat-label">Contributed articles</span>
          </div>
          <div className="mw-stat-cell">
            <span className="mw-stat-value">{stats?.approvedRevisions ?? 0}</span>
            <span className="mw-stat-label">Approved edits</span>
          </div>
          <div className="mw-stat-cell">
            <span className="mw-stat-value">{forumPostCount}</span>
            <span className="mw-stat-label">Forum posts</span>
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

        <div className="mw-admin-tabs mw-profile-tabs" role="tablist" aria-label="User contributions">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'articles'}
            className={activeTab === 'articles' ? 'mw-button mw-button-active' : 'mw-button'}
            onClick={() => handleTabChange('articles')}
          >
            {t('contributedArticlesTab')} ({contributedArticles.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            className={activeTab === 'history' ? 'mw-button mw-button-active' : 'mw-button'}
            onClick={() => handleTabChange('history')}
          >
            {t('editHistoryTab')} ({recentEdits ? recentEdits.length : 0})
          </button>
          {isOwnProfile && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'bookmarks'}
              className={activeTab === 'bookmarks' ? 'mw-button mw-button-active' : 'mw-button'}
              onClick={() => handleTabChange('bookmarks')}
            >
              {t('bookmarksTab')} ({bookmarks.length})
            </button>
          )}
        </div>

        {activeTab === 'articles' ? (
          <section aria-labelledby="contributed-articles-heading">
            <h2 id="contributed-articles-heading" className="mw-section-heading">
              {t('contributedArticlesTab')}
            </h2>
            {contributedArticles.length === 0 ? (
              <div className="mw-empty-state">No contributed articles recorded yet.</div>
            ) : (
              <div className="mw-table-wrap">
                <table className="mw-directory-table mw-contrib-table">
                  <thead>
                    <tr>
                      <th>Article</th>
                      <th>Genre</th>
                      <th>Release</th>
                      <th>Developer</th>
                      <th>Role</th>
                      <th>Approved edits</th>
                      <th>Links</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contributedArticles.map((item) => (
                      <tr key={item.slug}>
                        <td>
                          <Link to={`/games/${item.slug}`} className="mw-article-link">
                            {item.title}
                          </Link>
                        </td>
                        <td>{item.genreName || '-'}</td>
                        <td>{item.releaseYear}</td>
                        <td>{item.developer}</td>
                        <td>
                          <span
                            className={
                              item.isCreator
                                ? 'mw-status-badge mw-status-approved'
                                : 'mw-status-badge mw-status-account'
                            }
                          >
                            {item.isCreator ? 'Creator' : 'Contributor'}
                          </span>
                        </td>
                        <td>{item.approvedEditCount ?? 0}</td>
                        <td>
                          <div className="mw-inline-actions">
                            <Link to={`/games/${item.slug}`}>Article</Link>
                            <span aria-hidden="true">&middot;</span>
                            <Link to={`/games/${item.slug}/history`}>History</Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : activeTab === 'bookmarks' && isOwnProfile ? (
          <section aria-labelledby="bookmarks-heading">
            <h2 id="bookmarks-heading" className="mw-section-heading">
              {t('bookmarksTab')}
            </h2>
            {bookmarksError && (
              <div className="mw-message-box mw-error-box" role="alert">
                {bookmarksError}
              </div>
            )}
            {bookmarksLoading ? (
              <div className="mw-empty-state">{t('loadingArticle')}</div>
            ) : bookmarks.length === 0 ? (
              <div className="mw-empty-state">{t('noBookmarksYet')}</div>
            ) : (
              <div className="mw-table-wrap">
                <table className="mw-directory-table mw-contrib-table">
                  <thead>
                    <tr>
                      <th>{t('tableArticle')}</th>
                      <th>{t('tableGenre')}</th>
                      <th>{t('tableDeveloper')}</th>
                      <th>{t('tableRelease')}</th>
                      <th>{t('editorialTeams')}</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookmarks.map((item) => (
                      <tr key={item._id || item.slug}>
                        <td>
                          <Link to={`/games/${item.slug}`} className="mw-article-link">
                            {item.title}
                          </Link>
                        </td>
                        <td>{item.genre?.name || '-'}</td>
                        <td>{item.developer || '-'}</td>
                        <td>{item.releaseYear || '-'}</td>
                        <td>
                          {item.editorialTeam?.slug && item.editorialTeam?.name ? (
                            <Link to={`/teams/${encodeURIComponent(item.editorialTeam.slug)}`}>
                              {item.editorialTeam.name}
                            </Link>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td>
                          <div className="mw-inline-actions">
                            <Link to={`/games/${item.slug}`} className="mw-button">
                              {t('readTab')}
                            </Link>
                            <button
                              type="button"
                              className="mw-button"
                              disabled={removingSlug === item.slug}
                              onClick={() => handleRemoveBookmark(item.slug)}
                            >
                              {t('removeBookmark')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <section aria-labelledby="recent-edits-heading">
            <h2 id="recent-edits-heading" className="mw-section-heading">
              {t('editHistoryTab')}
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
                          {STATUS_LABELS[edit.status] || edit.status}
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
        )}
      </main>
    </div>
  );
}
