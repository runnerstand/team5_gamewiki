import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch } from '../lib/api.js';

const GUEST_TALK_STORAGE_KEY = 'gamevault-guest-talk';

function readGuestSession() {
  try {
    const raw = sessionStorage.getItem(GUEST_TALK_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.guestToken === 'string' &&
      parsed.guestToken &&
      typeof parsed.guestName === 'string' &&
      typeof parsed.guestEmail === 'string'
    ) {
      return {
        guestToken: parsed.guestToken,
        guestName: parsed.guestName,
        guestEmail: parsed.guestEmail,
      };
    }
  } catch {
    return null;
  }
  return null;
}

function writeGuestSession(session) {
  try {
    sessionStorage.setItem(GUEST_TALK_STORAGE_KEY, JSON.stringify(session));
  } catch {
    return;
  }
}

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

function renderAuthor(item, guestBadgeLabel) {
  if (item.author?.username) {
    return (
      <Link to={`/users/${encodeURIComponent(item.author.username)}`}>
        <strong>{item.author.username}</strong>
      </Link>
    );
  }
  if (item.isGuest || item.guestName) {
    return (
      <>
        <strong>{item.guestName || guestBadgeLabel}</strong>
        <span className="mw-status-badge mw-status-guest">{guestBadgeLabel}</span>
      </>
    );
  }
  return <strong>unknown</strong>;
}

