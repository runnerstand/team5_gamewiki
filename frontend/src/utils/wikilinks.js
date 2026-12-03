export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function renderWikiLinksToMarkdown(markdown) {
  return String(markdown || '').replace(
    /\[\[([^\[\]|]+)(?:\|([^\[\]]+))?\]\]/g,
    (_, target, label) => `[${(label || target).trim()}](/games/${slugify(target)})`
  );
}
