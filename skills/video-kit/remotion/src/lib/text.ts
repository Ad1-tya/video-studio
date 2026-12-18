// On-screen text rules from video.json `text` (the director sets them from the user's taste file).
//   text.noPeriods: drop sentence periods. Only a period that ends a word goes, so decimals (4.5) and addresses
//   (preamb.com) stay; a period before a closing quote or bracket also goes ("said.”" -> "said”").
// One helper for every piece: Words, BigStatement, NumberRoll, EndCard, KaraokeCaptions, the talking-head scenes.
import { createContext, useContext } from "react";
import { getInputProps } from "remotion";

export type TextRules = { noPeriods?: boolean };

/** Provided by Video.tsx from video.json `text`. */
export const TextRulesCtx = createContext<TextRules | null>(null);

/** One word: "stands." -> "stands", "said.”" -> "said”"; "4.5" and "a.app" are untouched. */
export const stripWordPeriod = (w: string) => w.replace(/\.+(?=["'\u201d\u2019)]*$)/, "").replace(/\u2026$/, "");

/** A line: every word-final period goes, so "Hi. There." -> "Hi There". Whitespace is kept as is. */
export const stripPeriods = (s: string) => s.split(/(\s+)/).map((t) => (/\s/.test(t) ? t : stripWordPeriod(t))).join("");

export const applyRules = (s: string | undefined, r: TextRules) => (!s ? s ?? "" : r.noPeriods ? stripPeriods(s) : s);

/** The rules in force: from the composition (context), else from the input props. */
export function useTextRules(): TextRules {
  const c = useContext(TextRulesCtx);
  if (c) return c;
  try {
    return (getInputProps() as { text?: TextRules })?.text ?? {};
  } catch {
    return {};
  }
}

/** A cleaner bound to the current rules: const clean = useText(); clean("Hello.") */
export const useText = () => {
  const r = useTextRules();
  return (s?: string) => applyRules(s, r);
};
