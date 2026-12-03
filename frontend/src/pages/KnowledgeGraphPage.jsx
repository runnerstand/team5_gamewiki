import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ForceGraph2D from 'react-force-graph-2d';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { apiFetch } from '../lib/api.js';

const EDGE_META = {
  wikilink: { label: 'Wiki links', color: '#3366cc', width: 2 },
  developer: { label: 'Same developer', color: '#d97706', width: 1.5 },
  genre: { label: 'Same genre', color: '#64748b', width: 1 },
};

const GENRE_PALETTE = [
  '#2563eb',
  '#16a34a',
  '#9333ea',
  '#dc2626',
  '#0891b2',
  '#ca8a04',
  '#db2777',
  '#4f46e5',
];

function getGenreColor(genre, genreList) {
  const index = genreList.indexOf(genre);
  return GENRE_PALETTE[(index >= 0 ? index : 0) % GENRE_PALETTE.length];
}

export default function KnowledgeGraphPage({ games, genres }) {
  const [graph, setGraph] = useState({ nodes: [], links: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [enabledTypes, setEnabledTypes] = useState({
    wikilink: true,
    developer: true,
    genre: true,
  });
  const [highlightGenre, setHighlightGenre] = useState('all');
  const [selectedNodeId, setSelectedNodeId] = useState('');
  const [canvasWidth, setCanvasWidth] = useState(680);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'light');
  const canvasWrapRef = useRef(null);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setTheme(document.documentElement.dataset.theme || 'light');
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch('/graph')
      .then((data) => {
        if (!active) return;
        setGraph(data);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;

    function updateWidth() {
      const next = Math.max(280, Math.floor(el.clientWidth));
      setCanvasWidth(next);
    }

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, error, graph.nodes.length]);

  const graphGenres = useMemo(
    () => Array.from(new Set(graph.nodes.map((node) => node.genre))).sort(),
    [graph.nodes]
  );

  const filteredGraph = useMemo(
    () => ({
      nodes: graph.nodes.map((node) => ({ ...node })),
      links: graph.links
        .filter((link) => enabledTypes[link.type])
        .map((link) => ({ ...link })),
    }),
    [graph, enabledTypes]
  );

  const selectedNode = useMemo(
    () => graph.nodes.find((node) => node.id === selectedNodeId) || null,
    [graph.nodes, selectedNodeId]
  );

  const neighbors = useMemo(() => {
    if (!selectedNode) return [];
    const nodeById = Object.fromEntries(graph.nodes.map((node) => [node.id, node]));
    const grouped = new Map();

    for (const link of graph.links) {
      if (!enabledTypes[link.type]) continue;
      let otherId = null;
      if (link.source === selectedNode.id) {
        otherId = link.target;
      } else if (link.target === selectedNode.id) {
        otherId = link.source;
      }
      if (!otherId || !nodeById[otherId]) continue;

      if (!grouped.has(otherId)) {
        grouped.set(otherId, { node: nodeById[otherId], types: new Set() });
      }
      grouped.get(otherId).types.add(link.type);
    }

    return Array.from(grouped.values()).map((entry) => ({
      node: entry.node,
      types: Array.from(entry.types),
    }));
  }, [selectedNode, graph, enabledTypes]);

  const drawNode = useCallback(
    (node, ctx, globalScale) => {
      const radius = 5 + Math.min(node.linkCount || 0, 8) * 0.65;
      const isDimmed = highlightGenre !== 'all' && node.genre !== highlightGenre;
      const isSelected = node.id === selectedNodeId;
      const isDark = theme === 'dark';

      ctx.save();
      ctx.globalAlpha = isDimmed ? 0.2 : 1;

      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI, false);
      ctx.fillStyle = getGenreColor(node.genre, graphGenres);
      ctx.fill();

      if (isSelected) {
        ctx.lineWidth = 2.5 / globalScale;
        ctx.strokeStyle = isDark ? '#ffffff' : '#202122';
        ctx.stroke();
      }

      const fontSize = Math.max(10, 12 / Math.sqrt(globalScale));
      ctx.font = `${fontSize}px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = isDark ? '#eaecf0' : '#202122';
      ctx.fillText(node.title, node.x, node.y + radius + 3);
      ctx.restore();
    },
    [graphGenres, highlightGenre, selectedNodeId, theme]
  );

  function toggleEdgeType(type) {
    setEnabledTypes((prev) => ({ ...prev, [type]: !prev[type] }));
  }

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Special page</span>
          <Link to="/" className="mw-tab-link">
            Main Page
          </Link>
        </div>

        <h1 className="mw-article-title">Knowledge graph</h1>
        <p className="mw-tagline-sub">
          Interactive encyclopedia relationships across wikilinks, developers, and genres
        </p>

        {loading ? (
          <div className="mw-empty-state">Loading knowledge graph...</div>
        ) : error ? (
          <div className="mw-message-box mw-error-box" role="alert">
            Could not load graph ({error}).
          </div>
        ) : graph.nodes.length === 0 ? (
          <div className="mw-empty-state">No encyclopedia articles available to graph.</div>
        ) : (
          <>
            <div className="mw-graph-controls">
              <div className="mw-graph-checks">
                {Object.entries(EDGE_META).map(([type, meta]) => (
                  <label key={type} className="mw-graph-check">
                    <input
                      type="checkbox"
                      checked={enabledTypes[type]}
                      onChange={() => toggleEdgeType(type)}
                    />
                    <span
                      className="mw-legend-swatch"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    <span>{meta.label}</span>
                  </label>
                ))}
              </div>

              <div className="mw-control-group">
                <label htmlFor="graph-genre-filter">Highlight genre</label>
                <select
                  id="graph-genre-filter"
                  value={highlightGenre}
                  onChange={(event) => setHighlightGenre(event.target.value)}
                >
                  <option value="all">All genres</option>
                  {graphGenres.map((genre) => (
                    <option key={genre} value={genre}>
                      {genre}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mw-graph-legend">
              {graphGenres.map((genre) => (
                <span key={genre} className="mw-legend-item">
                  <span
                    className="mw-legend-swatch"
                    style={{ backgroundColor: getGenreColor(genre, graphGenres) }}
                    aria-hidden="true"
                  />
                  {genre}
                </span>
              ))}
            </div>

            <div className="mw-graph-layout">
              <div className="mw-graph-canvas-wrap" ref={canvasWrapRef}>
                <ForceGraph2D
                  width={canvasWidth}
                  height={460}
                  graphData={filteredGraph}
                  linkColor={(link) => EDGE_META[link.type]?.color || '#64748b'}
                  linkWidth={(link) => EDGE_META[link.type]?.width || 1}
                  linkDirectionalArrowLength={(link) => (link.type === 'wikilink' ? 5 : 0)}
                  linkDirectionalArrowRelPos={1}
                  onNodeClick={(node) => setSelectedNodeId(node.id)}
                  nodeCanvasObject={drawNode}
                  nodePointerAreaPaint={(node, color, ctx) => {
                    const radius = 10 + Math.min(node.linkCount || 0, 8) * 0.65;
                    ctx.fillStyle = color;
                    ctx.beginPath();
                    ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI, false);
                    ctx.fill();
                  }}
                />
              </div>

              <aside className="mw-graph-inspector" aria-label="Selected article details">
                {selectedNode ? (
                  <>
                    <h2 className="mw-graph-inspector-title">{selectedNode.title}</h2>
                    <table className="wiki-infobox-table">
                      <tbody>
                        <tr>
                          <th scope="row">Genre</th>
                          <td>{selectedNode.genre}</td>
                        </tr>
                        <tr>
                          <th scope="row">Developer</th>
                          <td>{selectedNode.developer}</td>
                        </tr>
                        <tr>
                          <th scope="row">Release</th>
                          <td>{selectedNode.releaseYear}</td>
                        </tr>
                        <tr>
                          <th scope="row">Connected nodes</th>
                          <td>{neighbors.length}</td>
                        </tr>
                      </tbody>
                    </table>

                    <div className="mw-graph-inspector-actions">
                      <Link
                        to={`/games/${selectedNode.id}`}
                        className="mw-button mw-button-primary"
                      >
                        Read article
                      </Link>
                    </div>

                    <h3 className="mw-diff-subheading">Connected articles</h3>
                    {neighbors.length === 0 ? (
                      <p className="mw-diff-empty">No connections under active edge filters.</p>
                    ) : (
                      <ul className="mw-graph-neighbors">
                        {neighbors.map((item) => (
                          <li key={item.node.id}>
                            <button
                              type="button"
                              className="mw-link-button"
                              onClick={() => setSelectedNodeId(item.node.id)}
                            >
                              {item.node.title}
                            </button>
                            <span className="mw-graph-edge-tags">
                              {item.types.map((type) => (
                                <span key={type} className="mw-graph-edge-tag">
                                  {type}
                                </span>
                              ))}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <p className="mw-diff-empty">
                    Click any node in the graph to inspect its metadata, connected articles, and
                    article link.
                  </p>
                )}
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
