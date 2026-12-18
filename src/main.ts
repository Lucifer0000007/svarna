import './style.css';
import { encode } from 'uqr';
import { cardSvg, rectify } from './card';
import { CONFIG } from './config';
import { loadCv } from './cv';
import { explain, type Lang, speak } from './explain';
import { compare } from './match';
import { sha256Hex, signRecord, verifyRecord } from './sign';
import { deleteRecord, getRecord, listRecords, type PledgeRecord, putRecord } from './store';
import { decide, type Verdict } from './verdict';

// ---------- tiny DOM helpers ----------
type Child = Node | string | null | false | undefined;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) el.append(c);
  return el;
}
const app = document.getElementById('app') as HTMLElement;
function screen(title: string, ...kids: Child[]) {
  app.replaceChildren(
    h('header', { class: 'bar' },
      location.hash && location.hash !== '#/' ? h('a', { href: '#/', class: 'back', 'aria-label': 'Home' }, '←') : h('span', { class: 'logo', 'aria-hidden': 'true' }, '◆'),
      h('h1', {}, title)),
    h('main', {}, ...kids),
  );
  window.scrollTo(0, 0);
}
/** Button label with a drawn icon. The emoji stays in the text (so the control's name is unchanged) but is not painted:
 * emoji fonts differ per phone and one of them rendered as a broken glyph. */
const lbl = (emoji: string, icon: string, text: string) => h('span', { class: 'lbl' }, h('span', { class: 'ico i-' + icon }, emoji + ' '), text);
const busy = (text: string) => h('p', { class: 'busy', role: 'status' }, h('span', { class: 'spin', 'aria-hidden': 'true' }), text);
const err = (text: string) => h('p', { class: 'err', role: 'alert' }, text);
const uid = () => 'P-' + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).slice(2, 4).toUpperCase();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('image-load-failed'));
    i.src = src;
  });
}
const toJpeg = (c: HTMLCanvasElement) => c.toDataURL('image/jpeg', 0.88);

// ---------- capture: camera with a frame guide, file upload as fallback ----------
function capture(onPhoto: (img: HTMLCanvasElement | HTMLImageElement) => void): HTMLElement {
  const box = h('div', { class: 'capture' });
  const file = h('input', { type: 'file', accept: 'image/*', class: 'file', 'aria-label': 'Choose a photo' }) as HTMLInputElement;
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    box.querySelector('.err')?.remove();
    let img: HTMLImageElement | null = null;
    // a file the browser cannot decode (HEIC from some galleries, a broken download) used to fail with no message
    try { img = await loadImage(url); } catch { box.append(err('This file could not be opened as a photo. Choose a JPG or PNG.')); } finally { URL.revokeObjectURL(url); file.value = ''; }
    if (img) onPhoto(img);
  });
  const camBtn = h('button', { class: 'btn primary', onclick: () => startCam() }, lbl('📷', 'camera', 'Use camera'));
  const upBtn = h('label', { class: 'btn ghost' }, lbl('🖼', 'image', 'Upload photo'), file);
  box.append(h('p', { class: 'hint' }, 'Put the ornament inside the box on the printed reference card, so all four corner squares are in the photo.'), h('div', { class: 'row' }, camBtn, upBtn));
  let stream: MediaStream | null = null;
  async function startCam() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch {
      box.querySelector('.err')?.remove();
      box.append(err('The camera is not available here. Upload a photo instead.'));
      return;
    }
    const video = h('video', { playsinline: true, autoplay: true, muted: true }) as HTMLVideoElement;
    video.srcObject = stream;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    const shoot = h('button', { class: 'btn primary', onclick: () => {
      const c = h('canvas') as HTMLCanvasElement;
      c.width = video.videoWidth;
      c.height = video.videoHeight;
      c.getContext('2d')?.drawImage(video, 0, 0);
      stop();
      onPhoto(c);
    } }, 'Take photo');
    box.replaceChildren(h('div', { class: 'viewfinder' }, video, h('div', { class: 'guide', 'aria-hidden': 'true' }, h('span', {}, 'card'))), h('div', { class: 'row' }, shoot, h('button', { class: 'btn ghost', onclick: () => { stop(); box.replaceWith(capture(onPhoto)); } }, 'Cancel')));
    window.addEventListener('hashchange', stop, { once: true });
  }
  return box;
}

/** No card in the photo: refuse to pledge or compare. Without the card the crop, scale and size check are guesses, and a
 * card-less re-scan scored "Same" against a carded pledge on the pre-patch live site (18 Dec; the only record left is the
 * screenshot test-data/ext/live-shots/C2.png, which is not in git). */
