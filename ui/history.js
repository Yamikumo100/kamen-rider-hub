'use strict';
/* =========================================================================
   History tab: an introduction to Kamen Rider for people who haven't watched it.
   A poster collage, then the three eras (Showa, Heisei, Reiwa) with each TV series:
   poster, year and a one-line, spoiler-free premise. Series you can watch right now
   (on your server or YouTube) get a badge and open straight into the show; the rest
   open their details page (where to stream them).
   Posters come from TMDB (looked up by name + year, remembered in state.cache.history).
   ========================================================================= */
const RIDER_ERAS = [
  {
    id: 'showa', name: 'Showa era', years: '1971–1989',
    intro: `In 1971 manga artist Shotaro Ishinomori and Toei created Kamen Rider: a man remade by an evil
      organisation who turns its own power against it. The motorcycle, the insect-like mask, the transformation
      belt and the flying Rider Kick made it a phenomenon, and new Riders kept coming through the '70s and '80s.`,
    series: [
      { name: 'Kamen Rider', year: 1971, yt: 'rider1971', premise: 'Takeshi Hongo is turned into a grasshopper cyborg by the evil Shocker organisation, escapes before his mind is wiped, and turns their power against them. The one that started it all.' },
      { name: 'Kamen Rider V3', year: 1973, premise: 'After his family is killed by the Destron organisation, Shiro Kazami asks the first two Riders to rebuild him, becoming the third Rider.' },
      { name: 'Kamen Rider X', year: 1974, premise: 'Rebuilt by his scientist father to survive an attack, Keisuke Jin fights the secret society GOD as a sea-themed Rider.' },
      { name: 'Kamen Rider Amazon', year: 1974, premise: 'Raised in the Amazon jungle, a wild young man with an ancient bracelet fights the Geddon organisation with animal-like fury.' },
      { name: 'Kamen Rider Stronger', year: 1975, premise: 'Shigeru Jo lets the evil Black Satan rebuild him, only to turn on them as the electric-powered Stronger.' },
      { name: 'Kamen Rider', year: 1979, label: 'Skyrider', premise: 'Hiroshi Tsukuba, a Rider who can fly, takes on the revived Neo-Shocker. (Known as "Skyrider".)' },
      { name: 'Kamen Rider Super-1', year: 1980, premise: 'A cyborg built for exploring space masters kung fu to fight the Dogma Kingdom.' },
      { name: 'Kamen Rider Black', year: 1987, premise: 'Kotaro Minami escapes the cult Gorgom, which made him and his adoptive brother rivals for a demon king\'s throne.' },
      { name: 'Kamen Rider Black RX', year: 1988, premise: 'Kotaro returns, reborn by sunlight as RX, to protect Earth from the Crisis Empire.' },
    ],
  },
  {
    id: 'heisei', name: 'Heisei era', years: '2000–2019',
    intro: `After a decade off TV, Kuuga relaunched the franchise in 2000 with a more grown-up, story-driven style.
      From then on every year brought a new Rider with a new theme (time trains, fruit armour, video games…),
      plus yearly films where Riders from different series cross over.`,
    series: [
      { name: 'Kamen Rider Kuuga', year: 2000, yt: 'kuuga', premise: 'Yusuke Godai awakens an ancient warrior\'s belt and, with a police detective, stops a tribe of killers called the Grongi. The series that brought Kamen Rider back.' },
      { name: 'Kamen Rider Agito', year: 2001, yt: 'agito', premise: 'An amnesiac young man, a police officer in powered armour and a reluctant mutant each face mysterious beings called the Lords.' },
      { name: 'Kamen Rider Ryuki', year: 2002, premise: 'Thirteen Riders fight inside a mirror world, with a wish granted to the last one standing; one young reporter wants to stop it.' },
      { name: 'Kamen Rider 555', year: 2003, premise: 'Monsters called Orphnoch hide among people, and a drifter who\'s reluctant to be a hero ends up with the belt that can stop them.' },
      { name: 'Kamen Rider Blade', year: 2004, premise: 'Card-wielding Riders seal immortal monsters called the Undead, who are fighting each other for survival.' },
      { name: 'Kamen Rider Hibiki', year: 2005, premise: 'Demon-like warriors called Oni protect the mountains from monsters using drums and music, as a boy watches and learns from one of them.' },
      { name: 'Kamen Rider Kabuto', year: 2006, yt: 'kabuto', premise: 'The supremely confident Souji Tendou fights shape-shifting alien Worms, moving at impossible speed with Clock Up.' },
      { name: 'Kamen Rider Den-O', year: 2007, premise: 'The unluckiest boy in town boards a time train and gets possessed by a hot-headed monster from the future. A comedy favourite.' },
      { name: 'Kamen Rider Kiva', year: 2008, premise: 'A shy violin maker who is half vampire-like Fangire fights them, in a story told across two timelines, 1986 and 2008.' },
      { name: 'Kamen Rider Decade', year: 2009, premise: 'A Rider with no memories travels between the worlds of the earlier Heisei Riders.' },
      { name: 'Kamen Rider W', year: 2010, premise: 'Two detectives share one body to become a single Rider, solving crimes caused by Gaia Memories in the windy city of Fuuto.' },
      { name: 'Kamen Rider OOO', year: 2010, premise: 'A wanderer uses medals from the greedy monster Ankh to fight the other Greeed and their Yummy monsters.' },
      { name: 'Kamen Rider Fourze', year: 2011, premise: 'A high-school rebel uses a space-themed belt to protect his school, building a club of friends along the way.' },
      { name: 'Kamen Rider Wizard', year: 2012, premise: 'A magician uses rings to fight Phantoms who feed on people\'s despair, becoming their last hope.' },
      { name: 'Kamen Rider Gaim', year: 2013, premise: 'Street-dance crews fight with fruit-themed armour from a strange forest that threatens to swallow the world.' },
      { name: 'Kamen Rider Drive', year: 2014, premise: 'A police detective becomes a Rider who drives a car with a talking belt, solving crimes by machine life-forms called Roidmudes.' },
      { name: 'Kamen Rider Ghost', year: 2015, premise: 'A young man dies and returns as a ghost who must collect the spirits of great historical figures to come back to life.' },
      { name: 'Kamen Rider Amazons', year: 2016, server: 'Kamen Rider Amazons', premise: 'A darker, adult reimagining made for Amazon Prime: man-made cells called Amazons escape, and start eating people.' },
      { name: 'Kamen Rider Ex-Aid', year: 2016, yt: 'exaid', premise: 'A trainee doctor who\'s also a gaming genius fights the Bugster virus in video-game-style battles.' },
      { name: 'Kamen Rider Build', year: 2017, premise: 'A genius physicist with no memory fights in a Japan split into three nations by a mysterious box from Mars.' },
      { name: 'Kamen Rider Zi-O', year: 2018, premise: 'A boy destined to become a tyrant king travels through time, meeting the Riders of the past 20 years.' },
    ],
  },
  {
    id: 'reiwa', name: 'Reiwa era', years: '2019–now',
    intro: `Since 2019 the yearly tradition has carried on, through the franchise's 50th anniversary in 2021 and
      into its 55th in 2026, each series reinventing what a Rider can be.`,
    series: [
      { name: 'Kamen Rider Zero-One', year: 2019, premise: 'The new president of an AI company fights rogue androids called Humagears and the hackers turning them against people.' },
      { name: 'Kamen Rider Saber', year: 2020, premise: 'A novelist becomes a holy swordsman, using story books to fight the Megid, who want to rewrite the world.' },
      { name: 'Kamen Rider Revice', year: 2021, premise: 'The eldest son of a family that runs a bathhouse makes a deal with the demon living inside him; they transform together.' },
      { name: 'Kamen Rider Geats', year: 2022, premise: 'Players compete in the Desire Grand Prix, a deadly game whose winner gets any wish, fighting monsters called Jyamato.' },
      { name: 'Kamen Rider Gotchard', year: 2023, premise: 'A high-schooler learning alchemy has to recapture 101 escaped living cards called Chemies.' },
      { name: 'Kamen Rider Gavv', year: 2024, premise: 'Half human, half monster, Shoma fights creatures that turn people into sweets, using powers from snacks.' },
      { name: 'Kamen Rider Zeztz', year: 2025, yt: 'zeztz', premise: 'Ordinary young man Baku Yorozu becomes a secret agent in his lucid dreams, fighting the Nightmare before bad dreams spill into the real world.' },
      { name: 'Kamen Rider MY-TH', year: 2026, yt: 'myth', premise: 'Sora Otosumi becomes the first mouse-themed lead Rider, in a series built around the twelve zodiac animals. The 55th-anniversary series.' },
    ],
  },
  {
    id: 'west', name: 'Localized versions', years: '1995 & 2009',
    intro: `Kamen Rider has twice been remade for English-speaking audiences, re-using the Japanese suit and fight
      footage with new American actors and stories (the same approach as Power Rangers). Neither is as well-loved as
      the originals, but they're part of the history, and for many people outside Japan they were the first taste.`,
    series: [
      { name: 'Masked Rider', year: 1995, premise: 'Saban\'s version, built from Black RX footage: Prince Dex of the planet Edenoi lives with an Earth family while fighting his evil uncle Dregon. Goofy and kid-aimed, and very different from the original.' },
      { name: 'Kamen Rider: Dragon Knight', year: 2009, premise: 'An American remake of Ryuki: Kit Taylor joins the Kamen Riders of the mirror world Ventara against the invader Xaviax. Much better regarded, and it won a Daytime Emmy for its stunt work.' },
    ],
  },
];

