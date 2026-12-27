import { WORDS } from "@/lib/gujarati/words";

/**
 * Turns words typed with English letters into Gujarati ("rameshbhai" → "રમેશભાઈ").
 * Everything runs in the browser; nothing typed is sent anywhere.
 */

const VIRAMA = "્";
const NASAL = "ં";

/** Longer spellings first, because the first match wins. */
const CONSONANTS: [string, string][] = [
  ["ksh", "ક્ષ"], ["chh", "છ"], ["gn", "જ્ઞ"], ["ch", "ચ"], ["kh", "ખ"], ["gh", "ઘ"], ["jh", "ઝ"], ["zh", "ઝ"],
  ["Th", "ઠ"], ["Dh", "ઢ"], ["th", "થ"], ["dh", "ધ"], ["ph", "ફ"], ["bh", "ભ"], ["Sh", "ષ"], ["sh", "શ"],
  ["x", "ક્ષ"], ["k", "ક"], ["c", "ક"], ["q", "ક"], ["g", "ગ"], ["j", "જ"], ["z", "ઝ"], ["T", "ટ"], ["D", "ડ"], ["N", "ણ"], ["L", "ળ"],
  ["t", "ત"], ["d", "દ"], ["n", "ન"], ["p", "પ"], ["f", "ફ"], ["b", "બ"], ["m", "મ"], ["y", "ય"], ["r", "ર"], ["l", "લ"],
  ["v", "વ"], ["w", "વ"], ["s", "સ"], ["h", "હ"],
];
/** Spelling, sign after a consonant, letter on its own. */
const VOWELS: [string, string, string][] = [
  ["aa", "ા", "આ"], ["ai", "ૈ", "ઐ"], ["au", "ૌ", "ઔ"], ["ee", "ી", "ઈ"], ["ii", "ી", "ઈ"], ["oo", "ૂ", "ઊ"], ["uu", "ૂ", "ઊ"],
  ["a", "", "અ"], ["i", "િ", "ઇ"], ["u", "ુ", "ઉ"], ["e", "ે", "એ"], ["o", "ો", "ઓ"],
];
/** Name endings that start a new syllable, so "rameshbhai" is રમેશ + ભાઈ. */
const ENDINGS = ["bhai", "bahen", "behen", "bhen", "ben", "kumar", "lal", "das", "ji"];

type Unit = { vowel: boolean; typed: string; sign: string; own: string };
type Style = { hard?: boolean; hardNasal?: boolean; flipFirstA?: boolean; longLastA?: boolean; longA?: boolean; longI?: boolean; open?: boolean };

function split(word: string): Unit[] {
  const units: Unit[] = [];
  let rest = word;
  while (rest) {
    const vowel = VOWELS.find(([typed]) => rest.startsWith(typed));
    const consonant = vowel ? undefined : CONSONANTS.find(([typed]) => rest.startsWith(typed));
    if (vowel) units.push({ vowel: true, typed: vowel[0], sign: vowel[1], own: vowel[2] });
    else if (consonant) units.push({ vowel: false, typed: consonant[0], sign: "", own: consonant[1] });
    rest = rest.slice((vowel ?? consonant)?.[0].length ?? 1);
  }
  return units;
}

/** Whether two consonants in a row are written joined (ક્ર) or simply side by side (મલ). */
function joined(a: string, b: string, atStart: boolean) {
  if (atStart || a === b || a === "r") return true;
  if (b === "r" || b === "y") return true;
  if (a === "s") return "t th k p n m v w".split(" ").includes(b);
  if (a.toLowerCase() === "sh") return "t T n N".split(" ").includes(b);
  return ["kt", "pt", "lp", "tv", "dv", "dw", "nn", "tth", "ddh", "cch", "kkh", "jj", "tm", "gn"].includes(a + b);
}

const HARD: Record<string, string> = { ત: "ટ", થ: "ઠ", દ: "ડ" };
const HARD_NASAL: Record<string, string> = { ન: "ણ", લ: "ળ" };

