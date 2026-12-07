import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DiffViewer from '../components/DiffViewer.jsx';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';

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

function formatTimestamp(iso) {
  return new Date(iso).toLocaleString();
}

export default function ArticleHistoryPage({ games, genres, onArticlesChanged }) {
  const { slug } = useParams();
  const { user } = useAuth();
  const activeSlugRef = useRef(slug);
  activeSlugRef.current = slug;

  const [game, setGame] = useState(null);
  const [revisions, setRevisions] = useState([]);
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [comparedPair, setComparedPair] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadHistory = useCallback(async () => {
    const requestedSlug = slug;
    setLoading(true);
    setGame(null);
    setRevisions([]);
    setComparedPair(null);
    setError('');
    try {
      const [loadedGame, loadedRevisions] = await Promise.all([
        apiFetch(`/games/${requestedSlug}`),
        apiFetch(`/games/${requestedSlug}/revisions`),
      ]);
      if (activeSlugRef.current !== requestedSlug) return;
      setGame(loadedGame);
      setRevisions(loadedRevisions);
      if (loadedRevisions.length >= 2) {
        setToId(loadedRevisions[0]._id);
        setFromId(loadedRevisions[1]._id);
      } else if (loadedRevisions.length === 1) {
        setToId(loadedRevisions[0]._id);
        setFromId(loadedRevisions[0]._id);
      }
    } catch (err) {
      if (activeSlugRef.current !== requestedSlug) return;
      setGame(null);
      setRevisions([]);
      setComparedPair(null);
      setError(err.message);
    } finally {
      if (activeSlugRef.current === requestedSlug) {
        setLoading(false);
      }
    }
  }, [slug]);

  useEffect(() => {
    document.title = game
      ? `${game.title}: Revision history - GameVault`
      : 'Revision history - GameVault';
  }, [game]);

  useEffect(() => {
    setComparedPair(null);
    setNotice('');
    loadHistory();
  }, [loadHistory]);

  function handleCompare(event) {
    event.preventDefault();
    const oldRev = revisions.find((rev) => rev._id === fromId);
    const newRev = revisions.find((rev) => rev._id === toId);
    if (!oldRev || !newRev) {
      setError('Select two revisions to compare.');
      return;
    }
    setError('');
    setComparedPair({ oldRev, newRev });
  }

  async function handleRevert(revision) {
    setError('');
    setNotice('');
    setBusyId(revision._id);
    try {
      const result = await apiFetch(`/games/${slug}/revert/${revision._id}`, {
        method: 'POST',
      });
      setComparedPair(null);
      await loadHistory();
      await onArticlesChanged();
      setNotice(
        `Reverted to revision #${revision.revisionNumber} (published as revision #${result.revision.revisionNumber}).`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  }

  const canRevert =
    user &&
    game &&
    (user.role === 'admin' || game.author?._id === user._id || game.author === user._id);

  const currentRevId = game?.currentRevision?._id || game?.currentRevision;

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre={game?.genre?.name || 'all'} />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Article</span>
          <div className="mw-tabs-group">
            <Link to={`/games/${slug}`} className="mw-tab-link">
              Read
            </Link>
            {user && (
              <Link to={`/games/${slug}/edit`} className="mw-tab-link">
                Edit
              </Link>
            )}
            <span className="mw-tab active">View history</span>
            <Link to="/" className="mw-tab-link">
              All articles
            </Link>
          </div>
        </div>

        <h1 className="mw-article-title">
          {game ? `${game.title}: Revision history` : 'Revision history'}
        </h1>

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

        {loading ? (
          <div className="mw-empty-state">Loading revision history...</div>
        ) : revisions.length === 0 ? (
          <div className="mw-empty-state">No revisions recorded for this article.</div>
        ) : (
          <>
            {comparedPair && (
              <DiffViewer
                oldSnapshot={comparedPair.oldRev}
                newSnapshot={comparedPair.newRev}
                oldLabel={`Revision #${comparedPair.oldRev.revisionNumber}`}
                newLabel={`Revision #${comparedPair.newRev.revisionNumber}`}
              />
            )}

            <form onSubmit={handleCompare}>
              <div className="mw-history-toolbar">
                <button type="submit" className="mw-button mw-button-primary">
                  Compare selected revisions
                </button>
                <span className="mw-form-hint">
                  Left column: <strong>From</strong> (older) &middot; Right column:{' '}
                  <strong>To</strong> (newer).
                </span>
              </div>

              <ul className="mw-history-list">
                {revisions.map((rev) => {
                  const isOlderApproved =
                    canRevert && rev.status === 'approved' && rev._id !== currentRevId;

                  return (
                    <li key={rev._id} className="mw-history-row">
                      <div className="mw-history-radios">
                        <input
                          type="radio"
                          name="diff-from"
                          title="From (older revision)"
                          aria-label={`Compare from revision #${rev.revisionNumber}`}
                          checked={fromId === rev._id}
                          onChange={() => setFromId(rev._id)}
                        />
                        <input
                          type="radio"
                          name="diff-to"
                          title="To (newer revision)"
                          aria-label={`Compare to revision #${rev.revisionNumber}`}
                          checked={toId === rev._id}
                          onChange={() => setToId(rev._id)}
                        />
                      </div>

                      <div className="mw-history-details">
                        <div className="mw-history-meta">
                          <strong>#{rev.revisionNumber}</strong>
                          <span>{formatTimestamp(rev.createdAt)}</span>
                          <span>
                            {rev.editor?.username ? (
                              <Link to={`/users/${encodeURIComponent(rev.editor.username)}`}>
                                {rev.editor.username}
                              </Link>
                            ) : (
                              'unknown'
                            )}{' '}
                            ({rev.editor?.role || 'user'})
                          </span>
                          <span className={STATUS_BADGE_CLASS[rev.status] || 'mw-status-badge'}>
                            {STATUS_LABELS[rev.status] || rev.status}
                          </span>
                          {rev.teamReviewedBy?.username && rev.status !== 'rejected' && (
                            <span className="mw-status-badge mw-status-approved mw-team-verified-badge">
                              Team verified by{' '}
                              <Link
                                to={`/users/${encodeURIComponent(rev.teamReviewedBy.username)}`}
                              >
                                {rev.teamReviewedBy.username}
                              </Link>
                            </span>
                          )}
                          {rev._id === currentRevId && (
                            <span className="mw-current-tag">(current)</span>
                          )}
                        </div>
                        <div className="mw-history-summary">
                          <em>{rev.editSummary}</em>
                          {rev.status === 'rejected' && rev.rejectReason && (
                            <span className="mw-reject-reason">
                              {' '}
                              &middot; Rejected: {rev.rejectReason}
                            </span>
                          )}
                        </div>
                      </div>

                      {isOlderApproved && (
                        <button
                          type="button"
                          className="mw-button"
                          disabled={Boolean(busyId)}
                          onClick={() => handleRevert(rev)}
                        >
                          {busyId === rev._id ? 'Reverting...' : 'Revert'}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
