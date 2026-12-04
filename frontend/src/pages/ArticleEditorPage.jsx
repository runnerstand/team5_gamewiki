import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import WikiMarkdown from '../components/WikiMarkdown.jsx';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';

const EMPTY_FORM = {
  title: '',
  subtitle: '',
  developer: '',
  publisher: '',
  director: '',
  composer: '',
  releaseYear: '2024',
  genre: '',
  platforms: '',
  engine: '',
  modes: '',
  coverImage: '',
  coverCaption: '',
  summary: '',
  content: '',
  editSummary: '',
};

function isValidHttpUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function mapGameToForm(game) {
  return {
    title: game.title || '',
    subtitle: game.subtitle || '',
    developer: game.developer || '',
    publisher: game.publisher || '',
    director: game.director || '',
    composer: game.composer || '',
    releaseYear: String(game.releaseYear || ''),
    genre: game.genre?._id || '',
    platforms: Array.isArray(game.platforms) ? game.platforms.join(', ') : '',
    engine: game.engine || '',
    modes: game.modes || '',
    coverImage: game.coverImage || '',
    coverCaption: game.coverCaption || '',
    summary: game.summary || '',
    content: game.content || '',
    editSummary: '',
  };
}

function validateForm(form, isEdit) {
  if (!form.title.trim()) return 'Title is required.';
  if (!form.developer.trim()) return 'Developer is required.';
  const year = Number(form.releaseYear);
  if (!Number.isInteger(year) || year < 1950 || year > 2100) {
    return 'Release year must be an integer between 1950 and 2100.';
  }
  if (!form.genre) return 'Genre is required.';
  if (form.coverImage.trim() && !isValidHttpUrl(form.coverImage)) {
    return 'Cover image must be a valid http:// or https:// URL.';
  }
  if (form.coverCaption.trim().length > 200) {
    return 'Cover caption must be at most 200 characters.';
  }
  const summaryLen = form.summary.trim().length;
  if (summaryLen === 0 || summaryLen > 500) {
    return 'Summary is required and must be at most 500 characters.';
  }
  if (!form.content.trim()) return 'Article content is required.';
  if (isEdit) {
    const editSummaryLen = form.editSummary.trim().length;
    if (editSummaryLen === 0 || editSummaryLen > 200) {
      return 'Edit summary is required and must be at most 200 characters.';
    }
  }
  return '';
}

