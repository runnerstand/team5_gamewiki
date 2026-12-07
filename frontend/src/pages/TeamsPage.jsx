import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DiffViewer from '../components/DiffViewer.jsx';
import DiscussionBoard, { sortDiscussions } from '../components/DiscussionBoard.jsx';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch } from '../lib/api.js';

const POLICY_META = {
  open: { label: 'Open', className: 'mw-status-badge mw-policy-badge mw-policy-open' },
  team_only: {
    label: 'Team only',
    className: 'mw-status-badge mw-status-account mw-policy-badge mw-policy-team',
  },
  admin_locked: {
    label: 'Admin locked',
    className: 'mw-status-badge mw-status-rejected mw-policy-badge mw-policy-locked',
  },
};

function getRefId(ref) {
  if (!ref) {
    return '';
  }
  return String(ref._id || ref);
}

function isUserTeamLead(team, user) {
  if (!team || !user?._id) {
    return false;
  }
  return getRefId(team.lead) === String(user._id);
}

function isUserTeamMember(team, user) {
  if (!team || !user?._id) {
    return false;
  }
  if (isUserTeamLead(team, user)) {
    return true;
  }
  const userId = String(user._id);
  return Array.isArray(team.members) && team.members.some((member) => getRefId(member) === userId);
}

function formatPolicy(policy) {
  return POLICY_META[policy] || POLICY_META.open;
}

