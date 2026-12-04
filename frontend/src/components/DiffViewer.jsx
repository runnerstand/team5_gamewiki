import { diffLines } from 'diff';

const INFOBOX_FIELDS = [
  { key: 'title', label: 'Title' },
  { key: 'subtitle', label: 'Subtitle' },
  { key: 'developer', label: 'Developer' },
  { key: 'publisher', label: 'Publisher' },
  { key: 'director', label: 'Director' },
  { key: 'composer', label: 'Composer' },
  { key: 'releaseYear', label: 'Release year' },
  {
    key: 'genre',
    label: 'Genre',
    compareValue: (val) => (val && typeof val === 'object' ? val._id || '' : String(val || '')),
    displayValue: (val) =>
      val && typeof val === 'object' ? val.name || val._id || '' : String(val || ''),
  },
  {
    key: 'platforms',
    label: 'Platforms',
    compareValue: (val) => (Array.isArray(val) ? val.join(', ') : String(val || '')),
  },
  { key: 'engine', label: 'Engine' },
  { key: 'modes', label: 'Modes' },
  { key: 'coverImage', label: 'Cover image' },
  { key: 'coverCaption', label: 'Cover caption' },
  { key: 'summary', label: 'Summary' },
  { key: 'hasSpoilers', label: 'Spoiler warning', compareValue: (val) => (val ? 'Yes' : 'No') },
];

const DIFF_ROW_STYLE = {
  added: { rowClass: 'mw-diff-line mw-diff-added', gutter: '+' },
  removed: { rowClass: 'mw-diff-line mw-diff-removed', gutter: '-' },
  unchanged: { rowClass: 'mw-diff-line mw-diff-context', gutter: ' ' },
};

function getMetadataChanges(oldSnapshot, newSnapshot) {
  const changes = [];
  for (const field of INFOBOX_FIELDS) {
    const rawOld = oldSnapshot?.[field.key];
    const rawNew = newSnapshot?.[field.key];
    const cmpOld = field.compareValue ? field.compareValue(rawOld) : String(rawOld ?? '');
    const cmpNew = field.compareValue ? field.compareValue(rawNew) : String(rawNew ?? '');
    if (cmpOld !== cmpNew) {
      changes.push({
        label: field.label,
        oldValue: field.displayValue ? field.displayValue(rawOld) : cmpOld,
        newValue: field.displayValue ? field.displayValue(rawNew) : cmpNew,
      });
    }
  }
  return changes;
}

function buildDiffRows(oldContent, newContent) {
  const chunks = diffLines(String(oldContent || ''), String(newContent || ''));
  const rows = [];

  for (const chunk of chunks) {
    const kind = chunk.added ? 'added' : chunk.removed ? 'removed' : 'unchanged';
    const lines = chunk.value.split('\n');
    if (lines[lines.length - 1] === '') {
      lines.pop();
    }
    for (const line of lines) {
      rows.push({ kind, text: line });
    }
  }

  return rows;
}

export default function DiffViewer({ oldSnapshot, newSnapshot, oldLabel, newLabel }) {
  const metadataChanges = getMetadataChanges(oldSnapshot, newSnapshot);
  const diffRows = buildDiffRows(oldSnapshot?.content, newSnapshot?.content);

  return (
    <div className="mw-diff-viewer">
      {(oldLabel || newLabel) && (
        <div className="mw-diff-header">
          <span>
            <strong>Comparing:</strong> {oldLabel || 'Older'} &rarr; {newLabel || 'Newer'}
          </span>
        </div>
      )}

      <section className="mw-diff-section">
        <h3 className="mw-diff-subheading">Infobox changes</h3>
        {metadataChanges.length === 0 ? (
          <p className="mw-diff-empty">No infobox metadata changes.</p>
        ) : (
          <div className="mw-table-wrap">
            <table className="mw-directory-table mw-diff-meta-table">
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Previous</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {metadataChanges.map((item) => (
                  <tr key={item.label}>
                    <th>{item.label}</th>
                    <td className="mw-diff-cell-old">{item.oldValue || '(empty)'}</td>
                    <td className="mw-diff-cell-new">{item.newValue || '(empty)'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mw-diff-section">
        <h3 className="mw-diff-subheading">Content diff</h3>
        {diffRows.length === 0 ? (
          <p className="mw-diff-empty">No content lines.</p>
        ) : (
          <div className="mw-diff-lines" role="region" aria-label="Line-by-line content diff">
            {diffRows.map((row, index) => {
              const meta = DIFF_ROW_STYLE[row.kind];
              return (
                <div key={index} className={meta.rowClass}>
                  <span className="mw-diff-gutter" aria-hidden="true">
                    {meta.gutter}
                  </span>
                  <span className="mw-diff-text">{row.text || ' '}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