export default function ArticleEditorPage({ games, genres, onArticlesChanged }) {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(slug);
  const initialTitle = isEdit ? '' : searchParams.get('title') || '';
  const navigate = useNavigate();
  const { user, authLoading } = useAuth();

  const [form, setForm] = useState(EMPTY_FORM);
  const [genreList, setGenreList] = useState([]);
  const [baseVersion, setBaseVersion] = useState(1);
  const [previewMode, setPreviewMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [conflict, setConflict] = useState(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  useEffect(() => {
    setPreviewFailed(false);
  }, [form.coverImage]);

  useEffect(() => {
    if (authLoading || !user) {
      return;
    }

    let active = true;
    setLoading(true);
    setLoadError('');
    setError('');
    setNotice('');
    setConflict(null);
    setPreviewMode(false);
    setBaseVersion(1);

    const requests = [apiFetch('/genres')];
    if (isEdit) {
      requests.push(apiFetch(`/games/${slug}`));
    }

    Promise.all(requests)
      .then(([loadedGenres, loadedGame]) => {
        if (!active) return;
        setGenreList(loadedGenres);
        if (isEdit) {
          setForm(mapGameToForm(loadedGame));
          setBaseVersion(loadedGame.version || 1);
        } else {
          setForm({
            ...EMPTY_FORM,
            title: initialTitle,
            genre: loadedGenres[0]?._id || '',
          });
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err.message);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authLoading, user, isEdit, slug, initialTitle]);

  function updateField(field) {
    return (event) => {
      setForm((prev) => ({ ...prev, [field]: event.target.value }));
    };
  }

  function handleReloadLatestVersion() {
    if (!conflict) return;
    setBaseVersion(conflict.serverVersion);
    setPreviewMode(false);
    setError('');
    setConflict((prev) => (prev ? { ...prev, reapplied: true } : null));
    const actionLabel = user?.role === 'admin' ? 'Publish changes' : 'Submit edit for review';
    setNotice(
      `Base version updated to v${conflict.serverVersion}. Merge any changes from the server box below and click ${actionLabel}.`
    );
  }

  function handleLoadServerCopy() {
    if (!conflict) return;
    setForm(mapGameToForm(conflict.serverGame));
    setBaseVersion(conflict.serverVersion);
    setConflict(null);
    setPreviewMode(false);
    setError('');
    setNotice(`Loaded server revision v${conflict.serverVersion} into the editor.`);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validationError = validateForm(form, isEdit);
    if (validationError) {
      setError(validationError);
      return;
    }

    const payload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      developer: form.developer.trim(),
      publisher: form.publisher.trim(),
      director: form.director.trim(),
      composer: form.composer.trim(),
      releaseYear: Number(form.releaseYear),
      genre: form.genre,
      platforms: form.platforms
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      engine: form.engine.trim(),
      modes: form.modes.trim(),
      coverImage: form.coverImage.trim(),
      coverCaption: form.coverCaption.trim(),
      summary: form.summary.trim(),
      content: form.content,
    };

    setError('');
    setNotice('');
    setSubmitting(true);

    try {
      if (isEdit) {
        const result = await apiFetch(`/games/${slug}`, {
          method: 'PUT',
          body: JSON.stringify({
            ...payload,
            baseVersion,
            editSummary: form.editSummary.trim(),
          }),
        });

        setConflict(null);
        if (result.applied) {
          await onArticlesChanged();
          navigate(`/games/${result.game.slug}`);
          return;
        }

        setNotice(
          'Your edit has been submitted to the admin review queue and will appear live once approved.'
        );
        setForm((prev) => ({ ...prev, editSummary: '' }));
      } else {
        const result = await apiFetch('/games', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await onArticlesChanged();
        navigate(`/games/${result.game.slug}`);
      }
    } catch (err) {
      if (err.status === 409 && err.data?.serverGame) {
        setConflict({
          serverVersion: err.data.serverVersion,
          serverGame: err.data.serverGame,
          reapplied: false,
        });
        setPreviewMode(false);
        setError('');
      } else {
        setError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main className="mw-sheet">
          <div className="mw-empty-state">Checking session...</div>
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main className="mw-sheet">
          <div className="mw-tabs">
            <span className="mw-tab active">Edit</span>
            <Link to="/" className="mw-tab-link">
              Main Page
            </Link>
          </div>
          <h1 className="mw-article-title">Permission error</h1>
          <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>
          <div className="mw-message-box mw-warning-box">
            <p>You must be logged in to create or edit encyclopedia articles.</p>
            <p>
              <Link to="/login">Log in</Link> or <Link to="/register">create an account</Link> to
              continue.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const trimmedCoverImage = form.coverImage.trim();
  const hasValidCoverUrl = isValidHttpUrl(trimmedCoverImage);

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">{isEdit ? `Editing ${form.title || slug}` : 'New article'}</span>
          <div className="mw-tabs-group">
            {isEdit && (
              <Link to={`/games/${slug}`} className="mw-tab-link">
                Read
              </Link>
            )}
            <Link to="/" className="mw-tab-link">
              All articles
            </Link>
          </div>
        </div>

        <h1 className="mw-article-title">
          {isEdit ? `Editing ${form.title || slug}` : 'Create new encyclopedia article'}
        </h1>
        <p className="mw-tagline-sub">
          From GameVault, the free video game encyclopedia
          {isEdit ? ` · Base revision v${baseVersion}` : ''}
        </p>

        {loading ? (
          <div className="mw-empty-state">Loading editor...</div>
        ) : loadError ? (
          <div className="mw-message-box mw-error-box" role="alert">
            <p>Could not load article for editing ({loadError}).</p>
            <p>
              <Link to="/">Return to Main Page</Link>
            </p>
          </div>
        ) : (
          <>
            {conflict && (
              <section className="mw-message-box mw-warning-box" role="alert">
                <h2 className="mw-conflict-heading">
                  {conflict.reapplied
                    ? `Base version updated to v${conflict.serverVersion} — merge and save below`
                    : `Edit conflict (server is at version ${conflict.serverVersion})`}
                </h2>
                <p>
                  Someone else saved a newer revision while you were editing. Compare your unsaved
                  text with the latest server copy before saving.
                </p>
                <div className="mw-conflict-grid">
                  <div className="mw-conflict-pane">
                    <h3>Latest saved version on server (v{conflict.serverVersion})</h3>
                    <p className="mw-conflict-meta">
                      Title: {conflict.serverGame.title} &middot; Developer:{' '}
                      {conflict.serverGame.developer} &middot; Genre:{' '}
                      {conflict.serverGame.genre?.name} &middot; Year:{' '}
                      {conflict.serverGame.releaseYear}
                    </p>
                    <p className="mw-conflict-meta">
                      Summary: {conflict.serverGame.summary}
                    </p>
                    <textarea
                      readOnly
                      rows={10}
                      className="mw-conflict-textarea"
                      value={conflict.serverGame.content}
                    />
                  </div>
                  <div className="mw-conflict-pane">
                    <h3>Your unsaved text</h3>
                    <p className="mw-conflict-meta">
                      Title: {form.title} &middot; Developer: {form.developer} &middot; Year:{' '}
                      {form.releaseYear}
                    </p>
                    <p className="mw-conflict-meta">Summary: {form.summary}</p>
                    <textarea
                      readOnly
                      rows={10}
                      className="mw-conflict-textarea"
                      value={form.content}
                    />
                  </div>
                </div>
                <div className="mw-form-actions">
                  {!conflict.reapplied && (
                    <button
                      type="button"
                      className="mw-button mw-button-primary"
                      onClick={handleReloadLatestVersion}
                    >
                      Reload latest version and re-apply
                    </button>
                  )}
                  <button
                    type="button"
                    className="mw-button"
                    onClick={handleLoadServerCopy}
                  >
                    Discard my edits and load server copy
                  </button>
                </div>
              </section>
            )}

            {notice && (
              <div className="mw-message-box mw-notice-box" role="status">
                <p>{notice}</p>
                {isEdit && (
                  <p>
                    <Link to={`/games/${slug}`}>Return to {form.title || slug}</Link>
                  </p>
                )}
              </div>
            )}

            {error && (
              <div className="mw-message-box mw-error-box" role="alert">
                {error}
              </div>
            )}

            <form className="mw-editor-form" onSubmit={handleSubmit} noValidate>
              <fieldset className="mw-fieldset">
                <legend>Infobox metadata</legend>
                <div className="mw-form-grid">
                  <div className="mw-form-field">
                    <label htmlFor="ed-title">Title *</label>
                    <input
                      id="ed-title"
                      type="text"
                      value={form.title}
                      onChange={updateField('title')}
                    />
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-subtitle">Subtitle</label>
                    <input
                      id="ed-subtitle"
                      type="text"
                      value={form.subtitle}
                      onChange={updateField('subtitle')}
                      placeholder="e.g. 2022 action role-playing video game"
                    />
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-developer">Developer *</label>
                    <input
                      id="ed-developer"
                      type="text"
                      value={form.developer}
                      onChange={updateField('developer')}
                    />
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-publisher">Publisher</label>
                    <input
                      id="ed-publisher"
                      type="text"
                      value={form.publisher}
                      onChange={updateField('publisher')}
                    />
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-director">Director</label>
                    <input
                      id="ed-director"
                      type="text"
                      value={form.director}
                      onChange={updateField('director')}
                    />
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-composer">Composer</label>
                    <input
                      id="ed-composer"
                      type="text"
                      value={form.composer}
                      onChange={updateField('composer')}
                    />
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-year">Release year *</label>
                    <input
                      id="ed-year"
                      type="number"
                      min={1950}
                      max={2100}
                      value={form.releaseYear}
                      onChange={updateField('releaseYear')}
                    />
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-genre">Genre *</label>
                    <select id="ed-genre" value={form.genre} onChange={updateField('genre')}>
                      <option value="">Select genre</option>
                      {genreList.map((g) => (
                        <option key={g._id} value={g._id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-platforms">Platforms (comma-separated)</label>
                    <input
                      id="ed-platforms"
                      type="text"
                      value={form.platforms}
                      onChange={updateField('platforms')}
                      placeholder="PC, PlayStation 5, Nintendo Switch"
                    />
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-engine">Engine</label>
                    <input
                      id="ed-engine"
                      type="text"
                      value={form.engine}
                      onChange={updateField('engine')}
                    />
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-modes">Modes</label>
                    <input
                      id="ed-modes"
                      type="text"
                      value={form.modes}
                      onChange={updateField('modes')}
                      placeholder="Single-player, multiplayer"
                    />
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-cover-image">Cover image URL</label>
                    <input
                      id="ed-cover-image"
                      type="url"
                      value={form.coverImage}
                      onChange={updateField('coverImage')}
                      placeholder="https://..."
                    />
                  </div>

                  <div className="mw-form-field">
                    <label htmlFor="ed-cover-caption">Cover caption</label>
                    <input
                      id="ed-cover-caption"
                      type="text"
                      maxLength={200}
                      value={form.coverCaption}
                      onChange={updateField('coverCaption')}
                      placeholder="e.g. North American cover art"
                    />
                  </div>
                </div>

                {hasValidCoverUrl && (
                  <div className="mw-cover-preview">
                    {previewFailed ? (
                      <p className="mw-cover-preview-error">
                        Could not load cover image preview from that URL.
                      </p>
                    ) : (
                      <figure className="mw-cover-preview-figure">
                        <img
                          src={trimmedCoverImage}
                          alt={form.coverCaption.trim() || form.title.trim() || 'Cover preview'}
                          onError={() => setPreviewFailed(true)}
                        />
                        {form.coverCaption.trim() && (
                          <figcaption>{form.coverCaption.trim()}</figcaption>
                        )}
                      </figure>
                    )}
                  </div>
                )}

                <div className="mw-form-field">
                  <label htmlFor="ed-summary">Lead summary * (max 500 characters)</label>
                  <textarea
                    id="ed-summary"
                    rows={3}
                    maxLength={500}
                    value={form.summary}
                    onChange={updateField('summary')}
                  />
                </div>
              </fieldset>

              <fieldset className="mw-fieldset">
                <legend>Article body (Markdown and [[Wikilinks]])</legend>
                <p className="mw-editor-hint">
                  Embed captioned images with <code>![Caption](https://...)</code>. Maintain a
                  neutral, factual encyclopedic tone with no gameplay walkthroughs or strategy
                  guides.
                </p>
                <div className="mw-editor-tabs">
                  <button
                    type="button"
                    className={!previewMode ? 'mw-button mw-button-active' : 'mw-button'}
                    onClick={() => setPreviewMode(false)}
                  >
                    Write
                  </button>
                  <button
                    type="button"
                    className={previewMode ? 'mw-button mw-button-active' : 'mw-button'}
                    onClick={() => setPreviewMode(true)}
                  >
                    Preview
                  </button>
                </div>

                {previewMode ? (
                  <div className="mw-preview-box mw-article-section">
                    <WikiMarkdown
                      content={form.content}
                      games={games}
                      user={user}
                      spoilerFree={false}
                    />
                  </div>
                ) : (
                  <textarea
                    id="ed-content"
                    rows={14}
                    className="mw-editor-textarea"
                    value={form.content}
                    onChange={updateField('content')}
                    placeholder={
                      '## Gameplay\n\nWrite article sections in Markdown. Link other articles using [[Title]].'
                    }
                  />
                )}
                <p className="mw-editor-hint">
                  Headings matching ## Plot, ## Lore, or ## Setting and plot are automatically
                  protected in Spoiler-free mode.
                </p>
              </fieldset>

              {isEdit && (
                <div className="mw-form-field">
                  <label htmlFor="ed-edit-summary">Edit summary * (max 200 characters)</label>
                  <input
                    id="ed-edit-summary"
                    type="text"
                    maxLength={200}
                    value={form.editSummary}
                    onChange={updateField('editSummary')}
                    placeholder="Briefly describe what you changed and why"
                  />
                </div>
              )}

              <div className="mw-form-actions">
                <button
                  type="submit"
                  className="mw-button mw-button-primary"
                  disabled={submitting}
                >
                  {submitting
                    ? 'Saving...'
                    : isEdit
                      ? user.role === 'admin'
                        ? 'Publish changes'
                        : 'Submit edit for review'
                      : 'Create article'}
                </button>
                <Link to={isEdit ? `/games/${slug}` : '/'} className="mw-button">
                  Cancel
                </Link>
              </div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
