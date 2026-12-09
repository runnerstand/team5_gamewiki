import express from 'express';
import { body } from 'express-validator';
import Game from '../models/Game.js';
import Genre from '../models/Genre.js';
import { handleValidation } from '../middleware/validate.js';

const router = express.Router();

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'what', 'which', 'show', 'me', 'games', 'game', 'about',
  'with', 'from', 'are', 'does', 'use', 'uses', 'have', 'has', 'tell', 'who',
  'made', 'by', 'in', 'of', 'to', 'on', 'is', 'classics', 'list', 'find', 'best',
  'all', 'an', 'any', 'as', 'at', 'be', 'been', 'being', 'but', 'can', 'could',
  'did', 'do', 'each', 'era', 'every', 'few', 'get', 'give', 'had', 'her',
  'here', 'his', 'how', 'if', 'into', 'it', 'its', 'like', 'many', 'may',
  'more', 'most', 'much', 'my', 'no', 'not', 'now', 'only', 'or', 'other',
  'our', 'out', 'over', 'same', 'see', 'should', 'so', 'some', 'such', 'than',
  'that', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those',
  'through', 'was', 'we', 'were', 'when', 'where', 'while', 'will', 'would',
  'you', 'your', 'released', 'release', 'developed', 'directed', 'published',
  'composed', 'created', 'built', 'written', 'using', 'used', 'played',
  'playable', 'available', 'video', 'entries', 'entry', 'article', 'articles',
  'encyclopedia', 'gamevault', 'engine', 'genre', 'genres', 'platform',
  'platforms', 'developer', 'director', 'composer', 'publisher', 'music',
  'soundtrack', 'came', 'come', 'comes', 'know', 'explain', 'describe',
  'summarize', 'classic', 'please', 'featured', 'exist', 'exists', 'include',
  'includes', 'including', 'related', 'between', 'during', 'after', 'before',
]);