function noCard(photo: HTMLCanvasElement, retry: () => void): HTMLElement[] {
  return [
    h('figure', {}, photo, h('figcaption', {}, 'Your photo')),
    h('p', { class: 'bad', role: 'alert', 'data-testid': 'no-card' }, '✗ No reference card found. Put the ornament on the printed card and take the photo again so all four corner squares are in view.'),
    h('div', { class: 'row stack' }, h('button', { class: 'btn primary', onclick: retry }, 'Take the photo again'), h('a', { class: 'btn ghost', href: '#/card' }, 'Print the card')),
  ];
}

async function prepare(img: HTMLCanvasElement | HTMLImageElement) {
  const cv = await loadCv();
  return { cv, rect: rectify(cv, img) };
}

// ---------- screens ----------
function home() {
  screen('Svarna Saboot',
    h('p', { class: 'lead' }, 'Proof that the gold in the packet is the gold that was pledged.'),
    h('a', { class: 'btn primary hero', href: '#/demo' }, '▶ Try the demo', h('small', {}, 'No jewellery needed: a pledged ring and three re-scan photos are built in')),
    h('nav', { class: 'grid' },
      h('a', { class: 'tile', href: '#/pledge' }, h('b', {}, '1 · Pledge'), h('span', {}, 'Photograph, weigh, sign')),
      h('a', { class: 'tile', href: '#/rescan' }, h('b', {}, '2 · Re-scan'), h('span', {}, 'Audit or release check')),
      h('a', { class: 'tile', href: '#/records' }, h('b', {}, 'Records'), h('span', {}, 'Signed, on this phone')),
      h('a', { class: 'tile', href: '#/samples' }, h('b', {}, 'Sample vault'), h('span', {}, 'Ready-made pledged ornaments to compare')),
      h('a', { class: 'tile', href: '#/card' }, h('b', {}, 'Reference card'), h('span', {}, 'Print at 100%')),
    ),
    h('a', { class: 'about-link', href: '#/about' }, 'About and honest limits →'),
  );
}

function about() {
  screen('About',
    h('p', {}, 'RBI’s 2025 gold-loan Directions ask for an image of each ornament at pledge (para 27) and a check against it at release (para 36). Today that check is done by eye. Svarna Saboot makes it a recorded, signed comparison. It runs on the phone with no network, and every flag goes to a human appraiser.'),
    h('h2', {}, 'What it does'),
    h('ul', {},
      h('li', {}, 'Pledge: a photo on a printed reference card, the weight, a timestamp, signed with this phone’s device key.'),
      h('li', {}, 'Re-scan, three checks. Look: the new photo is matched against the pledge photo (ORB keypoints + RANSAC; the inlier count is the score). Size: the printed card gives the scale, so both photos are in millimetres and the two sizes are shown side by side. Weight: the scale reading is compared with the pledged weight.'),
      h('li', {}, 'Verdict: Same, Changed (where it differs is shown in red) or Replaced (a different piece, or a weight gap over ' + CONFIG.weightTolG + ' g). Every flag says: send to the appraiser.'),
      h('li', {}, 'Everything stays on this phone (IndexedDB). It works offline after the first visit. The web server only hosts files.')),
    h('h2', {}, 'Honest limits'),
    h('ul', { class: 'limits' },
      h('li', {}, h('b', {}, 'It does not test purity. '), 'A gold-plated replica that looks and weighs the same needs an appraiser’s tests.'),
      h('li', {}, h('b', {}, 'It does not tell two identical factory-made pieces apart. '), 'If two pieces have the same design and weight, it will call them the same.'),
      h('li', {}, h('b', {}, 'Size is shown, not judged. '), 'The verdict comes from the look and the weight. The size in millimetres is under Match details for the appraiser to read; our size reading of the same piece still varies by a few millimetres between photos, so it does not decide anything yet.'),
      h('li', {}, h('b', {}, 'The weight is typed in. '), 'Staff read the vault scale and enter the number. The app does not read the scale itself.'),
      h('li', {}, h('b', {}, 'It needs the same pose. '), 'The same bangle photographed from a different angle matched in only 1 of 50 test pairs. Lay the piece flat on the card, the same way up as at pledge.'),
      h('li', {}, h('b', {}, 'It can miss the real piece. '), 'In our test, 13 of 50 simulated re-shots of the same bangle photo were not called Same. A miss shows as Replaced or Changed, so it goes to the appraiser.'),
      h('li', {}, h('b', {}, 'The photo does not catch a change of tint. '), 'In our test a brass-coloured copy with the same shape matched on the photo. Only the weight catches that.'),
      h('li', {}, h('b', {}, 'Accuracy is measured on test images only: '), 'free-licence, catalog and AI-generated pictures placed on the card in software. No phone photo of real gold has been tested yet. The numbers are in the project README.'),
      h('li', {}, h('b', {}, 'The device key is a browser key, '), 'not a hardware Keystore. It proves the record was not edited on this phone; it does not prove who held the phone.'),
      h('li', {}, h('b', {}, 'The app never decides alone. '), 'Every result goes to a human appraiser.')),
    h('p', { class: 'small' }, 'This is the web prototype of the matching, weight and signed-record steps. The Android app in our plan (hardware Keystore, on-device models) is not built yet; the explanations here are fixed sentences, not an AI model. Build ' + __BUILD__ + '.'),
  );
}

