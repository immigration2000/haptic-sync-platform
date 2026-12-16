# 시연 화면·하드웨어 소개 영상 — 디자인 작업 인계 (2026-12-16)

다른 PC·환경에서 이어서 작업하기 위한 안내다. 사이트 코드 쪽 기록은 `PROJECT_STATUS.md` §6-16, 공유 노트는 AI_NOTES `logs/pc.md`.

## 지금 어디까지 했나

| 항목 | 상태 | 위치 |
|---|---|---|
| 시연 화면 4분할(마네킹 · 원통 정밀 보기 · 축별 막대 · 파형·다이얼) | **운영 배포** (`358aa60`), 실기기 미검증 | `/support/demo` → 🎬 시연 화면 탭. 코드 `public/js/core/pulse-stage.js` · `views/support/demo.ejs` |
| 하드웨어 소개 영상 7편 + 4축 스크립트 | **운영 등록** (contents id 14~20, 무료) | 서버 `public/content/vods/hw_*`. 원본(고화질) `docs/design/videos/` |
| 디자인 시안 (A~K, S1, T1) | 검토용 | 캔버스 https://claude.ai/artifact/MRZ42w3wuzJ6VFfjoQRkeq · 같은 내용의 HTML `docs/design/*.html` |

## 사용자가 확정한 것 (바꾸기 전에 물어볼 것)

- **화면 구조 4분할**: 좌상 마네킹 · 우상 몸통을 원통으로 바꾸고 가운데 기준 막대 · 좌하 C1 막대 · 우하 C2 파형+회전 다이얼.
- **의자 = 작은 의자(K2)**: 막대는 항상 똑바로 서 있고, 작은 방석만 몸을 따라 기운다. 왕복(L0) 때는 막대 안쪽 봉만 수직으로 늘었다 줄어든다.
- **마네킹** = 이목구비 없는 매끈한 마네킹, 네온 실루엣(우선), 다리 사이 60도, **물방울형 가슴**(돌출 5.6cm · 중심 간격 13.2cm).
  - 실제 여성 체형(사실적인 몸·포니테일)은 만들어 봤으나 사용자가 "너무 별로"라 해서 **되돌렸다**. 다시 제안하지 말 것.
  - 노골적인 표현(성기·유두 등)은 넣지 않는다. 형태만 자연스럽게.
- 정밀 보기에는 **'정면' 표시**(바닥 흰 화살표 = 고정 기준, 원통 흰 화살표 = 원통의 앞쪽).
- 실사 성인 영상(faptap 등)은 **권리 문제로 쓰지 않는다** — 그래서 애니메이션 화면으로 갔다.

## 파일 구조

```
docs/design/
  *.html              시안을 한 화면에서 비교하는 파일 (브라우저로 바로 열림)
  demo-scenario.html  시연 화면 단독 버전 (사이트 배포본과 같은 그림)
  videos/             소개 영상 원본 1080p 7편 + 영상에 맞춘 funscript
  videos/src/         영상 만드는 도구 (아래 '영상 다시 만들기')
  src/gen/            시안 생성 스크립트 (python3 + JS 엔진)
  src/project/        캔버스에 올린 .dc.html 아트보드와 canvas.json (캔버스와 같은 내용)
```

### 시안 다시 만들기 (`src/gen`)
`cd docs/design/src/gen` 에서 실행한다. numpy 등 외부 라이브러리 없음.

| 명령 | 만드는 것 |
|---|---|
| `python3 mk_t.py && python3 build_sm.py` | `demo-scenario.html` (시연 화면, 물방울 가슴) |
| `python3 mk_t.py && python3 build_t.py` | `bust-samples.html` (가슴 형태 10종) + `../project/T1.dc.html` |
| `build_h.py` · `build_i.py` · `build_j.py` · `build_k.py` | 마네킹 6종 · 여성 6종 · 의자 6종 · 의자 2종 |

엔진은 단계별로 덧씌운다: `mannequin.js` → `mk_f.py`(여성) → `mk_j.py`(좌석) → `mk_k.py`(의자 2종) → `mk_s.py`(원통 정밀 보기) → `mk_t.py`(가슴 형태·네온 굴곡) → `mannequin_t.js`.
`mk_r.py`·`body.js` 는 되돌린 '실제 여성 체형' 버전이다(참고용, 쓰지 않음).

