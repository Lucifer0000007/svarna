// The verdict rule, kept pure so it can be tested without a camera. The app never decides alone: every verdict other
// than "same" says "send to appraiser", and "same" still names the appraiser as the final check.
import { CONFIG } from './config';

export type VerdictKind = 'same' | 'changed' | 'replaced';

export interface VerdictInput {
  inliers: number;
  changedFraction: number | null;
  weightPledgedG: number;
  weightNowG: number;
}

export interface Verdict {
  kind: VerdictKind;
  /** Re-scan minus pledge, grams (negative: lighter now). */
  weightGapG: number;
  weightOk: boolean;
  /** Why, as codes the explanation templates turn into words. */
  reasons: ('different-piece' | 'weight-gap' | 'area-changed' | 'match')[];
}

export function decide(v: VerdictInput, cfg = CONFIG): Verdict {
  const weightGapG = Math.round((v.weightNowG - v.weightPledgedG) * 1000) / 1000;
  const weightOk = Math.abs(weightGapG) <= cfg.weightTolG + 1e-9;
  const samePiece = v.inliers >= cfg.sameMinInliers;
  const reasons: Verdict['reasons'] = [];
  if (!samePiece) reasons.push('different-piece');
  if (!weightOk) reasons.push('weight-gap');
  if (reasons.length) return { kind: 'replaced', weightGapG, weightOk, reasons };
  if ((v.changedFraction ?? 0) >= cfg.changedMinFraction) return { kind: 'changed', weightGapG, weightOk, reasons: ['area-changed'] };
  return { kind: 'same', weightGapG, weightOk, reasons: ['match'] };
}