// Super Sentai: premises come from TMDB (first sentence) unless written here
const SENTAI = (name, year, extra = {}) => ({ name, year, ...extra });
const SENTAI_ERAS = [
  {
    id: 'showa', name: 'Showa era', years: '1975–1988',
    intro: `Shotaro Ishinomori, the creator of Kamen Rider, also created Himitsu Sentai Gorenger in 1975: a team of five
      heroes, each with their own colour, fighting together. Battle Fever J (1979) added the giant robot, and from then on
      a new team arrived every year, with a combining robot, team-up poses and a monster that grows giant for the finale.`,
    series: [SENTAI('Himitsu Sentai Gorenger', 1975), SENTAI('J.A.K.Q. Dengekitai', 1977), SENTAI('Battle Fever J', 1979),
      SENTAI('Denshi Sentai Denziman', 1980), SENTAI('Taiyo Sentai Sun Vulcan', 1981), SENTAI('Dai Sentai Goggle-V', 1982),
      SENTAI('Kagaku Sentai Dynaman', 1983), SENTAI('Choudenshi Bioman', 1984), SENTAI('Dengeki Sentai Changeman', 1985),
      SENTAI('Choushinsei Flashman', 1986), SENTAI('Hikari Sentai Maskman', 1987), SENTAI('Choujuu Sentai Liveman', 1988)],
  },
  {
    id: 'heisei', name: 'Heisei era', years: '1989–2018',
    intro: `The yearly teams kept coming, each with a new theme: dinosaurs, ninjas, cars, trains, pirates, samurai.
      In 1993 Kyouryuu Sentai Zyuranger's fight footage became Mighty Morphin Power Rangers in America, and most teams
      since have been adapted into a Power Rangers season.`,
    series: [SENTAI('Kousoku Sentai Turboranger', 1989), SENTAI('Chikyuu Sentai Fiveman', 1990), SENTAI('Choujin Sentai Jetman', 1991),
      SENTAI('Kyouryuu Sentai Zyuranger', 1992, { tmdb: { id: 12114 } }), SENTAI('Gosei Sentai Dairanger', 1993), SENTAI('Ninja Sentai Kakuranger', 1994),
      SENTAI('Chouriki Sentai Ohranger', 1995), SENTAI('Gekisou Sentai Carranger', 1996), SENTAI('Denji Sentai Megaranger', 1997),
      SENTAI('Seijuu Sentai Gingaman', 1998), SENTAI('Kyuukyuu Sentai GoGoFive', 1999), SENTAI('Mirai Sentai Timeranger', 2000),
      SENTAI('Hyakujuu Sentai Gaoranger', 2001), SENTAI('Ninpuu Sentai Hurricaneger', 2002), SENTAI('Bakuryuu Sentai Abaranger', 2003, { tmdb: { id: 5281 } }),
      SENTAI('Tokusou Sentai Dekaranger', 2004), SENTAI('Mahou Sentai Magiranger', 2005), SENTAI('GoGo Sentai Boukenger', 2006),
      SENTAI('Juken Sentai Gekiranger', 2007), SENTAI('Engine Sentai Go-onger', 2008), SENTAI('Samurai Sentai Shinkenger', 2009),
      SENTAI('Tensou Sentai Goseiger', 2010), SENTAI('Kaizoku Sentai Gokaiger', 2011), SENTAI('Tokumei Sentai Go-Busters', 2012),
      SENTAI('Zyuden Sentai Kyoryuger', 2013), SENTAI('Ressha Sentai ToQger', 2014), SENTAI('Shuriken Sentai Ninninger', 2015),
      SENTAI('Doubutsu Sentai Zyuohger', 2016), SENTAI('Uchu Sentai Kyuranger', 2017, { tmdb: { id: 103386 } }),
      SENTAI('Kaitou Sentai Lupinranger VS Keisatsu Sentai Patranger', 2018)],
  },
  {
    id: 'reiwa', name: 'Reiwa era', years: '2019–now',
    intro: `The Reiwa teams have leaned into bold, playful ideas, from knights with dinosaur robots to a team of
      fairy-tale-inspired "avatars", while keeping the colours, the poses and the giant robots.`,
    series: [SENTAI('Kishiryu Sentai Ryusoulger', 2019), SENTAI('Mashin Sentai Kiramager', 2020), SENTAI('Kikai Sentai Zenkaiger', 2021),
      SENTAI('Avataro Sentai Donbrothers', 2022), SENTAI('Ohsama Sentai King-Ohger', 2023), SENTAI('Bakuage Sentai Boonboomger', 2024),
      SENTAI('No.1 Sentai Gozyuger', 2025)],
  },
  {
    id: 'west', name: 'Localized: Power Rangers', years: '1993–now',
    intro: `Saban's Mighty Morphin Power Rangers (1993) combined Zyuranger's suit and robot footage with American teens,
      and became a worldwide hit. It has continued as its own franchise, with most seasons built on a Super Sentai team.`,
    series: [
      SENTAI('Mighty Morphin Power Rangers', 1993, { tmdb: { id: 2328, season: [1, 2, 3] }, premise: 'Five "teenagers with attitude" become the Power Rangers to fight Rita Repulsa. Built from Zyuranger (plus Dairanger and Kakuranger footage later).' }),
      SENTAI('Power Rangers Zeo', 1996, { tmdb: { id: 2328, season: 4 }, premise: 'The team gains new Zeo powers to fight the Machine Empire. From Ohranger.' }),
      SENTAI('Power Rangers Turbo', 1997, { tmdb: { id: 2328, season: 5 }, premise: 'Car-themed Rangers take on the space pirate Divatox. From Carranger.' }),
      SENTAI('Power Rangers in Space', 1998, { tmdb: { id: 2328, season: 6 }, premise: 'The Rangers head into space to rescue Zordon. A fan favourite. From Megaranger.' }),
      SENTAI('Power Rangers Lost Galaxy', 1999, { tmdb: { id: 2328, season: 7 }, premise: 'A space colony\'s Rangers draw swords from a stone. From Gingaman.' }),
      SENTAI('Power Rangers Lightspeed Rescue', 2000, { tmdb: { id: 2328, season: 8 }, premise: 'A rescue team of Rangers fights demons attacking a city. From GoGoFive.' }),
      SENTAI('Power Rangers Time Force', 2001, { tmdb: { id: 2328, season: 9 }, premise: 'Officers from the year 3000 chase a criminal back to the present day. From Timeranger.' }),
      SENTAI('Power Rangers Wild Force', 2002, { tmdb: { id: 2328, season: 10 }, premise: 'Rangers bonded to animal Zords protect the Earth. From Gaoranger.' }),
      SENTAI('Power Rangers Ninja Storm', 2003, { tmdb: { id: 2328, season: 11 }, premise: 'Students of a ninja academy defend their school. From Hurricaneger.' }),
      SENTAI('Power Rangers Dino Thunder', 2004, { tmdb: { id: 2328, season: 12 }, premise: 'High-schoolers gain dinosaur powers, mentored by the original Green Ranger. From Abaranger.' }),
      SENTAI('Power Rangers S.P.D.', 2005, { tmdb: { id: 2328, season: 13 }, premise: 'A space police force of Rangers in the near future. From Dekaranger.' }),
      SENTAI('Power Rangers Mystic Force', 2006, { tmdb: { id: 2328, season: 14 }, premise: 'Teens learn magic to protect a hidden magical realm. From Magiranger.' }),
      SENTAI('Power Rangers Operation Overdrive', 2007, { tmdb: { id: 2328, season: 15 }, premise: 'Treasure-hunting Rangers race villains for ancient jewels. From Boukenger.' }),
      SENTAI('Power Rangers Jungle Fury', 2008, { tmdb: { id: 2328, season: 16 }, premise: 'Martial-arts Rangers fight with animal spirits. From Gekiranger.' }),
      SENTAI('Power Rangers RPM', 2009, { tmdb: { id: 2328, season: 17 }, premise: 'In a world taken over by a computer virus, the last city\'s Rangers fight back. Darker, and well-loved. From Go-onger.' }),
      SENTAI('Power Rangers Samurai', 2011, { tmdb: { id: 2328, season: [18, 19] }, premise: 'Samurai Rangers use symbol power to hold back the Nighlok. From Shinkenger.' }),
      SENTAI('Power Rangers Megaforce', 2013, { tmdb: { id: 2328, season: [20, 21] }, premise: 'Teens chosen to defend Earth, later wielding the powers of past Rangers. From Goseiger and Gokaiger.' }),
      SENTAI('Power Rangers Dino Charge', 2015, { tmdb: { id: 2328, season: [22, 23] }, premise: 'Rangers hunt for dinosaur Energems before an intergalactic bounty hunter does. From Kyoryuger.' }),
      SENTAI('Power Rangers Ninja Steel', 2017, { tmdb: { id: 2328, season: [24, 25] }, premise: 'Ninja Rangers stand up to an alien who runs a galaxy-wide game show. From Ninninger.' }),
      SENTAI('Power Rangers Beast Morphers', 2019, { tmdb: { id: 2328, season: [26, 27] }, premise: 'Rangers combine human and animal DNA to fight a computer virus. From Go-Busters.' }),
      SENTAI('Power Rangers Dino Fury', 2021, { tmdb: { id: 2328, season: [28, 29] }, premise: 'A new dinosaur team, with a Ranger who\'s an alien knight. From Ryusoulger.' }),
      SENTAI('Power Rangers Cosmic Fury', 2023, { tmdb: { id: 2328, season: 30 }, premise: 'The Dino Fury team\'s final adventure, fought across space. Also from Ryusoulger.' }),
    ],
  },
];

