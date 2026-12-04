import { Fragment, isValidElement } from 'react';
import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import { renderWikiLinksToMarkdown, slugifyHeading } from '../utils/wikilinks.js';

export const SPOILER_HEADING_PATTERN =
  /\b(?:(?:sub)?plots?|(?:back)?stor(?:y|ies|ylines?)|lore|endings?|narratives?|spoilers?)\b/i;

function extractNodeText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') {
    return '';
  }
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join('');
  }
  if (isValidElement(node)) {
    return extractNodeText(node.props?.children);
  }
  return '';
}

function renderFigureImage({ src, alt }) {
  return (
    <figure className="mw-wiki-figure">
      <img src={src} alt={alt || ''} loading="lazy" />
      {alt && <figcaption>{alt}</figcaption>}
    </figure>
  );
}

function renderParagraph({ node, children }) {
  if (node?.children?.length === 1 && node.children[0].tagName === 'img') {
    return <>{children}</>;
  }
  return <p>{children}</p>;
}

function forEachMarkdownLine(content, onLine) {
  const lines = String(content || '').split(/\r?\n/);
  let fenceLength = 0;

  for (const line of lines) {
    if (fenceLength === 0) {
      const openFenceMatch = line.match(/^\s*(`{3,})[^`]*$/);
      if (openFenceMatch) {
        fenceLength = openFenceMatch[1].length;
        onLine(line, true);
        continue;
      }
      onLine(line, false);
      continue;
    }

    const closeFenceMatch = line.match(/^\s*(`{3,})\s*$/);
    if (closeFenceMatch && closeFenceMatch[1].length >= fenceLength) {
      fenceLength = 0;
    }
    onLine(line, true);
  }
}

export function splitMarkdownSections(content) {
  const sections = [];
  let currentHeading = null;
  let currentLines = [];
  let sectionIndex = 0;

  function flushSection() {
    if (currentHeading === null) {
      const introText = currentLines.join('\n');
      if (introText.trim()) {
        sections.push({
          key: 'intro',
          heading: null,
          id: null,
          body: introText,
          isSpoiler: false,
        });
      }
      return;
    }

    const id = slugifyHeading(currentHeading);
    sections.push({
      key: `${id}-${sectionIndex}`,
      heading: currentHeading,
      id,
      body: currentLines.join('\n'),
      isSpoiler: SPOILER_HEADING_PATTERN.test(currentHeading),
    });
    sectionIndex += 1;
  }

  forEachMarkdownLine(content, (line, isFenced) => {
    if (!isFenced && line.startsWith('## ')) {
      flushSection();
      currentHeading = line.slice(3).trim();
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  });

  flushSection();
  return sections;
}

export function extractArticleHeadings(content) {
  const headings = [];
  const seenIds = new Map();

  forEachMarkdownLine(content, (line, isFenced) => {
    if (isFenced) {
      return;
    }

    let level = 0;
    let heading = '';
    if (line.startsWith('## ')) {
      level = 2;
      heading = line.slice(3).trim();
    } else if (line.startsWith('### ')) {
      level = 3;
      heading = line.slice(4).trim();
    } else {
      return;
    }

    if (!heading) {
      return;
    }

    const baseId = slugifyHeading(heading) || `section-${headings.length + 1}`;
    const count = seenIds.get(baseId) || 0;
    seenIds.set(baseId, count + 1);
    const id = count === 0 ? baseId : `${baseId}-${count + 1}`;

    headings.push({
      key: `${id}-${headings.length}`,
      level,
      heading,
      id,
      isSpoiler: SPOILER_HEADING_PATTERN.test(heading),
    });
  });

  return headings;
}

export function hasSpoilerSection(content) {
  return splitMarkdownSections(content).some((section) => section.isSpoiler);
}

export default function WikiMarkdown({
  content,
  games = [],
  user,
  warningLabel = 'Spoiler Warning',
}) {
  const markdownComponents = {
    a: ({ href, children }) => {
      if (!href || !href.startsWith('/games/')) {
        return <a href={href}>{children}</a>;
      }

      const [pathPart, queryPart] = href.split('?');
      const targetSlug = pathPart.slice('/games/'.length);
      const exists = games.length === 0 || games.some((entry) => entry.slug === targetSlug);

      if (exists) {
        return <Link to={pathPart}>{children}</Link>;
      }

      const targetTitle = new URLSearchParams(queryPart || '').get('title') || targetSlug;
      const targetUrl = user ? `/games/new?title=${encodeURIComponent(targetTitle)}` : pathPart;

      return (
        <Link to={targetUrl} className="mw-red-link" title="Article does not exist yet">
          {children}
        </Link>
      );
    },
    h3: ({ children }) => (
      <h3 id={slugifyHeading(extractNodeText(children))} className="mw-subsection-heading">
        {children}
      </h3>
    ),
    img: renderFigureImage,
    p: renderParagraph,
  };

  const sections = splitMarkdownSections(content);

  return (
    <>
      {sections.map((section) => {
        if (section.heading === null) {
          return (
            <ReactMarkdown key={section.key} components={markdownComponents}>
              {renderWikiLinksToMarkdown(section.body)}
            </ReactMarkdown>
          );
        }

        return (
          <Fragment key={section.key}>
            <h2 id={section.id} className="mw-section-heading">
              {section.isSpoiler && (
                <>
                  <span className="mw-inline-warning-tag">[{warningLabel}]</span>{' '}
                </>
              )}
              {section.heading}
            </h2>
            <ReactMarkdown components={markdownComponents}>
              {renderWikiLinksToMarkdown(section.body)}
            </ReactMarkdown>
          </Fragment>
        );
      })}
    </>
  );
}
