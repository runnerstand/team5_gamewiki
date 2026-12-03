import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import { renderWikiLinksToMarkdown, slugifyHeading } from '../utils/wikilinks.js';

export default function WikiMarkdown({ content, games, user }) {
  return (
    <ReactMarkdown
      components={{
        h2: ({ children }) => (
          <h2 id={slugifyHeading(children)} className="mw-section-heading">
            {children}
          </h2>
        ),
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
      }}
    >
      {renderWikiLinksToMarkdown(content)}
    </ReactMarkdown>
  );
}