const ULTRA_ERAS = [
  {
    id: 'showa', name: 'Showa era', years: '1966–1980',
    intro: `Eiji Tsuburaya, the special-effects master behind Godzilla, founded Tsuburaya Productions. After the monster
      anthology Ultra Q (1966), Ultraman introduced a giant hero from the Land of Light who merges with a human: he can
      only stay on Earth for three minutes, and his chest's Color Timer flashes when time is running out.`,
    series: [SENTAI('Ultra Q', 1966), SENTAI('Ultraman', 1966), SENTAI('Ultraseven', 1967), SENTAI('Return of Ultraman', 1971),
      SENTAI('Ultraman Ace', 1972), SENTAI('Ultraman Taro', 1973), SENTAI('Ultraman Leo', 1974), SENTAI('Ultraman 80', 1980)],
  },
  {
    id: 'heisei', name: 'Heisei era', years: '1996–2018',
    intro: `After a long break, Ultraman Tiga (1996) relaunched the franchise in a new universe, followed by Dyna and
      Gaia. Later series brought back the classic Ultra Brothers, and from Ginga (2013) on, new Ultramen arrived most
      years, often borrowing the powers of earlier heroes.`,
    series: [SENTAI('Ultraman Tiga', 1996), SENTAI('Ultraman Dyna', 1997), SENTAI('Ultraman Gaia', 1998), SENTAI('Ultraman Cosmos', 2001),
      SENTAI('Ultraman Nexus', 2004), SENTAI('Ultraman Max', 2005), SENTAI('Ultraman Mebius', 2006), SENTAI('Ultraman Ginga', 2013),
      SENTAI('Ultraman X', 2015), SENTAI('Ultraman Orb', 2016), SENTAI('Ultraman Geed', 2017), SENTAI('Ultraman R/B', 2018)],
  },
  {
    id: 'reiwa', name: 'Reiwa era', years: '2019–now',
    intro: `A new Ultraman has continued to arrive each year, and the franchise has grown worldwide, with the
      original series and new ones streaming officially on YouTube in many countries.`,
    series: [SENTAI('Ultraman Taiga', 2019), SENTAI('Ultraman Z', 2020), SENTAI('Ultraman Trigger: New Generation Tiga', 2021),
      SENTAI('Ultraman Decker', 2022), SENTAI('Ultraman Blazar', 2023), SENTAI('Ultraman Arc', 2024), SENTAI('Ultraman Omega', 2025)],
  },
  {
    id: 'west', name: 'Localized versions', years: '1990–now',
    intro: `Ultraman has been made in English twice, with new heroes and casts rather than re-edited Japanese
      footage. Ultraman Tiga also got a 4Kids English dub in 2002, and Netflix's animated film Ultraman: Rising (2024)
      was made in the US.`,
    series: [
      SENTAI('Ultraman: Towards the Future', 1990, { premise: 'Made in Australia: an astronaut merges with Ultraman Great to stop a space virus that spawns monsters. (Known in Japan as Ultraman Great.)' }),
      SENTAI('Ultraman: The Ultimate Hero', 1993, { premise: 'Made in the US: a member of the defence team WINR becomes Ultraman to fight monsters, with redesigns of classic foes. (Known in Japan as Ultraman Powered.)' }),
    ],
  },
  {
    id: 'netflix', name: 'Netflix', years: '2019–2024',
    intro: `Netflix has made two Ultraman productions of its own: a CG anime series that's a sequel to the 1966
      show, and an animated family film made in the US.`,
    series: [
      SENTAI('Ultraman', 2019, { label: 'ULTRAMAN (anime)', tmdb: { id: 80795 }, premise: 'Decades after the original Ultraman, Shinjiro Hayata learns that he inherited his father\'s powers and takes up a new armoured Ultraman suit. Three seasons, 2019–2023.' }),
      SENTAI('Ultraman: Rising', 2024, { type: 'movie', tmdb: { id: 829402 }, premise: 'A baseball star who is secretly Ultraman finds himself raising a baby kaiju, while trying to keep his career and his family together. An animated film.' }),
    ],
  },
];

