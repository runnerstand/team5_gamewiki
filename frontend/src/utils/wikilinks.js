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

function replaceWikiLinksInSegment(segment) {
  return segment.replace(
    /\[\[([^\[\]|\r\n]+)(?:\|([^\[\]\r\n]+))?\]\]/g,
    (_, target, label) => {
      const cleanTarget = target.trim();
      const cleanLabel = (label || target).trim();
      return `[${cleanLabel}](/games/${slugify(cleanTarget)}?title=${encodeURIComponent(cleanTarget)})`;
    }
  );
}

function replaceWikiLinksOutsideInlineCode(text) {
  let result = '';
  let cursor = 0;
  const len = text.length;

  while (cursor < len) {
    const tickStart = text.indexOf('`', cursor);
    if (tickStart === -1) {
      result += replaceWikiLinksInSegment(text.slice(cursor));
      break;
    }

    if (tickStart > cursor) {
      result += replaceWikiLinksInSegment(text.slice(cursor, tickStart));
    }

    let tickEnd = tickStart;
    while (tickEnd < len && text[tickEnd] === '`') {
      tickEnd += 1;
    }
    const tickCount = tickEnd - tickStart;
    const closer = '`'.repeat(tickCount);

    let searchFrom = tickEnd;
    let matchIndex = -1;
    while (searchFrom < len) {
      const candidate = text.indexOf(closer, searchFrom);
      if (candidate === -1) {
        break;
      }
      const beforeOk = candidate === 0 || text[candidate - 1] !== '`';
      const afterIndex = candidate + tickCount;
      const afterOk = afterIndex === len || text[afterIndex] !== '`';
      if (beforeOk && afterOk) {
        matchIndex = candidate;
        break;
      }
      searchFrom = candidate + 1;
    }

    if (matchIndex === -1) {
      result += text.slice(tickStart, tickEnd);
      cursor = tickEnd;
    } else {
      const spanEnd = matchIndex + tickCount;
      result += text.slice(tickStart, spanEnd);
      cursor = spanEnd;
    }
  }

  return result;
}

export function renderWikiLinksToMarkdown(markdown) {
  const source = String(markdown || '');
  const lines = source.split(/\r?\n/);
  const output = [];
  let fenceChar = '';
  let fenceLength = 0;
  let plainBuffer = [];

  function flushPlain() {
    if (plainBuffer.length > 0) {
      output.push(replaceWikiLinksOutsideInlineCode(plainBuffer.join('\n')));
      plainBuffer = [];
    }
  }

  for (const line of lines) {
    if (fenceLength === 0) {
      const openFenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
      if (openFenceMatch) {
        const marker = openFenceMatch[1];
        const markerChar = marker[0];
        const rest = line.slice(openFenceMatch[0].length);
        if (markerChar === '~' || !rest.includes('`')) {
          flushPlain();
          fenceChar = markerChar;
          fenceLength = marker.length;
          output.push(line);
          continue;
        }
      }
      plainBuffer.push(line);
    } else {
      output.push(line);
      const closeFenceRe = fenceChar === '`' ? /^\s*(`{3,})\s*$/ : /^\s*(~{3,})\s*$/;
      const closeFenceMatch = line.match(closeFenceRe);
      if (closeFenceMatch && closeFenceMatch[1].length >= fenceLength) {
        fenceChar = '';
        fenceLength = 0;
      }
    }
  }

  flushPlain();
  return output.join('\n');
}
