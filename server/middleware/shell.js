/**
 * 기기 연결 셸 — 페이지를 옮겨도 하드웨어 연결이 안 끊기게 하는 바깥 문서.
 *
 * 왜 있는가: 블루투스·시리얼 연결은 **문서(탭의 현재 페이지)에 묶인다.** 이 사이트는 링크마다 문서를
 *   새로 여는 구조라 영상을 누르는 순간 연결이 사라졌다. 블루투스는 자동 복구도 불가능하다(브라우저 정책).
 *   → 브라우저가 '문서'로 여는 요청에는 이 셸만 내려주고, 실제 화면은 그 안의 iframe 이 연다.
 *     화면은 iframe 안에서만 바뀌므로 셸의 PulseDevice(=연결)는 살아 있다.
 *     iframe 안의 device.js 는 새로 연결하지 않고 셸의 PulseDevice 로 중계한다.
 *
 * 구분은 Sec-Fetch-Dest 헤더로 한다: 주소창·새 탭 = document → 셸 / iframe → 원래 화면.
 *   헤더가 없는 요청(curl·봇·HTTP LAN 접속)은 원래 화면이 그대로 나간다 (기기 API 도 어차피 없다).
 * 기기 API 가 없는 브라우저(iOS·Firefox·Safari·앱 내 웹뷰)도 셸을 쓰지 않는다.
 */
const HTML = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>REALHAGE</title>
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/brand/icon-192.png" type="image/png" sizes="192x192">
<link rel="manifest" href="/brand/site.webmanifest">
<meta name="theme-color" content="#14141A">
<style>
/* overscroll-behavior: 폰에서 당겨서 새로고침 → 연결이 끊기는 것을 막는다 */
html, body { margin: 0; height: 100%; overflow: hidden; overscroll-behavior: none; background: #14141A; }
iframe { position: fixed; inset: 0; width: 100%; height: 100%; border: 0; }
</style>
</head>
<body>
<script>
(function () {
    var frame = document.createElement('iframe');
    frame.name = 'pulse-page';
    frame.allow = 'autoplay; fullscreen; camera; microphone; display-capture; bluetooth; serial; '
                + 'accelerometer; gyroscope; magnetometer; xr-spatial-tracking; screen-wake-lock; '
                + 'picture-in-picture; clipboard-write; web-share';
    frame.allowFullscreen = true;

    // 안쪽 화면의 주소·제목을 주소창에 맞춘다 (새로고침·공유·북마크가 그대로 되도록)
    function sync() {
        try {
            var w = frame.contentWindow;
            if (!w || w.location.origin !== location.origin) return;
            if (w.location.href !== location.href) history.replaceState(null, '', w.location.href);
            if (w.document.title) document.title = w.document.title;
        } catch (_) { /* 오류 페이지 등 접근 불가 */ }
    }
    window.PulseShell = { sync: sync };
    frame.addEventListener('load', function () { sync(); try { frame.contentWindow.focus(); } catch (_) {} });

    // 뒤로/앞으로로 바깥 주소만 바뀐 경우 안쪽을 따라가게 한다
    window.addEventListener('popstate', function () {
        setTimeout(function () {
            try {
                var w = frame.contentWindow;
                if (w.location.origin === location.origin && w.location.href !== location.href) w.location.replace(location.href);
            } catch (_) {}
        }, 400);
    });

    window.__startPulsePage = function () {
        frame.src = location.pathname + location.search + location.hash;
        document.body.appendChild(frame);
    };
})();
</script>
<script src="/js/core/device_drivers.js?v=persist1"></script>
<script src="/js/core/device.js?v=persist1"></script>
<script>window.__startPulsePage();</script>
</body>
</html>
`;

const SKIP = /^\/(socket\.io|health|content\/(vods|vrs))(\/|$)/;

/** 기기 API(Web Serial/Bluetooth)를 가질 수 있는 Chromium 계열인가 (iOS 크롬은 CriOS 라 빠진다) */
function canHaveDevice(ua) {
    return /\bChrome\//.test(ua) && !/; wv\)/.test(ua);
}

function wantsShell(req) {
    if (req.method !== 'GET') return false;
    if (req.get('sec-fetch-dest') !== 'document') return false;
    if (SKIP.test(req.path) || /\.[a-z0-9]+$/i.test(req.path)) return false;   // 정적 파일 직접 열기
    return canHaveDevice(req.get('user-agent') || '');
}

module.exports = function deviceShell(req, res, next) {
    // 같은 주소가 셸/화면 두 가지로 나가므로 캐시가 섞이면 안 된다 (뒤로 가기 포함)
    res.vary('Sec-Fetch-Dest');
    if (!wantsShell(req)) return next();
    res.set('Cache-Control', 'no-store');
    res.type('html').send(HTML);
};
module.exports.wantsShell = wantsShell;
