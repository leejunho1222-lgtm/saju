// 오늘운세 서비스 워커: 앱 파일과 만세력 라이브러리를 저장해 오프라인에서도 열리게 합니다.
// 앱을 고친 뒤 배포할 때는 VERSION 숫자를 올려야 사용자 기기의 캐시가 새 버전으로 바뀝니다.
const VERSION = 'v12';
const APP = 'unse-app-' + VERSION;
const RUNTIME = 'unse-runtime-' + VERSION;
const LIB = 'https://cdn.jsdelivr.net/npm/lunar-javascript@1.7.3/lunar.js';
// 꼭 있어야 하는 파일: 하나라도 못 받으면 설치를 다시 시도합니다.
const CORE = ['./', './index.html', LIB];
// 있으면 좋은 파일: 빠져 있어도 앱은 동작합니다.
const EXTRA = ['./manifest.webmanifest', './icon-192.png', './icon-512.png', './maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(async c => {
    await c.addAll(CORE);
    await Promise.all(EXTRA.map(u => c.add(u).catch(() => {})));
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== APP && k !== RUNTIME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 페이지: 네트워크 우선, 실패하면 저장본
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(APP).then(c => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 만세력 라이브러리와 앱 파일: 저장본 우선
  if (req.url === LIB || url.origin === location.origin) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(APP).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  // 구글 웹폰트: 저장본을 먼저 보여 주고 뒤에서 갱신
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(RUNTIME).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
});