function normalizePhrase(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractWordSet(value) {
  const normalized = normalizePhrase(value);
  return new Set(normalized ? normalized.split(' ') : []);
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasPhrase(haystackNormalized, needleRaw) {
  const needle = normalizePhrase(needleRaw);
  if (!needle || needle.length < 2 || STOP_WORDS.has(needle)) {
    return false;
  }
  const pattern = new RegExp(`(?:^| )${escapeRegex(needle)}(?: |$)`);
  return pattern.test(haystackNormalized);
}

function wordSetMatchesToken(wordSet, token) {
  if (wordSet.has(token) || wordSet.has(`${token}s`)) {
    return true;
  }
  if (token.endsWith('s') && token.length >= 4 && wordSet.has(token.slice(0, -1))) {
    return true;
  }
  return false;
}

function splitMultiValue(value) {
  return String(value || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function parseQuestion(question) {
  const lower = String(question || '').toLowerCase();
  const decades = new Set();
  const years = new Set();
  const ignoredNumericTokens = new Set();

  for (const match of lower.matchAll(/\b(19[5-9]0|20[0-9]0)s\b/g)) {
    decades.add(Number(match[1]));
    ignoredNumericTokens.add(match[0]);
  }
  for (const match of lower.matchAll(/(?:^|\W)'?([89]0)s\b/g)) {
    decades.add(1900 + Number(match[1]));
    ignoredNumericTokens.add(`${match[1]}s`);
  }
  for (const match of lower.matchAll(/\b(19[5-9]\d|20[0-9]\d)\b/g)) {
    years.add(Number(match[1]));
    ignoredNumericTokens.add(match[1]);
  }

  const rawTokens = normalizePhrase(question).split(' ').filter(Boolean);
  const tokens = [];
  const seen = new Set();
  for (const token of rawTokens) {
    if (token.length < 2 || STOP_WORDS.has(token) || ignoredNumericTokens.has(token)) {
      continue;
    }
    if (!seen.has(token)) {
      seen.add(token);
      tokens.push(token);
    }
  }

  return {
    normalizedQuestion: normalizePhrase(question),
    tokens,
    decades: Array.from(decades),
    years: Array.from(years),
  };
}

function scoreGame(game, parsed) {
  let score = 0;
  const matchedFields = new Set();
  let matchedPlatform = '';

  const genreName = game.genre?.name || '';
  const genreSlug = game.genre?.slug || '';
  const platformsList = Array.isArray(game.platforms) ? game.platforms : [];

  if (hasPhrase(parsed.normalizedQuestion, game.title)) {
    score += 60;
    matchedFields.add('title');
  }
  if (hasPhrase(parsed.normalizedQuestion, game.developer)) {
    score += 35;
    matchedFields.add('developer');
  }
  if (hasPhrase(parsed.normalizedQuestion, game.engine)) {
    score += 35;
    matchedFields.add('engine');
  }
  if (hasPhrase(parsed.normalizedQuestion, game.publisher)) {
    score += 25;
    matchedFields.add('publisher');
  }
  if (hasPhrase(parsed.normalizedQuestion, genreName)) {
    score += 30;
    matchedFields.add('genre');
  }
  for (const person of splitMultiValue(game.director)) {
    if (hasPhrase(parsed.normalizedQuestion, person)) {
      score += 35;
      matchedFields.add('director');
      break;
    }
  }
  for (const person of splitMultiValue(game.composer)) {
    if (hasPhrase(parsed.normalizedQuestion, person)) {
      score += 35;
      matchedFields.add('composer');
      break;
    }
  }
  for (const platform of platformsList) {
    if (hasPhrase(parsed.normalizedQuestion, platform)) {
      score += 25;
      matchedFields.add('platform');
      matchedPlatform = platform;
      break;
    }
  }

  if (parsed.years.includes(game.releaseYear)) {
    score += 40;
    matchedFields.add('year');
  }
  const gameDecade = Math.floor(game.releaseYear / 10) * 10;
  if (parsed.decades.includes(gameDecade)) {
    score += 30;
    matchedFields.add('decade');
  }

  const titleWords = extractWordSet(game.title);
  const developerWords = extractWordSet(game.developer);
  const directorWords = extractWordSet(game.director);
  const composerWords = extractWordSet(game.composer);
  const engineWords = extractWordSet(game.engine);
  const genreWords = extractWordSet(`${genreName} ${genreSlug}`);
  const publisherWords = extractWordSet(game.publisher);
  const modesWords = extractWordSet(game.modes);
  const summaryWords = extractWordSet(game.summary);
  const contentWords = extractWordSet(game.content);

  for (const token of parsed.tokens) {
    if (wordSetMatchesToken(titleWords, token)) {
      score += 15;
      matchedFields.add('title');
    }
    if (wordSetMatchesToken(developerWords, token)) {
      score += 12;
      matchedFields.add('developer');
    }
    if (wordSetMatchesToken(directorWords, token)) {
      score += 12;
      matchedFields.add('director');
    }
    if (wordSetMatchesToken(composerWords, token)) {
      score += 12;
      matchedFields.add('composer');
    }
    if (wordSetMatchesToken(engineWords, token)) {
      score += 12;
      matchedFields.add('engine');
    }
    if (wordSetMatchesToken(genreWords, token)) {
      score += 10;
      matchedFields.add('genre');
    }
    if (wordSetMatchesToken(publisherWords, token)) {
      score += 8;
      matchedFields.add('publisher');
    }
    for (const platform of platformsList) {
      if (wordSetMatchesToken(extractWordSet(platform), token)) {
        score += 8;
        matchedFields.add('platform');
        if (!matchedPlatform) {
          matchedPlatform = platform;
        }
        break;
      }
    }
    if (wordSetMatchesToken(modesWords, token)) {
      score += 6;
      matchedFields.add('modes');
    }
    if (wordSetMatchesToken(summaryWords, token)) {
      score += 4;
      matchedFields.add('summary');
    }
    if (wordSetMatchesToken(contentWords, token)) {
      score += 2;
      matchedFields.add('content');
    }
  }

  return { game, score, matchedFields, matchedPlatform };
}

function matchGenres(genres, parsed) {
  return genres.filter((genre) => {
    if (hasPhrase(parsed.normalizedQuestion, genre.name)) {
      return true;
    }
    const nameWords = extractWordSet(`${genre.name} ${genre.slug}`);
    const descWords = extractWordSet(genre.description);
    return parsed.tokens.some(
      (token) => wordSetMatchesToken(nameWords, token) || wordSetMatchesToken(descWords, token)
    );
  });
}

function buildSuggestedLinks(topGames, matchingGenres, parsed) {
  if (topGames.length === 0) {
    return [
      { label: 'Browse Encyclopedia Index', to: '/' },
      { label: 'Evolution Timeline', to: '/?view=timeline' },
    ];
  }

  const linkMap = new Map();
  const addLink = (label, to) => {
    if (label && to && !linkMap.has(to)) {
      linkMap.set(to, { label, to });
    }
  };

  for (const entry of topGames) {
    addLink(entry.game.title, `/games/${entry.game.slug}`);
  }

  for (const genre of matchingGenres) {
    addLink(`${genre.name} Timeline`, `/?genre=${encodeURIComponent(genre.name)}&view=timeline`);
  }

  for (const decade of parsed.decades) {
    const label = `${decade}s`;
    addLink(`${label} Timeline`, `/?decade=${encodeURIComponent(label)}&view=timeline`);
  }

  for (const entry of topGames) {
    if (entry.matchedFields.has('engine') && entry.game.engine) {
      addLink(
        `${entry.game.engine} Timeline`,
        `/?engine=${encodeURIComponent(entry.game.engine)}&view=timeline`
      );
    }
    if (entry.matchedFields.has('developer') && entry.game.developer) {
      addLink(
        `${entry.game.developer} Timeline`,
        `/?developer=${encodeURIComponent(entry.game.developer)}&view=timeline`
      );
    }
    if (entry.matchedFields.has('director') && entry.game.director) {
      addLink(
        `${entry.game.director} Timeline`,
        `/?director=${encodeURIComponent(entry.game.director)}&view=timeline`
      );
    }
    if (entry.matchedFields.has('composer') && entry.game.composer) {
      addLink(
        `${entry.game.composer} Timeline`,
        `/?composer=${encodeURIComponent(entry.game.composer)}&view=timeline`
      );
    }
    if (entry.matchedFields.has('platform') && entry.matchedPlatform) {
      addLink(
        `${entry.matchedPlatform} Timeline`,
        `/?platform=${encodeURIComponent(entry.matchedPlatform)}&view=timeline`
      );
    }
  }

  const primaryGenre = topGames[0]?.game?.genre?.name;
  if (primaryGenre) {
    addLink(`${primaryGenre} Timeline`, `/?genre=${encodeURIComponent(primaryGenre)}&view=timeline`);
  }

  return Array.from(linkMap.values());
}

function formatGameFallbackLine(game) {
  const genreName = game.genre?.name || 'Uncategorized';
  const details = [];
  if (game.director) {
    details.push(`Director: ${game.director}`);
  }
  if (game.composer) {
    details.push(`Composer: ${game.composer}`);
  }
  if (game.engine) {
    details.push(`Engine: ${game.engine}`);
  }
  if (Array.isArray(game.platforms) && game.platforms.length > 0) {
    details.push(`Platforms: ${game.platforms.join(', ')}`);
  }
  const metaSuffix = details.length > 0 ? `; ${details.join('; ')}` : '';
  return `- ${game.title} (${game.releaseYear}, ${genreName}) by ${game.developer}${metaSuffix}`;
}

function buildFallbackAnswer(question, topGames, suggestedLinks) {
  if (topGames.length === 0) {
    return `GameVault's database does not currently contain an entry matching "${question}". You can browse the encyclopedia index or create a new article.`;
  }

  const threshold = Math.max(15, topGames[0].score * 0.35);
  const primary = topGames.filter((entry) => entry.score >= threshold);
  const displayed = primary.length > 0 ? primary : topGames;
  const secondary = topGames.filter((entry) => !displayed.includes(entry));

  const lines = [];
  if (displayed.length === 1) {
    const g = displayed[0].game;
    lines.push(formatGameFallbackLine(g).slice(2));
    if (g.summary) {
      lines.push(g.summary);
    }
  } else {
    lines.push(`Matched ${displayed.length} GameVault entries:`);
    for (const entry of displayed) {
      lines.push(formatGameFallbackLine(entry.game));
    }
  }

  if (secondary.length > 0) {
    const refs = secondary.map((entry) => entry.game.title).join(', ');
    lines.push(`Related cross-referenced entries: ${refs}.`);
  }

  const timelineLinks = suggestedLinks.filter((link) => link.to.includes('view=timeline'));
  if (timelineLinks.length > 0) {
    lines.push(
      `Timeline links: ${timelineLinks.map((link) => link.label).join(', ')}.`
    );
  }

  return lines.join('\n\n');
}

async function callGeminiClosedBook(question, topGames, matchingGenres, allGenres, suggestedLinks) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || !question) {
    return null;
  }

  const configuredModel =
    (process.env.GEMINI_MODEL || 'gemini-flash-lite-latest').trim() || 'gemini-flash-lite-latest';
  const candidateModels = Array.from(
    new Set(
      [
        configuredModel,
        'gemini-flash-lite-latest',
        'gemini-flash-latest',
        'gemini-3.5-flash-lite',
      ].filter(Boolean)
    )
  );

  const contextPayload = {
    matchedGames: topGames.map(({ game }) => ({
      title: game.title,
      slug: game.slug,
      path: `/games/${game.slug}`,
      subtitle: game.subtitle || '',
      genre: game.genre?.name || '',
      releaseYear: game.releaseYear,
      developer: game.developer,
      publisher: game.publisher || '',
      director: game.director || '',
      composer: game.composer || '',
      engine: game.engine || '',
      modes: game.modes || '',
      platforms: game.platforms || [],
      summary: game.summary,
      content: String(game.content || '').slice(0, 6000),
    })),
    matchingGenres: matchingGenres.map((genre) => ({
      name: genre.name,
      slug: genre.slug,
      description: genre.description || '',
      timelinePath: `/?genre=${encodeURIComponent(genre.name)}&view=timeline`,
    })),
    catalogGenres: allGenres.map((genre) => ({
      name: genre.name,
      description: genre.description || '',
    })),
    suggestedLinks,
  };

  const systemInstruction = [
    'You are the GameVault AI Navigator, a strict closed-book encyclopedia assistant.',
    'Answer ONLY using the provided GameVault MongoDB records JSON.',
    'NEVER browse external websites, NEVER use outside knowledge, and NEVER invent games, facts, credits, or release dates absent from the provided records.',
    'If no record in the provided JSON answers the question, state clearly that GameVault does not currently contain that information and suggest browsing the catalog (/) or creating a new article (/games/new).',
    'Include concrete internal paths from the records such as /games/<slug>, /?genre=<Genre>&view=timeline, and /?engine=<Engine>&view=timeline when relevant.',
    'Keep the response concise, neutral, and encyclopedic.',
  ].join(' ');

  const userPrompt = `Question: ${question}\n\nGameVault MongoDB Records:\n${JSON.stringify(
    contextPayload
  )}`;

  const requestBody = JSON.stringify({
    systemInstruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 600,
    },
  });

  try {
    let response = null;
    for (const candidateModel of candidateModels) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        candidateModel
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
        signal: AbortSignal.timeout(15000),
      });
      if (response.status !== 404) {
        break;
      }
    }

    if (!response || !response.ok) {
      return null;
    }

    const data = await response.json();
    const parts = data?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) {
      return null;
    }

    const text = parts
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();

    return text || null;
  } catch {
    return null;
  }
}