function byRules(word: string, style: Style = {}): string {
  const units = split(word);
  const vowels = units.filter((u) => u.vowel).length;
  const firstVowel = units.findIndex((u) => u.vowel);
  const lastVowel = units.findLastIndex((u) => u.vowel);
  let out = "";
  units.forEach((u, i) => {
    const prev = units[i - 1];
    const next = units[i + 1];
    if (u.vowel) {
      const afterConsonant = prev && !prev.vowel;
      if (u.typed === "a" && prev?.typed === "i") { out += "યા"; return; }
      if (!prev && u.typed === "a" && (style.longA || style.flipFirstA)) { out += "આ"; return; }
      if (!afterConsonant) { out += !next && u.typed === "i" ? "ઈ" : u.own; return; }
      if (!next && u.typed === "ai") { out += "ાઈ"; return; }
      if (!next && u.typed === "i") { out += "ી"; return; }
      if (u.typed === "a") {
        const afterPair = i > 1 && !units[i - 2].vowel && ["r", "y"].includes(prev.typed);
        // One-syllable words (dan, ram) and word endings usually have the long sound.
        const long = next ? vowels === 1 && firstVowel === 1 : !afterPair;
        const flip = next ? style.longA || (style.flipFirstA && i === firstVowel) || (style.longLastA && i === lastVowel) : style.flipFirstA && afterPair;
        out += (flip ? !long : long) ? "ા" : "";
        return;
      }
      out += style.longI && u.typed === "i" ? "ી" : u.sign;
      return;
    }
    // "n" or "m" before another consonant is the dot above: mandir → મંદિર.
    if (prev?.vowel && next && !next.vowel) {
      const dot = (u.typed === "n" && !"y r v w h n m l".split(" ").includes(next.typed)) || (u.typed === "m" && ["p", "b", "bh"].includes(next.typed));
      const inEndra = u.typed === "n" && prev.typed === "e" && next.typed === "d" && units[i + 2]?.typed === "r"; // મહેન્દ્ર
      if (inEndra) { out += `${u.own}${VIRAMA}`; return; }
      if (dot) { out += NASAL; return; }
    }
    if (prev && !prev.vowel && !out.endsWith(NASAL) && !out.endsWith(VIRAMA) && !style.open && joined(prev.typed, u.typed, i === 1)) out += VIRAMA;
    let letter = u.own;
    if (style.hard) letter = HARD[letter] ?? letter;
    if (style.hardNasal && i > 0) letter = HARD_NASAL[letter] ?? letter;
    out += letter;
  });
  return out;
}

const STYLES: Style[] = [{}, { longLastA: true }, { hard: true }, { flipFirstA: true }, { longA: true }, { hardNasal: true }, { longI: true }, { hard: true, flipFirstA: true }, { hard: true, hardNasal: true }, { open: true }];

/** Endings that Gujarati names nearly always spell one way: ધાનાણી, દિલીપ, કરણ, માયા. */
function usualEnding(typed: string, word: string) {
  if (/[^aeiou]ani$/.test(typed) && typed.length > 4) return word.replace(/ા?[નણ]ી$/, "ાણી");
  if (/ip$/.test(typed)) return word.replace(/િપ$/, "ીપ");
  if (/r[au]n$/.test(typed)) return word.replace(/ન$/, "ણ");
  if (/^[^aeiou]+aya$/.test(typed)) return word.replace(/^([^ા]+)યા$/, "$1ાયા");
  return word;
}

/** Possible spellings by dictionary and rules, best first. */
function spellings(typed: string): string[] {
  const lower = typed.toLowerCase();
  const known = WORDS.get(lower);
  if (known) return [known];
  // Capitals inside a word mean the hard letters (paTel); a capital first letter is just a name.
  const word = typed[0].toLowerCase() + (typed === typed.toUpperCase() ? lower.slice(1) : typed.slice(1).replace(/[^TDNLS]/g, (c) => c.toLowerCase()).replace(/S(?!h)/g, "s"));
  const ending = ENDINGS.find((e) => lower.endsWith(e) && lower.length > e.length + 1);
  if (ending) {
    const stem = word.slice(0, -ending.length);
    // Inside a name the "i" stays short: shantilal → શાંતિલાલ.
    const shortI = !WORDS.has(stem.toLowerCase()) && stem.endsWith("i") && !/(ji|ai)$/.test(stem);
    return spellings(stem).map((s) => (shortI ? s.replace(/ી$/, "િ") : s) + WORDS.get(ending === "behen" || ending === "bhen" ? "ben" : ending));
  }
  return [...new Set(STYLES.map((style) => usualEnding(lower, byRules(word, style))))];
}

