// ─── Score de popularité d'un concert Ticketmaster (0 à 100) ──────────────────
// Ticketmaster ne fournit pas de note de popularité : on l'estime à partir
// d'indices présents dans ses données.
//  - la taille de la salle (stade > arena / Zénith > grande salle) ......... 0-40
//  - l'ampleur de la tournée de l'artiste (dates à venir dans le monde) .... 0-35
//  - la notoriété de l'artiste (liens Spotify, Wikipédia, Instagram...) ..... 0-15
//  - un bonus pour les festivals à grande affiche .......................... 0-10
//  - une pénalité pour les hommages / groupes de reprises ................. -30
//  - un bonus de demande : plusieurs dates dans le même stade / arena ...... +8
//    (calculé sur l'ensemble des concerts, voir applyDemandBonus)

const STADIUM = /\b(stade|stadium|v[ée]lodrome|allianz riviera|matmut atlantique|parc des princes)\b/i;
const ARENA = /(accor arena|d[ée]fense arena|ldlc arena|ark[ée]a arena|adidas arena|z[ée]nith|d[ôo]me de marseille|palais nikaia|sud de france arena|halle tony garnier|brest arena|\baxone\b|antar[eè]s|galaxie|\barena\b)/i;
const LARGE_HALL = /(olympia|salle pleyel|grand rex|casino de paris|la cigale|bataclan|palais des sports|le trianon|[ée]lys[ée]e montmartre|transbordeur|a[ée]ronef|seine musicale|cirque d'hiver|folies berg[èe]re|z[ée]nith)/i;
const TRIBUTE = /\b(tribute|hommage|covers?|reprises|the music of|celebrat\w*|sosies?|plays the music|revival|en passant|100\s?%|symphoniques?|symphonic)\b/i;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const venueScore = (venueName = '') => {
  if (STADIUM.test(venueName)) return 40;
  if (ARENA.test(venueName)) return 28;
  if (LARGE_HALL.test(venueName)) return 14;
  return 0;
};

// Ampleur de la tournée : échelle logarithmique (1 date ≈ 5, 10 ≈ 18, 50+ ≈ 30, 100+ = 35)
const tourScore = (upcomingTotal) => 35 * clamp(Math.log10(1 + upcomingTotal) / Math.log10(101), 0, 1);

// Notoriété : nombre de types de liens externes connus (spotify, wiki, instagram, youtube...)
const linksScore = (externalLinks) => Math.min(15, 2.5 * Object.keys(externalLinks || {}).length);

/**
 * @param {object} event   événement brut Ticketmaster
 * @param {string} venueName nom de la salle retenu
 * @returns {{ popularity: number, artistId: string|null }}
 */
export const computePopularity = (event, venueName) => {
  const attractions = (event._embedded?.attractions || []).slice(0, 10);

  // Pour un festival, on retient l'artiste le plus « fort » de l'affiche
  let artistReach = 0;
  for (const attraction of attractions) {
    const reach = tourScore(attraction.upcomingEvents?._total ?? 0) + linksScore(attraction.externalLinks);
    artistReach = Math.max(artistReach, reach);
  }

  const festivalBonus = attractions.length >= 5 ? 10 : 0;
  const tributePenalty = TRIBUTE.test(event.name || '') ? 30 : 0;

  const popularity = Math.round(clamp(venueScore(venueName) + artistReach + festivalBonus - tributePenalty, 0, 100));
  return { popularity, artistId: attractions[0]?.id || null };
};

/**
 * Bonus de demande : un artiste qui remplit plusieurs fois le même stade ou la même
 * arena (dates supplémentaires ouvertes) est particulièrement attendu.
 * Modifie les événements formatés en place.
 */
export const applyDemandBonus = (events) => {
  const datesPerArtistVenue = new Map();
  for (const event of events) {
    if (!event.artistId || venueScore(event.venue) < 28) continue;
    const key = `${event.artistId}|${event.venue}`;
    datesPerArtistVenue.set(key, (datesPerArtistVenue.get(key) || 0) + 1);
  }
  for (const event of events) {
    if ((datesPerArtistVenue.get(`${event.artistId}|${event.venue}`) || 0) >= 2) {
      event.popularity = Math.min(100, event.popularity + 8);
    }
  }
  return events;
};