// The franchises on the History tab
const FRANCHISES = [
  { id: 'rider', name: 'Kamen Rider', since: 1971, eras: RIDER_ERAS,
    intro: `Masked heroes on motorcycles, transformation belts and the famous Rider Kick. A new series has followed
      almost every year since 1971; each has its own hero and story, so you can start with any of them.` },
  { id: 'sentai', name: 'Super Sentai', since: 1975, eras: SENTAI_ERAS,
    intro: `Five (or more) colour-coded heroes, a giant combining robot and a new team every year since 1975, and
      the source of Power Rangers.` },
  { id: 'ultra', name: 'Ultraman', since: 1966, eras: ULTRA_ERAS,
    intro: `Giant heroes from space who protect Earth from giant monsters, from 1966's Ultraman to today.` },
];
const HISTORY_ERAS = RIDER_ERAS;   // (older code)

const histKey = s => `${s.name.toLowerCase()}|${s.year}`;
const histNorm = n => (n || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Look up each series on TMDB once (poster, id, overview), remembered between visits
async function historyLookup(eras) {
  state.cache.history ||= {};
  const all = eras.flatMap(e => e.series);
  // (look again if we have nothing, no poster, or a saved match that isn't the exact record we now know)
  const todo = all.filter(s => { const c = state.cache.history[histKey(s)];
    return !c || !c.poster || (s.tmdb && c.id !== s.tmdb.id); });
  if (todo.length && hasTmdb()) {
    await pool(todo, 5, async s => {
      if (s.tmdb) {                                   // an exact TMDB record (or one season of a long show)
        const kind = s.type || 'tv';
        const firstSeason = Array.isArray(s.tmdb.season) ? s.tmdb.season[0] : s.tmdb.season;
        const d = await tmdb(`/${kind}/${s.tmdb.id}${firstSeason != null ? `/season/${firstSeason}` : ''}`).catch(() => null);
        const show = s.tmdb.season != null ? await tmdb(`/tv/${s.tmdb.id}`).catch(() => null) : d;
        if (d) state.cache.history[histKey(s)] = { id: s.tmdb.id, poster: d.poster_path || show?.poster_path || '',
          backdrop: show?.backdrop_path || '', overview: d.overview || '', name: show?.name || show?.title || s.name };
        return;
      }
      let r = await tmdb('/search/tv', { query: s.name, first_air_date_year: s.year }).catch(() => null);
      if (!r?.results?.length) {                                 // (TMDB's date can be a year off: try without it)
        r = await tmdb('/search/tv', { query: s.name }).catch(() => null);
        if (r?.results) r.results = r.results.filter(x => histNorm(x.name) === histNorm(s.name)
          && Math.abs(+(x.first_air_date || '0').slice(0, 4) - s.year) <= 1);
      }
      const hit = (r?.results || []).find(x => (x.first_air_date || '').startsWith(String(s.year))) || r?.results?.[0];
      if (hit) state.cache.history[histKey(s)] = { id: hit.id, poster: hit.poster_path || '', backdrop: hit.backdrop_path || '', overview: hit.overview || '', name: hit.name };
    });
    saveStateSoon();
  }
  return all;
}

function historyCard(s, lib) {
  const t = state.cache.history?.[histKey(s)] || {};
  const own = s.yt ? { yt: s.yt } : lib.get(histNorm(s.server || s.name));
  const premise = s.premise || (t.overview || '').split(/(?<=\.)\s/)[0] || '';
  const img = t.poster ? `<img loading="lazy" src="${esc(tmdbImg(t.poster))}" alt="">` : `<span class="ph">${esc(s.label || s.name)}</span>`;
  // Watchable now: open it; otherwise the details page (where to stream it)
  let attrs = '';
  if (own?.yt) attrs = `data-yt-show="${esc(own.yt)}" data-jfname="${esc(s.name)}"`;
  else if (own?.Id) attrs = `data-jf="${esc(own.Id)}" data-jftype="Series" data-jfname="${esc(own.Name)}"`;
  else if (s.tmdb && s.tmdb.season != null) {           // (one team of a long show: its own seasons page)
    const list = [].concat(s.tmdb.season).join(',');
    attrs = `data-seasons="${s.tmdb.id}:${list}" data-seasons-name="${esc(s.name)}"`;
  } else if (t.id) {
    const kind = s.type || 'tv';                     // (a film opens a film's details page)
    const item = remember([{ key: `${kind}:${t.id}`, tmdbId: t.id, type: kind, title: t.name || s.name, year: s.year, poster: t.poster, backdrop: t.backdrop, overview: t.overview }])[0];
    attrs = `data-key="${esc(item.key)}"`;
  }
  const badge = own?.yt ? '<span class="badge yt">▶ YouTube</span>' : own?.Id ? '<span class="badge server">▶ My server</span>' : '';
  return `<div class="card hist-card" ${attrs}>
    <div class="poster">${img}</div>
    <div class="hist-text">
      <div class="title">${esc(s.label || s.name.replace(/^Kamen Rider /, '') || s.name)} <span class="hist-year">${s.year}</span></div>
      <div class="hist-full">${esc(s.name)}</div>
      <p>${esc(premise)}</p>
      <div class="badges">${badge}</div>
    </div>
  </div>`;
}

let historyFranchise = null;
async function renderHistory() {
  const fid = historyFranchise || state.prefs.historyFranchise || 'rider';
  const fr = FRANCHISES.find(f => f.id === fid) || FRANCHISES[0];
  view.innerHTML = `<div class="hist-hero"><div class="hist-collage"></div>
      <div class="hist-hero-text">
        <div class="hist-kicker">Tokusatsu · since 1966</div>
        <h1>The story of tokusatsu</h1>
        <p>Tokusatsu ("special filming") is Japan's live-action special-effects TV: masked heroes, colour-coded teams
        and giants fighting monsters. Its three biggest franchises, Kamen Rider, Super Sentai and Ultraman, have each
        run for decades with a new series almost every year. Pick one to see how it all fits together.</p>
      </div></div>
    <div class="tabs hist-tabs">${FRANCHISES.map(f => `<button class="btn" data-hist-fr="${f.id}" aria-pressed="${f.id === fr.id}">${esc(f.name)} <small>${f.since}–</small></button>`).join('')}</div>
    <p class="hist-fr-intro">${esc(fr.intro.replace(/\s+/g, ' '))}</p>
    <div id="hist-eras"><div class="spinner">Loading the history…</div></div>`;
  const [all, shows] = await Promise.all([historyLookup(fr.eras), hasJf() ? jfItems({ IncludeItemTypes: 'Series', Limit: 300 }).catch(() => []) : []]);
  if (currentView !== 'history' || (historyFranchise || state.prefs.historyFranchise || 'rider') !== fr.id) return;
  const lib = new Map(shows.map(it => [histNorm(it.Name), it]));
  const posters = all.map(s => state.cache.history?.[histKey(s)]?.poster).filter(Boolean);
  $('.hist-collage').innerHTML = posters.map((p, i) =>
    `<img src="${esc(tmdbImg(p))}" alt="" style="transform: rotate(${((i * 37) % 11) - 5}deg)">`).join('');
  $('#hist-eras').innerHTML = fr.eras.map(e => `
    <section class="hist-era hist-${e.id}">
      <h2>${esc(e.name)} <small>${esc(e.years)}</small></h2>
      <p class="hist-intro">${esc(e.intro.replace(/\s+/g, ' '))}</p>
      <div class="hist-grid">${e.series.map(s => historyCard(s, lib)).join('')}</div>
    </section>`).join('') + `<p class="muted attribution-note" style="margin-top:24px">Posters and some descriptions from TMDB.
      Badges show what you can watch right now: <span class="badge server">▶ My server</span> or <span class="badge yt">▶ YouTube</span>.</p>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-hist-fr]');
  if (!b) return;
  historyFranchise = state.prefs.historyFranchise = b.dataset.histFr;
  saveStateSoon();
  renderHistory().then(() => { if (isTV) document.querySelector(`[data-hist-fr="${b.dataset.histFr}"]`)?.focus({ preventScroll: true }); });
});