router.post(
  '/ask',
  [
    body('question')
      .isString()
      .trim()
      .isLength({ min: 2, max: 300 })
      .withMessage('Question must be between 2 and 300 characters'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const question = req.body.question;
      const [games, genres] = await Promise.all([
        Game.find({ archived: { $ne: true } })
          .populate('genre', 'name slug description')
          .sort({ releaseYear: -1, title: 1 })
          .lean(),
        Genre.find().select('name slug description').sort({ name: 1 }).lean(),
      ]);

      const parsed = parseQuestion(question);
      const scoredGames = games
        .map((game) => scoreGame(game, parsed))
        .filter((entry) => entry.score > 0)
        .sort(
          (a, b) =>
            b.score - a.score ||
            b.game.releaseYear - a.game.releaseYear ||
            a.game.title.localeCompare(b.game.title)
        );

      const topGames = scoredGames.slice(0, 6);
      const matchingGenres = matchGenres(genres, parsed);

      const sources = topGames.map(({ game }) => ({
        title: game.title,
        slug: game.slug,
        genre: game.genre?.name || '',
        releaseYear: game.releaseYear,
        developer: game.developer,
      }));

      const suggestedLinks = buildSuggestedLinks(topGames, matchingGenres, parsed);

      const aiAnswer = await callGeminiClosedBook(
        question,
        topGames,
        matchingGenres,
        genres,
        suggestedLinks
      );

      if (aiAnswer) {
        return res.status(200).json({
          answer: aiAnswer,
          mode: 'ai-grounded',
          sources,
          suggestedLinks,
        });
      }

      const fallbackAnswer = buildFallbackAnswer(question, topGames, suggestedLinks);
      res.status(200).json({
        answer: fallbackAnswer,
        mode: 'database-local',
        sources,
        suggestedLinks,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
