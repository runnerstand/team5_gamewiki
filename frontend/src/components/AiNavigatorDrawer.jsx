import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch } from '../lib/api.js';

export default function AiNavigatorDrawer({ open, onClose }) {
  const { openAiDrawer, t } = usePreferences();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    inputRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return (
      <button
        type="button"
        className="mw-ai-fab"
        onClick={openAiDrawer}
        aria-label={t('askGameVault')}
        aria-expanded={false}
        aria-haspopup="dialog"
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M8.5 2.5L10.1 6.9L14.5 8.5L10.1 10.1L8.5 14.5L6.9 10.1L2.5 8.5L6.9 6.9L8.5 2.5Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M15.2 12.2L16 14.4L18.2 15.2L16 16L15.2 18.2L14.4 16L12.2 15.2L14.4 14.4L15.2 12.2Z"
            fill="currentColor"
          />
        </svg>
        <span className="mw-ai-fab-label">{t('askGameVault')}</span>
      </button>
    );
  }

  const starters = [t('aiStarter1'), t('aiStarter2'), t('aiStarter3')];

  async function submitQuestion(rawText) {
    const trimmed = String(rawText || '').trim();
    if (trimmed.length < 2 || trimmed.length > 300) {
      setError(t('aiInputError'));
      return;
    }

    const currentRequestId = ++requestIdRef.current;
    setError('');
    setLoading(true);

    try {
      const data = await apiFetch('/ai/ask', {
        method: 'POST',
        body: JSON.stringify({ question: trimmed }),
      });
      if (requestIdRef.current === currentRequestId) {
        setResult(data);
      }
    } catch (err) {
      if (requestIdRef.current === currentRequestId) {
        setError(err.message);
      }
    } finally {
      if (requestIdRef.current === currentRequestId) {
        setLoading(false);
      }
    }
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    submitQuestion(question);
  }

  function handleStarterClick(starterText) {
    setQuestion(starterText);
    submitQuestion(starterText);
  }

  return (
    <div
      className="mw-ai-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        className="mw-ai-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mw-ai-drawer-title"
      >
        <div className="mw-ai-header">
          <h2 id="mw-ai-drawer-title">{t('aiDrawerTitle')}</h2>
          <button
            type="button"
            className="mw-button"
            onClick={onClose}
            aria-label={t('closeLabel')}
          >
            {t('closeLabel')}
          </button>
        </div>

        <div className="mw-ai-banner" role="note">
          {t('aiGroundedBanner')}
        </div>

        <div className="mw-ai-starters">
          {starters.map((starter) => (
            <button
              key={starter}
              type="button"
              className="mw-button"
              disabled={loading}
              onClick={() => handleStarterClick(starter)}
            >
              {starter}
            </button>
          ))}
        </div>

        <form className="mw-ai-form" onSubmit={handleFormSubmit} noValidate>
          <input
            ref={inputRef}
            type="text"
            className="mw-ai-input"
            value={question}
            minLength={2}
            maxLength={300}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={t('aiPlaceholder')}
            aria-label={t('aiDrawerTitle')}
            disabled={loading}
          />
          <button
            type="submit"
            className="mw-button mw-button-primary"
            disabled={loading}
          >
            {loading ? t('aiAsking') : t('aiAskButton')}
          </button>
        </form>

        {error && (
          <div className="mw-message-box mw-error-box" role="alert">
            {error}
          </div>
        )}

        {loading && (
          <div className="mw-empty-state" role="status">
            {t('aiAsking')}
          </div>
        )}

        {!loading && result && (
          <div className="mw-ai-result">
            <div>
              <span
                className={
                  result.mode === 'ai-grounded'
                    ? 'mw-status-badge mw-status-approved'
                    : 'mw-status-badge mw-status-account'
                }
              >
                {result.mode === 'ai-grounded' ? t('aiModeAi') : t('aiModeLocal')}
              </span>
            </div>

            <p className="mw-ai-answer">{result.answer}</p>

            {Array.isArray(result.sources) && result.sources.length > 0 && (
              <div>
                <h3 className="mw-ai-section-title">{t('aiSourcesHeading')}</h3>
                <ul className="mw-ai-sources">
                  {result.sources.map((src) => (
                    <li key={src.slug} className="mw-ai-source-item">
                      <Link
                        to={`/games/${src.slug}`}
                        className="mw-article-link"
                        onClick={onClose}
                      >
                        {src.title}
                      </Link>
                      <span className="mw-ai-source-meta">
                        {[src.releaseYear, src.developer, src.genre].filter(Boolean).join(' · ')}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {Array.isArray(result.suggestedLinks) && result.suggestedLinks.length > 0 && (
              <div>
                <h3 className="mw-ai-section-title">{t('aiLinksHeading')}</h3>
                <div className="mw-ai-links">
                  {result.suggestedLinks.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      className="mw-ai-link-chip"
                      onClick={onClose}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
