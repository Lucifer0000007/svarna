#!/usr/bin/env python3
"""Builds public/samples/ (images + samples.json) for the in-app Sample vault.

Only publishable images: our own AI-generated bangle set (demo-pictures/1_carved_bangle, 3_no_card) and free-licence
Wikimedia Commons pieces (test-data/synthetic, credits from test-data/source/manifest.json). Never test-data/ext or
demo-pictures/2_plain_bangle (copyrighted catalog photos).

  python scripts/make-samples.py            # writes every candidate re-scan, expected = null
  node scripts/samples-probe.mjs            # runs each one through the app -> .tmp/samples-verdicts.json
  python scripts/make-samples.py --final    # keeps the cases the app answers as labelled, fills in expected, drops unused images

Thresholds are never tuned: a case whose verdict differs from its label is relabelled or dropped.
"""
import json, os, shutil, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'samples')
VERD = os.path.join(ROOT, '.tmp', 'samples-verdicts.json')
MAXW = int(os.environ.get('MAXW', '1200'))
FINAL = '--final' in sys.argv
man = {m['file'].split('.')[0]: m for m in json.load(open(os.path.join(ROOT, 'test-data/source/manifest.json')))}

AI_CREDIT = 'AI-generated illustrative image (Gemini)'

def encode(src, dst):
    im = Image.open(src).convert('RGB')
    if im.width > MAXW:
        im = im.resize((MAXW, round(im.height * MAXW / im.width)), Image.LANCZOS)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im.save(dst, 'JPEG', quality=80, optimize=True)

def commons_credit(key):
    m = man[key]
    return f"Photo: {m['author']}, Wikimedia Commons, {m['license']}; placed on a reference card and re-shot in software"

# (code, name, kind, weightG, source piece key, partner piece key)
COMMONS = [
    ('B-02', 'Gold ring with red stone', 'ring', 3.46, 'piece01_pairA', 'piece02_pairA'),
    ('C-03', 'Ruby ring, 22 k gold', 'ring', 4.85, 'piece02_pairA', 'piece01_pairA'),
    ('D-04', 'Jhumka, star top', 'earring', 6.30, 'piece03_pairB', 'piece04_pairB'),
    ('E-05', 'Jhumka, red bead fringe', 'earring', 7.15, 'piece04_pairB', 'piece03_pairB'),
    ('F-06', 'Plain domed gold band', 'ring', 5.20, 'piece07_pairD', 'piece08_pairD'),
    ('G-07', 'Gold band, carat mark', 'ring', 4.60, 'piece08_pairD', 'piece07_pairD'),
    ('H-08', 'Black opal ring with diamond', 'ring', 4.12, 'piece09_pairE', 'piece10_pairE'),
    ('I-09', 'Opal ring', 'ring', 3.95, 'piece10_pairE', 'piece09_pairE'),
    ('J-10', 'Chandbali earrings', 'earring', 9.40, 'piece11', None),
    ('K-11', 'Chain with locket', 'pendant', 11.30, 'piece14', None),
]

