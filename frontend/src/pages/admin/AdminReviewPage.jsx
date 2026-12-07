import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DiffViewer from '../../components/DiffViewer.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { apiFetch } from '../../lib/api.js';
import { AdminAccessGate } from './AdminAccessGate.jsx';

export default function AdminReviewPage({ games, genres, onArticlesChanged }) {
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
                    {(rev.teamReviewedBy?.username || rev.article?.editorialTeam?.name) && (
                      <div className="mw-review-badges">
                        {rev.teamReviewedBy?.username && (
                          <span className="mw-status-badge mw-status-approved mw-team-verified-badge">
                            Team verified by{' '}
                            <Link
                              to={`/users/${encodeURIComponent(rev.teamReviewedBy.username)}`}
                            >
                              {rev.teamReviewedBy.username}
                            </Link>
                          </span>
                        )}
                        {rev.article?.editorialTeam?.name && (
                          <span className="mw-status-badge mw-status-account">
                            Team:{' '}
                            {rev.article.editorialTeam.slug ? (
                              <Link
                                to={`/teams/${encodeURIComponent(rev.article.editorialTeam.slug)}`}
                              >
                                {rev.article.editorialTeam.name}
                              </Link>
                            ) : (
                              rev.article.editorialTeam.name
                            )}
                          </span>
                        )}
                      </div>
                    )}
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