function TeamsIndexView({ games, genres }) {
  const { user } = useAuth();
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busySlug, setBusySlug] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadTeams = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/teams');
      setTeams(Array.isArray(data) ? data : []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Editorial teams - GameVault';
  }, []);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  async function handleMembership(team, action) {
    setError('');
    setNotice('');
    setBusySlug(team.slug);
    try {
      await apiFetch(`/teams/${encodeURIComponent(team.slug)}/${action}`, { method: 'POST' });
      await loadTeams();
      setNotice(
        action === 'join'
          ? `Joined editorial team ${team.name}.`
          : `Left editorial team ${team.name}.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusySlug('');
    }
  }

  const canChangeMembership = Boolean(user && user.isVerified);

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <div className="mw-tabs-group">
            <span className="mw-tab active">Editorial teams</span>
          </div>
          <div className="mw-tabs-group">
            <Link to="/" className="mw-tab-link">
              Main Page
            </Link>
          </div>
        </div>

        <h1 className="mw-article-title">Editorial teams</h1>
        <p className="mw-tagline-sub">
          From GameVault, the free video game encyclopedia &middot; WikiProjects and peer review
          teams
        </p>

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

        {user && !user.isVerified && (
          <div className="mw-message-box mw-warning-box">
            Verify your email address to join or leave editorial teams.{' '}
            <Link to="/verify-email">Verify email</Link>
          </div>
        )}

        {loading ? (
          <div className="mw-empty-state">Loading editorial teams...</div>
        ) : teams.length === 0 ? (
          <div className="mw-empty-state">No editorial teams have been created yet.</div>
        ) : (
          <div className="mw-team-grid">
            {teams.map((team) => {
              const isLead = isUserTeamLead(team, user);
              const isMember = isUserTeamMember(team, user);
              const memberCount = Array.isArray(team.members) ? team.members.length : 0;
              const articleCount = team.articleCount ?? 0;

              return (
                <article key={team._id} className="mw-team-card">
                  <div className="mw-team-card-header">
                    <h2 className="mw-team-card-title">
                      <Link to={`/teams/${encodeURIComponent(team.slug)}`}>{team.name}</Link>
                    </h2>
                    {isLead && <span className="mw-status-badge mw-status-account">Team lead</span>}
                  </div>

                  <p className="mw-team-desc">
                    {team.description || 'No project description provided yet.'}
                  </p>

                  <div className="mw-team-meta">
                    <span>
                      Lead:{' '}
                      {team.lead?.username ? (
                        <Link to={`/users/${encodeURIComponent(team.lead.username)}`}>
                          <strong>{team.lead.username}</strong>
                        </Link>
                      ) : (
                        <strong>Unassigned</strong>
                      )}
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span>
                      {memberCount} {memberCount === 1 ? 'member' : 'members'}
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span>
                      {articleCount} {articleCount === 1 ? 'article' : 'articles'}
                    </span>
                  </div>

                  <div className="mw-team-actions">
                    <Link to={`/teams/${encodeURIComponent(team.slug)}`} className="mw-button">
                      Open team page
                    </Link>
                    {canChangeMembership && !isLead && (
                      <button
                        type="button"
                        className={isMember ? 'mw-button' : 'mw-button mw-button-primary'}
                        disabled={Boolean(busySlug)}
                        onClick={() => handleMembership(team, isMember ? 'leave' : 'join')}
                      >
                        {busySlug === team.slug
                          ? 'Updating...'
                          : isMember
                            ? 'Leave team'
                            : 'Join team'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

function TeamDetailView({ slug, games, genres }) {
  const { user, refreshPendingCount } = useAuth();
  const { t } = usePreferences();
  const [data, setData] = useState(null);
  const [teamThreads, setTeamThreads] = useState([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [expandedIds, setExpandedIds] = useState({});
  const [reasons, setReasons] = useState({});
  const [busyKey, setBusyKey] = useState('');

  const loadTeam = useCallback(
    async (signal) => {
      setLoading(true);
      setNotFound(false);
      setError('');
      try {
        const fetchOptions = signal ? { signal } : {};
        const [loaded, discussionList] = await Promise.all([
          apiFetch(`/teams/${encodeURIComponent(slug)}`, fetchOptions),
          apiFetch(`/discussions?teamSlug=${encodeURIComponent(slug)}`, fetchOptions),
        ]);
        if (signal?.aborted) {
          return;
        }
        const pendingList = Array.isArray(loaded.pendingRevisions) ? loaded.pendingRevisions : [];
        const activeIds = new Set(pendingList.map((item) => item._id));
        setData(loaded);
        setTeamThreads(sortDiscussions(Array.isArray(discussionList) ? discussionList : []));
        setExpandedIds((prev) => {
          const next = {};
          for (const id of Object.keys(prev)) {
            if (activeIds.has(id) && prev[id]) {
              next[id] = true;
            }
          }
          if (Object.keys(next).length === 0 && pendingList.length > 0) {
            next[pendingList[0]._id] = true;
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
      } catch (err) {
        if (signal?.aborted || err.name === 'AbortError') {
          return;
        }
        setData(null);
        setTeamThreads([]);
        if (err.status === 404) {
          setNotFound(true);
        } else {
          setError(err.message);
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [slug]
  );

  useEffect(() => {
    const controller = new AbortController();
    setActiveTab('overview');
    setActionError('');
    setNotice('');
    loadTeam(controller.signal);
    return () => {
      controller.abort();
    };
  }, [loadTeam]);

  useEffect(() => {
    if (!loading && notFound) {
      document.title = 'Team not found - GameVault';
      return;
    }
    if (data?.team?.name) {
      document.title = `${data.team.name} - Editorial teams - GameVault`;
      return;
    }
    document.title = 'Editorial team - GameVault';
  }, [loading, notFound, data?.team?.name]);

  function toggleExpanded(id) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleMembership(action) {
    if (!data?.team) {
      return;
    }
    setActionError('');
    setNotice('');
    setBusyKey(`membership-${action}`);
    try {
      await apiFetch(`/teams/${encodeURIComponent(data.team.slug)}/${action}`, {
        method: 'POST',
      });
      await loadTeam();
      setNotice(
        action === 'join'
          ? `Joined editorial team ${data.team.name}.`
          : `Left editorial team ${data.team.name}.`
      );
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleTeamApprove(revisionId) {
    setActionError('');
    setNotice('');
    setBusyKey(`approve-${revisionId}`);
    try {
      await apiFetch(`/revisions/${revisionId}/team-approve`, { method: 'POST' });
      await loadTeam();
      await refreshPendingCount();
      setNotice('Revision verified by team and forwarded to admin review.');
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleTeamReject(revisionId) {
    const rejectReason = (reasons[revisionId] || '').trim();
    if (!rejectReason) {
      setActionError('Enter a rejection reason before returning an edit.');
      return;
    }
    setActionError('');
    setNotice('');
    setBusyKey(`reject-${revisionId}`);
    try {
      await apiFetch(`/revisions/${revisionId}/team-reject`, {
        method: 'POST',
        body: JSON.stringify({ rejectReason }),
      });
      await loadTeam();
      setNotice('Revision returned to editor with feedback.');
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  if (loading) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-empty-state">Loading editorial team...</div>
        </main>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-tabs">
            <div className="mw-tabs-group">
              <span className="mw-tab active">Editorial team</span>
            </div>
            <div className="mw-tabs-group">
              <Link to="/teams" className="mw-tab-link">
                All teams
              </Link>
              <Link to="/" className="mw-tab-link">
                Main Page
              </Link>
            </div>
          </div>
          <h1 className="mw-article-title">Team not found</h1>
          <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>
          <div className="mw-not-found-box">
            <p>
              GameVault does not have an editorial team with the slug <code>{slug}</code>.
            </p>
            <p>
              <Link to="/teams">Return to Editorial teams</Link>
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (error || !data?.team) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-message-box mw-error-box" role="alert">
            <p>{error || 'Unable to load editorial team.'}</p>
            <p>
              <Link to="/teams">Return to Editorial teams</Link>
            </p>
          </div>
        </main>
      </div>
    );
  }

  const { team, articles = [], pendingRevisions = [], canReview = false } = data;
  const isLead = isUserTeamLead(team, user);
  const isMember = isUserTeamMember(team, user);
  const canChangeMembership = Boolean(user && user.isVerified);
  const members = Array.isArray(team.members) ? team.members : [];
  const leadId = getRefId(team.lead);

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <div className="mw-tabs-group">
            <span className="mw-tab active">Editorial team</span>
          </div>
          <div className="mw-tabs-group">
            <Link to="/teams" className="mw-tab-link">
              All teams
            </Link>
            <Link to="/" className="mw-tab-link">
              Main Page
            </Link>
          </div>
        </div>

        <h1 className="mw-article-title">{team.name}</h1>
        <p className="mw-tagline-sub">
          From GameVault, the free video game encyclopedia &middot; Editorial WikiProject
        </p>

        {notice && (
          <div className="mw-message-box mw-notice-box" role="status">
            {notice}
          </div>
        )}

        {actionError && (
          <div className="mw-message-box mw-error-box" role="alert">
            {actionError}
          </div>
        )}

        <section className="mw-team-header" aria-label="Team overview">
          <div className="mw-team-header-top">
            <div className="mw-team-overview">
              <div className="mw-team-badges">
                <span className="mw-status-badge mw-status-account">
                  Lead:{' '}
                  {team.lead?.username ? (
                    <Link to={`/users/${encodeURIComponent(team.lead.username)}`}>
                      {team.lead.username}
                    </Link>
                  ) : (
                    'Unassigned'
                  )}
                </span>
                <span className="mw-team-count-pill">
                  {members.length} {members.length === 1 ? 'member' : 'members'}
                </span>
                <span className="mw-team-count-pill">
                  {articles.length} {articles.length === 1 ? 'assigned article' : 'assigned articles'}
                </span>
              </div>
              <p className="mw-team-desc">
                {team.description || 'No project description provided yet.'}
              </p>
            </div>

            {canChangeMembership && (
              <div className="mw-team-membership-box">
                {isLead ? (
                  <>
                    <span className="mw-status-badge mw-status-account">Team lead</span>
                    <p className="mw-team-lead-note">
                      An administrator must reassign the team lead before you can leave this team.
                    </p>
                  </>
                ) : (
                  <button
                    type="button"
                    className={isMember ? 'mw-button' : 'mw-button mw-button-primary'}
                    disabled={Boolean(busyKey)}
                    onClick={() => handleMembership(isMember ? 'leave' : 'join')}
                  >
                    {busyKey.startsWith('membership-')
                      ? 'Updating...'
                      : isMember
                        ? 'Leave team'
                        : 'Join team'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mw-team-members">
            <span className="mw-team-members-label">Members:</span>
            {members.length === 0 ? (
              <span className="mw-entry-meta">None listed</span>
            ) : (
              <ul className="mw-team-member-list">
                {members.map((member) => {
                  const memberId = getRefId(member);
                  const memberIsLead = memberId === leadId;
                  return (
                    <li key={memberId} className="mw-team-member-item">
                      {member.username ? (
                        <Link to={`/users/${encodeURIComponent(member.username)}`}>
                          {member.username}
                        </Link>
                      ) : (
                        <span>unknown</span>
                      )}
                      {memberIsLead && <span className="mw-team-lead-tag"> (Lead)</span>}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <div className="mw-admin-tabs" role="tablist" aria-label="Team sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            className={activeTab === 'overview' ? 'mw-button mw-button-active' : 'mw-button'}
            onClick={() => setActiveTab('overview')}
          >
            {t('teamOverviewTab')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'talk'}
            className={activeTab === 'talk' ? 'mw-button mw-button-active' : 'mw-button'}
            onClick={() => setActiveTab('talk')}
          >
            {`${t('teamTalkTab')} (${teamThreads.length})`}
          </button>
        </div>

        {activeTab === 'overview' ? (
          <>
            <section aria-labelledby="team-articles-heading">
          <h2 id="team-articles-heading" className="mw-section-heading">
            Assigned articles ({articles.length})
          </h2>
          {articles.length === 0 ? (
            <div className="mw-empty-state">No articles are currently assigned to this team.</div>
          ) : (
            <div className="mw-table-wrap">
              <table className="mw-directory-table">
                <thead>
                  <tr>
                    <th>Article</th>
                    <th>Genre</th>
                    <th>Release</th>
                    <th>Developer</th>
                    <th>Edit policy</th>
                  </tr>
                </thead>
                <tbody>
                  {articles.map((article) => {
                    const policyInfo = formatPolicy(article.editPolicy);
                    return (
                      <tr key={article._id || article.slug}>
                        <td>
                          <Link to={`/games/${article.slug}`} className="mw-article-link">
                            {article.title}
                          </Link>
                        </td>
                        <td>{article.genre?.name || '-'}</td>
                        <td>{article.releaseYear}</td>
                        <td>{article.developer}</td>
                        <td>
                          <span className={policyInfo.className}>{policyInfo.label}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {canReview && (
          <section aria-labelledby="team-review-queue-heading">
            <h2 id="team-review-queue-heading" className="mw-section-heading">
              Team peer review queue ({pendingRevisions.length})
            </h2>
            {pendingRevisions.length === 0 ? (
              <div className="mw-empty-state">
                No edits are currently awaiting peer review from this team.
              </div>
            ) : (
              <div className="mw-review-list">
                {pendingRevisions.map((rev) => {
                  const isExpanded = Boolean(expandedIds[rev._id]);
                  const isOwnSubmission = Boolean(
                    user?._id && rev.editor?._id && String(rev.editor._id) === String(user._id)
                  );
                  const isRowBusy =
                    busyKey === `approve-${rev._id}` || busyKey === `reject-${rev._id}`;

                  return (
                    <article key={rev._id} className="mw-review-card">
                      <div className="mw-review-header">
                        <div>
                          <h3>
                            <Link to={`/games/${rev.article?.slug}`}>{rev.article?.title}</Link>
                          </h3>
                          <p className="mw-entry-meta">
                            Submitted by{' '}
                            {rev.editor?.username ? (
                              <Link to={`/users/${encodeURIComponent(rev.editor.username)}`}>
                                <strong>{rev.editor.username}</strong>
                              </Link>
                            ) : (
                              <strong>unknown</strong>
                            )}{' '}
                            &middot; Revision #{rev.revisionNumber} &middot; Summary:{' '}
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
                          oldSnapshot={rev.article}
                          newSnapshot={rev}
                          oldLabel={`Live v${rev.article?.version}`}
                          newLabel={`Proposed #${rev.revisionNumber}`}
                        />
                      )}

                      {isOwnSubmission ? (
                        <div
                          className="mw-message-box mw-notice-box mw-team-self-review-notice"
                          role="status"
                        >
                          Awaiting peer review from another teammate
                        </div>
                      ) : (
                        <div className="mw-review-actions">
                          <button
                            type="button"
                            className="mw-button mw-button-primary"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleTeamApprove(rev._id)}
                          >
                            {isRowBusy && busyKey === `approve-${rev._id}`
                              ? 'Forwarding...'
                              : 'Team Agree & Forward to Admin'}
                          </button>
                          <input
                            type="text"
                            maxLength={300}
                            className="mw-reject-input"
                            value={reasons[rev._id] || ''}
                            onChange={(event) =>
                              setReasons((prev) => ({ ...prev, [rev._id]: event.target.value }))
                            }
                            placeholder="Reason if returning to editor..."
                            aria-label="Rejection reason"
                          />
                          <button
                            type="button"
                            className="mw-button"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleTeamReject(rev._id)}
                          >
                            {isRowBusy && busyKey === `reject-${rev._id}`
                              ? 'Returning...'
                              : 'Return with Reason'}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
          </>
        ) : (
          <>
            <div className="mw-talk-scope-banner" role="note">
              {t('teamTalkScopeNotice', { team: team.name })}
            </div>
            <DiscussionBoard
              resetKey={`team:${team.slug}`}
              threads={teamThreads}
              onThreadsChange={setTeamThreads}
              createPayload={{ teamSlug: team.slug }}
              canPin={Boolean(user && (user.role === 'admin' || isLead))}
            />
          </>
        )}
      </main>
    </div>
  );
}

export default function TeamsPage({ games = [], genres = [] }) {
  const { slug } = useParams();
  if (slug) {
    return <TeamDetailView slug={slug} games={games} genres={genres} />;
  }
  return <TeamsIndexView games={games} genres={genres} />;
}
