// OpenCV.js (13 MB, WASM inlined) is not bundled: it is copied to public/vendor/ and loaded lazily with a <script> tag,
// the first time a photo is matched, so the home screen opens fast.
import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('public/vendor', { recursive: true });
copyFileSync('node_modules/@techstark/opencv-js/dist/opencv.js', 'public/vendor/opencv.js');
console.log('copied opencv.js to public/vendor/');
