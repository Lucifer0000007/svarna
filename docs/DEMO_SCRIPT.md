# 60-second demo

Open the local build of this branch on a phone. The public site (https://svarna-saboot.vercel.app) was, going by the
repo history, deployed before the 18 Dec changes; use it only after it has been deployed again. To tell which build a phone has: a photo without the card must be
refused at Pledge, and Match details must say "same piece at ≥ 40".

| time | do | say |
|---|---|---|
| 0:00 | Home screen | "Banks keep pledged gold in sealed packets. Insiders sometimes swap a piece for a replica. RBI now requires a photo at pledge and a check at release, but today that check is by eye." |
| 0:10 | Tap **Try the demo** | "This ring was pledged at 4.12 grams. The record is signed with this phone's key and stays on the phone." |
| 0:18 | Tap **The same ring** | "At audit we re-photograph it on the same printed card. Same: the photo matches and the weight is within 0.02 grams." |
| 0:28 | **Try another photo** → **A swapped ring** | "Now an insider swapped in a different ring. Replaced: the photo does not match, and it is 0.25 grams lighter." |
| 0:38 | Tap **हिंदी में सुनें** | "The verdict is explained in Hindi and English, aloud, for branch staff." |
| 0:45 | **Try another photo** → **The ring, altered** | "If a stone or a section is changed, it says Changed and shows where, in red." |
| 0:52 | ← Home → **About and honest limits** | "Every flag goes to the appraiser; the app never decides alone. It does not test purity, and our accuracy so far is on synthetic photos only." |

Before presenting, on the actual phone (not verifiable from the dev laptop):
1. Open the link once on Wi-Fi and reload once (a phone that saw an older build keeps it cached until the reload). Run
   the demo once so the 13 MB matcher is cached. Then turn on airplane mode and reopen it: the home screen must load
   and the demo must reach a verdict.
2. Run the demo once and tap हिंदी में सुनें: if the phone has no Hindi voice, install one (Android: Settings → Google TTS → Hindi).
3. Print the reference card at 100 % and try one real pledge + re-scan with any ring. This has never been done: every
   result so far comes from uploaded test images. If it does not give Same for the same ring twice in a row, demo with
   the built-in demo and the files in demo-pictures/, and say that the camera path is not ready.
4. Use good, even light. In a dim room the change check flags everything.
