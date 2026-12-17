// Plain-language explanation of a verdict in English and Hindi, from fixed templates (no AI model), read aloud with
// the browser's speech engine. The weight gap is always stated, and every message ends by sending the piece to the appraiser.
import type { Verdict } from './verdict';

export type Lang = 'en' | 'hi';

const g = (n: number) => `${Math.abs(n).toFixed(2)}`;

export function explain(v: Verdict, lang: Lang, label: string): string {
  const gap = v.weightGapG;
  if (lang === 'hi') {
    const w = v.weightOk
      ? `वज़न मेल खाता है (अंतर ${g(gap)} ग्राम, सीमा के अंदर)।`
      : `वज़न में ${g(gap)} ग्राम का अंतर है (अब ${gap < 0 ? 'कम' : 'ज़्यादा'})।`;
    if (v.kind === 'same') return `${label}: यह वही गहना लगता है जो गिरवी रखा गया था। ${w} अंतिम जाँच मूल्यांकनकर्ता करेंगे।`;
    if (v.kind === 'changed') return `${label}: गहना वही लगता है, पर कुछ हिस्सा बदला हुआ दिखता है (लाल रंग में)। ${w} इसे मूल्यांकनकर्ता के पास भेजें।`;
    const p = v.reasons.includes('different-piece') ? 'यह फ़ोटो गिरवी वाले गहने से मेल नहीं खाती। ' : '';
    return `${label}: गहना बदला गया हो सकता है। ${p}${w} इसे मूल्यांकनकर्ता के पास भेजें। ऐप अकेले फ़ैसला नहीं करता।`;
  }
  const w = v.weightOk
    ? `The weight matches (gap ${g(gap)} g, within tolerance).`
    : `The weight is off by ${g(gap)} g (${gap < 0 ? 'lighter' : 'heavier'} now).`;
  if (v.kind === 'same') return `${label}: this looks like the same piece that was pledged. ${w} The appraiser makes the final check.`;
  if (v.kind === 'changed') return `${label}: this looks like the pledged piece, but part of it looks different (shown in red). ${w} Send it to the appraiser.`;
  const p = v.reasons.includes('different-piece') ? 'The photo does not match the pledged piece. ' : '';
  return `${label}: this piece may have been replaced. ${p}${w} Send it to the appraiser. The app never decides alone.`;
}

/** Speak with the best voice the phone has for the language; resolves false when no speech engine exists. */
export function speak(text: string, lang: Lang): boolean {
  const s = globalThis.speechSynthesis;
  if (!s) return false;
  s.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
  const voice = s.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang === 'hi' ? 'hi' : 'en-in'));
  if (voice) u.voice = voice;
  u.rate = 0.95;
  s.speak(u);
  return true;
}
