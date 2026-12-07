import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import CoverImageModal, { isValidCoverUrl } from '../components/CoverImageModal.jsx';
import EditConflictBox from '../components/EditConflictBox.jsx';
import TagSelectBox from '../components/TagSelectBox.jsx';
import VisualEditorToolbar from '../components/VisualEditorToolbar.jsx';
import WikiMarkdown from '../components/WikiMarkdown.jsx';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch } from '../lib/api.js';

const STANDARD_PLATFORMS = [
  'PC',
  'PlayStation 5',
  'PlayStation 4',
  'PlayStation 3',
  'Xbox Series X/S',
  'Xbox One',
  'Xbox 360',
  'Nintendo Switch',
  'NES',
  'SNES',
  'iOS',
  'Android',
];

const STANDARD_MODES = [
  'Single-player',
  'Multiplayer',
  'Cooperative multiplayer',
  'MMO',
];

const HISTORY_LIMIT = 60;

const EMPTY_FORM = {
  title: '',
  subtitle: '',
  developer: '',
  publisher: '',
  director: '',
  composer: '',
  releaseYear: '2024',
  genre: '',
  selectedPlatforms: [],
  engine: '',
  selectedModes: [],
  coverImage: '',
  coverCaption: '',
  hasSpoilers: false,
  summary: '',
  content: '',
  editSummary: '',
};

function normalizeTagList(rawItems, standardOptions) {
  const standardLookup = new Map(standardOptions.map((item) => [item.toLowerCase(), item]));
  const seen = new Set();
  const result = [];

  for (const raw of rawItems) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(standardLookup.get(key) || trimmed);
  }

  return result;
}

function parseModesString(modesValue) {
  if (!modesValue) return [];
  const rawParts = Array.isArray(modesValue) ? modesValue : String(modesValue).split(',');
  return normalizeTagList(rawParts, STANDARD_MODES);
}

