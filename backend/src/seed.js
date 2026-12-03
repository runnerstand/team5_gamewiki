import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { connectDB } from './config/db.js';
import User from './models/User.js';
import Genre from './models/Genre.js';
import Game from './models/Game.js';
import Revision, { pickSnapshot } from './models/Revision.js';
import { extractWikiLinks } from './utils/wikilinks.js';

const USER_DATA = [
  {
    username: 'archivist',
    email: 'archivist@gamevault.local',
    passwordPlain: 'archivist123',
    role: 'admin',
    bio: 'Lead encyclopedia administrator.',
  },
  {
    username: 'player1',
    email: 'player1@gamevault.local',
    passwordPlain: 'player123',
    role: 'user',
    bio: 'Community contributor focused on roguelikes and action games.',
  },
  {
    username: 'curator2',
    email: 'curator2@gamevault.local',
    passwordPlain: 'curator123',
    role: 'user',
    bio: 'RPG and indie platformer archivist.',
  },
];

const GENRE_DATA = [
  { name: 'Action RPG', slug: 'action-rpg', description: 'Real-time combat combined with character progression.' },
  { name: 'Simulation', slug: 'simulation', description: 'Systems modeling life, farming, or management.' },
  { name: 'Roguelike', slug: 'roguelike', description: 'Procedural runs with permanent progression between attempts.' },
  { name: 'Metroidvania', slug: 'metroidvania', description: 'Interconnected world exploration gated by traversal abilities.' },
  { name: 'Puzzle', slug: 'puzzle', description: 'Logic and spatial problem-solving challenges.' },
  { name: 'CRPG', slug: 'crpg', description: 'Party-based role-playing adapted from tabletop rulesets.' },
];

