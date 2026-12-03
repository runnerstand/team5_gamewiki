import express from 'express';
import Game from '../models/Game.js';

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const games = await Game.find({ archived: { $ne: true } })
      .populate('genre', 'name slug')
      .sort({ title: 1 })
      .lean();

    const slugSet = new Set(games.map((game) => game.slug));
    const seenEdges = new Set();
    const links = [];

    function addEdge(key, edge) {
      if (seenEdges.has(key)) return;
      seenEdges.add(key);
      links.push(edge);
    }

    for (const game of games) {
      for (const targetSlug of game.links || []) {
        if (targetSlug !== game.slug && slugSet.has(targetSlug)) {
          addEdge(`wikilink:${game.slug}->${targetSlug}`, {
            source: game.slug,
            target: targetSlug,
            type: 'wikilink',
          });
        }
      }
    }

    for (let i = 0; i < games.length; i += 1) {
      const a = games[i];
      for (let j = i + 1; j < games.length; j += 1) {
        const b = games[j];
        const [first, second] = a.slug < b.slug ? [a.slug, b.slug] : [b.slug, a.slug];

        if (
          a.developer &&
          b.developer &&
          a.developer.trim().toLowerCase() === b.developer.trim().toLowerCase()
        ) {
          addEdge(`developer:${first}--${second}`, {
            source: first,
            target: second,
            type: 'developer',
          });
        }

        if (
          a.genre?._id &&
          b.genre?._id &&
          a.genre._id.toString() === b.genre._id.toString()
        ) {
          addEdge(`genre:${first}--${second}`, {
            source: first,
            target: second,
            type: 'genre',
          });
        }
      }
    }

    const degreeBySlug = {};
    for (const edge of links) {
      degreeBySlug[edge.source] = (degreeBySlug[edge.source] || 0) + 1;
      degreeBySlug[edge.target] = (degreeBySlug[edge.target] || 0) + 1;
    }

    const nodes = games.map((game) => ({
      id: game.slug,
      title: game.title,
      genre: game.genre?.name || 'Uncategorized',
      developer: game.developer,
      releaseYear: game.releaseYear,
      linkCount: degreeBySlug[game.slug] || 0,
    }));

    res.json({ nodes, links });
  } catch (error) {
    next(error);
  }
});

export default router;
