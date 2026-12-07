import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { connectDB } from './config/db.js';
import User from './models/User.js';
import Genre from './models/Genre.js';
import Game from './models/Game.js';
import Revision, { pickSnapshot } from './models/Revision.js';
import Notification from './models/Notification.js';
import NewsItem from './models/NewsItem.js';
import Discussion from './models/Discussion.js';
import Team from './models/Team.js';
import { extractWikiLinks } from './utils/wikilinks.js';

const INDIE_CLASSICS_SLUGS = new Set([
  'super-mario-bros',
  'super-metroid',
  'portal-2',
  'stardew-valley',
  'hollow-knight',
  'celeste',
  'hades',
  'balatro',
]);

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
  { name: 'Metroidvania', slug: 'metroidvania', description: 'Interconnected world exploration gated by traversal abilities.' },
  { name: 'Roguelike', slug: 'roguelike', description: 'Procedural runs with permanent progression between attempts.' },
  { name: 'Simulation', slug: 'simulation', description: 'Systems modeling life, farming, or management.' },
  { name: 'Puzzle', slug: 'puzzle', description: 'Logic and spatial problem-solving challenges.' },
  { name: 'CRPG', slug: 'crpg', description: 'Party-based role-playing adapted from tabletop rulesets.' },
  { name: 'First-Person Shooter', slug: 'first-person-shooter', description: 'Weapon-based combat experienced from a first-person perspective.' },
  { name: 'Platformer', slug: 'platformer', description: 'Precision jumping and traversal across suspended obstacles and stages.' },
  { name: 'Survival Horror', slug: 'survival-horror', description: 'Atmospheric horror emphasizing vulnerability, tension, and scarce resources.' },
];