function card() {
  const svg = cardSvg();
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  screen('Reference card',
    h('p', {}, 'Print this card at 100% (no "fit to page"). On paper the card must measure 15 cm by 10 cm, and each grid square 5 mm. Place the ornament inside the box.'),
    h('div', { class: 'cardprev' }, h('img', { src: url, alt: 'Reference card with four corner markers and a 5 mm grid' })),
    h('div', { class: 'row stack' },
      h('a', { class: 'btn primary', href: url, download: 'svarna-saboot-card.svg' }, 'Download card (SVG)'),
      h('button', { class: 'btn ghost', onclick: () => { const w = window.open(''); if (w) { w.document.write(`<title>Reference card</title><style>@page{size:A4 landscape;margin:10mm}body{margin:0}</style>${svg}`); w.document.close(); w.focus(); w.print(); } } }, 'Print')),
    h('img', { class: 'guide-img', src: './card/card-guide.png', alt: 'How to use the reference card: print at 100%, lay the ornament flat in the grid, photograph from straight above with all four corner squares in view', loading: 'lazy' }),
    h('a', { class: 'btn ghost', href: './card/svarna-saboot-card-A4.pdf', download: 'svarna-saboot-card-A4.pdf' }, 'Download A4 PDF (print at 100%)'),
  );
}

function pledge() {
  const body = h('div');
  screen('Pledge', body);
  body.append(h('p', {}, 'Step 1 of 2: photograph the ornament on the reference card.'), capture(async (img) => {
    body.replaceChildren(busy('Finding the card and preparing the photo…'));
    let rect: { canvas: HTMLCanvasElement; cardFound: boolean };
    try { rect = (await prepare(img)).rect; } catch { body.replaceChildren(err('Could not load the matcher. Check the connection once, then it works offline.')); return; }
    if (!rect.cardFound) { body.replaceChildren(...noCard(rect.canvas, pledge)); return; }
    const label = h('input', { id: 'label', value: 'Ring', required: true }) as HTMLInputElement;
    const weight = h('input', { id: 'weight', type: 'number', step: '0.01', min: '0', inputmode: 'decimal', placeholder: 'e.g. 4.12', required: true }) as HTMLInputElement;
    const save = h('button', { class: 'btn primary', type: 'submit' }, 'Sign and save record');
    const form = h('form', { class: 'form' },
      h('label', { for: 'label' }, 'Ornament'), label,
      h('label', { for: 'weight' }, 'Weight on the vault scale (g)'), weight, save);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const w = Number(weight.value);
      if (!(w > 0)) { weight.focus(); return; }
      save.disabled = true;
      form.querySelector('.err')?.remove();
      try {
        const image = toJpeg(rect.canvas);
        const cv = await loadCv();
        const m = compare(cv, rect.canvas, rect.canvas, false);
        const rec = await signRecord({ id: uid(), label: label.value.trim() || 'Ornament', weightG: Math.round(w * 1000) / 1000, sizeMm: m.sizeA, cardFound: rect.cardFound, createdAt: new Date().toISOString(), imageSha256: await sha256Hex(image) }, image);
        await putRecord(rec);
        location.hash = '#/record/' + rec.body.id;
      } catch {
        // storage full or blocked (private browsing), or the matcher failed: say so and let them try again
        save.disabled = false;
        form.append(err('The record could not be saved on this phone. Check that the browser is not in private mode and has free storage, then try again.'));
      }
    });
    body.replaceChildren(
      h('p', {}, 'Step 2 of 2: check the crop, then enter the weight.'),
      h('figure', {}, rect.canvas, h('figcaption', {}, '✓ Card found: cropped and scaled to the card.')),
      form);
  }));
}

async function records() {
  screen('Records', busy('Loading…'));
  const all = await listRecords();
  const list = h('ul', { class: 'records' });
  for (const r of all) {
    list.append(h('li', {}, h('a', { href: '#/record/' + r.body.id },
      h('img', { src: r.image, alt: '' }),
      h('span', {}, h('b', {}, r.body.label + (r.demo ? ' (demo)' : '')), h('small', {}, `${r.body.weightG} g · ${new Date(r.body.createdAt).toLocaleString()} · ${r.body.id}`)))));
  }
  screen('Records', all.length ? list : h('p', {}, 'No records yet. ', h('a', { href: '#/pledge' }, 'Pledge an ornament'), ' or ', h('a', { href: '#/demo' }, 'try the demo'), '.'));
}

