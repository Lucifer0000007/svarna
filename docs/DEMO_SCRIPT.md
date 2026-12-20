# 60-second demo

Live site: https://svarna-saboot.vercel.app (or a local build: `npm run build && npx vite preview --port 4174`).
No jewellery and no printed card are needed: the Sample vault holds ready-made pledged ornaments and their re-scan photos.

## The script (Sample vault, ornament A-01)

| time | do | say |
|---|---|---|
| 0:00 | Home screen | "Banks keep pledged gold in sealed packets. A seal proves the bag is shut, not that the gold inside is the gold that was pledged. RBI now asks for a photo at pledge and a check at release, and today that check is by eye." |
| 0:10 | Tap **Sample vault**, then **Load sample vault** (once), then open **A-01 · Carved bangle** | "This bangle was pledged at 12.40 g. The record is signed with this phone's key and stays on the phone." |
| 0:18 | Tap **Same photo** | "At audit we re-scan it on the same printed card. Same: the photo matches and the weight is within 0.02 g. The appraiser still makes the final check." |
| 0:28 | Back to A-01, tap **Lookalike bangle** | "Now a lookalike of the same design is in the packet. Replaced: the photo does not match. It goes to the appraiser." |
| 0:38 | Tap **हिंदी में सुनें** | "The verdict is explained in Hindi or English, aloud, for branch staff." |
| 0:45 | Back to A-01, tap **Altered** | "If part of the piece was changed, it says Changed and shows where, in red." |
| 0:52 | Home, then **About and honest limits** | "Every flag goes to the appraiser; the app never decides alone. It does not test purity, and our accuracy so far is on test images only." |

Optional weight beat, same ornament: tap **Same photo, 0.30 g lighter**. The photo matches but the piece is 0.30 g
lighter, so the verdict is Replaced. This is the catch that works on a same-shape copy.

## Offline proof

Open the site once on Wi-Fi, run one comparison so the 13 MB matcher is cached, then switch on **airplane mode** and
reopen it. The home screen loads and the comparison still reaches a verdict.

## Fallback: Try the demo

If the Sample vault does not load, tap **Try the demo** on the home screen. It pledges a built-in ring (4.12 g) and
offers **The same ring**, **A swapped ring** (0.25 g lighter) and **The ring, altered**. Same pipeline, three photos.

## Before presenting, on the actual phone

1. Open the link once on Wi-Fi and reload once (a phone that saw an older build keeps it cached until the reload).
2. Run one comparison and tap **हिंदी में सुनें**. If the phone has no Hindi voice, install one (Android: Settings,
   Google text-to-speech, Hindi).
3. Switch on airplane mode and reopen the site, as above.
4. Live capture on a printed card (`#/card`, print at 100 %) has been tested only with uploaded test images, not with a
   phone camera. If a judge asks, say so, and show the Sample vault.

## What not to claim

- It does not test purity and does not tell two identical factory-made pieces apart.
- The photos are test images placed on a card in software, not real gold; A-01 is AI-generated (Gemini).
- Sample weights are examples, not scale readings.
