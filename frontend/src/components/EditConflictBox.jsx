export default function EditConflictBox({
  conflict,
  form,
  onReloadLatest,
  onLoadServerCopy,
}) {
  if (!conflict) {
    return null;
  }

  return (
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
            onClick={onReloadLatest}
          >
            Reload latest version and re-apply
          </button>
        )}
        <button type="button" className="mw-button" onClick={onLoadServerCopy}>
          Discard my edits and load server copy
        </button>
      </div>
    </section>
  );
}