async function recordView(id: string) {
  screen('Record', busy('Checking the signature…'));
  const r = await getRecord(id);
  if (!r) { screen('Record', err('No such record on this phone.')); return; }
  const check = await verifyRecord(r);
  const badge = check.ok
    ? h('p', { class: 'ok', role: 'status' }, '✓ Signature valid: this record has not been edited since it was signed.')
    : h('p', { class: 'bad', role: 'alert' }, check.why === 'other-device'
      ? '✗ Not signed by this phone’s key: the record may have been replaced. Do not rely on it; send to the appraiser.'
      : '✗ Signature invalid: this record was changed after signing (' + (check.why === 'image-changed' ? 'the photo' : 'its details') + '). Do not rely on it; send to the appraiser.');
  const qrText = JSON.stringify({ t: 'svarna-saboot/1', ...r.body, sig: r.sig, pub: r.pub });
  const qr = encode(qrText, { ecc: 'L', border: 2 });
  let d = '';
  qr.data.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x} ${y}h1v1h-1z`; }));
  const qrSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${qr.size} ${qr.size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}"/></svg>`;
  const json = new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' });
  screen('Record',
    badge,
    h('figure', {}, h('img', { src: r.image, alt: 'Pledged ornament, cropped to the reference card' })),
    h('dl', { class: 'facts' },
      h('dt', {}, 'Ornament'), h('dd', {}, r.body.label),
      h('dt', {}, 'Weight'), h('dd', {}, r.body.weightG + ' g'),
      h('dt', {}, 'Size on card'), h('dd', {}, r.body.cardFound ? `${r.body.sizeMm.w} × ${r.body.sizeMm.h} mm` : 'not measured (no card)'),
      h('dt', {}, 'Pledged'), h('dd', {}, new Date(r.body.createdAt).toLocaleString()),
      h('dt', {}, 'Record ID'), h('dd', {}, r.body.id),
      h('dt', {}, 'Photo hash'), h('dd', { class: 'mono' }, r.body.imageSha256.slice(0, 16) + '…')),
    h('div', { class: 'row' },
      h('a', { class: 'btn primary', href: '#/rescan/' + r.body.id }, 'Re-scan this piece'),
      h('a', { class: 'btn ghost', href: URL.createObjectURL(json), download: r.body.id + '.json' }, 'Export JSON')),
    h('details', {}, h('summary', {}, 'Export as QR'), h('div', { class: 'qr' }, h('img', { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrSvg), alt: 'QR code of the signed record (without the photo)' })), h('p', { class: 'small' }, 'The QR carries the signed details and the photo’s hash, not the photo.')),
    h('details', { class: 'debug' }, h('summary', {}, 'Debug panel'),
      h('p', { class: 'small' }, 'Shows what happens when someone edits a stored record (for example, changes the pledged weight).'),
      h('button', { class: 'btn danger', 'data-testid': 'tamper', onclick: async () => {
        const t: PledgeRecord = { ...r, body: { ...r.body, weightG: Math.round((r.body.weightG - 0.25) * 1000) / 1000 } };
        await putRecord(t);
        recordView(id);
      } }, 'Tamper: lower the stored weight by 0.25 g'),
      h('button', { class: 'btn ghost', onclick: async () => { await deleteRecord(id); location.hash = '#/records'; } }, 'Delete record')),
  );
}

async function rescanPick() {
  screen('Re-scan', busy('Loading…'));
  const all = await listRecords();
  screen('Re-scan',
    h('p', {}, 'Which pledged ornament are you checking?'),
    all.length
      ? h('ul', { class: 'records' }, ...all.map((r) => h('li', {}, h('a', { href: '#/rescan/' + r.body.id }, h('img', { src: r.image, alt: '' }), h('span', {}, h('b', {}, r.body.label), h('small', {}, `${r.body.weightG} g · ${r.body.id}`))))))
      : h('p', {}, 'No records yet. ', h('a', { href: '#/demo' }, 'Try the demo'), '.'));
}

async function rescan(id: string) {
  const r = await getRecord(id);
  if (!r) { screen('Re-scan', err('No such record on this phone.')); return; }
  const body = h('div');
  screen('Re-scan: ' + r.body.label, h('p', {}, 'Photograph the piece on the reference card, as at pledge.'), body);
  body.append(capture(async (img) => {
    body.replaceChildren(busy('Preparing the photo…'));
    let rect: { canvas: HTMLCanvasElement; cardFound: boolean };
    try { rect = (await prepare(img)).rect; } catch { body.replaceChildren(err('Could not load the matcher. Check the connection once, then it works offline.')); return; }
    if (!rect.cardFound) { body.replaceChildren(...noCard(rect.canvas, () => rescan(id))); return; }
    const weight = h('input', { id: 'weight', type: 'number', step: '0.01', min: '0', inputmode: 'decimal', required: true }) as HTMLInputElement;
    const form = h('form', { class: 'form' }, h('label', { for: 'weight' }, 'Weight now (g)'), weight, h('button', { class: 'btn primary', type: 'submit' }, 'Compare with the record'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const w = Number(weight.value);
      if (!(w > 0)) { weight.focus(); return; }
      runCompare(r, rect.canvas, w);
    });
    body.replaceChildren(h('figure', {}, rect.canvas, h('figcaption', {}, '✓ Card found.')), form);
  }));
}