const GAME_DATA = [
  {
    slug: 'elden-ring',
    title: 'Elden Ring',
    subtitle: '2022 action role-playing video game',
    genreSlug: 'action-rpg',
    releaseYear: 2022,
    developer: 'FromSoftware',
    publisher: 'Bandai Namco Entertainment',
    director: 'Hidetaka Miyazaki',
    platforms: ['PC', 'PlayStation 4', 'PlayStation 5', 'Xbox One', 'Xbox Series X/S'],
    engine: 'FromSoftware proprietary engine',
    modes: 'Single-player, multiplayer',
    rating: 9.6,
    summary: 'Elden Ring is a 2022 action role-playing game developed by FromSoftware and published by Bandai Namco Entertainment. Directed by Hidetaka Miyazaki with worldbuilding provided by fantasy writer George R. R. Martin, the game follows an exiled Tarnished warrior traversing the Lands Between to repair the shattered Elden Ring and become the Elden Lord.',
    content: `## Gameplay

Elden Ring is played from a third-person perspective in an open-world environment divided into six main regions, including Limgrave, Liurnia of the Lakes, Caelid, and the Altus Plateau. Players navigate the overworld on foot or mounted on Torrent, a spectral steed capable of double-jumping across cliffs and spirit springs. Combat builds directly on the stamina and weapon-skill design established in [[Dark Souls]], while rewarding non-linear discovery similar to [[Hollow Knight]].

## Setting and plot

The story takes place in the Lands Between after the destruction of the titular Elden Ring and the disappearance of Queen Marika the Eternal. Her demigod offspring claimed the shards of the ring known as Great Runes. Their resulting war, the Shattering, left the realm without a ruler. The player character is one of the Tarnished recalled by lost grace to defeat the shardbearers and enter the Erdtree at Leyndell.

## Development and reception

Production began in 2017 following the final Dark Souls III expansion. Released in February 2022, Elden Ring received universal acclaim for its world layout, combat build variety, and boss encounters.`,
  },
  {
    slug: 'dark-souls',
    title: 'Dark Souls',
    subtitle: '2011 action role-playing video game',
    genreSlug: 'action-rpg',
    releaseYear: 2011,
    developer: 'FromSoftware',
    publisher: 'Namco Bandai Games',
    director: 'Hidetaka Miyazaki',
    platforms: ['PC', 'PlayStation 3', 'Xbox 360', 'PlayStation 4', 'Xbox One', 'Nintendo Switch'],
    engine: 'FromSoftware proprietary engine',
    modes: 'Single-player, multiplayer',
    rating: 9.5,
    summary: 'Dark Souls is a 2011 action role-playing game developed by FromSoftware and directed by Hidetaka Miyazaki. Set in the decaying kingdom of Lordran, it tasks an Undead pilgrim with ringing the Bells of Awakening and deciding the fate of the First Flame.',
    content: `## Gameplay

Dark Souls takes place across an interconnected vertical map where shortcuts link distant areas back to Firelink Shrine without fast travel during the first half of the campaign. Combat revolves around careful stamina management, directional blocking, parrying, and managing Estus Flasks at Bonfire checkpoints. Its deliberate pacing and environmental storytelling directly influenced [[Elden Ring]] and indie titles such as [[Hollow Knight]].

## Setting and plot

In the Age of Ancients, the world was ruled by everlasting dragons until four beings discovered Lord Souls within the First Flame: Gwyn, the Witch of Izalith, Nito, and the Furtive Pygmy. As the fire fades and the Undead Curse spreads across Lordran, the Chosen Undead escapes the Undead Asylum to gather the Lord Souls and confront Gwyn at the Kiln of the First Flame.

## Development and reception

Conceived as a spiritual successor to Demon's Souls, Dark Souls launched in September 2011 and established the Soulslike subgenre. A Remastered edition arrived in May 2018 with updated frame rates and online matchmaking.`,
  },
  {
    slug: 'stardew-valley',
    title: 'Stardew Valley',
    subtitle: '2016 farm life simulation video game',
    genreSlug: 'simulation',
    releaseYear: 2016,
    developer: 'ConcernedApe',
    publisher: 'ConcernedApe',
    director: 'Eric Barone',
    platforms: ['PC', 'Nintendo Switch', 'PlayStation 4', 'Xbox One', 'iOS', 'Android'],
    engine: 'MonoGame',
    modes: 'Single-player, multiplayer',
    rating: 9.5,
    summary: "Stardew Valley is a 2016 farm life simulation role-playing game developed by Eric Barone under the studio name ConcernedApe. Players inherit their grandfather's dilapidated farm plot in Pelican Town and manage daily energy and seasonal calendars across crop cultivation, livestock care, mining, fishing, foraging, and social relationships.",
    content: `## Gameplay

Each in-game year consists of four 28-day seasons, Spring, Summer, Fall, and Winter, that determine which crops grow, which wild plants appear, and which fish inhabit the local rivers and ocean. Players clear overgrown weeds, boulders, and trees to plant seasonal seeds, construct barns and coops for livestock, and process raw goods into artisan products. Alongside [[Celeste]], it became one of the most widely played independent releases on Nintendo Switch.

## Setting and plot

The game opens with the protagonist leaving a corporate desk job at the Joja Corporation to restore a family farm in Stardew Valley. Pelican Town faces economic decline, symbolized by the ruined Community Center. Players can restore the town by completing item bundles for forest spirits called Junimos, or purchase a JojaMart membership to fund infrastructure projects directly with gold.

## Development and reception

Eric Barone developed Stardew Valley solo over four and a half years, writing the C# codebase, drawing all pixel art sprites, and composing the soundtrack himself. By early 2024, total sales surpassed 30 million copies across all platforms.`,
  },
  {
    slug: 'hades',
    title: 'Hades',
    subtitle: '2020 roguelike action dungeon crawler',
    genreSlug: 'roguelike',
    releaseYear: 2020,
    developer: 'Supergiant Games',
    publisher: 'Supergiant Games',
    director: 'Greg Kasavin',
    platforms: ['PC', 'Nintendo Switch', 'PlayStation 4', 'PlayStation 5', 'Xbox One', 'Xbox Series X/S'],
    engine: 'Supergiant proprietary engine',
    modes: 'Single-player',
    rating: 9.3,
    summary: "Hades is a 2020 roguelike action dungeon crawler developed and published by Supergiant Games. Players control Zagreus, the prince of the Greek Underworld, as he repeatedly attempts to fight his way out of his father's realm to reach Mount Olympus and uncover the truth about his mother, Persephone.",
    content: `## Gameplay

Runs are presented in an isometric perspective through procedurally arranged chambers spanning four biomes: Tartarus, Asphodel, Elysium, and the Temple of Styx. Before each escape attempt, Zagreus selects one of six Infernal Arms, including a sword, bow, shield, spear, twin fists, and adamant rail. Clearing chambers grants temporary Boons from Olympian gods that modify attacks, dashes, and cast abilities. Critics frequently grouped Hades alongside [[Celeste]] and [[Hollow Knight]] as a benchmark for responsive indie action design.

## Setting and plot

After learning that Nyx is not his birth mother, Zagreus resolves to escape the Underworld and find Persephone on the mortal surface. Lord Hades opposes his son's escape and orders the Fury sisters, the bone hydra Lernie, and the heroes Theseus and Asterius to stop him.

## Development and reception

Supergiant Games launched Hades in early access in December 2018 before releasing version 1.0 in September 2020. The game won Best Independent Game and Best Action Game at The Game Awards 2020, as well as the 2021 Hugo Award for Best Video Game.`,
  },
  {
    slug: 'hollow-knight',
    title: 'Hollow Knight',
    subtitle: '2017 Metroidvania action-adventure game',
    genreSlug: 'metroidvania',
    releaseYear: 2017,
    developer: 'Team Cherry',
    publisher: 'Team Cherry',
    director: 'Ari Gibson, William Pellen',
    platforms: ['PC', 'Nintendo Switch', 'PlayStation 4', 'Xbox One'],
    engine: 'Unity',
    modes: 'Single-player',
    rating: 9.4,
    summary: 'Hollow Knight is a 2017 Metroidvania action-adventure game developed and published by independent Australian studio Team Cherry. The player controls a silent insectoid warrior exploring Hallownest, a subterranean kingdom ruined by a supernatural plague known as the Infection.',
    content: `## Gameplay

Gameplay centers on 2D side-scrolling exploration, platforming, and melee combat using a sword-like weapon called a Nail. Damaging enemies builds Soul, which mends lost health masks or fuels offensive spells. Late-game platforming gauntlets such as the White Palace recall the precision movement challenges of [[Celeste]], while its corpse-run currency mechanic draws inspiration from [[Dark Souls]].

## Setting and plot

Long before the game begins, the Pale King established the civilization of Hallownest, displacing the worship of an ancient moth deity called the Radiance. When the Radiance spread the orange Infection through dreams, the Pale King sealed the goddess inside the Black Egg Temple using a hollow Void vessel. The player's Knight descends to break the seals of the three Dreamers and confront the source of the plague.

## Development and reception

Funded through a 2014 Kickstarter campaign, Hollow Knight launched in February 2017 and received four free content expansions: Hidden Dreams, The Grimm Troupe, Lifeblood, and Godmaster.`,
  },
  {
    slug: 'celeste',
    title: 'Celeste',
    subtitle: '2018 precision platform video game',
    genreSlug: 'puzzle',
    releaseYear: 2018,
    developer: 'Maddy Makes Games',
    publisher: 'Maddy Makes Games',
    director: 'Maddy Thorson',
    platforms: ['PC', 'Nintendo Switch', 'PlayStation 4', 'Xbox One'],
    engine: 'MonoGame',
    modes: 'Single-player',
    rating: 9.4,
    summary: 'Celeste is a 2018 precision platform game developed and published by Maddy Makes Games. Players guide Madeline as she climbs Celeste Mountain through tightly tuned single-screen obstacle rooms while confronting her anxiety and self-doubt.',
    content: `## Gameplay

Madeline can jump, climb walls for a limited stamina duration, and execute a single eight-directional air dash that refreshes upon touching ground or hitting crystal pickups. Each chapter introduces a distinct spatial puzzle mechanic, including momentum traffic blocks, dream tunnels, feathers, and shifting winds. Instant room respawns keep the failure loop tight, inviting comparisons to [[Hollow Knight]] and [[Portal 2]] for room-by-room mechanical escalation, while sharing the MonoGame foundation used by [[Stardew Valley]].

## Setting and plot

Determined to prove herself by reaching the summit of Celeste Mountain in British Columbia, Madeline encounters Theo, an optimistic traveler, an elderly hiker named Granny, and Badeline, a physical manifestation of her own panic attacks summoned by the mountain's supernatural power. Rather than defeating Badeline permanently, Madeline learns to cooperate with her to reach the peak.

## Development and reception

Expanded from a four-day PICO-8 game jam prototype created in 2015, Celeste launched in January 2018 with a soundtrack by Lena Raine. It won Best Independent Game and Games for Impact at The Game Awards 2018, followed by the free Chapter 9 Farewell update in September 2019.`,
  },
  {
    slug: 'portal-2',
    title: 'Portal 2',
    subtitle: '2011 puzzle-platform video game',
    genreSlug: 'puzzle',
    releaseYear: 2011,
    developer: 'Valve',
    publisher: 'Valve',
    director: 'Joshua Weier',
    platforms: ['PC', 'PlayStation 3', 'Xbox 360', 'Nintendo Switch'],
    engine: 'Source',
    modes: 'Single-player, cooperative multiplayer',
    rating: 9.5,
    summary: 'Portal 2 is a 2011 puzzle-platform game developed and published by Valve. Set in the dilapidated Aperture Science Enrichment Center after the events of the 2007 original, the game tasks players with solving spatial physics puzzles using a handheld device that links two surfaces with inter-dimensional portals.',
    content: `## Gameplay

Played from a first-person perspective, Portal 2 requires players to navigate test chambers using the Aperture Science Handheld Portal Device, which fires blue and orange oval portals onto flat surfaces coated with lunar conversion gel. Momentum is conserved between portals, and new mechanics add Thermal Discouragement Beams, Hard Light Bridges, Aerial Faith Plates, Excursion Funnels, and three colored Mobility Gels.

## Setting and plot

Protagonist Chell awakens from extended stasis in an overgrown Aperture Science facility, guided by a personality core named Wheatley. While attempting to escape, the pair reactivate GLaDOS. After Wheatley seizes control of the facility mainframe and banishes Chell and GLaDOS into the mid-20th-century salt mines below, Chell uncovers recordings from Aperture founder Cave Johnson and his assistant Caroline.

## Development and reception

Valve expanded the Portal team to over 30 developers, integrating paint mechanics from Tag: The Power of Paint alongside a dedicated two-player cooperative campaign starring Atlas and P-Body. Released in April 2011, Portal 2 received wide acclaim for its writing, voice acting, and spatial puzzle design.`,
  },
  {
    slug: 'baldurs-gate-3',
    title: "Baldur's Gate 3",
    subtitle: '2023 role-playing video game',
    genreSlug: 'crpg',
    releaseYear: 2023,
    developer: 'Larian Studios',
    publisher: 'Larian Studios',
    director: 'Swen Vincke',
    platforms: ['PC', 'PlayStation 5', 'Xbox Series X/S'],
    engine: 'Divinity 4.0',
    modes: 'Single-player, multiplayer',
    rating: 9.7,
    summary: "Baldur's Gate 3 is a 2023 role-playing video game developed and published by Larian Studios. Set in the Forgotten Realms campaign setting of Dungeons & Dragons, the game follows a party of adventurers infected with mind flayer tadpoles as they search for a cure across the Sword Coast and the city of Baldur's Gate.",
    content: `## Gameplay

Adapting the Dungeons & Dragons 5th Edition ruleset, Baldur's Gate 3 combines real-time party exploration with turn-based tactical combat governed by initiative rolls, action economy, spell slots, and environmental surfaces. Conversations and world interactions use a visible 20-sided d20 die modified by ability scores and proficiencies. Alongside [[Elden Ring]], it set new commercial milestones for single-player role-playing games in the 2020s.

## Setting and plot

Taking place in 1492 DR, the narrative begins aboard a mind flayer nautiloid warship where the protagonist and companions such as Shadowheart, Astarion, Gale, Lae'zel, Wyll, and Karlach are implanted with illithid parasites. Shielded by a mysterious astral prism, the party uncovers a conspiracy involving the cult of the Absolute and the Dead Three gods: Bane, Bhaal, and Myrkul.

## Development and reception

Larian Studios spent six years developing the game, operating an early access release from October 2020 until the August 2023 PC launch. It became the first game to win Game of the Year at all five major industry award ceremonies.`,
  },
];

