export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function slugifyHeading(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function renderWikiLinksToMarkdown(markdown) {
  return String(markdown || '').replace(
    /\[\[([^\[\]|]+)(?:\|([^\[\]]+))?\]\]/g,
    (_, target, label) => {
      const cleanTarget = target.trim();
      const cleanLabel = (label || target).trim();
      return `[${cleanLabel}](/games/${slugify(cleanTarget)}?title=${encodeURIComponent(cleanTarget)})`;
    }
  );
}