interface Back { href: string; text: string }
async function runCompare(r: PledgeRecord, now: HTMLCanvasElement, weightNowG: number, demoNote?: string, back?: Back) {
  screen('Result', busy('Matching against the pledge record…'));
  try {
    const check = await verifyRecord(r);
    const cv = await loadCv();
    const pledged = document.createElement('canvas');
    const img = await loadImage(r.image);
    pledged.width = img.naturalWidth;
    pledged.height = img.naturalHeight;
    pledged.getContext('2d')?.drawImage(img, 0, 0);
    const m = compare(cv, pledged, now, true);
    const v = decide({ inliers: m.inliers, changedFraction: m.changedFraction, weightPledgedG: r.body.weightG, weightNowG });
    showVerdict(r, v, m, now, weightNowG, check.ok, demoNote, back);
  } catch {
    // no verdict is better than a spinner that never ends: nothing was decided, so say that and offer the way back
    screen('Result',
      err('The comparison did not finish, so there is no result. Nothing was decided. Scan the piece again; if it keeps failing, send it to the appraiser.'),
      h('div', { class: 'row' }, h('a', { class: 'btn primary', href: back ? back.href : '#/rescan/' + r.body.id }, 'Scan again'), h('a', { class: 'btn ghost', href: '#/' }, 'Home')));
  }
}

function showVerdict(r: PledgeRecord, v: Verdict, m: ReturnType<typeof compare>, now: HTMLCanvasElement, weightNowG: number, sigOk: boolean, demoNote?: string, back?: Back) {
  const names = { same: 'Same', changed: 'Changed', replaced: 'Replaced' } as const;
  const text: Record<Lang, string> = { en: explain(v, 'en', r.body.label), hi: explain(v, 'hi', r.body.label) };
  const sayBtn = (lang: Lang, label: string) => h('button', { class: 'btn ghost', 'data-testid': 'speak-' + lang, onclick: () => { if (!speak(text[lang], lang)) alert('This browser has no speech engine.'); } }, lbl('🔊', 'sound', label));
  const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toFixed(2);
  screen('Result',
    demoNote ? h('p', { class: 'demo-note' }, demoNote) : null,
    !sigOk ? h('p', { class: 'bad', role: 'alert' }, '✗ The pledge record’s signature is invalid: it was edited after signing. Treat this result as unreliable.') : null,
    h('section', { class: 'verdict v-' + v.kind, 'data-testid': 'verdict', 'data-verdict': v.kind, role: 'status' },
      h('p', { class: 'vname' }, names[v.kind]),
      h('p', { class: 'vweight', 'data-testid': 'weight-gap' }, `Weight: ${r.body.weightG.toFixed(2)} g pledged → ${weightNowG.toFixed(2)} g now (${sign(v.weightGapG)} g)`),
      v.kind === 'same' ? h('p', {}, 'The appraiser makes the final check.') : h('p', { class: 'send' }, '→ Send to the appraiser')),
    h('div', { class: 'pair' },
      h('figure', {}, h('img', { src: r.image, alt: 'Pledge photo' }), h('figcaption', {}, 'Pledged')),
      h('figure', {}, v.kind === 'changed' && m.heatmap ? m.heatmap : now, h('figcaption', {}, v.kind === 'changed' ? 'Now: differences in red' : 'Now'))),
    h('section', { class: 'explain' },
      h('p', { lang: 'en' }, text.en),
      h('p', { lang: 'hi', 'data-testid': 'hindi' }, text.hi),
      h('div', { class: 'row' }, sayBtn('en', 'Read aloud'), sayBtn('hi', 'हिंदी में सुनें'))),
    h('details', {}, h('summary', {}, 'Match details'),
      h('dl', { class: 'facts' },
        h('dt', {}, 'Matched keypoints (score)'), h('dd', {}, `${m.inliers} (same piece at ≥ ${CONFIG.sameMinInliers})`),
        h('dt', {}, 'Candidate matches'), h('dd', {}, String(m.goodMatches)),
        h('dt', {}, 'Area that differs'), h('dd', {}, m.changedFraction == null ? 'not aligned' : `${(m.changedFraction * 100).toFixed(1)} % (changed at ≥ ${CONFIG.changedMinFraction * 100} %)`),
        h('dt', {}, 'Size on card'), h('dd', {}, `${m.sizeA.w}×${m.sizeA.h}\u00a0mm → ${m.sizeB.w}×${m.sizeB.h}\u00a0mm`))),
    h('div', { class: 'row' },
      back ? h('a', { class: 'btn primary', href: back.href }, back.text) : h('a', { class: 'btn primary', href: '#/rescan/' + r.body.id }, 'Scan another photo'),
      h('a', { class: 'btn ghost', href: '#/record/' + r.body.id }, 'Open the record'), h('a', { class: 'btn ghost', href: '#/' }, 'Home')),
  );
}

