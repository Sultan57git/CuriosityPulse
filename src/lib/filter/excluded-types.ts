// No music and no movies (README section 3). Sport stays.
// Wikidata IDs: "instance of" (P31) values and "occupation" (P106) values that exclude a page.
// Each ID has a test in test/filter.test.ts.

export const EXCLUDED_TYPES: Record<string, string> = {
  Q7366: 'song',
  Q482994: 'album',
  Q208569: 'studio album',
  Q169930: 'extended play',
  Q4176708: 'soundtrack album',
  Q134556: 'single',
  Q2188189: 'musical work',
  Q215380: 'musical group',
  Q5741069: 'rock band',
  Q216337: 'boy band',
  Q641066: 'girl group',
  Q9212979: 'musical duo',
  Q1300270: 'concert tour',
  Q11424: 'film',
  Q202866: 'animated film',
  Q29168811: 'animated feature film',
  Q506240: 'television film',
  Q24856: 'film series',
  Q185529: 'pornographic film',
  Q5398426: 'television series',
  Q63952888: 'anime television series',
  Q526877: 'web series',
  Q3464665: 'television series season',
  Q15416: 'television program',
  Q622812: 'talk show',
};

export const EXCLUDED_OCCUPATIONS: Record<string, string> = {
  Q639669: 'musician',
  Q177220: 'singer',
  Q2643890: 'playback singer',
  Q488205: 'singer-songwriter',
  Q2252262: 'rapper',
  Q753110: 'songwriter',
  Q36834: 'composer',
  Q183945: 'record producer',
  Q130857: 'disc jockey',
  Q855091: 'guitarist',
  Q486748: 'pianist',
  Q386854: 'drummer',
  Q33999: 'actor',
  Q10800557: 'film actor',
  Q10798782: 'television actor',
  Q2259451: 'stage actor',
  Q970153: 'child actor',
  Q2405480: 'voice actor',
  Q488111: 'pornographic actor',
};

/** "Wikimedia list article": checked through "is a list of" (P360) and the title. */
export const LIST_ARTICLE = 'Q13406463';
const LIST_TITLE = /\b(films?|movies?|songs?|singles|albums?|box office|television series|tv series|web series|discography|filmography|soundtracks?|music videos?|actors?|actresses|singers?|bands)\b/i;

export function excludedReason(p31: string[], p106: string[], p360: string[] = [], title = ''): string | null {
  for (const q of p31) if (EXCLUDED_TYPES[q]) return `type:${EXCLUDED_TYPES[q]}`;
  for (const q of p106) if (EXCLUDED_OCCUPATIONS[q]) return `occupation:${EXCLUDED_OCCUPATIONS[q]}`;
  for (const q of p360) if (EXCLUDED_TYPES[q] || EXCLUDED_OCCUPATIONS[q]) return 'list:music-or-film';
  if (/^list of\b/i.test(title.replace(/_/g, ' ')) && LIST_TITLE.test(title.replace(/_/g, ' '))) return 'list:music-or-film';
  return null;
}
