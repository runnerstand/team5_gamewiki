import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import { renderWikiLinksToMarkdown, slugifyHeading } from '../utils/wikilinks.js';

export const SPOILER_HEADING_PATTERN =
  /\b(?:(?:sub)?plots?|(?:back)?stor(?:y|ies|ylines?)|lore|endings?|narratives?|spoilers?)\b/i;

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

export function splitMarkdownSections(content) {
  const lines = String(content || '').split(/\r?\n/);
  const sections = [];
  let currentHeading = null;
  let currentLines = [];
  let fenceLength = 0;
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

  for (const line of lines) {
    const openFenceMatch = fenceLength === 0 ? line.match(/^\s*(`{3,})[^`]*$/) : null;
    if (openFenceMatch) {
      fenceLength = openFenceMatch[1].length;
      currentLines.push(line);
      continue;
    }

    if (fenceLength > 0) {
      const closeFenceMatch = line.match(/^\s*(`{3,})\s*$/);
      if (closeFenceMatch && closeFenceMatch[1].length >= fenceLength) {
        fenceLength = 0;
      }
      currentLines.push(line);
      continue;
    }

    if (line.startsWith('## ')) {
      flushSection();
      currentHeading = line.slice(3).trim();
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }

  flushSection();
  return sections;
}

export default function WikiMarkdown({
  content,
  games = [],
  user,
  spoilerFree = false,
}) {
  const [revealedKeys, setRevealedKeys] = useState({});

  useEffect(() => {
    setRevealedKeys({});
  }, [spoilerFree]);

  const shieldedComponents = {
    a: ({ children }) => <span>{children}</span>,
    img: renderFigureImage,
    p: renderParagraph,
  };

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

        const isShielded =
          spoilerFree &&
          section.isSpoiler &&
          Boolean(section.body.trim()) &&
          !revealedKeys[section.key];

        return (
          <Fragment key={section.key}>
            <h2 id={section.id} className="mw-section-heading">
              {section.heading}
            </h2>
            {isShielded ? (
              <div className="mw-spoiler-box">
                <div className="mw-spoiler-content" aria-hidden="true" inert="">
                  <ReactMarkdown components={shieldedComponents}>
                    {renderWikiLinksToMarkdown(section.body)}
                  </ReactMarkdown>
                </div>
                <div className="mw-spoiler-overlay">
                  <button
                    type="button"
                    className="mw-button mw-spoiler-reveal-btn"
                    onClick={() => setRevealedKeys((prev) => ({ ...prev, [section.key]: true }))}
                  >
                    Spoiler-free mode active — click to reveal this section
                  </button>
                </div>
              </div>
            ) : (
              <ReactMarkdown components={markdownComponents}>
                {renderWikiLinksToMarkdown(section.body)}
              </ReactMarkdown>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
