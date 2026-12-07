import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { apiFetch, resolveMediaUrl } from '../lib/api.js';

const LOCAL_UPLOAD_RE = /^\/uploads\/[a-zA-Z0-9_-]+\.(?:jpg|png)$/;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png'];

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

export function isValidCoverUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return false;
  return isValidHttpUrl(trimmed) || LOCAL_UPLOAD_RE.test(trimmed);
}

export default function CoverImageModal({
  coverImage = '',
  coverCaption = '',
  articleTitle = '',
  onChangeCover,
}) {
  const { t } = usePreferences();

  const [cardPreviewFailed, setCardPreviewFailed] = useState(false);
  const [coverModalOpen, setCoverModalOpen] = useState(false);
  const [draftCoverUrl, setDraftCoverUrl] = useState('');
  const [draftCoverCaption, setDraftCoverCaption] = useState('');
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverUploadError, setCoverUploadError] = useState('');
  const [coverDragActive, setCoverDragActive] = useState(false);
  const [modalPreviewFailed, setModalPreviewFailed] = useState(false);

  const fileInputRef = useRef(null);

  useEffect(() => {
    setCardPreviewFailed(false);
  }, [coverImage]);

  useEffect(() => {
    setModalPreviewFailed(false);
  }, [draftCoverUrl]);

  useEffect(() => {
    if (!coverModalOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !coverUploading) {
        setCoverDragActive(false);
        setCoverModalOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [coverModalOpen, coverUploading]);

  function openCoverModal() {
    setDraftCoverUrl(coverImage);
    setDraftCoverCaption(coverCaption);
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
    onChangeCover({
      coverImage: trimmedUrl,
      coverCaption: trimmedCaption,
    });
    setCoverModalOpen(false);
  }

  function handleRemoveCover() {
    onChangeCover({
      coverImage: '',
      coverCaption: '',
    });
  }

  const trimmedCoverImage = coverImage.trim();
  const trimmedCoverCaption = coverCaption.trim();
  const hasValidCoverUrl = isValidCoverUrl(trimmedCoverImage);
  const resolvedCardCover = hasValidCoverUrl ? resolveMediaUrl(trimmedCoverImage) : '';

  const trimmedDraftUrl = draftCoverUrl.trim();
  const hasValidDraftCover = isValidCoverUrl(trimmedDraftUrl);
  const resolvedModalCover = hasValidDraftCover ? resolveMediaUrl(trimmedDraftUrl) : '';

  const modalContent = coverModalOpen ? (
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
                    alt={draftCoverCaption.trim() || articleTitle.trim() || 'Cover preview'}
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
  ) : null;

  return (
    <>
      <div className="mw-cover-field-card">
        <div className="mw-cover-field-thumb">
          {resolvedCardCover && !cardPreviewFailed ? (
            <img
              src={resolvedCardCover}
              alt={trimmedCoverCaption || articleTitle.trim() || 'Cover image'}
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
              ? trimmedCoverCaption || 'Cover image attached (no caption set).'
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
            {(trimmedCoverImage || trimmedCoverCaption) && (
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
      {modalContent && createPortal(modalContent, document.body)}
    </>
  );
}
