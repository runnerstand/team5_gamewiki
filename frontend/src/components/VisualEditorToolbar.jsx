import { useEffect, useRef, useState } from 'react';
import { usePreferences } from '../context/PreferencesContext.jsx';

export default function VisualEditorToolbar({
  games = [],
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onApplyHeading,
  onWrapInline,
  onClearFormatting,
  onOpenLinkPicker,
  onInsertWikiLink,
  onApplyList,
  onInsertSnippet,
}) {
  const { t } = usePreferences();

  const [openMenu, setOpenMenu] = useState('');
  const [linkSearch, setLinkSearch] = useState('');

  const toolbarRef = useRef(null);
  const linkSearchInputRef = useRef(null);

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

  function handleHeading(level) {
    setOpenMenu('');
    onApplyHeading(level);
  }

  function handleWrapInline(before, after, placeholder) {
    setOpenMenu('');
    onWrapInline(before, after, placeholder);
  }

  function handleClear() {
    setOpenMenu('');
    onClearFormatting();
  }

  function handleToggleLinkPopover() {
    if (openMenu === 'link') {
      setOpenMenu('');
      return;
    }
    const selectedText = onOpenLinkPicker ? onOpenLinkPicker() : '';
    setLinkSearch(selectedText || '');
    setOpenMenu('link');
  }

  function handleSelectWikiLink(targetTitle) {
    const cleanTarget = String(targetTitle || '').trim();
    if (!cleanTarget) {
      return;
    }
    setOpenMenu('');
    setLinkSearch('');
    onInsertWikiLink(cleanTarget);
  }

  function handleList(kind) {
    setOpenMenu('');
    onApplyList(kind);
  }

  function handleInsert(before, after, placeholder, requireLineStart = true) {
    setOpenMenu('');
    onInsertSnippet(before, after, placeholder, requireLineStart);
  }

  const normalizedLinkNeedle = linkSearch.trim().toLowerCase();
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
          onClick={onUndo}
          disabled={!canUndo}
          title={t('toolbarUndo')}
          aria-label={t('toolbarUndo')}
        >
          &#8630; {t('toolbarUndo')}
        </button>
        <button
          type="button"
          className="mw-ve-btn"
          onClick={onRedo}
          disabled={!canRedo}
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
            className={openMenu === 'heading' ? 'mw-ve-btn mw-ve-btn-active' : 'mw-ve-btn'}
            aria-expanded={openMenu === 'heading'}
            aria-haspopup="menu"
            onClick={() => setOpenMenu((prev) => (prev === 'heading' ? '' : 'heading'))}
          >
            {t('toolbarHeading')} &#9662;
          </button>
          {openMenu === 'heading' && (
            <div className="mw-ve-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="mw-ve-menu-item"
                onClick={() => handleHeading(0)}
              >
                Paragraph
              </button>
              <button
                type="button"
                role="menuitem"
                className="mw-ve-menu-item mw-ve-menu-h2"
                onClick={() => handleHeading(2)}
              >
                ## Section
              </button>
              <button
                type="button"
                role="menuitem"
                className="mw-ve-menu-item mw-ve-menu-h3"
                onClick={() => handleHeading(3)}
              >
                ### Subsection
              </button>
            </div>
          )}
        </div>

        <div className="mw-ve-dropdown-wrap">
          <button
            type="button"
            className={openMenu === 'style' ? 'mw-ve-btn mw-ve-btn-active' : 'mw-ve-btn'}
            aria-expanded={openMenu === 'style'}
            aria-haspopup="menu"
            aria-label={t('toolbarTextStyle')}
            onClick={() => setOpenMenu((prev) => (prev === 'style' ? '' : 'style'))}
          >
            <strong>A</strong> &#9662;
          </button>
          {openMenu === 'style' && (
            <div className="mw-ve-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="mw-ve-menu-item"
                onClick={() => handleWrapInline('**', '**', 'bold text')}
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
                onClick={() => handleWrapInline('*', '*', 'italic text')}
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
                onClick={() => handleWrapInline('~~', '~~', 'strikethrough')}
              >
                <span>
                  <s>Strikethrough</s>
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="mw-ve-menu-item"
                onClick={() => handleWrapInline('`', '`', 'code')}
              >
                <span>
                  <code>Code</code>
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="mw-ve-menu-item mw-ve-menu-divider"
                onClick={handleClear}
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
            className={openMenu === 'link' ? 'mw-ve-btn mw-ve-btn-active' : 'mw-ve-btn'}
            aria-expanded={openMenu === 'link'}
            aria-haspopup="dialog"
            onClick={handleToggleLinkPopover}
          >
            [[{t('toolbarWikiLink')}]]
          </button>
          {openMenu === 'link' && (
            <div className="mw-ve-link-popover" role="dialog" aria-label="Insert wiki link">
              <input
                ref={linkSearchInputRef}
                type="search"
                className="mw-ve-link-input"
                value={linkSearch}
                onChange={(event) => setLinkSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    if (linkSearch.trim()) {
                      handleSelectWikiLink(linkSearch.trim());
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
                    onClick={() => handleSelectWikiLink(entry.title)}
                  >
                    <span>{entry.title}</span>
                    <span className="mw-ve-link-meta">{entry.releaseYear}</span>
                  </button>
                ))}
                {matchedLinkGames.length === 0 && !linkSearch.trim() && (
                  <div className="mw-ve-link-empty">No articles available.</div>
                )}
                {linkSearch.trim() && !hasExactLinkMatch && (
                  <button
                    type="button"
                    className="mw-ve-menu-item mw-ve-menu-divider"
                    onClick={() => handleSelectWikiLink(linkSearch.trim())}
                  >
                    Insert [[{linkSearch.trim()}]]
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="mw-ve-dropdown-wrap">
          <button
            type="button"
            className={openMenu === 'list' ? 'mw-ve-btn mw-ve-btn-active' : 'mw-ve-btn'}
            aria-expanded={openMenu === 'list'}
            aria-haspopup="menu"
            onClick={() => setOpenMenu((prev) => (prev === 'list' ? '' : 'list'))}
          >
            {t('toolbarList')} &#9662;
          </button>
          {openMenu === 'list' && (
            <div className="mw-ve-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="mw-ve-menu-item"
                onClick={() => handleList('bullet')}
              >
                Bullet list
              </button>
              <button
                type="button"
                role="menuitem"
                className="mw-ve-menu-item"
                onClick={() => handleList('numbered')}
              >
                Numbered list
              </button>
            </div>
          )}
        </div>

        <div className="mw-ve-dropdown-wrap">
          <button
            type="button"
            className={openMenu === 'insert' ? 'mw-ve-btn mw-ve-btn-active' : 'mw-ve-btn'}
            aria-expanded={openMenu === 'insert'}
            aria-haspopup="menu"
            onClick={() => setOpenMenu((prev) => (prev === 'insert' ? '' : 'insert'))}
          >
            {t('toolbarInsert')} &#9662;
          </button>
          {openMenu === 'insert' && (
            <div className="mw-ve-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="mw-ve-menu-item"
                onClick={() => handleInsert('![', '](https://...)', 'Caption', true)}
              >
                Captioned image
              </button>
              <button
                type="button"
                role="menuitem"
                className="mw-ve-menu-item"
                onClick={() => handleInsert('## ', '', 'Plot and ending', true)}
              >
                Spoiler heading
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