// ---------- demo mode ----------
interface DemoSpec { label: string; pledgeWeightG: number; same: { file: string; weightG: number }; swapped: { file: string; weightG: number }; changed?: { file: string; weightG: number }; source: string }

async function demoRecord(spec: DemoSpec): Promise<PledgeRecord> {
  const all = await listRecords();
  const have = all.find((r) => r.demo && r.body.label === spec.label);
  if (have && (await verifyRecord(have)).ok) return have;
  const { rect } = await prepare(await loadImage('./demo/pledge.jpg'));
  const image = toJpeg(rect.canvas);
  const cv = await loadCv();
  const m = compare(cv, rect.canvas, rect.canvas, false);
  const rec = await signRecord({ id: 'DEMO-' + uid().slice(2), label: spec.label, weightG: spec.pledgeWeightG, sizeMm: m.sizeA, cardFound: rect.cardFound, createdAt: new Date().toISOString(), imageSha256: await sha256Hex(image) }, image);
  rec.demo = true;
  await putRecord(rec);
  return rec;
}

async function demo(which: '' | 'same' | 'swapped' | 'changed' = '') {
  screen('Demo', busy('Loading the built-in pledged ring…'));
  let spec: DemoSpec;
  let rec: PledgeRecord;
  try {
    spec = await (await fetch('./demo/demo.json')).json();
    rec = await demoRecord(spec);
  } catch {
    screen('Demo', err('The demo could not load. Check the connection once, then it works offline.'));
    return;
  }
  const pick = (w: 'same' | 'swapped' | 'changed') => () => { location.hash = '#/demo/' + w; };
  const run = async (which: 'same' | 'swapped' | 'changed') => {
    const s = spec[which];
    if (!s) return;
    screen('Result', busy('Preparing the re-scan photo…'));
    let rect: { canvas: HTMLCanvasElement; cardFound: boolean };
    try { rect = (await prepare(await loadImage('./demo/' + s.file))).rect; } catch { screen('Demo', err('The demo could not load. Check the connection once, then it works offline.')); return; }
    const note = which === 'same' ? 'Demo: the vault packet holds the original ring.' : which === 'swapped' ? 'Demo: an insider swapped in a different ring.' : 'Demo: part of the ring was altered.';
    runCompare(rec, rect.canvas, s.weightG, note + ` (Synthetic demo photos: ${spec.source}.)`, { href: '#/demo', text: '↺ Try another photo' });
  };
  if (which) return run(which);
  screen('Demo',
    h('p', {}, `A ring was pledged at ${spec.pledgeWeightG.toFixed(2)} g. Months later, at audit, the packet is opened and the ring re-scanned. Pick what is in the packet:`),
    h('figure', {}, h('img', { src: rec.image, alt: 'The pledged ring, cropped to the reference card' }), h('figcaption', {}, 'Pledged record (signed on this phone)')),
    h('div', { class: 'choices' },
      h('button', { class: 'btn primary', 'data-testid': 'demo-same', onclick: pick('same') }, '✓ The same ring', h('small', {}, `${spec.same.weightG.toFixed(2)} g on the scale`)),
      h('button', { class: 'btn primary alt', 'data-testid': 'demo-swapped', onclick: pick('swapped') }, '⇄ A swapped ring', h('small', {}, `${spec.swapped.weightG.toFixed(2)} g on the scale`)),
      spec.changed ? h('button', { class: 'btn ghost', 'data-testid': 'demo-changed', onclick: pick('changed') }, '✎ The ring, altered', h('small', {}, `${spec.changed.weightG.toFixed(2)} g on the scale`)) : null),
    h('p', { class: 'small' }, 'Demo photos are synthetic: ' + spec.source + '.'),
    h('a', { class: 'about-link', href: '#/samples' }, 'Sample vault: more pledged ornaments to compare →'),
  );
}

// ---------- sample vault ----------
// Ready-made pledged ornaments (public/samples, built by scripts/make-samples.py) so the compare can be shown without
// jewellery or a printed card. Pledges go through the same signRecord path as a real pledge; the photos are in the
// gallery and each has a Download link, so they can also be uploaded by hand on #/rescan.
interface SampleRescan { label: string; file: string; weightG: number; expected: string; credit?: string }
interface SampleOrnament { code: string; name: string; kind: string; weightG: number; pledge: string; credit: string; source?: string; rescans: SampleRescan[] }
const sampleId = (code: string) => 'SAMPLE-' + code;
const sampleLabel = (o: SampleOrnament) => `${o.code} · ${o.name}`;
const samplePhoto = (f: string) => './samples/' + f;
const sampleFileName = (code: string, label: string) => code + '_' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.jpg';
const wtText = (g: number) => g.toFixed(2) + ' g (example weight)';
async function loadSamples(): Promise<SampleOrnament[]> { return (await fetch('./samples/samples.json')).json(); }