/* ─── Finding names used before ──────────────────────────────── */

const LETTER_SOUNDS: Record<string, string> = Object.fromEntries([
  ...CONSONANTS.filter(([typed]) => typed === typed.toLowerCase() && !["zh", "x", "c", "q", "w", "gn", "ksh"].includes(typed)).map(([typed, letter]) => [letter, typed]),
  ["ટ", "t"], ["ઠ", "th"], ["ડ", "d"], ["ઢ", "dh"], ["ણ", "n"], ["ળ", "l"], ["ષ", "sh"], [NASAL, "n"],
  ["ા", "a"], ["િ", "i"], ["ી", "i"], ["ુ", "u"], ["ૂ", "u"], ["ે", "e"], ["ૈ", "i"], ["ો", "o"], ["ૌ", "u"], ["ૃ", "ru"],
  ["આ", "a"], ["અ", "a"], ["ઇ", "i"], ["ઈ", "i"], ["ઉ", "u"], ["ઊ", "u"], ["એ", "e"], ["ઐ", "i"], ["ઓ", "o"], ["ઔ", "u"],
]);

/** A rough sound of a text, the same for "Rameshbhai" and "રમેશભાઈ". */
function sound(text: string) {
  return text
    .replace(/જ્ઞ/g, "gn")
    .replace(/[઀-૿]/g, (c) => LETTER_SOUNDS[c] ?? "")
    .toLowerCase()
    .replace(/ee/g, "i").replace(/oo/g, "u").replace(/x/g, "ksh").replace(/chh/g, "ch").replace(/zh?|jh/g, "j").replace(/ph/g, "f").replace(/w/g, "v")
    .replace(/c(?!h)|q/g, "k").replace(/m(?=[pb])/g, "n").replace(/iy(?=a)/g, "i").replace(/kri/g, "kru")
    .replace(/(?<=\S)a(?=\S)/g, "").replace(/(.)\1+/g, "$1").replace(/\s+/g, " ").trim();
}
/** Also ignores "h" and "a" after the first letter, so half-typed words match. */
const looseSound = (text: string) => sound(text).replace(/(?<=\S)[ha]/g, "");

/** Earlier entries that start like the typed text, in either script. */
export function matchEarlier(text: string, earlier: string[], limit = 4): string[] {
  const typed = text.trim();
  const starts = typed.split(/\s+/).map(looseSound).filter(Boolean);
  if (!starts.length) return [];
  return earlier
    .filter((name) => {
      const words = name.split(/\s+/).map(looseSound);
      return name !== typed && starts.every((start, i) => words[i]?.startsWith(start));
    })
    .slice(0, limit);
}

/* ─── Remembering choices ────────────────────────────────────── */

const MEMORY_KEY = "sankalpdham-gu-words";
const MEMORY_SIZE = 500;

function readMemory(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(MEMORY_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

/** Offer this spelling first the next time the same word is typed on this computer. */
export function rememberWord(typed: string, chosen: string) {
  try {
    const memory = readMemory();
    delete memory[typed.toLowerCase()];
    memory[typed.toLowerCase()] = chosen;
    localStorage.setItem(MEMORY_KEY, JSON.stringify(Object.fromEntries(Object.entries(memory).slice(-MEMORY_SIZE))));
  } catch {
    // Storage is full or blocked; typing still works.
  }
}

/** Choices for one typed word, best first; the last one is the word exactly as typed. */
export function wordChoices(typed: string, earlier: string[] = []): string[] {
  const typedSound = sound(typed);
  const used = earlier.flatMap((name) => name.split(/\s+/)).filter((w) => /^[઀-૿]+$/.test(w) && sound(w) === typedSound);
  const remembered = readMemory()[typed.toLowerCase()];
  const ranked = [...(remembered && remembered !== typed ? [remembered] : []), ...(WORDS.has(typed.toLowerCase()) ? spellings(typed) : []), ...used, ...spellings(typed)];
  const choices = [...new Set(ranked)].slice(0, 6);
  // Short capitals such as UPI or LPG are normally meant to stay in English.
  return remembered === typed || (typed.length > 1 && typed === typed.toUpperCase()) ? [typed, ...choices] : [...choices, typed];
}