const GAME_DATA = [
  {
    slug: 'super-mario-bros',
    title: 'Super Mario Bros.',
    subtitle: '1985 platform video game',
    genreSlug: 'platformer',
    releaseYear: 1985,
    developer: 'Nintendo',
    publisher: 'Nintendo',
    director: 'Shigeru Miyamoto',
    composer: 'Koji Kondo',
    platforms: ['NES', 'Game Boy Color', 'Game Boy Advance', 'Nintendo Switch'],
    engine: 'Custom NES assembly',
    modes: 'Single-player, multiplayer',
    rating: 9.4,
    hasSpoilers: false,
    coverImage: 'https://upload.wikimedia.org/wikipedia/en/0/03/Super_Mario_Bros._box.png',
    coverCaption: 'North American NES box art for Super Mario Bros.',
    summary: 'Super Mario Bros. is a 1985 platform game developed and published by Nintendo for the Nintendo Entertainment System. Directed by Shigeru Miyamoto with music composed by Koji Kondo, it follows Mario and Luigi across the Mushroom Kingdom to rescue Princess Toadstool from Bowser.',
    content: `## Gameplay

Super Mario Bros. is a side-scrolling 2D platformer divided into eight worlds of four stages each. Characters move from left to right across overland plains, subterranean caverns, underwater depths, and castle interiors, jumping over pits and stomping enemies such as Goombas and Koopa Troopas. Power-ups discovered inside blocks—including the Super Mushroom, Fire Flower, and Starman—modify character size, grant projectile attacks, or bestow temporary invincibility.

## Setting and plot

Set in the Mushroom Kingdom after an invasion by the turtle-like Koopa clan led by King Bowser, the realm's citizens are transformed by dark magic into stones, bricks, and plants. Only Princess Toadstool possesses the ability to undo the curse, prompting Mario—joined by Luigi in two-player alternating play—to traverse eight regions and confront Bowser across castle bridges.

## Development and reception

Designed by Shigeru Miyamoto and Takashi Tezuka as a cartridge flagship for the Famicom and NES, the game codified horizontal camera scrolling and momentum-sensitive jump physics. Its kinetic level pacing influenced generations of platformers including [[Celeste]] alongside Nintendo's later 2D design work on [[Super Metroid]], becoming a foundational commercial success for home consoles.`,
  },
  {
    slug: 'doom',
    title: 'Doom',
    subtitle: '1993 first-person shooter video game',
    genreSlug: 'first-person-shooter',
    releaseYear: 1993,
    developer: 'id Software',
    publisher: 'id Software',
    director: 'John Romero',
    composer: 'Bobby Prince',
    platforms: ['DOS', 'PC', 'PlayStation', 'Nintendo Switch', 'PlayStation 4', 'Xbox One'],
    engine: 'id Tech 1',
    modes: 'Single-player, multiplayer',
    rating: 9.4,
    hasSpoilers: false,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2280/header.jpg',
    coverCaption: 'Promotional key art for Doom',
    summary: 'Doom is a 1993 first-person shooter developed and published by id Software. Directed by John Romero and powered by the id Tech 1 engine, the game casts an unnamed space marine fighting through demonic forces across the moons of Mars and Hell.',
    content: `## Gameplay

Played from a first-person perspective across three nine-level episodes in its original release, Doom emphasizes rapid horizontal movement through interconnected labyrinthine maps containing keycards, switches, environmental hazards, and secret rooms. Combat centers on an escalating arsenal—ranging from a chainsaw and shotgun to the plasma rifle and BFG 9000—alongside four-player networked cooperative and competitive Deathmatch modes.

## Setting and plot

After assaulting a superior officer who ordered him to fire on civilians, an unnamed marine is reassigned to security duty for the Union Aerospace Corporation on Mars. When UAC teleportation experiments between the Martian moons Phobos and Deimos open a rift to Hell, demonic entities overrun the research stations and kill or possess the garrison, leaving the lone survivor to fight through Phobos, Deimos, and Hell itself.

## Development and reception

Engineered by John Carmack using binary space partitioning and distributed initially as shareware in December 1993, Doom popularized both online competitive deathmatches and user-created WAD modifications. Its technical architecture and high-speed gunplay established the blueprint for subsequent PC shooters, directly preceding narrative-driven evolutions of the genre such as [[Half-Life]].`,
  },
  {
    slug: 'super-metroid',
    title: 'Super Metroid',
    subtitle: '1994 action-adventure video game',
    genreSlug: 'metroidvania',
    releaseYear: 1994,
    developer: 'Nintendo R&D1',
    publisher: 'Nintendo',
    director: 'Yoshio Sakamoto',
    composer: 'Kenji Yamamoto, Minako Hamano',
    platforms: ['SNES', 'Wii', 'Wii U', 'Nintendo Switch'],
    engine: 'Custom SNES engine',
    modes: 'Single-player',
    rating: 9.5,
    hasSpoilers: false,
    coverImage: 'https://upload.wikimedia.org/wikipedia/en/e/e4/Smetroidbox.jpg',
    coverCaption: 'North American SNES box art for Super Metroid',
    summary: 'Super Metroid is a 1994 action-adventure game developed by Nintendo R&D1 and published by Nintendo for the Super Nintendo Entertainment System. Directed by Yoshio Sakamoto, it follows bounty hunter Samus Aran exploring the interconnected caverns of planet Zebes to recover an infant Metroid from Space Pirates.',
    content: `## Gameplay

Super Metroid unfolds inside a single continuous 2D map partitioned into subterranean biomes across planet Zebes. Rather than linear stage clears, progression depends on locating permanent suit modules and weapon beams—such as the Morph Ball, High-Jump Boots, Speed Booster, Grapple Beam, and Space Jump—that open previously sealed passages, energy upgrades, and boss arenas while an automap tracks explored corridors.

## Setting and plot

Following the events of Metroid II: Return of Samus, Samus Aran delivers the last surviving Metroid larva to the Ceres space colony for research. Shortly after her departure, the Space Pirate commander Ridley raids the station and abducts the creature. Samus pursues Ridley back to a rebuilt planet Zebes, descending through Crateria, Brinstar, Norfair, the Wrecked Ship, and Maridia before facing Mother Brain in Tourian.

## Development and reception

Built on a 24-megabit SNES cartridge by Nintendo R&D1 and Intelligent Systems, Super Metroid combined wordless environmental storytelling with atmospheric audio composed by Kenji Yamamoto and Minako Hamano. Expanding beyond the linear stage layout of [[Super Mario Bros.]], its non-linear ability-gated structure became a defining pillar of the Metroidvania genre and directly influenced modern successors like [[Hollow Knight]].`,
  },
  {
    slug: 'half-life',
    title: 'Half-Life',
    subtitle: '1998 first-person shooter video game',
    genreSlug: 'first-person-shooter',
    releaseYear: 1998,
    developer: 'Valve',
    publisher: 'Sierra Studios',
    director: 'Ken Birdwell',
    composer: 'Kelly Bailey',
    platforms: ['PC', 'PlayStation 2'],
    engine: 'GoldSrc',
    modes: 'Single-player, multiplayer',
    rating: 9.5,
    hasSpoilers: true,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/70/header.jpg',
    coverCaption: 'Official Steam header artwork for Half-Life',
    summary: 'Half-Life is a 1998 first-person shooter developed by Valve and published by Sierra Studios. Following theoretical physicist Gordon Freeman after an experiment triggers an alien invasion inside the Black Mesa Research Facility, it replaced external cutscenes with uninterrupted first-person scripted sequences.',
    content: `## Gameplay

Moving away from the keycard-driven arena stages popularized by [[Doom]], Half-Life links its chapters into an unbroken narrative sequence where players retain first-person control during scripted events and dialogue. Gordon Freeman navigates flooded laboratories, rail transit tunnels, and surface warehouses using an HEV hazard suit, solving spatial puzzles alongside combat against alien creatures and squad-based military soldiers.

![First-person exploration inside the Black Mesa Research Facility in Half-Life](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/70/0000002354.600x338.jpg?t=1745368462)

## Setting and plot

Inside the remote Black Mesa Research Facility in New Mexico, theoretical physicist Gordon Freeman participates in an experiment on an anomalous crystal sample that causes a catastrophic Resonance Cascade. Portals tear open to the alien borderworld Xen, filling the complex with hostile fauna while government Hazardous Environment Combat Unit forces arrive to eliminate witnesses. Freeman battles to the Lambda Complex and crosses into Xen to destroy the Nihilanth.

## Development and reception

Valve's debut release heavily modified id Software's Quake engine into GoldSrc, introducing skeletal character animation and reactive squad artificial intelligence. Released in November 1998 to over 50 PC Game of the Year awards, it spurred the modding community behind Counter-Strike and established the shared universe later expanded in [[Portal 2]].`,
  },
  {
    slug: 'diablo-ii',
    title: 'Diablo II',
    subtitle: '2000 action role-playing video game',
    genreSlug: 'action-rpg',
    releaseYear: 2000,
    developer: 'Blizzard North',
    publisher: 'Blizzard Entertainment',
    director: 'David Brevik',
    composer: 'Matt Uelmen',
    platforms: ['PC', 'macOS'],
    engine: 'Blizzard North custom engine',
    modes: 'Single-player, multiplayer',
    rating: 9.3,
    hasSpoilers: false,
    coverImage: 'https://upload.wikimedia.org/wikipedia/en/d/d5/Diablo_II_Coverart.png',
    coverCaption: 'Retail cover art for Diablo II',
    summary: 'Diablo II is a 2000 action role-playing game developed by Blizzard North and published by Blizzard Entertainment. Directed by David Brevik, the game follows a band of heroes pursuing the Dark Wanderer across four acts of Sanctuary to stop the Prime Evils from corrupting the mortal realm.',
    content: `## Gameplay

Presented in an isometric 2D perspective, Diablo II features five playable classes—Amazon, Necromancer, Barbarian, Sorceress, and Paladin—each built around three branching skill trees and attribute investments. Areas, monster groups, and equipment are procedurally generated with randomized magical affixes, gem sockets, and set bonuses across single-player campaigns and online Battle.net sessions.

## Setting and plot

Following the ending of the original Diablo, the warrior who embedded the Lord of Terror's soulstone into his own forehead succumbs to corruption and heads eastward across Sanctuary as the Dark Wanderer. Tracking his trail from the Rogue Encampment through the desert city of Lut Gholein, the jungles of Kurast, and the Pandemonium Fortress, the player confronts Andariel, Duriel, Mephisto, and Diablo inside the Chaos Sanctuary.

## Development and reception

Blizzard North expanded on the real-time hack-and-slash loop of its 1996 predecessor, launching Diablo II in June 2000 followed by the Lord of Destruction expansion in 2001. Its randomized loot economy, skill-tree progression, and dark-fantasy worldbuilding influenced later isometric RPG traditions through [[Baldur's Gate 3]] as well as action-RPG contemporaries including [[Dark Souls]] and [[The Witcher 3: Wild Hunt]].`,
  },
  {
    slug: 'resident-evil-4',
    title: 'Resident Evil 4',
    subtitle: '2005 survival horror video game',
    genreSlug: 'survival-horror',
    releaseYear: 2005,
    developer: 'Capcom Production Studio 4',
    publisher: 'Capcom',
    director: 'Shinji Mikami',
    composer: 'Misao Senbongi, Shusaku Uchiyama',
    platforms: ['GameCube', 'PlayStation 2', 'PC', 'Wii', 'PlayStation 4', 'Xbox One', 'Nintendo Switch'],
    engine: 'Capcom proprietary engine',
    modes: 'Single-player',
    rating: 9.6,
    hasSpoilers: true,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/254700/header.jpg',
    coverCaption: 'Official Steam header artwork for Resident Evil 4 (2005)',
    summary: "Resident Evil 4 is a 2005 survival horror third-person shooter developed by Capcom Production Studio 4 and directed by Shinji Mikami. Government agent Leon S. Kennedy travels to a secluded rural region of Spain to rescue the U.S. President's daughter from a cult wielding parasitic organisms.",
    content: `## Gameplay

Replacing the static camera angles and fixed pre-rendered backgrounds of earlier franchise installments, Resident Evil 4 places the camera directly behind Leon S. Kennedy's shoulder during exploration and laser-sighted aiming. Encounters combine targeted limb shots, context-sensitive melee strikes, crowd management, and an attaché-case grid inventory alongside weapon upgrades purchased from a traveling Merchant.

## Setting and plot

Six years after the destruction of Raccoon City, former police officer Leon S. Kennedy works as a U.S. government agent dispatched to rural Spain to recover Ashley Graham, the kidnapped daughter of the President. Leon discovers that the villagers, known as Los Ganados, are controlled by the Los Iluminados cult and infected with ancient mind-controlling parasites called Las Plagas under the command of Osmund Saddler.

## Development and reception

After scrapping multiple early builds—one of which evolved into Devil May Cry—Shinji Mikami restarted development to modernize the series' combat tempo and spatial tension. Launched on GameCube in January 2005 before widespread multiplatform ports and a 2023 remake, its over-the-shoulder aiming perspective shaped third-person survival horror releases such as [[Alan Wake 2]].`,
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
    composer: 'Mike Morasky',
    platforms: ['PC', 'PlayStation 3', 'Xbox 360', 'Nintendo Switch'],
    engine: 'Source',
    modes: 'Single-player, cooperative multiplayer',
    rating: 9.5,
    hasSpoilers: true,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/620/header.jpg',
    coverCaption: 'Official Steam header artwork for Portal 2',
    summary: 'Portal 2 is a 2011 puzzle-platform game developed and published by Valve. Set in the dilapidated Aperture Science Enrichment Center after the events of the 2007 original, the game tasks players with solving spatial physics puzzles using a handheld device that links two surfaces with inter-dimensional portals.',
    content: `## Gameplay

### Portal physics and test elements

Played from a first-person perspective, Portal 2 centers on solving spatial physics puzzles inside enclosed test chambers using the Aperture Science Handheld Portal Device, commonly called the portal gun. Firing blue and orange oval portals onto flat surfaces coated with lunar-dust conversion panels creates visual and physical links across separated spaces while conserving linear momentum—a principle used to launch objects and the player character across chasms.

Building upon the weighted cubes, buttons, and energy turrets of the 2007 original, Portal 2 introduces Thermal Discouragement Beams redirected by reflection cubes, Hard Light Bridges, catapulting Aerial Faith Plates, tractor-like Excursion Funnels, and three fluid Mobility Gels: blue Repulsion Gel for high bouncing, orange Propulsion Gel for rapid acceleration, and white Conversion Gel that enables portal placement on non-conductive surfaces.

![Spatial portal test chamber inside the Aperture Science Enrichment Center in Portal 2](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/620/ss_f3f6787d74739d3b2ec8a484b5c994b3d31ef325.600x338.jpg?t=1790187113)

### Cooperative campaign

Alongside the single-player story, Portal 2 features a dedicated two-player cooperative campaign starring testing robots Atlas and P-Body, playable via split-screen or online multiplayer. Each robot operates an independent pair of portals, enabling four-portal puzzle sequences coordinated through an in-world ping pointer, countdown timer, and picture-in-picture camera view.

Following launch, Valve expanded the game's puzzle ecosystem with the free Peer Review cooperative course and the Perpetual Testing Initiative update, which added an integrated in-game chamber editor linked directly to Steam Workshop community sharing.

## Setting and plot

### Awakening and Aperture Science

Set within the shared science-fiction universe of [[Half-Life]], the single-player campaign follows silent test subject Chell awakening from centuries of suspended animation inside a decaying, plant-overgrown Aperture Science Enrichment Center. Assisted by a talkative British-accented personality sphere named Wheatley, Chell navigates ruined chambers from the first game in search of an escape route.

While trying to shut down facility defenses, Chell and Wheatley inadvertently reactivate the hostile artificial intelligence GLaDOS, who resumes lethal test chamber experiments. When Chell later transfers control of the central mainframe from GLaDOS to Wheatley, Wheatley grows corrupted by the chassis's power and casts both Chell and a battery-powered potato version of GLaDOS down an elevator shaft into the facility's sealed lower levels.

### Salt mines and history

Trapped miles underground inside mid-20th-century salt mines that housed Aperture Science's earliest testing spheres, Chell ascends through retro-industrial chambers dating from the 1950s through the 1980s. Pre-recorded loudspeaker announcements by eccentric Aperture founder Cave Johnson and his assistant Caroline trace the company's decline from shower-curtain contractor to desperate portal-research firm.

Uncovering that Caroline's consciousness formed the original template for GLaDOS, Chell and GLaDOS form a temporary truce and return to the surface facility to stop Wheatley before the reactor core melts down. After defeating Wheatley by projecting a portal onto the Moon, GLaDOS deletes Caroline's remaining persona and releases Chell into a sunlit wheat field.

## Development and reception

### Design expansion

Following the unexpected critical success of the original Portal inside The Orange Box, Valve expanded the development team from roughly eight contributors to more than 30 developers, led by director Joshua Weier alongside writers Erik Wolpaw, Jay Pinkerton, and Chet Faliszek. After hiring the student team behind DigiPen project Tag: The Power of Paint, Valve integrated their surface-coating mechanics into Aperture's Mobility Gels while upgrading the Source engine's dynamic lighting and facial animation.

Voice performances featured Ellen McLain reprising GLaDOS, Stephen Merchant as Wheatley, and J. K. Simmons as Cave Johnson, complemented by an adaptive electronic score by Mike Morasky and closing songs performed by Jonathan Coulton and The National.

### Critical acclaim

Released in April 2011 for Windows, macOS, PlayStation 3, and Xbox 360—and later bundled into Portal: Companion Collection for Nintendo Switch in 2022—Portal 2 received widespread critical acclaim for its puzzle pacing, comedic writing, environmental storytelling, and voice acting. It won Best Game at the 8th British Academy Video Games Awards and received widespread honors for its writing, puzzle design, and voice performances.`,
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
    composer: 'Motoi Sakuraba',
    platforms: ['PC', 'PlayStation 3', 'Xbox 360', 'PlayStation 4', 'Xbox One', 'Nintendo Switch'],
    engine: 'FromSoftware proprietary engine',
    modes: 'Single-player, multiplayer',
    rating: 9.5,
    hasSpoilers: true,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/570940/header.jpg',
    coverCaption: 'Official header artwork for Dark Souls',
    summary: 'Dark Souls is a 2011 action role-playing game developed by FromSoftware and directed by Hidetaka Miyazaki. Set in the decaying kingdom of Lordran, it tasks an Undead pilgrim with ringing the Bells of Awakening and deciding the fate of the First Flame.',
    content: `## Gameplay

Dark Souls takes place across an interconnected vertical map where shortcuts link distant areas back to Firelink Shrine without fast travel during the first half of the campaign. Combat revolves around careful stamina management, directional blocking, parrying, and managing Estus Flasks at Bonfire checkpoints. Its dark-fantasy worldbuilding echoes classics like [[Diablo II]], while its deliberate pacing and environmental storytelling directly influenced [[Sekiro: Shadows Die Twice]], [[Elden Ring]], and indie titles such as [[Hollow Knight]].

![Gothic architecture and melee combat in Lordran from Dark Souls](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/570940/ss_3a71463e4ccaf28c5c27f6cf8d32a3a125f45404.600x338.jpg?t=1778518110)

## Setting and plot

In the Age of Ancients, the world was ruled by everlasting dragons until four beings discovered Lord Souls within the First Flame: Gwyn, the Witch of Izalith, Nito, and the Furtive Pygmy. As the fire fades and the Undead Curse spreads across Lordran, the Chosen Undead escapes the Undead Asylum to gather the Lord Souls and confront Gwyn at the Kiln of the First Flame.

## Development and reception

Conceived as a spiritual successor to Demon's Souls, Dark Souls launched in September 2011 and established the Soulslike subgenre. A Remastered edition arrived in May 2018 with updated frame rates and online matchmaking.`,
  },
  {
    slug: 'the-witcher-3-wild-hunt',
    title: 'The Witcher 3: Wild Hunt',
    subtitle: '2015 action role-playing video game',
    genreSlug: 'action-rpg',
    releaseYear: 2015,
    developer: 'CD Projekt Red',
    publisher: 'CD Projekt',
    director: 'Konrad Tomaszkiewicz',
    composer: 'Marcin Przybylowicz, Mikolaj Stroinski',
    platforms: ['PC', 'PlayStation 4', 'PlayStation 5', 'Xbox One', 'Xbox Series X/S', 'Nintendo Switch'],
    engine: 'REDengine 3',
    modes: 'Single-player',
    rating: 9.6,
    hasSpoilers: true,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/292030/header.jpg',
    coverCaption: 'Official Steam header artwork for The Witcher 3: Wild Hunt',
    summary: "The Witcher 3: Wild Hunt is a 2015 action role-playing game developed by CD Projekt Red and published by CD Projekt. Adapted from Andrzej Sapkowski's fantasy novels, it follows monster hunter Geralt of Rivia across the Northern Kingdoms as he searches for his adopted daughter Ciri.",
    content: `## Gameplay

Players explore a seamless open world divided into regions including White Orchard, Velen, Novigrad, the Skellige Isles, and Kaer Morhen on foot, by boat, or on Geralt's horse Roach. Third-person combat pairs steel and silver swords with five magical Signs, alchemy potions, and monster-tracking Witcher Senses, bridging dark-fantasy action progression descended from [[Diablo II]] with branching narrative consequences comparable to later epics such as [[Baldur's Gate 3]].

![Open-world horseback travel across the Northern Kingdoms in The Witcher 3: Wild Hunt](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/292030/f7f564ecedd09b3e503b071a637aeefdedbeedd8/ss_f7f564ecedd09b3e503b071a637aeefdedbeedd8.600x338.jpg?t=1793900434)

## Setting and plot

Amid an invasion of the Northern Kingdoms by the Nilfgaardian Empire, mutant monster slayer Geralt of Rivia tracks his former lover Yennefer of Vengerberg and learns that Ciri, his ward and Elder Blood heir, has returned. Pursued by the spectral riders of the Wild Hunt, Geralt navigates war-torn provinces, political intrigue, and ancient prophecies across quests shaped by prior choices.

## Development and reception

Built on CD Projekt Red's proprietary REDengine 3 over roughly three and a half years, The Witcher 3: Wild Hunt launched in May 2015 and received two expansive story add-ons, Hearts of Stone and Blood and Wine. It won numerous Game of the Year awards and sold more than 50 million copies worldwide.`,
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
    composer: 'Eric Barone',
    platforms: ['PC', 'Nintendo Switch', 'PlayStation 4', 'Xbox One', 'iOS', 'Android'],
    engine: 'MonoGame',
    modes: 'Single-player, multiplayer',
    rating: 9.5,
    hasSpoilers: false,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/413150/header.jpg',
    coverCaption: 'Official Steam header artwork for Stardew Valley',
    summary: "Stardew Valley is a 2016 farm life simulation role-playing game developed by Eric Barone under the studio name ConcernedApe. Players inherit their grandfather's dilapidated farm plot in Pelican Town and manage daily energy and seasonal calendars across crop cultivation, livestock care, mining, fishing, foraging, and social relationships.",
    content: `## Gameplay

### Seasonal farming and economy

Stardew Valley organizes time into four 28-day seasons—Spring, Summer, Fall, and Winter—that dictate crop viability, seasonal festivals, weather patterns, and wild forage availability. Players clear an overgrown homestead from several selectable farm layouts, tilling soil, watering seeds, raising barn and coop livestock, and crafting artisan equipment such as kegs, preserve jars, and cheese presses to convert raw harvests into higher-value goods.

Daily actions consume stamina and advance an in-game clock from 6:00 AM until 2:00 AM, requiring rest in the farmhouse to save progress and replenish energy. Alongside [[Celeste]], the title became one of the most widely played independent releases on Nintendo Switch, later adding four-player online and split-screen cooperative farming.

### Mining, fishing, and town life

Beyond agriculture, players build proficiency across five core skills—Farming, Mining, Foraging, Fishing, and Combat—unlocking crafting recipes and profession specializations every fifth level. Multi-floor mines north of Pelican Town, along with the desert Skull Cavern, combine resource excavation for copper, iron, gold, and iridium ores with real-time melee combat against subterranean creatures.

Fishing uses a timing-based vertical bar minigame across rivers, mountain lakes, and the ocean, while social progression allows players to converse with townsfolk, exchange gifts, trigger relationship cutscenes, and marry eligible residents.

## Setting and plot

### Pelican Town and the Community Center

The narrative opens with the protagonist resigning from an exhausting clerical position at the Joja Corporation after opening a sealed letter from their late grandfather, who bequeathed an old farmstead outside Pelican Town in Stardew Valley. Upon arrival, the valley's civic life shows signs of stagnation as the corporate retailer JojaMart undercuts local shopkeeper Pierre's general store and the town's Community Center stands in disrepair.

Inside the abandoned hall, players encounter forest spirits called Junimos and face a central structural choice: restore the Community Center rooms by fulfilling themed item bundles across the seasons, or purchase a JojaMart membership to fund regional repairs—such as the bus, bridge, minecarts, and greenhouse—directly with gold.

## Development and reception

### Solo development

Inspired by the Harvest Moon series, Seattle-based developer Eric Barone created Stardew Valley independently under the studio name ConcernedApe over roughly four and a half years. Barone wrote the C# codebase using Microsoft XNA—later migrated to MonoGame for cross-platform compatibility—while personally designing all pixel art sprites, character portraits, dialogue, and the musical score.

Released first for Windows in February 2016 via publisher Chucklefish before Barone assumed self-publishing duties across most platforms, the game earned widespread critical praise for its open-ended pacing, layered progression systems, and depth of community interaction.

### Commercial milestones

Supported by substantial free post-launch updates—including version 1.5's Ginger Island expansion and version 1.6's new farm type, festivals, and late-game mastery systems—Stardew Valley maintained strong long-tail popularity across PC, console, and mobile platforms. By early 2024, cumulative sales surpassed 30 million copies worldwide, establishing a benchmark for solo-authored independent successes later echoed by [[Balatro]].`,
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
    composer: 'Christopher Larkin',
    platforms: ['PC', 'Nintendo Switch', 'PlayStation 4', 'Xbox One'],
    engine: 'Unity',
    modes: 'Single-player',
    rating: 9.4,
    hasSpoilers: true,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/367520/header.jpg',
    coverCaption: 'Official Steam header artwork for Hollow Knight',
    summary: 'Hollow Knight is a 2017 Metroidvania action-adventure game developed and published by independent Australian studio Team Cherry. The player controls a silent insectoid warrior exploring Hallownest, a subterranean kingdom ruined by a supernatural plague known as the Infection.',
    content: `## Gameplay

### Exploration and mapping

Hollow Knight is a 2D side-scrolling Metroidvania set inside the interconnected subterranean ruins of Hallownest, carrying forward the ability-gated exploration structure established in [[Super Metroid]]. From the surface town of Dirtmouth, the player descends into distinct biomes—such as Forgotten Crossroads, Greenpath, Fungal Wastes, City of Tears, and Deepnest—unlocking traversal abilities including the Mothwing Cloak dash, Mantis Claw wall jump, Crystal Heart super-dash, and Monarch Wings double jump to reach previously inaccessible corridors.

Mapping relies on locating cartographer Cornifer in each region to purchase an initial area parchment, then resting at benches with the Quill equipped to update discovered rooms. Later optional platforming gauntlets such as the White Palace recall the precision movement demands of [[Celeste]], while Stag Stations and Tramways connect distant zones across the kingdom.

![Hand-drawn subterranean cavern exploration in Hollow Knight](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/367520/ss_5384f9f8b96a0b9934b2bc35a4058376211636d2.600x338.jpg?t=1776125684)

### Combat and charms

Melee combat centers on a sword-like weapon called the Nail, capable of horizontal slashes as well as upward and downward pogo strikes that bounce the protagonist off enemies and environmental hazards. Striking foes fills a Soul meter, which can be expended either to cast offensive spells—such as Vengeful Spirit, Desolate Dive, and Howling Wraiths—or to Focus and replenish damaged health masks.

Collectible Charms purchased from vendors or hidden throughout the world occupy limited notch slots at benches, altering Nail range, Soul generation, movement behavior, or defensive utilities. Echoing the death penalty of [[Dark Souls]], defeated players leave behind an aggressive Shade at the site of death, holding all accumulated Geo currency and capping maximum Soul until the Shade is defeated.

## Setting and plot

### Fall of Hallownest

Long before the game's events, a higher being known as the Pale King established the kingdom of Hallownest, bestowing sapience upon its insect inhabitants and supplanting the older worship of a moth deity called the Radiance. Forgotten by her followers, the Radiance persisted within collective memory and manifested an orange, mind-corrupting plague known as the Infection through dreams.

As infected bugs lost their minds and grew violently feral, Hallownest collapsed into ruin. Scattered remnants of the civilization—including the warrior Hornet, scholar Quirrel, and Nailmaster brothers—linger across its overgrown thoroughfares and flooded archives.

### The Vessel and Dreamers

To contain the Radiance, the Pale King created Vessels from the Void beneath the Abyss, intending to forge a hollow being devoid of thought or emotion. One Vessel—titled the Hollow Knight—was chosen to absorb the Radiance and sealed inside the Temple of the Black Egg, further locked by three sleeping guardians known as the Dreamers: Monomon the Teacher, Lurien the Watcher, and Herrah the Beast.

Over time, the seal weakened and the Infection resumed spreading. Drawn back to Hallownest, the player's Knight traverses the kingdom, obtains the Dream Nail to enter memories and minds, breaks the seals of the Dreamers, and either replaces the flawed Hollow Knight or confronts the Radiance directly across multiple endings.

## Development and reception

### Kickstarter and production

Developed by Adelaide-based independent studio Team Cherry—founded by Ari Gibson and William Pellen—Hollow Knight evolved from a 2013 Ludum Dare game jam entry titled Hungry Knight. A November 2014 Kickstarter campaign raised over AU$57,000, funding expansion of the hand-drawn 2D world built in the Unity engine with a melancholic orchestral and piano score composed by Christopher Larkin.

Following its Windows release on February 24, 2017, the game earned praise for its atmospheric art direction, sound design, and vast world scale, later launching on Nintendo Switch, PlayStation 4, and Xbox One in 2018.

### Post-launch expansions

Team Cherry supported Hollow Knight with four free content updates between 2017 and 2018: Hidden Dreams, The Grimm Troupe, Lifeblood, and Godmaster. These expansions introduced new boss encounters, Charms, quality-of-life refinements, and the boss-rush Godhome pantheons.

A planned playable-Hornet expansion grew in scope into a standalone sequel, Hollow Knight: Silksong, while the original release surpassed 2.8 million copies sold by February 2019 and remained a touchstone of modern indie Metroidvania design.`,
  },
  {
    slug: 'celeste',
    title: 'Celeste',
    subtitle: '2018 precision platform video game',
    genreSlug: 'platformer',
    releaseYear: 2018,
    developer: 'Maddy Makes Games',
    publisher: 'Maddy Makes Games',
    director: 'Maddy Thorson',
    composer: 'Lena Raine',
    platforms: ['PC', 'Nintendo Switch', 'PlayStation 4', 'Xbox One'],
    engine: 'MonoGame',
    modes: 'Single-player',
    rating: 9.4,
    hasSpoilers: true,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/504230/header.jpg',
    coverCaption: 'Official Steam header artwork for Celeste',
    summary: 'Celeste is a 2018 precision platform game developed and published by Maddy Makes Games. Players guide Madeline as she climbs Celeste Mountain through tightly tuned single-screen obstacle rooms while confronting her anxiety and self-doubt.',
    content: `## Gameplay

Madeline can jump, climb walls for a limited stamina duration, and execute a single eight-directional air dash that refreshes upon touching ground or hitting crystal pickups. Each chapter introduces a distinct spatial mechanic, including momentum traffic blocks, dream tunnels, feathers, and shifting winds. Its momentum-driven movement descends from classic platformers like [[Super Mario Bros.]], instant room respawns invite comparisons to [[Hollow Knight]] and [[Portal 2]] for room-by-room mechanical escalation, and its codebase shares the MonoGame foundation used by [[Stardew Valley]].

## Setting and plot

Determined to prove herself by reaching the summit of Celeste Mountain in British Columbia, Madeline encounters Theo, an optimistic traveler, an elderly hiker named Granny, and Badeline, a physical manifestation of her own panic attacks summoned by the mountain's supernatural power. Rather than defeating Badeline permanently, Madeline learns to cooperate with her to reach the peak.

## Development and reception

Expanded from a four-day PICO-8 game jam prototype created in 2015, Celeste launched in January 2018 with a soundtrack by Lena Raine. It won Best Independent Game and Games for Impact at The Game Awards 2018, followed by the free Chapter 9 Farewell update in September 2019.`,
  },
  {
    slug: 'sekiro-shadows-die-twice',
    title: 'Sekiro: Shadows Die Twice',
    subtitle: '2019 action-adventure video game',
    genreSlug: 'action-rpg',
    releaseYear: 2019,
    developer: 'FromSoftware',
    publisher: 'Activision',
    director: 'Hidetaka Miyazaki',
    composer: 'Yuka Kitamura',
    platforms: ['PC', 'PlayStation 4', 'Xbox One'],
    engine: 'FromSoftware proprietary engine',
    modes: 'Single-player',
    rating: 9.4,
    hasSpoilers: true,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/814380/header.jpg',
    coverCaption: 'Official Steam header artwork for Sekiro: Shadows Die Twice',
    summary: 'Sekiro: Shadows Die Twice is a 2019 action-adventure game developed by FromSoftware and published by Activision. Set in a reimagined Sengoku-period Japan, it follows a disgraced shinobi named Wolf on a mission to rescue his kidnapped lord and avenge his clan.',
    content: `## Gameplay

Diverging from the customizable weapon builds and stamina meter of [[Dark Souls]], Sekiro centers combat on a single katana—Kusabimaru—and modular Shinobi Prosthetic tools. Sword duels revolve around timed deflections that build an enemy's Posture gauge until a decisive Deathblow opens, complemented by vertical grappling-hook traversal, stealth takedowns, and limited resurrection charges whose rhythmic pressure later informed [[Elden Ring]].

## Setting and plot

In late-16th-century Japan during the closing years of the Sengoku period, the Ashina clan clings to sovereignty following a violent coup. After losing his left arm and his young lord Kuro, the Divine Heir, to Ashina commander Genichiro, the shinobi known as Wolf receives a mechanical prosthetic from the Sculptor and traverses Ashina Castle, Senpou Temple, and Fountainhead Palace to sever the curse of Dragon's Heritage.

## Development and reception

Directed by Hidetaka Miyazaki and co-directed by Kazuhiro Hamatani, Sekiro partnered FromSoftware with international publisher Activision outside Japan and Asia. Released in March 2019, it won Game of the Year at The Game Awards 2019 and exceeded 10 million copies sold.`,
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
    composer: 'Darren Korb',
    platforms: ['PC', 'Nintendo Switch', 'PlayStation 4', 'PlayStation 5', 'Xbox One', 'Xbox Series X/S'],
    engine: 'Supergiant proprietary engine',
    modes: 'Single-player',
    rating: 9.3,
    hasSpoilers: true,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1145360/header.jpg',
    coverCaption: 'Official Steam header artwork for Hades',
    summary: "Hades is a 2020 roguelike action dungeon crawler developed and published by Supergiant Games. Players control Zagreus, the prince of the Greek Underworld, as he repeatedly attempts to fight his way out of his father's realm to reach Mount Olympus and uncover the truth about his mother, Persephone.",
    content: `## Gameplay

Runs are presented in an isometric perspective through procedurally arranged chambers spanning four biomes: Tartarus, Asphodel, Elysium, and the Temple of Styx. Before each escape attempt, Zagreus selects one of six Infernal Arms, including a sword, bow, shield, spear, twin fists, and adamant rail. Clearing chambers grants temporary Boons from Olympian gods that modify attacks, dashes, and cast abilities. Critics frequently grouped Hades alongside [[Celeste]] and [[Hollow Knight]] as a benchmark for responsive indie action design.

## Setting and plot

After learning that Nyx is not his birth mother, Zagreus resolves to escape the Underworld and find Persephone on the mortal surface. Lord Hades opposes his son's escape and orders the Fury sisters, the bone hydra Lernie, and the heroes Theseus and Asterius to stop him.

## Development and reception

Supergiant Games launched Hades in early access in December 2018 before releasing version 1.0 in September 2020. The game won Best Independent Game and Best Action Game at The Game Awards 2020, as well as the 2021 Hugo Award for Best Video Game.`,
  },
  {
    slug: 'elden-ring',
    title: 'Elden Ring',
    subtitle: '2022 action role-playing video game',
    genreSlug: 'action-rpg',
    releaseYear: 2022,
    developer: 'FromSoftware',
    publisher: 'Bandai Namco Entertainment',
    director: 'Hidetaka Miyazaki',
    composer: 'Tsukasa Saitoh, Yuka Kitamura',
    platforms: ['PC', 'PlayStation 4', 'PlayStation 5', 'Xbox One', 'Xbox Series X/S'],
    engine: 'FromSoftware proprietary engine',
    modes: 'Single-player, multiplayer',
    rating: 9.6,
    hasSpoilers: true,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/header.jpg',
    coverCaption: 'Official Steam header artwork for Elden Ring',
    summary: 'Elden Ring is a 2022 action role-playing game developed by FromSoftware and published by Bandai Namco Entertainment. Directed by Hidetaka Miyazaki with worldbuilding provided by fantasy writer George R. R. Martin, the game follows an exiled Tarnished warrior traversing the Lands Between to repair the shattered Elden Ring and become the Elden Lord.',
    content: `## Gameplay

### Open-world traversal

Elden Ring is played from a third-person perspective across an open-world map divided into six primary surface regions—Limgrave, Liurnia of the Lakes, Caelid, the Altus Plateau, Mt. Gelmir, and the Mountaintops of the Giants—alongside subterranean areas and enclosed legacy dungeons such as Stormveil Castle and Raya Lucaria Academy. Players navigate the overworld on foot or mounted on Torrent, a spectral steed capable of double-jumping across cliffs and launching up vertical spirit springs.

Fast travel between unlocked Sites of Grace is available from the overworld, while golden guidance beams indicate major regional objectives without imposing strict linear sequencing. Field landmarks, minor catacombs, ruins, and optional world bosses encourage non-linear exploration comparable to [[Hollow Knight]], while optional multiplayer summons and messages link players asynchronously and cooperatively.

![Open-world vista across the Lands Between in Elden Ring](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/ss_943bf6fe62352757d9070c1d33e50b92fe8539f1.600x338.jpg?t=1790290043)

### Combat and progression

Combat builds directly on the stamina-governed melee, blocking, dodging, and spellcasting foundation established in [[Dark Souls]], while incorporating jumping attacks, guard counters, mounted combat, stealth crouching, and posture-based stance breaking refined in [[Sekiro: Shadows Die Twice]]. Players customize character builds through eight core attributes, swappable weapon Ashes of War skills, sorceries, incantations, and collectible Spirit Ashes that summon allied spirits during designated encounters.

Defeated enemies yield Runes, a dual-purpose resource spent both to level attributes at Sites of Grace and to purchase items from merchants. Upon death, carried Runes remain at the location of defeat and are permanently lost if the player dies again before recovering them.

## Setting and plot

### The Lands Between

The narrative takes place in the Lands Between, a continent blessed by the golden Erdtree and governed by the Golden Order under Queen Marika the Eternal. Prior to the game's events, Marika's first Elden Lord, Godfrey, led the Tarnished warriors before they were stripped of grace and exiled beyond the realm's borders.

Guided by the Finger Maidens and the Two Fingers at the Roundtable Hold, the Tarnished are recalled after death to seek the Elden Ring. Along the journey, the player character forms an accord with Melina, who serves as a maiden figure seeking passage to the foot of the Erdtree inside Leyndell, Royal Capital.

### The Shattering

Following the Night of the Black Knives—in which Godwyn the Golden was assassinated using a fragment of the Rune of Death—Queen Marika shattered the Elden Ring and vanished. Her demigod offspring and shardbearers, including Godrick the Grafted, General Radahn, Morgott, Rykard, Mohg, and Malenia, claimed shards of the ring known as Great Runes and fought a stalemated war called the Shattering.

Abandoned by the Greater Will, the fractured realm awaits a Tarnished capable of defeating the shardbearers, burning the impenetrable thorns blocking the Erdtree, and mending the Elden Ring. Depending on questlines completed across the campaign, the conclusion branches into several distinct endings that reshape the order of the world.

## Development and reception

### Production and worldbuilding

Production began at FromSoftware in early 2017 following completion of the downloadable content for Dark Souls III, led by director Hidetaka Miyazaki. Fantasy novelist George R. R. Martin was commissioned to write the foundational mythology and historical backstory of the Lands Between, establishing the lineage of the demigods before FromSoftware developed the in-game script and environmental lore.

Originally announced at E3 2019, the game expanded FromSoftware's proprietary engine to support dynamic time-of-day cycles, weather effects, and continuous open-zone streaming across PlayStation 4, PlayStation 5, Xbox One, Xbox Series X/S, and Windows.

### Critical reception and awards

Released on February 25, 2022, Elden Ring received universal critical acclaim for its open-world density, visual art direction, build flexibility, and boss encounter design, while drawing minor criticism for PC frame-pacing issues at launch. It won Game of the Year at The Game Awards 2022, the D.I.C.E. Awards, and the Game Developers Choice Awards.`,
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
    composer: 'Borislav Slavov',
    platforms: ['PC', 'PlayStation 5', 'Xbox Series X/S'],
    engine: 'Divinity 4.0',
    modes: 'Single-player, multiplayer',
    rating: 9.7,
    hasSpoilers: true,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1086940/header.jpg',
    coverCaption: "Official Steam header artwork for Baldur's Gate 3",
    summary: "Baldur's Gate 3 is a 2023 role-playing video game developed and published by Larian Studios. Set in the Forgotten Realms campaign setting of Dungeons & Dragons, the game follows a party of adventurers infected with mind flayer tadpoles as they search for a cure across the Sword Coast and the city of Baldur's Gate.",
    content: `## Gameplay

Adapting the Dungeons & Dragons 5th Edition ruleset, Baldur's Gate 3 combines real-time party exploration with turn-based tactical combat governed by initiative rolls, action economy, spell slots, and environmental surfaces. Conversations and world interactions use a visible 20-sided d20 die modified by ability scores and proficiencies. Alongside [[The Witcher 3: Wild Hunt]] and [[Elden Ring]], it set major creative and commercial benchmarks for single-player role-playing games.

## Setting and plot

Taking place in 1492 DR, the narrative begins aboard a mind flayer nautiloid warship where the protagonist and companions such as Shadowheart, Astarion, Gale, Lae'zel, Wyll, and Karlach are implanted with illithid parasites. Shielded by a mysterious astral prism, the party uncovers a conspiracy involving the cult of the Absolute and the Dead Three gods: Bane, Bhaal, and Myrkul.

## Development and reception

Larian Studios spent six years developing the game, operating an early access release from October 2020 until the August 2023 PC launch. It became the first game to win Game of the Year at all five major industry award ceremonies.`,
  },
  {
    slug: 'alan-wake-2',
    title: 'Alan Wake 2',
    subtitle: '2023 survival horror video game',
    genreSlug: 'survival-horror',
    releaseYear: 2023,
    developer: 'Remedy Entertainment',
    publisher: 'Epic Games Publishing',
    director: 'Sam Lake, Kyle Rowley',
    composer: 'Petri Alanko',
    platforms: ['PC', 'PlayStation 5', 'Xbox Series X/S'],
    engine: 'Northlight Engine',
    modes: 'Single-player',
    rating: 9.2,
    hasSpoilers: true,
    coverImage: 'https://upload.wikimedia.org/wikipedia/en/e/ed/Alan_Wake_2_box_art.jpg',
    coverCaption: 'Official box art for Alan Wake 2',
    summary: 'Alan Wake 2 is a 2023 survival horror game developed by Remedy Entertainment and published by Epic Games Publishing. Splitting its story between FBI profiler Saga Anderson and trapped novelist Alan Wake, it blends over-the-shoulder gunplay with dual-world investigation and live-action segments.',
    content: `## Gameplay

Adopting an over-the-shoulder camera and deliberate resource tension derived from [[Resident Evil 4]], Alan Wake 2 divides play between two intersecting campaigns accessible at designated break rooms. Saga Anderson gathers physical clues on a spatial Mind Place evidence board in the Pacific Northwest, while Alan Wake alters narrative scenes inside the Writer's Room to reshape the Dark Place; combat relies on focusing flashlight beams to burn away protective darkness before firing scarce ammunition.

## Setting and plot

Thirteen years after writer Alan Wake vanished beneath Cauldron Lake in Washington state, ritualistic murders bring FBI agents Saga Anderson and Alex Casey to Bright Falls and neighboring Watery. As manuscript pages begin rewriting local reality around the Cult of the Tree, Saga uncovers personal ties to the supernatural outbreak while Alan fights through a looping New York nightmare to escape the Dark Place.

## Development and reception

Directed by Sam Lake and Kyle Rowley on Remedy's Northlight Engine, Alan Wake 2 shifted the studio's earlier action-thriller formula into survival horror and integrated live-action film sequences with real-time rendering. Released in October 2023, it won Best Game Direction, Best Narrative, and Best Art Direction at The Game Awards 2023.`,
  },
  {
    slug: 'balatro',
    title: 'Balatro',
    subtitle: '2024 roguelike deck-building video game',
    genreSlug: 'roguelike',
    releaseYear: 2024,
    developer: 'LocalThunk',
    publisher: 'Playstack',
    director: 'LocalThunk',
    composer: 'LouisF',
    platforms: ['PC', 'Nintendo Switch', 'PlayStation 4', 'PlayStation 5', 'Xbox One', 'Xbox Series X/S', 'iOS', 'Android'],
    engine: 'LÖVE',
    modes: 'Single-player',
    rating: 9.3,
    hasSpoilers: false,
    coverImage: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2379780/header.jpg',
    coverCaption: 'Official Steam header artwork for Balatro',
    summary: 'Balatro is a 2024 poker-themed roguelike deck-building game developed by solo creator LocalThunk and published by Playstack. Players assemble poker hands modified by rule-bending Joker cards, Tarot consumables, and Planet upgrades to clear escalating score targets across randomized eight-ante runs.',
    content: `## Gameplay

Each run spans eight increasingly demanding Antes divided into Small, Big, and Boss Blinds that impose match-wide restrictions such as debuffed suits or forced hand limits. Drawn from a customizable 52-card deck, played poker hands generate base Chips multiplied by a Mult score, both amplified exponentially by up to five active Joker cards, deck-altering consumables, and shop vouchers—producing iterative run synergies comparable to action roguelikes like [[Hades]].

## Setting and plot

Balatro foregoes a conventional storyline or named cast, framing its sessions around a CRT-filtered tabletop presentation paired with hypnotic synth audio and surrealist Joker illustrations. Long-term progression centers on unlocking new starting decks, higher Stake difficulty tiers, and collectible card variants.

## Development and reception

Created over two and a half years by anonymous Canadian solo developer LocalThunk in the LÖVE framework, Balatro grew out of a card-game prototype inspired by Big Two. Released in February 2024, it sold over 5 million copies within its first year and won Best Independent Game and Best Mobile Game at The Game Awards 2024.`,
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
        avatarUrl: '',
        isVerified: true,
        status: 'active',
        failedLoginAttempts: 0,
        lockUntil: null,
        verificationCodeHash: '',
        verificationExpiresAt: null,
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

  await Team.deleteMany({});
  const seededTeams = await Team.insertMany([
    {
      name: 'Team Soulslike & RPG',
      slug: 'team-soulslike-rpg',
      description:
        'Editorial team curating RPG, action-adventure, FPS, survival horror, and strategy encyclopedia articles.',
      lead: usersByName.archivist._id,
      members: [usersByName.archivist._id, usersByName.player1._id],
    },
    {
      name: 'Team Indie & Classics',
      slug: 'team-indie-classics',
      description:
        'Editorial team curating indie, platformer, roguelike, metroidvania, puzzle, and sandbox encyclopedia articles.',
      lead: usersByName.curator2._id,
      members: [usersByName.curator2._id, usersByName.player1._id],
    },
  ]);
  const teamsBySlug = Object.fromEntries(seededTeams.map((team) => [team.slug, team]));

  const seededSlugs = GAME_DATA.map((entry) => entry.slug);
  const existingSeededGames = await Game.find({ slug: { $in: seededSlugs } }).select('_id').lean();
  if (existingSeededGames.length > 0) {
    await Revision.deleteMany({ article: { $in: existingSeededGames.map((g) => g._id) } });
  }

  const gamesBySlug = {};
  for (const entry of GAME_DATA) {
    const { genreSlug, ...fields } = entry;
    const links = extractWikiLinks(fields.content);
    const assignedTeam = INDIE_CLASSICS_SLUGS.has(fields.slug)
      ? teamsBySlug['team-indie-classics']
      : teamsBySlug['team-soulslike-rpg'];

    const game = await Game.findOneAndUpdate(
      { slug: fields.slug },
      {
        ...fields,
        genre: genresBySlug[genreSlug],
        author: usersByName.archivist._id,
        editorialTeam: assignedTeam._id,
        editPolicy: 'open',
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
    status: 'pending_team',
  });

  const celeste = gamesBySlug.celeste;
  const celestePendingContent = `${celeste.content}

An optional Assist Mode allows players to adjust game speed, stamina limits, air-dash charges, and invincibility without locking story progression, broadening accessibility across both the main climb and Chapter 9: Farewell.`;

  await Revision.create({
    article: celeste._id,
    revisionNumber: 2,
    editor: usersByName.player1._id,
    ...pickSnapshot(celeste),
    content: celestePendingContent,
    editSummary: 'Documented Assist Mode accessibility options and Chapter 9 coverage',
    status: 'pending_admin',
    teamReviewedBy: usersByName.curator2._id,
    teamReviewedAt: new Date(),
  });

  const seededUserIds = Object.values(usersByName).map((u) => u._id);
  await Notification.deleteMany({ recipient: { $in: seededUserIds } });
  await Notification.create({
    recipient: usersByName.player1._id,
    type: 'revision_approved',
    articleSlug: 'elden-ring',
    articleTitle: 'Elden Ring',
    revisionNumber: 2,
    message:
      'Welcome to GameVault! Your contributor account is verified and ready to propose encyclopedia edits.',
    read: false,
  });

  await NewsItem.deleteMany({});
  const newsItems = await NewsItem.insertMany([
    {
      title: 'Balatro wins Best Independent and Best Mobile Game following 2024 release',
      summary:
        'Developed by solo creator LocalThunk in the LÖVE framework and published by Playstack, the poker roguelike deck-builder surpassed 5 million copies in its first year and won dual honors at The Game Awards 2024.',
      category: 'release',
      relatedGame: gamesBySlug.balatro._id,
      author: usersByName.archivist._id,
      publishedAt: new Date('2024-12-13T12:00:00Z'),
    },
    {
      title: 'Elden Ring: Shadow of the Erdtree launches as base game exceeds 25 million copies',
      summary:
        "FromSoftware's expansion Shadow of the Erdtree released in June 2024 alongside a reported milestone of over 25 million lifetime copies sold for Elden Ring worldwide.",
      category: 'milestone',
      relatedGame: gamesBySlug['elden-ring']._id,
      author: usersByName.archivist._id,
      publishedAt: new Date('2024-06-21T12:00:00Z'),
    },
    {
      title: 'Supergiant Games launches Hades II into early access in May 2024',
      summary:
        'Following the critical reception of the 2020 original roguelike, Supergiant Games opened early access for its direct sequel Hades II featuring Princess Melinoë of the Underworld.',
      category: 'release',
      relatedGame: gamesBySlug.hades._id,
      author: usersByName.archivist._id,
      publishedAt: new Date('2024-05-06T12:00:00Z'),
    },
    {
      title: "Baldur's Gate 3 completes five-ceremony Game of the Year award sweep",
      summary:
        "Larian Studios' Dungeons & Dragons CRPG became the first title to win Game of the Year across all five major industry ceremonies, including The Game Awards, D.I.C.E., GDC, Golden Joystick, and BAFTA.",
      category: 'industry',
      relatedGame: gamesBySlug['baldurs-gate-3']._id,
      author: usersByName.archivist._id,
      publishedAt: new Date('2024-04-11T12:00:00Z'),
    },
    {
      title: 'Stardew Valley 1.6 update releases as cumulative sales surpass 30 million',
      summary:
        'Solo developer ConcernedApe released the free version 1.6 update featuring new farm layouts, festivals, and mastery progression while lifetime sales passed 30 million copies across platforms.',
      category: 'update',
      relatedGame: gamesBySlug['stardew-valley']._id,
      author: usersByName.archivist._id,
      publishedAt: new Date('2024-03-19T12:00:00Z'),
    },
  ]);

  await Discussion.deleteMany({});
  const discussions = await Discussion.insertMany([
    {
      article: null,
      author: usersByName.archivist._id,
      title: 'Neutral encyclopedic style and citation guidelines',
      body: 'Welcome to the GameVault Community Portal. When drafting or revising encyclopedia entries, please maintain a neutral third-person tone, avoid unverified rumors or promotional phrasing, and organize long articles with clear ## Gameplay, ## Setting and plot, and ## Development and reception headings. Use [[Article Title]] wikilinks for documented titles across eras.',
      pinned: true,
      replies: [
        {
          author: usersByName.curator2._id,
          body: 'Agreed — keeping ### subsections under major headings and separating spoiler-heavy plot details from the lead summary has made recent entries much easier to verify.',
          createdAt: new Date('2024-07-02T10:30:00Z'),
        },
      ],
    },
    {
      article: gamesBySlug['elden-ring']._id,
      author: usersByName.player1._id,
      title: 'Subsection organization and verified expansion citations',
      body: 'Should the Shadow of the Erdtree details and the 25 million sales figure stay appended at the end of Development and reception, or should we place them under the ### Critical reception and awards subsection with release dates?',
      pinned: false,
      replies: [
        {
          author: usersByName.archivist._id,
          body: 'Moving the Shadow of the Erdtree release details into ### Critical reception and awards makes sense. Please submit a revision with exact release dates so it stays consistent with the rest of the section.',
          createdAt: new Date('2024-07-05T14:15:00Z'),
        },
      ],
    },
    {
      article: gamesBySlug['hollow-knight']._id,
      author: usersByName.curator2._id,
      title: 'Cross-era Metroidvania wikilinks to Super Metroid',
      body: 'In the Exploration and mapping subsection, the [[Super Metroid]] wikilink connects Hallownest ability gating back to 1994 SNES design. Should we also add a reciprocal wikilink from the Super Metroid article or clarify the shared traversal loop here?',
      pinned: false,
      replies: [
        {
          author: usersByName.player1._id,
          body: 'The Super Metroid article already links back to [[Hollow Knight]] in its Development and reception section, so both directions are indexed in backlinks.',
          createdAt: new Date('2024-07-08T09:45:00Z'),
        },
      ],
    },
    {
      article: null,
      team: teamsBySlug['team-soulslike-rpg']._id,
      author: usersByName.archivist._id,
      title: 'Standardizing Soulslike & RPG gameplay and engine infobox entries',
      body: 'To keep our RPG and action-adventure coverage consistent, please list proprietary engine names plainly in the infobox (for example, FromSoftware proprietary engine or REDengine 3) and summarize core combat loops under ## Gameplay before linking related titles with [[Article Title]].',
      pinned: true,
      replies: [
        {
          author: usersByName.player1._id,
          body: 'Makes sense. I will double-check the Dark Souls, Sekiro, and Elden Ring infoboxes to make sure platform lists and engine labels match this convention.',
          createdAt: new Date('2024-07-10T11:20:00Z'),
        },
      ],
    },
    {
      article: null,
      team: teamsBySlug['team-indie-classics']._id,
      author: usersByName.curator2._id,
      title: 'Coordinating pending indie revisions and spoiler heading structure',
      body: 'We currently have pending revisions queued for [[Hades]] and [[Celeste]]. When reviewing indie entries, please verify that late-game mechanics and plot twists stay under ## Setting and plot with consistent ### subsection headings so the lead summary remains spoiler-free.',
      pinned: true,
      replies: [
        {
          author: usersByName.player1._id,
          body: 'Thanks for the checklist. I kept the Hades Duo Boon note and Celeste Assist Mode additions inside the gameplay and reception context without adding plot spoilers to the summary.',
          createdAt: new Date('2024-07-12T16:05:00Z'),
        },
      ],
    },
  ]);

  console.log(
    `Seeded ${USER_DATA.length} users, ${seededTeams.length} teams, ${GENRE_DATA.length} genres, ${GAME_DATA.length} games, ${GAME_DATA.length + 1} approved revisions, 2 pending revisions (1 pending_team, 1 pending_admin), ${newsItems.length} news items, and ${discussions.length} discussions.`
  );
  await mongoose.disconnect();
}

seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
