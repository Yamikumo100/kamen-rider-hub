'use strict';
/* =========================================================================
   History tab: an introduction to Kamen Rider for people who haven't watched it.
   A poster collage, then the three eras (Showa, Heisei, Reiwa) with each TV series:
   poster, year and a one-line, spoiler-free premise. Series you can watch right now
   (on your server or YouTube) get a badge and open straight into the show; the rest
   open their details page (where to stream them).
   Posters come from TMDB (looked up by name + year, remembered in state.cache.history).
   ========================================================================= */
// Entries: SENTAI(...) is a series (any franchise, despite the name), MOVIE(...) a film.
// Premises come from TMDB (first sentence) unless written here.
const SENTAI = (name, year, extra = {}) => ({ name, year, ...extra });
const MOVIE = (name, year, extra = {}) => ({ name, year, type: 'movie', ...extra });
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
    id: 'shin', name: 'Reimaginings', years: '1992–2023',
    intro: `Alongside the yearly series, Toei has retold the original Riders for older audiences: darker, more
      grown-up versions of the 1971 story and of Black, culminating in Hideaki Anno's Shin Kamen Rider for the
      franchise's 50th anniversary.`,
    series: [
      MOVIE('Shin Kamen Rider: Prologue', 1992, { label: 'Shin Kamen Rider: Prologue', premise: 'A 20th-anniversary horror take: a young man is mutated with grasshopper genes in a secret experiment, and hunted by the organisation that made him.' }),
      MOVIE('Kamen Rider: The First', 2005, { label: 'The First', premise: 'A modern retelling of the 1971 original: Takeshi Hongo and Hayato Ichimonji, cyborgs made by Shocker, in a darker and more romantic story.' }),
      MOVIE('Kamen Rider: The Next', 2007, { label: 'The Next', premise: 'The sequel to The First, retelling V3: Hongo, now a teacher, and Shiro Kazami face Shocker in a story with a horror edge.' }),
      SENTAI('Kamen Rider Black Sun', 2022, { label: 'Black Sun', premise: 'An adult reimagining of Black made for Prime Video: in a Japan where humans and kaijin live side by side amid discrimination, two men raised as rivals clash for 50 years.' }),
      MOVIE('Shin Kamen Rider', 2023, { label: 'Shin Kamen Rider', premise: 'Hideaki Anno (Evangelion, Shin Godzilla) writes and directs a retelling of the 1971 original: Takeshi Hongo, augmented by SHOCKER, escapes with Ruriko Midorikawa and fights its Augments. The 50th-anniversary film.' }),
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
    id: 'reiwa', name: 'Reiwa era', years: '2019–2026',
    intro: `The Reiwa teams have leaned into bold, playful ideas, from knights with dinosaur robots to a team of
      fairy-tale-inspired "avatars", while keeping the colours, the poses and the giant robots. After the 50th-anniversary
      team, Gozyuger, Super Sentai went on a break in 2026, and Project R.E.D. took over its time slot.`,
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


const METAL_ERAS = [
  {
    id: 'sheriffs', name: 'Space Sheriffs', years: '1982–1984',
    intro: `In 1982 Toei created a new kind of hero for its Kamen Rider time slot: a cyborg policeman from space in
      gleaming silver-and-chrome armour. Space Sheriff Gavan was a hit, and two more Space Sheriffs followed, each
      the student of the last. The shiny suits gave the whole line its fan name, the "Metal Heroes".`,
    series: [
      SENTAI('Space Sheriff Gavan', 1982, { premise: 'Gavan, an officer of the Galactic Union Police, is sent to Earth to stop the Space Crime Organization Makuu, while searching for his missing father.' }),
      SENTAI('Space Sheriff Sharivan', 1983, { premise: 'Trained by Gavan, Den Iga becomes the new Space Sheriff assigned to Earth and takes on the monstrous empire Madou.' }),
      SENTAI('Space Sheriff Shaider', 1984, { premise: 'Dai Sawamura, the third Space Sheriff, and his partner Annie fight Fuuma, an ancient empire that wants to brainwash humanity.' }),
    ],
  },
  {
    id: 'heroes', name: 'Space heroes, ninja and robots', years: '1985–1989',
    intro: `After the Space Sheriffs, each year's Metal Hero went in a new direction: a space ranger with a giant robot,
      a lost prince, an android with a human heart, a modern ninja and a cyborg cop. Several were huge hits outside Japan,
      above all in Brazil.`,
    series: [
      SENTAI('Kyojuu Tokusou Juspion', 1985, { label: 'Juspion', search: 'Juspion', premise: 'A young space ranger raised by a wise old sage travels the galaxy with his giant robot Daileon, protecting the universe\'s rare giant beasts from the evil Satan Goth.' }),
      SENTAI('Jikuu Senshi Spielban', 1986, { label: 'Spielban', premise: 'Spielban fights the Waller empire, which destroyed his home planet, while searching for his parents and his long-lost sister.' }),
      SENTAI('Choujinki Metalder', 1987, { label: 'Metalder', search: 'Metalder', premise: 'An android built by a grieving scientist in the image of his son, who died in the war, discovers what it means to be human while fighting the crime empire Neros.' }),
      SENTAI('Sekai Ninja Sen Jiraiya', 1988, { label: 'Jiraiya', premise: 'A young man raised in a ninja family becomes Jiraiya to guard an ancient treasure from an evil ninja clan and from rival ninja from around the world.' }),
      SENTAI('Kidou Keiji Jiban', 1989, { label: 'Jiban', premise: 'A young detective killed in the line of duty is rebuilt as the cyborg police officer Jiban, fighting the bio-engineering criminals of Biolon.' }),
    ],
  },
  {
    id: 'rescue', name: 'Police, rescue and insects', years: '1990–1999',
    intro: `In the '90s the Metal Heroes became a police and rescue force (the "Rescue Police" trilogy), then
      robot detectives, alien-hunting cops and armoured insect warriors, before ending with two light-hearted shows
      starring robots.`,
    series: [
      SENTAI('Tokkei Winspector', 1990, { label: 'Winspector', search: 'Winspector', premise: 'A special police rescue unit, a hero in a fire-proof suit and his two robot partners, save people from disasters and high-tech crime.' }),
      SENTAI('Tokkyuu Shirei Solbrain', 1991, { label: 'Solbrain', search: 'Solbrain', premise: 'Winspector\'s successors: a bigger rescue team with new armour and robots, protecting people from disasters and crime.' }),
      SENTAI('Tokusou Exceedraft', 1992, { label: 'Exceedraft', premise: 'Three officers of a special police squad in powered armour take on high-tech crime, and a mysterious threat behind it.' }),
      SENTAI('Tokusou Robo Janperson', 1993, { label: 'Janperson', premise: 'A mysterious robot detective with a strong sense of justice fights the crime syndicates that use robots and cyborgs.' }),
      SENTAI('Blue SWAT', 1994, { premise: 'A small, secret squad of officers fights invisible alien invaders, the Space Mafia, who can take over human bodies.' }),
      SENTAI('Juukou B-Fighter', 1995, { label: 'B-Fighter', premise: 'Three young people chosen by the insects of an ancient forest become armoured B-Fighters to defend the Earth from the invading empire Jamahl.' }),
      SENTAI('B-Fighter Kabuto', 1996, { premise: 'A new generation of insect-armoured B-Fighters takes on the Melzard clan, who want to wipe out humanity.' }),
      SENTAI('B-Robo Kabutack', 1997, { label: 'Kabutack', premise: 'A comedy: a small beetle robot and his boy partner race other robots to collect the Star Pieces, which grant any wish.' }),
      SENTAI('Tetsuwan Tantei Robotack', 1998, { label: 'Robotack', premise: 'A comedy: a dog-like robot detective and a group of kids solve mysteries and race rival robots for a set of treasure maps.' }),
    ],
  },
  {
    id: 'revival', name: 'Revivals', years: '2012–now',
    intro: `Gavan returned in a 2012 film for the 30th anniversary, with a new Space Sheriff taking on the name, and
      the Space Sheriffs later teamed up with Super Sentai heroes in the Space Squad films. In 2026 Gavan came back
      again as Gavan Infinity, the first series of Project R.E.D. (see its own tab).`,
    series: [
      SENTAI('Super Space Sheriff Gavan Infinity', 2026, { label: 'Gavan Infinity', premise: 'The Space Sheriff reimagined for a new generation, and the first series of Toei\'s Project R.E.D.' }),
    ],
  },
  {
    id: 'west', name: 'Localized versions', years: '1994–1998',
    intro: `Saban, the company behind Power Rangers, turned Metal Hero footage into American shows, combining the
      Japanese armour and fight scenes with new teenage casts.`,
    series: [
      SENTAI('VR Troopers', 1994, { premise: 'Three teens become VR Troopers to stop Grimlord\'s virtual-reality invasion. Built from Metalder, Spielban and Shaider footage.' }),
      SENTAI('Big Bad Beetleborgs', 1996, { premise: 'Three kids get wished into comic-book heroes by a phantom in a haunted mansion. Built from Juukou B-Fighter; its second season, Beetleborgs Metallix, used B-Fighter Kabuto.' }),
    ],
  },
];

const GODZILLA_ERAS = [
  {
    id: 'showa', name: 'Showa era', years: '1954–1975',
    intro: `Toho's Godzilla (1954), directed by Ishiro Honda with effects by Eiji Tsuburaya, was a dark film about a
      monster awakened by nuclear testing, made less than a decade after Hiroshima and Nagasaki. Its "suitmation" (an
      actor in a monster suit, stomping through miniature cities) defined tokusatsu. Over the following 20 years
      Godzilla went from a terror to Earth's defender, fighting a growing cast of monsters.`,
    series: [
      MOVIE('Godzilla', 1954, { label: 'Godzilla (Gojira)', premise: 'Hydrogen-bomb tests awaken a prehistoric monster that rises from the sea and attacks Tokyo. Serious and haunting, and the film that started it all.' }),
      MOVIE('Godzilla Raids Again', 1955, { premise: 'A second Godzilla appears and fights the spiny Anguirus, the first of Godzilla\'s monster battles.' }),
      MOVIE('King Kong vs. Godzilla', 1962, { premise: 'A drug company captures King Kong for publicity just as Godzilla breaks free from an iceberg. The first in colour, and a huge hit.' }),
      MOVIE('Mothra vs. Godzilla', 1964, { premise: 'A giant egg washes ashore, and the island people\'s guardian moth Mothra must protect it from Godzilla. Often called the best of the Showa films.' }),
      MOVIE('Ghidorah, the Three-Headed Monster', 1964, { premise: 'A three-headed space dragon arrives, and Mothra has to persuade Godzilla and Rodan to team up against it.' }),
      MOVIE('Invasion of Astro-Monster', 1965, { premise: 'Aliens from Planet X ask to borrow Godzilla and Rodan to fight King Ghidorah, but they have other plans.' }),
      MOVIE('Ebirah, Horror of the Deep', 1966, { premise: 'Shipwrecked young men find an island run by a terrorist group, guarded by a giant lobster, and Godzilla asleep in a cave.' }),
      MOVIE('Son of Godzilla', 1967, { premise: 'Scientists on a tropical island watch Godzilla raise a baby, Minilla, among giant mantises and a giant spider.' }),
      MOVIE('Destroy All Monsters', 1968, { premise: 'In 1999 the world\'s monsters live on Monster Island, until aliens take control of them and turn them loose on the world\'s cities.' }),
      MOVIE('All Monsters Attack', 1969, { premise: 'A lonely, bullied boy dreams of visiting Monster Island and learns courage from Minilla.' }),
      MOVIE('Godzilla vs. Hedorah', 1971, { premise: 'A monster born from pollution, Hedorah, spreads toxic sludge and smog. A psychedelic film about the environment.' }),
      MOVIE('Godzilla vs. Gigan', 1972, { premise: 'Alien cockroaches disguised as humans use a theme park as cover to bring King Ghidorah and the cyborg Gigan to Earth.' }),
      MOVIE('Godzilla vs. Megalon', 1973, { premise: 'An undersea kingdom sends the beetle monster Megalon against the surface world, and Godzilla teams up with the giant robot Jet Jaguar.' }),
      MOVIE('Godzilla vs. Mechagodzilla', 1974, { premise: 'A robot copy of Godzilla, built by alien invaders, makes its first appearance. A 20th-anniversary film.' }),
      MOVIE('Terror of Mechagodzilla', 1975, { premise: 'The aliens rebuild Mechagodzilla, and a bitter scientist adds a monster of his own. The last Showa film, directed by Ishiro Honda.' }),
    ],
  },
  {
    id: 'heisei', name: 'Heisei era', years: '1984–1995',
    intro: `The Return of Godzilla (1984) ignored every sequel and brought back the frightening Godzilla of 1954. The
      Heisei films that followed form one continuing story, ending with the death of Godzilla in 1995.`,
    series: [
      MOVIE('The Return of Godzilla', 1984, { search: 'The Return of Godzilla', premise: 'Thirty years after the first attack, a new Godzilla appears, and the Cold War superpowers argue about using nuclear weapons on Japan. (Re-edited in the US as Godzilla 1985.)' }),
      MOVIE('Godzilla vs. Biollante', 1989, { premise: 'A scientist splices Godzilla\'s cells with a rose and his late daughter\'s DNA, creating the plant monster Biollante.' }),
      MOVIE('Godzilla vs. King Ghidorah', 1991, { premise: 'Time travellers from the future offer to erase Godzilla from history, but their real goal is to unleash King Ghidorah.' }),
      MOVIE('Godzilla vs. Mothra', 1992, { premise: 'A meteor uncovers Mothra\'s egg and her dark twin Battra, while Godzilla rises again.' }),
      MOVIE('Godzilla vs. Mechagodzilla II', 1993, { premise: 'The UN builds a new Mechagodzilla to fight Godzilla, as a baby Godzilla is found on a remote island.' }),
      MOVIE('Godzilla vs. SpaceGodzilla', 1994, { premise: 'Godzilla cells carried into space create a crystal-powered evil twin, SpaceGodzilla.' }),
      MOVIE('Godzilla vs. Destoroyah', 1995, { premise: 'Godzilla\'s heart begins to melt down like a nuclear reactor, as the monster Destoroyah awakens from the weapon that killed the first Godzilla.' }),
    ],
  },
  {
    id: 'millennium', name: 'Millennium era', years: '1999–2004',
    intro: `For the Millennium films Toho started over with almost every movie: each is its own sequel to the 1954
      original. The run ended with Final Wars for Godzilla's 50th anniversary.`,
    series: [
      MOVIE('Godzilla 2000', 1999, { search: 'Godzilla 2000: Millennium', premise: 'A team of storm-chasing Godzilla trackers watches as an ancient alien spacecraft rises from the sea.' }),
      MOVIE('Godzilla vs. Megaguirus', 2000, { premise: 'A special unit tests a black-hole weapon on Godzilla, and the rift it opens lets giant prehistoric dragonflies through.' }),
      MOVIE('Godzilla, Mothra and King Ghidorah: Giant Monsters All-Out Attack', 2001, { label: 'Giant Monsters All-Out Attack', premise: 'Godzilla returns as a vengeful spirit of the war dead, and Japan\'s ancient guardian monsters rise to stop him.' }),
      MOVIE('Godzilla Against Mechagodzilla', 2002, { premise: 'Japan builds the robot Kiryu around the bones of the first Godzilla, and its young pilot must prove herself.' }),
      MOVIE('Godzilla: Tokyo S.O.S.', 2003, { premise: 'A direct sequel: Kiryu\'s mechanics learn that using the first Godzilla\'s bones has angered Mothra.' }),
      MOVIE('Godzilla: Final Wars', 2004, { premise: 'Aliens unleash monsters on every major city, and a mutant soldier and his allies free Godzilla to fight them all. A 50th-anniversary film.' }),
    ],
  },
  {
    id: 'modern', name: 'Shin, anime and Minus One', years: '2016–now',
    intro: `Shin Godzilla (2016) relaunched the Japanese films as political satire, with the Evangelion creator Hideaki
      Anno writing and co-directing. Netflix and Toho then made an anime trilogy and series, and Takashi Yamazaki's
      Godzilla Minus One (2023) won the Oscar for Best Visual Effects, the first ever for a Godzilla film.`,
    series: [
      MOVIE('Shin Godzilla', 2016, { premise: 'A creature evolves rapidly as it comes ashore in Tokyo, and Japan\'s government struggles through committee meetings and red tape to respond.' }),
      MOVIE('Godzilla: Planet of the Monsters', 2017, { premise: 'Twenty thousand years after monsters drove humanity from Earth, survivors return from space to take their planet back. The first of three anime films.' }),
      MOVIE('Godzilla: City on the Edge of Battle', 2018, { premise: 'The survivors find the remains of the Mechagodzilla project, now grown into an entire city.' }),
      MOVIE('Godzilla: The Planet Eater', 2018, { premise: 'The anime trilogy ends as an alien cult summons the god-like Ghidorah to devour Godzilla and the Earth.' }),
      SENTAI('Godzilla Singular Point', 2021, { premise: 'An anime series: a young engineer and a grad student piece together a scientific mystery as strange creatures appear around the world.' }),
      MOVIE('Godzilla Minus One', 2023, { premise: 'In post-war Japan, a former kamikaze pilot haunted by survivor\'s guilt faces Godzilla as it bears down on a nation that has already lost everything.' }),
    ],
  },
  {
    id: 'west', name: 'Hollywood', years: '1998–now',
    intro: `TriStar made an American Godzilla in 1998 that fans disliked. Legendary Pictures got it right in 2014,
      starting the "MonsterVerse" shared with King Kong, which has grown to several films and the series Monarch.`,
    series: [
      MOVIE('Godzilla', 1998, { premise: 'A giant iguana mutated by nuclear testing makes its nest in New York City. TriStar\'s version, very different from the Japanese films.' }),
      MOVIE('Godzilla', 2014, { premise: 'The MonsterVerse begins: as giant parasites called MUTOs awaken, Godzilla rises to restore the balance of nature.' }),
      MOVIE('Godzilla: King of the Monsters', 2019, { premise: 'The secret agency Monarch faces Mothra, Rodan and King Ghidorah as an eco-terrorist sets the ancient monsters free.' }),
      MOVIE('Godzilla vs. Kong', 2021, { premise: 'Godzilla and King Kong clash as an expedition into the Hollow Earth looks for the source of the monsters\' power.' }),
      MOVIE('Godzilla x Kong: The New Empire', 2024, { premise: 'Kong finds others of his kind deep in the Hollow Earth, and has to team up with Godzilla against a new threat.' }),
      SENTAI('Monarch: Legacy of Monsters', 2023, { premise: 'A series across two timelines, the 1950s and after 2014, following the secret organisation that tracks the monsters.' }),
    ],
  },
];

const GRIDMAN_ERAS = [
  {
    id: 'gridman', name: 'Gridman', years: '1993–2023',
    intro: `Tsuburaya, the company behind Ultraman, made Gridman the Hyper Agent in 1993: a hero who fights computer
      viruses inside the digital world, with three kids at a home computer as his partners. Decades later the anime studio
      Trigger revived it, starting the "Gridman Universe".`,
    series: [
      SENTAI('Gridman the Hyper Agent', 1993, { label: 'Gridman', premise: 'Three teenagers who build their own computer game meet Gridman, a hero from the digital world, and help him stop a lonely classmate who creates monsters to destroy the computers around the city.' }),
      SENTAI('SSSS.Gridman', 2018, { premise: 'An anime: a high-schooler with amnesia finds that he can merge with Gridman through an old computer, to fight the monsters that wreck his town every night.' }),
      SENTAI('SSSS.Dynazenon', 2021, { premise: 'An anime set in the same universe: a boy, a girl from his school and a stranger who calls himself a "kaiju user" pilot the giant robot Dynazenon against kaiju.' }),
      MOVIE('Gridman Universe', 2023, { premise: 'The anime film that brings the Gridman and Dynazenon casts together, when their worlds begin to collide.' }),
    ],
  },
  {
    id: 'ishinomori', name: 'Ishinomori classics', years: '1972–2014',
    intro: `Shotaro Ishinomori, the creator of Kamen Rider, made several other heroes for Toei in the early '70s.
      The best loved is Kikaider, an android whose imperfect conscience makes him a hero.`,
    series: [
      SENTAI('Android Kikaider', 1972, { label: 'Kikaider', premise: 'Jiro, an android with an incomplete conscience circuit, fights the evil organisation Dark, struggling against the control signal of its leader\'s flute.' }),
      SENTAI('Kikaider 01', 1973, { premise: 'Kikaider\'s "older brother" Ichiro awakens to fight the organisation Shadow, with Jiro returning to help.' }),
      SENTAI('Inazuman', 1973, { premise: 'A young man with psychic powers grows into the lightning hero Inazuman to fight the Neo-Human Empire, which wants to rule over ordinary people.' }),
      SENTAI('Robot Detective', 1973, { label: 'Robot Detective K', premise: 'K, a robot built to fight crime, works with the police against a secret organisation that rents out robots to criminals.' }),
      MOVIE('Kikaider Reboot', 2014, { premise: 'A modern film remake: an android built by a murdered scientist protects the scientist\'s children from a powerful corporation.' }),
    ],
  },
  {
    id: 'west', name: 'Localized versions', years: '1994',
    intro: `Like Power Rangers, Gridman was remade in America with new actors, re-using its suit and monster footage.`,
    series: [
      SENTAI('Superhuman Samurai Syber-Squad', 1994, { premise: 'A high-school garage-band guitarist is zapped into his computer and becomes Servo to fight the digital monsters of the evil Kilokahn. Built from Gridman.' }),
    ],
  },
];

const GARO_ERAS = [
  {
    id: 'kouga', name: 'Kouga Saejima', years: '2005–2011',
    intro: `Keita Amemiya, a designer and director known for his dark fantasy creatures, created Garo in 2005 as a
      late-night show for older viewers. Makai Knights in golden armour hunt Horrors, demons that feed on human darkness
      and possess people who give in to it.`,
    series: [
      SENTAI('Garo', 2005, { search: 'GARO', premise: 'Kouga Saejima, heir to the golden armour of Garo, hunts Horrors in secret, until he saves a young woman who has been tainted by one.' }),
      MOVIE('Garo: Red Requiem', 2010, { premise: 'A 3D film: Kouga follows a powerful Horror, and a group of Makai Priests, to a city under its spell.' }),
      SENTAI('Garo: Makai Senki', 2011, { premise: 'Kouga returns, cursed with a mark that is slowly killing him, as a secret plot against the Makai Order emerges.' }),
    ],
  },
  {
    id: 'new', name: 'New knights', years: '2013–2024',
    intro: `From 2013 the golden armour passed to new heroes, with spin-offs about Kouga's rival Zero and stories
      set in new cities and eras.`,
    series: [
      SENTAI('Garo: Yami o Terasu Mono', 2013, { search: 'Yami wo Terasu Mono', premise: 'A new Garo, Ryuga Dogai, arrives in a city where the armour\'s gold has been stripped away, and has to win back its light.' }),
      SENTAI('Garo: Makai no Hana', 2014, { premise: 'Kouga\'s son Raiga, the new Garo, protects a mysterious girl who holds the key to sealing away a powerful Horror.' }),
      SENTAI('Zero: Black Blood', 2014, { premise: 'Kouga\'s rival Rei Suzumura, the Silver Knight Zero, hunts Horrors who have built a society of their own among humans.' }),
      SENTAI('Garo: Gold Storm Sho', 2015, { search: 'Goldstorm', premise: 'Ryuga returns, facing a powerful enemy who has the Makai Order\'s secrets.' }),
      SENTAI('Zero: Dragon Blood', 2017, { premise: 'Rei takes a girl with mysterious powers under his protection, on a journey to find a legendary dragon.' }),
      SENTAI('Garo: Versus Road', 2020, { premise: 'A virtual-reality game drags 100 players into a fight to the death, where the winner may claim the golden armour.' }),
      SENTAI('Garo: Hagane o Tsugu Mono', 2024, { premise: 'A new chapter in the Garo legend, about a young man who inherits a Makai Knight\'s steel armour.' }),
    ],
  },
  {
    id: 'anime', name: 'Anime', years: '2014–2017',
    intro: `Studio MAPPA turned Garo into anime, each series with a new Garo in a new world: medieval Europe,
      Heian-era Japan and a modern metropolis.`,
    series: [
      SENTAI('Garo: The Animation', 2014, { premise: 'In a medieval kingdom where Makai Knights are hunted as witches, a boy born to a condemned woman inherits the golden armour.' }),
      SENTAI('Garo: Crimson Moon', 2015, { premise: 'In Heian-era Kyoto, a young Garo who can\'t summon his armour on his own fights Horrors alongside a female Makai Alchemist.' }),
      SENTAI('Garo: Vanishing Line', 2017, { premise: 'In the modern city of Russell City, the muscled Garo Sword and a girl searching for her brother chase a secret behind a mysterious word, "El Dorado".' }),
    ],
  },
];

const RED_ERAS = [
  {
    id: 'red', name: 'Project R.E.D.', years: '2026–now',
    intro: `When No.1 Sentai Gozyuger finished in February 2026, Super Sentai went on a break after 50 years, and
      Toei filled its Sunday-morning Super Hero Time slot with a new line: Project R.E.D. ("Records of Extraordinary
      Dimensions"), credited like Super Sentai to Saburo Yatsude. Each series runs for half a year, and they're all
      connected: red-suited heroes in a shared multiverse. A third series is due in 2027.`,
    series: [
      SENTAI('Super Space Sheriff Gavan Infinity', 2026, { label: 'Gavan Infinity', premise: 'Reiji Doki, an officer of the Galaxy Federal Police, travels the multiverse with a researcher and an AI partner to stop criminals who misuse Emorgears, living creatures that amplify emotions. A reimagining of 1982\'s Space Sheriff Gavan.' }),
      MOVIE('Super Space Sheriff Gavan Infinity: The Day the Sun Cried', 2026, { label: 'Gavan Infinity: The Day the Sun Cried', search: 'The Day the Sun Cried', premise: 'Gavan Infinity\'s film, released in July 2026 on a double bill with Kamen Rider Zeztz.' }),
      MOVIE('Super Space Sheriff Gavan Infinity vs. Raiya', 2026, { label: 'Gavan Infinity vs. Raiya', search: 'Gavan Infinity VS Raiya', premise: 'A V-Cinema follow-up to Gavan Infinity, in selected cinemas from December 11, 2026, then on DVD and Blu-ray.' }),
      SENTAI('Kakusei Hunter Omegahorn', 2026, { label: 'Hunter Omegahorn', search: 'Omegahorn', premise: 'The second series, from July 2026: Hunters who fight alongside summoned beasts called Kakuzyu, continuing the multiverse story that began in Gavan Infinity.' }),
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
  { id: 'red', name: 'Project R.E.D.', since: 2026, eras: RED_ERAS,
    intro: `Toei's newest line of heroes, which took over from Super Sentai in 2026: half-year series about
      red-suited heroes, all set in one shared multiverse, starting with a reimagined Space Sheriff Gavan.` },
  { id: 'ultra', name: 'Ultraman', since: 1966, eras: ULTRA_ERAS,
    intro: `Giant heroes from space who protect Earth from giant monsters, from 1966's Ultraman to today.` },
  { id: 'godzilla', name: 'Godzilla', since: 1954, eras: GODZILLA_ERAS,
    intro: `The King of the Monsters: Toho's giant monster films, from the 1954 original that started tokusatsu to the
      Oscar-winning Godzilla Minus One and Hollywood's MonsterVerse. These are mostly films rather than TV series.` },
  { id: 'metal', name: 'Metal Heroes', since: 1982, eras: METAL_ERAS,
    intro: `Toei's armoured heroes, from the chrome-suited Space Sheriffs to ninja, robot cops and insect warriors.
      They took Kamen Rider's place on TV through the '80s and '90s, and were the source of VR Troopers and Beetleborgs.` },
  { id: 'gridman', name: 'Gridman & more', since: 1972, eras: GRIDMAN_ERAS,
    intro: `Gridman, Tsuburaya's hero inside the computer and its acclaimed anime revival, plus Kikaider and the other
      classic heroes from Kamen Rider's creator.` },
  { id: 'garo', name: 'Garo', since: 2005, eras: GARO_ERAS,
    intro: `Dark fantasy for grown-ups: golden-armoured Makai Knights hunting demons called Horrors, with striking
      creature design, from 2005 to today. Some series are violent, and they're made for older viewers.` },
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
      if (s.type === 'movie') {                         // a film: look it up among films, by its release year
        let r = await tmdb('/search/movie', { query: s.search || s.name, primary_release_year: s.year }).catch(() => null);
        if (!r?.results?.length) r = await tmdb('/search/movie', { query: s.search || s.name, year: s.year }).catch(() => null);
        const res = r?.results || [], want = histNorm(s.search || s.name), inYear = x => (x.release_date || '').startsWith(String(s.year));
        // (the exact title from that year first: "Space Sheriff Gavan: The Movie", not another 2012 Gavan film)
        const hit = res.find(x => inYear(x) && histNorm(x.title) === want) || res.find(x => histNorm(x.title) === want) || res.find(inYear) || res[0];
        if (hit) state.cache.history[histKey(s)] = { id: hit.id, poster: hit.poster_path || '', backdrop: hit.backdrop_path || '', overview: hit.overview || '', name: hit.title };
        return;
      }
      let r = await tmdb('/search/tv', { query: s.search || s.name, first_air_date_year: s.year }).catch(() => null);
      if (!r?.results?.length) {                                 // (TMDB's date can be a year off: try without it)
        r = await tmdb('/search/tv', { query: s.search || s.name }).catch(() => null);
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
        <div class="hist-kicker">Tokusatsu · since 1954</div>
        <h1>The story of tokusatsu</h1>
        <p>Tokusatsu ("special filming") is Japan's live-action special-effects TV: masked heroes, colour-coded teams
        and giants fighting monsters. Its three biggest franchises, Kamen Rider, Super Sentai and Ultraman, have each
        run for decades with a new series almost every year, alongside Toei's new Project R.E.D., Godzilla's films,
        the Metal Heroes, Gridman, Garo and more. Pick one to see how it all fits together.</p>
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