async function pledgeSample(o: SampleOrnament) {
  const { rect } = await prepare(await loadImage(samplePhoto(o.pledge)));
  if (!rect.cardFound) throw new Error('no-card');
  const image = toJpeg(rect.canvas);
  const m = compare(await loadCv(), rect.canvas, rect.canvas, false);
  const rec = await signRecord({ id: sampleId(o.code), label: sampleLabel(o), weightG: o.weightG, sizeMm: m.sizeA, cardFound: true, createdAt: new Date().toISOString(), imageSha256: await sha256Hex(image) }, image);
  rec.demo = true;
  await putRecord(rec);
}

const creditLine = (credit: string, source?: string) => h('small', { class: 'credit' }, credit, source ? ' · ' : null, source ? h('a', { href: source, target: '_blank', rel: 'noopener' }, 'source') : null);

async function samplesHome(force = false) {
  screen('Sample vault', busy('Loading…'));
  let list: SampleOrnament[];
  try { list = await loadSamples(); } catch { screen('Sample vault', err('The samples could not load. Check the connection once, then they work offline.')); return; }
  const have = new Set<string>();
  for (const r of await listRecords()) if (r.body.id.startsWith('SAMPLE-') && (await verifyRecord(r)).ok) have.add(r.body.id);
  const todo = list.filter((o) => force || !have.has(sampleId(o.code)));
  const status = h('p', { class: 'busy', role: 'status', 'data-testid': 'vault-status' });
  const btn = h('button', { class: todo.length && !force ? 'btn primary' : 'btn ghost', 'data-testid': 'load-vault', onclick: async () => {
    btn.disabled = true;
    try {
      let n = 0;
      for (const o of todo) { status.textContent = `Pledging ${o.code} · ${o.name} (${++n} of ${todo.length})…`; await pledgeSample(o); }
    } catch { screen('Sample vault', err('The sample vault could not be loaded. Check that the browser is not in private mode and has free storage, then try again.'), h('a', { class: 'btn primary', href: '#/samples' }, 'Try again')); return; }
    samplesHome();
  } }, force ? 'Reload samples' : todo.length === list.length ? 'Load sample vault' : `Load sample vault (${todo.length} missing)`);
  const all = todo.length === 0;
  screen('Sample vault',
    h('p', {}, 'Ready-made pledged ornaments. Load them into Records (signed with this phone’s key, like a real pledge), open an ornament, then tap a re-scan photo to run the real comparison. Every photo can also be downloaded and uploaded by hand under Re-scan.'),
    all ? h('p', { class: 'ok', role: 'status', 'data-testid': 'vault-loaded' }, `✓ ${list.length} sample ornaments are in Records.`) : null,
    h('div', { class: 'row' }, all ? h('button', { class: 'btn ghost', 'data-testid': 'reload-vault', onclick: () => samplesHome(true) }, 'Reload samples') : btn),
    status,
    h('ul', { class: 'records' }, ...list.map((o) => h('li', {}, h('a', { href: '#/samples/' + o.code, 'data-testid': 'sample-' + o.code },
      h('img', { src: samplePhoto(o.pledge), alt: '', width: 72, height: 60 }),
      h('span', {}, h('b', {}, `${o.code} · ${o.name}`), h('small', {}, wtText(o.weightG)), creditLine(o.credit)))))),
    h('div', { class: 'row' }, h('a', { class: 'btn ghost', href: '#/samples/gallery' }, 'Gallery of all photos'), h('a', { class: 'btn ghost', href: '#/records' }, 'Records')),
  );
  if (force) { btn.click(); }
}

function photoTile(code: string, label: string, file: string, weightG: number | null, href?: string, credit?: string, testid?: string) {
  const pic = h('img', { src: samplePhoto(file), alt: `${code} ${label}`, loading: 'eager' });
  const cap = h('figcaption', {}, h('b', {}, label), weightG == null ? null : h('small', {}, wtText(weightG)), credit ? creditLine(credit) : null);
  return h('figure', { class: 'thumb' },
    href ? h('a', { href, 'data-testid': testid }, pic, cap) : h('div', {}, pic, cap),
    h('a', { class: 'small', href: samplePhoto(file), download: sampleFileName(code, label) }, 'Download'));
}

