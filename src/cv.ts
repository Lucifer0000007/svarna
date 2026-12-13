// Lazy OpenCV.js loader. The 13 MB file is fetched once (then cached by the service worker) the first time a photo is
// matched. OpenCV's ready promise resolves to the module itself, which is a thenable, so `then` is removed before the
// module is handed on (awaiting a thenable that resolves to itself never settles).
// biome-ignore lint: OpenCV.js ships loose typings; the module is used through this one alias
export type CV = any;

let loading: Promise<CV> | null = null;

function settle(m: CV, res: (cv: CV) => void) {
  if (m && typeof m.then === 'function') delete m.then;
  res(m);
}

export function loadCv(src = './vendor/opencv.js'): Promise<CV> {
  if (loading) return loading;
  loading = new Promise<CV>((res, rej) => {
    const g = globalThis as unknown as { cv?: CV };
    const ready = () => {
      const m = g.cv;
      if (!m) return rej(new Error('opencv-missing'));
      if (m instanceof Promise) m.then((x: CV) => settle(x, res), rej);
      else if (m.Mat) settle(m, res);
      else m.onRuntimeInitialized = () => settle(m, res);
    };
    if (g.cv) return ready();
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = ready;
    s.onerror = () => {
      loading = null;
      rej(new Error('opencv-load-failed'));
    };
    document.head.appendChild(s);
  });
  return loading;
}