function mapGameToForm(game) {
  const rawPlatforms = Array.isArray(game.platforms) ? game.platforms : [];
  return {
    title: game.title || '',
    subtitle: game.subtitle || '',
    developer: game.developer || '',
    publisher: game.publisher || '',
    director: game.director || '',
    composer: game.composer || '',
    releaseYear: String(game.releaseYear || ''),
    genre: game.genre?._id || '',
    selectedPlatforms: normalizeTagList(rawPlatforms, STANDARD_PLATFORMS),
    engine: game.engine || '',
    selectedModes: parseModesString(game.modes),
    coverImage: game.coverImage || '',
    coverCaption: game.coverCaption || '',
    hasSpoilers: Boolean(game.hasSpoilers),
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
  if (form.coverImage.trim() && !isValidCoverUrl(form.coverImage)) {
    return 'Cover image must be an uploaded image or a valid http:// or https:// URL.';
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

function stripInlineMarkdown(text) {
  return text
    .replace(/^(#{1,6})\s+/gm, '')
    .replace(/^(\s*)(?:[-*+]|\d+\.)\s+/gm, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1');
}

export default function ArticleEditorPage({ games = [], genres, onArticlesChanged }) {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(slug);
  const initialTitle = isEdit ? '' : searchParams.get('title') || '';
  const navigate = useNavigate();
  const { user, authLoading } = useAuth();
  const { t } = usePreferences();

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

  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);

  const contentTextareaRef = useRef(null);
  const pendingSelectionRef = useRef(null);
  const savedSelectionRef = useRef(null);

  useEffect(() => {
    document.title = isEdit
      ? `Editing ${form.title || slug} - GameVault`
      : 'Create article - GameVault';
  }, [isEdit, form.title, slug]);

  useEffect(() => {
    if (!pendingSelectionRef.current) {
      return;
    }
    const { start, end } = pendingSelectionRef.current;
    pendingSelectionRef.current = null;
    const textarea = contentTextareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.focus();
    textarea.setSelectionRange(start, end);
  }, [form.content]);

  useEffect(() => {
    if (authLoading || !user) {
      return;
    }

    let active = true;
    setLoading(true);
    setForm(EMPTY_FORM);
    setLoadError('');
    setError('');
    setNotice('');
    setConflict(null);
    setPreviewMode(false);
    setBaseVersion(1);
    setUndoStack([]);
    setRedoStack([]);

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
        setForm(EMPTY_FORM);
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

  function commitContentChange(nextContent, nextSelection = null) {
    if (nextContent === form.content) {
      return;
    }
    setUndoStack((prev) => [...prev.slice(-(HISTORY_LIMIT - 1)), form.content]);
    setRedoStack([]);
    if (nextSelection) {
      pendingSelectionRef.current = nextSelection;
    }
    setForm((prev) => ({ ...prev, content: nextContent }));
  }

  function handleContentChange(event) {
    commitContentChange(event.target.value);
  }

  function handleUndo() {
    if (undoStack.length === 0) {
      return;
    }
    const previousContent = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev.slice(-(HISTORY_LIMIT - 1)), form.content]);
    setForm((prev) => ({ ...prev, content: previousContent }));
    contentTextareaRef.current?.focus();
  }

  function handleRedo() {
    if (redoStack.length === 0) {
      return;
    }
    const nextContent = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev.slice(-(HISTORY_LIMIT - 1)), form.content]);
    setForm((prev) => ({ ...prev, content: nextContent }));
    contentTextareaRef.current?.focus();
  }

  function getSelectionBounds() {
    const textarea = contentTextareaRef.current;
    const currentValue = form.content;
    if (!textarea) {
      return { start: currentValue.length, end: currentValue.length };
    }
    return {
      start: textarea.selectionStart ?? currentValue.length,
      end: textarea.selectionEnd ?? currentValue.length,
    };
  }

  function insertMarkdownSyntax(before, after = '', placeholder = '', requireLineStart = false) {
    const currentValue = form.content;
    const { start, end } = getSelectionBounds();
    const selected = currentValue.slice(start, end);
    const linePrefix =
      requireLineStart && start > 0 && currentValue[start - 1] !== '\n' ? '\n' : '';
    const inner = selected || placeholder;
    const fullBefore = `${linePrefix}${before}`;
    const insertion = `${fullBefore}${inner}${after}`;
    const nextValue = currentValue.slice(0, start) + insertion + currentValue.slice(end);
    const cursorStart = start + fullBefore.length;
    const cursorEnd = cursorStart + inner.length;

    commitContentChange(nextValue, { start: cursorStart, end: cursorEnd });
  }

  function applyHeading(level) {
    const currentValue = form.content;
    const { start, end } = getSelectionBounds();
    const lineStart = start === 0 ? 0 : currentValue.lastIndexOf('\n', start - 1) + 1;
    const rawLineEnd = currentValue.indexOf('\n', end);
    const lineEnd = rawLineEnd === -1 ? currentValue.length : rawLineEnd;
    const block = currentValue.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    const prefix = level > 0 ? `${'#'.repeat(level)} ` : '';
    const placeholder = level === 2 ? 'Section heading' : level === 3 ? 'Subsection heading' : '';

    let nextBlock;
    let cursorStart;
    let cursorEnd;

    if (lines.length === 1 && !lines[0].trim() && level > 0) {
      nextBlock = `${prefix}${placeholder}`;
      cursorStart = lineStart + prefix.length;
      cursorEnd = cursorStart + placeholder.length;
    } else {
      const transformed = lines.map((line) => {
        const cleaned = line.replace(/^#{1,6}\s*/, '');
        return prefix ? `${prefix}${cleaned}` : cleaned;
      });
      nextBlock = transformed.join('\n');
      cursorStart = lineStart;
      cursorEnd = lineStart + nextBlock.length;
    }

    const nextValue = currentValue.slice(0, lineStart) + nextBlock + currentValue.slice(lineEnd);
    commitContentChange(nextValue, { start: cursorStart, end: cursorEnd });
  }

  function applyList(kind) {
    const currentValue = form.content;
    const { start, end } = getSelectionBounds();
    const lineStart = start === 0 ? 0 : currentValue.lastIndexOf('\n', start - 1) + 1;
    const rawLineEnd = currentValue.indexOf('\n', end);
    const lineEnd = rawLineEnd === -1 ? currentValue.length : rawLineEnd;
    const block = currentValue.slice(lineStart, lineEnd);
    const lines = block.split('\n');

    let nextBlock;
    let cursorStart;
    let cursorEnd;

    if (lines.length === 1 && !lines[0].trim()) {
      const marker = kind === 'numbered' ? '1. ' : '- ';
      const placeholder = 'List item';
      nextBlock = `${marker}${placeholder}`;
      cursorStart = lineStart + marker.length;
      cursorEnd = cursorStart + placeholder.length;
    } else {
      let itemIndex = 0;
      const transformed = lines.map((line) => {
        const cleaned = line.replace(/^(\s*)(?:[-*+]|\d+\.)\s+/, '$1');
        itemIndex += 1;
        const marker = kind === 'numbered' ? `${itemIndex}. ` : '- ';
        return `${marker}${cleaned}`;
      });
      nextBlock = transformed.join('\n');
      cursorStart = lineStart;
      cursorEnd = lineStart + nextBlock.length;
    }

    const nextValue = currentValue.slice(0, lineStart) + nextBlock + currentValue.slice(lineEnd);
    commitContentChange(nextValue, { start: cursorStart, end: cursorEnd });
  }

  function handleClearFormatting() {
    const currentValue = form.content;
    const { start, end } = getSelectionBounds();
    let rangeStart = start;
    let rangeEnd = end;

    if (rangeStart === rangeEnd) {
      rangeStart = start === 0 ? 0 : currentValue.lastIndexOf('\n', start - 1) + 1;
      const rawLineEnd = currentValue.indexOf('\n', end);
      rangeEnd = rawLineEnd === -1 ? currentValue.length : rawLineEnd;
    }

    const targetSlice = currentValue.slice(rangeStart, rangeEnd);
    const cleaned = stripInlineMarkdown(targetSlice);
    const nextValue = currentValue.slice(0, rangeStart) + cleaned + currentValue.slice(rangeEnd);
    commitContentChange(nextValue, { start: rangeStart, end: rangeStart + cleaned.length });
  }

  function handlePrepareLinkPicker() {
    const bounds = getSelectionBounds();
    savedSelectionRef.current = bounds;
    return form.content.slice(bounds.start, bounds.end).trim();
  }

  function handleInsertWikiLink(targetTitle) {
    const cleanTarget = String(targetTitle || '').trim();
    if (!cleanTarget) {
      return;
    }
    const currentValue = form.content;
    const { start, end } = savedSelectionRef.current || getSelectionBounds();
    savedSelectionRef.current = null;
    const selected = currentValue.slice(start, end);
    const trimmedSelected = selected.trim();
    const insertion =
      trimmedSelected && trimmedSelected.toLowerCase() !== cleanTarget.toLowerCase()
        ? `[[${cleanTarget}|${trimmedSelected}]]`
        : `[[${cleanTarget}]]`;

    const nextValue = currentValue.slice(0, start) + insertion + currentValue.slice(end);
    const cursorEnd = start + insertion.length;
    commitContentChange(nextValue, { start: cursorEnd, end: cursorEnd });
  }

  function handleTextareaKeyDown(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) {
      return;
    }
    const lowerKey = event.key.toLowerCase();
    if (lowerKey === 'b') {
      event.preventDefault();
      insertMarkdownSyntax('**', '**', 'bold text');
    } else if (lowerKey === 'i') {
      event.preventDefault();
      insertMarkdownSyntax('*', '*', 'italic text');
    }
  }

  function handleChangeCover({ coverImage, coverCaption }) {
    setForm((prev) => ({
      ...prev,
      coverImage,
      coverCaption,
    }));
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
    setUndoStack([]);
    setRedoStack([]);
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

    const platforms = normalizeTagList(form.selectedPlatforms, STANDARD_PLATFORMS);
    const modes = normalizeTagList(form.selectedModes, STANDARD_MODES).join(', ');

    const payload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      developer: form.developer.trim(),
      publisher: form.publisher.trim(),
      director: form.director.trim(),
      composer: form.composer.trim(),
      releaseYear: Number(form.releaseYear),
      genre: form.genre,
      platforms,
      engine: form.engine.trim(),
      modes,
      coverImage: form.coverImage.trim(),
      coverCaption: form.coverCaption.trim(),
      hasSpoilers: Boolean(form.hasSpoilers),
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

        setNotice(result.message || 'Your edit has been submitted for review.');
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

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">
            {isEdit ? `Editing ${form.title || slug}` : 'New article'}
          </span>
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
            <EditConflictBox
              conflict={conflict}
              form={form}
              onReloadLatest={handleReloadLatestVersion}
              onLoadServerCopy={handleLoadServerCopy}
            />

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
                    <select
                      id="ed-genre"
                      className="mw-select-box"
                      value={form.genre}
                      onChange={updateField('genre')}
                    >
                      <option value="">Select genre</option>
                      {genreList.map((g) => (
                        <option key={g._id} value={g._id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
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

                  <TagSelectBox
                    id="ed-platforms"
                    label="Platforms"
                    options={STANDARD_PLATFORMS}
                    selected={form.selectedPlatforms}
                    onChange={(next) => setForm((prev) => ({ ...prev, selectedPlatforms: next }))}
                    placeholder="Select platforms..."
                    customPlaceholder="Add other platform..."
                    addButtonLabel="Add"
                  />

                  <TagSelectBox
                    id="ed-modes"
                    label="Modes"
                    options={STANDARD_MODES}
                    selected={form.selectedModes}
                    onChange={(next) => setForm((prev) => ({ ...prev, selectedModes: next }))}
                    placeholder="Select modes..."
                    customPlaceholder="Add other mode..."
                    addButtonLabel="Add"
                  />
                </div>

                <CoverImageModal
                  coverImage={form.coverImage}
                  coverCaption={form.coverCaption}
                  articleTitle={form.title}
                  onChangeCover={handleChangeCover}
                />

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

                <label className="mw-checkbox-field" htmlFor="ed-has-spoilers">
                  <input
                    id="ed-has-spoilers"
                    type="checkbox"
                    checked={form.hasSpoilers}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, hasSpoilers: event.target.checked }))
                    }
                  />
                  <span>Contains major plot or ending spoilers</span>
                </label>
              </fieldset>

              <fieldset className="mw-fieldset">
                <legend>Article body (Markdown and [[Wikilinks]])</legend>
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
                    <WikiMarkdown content={form.content} games={games} user={user} />
                  </div>
                ) : (
                  <>
                    <VisualEditorToolbar
                      games={games}
                      canUndo={undoStack.length > 0}
                      canRedo={redoStack.length > 0}
                      onUndo={handleUndo}
                      onRedo={handleRedo}
                      onApplyHeading={applyHeading}
                      onWrapInline={insertMarkdownSyntax}
                      onClearFormatting={handleClearFormatting}
                      onOpenLinkPicker={handlePrepareLinkPicker}
                      onInsertWikiLink={handleInsertWikiLink}
                      onApplyList={applyList}
                      onInsertSnippet={insertMarkdownSyntax}
                    />

                    <p className="mw-editor-hint">
                      Maintain a neutral, factual encyclopedic tone documenting gameplay systems,
                      development history, and reception with no walkthroughs or strategy guides.
                    </p>

                    <textarea
                      ref={contentTextareaRef}
                      id="ed-content"
                      rows={14}
                      className="mw-editor-textarea"
                      value={form.content}
                      onChange={handleContentChange}
                      onKeyDown={handleTextareaKeyDown}
                      placeholder={
                        '## Gameplay\n\nWrite article sections in Markdown. Link other articles using [[Title]].'
                      }
                    />
                  </>
                )}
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
                  {t('cancelLabel')}
                </Link>
              </div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