async function seed() {
  await connectDB();

  const usersByName = {};
  for (const entry of USER_DATA) {
    const passwordHash = await bcrypt.hash(entry.passwordPlain, 10);
    const saved = await User.findOneAndUpdate(
      { username: entry.username },
      {
        username: entry.username,
        email: entry.email,
        password: passwordHash,
        role: entry.role,
        bio: entry.bio,
      },
      { upsert: true, new: true }
    );
    usersByName[entry.username] = saved;
  }

  const genresBySlug = {};
  for (const genre of GENRE_DATA) {
    const saved = await Genre.findOneAndUpdate(
      { slug: genre.slug },
      genre,
      { upsert: true, new: true }
    );
    genresBySlug[genre.slug] = saved._id;
  }

  const seededSlugs = GAME_DATA.map((entry) => entry.slug);
  const existingSeededGames = await Game.find({ slug: { $in: seededSlugs } }).select('_id').lean();
  if (existingSeededGames.length > 0) {
    await Revision.deleteMany({ article: { $in: existingSeededGames.map((g) => g._id) } });
  }

  const gamesBySlug = {};
  for (const entry of GAME_DATA) {
    const { genreSlug, ...fields } = entry;
    const links = extractWikiLinks(fields.content);

    const game = await Game.findOneAndUpdate(
      { slug: fields.slug },
      {
        ...fields,
        genre: genresBySlug[genreSlug],
        author: usersByName.archivist._id,
        version: 1,
        archived: false,
        links,
      },
      { upsert: true, new: true }
    );

    const rev1 = await Revision.create({
      article: game._id,
      revisionNumber: 1,
      editor: usersByName.archivist._id,
      ...pickSnapshot(game),
      editSummary: 'Initial article creation',
      status: 'approved',
      reviewedBy: usersByName.archivist._id,
    });

    game.currentRevision = rev1._id;
    await game.save();
    gamesBySlug[game.slug] = game;
  }

  const eldenRing = gamesBySlug['elden-ring'];
  const eldenRingV2Content = `${eldenRing.content}

A major expansion, Shadow of the Erdtree, launched in June 2024 and added the Realm of Shadow alongside over 25 million lifetime base game copies sold worldwide.`;

  const eldenRingSnapshotV2 = {
    ...pickSnapshot(eldenRing),
    content: eldenRingV2Content,
  };

  const eldenRev2 = await Revision.create({
    article: eldenRing._id,
    revisionNumber: 2,
    editor: usersByName.archivist._id,
    ...eldenRingSnapshotV2,
    editSummary: 'Added Shadow of the Erdtree expansion details and sales milestone',
    status: 'approved',
    reviewedBy: usersByName.archivist._id,
  });

  eldenRing.content = eldenRingV2Content;
  eldenRing.links = extractWikiLinks(eldenRingV2Content);
  eldenRing.version = 2;
  eldenRing.currentRevision = eldenRev2._id;
  await eldenRing.save();

  const hades = gamesBySlug.hades;
  const hadesPendingContent = `${hades.content}

Duo Boons combine powers from two Olympian gods during a single escape attempt, rewarding players who plan synergies across chambers. A direct sequel, Hades II, entered early access in May 2024.`;

  await Revision.create({
    article: hades._id,
    revisionNumber: 2,
    editor: usersByName.player1._id,
    ...pickSnapshot(hades),
    content: hadesPendingContent,
    editSummary: 'Added Duo Boon synergy note and Hades II early access mention',
    status: 'pending',
  });

  console.log(
    `Seeded ${USER_DATA.length} users, ${GENRE_DATA.length} genres, ${GAME_DATA.length} games, 9 approved revisions, and 1 pending revision.`
  );
  await mongoose.disconnect();
}

seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