⚠ **사이트용 `public/js/core/pulse-stage.js` 가 원본이다.** `mk_stage.py` 는 처음 한 번 만들 때 쓴 것이고, 지금은 `pulse-stage.generated.js` 로만 쓴다
(배포 뒤 사이트 파일을 직접 고친 부분이 있어 덮어쓰면 안 된다).

미리보기: `src/serve.ps1 -Root <폴더> -Port 5598` (PowerShell 정적 서버) 또는 `python -m http.server`.

### 영상 다시 만들기 (`videos/src`)
1. `cd docs/design/videos/src && python3 srv.py` → http://localhost:5502/video.html (Chrome·Edge)
2. 개발자 도구 콘솔에서 `record('L0','v_L0.mp4')` — 이름: `L0 R0 R1 R2 ALL AUTO FULL`. 결과는 `videos/src/out/`.
   스크립트: `fetch('/save/s_L0.json',{method:'POST',body:JSON.stringify(scripts('L0'))})`.
3. 사이트용은 `window.BR=3.5e6` 으로 비트레이트를 낮춰 만들었다(원본은 7e6).
- WebCodecs(H.264) + 직접 만든 MP4 묶기(`mp4.js`). ffmpeg 불필요. 소리 없음.
- 그림은 `pulse-stage.js` 복사본을 쓴다 — 사이트 파일을 고쳤으면 복사해 넣을 것.
- 스크립트는 영상과 **같은 함수**(`posAt`)로 만든다. 최고 속도 초당 180 이하(기기 한계 200).

### 사이트에 영상 올리기 (했던 방식)
`public/content/vods/<이름>.mp4` + 같은 이름의 `.funscript`(L0) · `.roll`(R0) · `.twist`(R1) · `.pitch`(R2), 썸네일 `public/content/thumbnails/<이름>.jpg`,
그리고 `contents` 테이블에 한 줄(관리자 `/admin/contents/add` 와 같은 INSERT). 올리기 전에 DB 백업(`VACUUM INTO data/backups/...`).
- **축 하나만 쓰는 영상도 나머지 축 스크립트를 '50 고정' 파일로 같이 둔다** — 없으면 AUTO 규칙 때문에 그 축이 혼자 움직인다.

### 안내·소개·투자 영상 (`pitch/`, 완성본만)
- `demo_guide_mobile.mp4` · `demo_guide_pc.mp4` — 시연 페이지까지 가는 길 안내
- `realhage_intro.mp4` — 사이트 소개
- `realhage_pitch_user.mp4`(89초) · `realhage_pitch_streamer.mp4`(75초) — 투자자용, 이용자편·스트리머편. 하드웨어 장면(3축·강도 조절·제어 구조·검증 수치) 포함
- ⚠ 만든 엔진(캔버스 + WebCodecs 녹화 페이지)은 임시 폴더에 있다가 지워져서 **원본이 없다.** 고치려면 새로 만들어야 한다.
  화면은 운영 사이트를 캡처하면서 이미지·영상을 흐리게 처리했고, 수치는 코드·`PROJECT_STATUS.md` 에 있는 것만 썼다.
  영상의 "TCode V3" 표기는 지금 사이트 표기(V4+)와 다르다.

## 남은 것 · 주의

- **실기기 확인**: 시연 화면 시나리오, 소개 영상 7편 모두 실기기로는 아직 안 돌려 봤다. 처음엔 기기를 비우고.
- **축 이름 규칙**: 사이트는 `.roll`→R0(회전) · `.twist`→R1(좌우). 일반 관례(MultiFunPlayer)는 반대다. 결정 필요(`PROJECT_STATUS.md` §8).
- AUTO 장면의 화면 움직임은 **예시**다 — 기기의 실제 AUTO 움직임은 알 수 없다.
- ⚠ **보안**: `scripts/make_master.js` 에 짧은 관리자 비밀번호가 그대로 적혀 있고 운영에도 그런 짧은 아이디의 관리자가 있다. 비밀번호 변경 필요(`PROJECT_STATUS.md` §8).
- 캔버스에 3D 아트보드가 많아 브라우저 WebGL 개수 제한으로 일부 칸이 비어 보일 수 있다. 시연은 `demo-scenario.html` 이나 사이트로.
