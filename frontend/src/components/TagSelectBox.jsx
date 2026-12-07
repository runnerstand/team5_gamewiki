import { useEffect, useRef, useState } from 'react';

export default function TagSelectBox({
  id,
  label,
  options = [],
  selected = [],
  onChange,
  placeholder = 'Select options...',
  customPlaceholder = 'Add custom option...',
  addButtonLabel = 'Add',
}) {
  const [open, setOpen] = useState(false);
  const [customValue, setCustomValue] = useState('');
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const normalizedOptions = Array.isArray(options) ? options : [];
  const normalizedSelected = Array.isArray(selected) ? selected : [];

  const optionKeySet = new Set(normalizedOptions.map((item) => item.toLowerCase()));
  const customSelected = normalizedSelected.filter(
    (item) => !optionKeySet.has(String(item || '').toLowerCase())
  );
  const allDisplayOptions = [...normalizedOptions, ...customSelected];
  const selectedKeySet = new Set(normalizedSelected.map((item) => String(item || '').toLowerCase()));

  function handleToggleItem(item) {
    const itemKey = item.toLowerCase();
    if (selectedKeySet.has(itemKey)) {
      onChange(normalizedSelected.filter((entry) => entry.toLowerCase() !== itemKey));
      return;
    }
    onChange([...normalizedSelected, item]);
  }

  function handleRemoveChip(event, item) {
    event.stopPropagation();
    const itemKey = item.toLowerCase();
    onChange(normalizedSelected.filter((entry) => entry.toLowerCase() !== itemKey));
  }

  function handleAddCustom() {
    const trimmed = customValue.trim();
    if (!trimmed) {
      return;
    }
    const lower = trimmed.toLowerCase();
    const matchedStandard = normalizedOptions.find((opt) => opt.toLowerCase() === lower);
    const canonical = matchedStandard || trimmed;
    if (!selectedKeySet.has(lower)) {
      onChange([...normalizedSelected, canonical]);
    }
    setCustomValue('');
  }

  function handleTriggerKeyDown(event) {
    if (event.target !== event.currentTarget) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpen((prev) => !prev);
    } else if (event.key === 'ArrowDown' && !open) {
      event.preventDefault();
      setOpen(true);
    }
  }

  const labelId = `${id}-label`;

  return (
    <div className="mw-form-field mw-tag-select-wrap" ref={wrapRef}>
      {label && (
        <span id={labelId} className="mw-control-label">
          {label}
        </span>
      )}
      <div
        id={id}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-labelledby={label ? labelId : undefined}
        className={open ? 'mw-tag-select mw-tag-select-open' : 'mw-tag-select'}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
      >
        <div className="mw-tag-select-chips">
          {normalizedSelected.length === 0 ? (
            <span className="mw-tag-placeholder">{placeholder}</span>
          ) : (
            normalizedSelected.map((item) => (
              <span key={item} className="mw-tag-chip">
                <span>{item}</span>
                <button
                  type="button"
                  className="mw-tag-chip-remove"
                  aria-label={`Remove ${item}`}
                  onClick={(event) => handleRemoveChip(event, item)}
                >
                  &times;
                </button>
              </span>
            ))
          )}
        </div>
        <span className="mw-tag-chevron" aria-hidden="true">
          {open ? '\u25b4' : '\u25be'}
        </span>
      </div>

      {open && (
        <div className="mw-tag-dropdown" role="listbox" aria-multiselectable="true">
          <div className="mw-tag-dropdown-list">
            {allDisplayOptions.map((item) => {
              const checked = selectedKeySet.has(item.toLowerCase());
              return (
                <label key={item} className="mw-tag-dropdown-option">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleItem(item)}
                  />
                  <span>{item}</span>
                </label>
              );
            })}
          </div>
          <div className="mw-tag-custom-row">
            <input
              type="text"
              className="mw-tag-custom-input"
              value={customValue}
              onChange={(event) => setCustomValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleAddCustom();
                }
              }}
              placeholder={customPlaceholder}
              aria-label={customPlaceholder}
            />
            <button
              type="button"
              className="mw-button"
              onClick={handleAddCustom}
              disabled={!customValue.trim()}
            >
              {addButtonLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
