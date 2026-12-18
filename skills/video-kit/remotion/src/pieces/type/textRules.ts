// On-screen text rules from video.json `text` (set by the director from the user's taste file).
//   text.noPeriods: drop sentence periods from on-screen text. Decimals (4.5) and addresses (asterconsult.app) stay,
//   because only a period that ends a word is removed. Default false.
import { getInputProps } from "remotion";

export type TextRules = { noPeriods?: boolean };

export function useTextRules(): TextRules {
  try {
    const p = getInputProps() as { text?: TextRules };
    return p?.text ?? {};
  } catch {
    return {};
  }
}

/** One word: "stands." -> "stands" (also "said.\u201d" -> "said\u201d"); "4.5" and "a.app" are untouched. */
export const stripWordPeriod = (w: string) => w.replace(/\.+(?=["'\u201d\u2019)]*$)/, "").replace(/\u2026$/, "");

/** A line or sentence: every word-final period goes, so "Hi. There." -> "Hi There". */
export const stripPeriods = (s: string) => s.split(/(\s+)/).map((t) => (/\s/.test(t) ? t : stripWordPeriod(t))).join("");

export const applyRules = (s: string, r: TextRules) => (r.noPeriods ? stripPeriods(s) : s);
