import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import TagSelectBox from '../components/TagSelectBox.jsx';
import WikiMarkdown from '../components/WikiMarkdown.jsx';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch, resolveMediaUrl } from '../lib/api.js';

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

const LOCAL_UPLOAD_RE = /^\/uploads\/[a-zA-Z0-9_-]+\.(?:jpg|png)$/;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png'];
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

function isValidCoverUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return false;
  return isValidHttpUrl(trimmed) || LOCAL_UPLOAD_RE.test(trimmed);
}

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
  const [cardPreviewFailed, setCardPreviewFailed] = useState(false);

  const [coverModalOpen, setCoverModalOpen] = useState(false);
  const [draftCoverUrl, setDraftCoverUrl] = useState('');
  const [draftCoverCaption, setDraftCoverCaption] = useState('');
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverUploadError, setCoverUploadError] = useState('');
  const [coverDragActive, setCoverDragActive] = useState(false);
  const [modalPreviewFailed, setModalPreviewFailed] = useState(false);

  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [openMenu, setOpenMenu] = useState('');
  const [linkQuery, setLinkQuery] = useState('');

  const contentTextareaRef = useRef(null);
  const pendingSelectionRef = useRef(null);
  const savedSelectionRef = useRef({ start: 0, end: 0 });
  const toolbarRef = useRef(null);
  const fileInputRef = useRef(null);
  const linkSearchInputRef = useRef(null);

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
    setCardPreviewFailed(false);
  }, [form.coverImage]);

  useEffect(() => {
    setModalPreviewFailed(false);
  }, [draftCoverUrl]);

  useEffect(() => {
    if (!openMenu) {
      return undefined;
    }

    if (openMenu === 'link') {
      linkSearchInputRef.current?.focus();
    }

    function handlePointerDown(event) {
      if (toolbarRef.current && !toolbarRef.current.contains(event.target)) {
        setOpenMenu('');
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpenMenu('');
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  useEffect(() => {
    if (!coverModalOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setCoverModalOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [coverModalOpen]);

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
    setUndoStack([]);
    setRedoStack([]);
    setOpenMenu('');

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

    setOpenMenu('');
    commitContentChange(nextValue, { start: cursorStart, end: cursorEnd });
  }

  function applyHeading(level) {
    const currentValue = form.content;
    const { start, end } = getSelectionBounds();
    const lineStart = currentValue.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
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
    setOpenMenu('');
    commitContentChange(nextValue, { start: cursorStart, end: cursorEnd });
  }

  function applyList(kind) {
    const currentValue = form.content;
    const { start, end } = getSelectionBounds();
    const lineStart = currentValue.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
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
    setOpenMenu('');
    commitContentChange(nextValue, { start: cursorStart, end: cursorEnd });
  }

  function handleClearFormatting() {
    const currentValue = form.content;
    const { start, end } = getSelectionBounds();
    let rangeStart = start;
    let rangeEnd = end;

    if (rangeStart === rangeEnd) {
      rangeStart = currentValue.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const rawLineEnd = currentValue.indexOf('\n', end);
      rangeEnd = rawLineEnd === -1 ? currentValue.length : rawLineEnd;
    }

    const targetSlice = currentValue.slice(rangeStart, rangeEnd);
    const cleaned = stripInlineMarkdown(targetSlice);
    const nextValue = currentValue.slice(0, rangeStart) + cleaned + currentValue.slice(rangeEnd);
    setOpenMenu('');
    commitContentChange(nextValue, { start: rangeStart, end: rangeStart + cleaned.length });
  }

  function handleToggleLinkPopover() {
    if (openMenu === 'link') {
      setOpenMenu('');
      return;
    }
    const bounds = getSelectionBounds();
    savedSelectionRef.current = bounds;
    const selectedText = form.content.slice(bounds.start, bounds.end).trim();
    setLinkQuery(selectedText);
    setOpenMenu('link');
  }

  function handleInsertWikiLink(targetTitle) {
    const cleanTarget = String(targetTitle || '').trim();
    if (!cleanTarget) {
      return;
    }
    const currentValue = form.content;
    const { start, end } = savedSelectionRef.current;
    const selected = currentValue.slice(start, end);
    const trimmedSelected = selected.trim();
    const insertion =
      trimmedSelected && trimmedSelected.toLowerCase() !== cleanTarget.toLowerCase()
        ? `[[${cleanTarget}|${trimmedSelected}]]`
        : `[[${cleanTarget}]]`;

    const nextValue = currentValue.slice(0, start) + insertion + currentValue.slice(end);
    const cursorEnd = start + insertion.length;
    setOpenMenu('');
    setLinkQuery('');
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

  function openCoverModal() {
    setDraftCoverUrl(form.coverImage);
    setDraftCoverCaption(form.coverCaption);
    setCoverUploadError('');
    setCoverDragActive(false);
    setModalPreviewFailed(false);
    setCoverModalOpen(true);
  }

  function closeCoverModal() {
    if (coverUploading) {
      return;
    }
    setCoverModalOpen(false);
    setCoverDragActive(false);
  }

  async function handleCoverFileUpload(file) {
    if (!file) {
      return;
    }
    const lowerName = String(file.name || '').toLowerCase();
    const hasAllowedExt =
      lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg') || lowerName.endsWith('.png');
    if (!ALLOWED_MIME_TYPES.includes(file.type) && !(file.type === '' && hasAllowedExt)) {
      setCoverUploadError('Only JPEG (.jpg) and PNG (.png) images are allowed.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setCoverUploadError('Cover image must be 2 MB or smaller.');
      return;
    }

    setCoverUploadError('');
    setCoverUploading(true);
    try {
      const formData = new FormData();
      formData.append('cover', file);
      const data = await apiFetch('/uploads/cover', {
        method: 'POST',
        body: formData,
      });
      setDraftCoverUrl(data.url || '');
      setModalPreviewFailed(false);
    } catch (err) {
      setCoverUploadError(err.message);
    } finally {
      setCoverUploading(false);
    }
  }

  function handleCoverFileInputChange(event) {
    const picked = event.target.files?.[0];
    event.target.value = '';
    handleCoverFileUpload(picked);
  }

  function handleCoverDrop(event) {
    event.preventDefault();
    setCoverDragActive(false);
    const dropped = event.dataTransfer?.files?.[0];
    handleCoverFileUpload(dropped);
  }

  function handleApplyCoverModal() {
    const trimmedUrl = draftCoverUrl.trim();
    const trimmedCaption = draftCoverCaption.trim();
    if (trimmedUrl && !isValidCoverUrl(trimmedUrl)) {
      setCoverUploadError(
        'Enter an uploaded image path (/uploads/...) or a valid http:// or https:// URL.'
      );
      return;
    }
    if (trimmedCaption.length > 200) {
      setCoverUploadError('Cover caption must be at most 200 characters.');
      return;
    }
    setForm((prev) => ({
      ...prev,
      coverImage: trimmedUrl,
      coverCaption: trimmedCaption,
    }));
    setCoverModalOpen(false);
  }

  function handleRemoveCover() {
    setForm((prev) => ({
      ...prev,
      coverImage: '',
      coverCaption: '',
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

  const trimmedCoverImage = form.coverImage.trim();
  const hasValidCoverUrl = isValidCoverUrl(trimmedCoverImage);
  const resolvedCardCover = hasValidCoverUrl ? resolveMediaUrl(trimmedCoverImage) : '';

  const trimmedDraftUrl = draftCoverUrl.trim();
  const hasValidDraftCover = isValidCoverUrl(trimmedDraftUrl);
  const resolvedModalCover = hasValidDraftCover ? resolveMediaUrl(trimmedDraftUrl) : '';

  const normalizedLinkNeedle = linkQuery.trim().toLowerCase();
  const matchedLinkGames = (Array.isArray(games) ? games : [])
    .filter((entry) => {
      if (!normalizedLinkNeedle) return true;
      return String(entry.title || '').toLowerCase().includes(normalizedLinkNeedle);
    })
    .slice(0, 8);
  const hasExactLinkMatch = matchedLinkGames.some(
    (entry) => String(entry.title || '').toLowerCase() === normalizedLinkNeedle
  );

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
            {conflict && (
              <section className="mw-message-box mw-warning-box" role="alert">
                <h2 className="mw-conflict-heading">
                  {conflict.reapplied
                    ? `Base version updated to v${conflict.serverVersion}: merge and save below`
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
                    <p className="mw-conflict-meta">Summary: {conflict.serverGame.summary}</p>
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
                  <button type="button" className="mw-button" onClick={handleLoadServerCopy}>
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

                <div className="mw-cover-field-card">
                  <div className="mw-cover-field-thumb">
                    {resolvedCardCover && !cardPreviewFailed ? (
                      <img
                        src={resolvedCardCover}
                        alt={form.coverCaption.trim() || form.title.trim() || 'Cover image'}
                        onError={() => setCardPreviewFailed(true)}
                      />
                    ) : (
                      <span className="mw-cover-field-placeholder">No cover</span>
                    )}
                  </div>
                  <div className="mw-cover-field-info">
                    <span className="mw-control-label">Cover image</span>
                    <p className="mw-cover-field-caption">
                      {trimmedCoverImage
                        ? form.coverCaption.trim() || 'Cover image attached (no caption set).'
                        : 'Upload a .jpg/.png image or paste an image URL for the article infobox.'}
                    </p>
                    {cardPreviewFailed && trimmedCoverImage && (
                      <p className="mw-cover-preview-error">
                        Could not load cover preview from the current image URL.
                      </p>
                    )}
                    <div className="mw-inline-actions">
                      <button type="button" className="mw-button" onClick={openCoverModal}>
                        {t('chooseCoverImage')}
                      </button>
                      {(trimmedCoverImage || form.coverCaption.trim()) && (
                        <button
                          type="button"
                          className="mw-button mw-button-danger"
                          onClick={handleRemoveCover}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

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
                    <div
                      className="mw-ve-toolbar"
                      role="toolbar"
                      aria-label="Article formatting toolbar"
                      ref={toolbarRef}
                    >
                      <div className="mw-ve-group">
                        <button
                          type="button"
                          className="mw-ve-btn"
                          onClick={handleUndo}
                          disabled={undoStack.length === 0}
                          title={t('toolbarUndo')}
                          aria-label={t('toolbarUndo')}
                        >
                          &#8630; {t('toolbarUndo')}
                        </button>
                        <button
                          type="button"
                          className="mw-ve-btn"
                          onClick={handleRedo}
                          disabled={redoStack.length === 0}
                          title={t('toolbarRedo')}
                          aria-label={t('toolbarRedo')}
                        >
                          &#8631; {t('toolbarRedo')}
                        </button>
                      </div>

                      <div className="mw-ve-group">
                        <div className="mw-ve-dropdown-wrap">
                          <button
                            type="button"
                            className={
                              openMenu === 'heading' ? 'mw-ve-btn mw-ve-btn-active' : 'mw-ve-btn'
                            }
                            aria-expanded={openMenu === 'heading'}
                            aria-haspopup="menu"
                            onClick={() =>
                              setOpenMenu((prev) => (prev === 'heading' ? '' : 'heading'))
                            }
                          >
                            {t('toolbarHeading')} &#9662;
                          </button>
                          {openMenu === 'heading' && (
                            <div className="mw-ve-menu" role="menu">
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item"
                                onClick={() => applyHeading(0)}
                              >
                                Paragraph
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item mw-ve-menu-h2"
                                onClick={() => applyHeading(2)}
                              >
                                ## Section
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item mw-ve-menu-h3"
                                onClick={() => applyHeading(3)}
                              >
                                ### Subsection
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="mw-ve-dropdown-wrap">
                          <button
                            type="button"
                            className={
                              openMenu === 'style' ? 'mw-ve-btn mw-ve-btn-active' : 'mw-ve-btn'
                            }
                            aria-expanded={openMenu === 'style'}
                            aria-haspopup="menu"
                            aria-label={t('toolbarTextStyle')}
                            onClick={() =>
                              setOpenMenu((prev) => (prev === 'style' ? '' : 'style'))
                            }
                          >
                            <strong>A</strong> &#9662;
                          </button>
                          {openMenu === 'style' && (
                            <div className="mw-ve-menu" role="menu">
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item"
                                onClick={() => insertMarkdownSyntax('**', '**', 'bold text')}
                              >
                                <span>
                                  <strong>Bold</strong>
                                </span>
                                <kbd className="mw-ve-kbd">Ctrl+B</kbd>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item"
                                onClick={() => insertMarkdownSyntax('*', '*', 'italic text')}
                              >
                                <span>
                                  <em>Italic</em>
                                </span>
                                <kbd className="mw-ve-kbd">Ctrl+I</kbd>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item"
                                onClick={() => insertMarkdownSyntax('~~', '~~', 'strikethrough')}
                              >
                                <span>
                                  <s>Strikethrough</s>
                                </span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item"
                                onClick={() => insertMarkdownSyntax('`', '`', 'code')}
                              >
                                <span>
                                  <code>Code</code>
                                </span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item mw-ve-menu-divider"
                                onClick={handleClearFormatting}
                              >
                                Clear formatting
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mw-ve-group">
                        <div className="mw-ve-dropdown-wrap">
                          <button
                            type="button"
                            className={
                              openMenu === 'link' ? 'mw-ve-btn mw-ve-btn-active' : 'mw-ve-btn'
                            }
                            aria-expanded={openMenu === 'link'}
                            aria-haspopup="dialog"
                            onClick={handleToggleLinkPopover}
                          >
                            [[{t('toolbarWikiLink')}]]
                          </button>
                          {openMenu === 'link' && (
                            <div
                              className="mw-ve-link-popover"
                              role="dialog"
                              aria-label="Insert wiki link"
                            >
                              <input
                                ref={linkSearchInputRef}
                                type="search"
                                className="mw-ve-link-input"
                                value={linkQuery}
                                onChange={(event) => setLinkQuery(event.target.value)}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.preventDefault();
                                    if (linkQuery.trim()) {
                                      handleInsertWikiLink(linkQuery.trim());
                                    }
                                  }
                                }}
                                placeholder="Search articles or type a title..."
                                aria-label="Search articles to link"
                              />
                              <div className="mw-ve-link-list">
                                {matchedLinkGames.map((entry) => (
                                  <button
                                    key={entry.slug}
                                    type="button"
                                    className="mw-ve-menu-item"
                                    onClick={() => handleInsertWikiLink(entry.title)}
                                  >
                                    <span>{entry.title}</span>
                                    <span className="mw-ve-link-meta">{entry.releaseYear}</span>
                                  </button>
                                ))}
                                {matchedLinkGames.length === 0 && !linkQuery.trim() && (
                                  <div className="mw-ve-link-empty">No articles available.</div>
                                )}
                                {linkQuery.trim() && !hasExactLinkMatch && (
                                  <button
                                    type="button"
                                    className="mw-ve-menu-item mw-ve-menu-divider"
                                    onClick={() => handleInsertWikiLink(linkQuery.trim())}
                                  >
                                    Insert [[{linkQuery.trim()}]]
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="mw-ve-dropdown-wrap">
                          <button
                            type="button"
                            className={
                              openMenu === 'list' ? 'mw-ve-btn mw-ve-btn-active' : 'mw-ve-btn'
                            }
                            aria-expanded={openMenu === 'list'}
                            aria-haspopup="menu"
                            onClick={() =>
                              setOpenMenu((prev) => (prev === 'list' ? '' : 'list'))
                            }
                          >
                            {t('toolbarList')} &#9662;
                          </button>
                          {openMenu === 'list' && (
                            <div className="mw-ve-menu" role="menu">
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item"
                                onClick={() => applyList('bullet')}
                              >
                                Bullet list
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item"
                                onClick={() => applyList('numbered')}
                              >
                                Numbered list
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="mw-ve-dropdown-wrap">
                          <button
                            type="button"
                            className={
                              openMenu === 'insert' ? 'mw-ve-btn mw-ve-btn-active' : 'mw-ve-btn'
                            }
                            aria-expanded={openMenu === 'insert'}
                            aria-haspopup="menu"
                            onClick={() =>
                              setOpenMenu((prev) => (prev === 'insert' ? '' : 'insert'))
                            }
                          >
                            {t('toolbarInsert')} &#9662;
                          </button>
                          {openMenu === 'insert' && (
                            <div className="mw-ve-menu" role="menu">
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item"
                                onClick={() =>
                                  insertMarkdownSyntax('![', '](https://...)', 'Caption', true)
                                }
                              >
                                Captioned image
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="mw-ve-menu-item"
                                onClick={() =>
                                  insertMarkdownSyntax('## ', '', 'Plot and ending', true)
                                }
                              >
                                Spoiler heading
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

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

            {coverModalOpen && (
              <div
                className="mw-modal-backdrop"
                onClick={(event) => {
                  if (event.target === event.currentTarget) {
                    closeCoverModal();
                  }
                }}
              >
                <div
                  className="mw-modal-dialog"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="mw-cover-modal-title"
                >
                  <div className="mw-modal-header">
                    <h2 id="mw-cover-modal-title">{t('coverModalTitle')}</h2>
                    <button
                      type="button"
                      className="mw-button"
                      onClick={closeCoverModal}
                      disabled={coverUploading}
                      aria-label={t('closeLabel')}
                    >
                      {t('closeLabel')}
                    </button>
                  </div>

                  <div className="mw-modal-body">
                    <div
                      className={
                        coverDragActive
                          ? 'mw-cover-dropzone mw-cover-dropzone-active'
                          : 'mw-cover-dropzone'
                      }
                      onDragOver={(event) => {
                        event.preventDefault();
                        setCoverDragActive(true);
                      }}
                      onDragLeave={(event) => {
                        event.preventDefault();
                        setCoverDragActive(false);
                      }}
                      onDrop={handleCoverDrop}
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                        className="mw-file-input-hidden"
                        onChange={handleCoverFileInputChange}
                        disabled={coverUploading}
                      />
                      <p className="mw-cover-dropzone-hint">
                        {coverUploading ? 'Uploading image...' : t('dropCoverHint')}
                      </p>
                      <button
                        type="button"
                        className="mw-button"
                        disabled={coverUploading}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {coverUploading ? 'Uploading...' : t('browseImage')}
                      </button>
                    </div>

                    {coverUploadError && (
                      <div className="mw-message-box mw-error-box" role="alert">
                        {coverUploadError}
                      </div>
                    )}

                    <div className="mw-form-field">
                      <label htmlFor="mw-modal-cover-url">{t('orPasteImageUrl')}</label>
                      <input
                        id="mw-modal-cover-url"
                        type="text"
                        value={draftCoverUrl}
                        onChange={(event) => {
                          setDraftCoverUrl(event.target.value);
                          setCoverUploadError('');
                        }}
                        placeholder="https://... or /uploads/..."
                        disabled={coverUploading}
                      />
                    </div>

                    {hasValidDraftCover && (
                      <div className="mw-cover-preview">
                        {modalPreviewFailed ? (
                          <p className="mw-cover-preview-error">
                            Could not load cover image preview from that URL.
                          </p>
                        ) : (
                          <figure className="mw-cover-preview-figure">
                            <img
                              src={resolvedModalCover}
                              alt={draftCoverCaption.trim() || form.title.trim() || 'Cover preview'}
                              onError={() => setModalPreviewFailed(true)}
                            />
                            {draftCoverCaption.trim() && (
                              <figcaption>{draftCoverCaption.trim()}</figcaption>
                            )}
                          </figure>
                        )}
                      </div>
                    )}

                    <div className="mw-form-field">
                      <label htmlFor="mw-modal-cover-caption">Cover caption</label>
                      <input
                        id="mw-modal-cover-caption"
                        type="text"
                        maxLength={200}
                        value={draftCoverCaption}
                        onChange={(event) => setDraftCoverCaption(event.target.value)}
                        placeholder="e.g. North American cover art"
                        disabled={coverUploading}
                      />
                    </div>
                  </div>

                  <div className="mw-modal-footer">
                    <button
                      type="button"
                      className="mw-button mw-button-primary"
                      onClick={handleApplyCoverModal}
                      disabled={coverUploading}
                    >
                      {t('applyAndClose')}
                    </button>
                    <button
                      type="button"
                      className="mw-button"
                      onClick={closeCoverModal}
                      disabled={coverUploading}
                    >
                      {t('cancelLabel')}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
