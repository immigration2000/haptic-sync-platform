# 축별 AUTO 페이더 모듈 — 다른 프로젝트에 넣는 법

`public/js/core/pulse-axis-core.js` (로직) + `public/js/core/pulse-axis-ui.js` (선택: 화면)

- **core**: DOM·쿠키·브라우저에 의존하지 않는다. 브라우저 `<script>`(→ `window.PulseAxisCore`),
  Node·Electron `require()` 양쪽에서 같은 파일로 쓴다. 이 파일을 **고치지 말고 그대로 복사**한다.
- **ui**: 브라우저 전용. 패널, 처음 사용 안내 팝업, 쿠키 저장소. 자체 화면이 있으면 안 써도 된다.
- 테스트: `tests/axis-core.test.js` (Node: `node tests/axis-core.test.js` / 브라우저: `tests/axis-core.test.html`)
  화면 점검: `tests/axis-ui.harness.html` (가짜 기기·가짜 영상)

## T-Code 명령 (두 저장소 계약 — AI_NOTES RULES R-4)

| 명령 | 형식 | 예 |
|---|---|---|
| L0 AUTO | `L0AUTOI` + (2000 − %×18) 4자리 0채움. 0%=2000ms(가장 느림, 멈춤 아님), 100%=200ms | 60% → `L0AUTOI0920` |
| R0/R1/R2 AUTO | `R?AUTOA` + % 2자리 0채움, **상한 99** (`A100` 은 펌웨어 미확인) | `R0AUTOA50`, `R2AUTOA05` |
| 리셋(중앙) | `L050I1000` — 1초에 걸쳐 중앙. 드라이버가 와이어 `L0500I1000` 으로 정규화 | |
| AUTO 해제 | 별도 명령 없음 — 그 축 리셋값 | `R050I1000` |

- AUTO 명령은 **반복 전송 금지**, **재생 중에만**: 재생 시작 / 재생 중 AUTO 선택·페이더 확정 / 재생 중 기기 연결 시 1회.
- **AUTO 명령은 한 줄에 하나만** 보낸다 — 다른 T-Code(위치 토큰·다른 축 AUTO)와 같은 줄에 이어붙이지 않고 `\n` 으로 끝나는 단독 줄로.
  AUTO 를 모르는 기기는 그 줄 전체를 버리므로, 같은 줄에 섞인 위치 명령까지 사라진다. 코어는 `tx(autoCmd(..))` 를 축마다 따로 부르고,
  드라이버 `encode()` 가 줄마다 `\n` 을 붙인다. 스크립트 줄은 `filterLine()` 이 AUTO 축 토큰을 빼므로 섞이지 않는다 (2026-12-16 실측 확인).
- AUTO 토큰은 `device_drivers.js normTok()` 정규식(`^[A-Z]\d\d+…`)에 걸리지 않아 **그대로 통과**한다.
- 원격 보안 필터(`device.js sendRemote`)는 AUTO 를 **거부**한다 — 이용자 브라우저→본인 기기로만 간다.

## 동작 규칙

| 모드 | 입력(스크립트/스트리머) | 페이더 의미 | 바꾸는 순간 전송 |
|---|---|---|---|
| `src` | 따라감 | 크기: `out = 50 + (v − 50) × %` (100%=원본, 줄이기만) | 리셋(재생 중 AUTO 에서 올 때) |
| `auto` | 무시 | L0 속도 / R축 L0 연동 비율 | 재생 중이면 AUTO 1회 |
| `off` | 무시 | — | 재생 중이면 리셋 |

**AUTO 규칙 (2026-12-09 확정)**
- 축에 데이터가 **없으면 기본 AUTO** (스크립트가 아예 없으면 4축 AUTO). 이용자가 끄면 **끄기를 기억**(저장) —
  다음 콘텐츠에서도 그 축 데이터가 없는 동안 끄기. 데이터가 있는 콘텐츠에서는 스크립트를 따라간다.
- 축에 데이터가 **있으면 스크립트**. 이용자가 AUTO·끄기를 골라도 **이번 콘텐츠에서만**(저장 안 함, `setContent()` 때 초기화).
- **AUTO 는 재생 중에만** 움직인다: `play(fromStart)` 때 AUTO 1회씩(처음이면 AUTO 아닌 축 리셋 먼저),
  재생 중 모드·속도가 바뀌면 1회. `pause()` = 스크립트 축 `X050I300` + **AUTO 축 리셋 `X050I1000`**. `end()` = 4축 리셋.
- 크기 기본 100%, AUTO 속도는 처음 50%. 멈춘 동안에는 아무것도 보내지 않는다.

## 붙이는 법

```html
<script src="/js/core/pulse-axis-core.js"></script>
<script src="/js/core/pulse-axis-ui.js"></script>   <!-- 선택 -->
<div id="axis-panel"></div>
<script>
  const fader = PulseAxisCore.createFader({
    send: (line) => PulseDevice.send(line),            // 기기로 한 줄
    storage: PulseAxisUI.cookieStorage(),              // { get(key), set(key, str) } 이면 무엇이든
  });
  PulseAxisUI.mount(document.getElementById('axis-panel'), fader, { sourceLabel: '스크립트' });
  PulseAxisUI.bindDevice(PulseDevice, fader);          // 연결 순간 AUTO 재전송 + 처음이면 안내 팝업

  // 입력 축 알려주기
  fader.setContent(Object.keys(axes));                 // 새 콘텐츠: 데이터 있는 축
  video.onplay = () => fader.play(first); video.onpause = () => fader.pause(); video.onended = () => fader.end();
  // funscript 엔진
  new PulseFunscript.MultiAxisEngine({ video, axes, axisRatio: (k) => fader.ratio(k), shapeGetter, onCommand });
  // 또는 스트리머 줄을 직접 거를 때
  const line2 = fader.filterLine(line, /*입력 축 자동 감지*/ true);   // '' 이면 보낼 것 없음
</script>
```

Node/Electron (데스크톱 앱):

```js
const { createFader } = require('./pulse-axis-core.js');
const fader = createFader({ send: (l) => serial.write(l + '\n'), storage: { get: k => store.get(k), set: (k, v) => store.set(k, v) } });
```

## API 요약

`createFader({send, storage?, onChange?})` →
`get(axis)` · `list()` · `setMode(axis, 'src'|'auto'|'off')` · `setPct(axis, pct, commit)` ·
`setContent(axes[])` · `setAvailable(axis, bool)` · `ratio(axis)` (null = 입력 버림) · `scale(axis, pos)` · `filterLine(line, mark?)` ·
`play(fromStart)` · `pause()` · `end()` · `playing` · `onConnect()` · `resetAll()` · `guideSeen` · `markGuideSeen()` · `onChange(cb)`

저장 형식(쿠키 `pulse_axes`, JSON): `{v:2, axes:{L0:{noData:'auto'|'off', src, auto}, …}, guideSeen}` — v1 은 크기·속도만 살리고 모드는 새 규칙으로