async function sampleOrnament(code: string) {
  screen('Sample vault', busy('Loading…'));
  let list: SampleOrnament[];
  try { list = await loadSamples(); } catch { screen('Sample vault', err('The samples could not load. Check the connection once, then they work offline.')); return; }
  const o = list.find((x) => x.code === code);
  if (!o) { screen('Sample vault', err('No such sample ornament.'), h('a', { class: 'btn primary', href: '#/samples' }, 'Sample vault')); return; }
  const rec = await getRecord(sampleId(code));
  screen(sampleLabel(o),
    rec ? h('p', { class: 'ok', role: 'status' }, `✓ Pledged at ${wtText(o.weightG)}. Tap a re-scan photo to compare it with the pledge.`)
      : h('p', { class: 'bad', role: 'alert' }, 'This ornament is not pledged yet. ', h('a', { href: '#/samples' }, 'Load the sample vault'), ' first.'),
    h('div', { class: 'thumbs' },
      photoTile(code, 'Pledge photo', o.pledge, o.weightG),
      ...o.rescans.map((r, i) => photoTile(code, r.label, r.file, r.weightG, `#/samples/${o.code}/${i}`, r.credit, 'rescan-' + i))),
    h('p', { class: 'small' }, o.credit, o.source ? ' · ' : null, o.source ? h('a', { href: o.source, target: '_blank', rel: 'noopener' }, 'source') : null, '. Weights are examples chosen for the demo, not real scale readings.'),
    h('div', { class: 'row' }, rec ? h('a', { class: 'btn ghost', href: '#/record/' + rec.body.id }, 'Open the record') : null, h('a', { class: 'btn ghost', href: '#/samples' }, 'All sample ornaments')),
  );
}

async function sampleRun(code: string, i: number) {
  screen('Result', busy('Preparing the re-scan photo…'));
  const back = { href: '#/samples/' + code, text: 'Back to ' + code };
  let o: SampleOrnament | undefined;
  try { o = (await loadSamples()).find((x) => x.code === code); } catch { /* handled below */ }
  const r = o?.rescans[i];
  if (!o || !r) { screen('Sample vault', err('No such sample photo.'), h('a', { class: 'btn primary', href: '#/samples' }, 'Sample vault')); return; }
  const rec = await getRecord(sampleId(code));
  if (!rec) { screen('Sample vault', err('This ornament is not pledged yet. Load the sample vault first.'), h('a', { class: 'btn primary', href: '#/samples' }, 'Sample vault')); return; }
  let rect: { canvas: HTMLCanvasElement; cardFound: boolean };
  try { rect = (await prepare(await loadImage(samplePhoto(r.file)))).rect; } catch { screen('Sample vault', err('The photo could not load. Check the connection once, then it works offline.'), h('a', { class: 'btn primary', href: back.href }, back.text)); return; }
  if (!rect.cardFound) { screen('Result', ...noCard(rect.canvas, () => { location.hash = back.href; }), h('a', { class: 'btn ghost', href: back.href }, back.text)); return; }
  runCompare(rec, rect.canvas, r.weightG, `Sample vault: ${sampleLabel(o)}, “${r.label}” at ${wtText(r.weightG)}. ${r.credit ?? o.credit}.`, back);
}

async function sampleGallery() {
  screen('Gallery', busy('Loading…'));
  let list: SampleOrnament[];
  try { list = await loadSamples(); } catch { screen('Gallery', err('The samples could not load. Check the connection once, then they work offline.')); return; }
  screen('Gallery',
    h('p', {}, 'Every sample photo, for showing or downloading. Each ornament has one pledge photo and the re-scan photos used above.'),
    ...list.flatMap((o) => [
      h('h2', {}, sampleLabel(o)),
      h('p', { class: 'small' }, o.credit),
      h('div', { class: 'thumbs', 'data-testid': 'gallery-' + o.code },
        photoTile(o.code, 'Pledge photo', o.pledge, o.weightG),
        ...o.rescans.map((r) => photoTile(o.code, r.label, r.file, r.weightG, undefined, r.credit))),
    ]),
    h('a', { class: 'btn primary', href: '#/samples' }, 'Sample vault'),
  );
}

// ---------- router ----------
function route() {
  const [, a = '', b = '', c = ''] = (location.hash || '#/').split('/');
  if (a === 'samples') return b === 'gallery' ? sampleGallery() : b && c ? sampleRun(decodeURIComponent(b), Number(c)) : b ? sampleOrnament(decodeURIComponent(b)) : samplesHome();
  if (a === 'demo') return demo(b as '' | 'same' | 'swapped' | 'changed');
  if (a === 'pledge') return pledge();
  if (a === 'records') return records();
  if (a === 'record' && b) return recordView(decodeURIComponent(b));
  if (a === 'rescan' && b) return rescan(decodeURIComponent(b));
  if (a === 'rescan') return rescanPick();
  if (a === 'card') return card();
  if (a === 'about') return about();
  return home();
}
window.addEventListener('hashchange', route);
route();
// warm the matcher in the background once the home screen is up, so the demo's first match is not a cold start
setTimeout(() => { loadCv().catch(() => {}); }, 1500);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// test hooks for the M3 evaluation and e2e (harmless in production: same functions the app already uses)
Object.assign(globalThis, { __svarna: { loadCv, rectify, compare, decide, CONFIG } });
