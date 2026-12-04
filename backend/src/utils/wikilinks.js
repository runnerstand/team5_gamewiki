export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function extractWikiLinks(markdown) {
  const source = String(markdown || '');
  const pattern = /\[\[([^\[\]|]+)(?:\|[^\[\]]+)?\]\]/g;
  const slugs = new Set();

  let match;
  while ((match = pattern.exec(source)) !== null) {
    const slug = slugify(match[1]);
    if (slug) {
      slugs.add(slug);
    }
  }

  return Array.from(slugs);
}
