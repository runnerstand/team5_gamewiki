import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch } from '../lib/api.js';

export function sortDiscussions(items) {
  return [...items].sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinDiff !== 0) {
      return pinDiff;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function formatTimestamp(iso) {
  if (!iso) {
    return '';
  }
  return new Date(iso).toLocaleString();
}

export default function DiscussionBoard({
  threads = [],
  onThreadsChange,
  createPayload = {},
  allowCreate = true,
  canPin = false,
  showArticleBadge = false,
  emptyMessage = '',
  createDisabledNotice = null,
  resetKey = '',
}) {
  const { user } = useAuth();
  const { t } = usePreferences();

  const [actionError, setActionError] = useState('');
  const [topicTitle, setTopicTitle] = useState('');
  const [topicBody, setTopicBody] = useState('');
  const [submittingTopic, setSubmittingTopic] = useState(false);

  const [expandedIds, setExpandedIds] = useState({});
  const [replyDrafts, setReplyDrafts] = useState({});
  const [busyKey, setBusyKey] = useState('');

  useEffect(() => {
    setActionError('');
    setTopicTitle('');
    setTopicBody('');
    setExpandedIds({});
    setReplyDrafts({});
    setBusyKey('');
  }, [resetKey]);

  const canDiscuss = Boolean(user && user.isVerified);
  const isAdmin = user?.role === 'admin';

  async function handleCreateTopic(event) {
    event.preventDefault();
    const title = topicTitle.trim();
    const body = topicBody.trim();
    if (!title || title.length > 140) {
      setActionError(`${t('topicTitleLabel')} (1-140)`);
      return;
    }
    if (!body || body.length > 2000) {
      setActionError(`${t('topicBodyLabel')} (1-2000)`);
      return;
    }

    setActionError('');
    setSubmittingTopic(true);
    try {
      const payload = { ...createPayload, title, body };
      const created = await apiFetch('/discussions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (onThreadsChange) {
        onThreadsChange((prev) => sortDiscussions([created, ...prev]));
      }
      setTopicTitle('');
      setTopicBody('');
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSubmittingTopic(false);
    }
  }

  function toggleReplies(id) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleReplySubmit(event, threadId) {
    event.preventDefault();
    const body = String(replyDrafts[threadId] || '').trim();
    if (!body || body.length > 1000) {
      setActionError(t('replyPlaceholder'));
      return;
    }

    setActionError('');
    setBusyKey(`reply-${threadId}`);
    try {
      const updated = await apiFetch(`/discussions/${threadId}/replies`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      });
      if (onThreadsChange) {
        onThreadsChange((prev) =>
          sortDiscussions(prev.map((item) => (item._id === threadId ? updated : item)))
        );
      }
      setReplyDrafts((prev) => ({ ...prev, [threadId]: '' }));
      setExpandedIds((prev) => ({ ...prev, [threadId]: true }));
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleTogglePin(threadId) {
    setActionError('');
    setBusyKey(`pin-${threadId}`);
    try {
      const updated = await apiFetch(`/discussions/${threadId}/pin`, {
        method: 'PATCH',
      });
      if (onThreadsChange) {
        onThreadsChange((prev) =>
          sortDiscussions(prev.map((item) => (item._id === threadId ? updated : item)))
        );
      }
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleDeleteThread(threadId) {
    setActionError('');
    setBusyKey(`delete-${threadId}`);
    try {
      await apiFetch(`/discussions/${threadId}`, {
        method: 'DELETE',
      });
      if (onThreadsChange) {
        onThreadsChange((prev) => prev.filter((item) => item._id !== threadId));
      }
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  return (
    <>
      {actionError && (
        <div className="mw-message-box mw-error-box" role="alert">
          {actionError}
        </div>
      )}

      {allowCreate ? (
        canDiscuss ? (
          <form className="mw-talk-form" onSubmit={handleCreateTopic} noValidate>
            <h2>{t('newTopicHeading')}</h2>
            <div className="mw-form-field">
              <label htmlFor="talk-topic-title">{t('topicTitleLabel')}</label>
              <input
                id="talk-topic-title"
                type="text"
                maxLength={140}
                value={topicTitle}
                onChange={(event) => setTopicTitle(event.target.value)}
                disabled={submittingTopic}
              />
            </div>
            <div className="mw-form-field">
              <label htmlFor="talk-topic-body">{t('topicBodyLabel')}</label>
              <textarea
                id="talk-topic-body"
                rows={3}
                maxLength={2000}
                value={topicBody}
                onChange={(event) => setTopicBody(event.target.value)}
                disabled={submittingTopic}
              />
            </div>
            <div className="mw-form-actions">
              <button
                type="submit"
                className="mw-button mw-button-primary"
                disabled={submittingTopic}
              >
                {submittingTopic ? t('posting') : t('postTopic')}
              </button>
            </div>
          </form>
        ) : !user ? (
          <div className="mw-message-box mw-notice-box">
            <p>{t('loginToDiscuss')}</p>
            <p>
              <Link to="/login">{t('logIn')}</Link> &middot;{' '}
              <Link to="/register">{t('createAccount')}</Link>
            </p>
          </div>
        ) : (
          <div className="mw-message-box mw-warning-box">
            <p>{t('verifyToDiscuss')}</p>
            <p>
              <Link to="/verify-email">{t('verifyEmail')}</Link>
            </p>
          </div>
        )
      ) : (
        createDisabledNotice && (
          <div className="mw-message-box mw-notice-box">{createDisabledNotice}</div>
        )
      )}

      {threads.length === 0 ? (
        <div className="mw-empty-state">{emptyMessage || t('noDiscussions')}</div>
      ) : (
        <div className="mw-talk-list">
          {threads.map((thread) => {
            const replies = Array.isArray(thread.replies) ? thread.replies : [];
            const isExpanded = Boolean(expandedIds[thread._id]);
            const canDelete = Boolean(
              user &&
                (isAdmin ||
                  (thread.author?._id && String(thread.author._id) === String(user._id)))
            );

            return (
              <article
                key={thread._id}
                className={thread.pinned ? 'mw-talk-card mw-talk-pinned' : 'mw-talk-card'}
              >
                {showArticleBadge && thread.article?.slug && (
                  <div className="mw-talk-article-bar">
                    <Link
                      to={`/games/${thread.article.slug}`}
                      className="mw-status-badge mw-status-account mw-talk-article-badge"
                    >
                      {thread.article.title}
                    </Link>
                    <Link
                      to={`/games/${thread.article.slug}/talk`}
                      className="mw-talk-article-link"
                    >
                      Open article Talk page
                    </Link>
                  </div>
                )}
                <div className="mw-talk-header">
                  <div>
                    <div className="mw-talk-title-row">
                      {thread.pinned && (
                        <span className="mw-status-badge mw-status-account">
                          {t('pinnedBadge')}
                        </span>
                      )}
                      <h3 className="mw-talk-title">{thread.title}</h3>
                    </div>
                    <div className="mw-talk-meta">
                      {thread.author?.username ? (
                        <Link to={`/users/${encodeURIComponent(thread.author.username)}`}>
                          <strong>{thread.author.username}</strong>
                        </Link>
                      ) : (
                        <strong>unknown</strong>
                      )}
                      <span aria-hidden="true">&middot;</span>
                      <span>{formatTimestamp(thread.createdAt)}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span>
                        {replies.length === 1
                          ? t('replyCountSingular', { count: 1 })
                          : t('repliesCount', { count: replies.length })}
                      </span>
                    </div>
                  </div>

                  <div className="mw-inline-actions">
                    {canPin && (
                      <button
                        type="button"
                        className="mw-button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleTogglePin(thread._id)}
                      >
                        {thread.pinned ? t('unpinThread') : t('pinThread')}
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        className="mw-button mw-button-danger"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleDeleteThread(thread._id)}
                      >
                        {t('deleteThread')}
                      </button>
                    )}
                  </div>
                </div>

                <p className="mw-talk-body">{thread.body}</p>

                <div className="mw-talk-footer">
                  <button
                    type="button"
                    className="mw-button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleReplies(thread._id)}
                  >
                    {isExpanded
                      ? t('hideReplies')
                      : `${t('showReplies')} (${replies.length})`}
                  </button>
                </div>

                {isExpanded && (
                  <div className="mw-talk-replies">
                    {replies.map((reply) => (
                      <div key={reply._id} className="mw-talk-reply">
                        <div className="mw-talk-meta">
                          {reply.author?.username ? (
                            <Link to={`/users/${encodeURIComponent(reply.author.username)}`}>
                              <strong>{reply.author.username}</strong>
                            </Link>
                          ) : (
                            <strong>unknown</strong>
                          )}
                          <span aria-hidden="true">&middot;</span>
                          <span>{formatTimestamp(reply.createdAt)}</span>
                        </div>
                        <p className="mw-talk-reply-body">{reply.body}</p>
                      </div>
                    ))}

                    {canDiscuss && (
                      <form
                        className="mw-talk-reply-form"
                        onSubmit={(event) => handleReplySubmit(event, thread._id)}
                        noValidate
                      >
                        <input
                          type="text"
                          className="mw-talk-reply-input"
                          maxLength={1000}
                          value={replyDrafts[thread._id] || ''}
                          onChange={(event) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [thread._id]: event.target.value,
                            }))
                          }
                          placeholder={t('replyPlaceholder')}
                          aria-label={t('replyPlaceholder')}
                          disabled={busyKey === `reply-${thread._id}`}
                        />
                        <button
                          type="submit"
                          className="mw-button mw-button-primary"
                          disabled={Boolean(busyKey)}
                        >
                          {busyKey === `reply-${thread._id}` ? t('posting') : t('postReply')}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
