// Words straight from a link, without opening the page.
//
// A Google search ("google.com/search?q=define+capricious") or a dictionary page
// ("dictionary.cambridge.org/dictionary/english/capricious") already has the
// word in its address, so there's nothing to fetch.
import type { WordSource } from '../types';

const SEARCH_PARAMS: Record<string, string> = {
  google: 'q',
  bing: 'q',
  duckduckgo: 'q',
  ecosia: 'q',
  brave: 'q',
  startpage: 'query',
  yahoo: 'p',
  yandex: 'text',
  baidu: 'wd'
};

// "/dictionary/english/<word>", "/browse/<word>", "/wiki/<word>"...
const DICTIONARY_PATHS: [RegExp, RegExp][] = [
  [/cambridge\.org$/, /\/dictionary\/[a-z-]+\/([^/?#]+)/i],
  [/merriam-webster\.com$/, /\/(?:dictionary|thesaurus)\/([^/?#]+)/i],
  [/oxfordlearnersdictionaries\.com$/, /\/definition\/[a-z_]+\/([^/?#]+)/i],
  [/(^|\.)(dictionary|thesaurus)\.com$/, /\/browse\/([^/?#]+)/i],
  [/collinsdictionary\.com$/, /\/dictionary\/[a-z-]+\/([^/?#]+)/i],
  [/vocabulary\.com$/, /\/dictionary\/([^/?#]+)/i],
  [/wiktionary\.org$/, /\/wiki\/([^/?#]+)/i],
  [/wordreference\.com$/, /\/(?:definition|enfr|enes|fren|esen)\/([^/?#]+)/i],
  [/youglish\.com$/, /\/pronounce\/([^/?#]+)/i],
  [/urbandictionary\.com$/, /\/define\.php/i], // uses ?term=
  [/thefreedictionary\.com$/, /^\/([^/?#]+)/i],
  [/ldoceonline\.com$/, /\/dictionary\/([^/?#]+)/i],
  [/macmillandictionary\.com$/, /\/dictionary\/[a-z-]+\/([^/?#]+)/i]
];

/** "define capricious" / "capricious meaning" / "what does capricious mean" -> "capricious" */
export function cleanSearchQuery(q: string): string {
  let s = q.replace(/\+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  s = s.replace(/^["'“”‘’]+|["'“”‘’?.!]+$/g, '');
  const wrapped = s.match(/^what (?:does|is) (?:the word )?(.+?) mean$/) || s.match(/^what is the meaning of (?:the word )?(.+)$/) || s.match(/^how (?:do you|to) (?:pronounce|say|spell|use) (?:the word )?(.+?)(?: in a sentence)?$/);
  if (wrapped) s = wrapped[1];
  s = s
    .replace(/^(?:define|definition(?: of)?|meaning(?: of)?|dictionary|pronounce|pronunciation(?: of)?|synonyms?(?: for| of)?|antonyms?(?: for| of)?|examples? of|use|spell|translate)\s+/, '')
    .replace(/^(?:the word|the phrase|the idiom)\s+/, '')
    .replace(/\s+(?:meaning(?: in english)?|definition|define|defined|dictionary|pronunciation|pronounce|synonyms?|antonyms?|in a sentence|example sentences?|examples?|means?|origin|etymology)$/, '')
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .trim();
  return s;
}

const decodePart = (p: string) => {
  try {
    return decodeURIComponent(p);
  } catch {
    return p;
  }
};

/** The word or phrase a link is about, if its address says so; otherwise null */
export function wordFromUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '').toLowerCase();

  // Search engines
  const engine = Object.keys(SEARCH_PARAMS).find((name) => host === `${name}.com` || host.startsWith(`${name}.`) || host.includes(`.${name}.`) || host === `search.${name}.com`);
  if (engine && /search|^\/(?:s|web)?\/?$/.test(url.pathname)) {
    const q = url.searchParams.get(SEARCH_PARAMS[engine]) || url.searchParams.get('q');
    if (q) {
      const word = cleanSearchQuery(q);
      if (word && word.split(' ').length <= 6) return word;
    }
    return null;
  }

  // Dictionary and pronunciation sites
  for (const [hostPattern, pathPattern] of DICTIONARY_PATHS) {
    if (!hostPattern.test(host)) continue;
    if (/urbandictionary/.test(host)) return url.searchParams.get('term')?.trim() || null;
    const m = url.pathname.match(pathPattern);
    if (!m?.[1]) continue;
    const word = decodePart(m[1])
      .replace(/[_-]\d+$/, '') // oxford "_1", collins "-2"
      .replace(/[-_+]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (word && word.split(' ').length <= 6 && !/^(index|home|search|browse)$/.test(word)) return word;
  }
  return null;
}

/** A friendly name for where a link points ("TikTok", "Google", "Cambridge Dictionary") */
export function siteName(raw: string): string {
  try {
    const host = new URL(raw).hostname.replace(/^www\./, '').replace(/^m\./, '');
    if (/tiktok\.com$/.test(host)) return 'TikTok';
    if (/youtube\.com$|youtu\.be$/.test(host)) return 'YouTube';
    if (/instagram\.com$/.test(host)) return 'Instagram';
    if (/(^|\.)x\.com$|twitter\.com$/.test(host)) return 'X';
    if (/google\./.test(host)) return 'Google';
    if (/cambridge\.org$/.test(host)) return 'Cambridge Dictionary';
    if (/merriam-webster\.com$/.test(host)) return 'Merriam-Webster';
    if (/oxfordlearnersdictionaries\.com$/.test(host)) return 'Oxford Learner’s';
    if (/dictionary\.com$/.test(host)) return 'Dictionary.com';
    if (/collinsdictionary\.com$/.test(host)) return 'Collins';
    return host;
  } catch {
    return 'a link';
  }
}

/** Where a word came from, so its page can link back ("Watch on TikTok") */
export function linkSource(url: string, caption?: string): WordSource {
  const site = siteName(url);
  return {
    type: 'Other',
    title: caption ? `${site}: ${caption.replace(/\s+/g, ' ').slice(0, 90)}` : site,
    url
  };
}

/** All http(s) links in a block of text, in order, without repeats */
export function linksIn(text: string): string[] {
  const found = text.match(/https?:\/\/[^\s"'<>]+/gi) || [];
  return [...new Set(found.map((l) => l.replace(/[),.;!?]+$/, '')))];
}