export default function DiscussionBoard({
  threads = [],
  onThreadsChange,
  createPayload = {},
  allowCreate = true,
  allowGuestTalk = false,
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
  const [notifyOnReply, setNotifyOnReply] = useState(false);
  const [submittingTopic, setSubmittingTopic] = useState(false);

  const [guestSession, setGuestSession] = useState(() => readGuestSession());
  const [guestStep, setGuestStep] = useState('request');
  const [guestNameInput, setGuestNameInput] = useState('');
  const [guestEmailInput, setGuestEmailInput] = useState('');
  const [guestCodeInput, setGuestCodeInput] = useState('');
  const [devPreviewCode, setDevPreviewCode] = useState('');
  const [guestBusy, setGuestBusy] = useState('');
  const [guestError, setGuestError] = useState('');

  const [expandedIds, setExpandedIds] = useState({});
  const [replyDrafts, setReplyDrafts] = useState({});
  const [busyKey, setBusyKey] = useState('');

  useEffect(() => {
    setActionError('');
    setTopicTitle('');
    setTopicBody('');
    setNotifyOnReply(false);
    setExpandedIds({});
    setReplyDrafts({});
    setBusyKey('');
    setGuestError('');
    setGuestStep('request');
    setGuestCodeInput('');
    setDevPreviewCode('');
    setGuestBusy('');
  }, [resetKey]);

  function clearGuestSession() {
    setGuestSession(null);
    try {
      sessionStorage.removeItem(GUEST_TALK_STORAGE_KEY);
    } catch {
      return;
    }
  }

  const isVerifiedUser = Boolean(user && user.isVerified);
  const isVerifiedGuest = Boolean(!user && allowGuestTalk && guestSession?.guestToken);
  const canDiscuss = isVerifiedUser || isVerifiedGuest;
  const isAdmin = user?.role === 'admin';

  async function handleRequestGuestCode(event, isResend = false) {
    event.preventDefault();
    const name = guestNameInput.trim();
    const email = guestEmailInput.trim();
    if (name.length < 2 || name.length > 40) {
      setGuestError(`${t('guestDisplayName')} (2-40)`);
      return;
    }
    if (!email || !email.includes('@')) {
      setGuestError(t('guestEmailLabel'));
      return;
    }

    setGuestError('');
    setGuestBusy(isResend ? 'resend' : 'request');
    try {
      const res = await apiFetch('/discussions/guest/request-code', {
        method: 'POST',
        body: JSON.stringify({ name, email }),
      });
      setDevPreviewCode(res?.devPreviewCode ? String(res.devPreviewCode) : '');
      setGuestCodeInput('');
      setGuestStep('verify');
    } catch (err) {
      setGuestError(err.message);
    } finally {
      setGuestBusy('');
    }
  }

  async function handleVerifyGuestCode(event) {
    event.preventDefault();
    const email = guestEmailInput.trim();
    const code = guestCodeInput.trim();
    if (!/^\d{6}$/.test(code)) {
      setGuestError(t('enterGuestCode'));
      return;
    }

    setGuestError('');
    setGuestBusy('verify');
    try {
      const res = await apiFetch('/discussions/guest/verify-code', {
        method: 'POST',
        body: JSON.stringify({ email, code }),
      });
      const nextSession = {
        guestToken: res.guestToken,
        guestName: res.guest?.name || guestNameInput.trim(),
        guestEmail: res.guest?.email || email,
      };
      setGuestSession(nextSession);
      writeGuestSession(nextSession);
      setGuestStep('request');
      setGuestCodeInput('');
      setDevPreviewCode('');
      setGuestError('');
      setActionError('');
    } catch (err) {
      setGuestError(err.message);
    } finally {
      setGuestBusy('');
    }
  }

  function handleChangeGuestEmail() {
    setGuestStep('request');
    setGuestCodeInput('');
    setDevPreviewCode('');
    setGuestError('');
  }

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
      const payload = {
        ...createPayload,
        title,
        body,
        ...(allowGuestTalk ? { notifyOnReply } : {}),
      };
      const fetchOptions = {
        method: 'POST',
        body: JSON.stringify(payload),
        ...(isVerifiedGuest ? { headers: { 'X-Guest-Token': guestSession.guestToken } } : {}),
      };
      const created = await apiFetch('/discussions', fetchOptions);
      if (onThreadsChange) {
        onThreadsChange((prev) => sortDiscussions([created, ...prev]));
      }
      setTopicTitle('');
      setTopicBody('');
      setNotifyOnReply(false);
    } catch (err) {
      if (err?.status === 401 && isVerifiedGuest) {
        clearGuestSession();
        setActionError(t('guestSessionExpired'));
      } else {
        setActionError(err.message);
      }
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
      const fetchOptions = {
        method: 'POST',
        body: JSON.stringify({ body }),
        ...(isVerifiedGuest ? { headers: { 'X-Guest-Token': guestSession.guestToken } } : {}),
      };
      const updated = await apiFetch(`/discussions/${threadId}/replies`, fetchOptions);
      if (onThreadsChange) {
        onThreadsChange((prev) =>
          sortDiscussions(prev.map((item) => (item._id === threadId ? updated : item)))
        );
      }
      setReplyDrafts((prev) => ({ ...prev, [threadId]: '' }));
      setExpandedIds((prev) => ({ ...prev, [threadId]: true }));
    } catch (err) {
      if (err?.status === 401 && isVerifiedGuest) {
        clearGuestSession();
        setActionError(t('guestSessionExpired'));
      } else {
        setActionError(err.message);
      }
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
          <>
            {isVerifiedGuest && (
              <div className="mw-guest-status-bar" role="status">
                <span>
                  {t('guestVerifiedAs', {
                    name: guestSession.guestName,
                    email: guestSession.guestEmail,
                  })}
                </span>
                <button type="button" className="mw-button" onClick={clearGuestSession}>
                  {t('signOutGuest')}
                </button>
              </div>
            )}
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
              {allowGuestTalk && (
                <label className="mw-checkbox-field mw-talk-notify-row">
                  <input
                    type="checkbox"
                    checked={notifyOnReply}
                    onChange={(event) => setNotifyOnReply(event.target.checked)}
                    disabled={submittingTopic}
                  />
                  <span>{t('notifyOnReplyLabel')}</span>
                </label>
              )}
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
          </>
        ) : !user ? (
          <>
            <div className="mw-message-box mw-notice-box">
              <p>{t('loginToDiscuss')}</p>
              <p>
                <Link to="/login">{t('logIn')}</Link> &middot;{' '}
                <Link to="/register">{t('createAccount')}</Link>
              </p>
            </div>
            {allowGuestTalk && (
              <section className="mw-guest-talk-box" aria-labelledby="guest-talk-heading">
                <h2 id="guest-talk-heading">{t('guestTalkHeading')}</h2>
                <p className="mw-guest-talk-intro">{t('guestTalkIntro')}</p>
                {guestError && (
                  <div className="mw-message-box mw-error-box" role="alert">
                    {guestError}
                  </div>
                )}
                {guestStep === 'request' ? (
                  <form onSubmit={(event) => handleRequestGuestCode(event, false)} noValidate>
                    <div className="mw-guest-talk-grid">
                      <div className="mw-form-field">
                        <label htmlFor="guest-talk-name">{t('guestDisplayName')}</label>
                        <input
                          id="guest-talk-name"
                          type="text"
                          minLength={2}
                          maxLength={40}
                          required
                          value={guestNameInput}
                          onChange={(event) => setGuestNameInput(event.target.value)}
                          disabled={Boolean(guestBusy)}
                        />
                      </div>
                      <div className="mw-form-field">
                        <label htmlFor="guest-talk-email">{t('guestEmailLabel')}</label>
                        <input
                          id="guest-talk-email"
                          type="email"
                          required
                          value={guestEmailInput}
                          onChange={(event) => setGuestEmailInput(event.target.value)}
                          disabled={Boolean(guestBusy)}
                        />
                      </div>
                    </div>
                    <div className="mw-form-actions">
                      <button
                        type="submit"
                        className="mw-button mw-button-primary"
                        disabled={Boolean(guestBusy)}
                      >
                        {guestBusy === 'request' ? t('sendingCode') : t('sendGuestCode')}
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyGuestCode} noValidate>
                    <div className="mw-message-box mw-notice-box" role="status">
                      {t('guestCodeSentNotice', { email: guestEmailInput.trim() })}
                    </div>
                    {devPreviewCode && (
                      <div className="mw-guest-preview-code" role="status">
                        <span>{t('guestDevPreviewLabel')}</span>
                        <code>{devPreviewCode}</code>
                      </div>
                    )}
                    <div className="mw-form-field mw-guest-code-field">
                      <label htmlFor="guest-talk-code">{t('enterGuestCode')}</label>
                      <input
                        id="guest-talk-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={guestCodeInput}
                        onChange={(event) =>
                          setGuestCodeInput(event.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        disabled={Boolean(guestBusy)}
                      />
                    </div>
                    <div className="mw-form-actions">
                      <button
                        type="submit"
                        className="mw-button mw-button-primary"
                        disabled={Boolean(guestBusy)}
                      >
                        {guestBusy === 'verify' ? t('verifyingCode') : t('verifyGuestCode')}
                      </button>
                      <button
                        type="button"
                        className="mw-button"
                        disabled={Boolean(guestBusy)}
                        onClick={(event) => handleRequestGuestCode(event, true)}
                      >
                        {guestBusy === 'resend' ? t('sendingCode') : t('resendGuestCode')}
                      </button>
                      <button
                        type="button"
                        className="mw-button"
                        disabled={Boolean(guestBusy)}
                        onClick={handleChangeGuestEmail}
                      >
                        {t('guestUseDifferentEmail')}
                      </button>
                    </div>
                  </form>
                )}
              </section>
            )}
          </>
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
                      {renderAuthor(thread, t('guestBadge'))}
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
                          {renderAuthor(reply, t('guestBadge'))}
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