def build():
    sdir = os.path.join(ROOT, 'test-data', 'synthetic')
    ddir = os.path.join(ROOT, 'demo-pictures')
    for sub in ('commons',):
        os.makedirs(os.path.join(OUT, sub), exist_ok=True)
    def gem(src, name):
        encode(os.path.join(ddir, src), os.path.join(OUT, 'gemini', name))
        return 'gemini/' + name
    def com(key, kind):
        stem = key.split('_')[0]
        name = f'commons/{stem}_{kind}.jpg'
        suffix = key.split('_')[0] + '_' + key.split('_', 1)[1] if '_' in key else key
        encode(os.path.join(sdir, f'{key}_{kind}.jpg'), os.path.join(OUT, name))
        return name
    orn = []
    w = 12.40
    orn.append({
        'code': 'A-01', 'name': 'Carved bangle', 'kind': 'bangle', 'weightG': w,
        'pledge': gem('1_carved_bangle/1a_pledge.jpg', '1a_pledge.jpg'), 'credit': AI_CREDIT,
        'rescans': [
            {'label': 'Same photo', 'file': gem('1_carved_bangle/1b_rescan_same_piece.jpg', '1b_same_piece.jpg'), 'weightG': 12.40, 'want': 'same'},
            {'label': 'Same photo, +0.01 g', 'file': 'gemini/1b_same_piece.jpg', 'weightG': 12.41, 'want': 'same'},
            {'label': 'Same photo, 0.30 g lighter', 'file': 'gemini/1b_same_piece.jpg', 'weightG': 12.10, 'want': 'replaced'},
            {'label': 'Lookalike bangle', 'file': gem('1_carved_bangle/1c_rescan_twin_bangle.jpg', '1c_lookalike_bangle.jpg'), 'weightG': 12.40, 'want': 'replaced'},
            {'label': 'Brass copy, 1.20 g lighter', 'file': gem('1_carved_bangle/1d_rescan_brass_copy.jpg', '1d_brass_copy.jpg'), 'weightG': 11.20, 'want': 'replaced'},
            {'label': 'Altered', 'file': gem('1_carved_bangle/1e_rescan_altered.jpg', '1e_altered.jpg'), 'weightG': 12.40, 'want': 'changed'},
            {'label': 'Photo without card', 'file': gem('3_no_card/3a_photo_without_card.jpg', '3a_no_card.jpg'), 'weightG': 12.40, 'want': 'refused'},
        ]})
    for code, name, kind, wt, key, partner in COMMONS:
        stem = key.split('_')[0]
        cred = commons_credit(key)
        r = []
        for n in (1, 2, 3):
            r.append({'label': f'Same piece, re-shot {n}', 'file': com(key, f're{n}'), 'weightG': wt, 'want': 'same'})
        r.append({'label': 'Same re-shot 1, 0.30 g lighter', 'file': f'commons/{stem}_re1.jpg', 'weightG': round(wt - 0.30, 2), 'want': 'replaced'})
        if partner:
            pstem = partner.split('_')[0]
            pc = commons_credit(partner)
            r.append({'label': 'Lookalike piece, pledge photo', 'file': com(partner, 'pledge'), 'weightG': wt, 'want': 'replaced', 'credit': pc})
            r.append({'label': 'Lookalike piece, re-shot', 'file': com(partner, 're1'), 'weightG': wt, 'want': 'replaced', 'credit': pc})
        r.append({'label': 'Altered', 'file': com(key, 'altered'), 'weightG': wt, 'want': 'changed'})
        m = man[key]
        orn.append({'code': code, 'name': name, 'kind': kind, 'weightG': wt, 'pledge': com(key, 'pledge'), 'credit': cred,
                    'source': m['commons'], 'licenseUrl': m['license_url'], 'rescans': r})
    return orn

def final(orn):
    v = json.load(open(VERD))  # {"A-01/0": "same", ...}
    keep_files = set()
    for o in orn:
        keep = []
        same_seen = 0
        for i, r in enumerate(o['rescans']):
            got = v.get(f"{o['code']}/{i}")
            if got is None:
                continue
            if o['code'] != 'A-01':
                # re-shots: keep at most two that really are Same; others carry the verdict the app gave, labelled as such
                if r['want'] == 'same':
                    if got != 'same':
                        continue
                    same_seen += 1
                    if same_seen > 2:
                        continue
                elif got != r['want']:
                    continue
            elif got != r['want']:
                print('A-01 mismatch', i, r['label'], 'wanted', r['want'], 'got', got)
                continue
            keep.append({'label': r['label'], 'file': r['file'], 'weightG': r['weightG'], **({'credit': r['credit']} if 'credit' in r else {}), 'expected': got})
        o['rescans'] = keep
        keep_files.add(o['pledge'])
        keep_files.update(r['file'] for r in keep)
    for root, _, fs in os.walk(OUT):
        for f in fs:
            p = os.path.relpath(os.path.join(root, f), OUT).replace('\\', '/')
            if f.endswith('.jpg') and p not in keep_files:
                os.remove(os.path.join(root, f))
    return orn

if __name__ == '__main__':
    if os.path.isdir(OUT) and not FINAL:
        shutil.rmtree(OUT)
    orn = build()
    if FINAL:
        orn = final(orn)
    else:
        for o in orn:
            for r in o['rescans']:
                r['expected'] = None
    for o in orn:
        for r in o['rescans']:
            r.pop('want', None)
    json.dump(orn, open(os.path.join(OUT, 'samples.json'), 'w'), indent=1)
    tot = sum(os.path.getsize(os.path.join(a, f)) for a, _, fs in os.walk(OUT) for f in fs)
    print('samples:', len(orn), 'ornaments;', round(tot / 1e6, 2), 'MB')
