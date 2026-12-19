/* BJ Call — 통화 세션 룸 (사용자측)
 * 통화 허브: BJ가 데이터채널로 모드/영상/제어를 주도. 사용자는 따라감.
 *
 * BJ → 사용자 데이터채널 프로토콜:
 *   MODE:call            통화 전용 (영상 숨김, 디바이스=BJ 수동)
 *   MODE:video           영상 시청 모드
 *   VIDEO:<path>|<fs>    이 영상 재생 (fs=funscript 경로, 없으면 빈값)
 *   CTRL:script          영상 모드 디바이스 = funscript 자동
 *   CTRL:manual          디바이스 = BJ 수동(TCode)
 *   L0xxIyyy ...         TCode (BJ 수동 조작)
 */
(function () {
    const CFG = window.__BJ_CALL__;
    if (!CFG) return;

    const $ = (id) => document.getElementById(id);
    const stateEl   = $('call-state');
    const modeEl    = $('call-mode');
    const ctrlEl    = $('call-ctrl');
    const elapsedEl = $('call-elapsed');
    const recvEl    = $('call-recv-count');
    const devEl     = $('call-device');
    const actsStart = $('call-actions-start');
    const actsLive  = $('call-actions-live');
    const btnStart  = $('btn-start');
    const btnMic    = $('btn-mic');
    const btnCam    = $('btn-cam');
    const myCam     = $('my-cam');
    const btnSettings = $('btn-settings');
    const setPanel  = $('settings-panel');
    const camSelect = $('cam-select');
    const micSelect = $('mic-select');
    const spkSelect = $('spk-select');
    const camDiag   = $('cam-diag');
    const btnHangup = $('btn-hangup');

    const callView  = $('session-call-view');
    const videoView = $('session-video-view');
    const video     = $('session-video');
    const videoBadge= $('session-video-badge');

    const Dev = window.PulseDevice;
    const FS  = window.PulseFunscript;
    let socket = null, peer = null, micStream = null, micOn = false;
    let sigCount = null;      // 시그널 송·수신 계수기 (진단용)
    let startMs = 0, elapsedTimer = null, session = null;
    let mode = 'call';        // call | video
    let ctrl = 'manual';      // script | manual
    let fsEngine = null;      // funscript 자동 엔진
    let fsLoadSeq = 0;        // 비동기 로드 취소 토큰
    let streamerStream = null; // 스트리머 캠 영상 스트림 (캠 모드)

    const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };

    function renderDev(s) { devEl.textContent = s.connected ? `연결됨 (${s.kind === 'serial' ? 'USB' : 'BLE'})` : '미연결'; }
    if (Dev) { renderDev(Dev.getStatus()); Dev.onChange(renderDev); }

    // ── 따라하기 — 스트리머가 움직이는 것(기기·슬라이더·영상 스크립트)은 전부 이걸 켜야 내 기기로 나간다 ──
    const follow = window.PulseLiveUI.createFollow({
        onToggle: (on) => { if (!on) stopFsEngine(); else if (ctrl === 'script' && mode === 'video') startFsEngine(); },
    });

    // 못 걸었을 때 — 소켓·마이크를 놓고 다시 걸 수 있게 되돌린다.
    // (전엔 대기 상태로 남아서 나중에 스트리머가 접속하는 순간 저절로 전화가 걸렸다)
    function callFailed(msg) {
        if (socket) { socket.disconnect(); socket = null; }
        if (micStream) { for (const t of micStream.getTracks()) t.stop(); micStream = null; }
        stateEl.innerHTML = `<span style="color: var(--c-pink);">${msg}</span>`;
        btnStart.disabled = false;
        btnStart.textContent = '다시 걸기';
    }

    btnStart.addEventListener('click', async () => {
        btnStart.disabled = true;
        stateEl.textContent = '연결 중…';
        try {
            // 설정에서 고른 마이크를 쓴다 (없으면 자동). 실패 사유는 설정 패널에 적는다.
            micStream = CAM
                ? await CAM.openMic({ deviceId: micSelect ? micSelect.value : '', constraints: AUDIO })
                : await navigator.mediaDevices.getUserMedia({ audio: AUDIO });
            for (const t of micStream.getAudioTracks()) t.enabled = false;
            if (CAM) refillDevices();          // 권한 받은 뒤라 실제 장치 이름이 보인다
        } catch (e) {
            console.warn('mic denied', e);
            if (CAM) CAM.diag(camDiag, '⚠ ' + (e.pulseReason || e.message || '마이크를 열지 못했습니다'), 'bad');
        }
        socket = io();
        const tierEl = document.querySelector('input[name=tier]:checked');
        const tier = tierEl ? tierEl.value : 'voice_1on1';
        // 바로 건다 — 통화 중/오프라인은 서버가 call-failed 로 알려준다
        // (대기 목록에는 통화 중인 스트리머가 없어서, 목록을 보고 판단하면 '오프라인'으로 잘못 나온다)
        socket.emit('user-call', { bjUserIdTarget: CFG.bjId, kind: 'call', context: { tier } });
        socket.on('connect_error', () => { if (!peer) callFailed('⚠ 서버에 연결하지 못했습니다.'); });
        socket.on('paired', ({ peerId, peerName, initiator }) => {
            actsStart.classList.add('hidden');
            actsLive.classList.remove('hidden');
            stateEl.innerHTML = `<span style="color: var(--c-green); font-weight:600;">● 통화 중</span> — ${peerName}`;
            modeEl.textContent = '통화 전용';
            startPeer(peerId, initiator);
        });
        socket.on('signal', ({ from, data }) => {
            if (sigCount) sigCount.in(data);
            if (peer) peer.signal(data);
        });
        socket.on('peer-hangup', () => endCall(true));
        socket.on('call-failed', ({ reason }) => {
            const msg = reason === 'BJ_BUSY' ? '⚠ 다른 통화 중입니다. 잠시 후 다시.'
                      : reason === 'BJ_OFFLINE' ? '⚠ 해당 스트리머가 오프라인입니다.'
                      : reason === 'SERVICE_NOT_OFFERED' ? '⚠ 이 스트리머는 해당 통화를 제공하지 않습니다.'
                      : '⚠ 통화 실패';
            callFailed(msg);
        });
    });

    function startPeer(peerId, initiator) {
        peer = new SimplePeer({ initiator, trickle: true, stream: micStream || undefined });
        // 연결이 안 될 때 화면에 아무 표시가 없어서 원인을 못 봤다 (2026-09-27) — ICE 상태를 드러낸다
        // 일반 사용자에겐 짧은 문구만. 상세는 URL 에 ?diag=1 을 붙였을 때만 (그리고 항상 콘솔 로그).
        if (window.PulseIceDiag) {
            sigCount = window.PulseIceDiag.counter();
            const wantDiag = /[?&]diag=1(?:&|$)/.test(location.search);
            window.PulseIceDiag.attach(peer, { after: stateEl, id: 'ice-diag', sig: sigCount, verbose: wantDiag });
        }
        peer.on('signal', (data) => {
            if (sigCount) sigCount.out(data);
            socket.emit('signal', { to: peerId, data });
        });
        peer.on('connect', () => {
            if (btnCam) btnCam.disabled = false;
            startMs = Date.now();
            elapsedTimer = setInterval(() => {
                const s = Math.floor((Date.now() - startMs) / 1000);
                elapsedEl.textContent = `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
            }, 1000);
            if (window.PulseSession) {
                session = window.PulseSession.create({
                    bjUserId: CFG.bjId, peerName: CFG.bjName, kind: 'call',
                    onTerminate: () => endCall(false),
                    stopDevice: () => follow.stop('정지했습니다'),
                });
                session.startFreePreview();
            }
        });
        peer.on('data', (chunk) => handleBJData(chunk.toString()));
        peer.on('stream', (stream) => {
            if (stream.getVideoTracks().length) {            // 스트리머 캠 영상
                streamerStream = stream; if (mode === 'cam') attachCam();
            } else {                                          // 음성(마이크)
                const a = new Audio(); a.srcObject = stream; a.autoplay = true;
                // 소리 출력 장치를 바꿀 수 있어야 하므로 요소를 들고 있는다 (예전엔 버려졌다)
                inAudios.push(a);
                if (spkSelect && spkSelect.value && CAM) CAM.applySink(a, spkSelect.value);
            }
        });
        peer.on('track', (track, stream) => {                 // 재협상으로 추가된 캠 트랙
            if (track.kind === 'video') { streamerStream = stream; if (mode === 'cam') attachCam(); }
        });
        peer.on('close', () => endCall(false));
        peer.on('error', (e) => { console.warn('peer error', e); endCall(false); });
    }

    // ── BJ 신호 처리 ──
    function handleBJData(text) {
        for (const line of text.split('\n')) {
            const t = line.trim();
            if (!t) continue;
            if (t.startsWith('MODE:'))      setMode(t.slice(5));
            else if (t.startsWith('VIDEO:')) loadVideo(t.slice(6));
            else if (t.startsWith('CTRL:'))  setCtrl(t.slice(5));
            else if (t.startsWith('ALLOW:')) setCtlAllowed(t.slice(6) === '1');
            else if (/^[LR][0-9]/.test(t)) {
                // 스트리머 수동 TCode — 통화·캠 모드 또는 영상 manual일 때 적용.
                // 검증·속도 제한은 follow 가 한다 (줄에 이상한 토큰이 하나라도 있으면 통째로 버린다)
                if ((mode !== 'video' || ctrl === 'manual') && follow.feed(t)) {
                    recvEl.textContent = follow.recv.toLocaleString() + ' cmd';
                }
            }
        }
    }

    function attachCam() {
        if (!streamerStream || !video) return;
        try {
            video.pause();
            video.removeAttribute('src');
            video.srcObject = streamerStream;   // 스트리머 캠 영상 표시
            video.muted = true;                 // 스트리머 음성은 별도 마이크 스트림으로 재생
            video.play().catch(() => {});
        } catch (_) {}
    }

    function setMode(m) {
        mode = (m === 'video') ? 'video' : (m === 'cam') ? 'cam' : 'call';
        modeEl.textContent = (mode === 'video') ? '영상 시청' : (mode === 'cam') ? '스트리머 캠 (1:1)' : '통화 전용';
        renderCtrl();
        if (mode === 'video' || mode === 'cam') {
            callView.classList.add('hidden');
            videoView.classList.remove('hidden');
            if (mode === 'cam') {
                stopFsEngine();
                videoBadge.textContent = '📷 스트리머 캠';
                videoBadge.classList.remove('hidden');
                attachCam();
            }
        } else {
            videoView.classList.add('hidden');
            callView.classList.remove('hidden');
            stopFsEngine();
            if (video) { try { video.pause(); } catch(_){} }
        }
    }

    function loadVideo(payload) {
        const [path, fsPath] = payload.split('|');
        if (!path) return;
        setMode('video');
        videoBadge.textContent = '🎬 스트리머가 재생 중';
        videoBadge.classList.remove('hidden');
        if (video.srcObject) { try { video.srcObject = null; } catch(_){} }   // 캠 → 파일영상 전환 시 정리
        video.src = path;
        video.currentTime = 0;
        video.play().catch(() => {});
        // funscript 준비 (CTRL:script일 때 사용)
        video.dataset.fs = fsPath || '';
        if (ctrl === 'script') startFsEngine();
    }

    function renderCtrl() {
        ctrlEl.textContent = (mode === 'video' && ctrl === 'script') ? '영상 스크립트(자동)' : '스트리머 수동';
    }

    function setCtrl(c) {
        ctrl = (c === 'script') ? 'script' : 'manual';
        renderCtrl();
        if (ctrl === 'script' && mode === 'video') startFsEngine();
        else stopFsEngine();
    }

    function startFsEngine() {
        stopFsEngine();
        const fsPath = video.dataset.fs;
        if (!fsPath || !FS || !follow.on) return;
        const myLoad = ++fsLoadSeq;
        FS.loadMultiAxis(fsPath).then((axes) => {
            if (myLoad !== fsLoadSeq) return;   // 로드 중 정지/재시작됨 → 고아 엔진 방지
            if (!Object.keys(axes).length) return;
            fsEngine = new FS.MultiAxisEngine({
                video, axes, intensityGetter: () => follow.ratio, sendOnce: true,
                onCommand: (cmd) => { if (ctrl === 'script' && follow.on && Dev && Dev.isConnected) Dev.send(cmd); },
            });
            fsEngine.start();
        });
    }
    function stopFsEngine() { fsLoadSeq++; if (fsEngine) { try { fsEngine.stop(); } catch(_){} fsEngine = null; } }
    video.addEventListener('seeking', () => { if (fsEngine) fsEngine.resync(); });

    // ── 스트리머 기기 제어 (사용자 → 스트리머 기기) ──
    // 스트리머가 ALLOW:1 을 보내야만 패널이 열린다. 하드웨어를 몸에 연결한 쪽이 통제권을 가진다.
    // 송신은 PulseAxisSender 가 33ms 병합 + 변화율 제한으로 내보낸다 (노트북이 실기기로 검증한 수치).
    const ctlPanel = $('ctl-panel'), ctlState = $('ctl-state'), sendCountEl = $('call-send-count');
    const ctlAxes = { L0: $('ctl-L0'), R0: $('ctl-R0'), R2: $('ctl-R2') };
    const ctlInterp = $('ctl-interp');
    let ctlAllowed = false, axisTx = null;

    function ensureTx() {
        if (axisTx || !window.PulseAxisSender) return axisTx;
        axisTx = window.PulseAxisSender.create({
            send: (line) => {
                if (!peer || !ctlAllowed) return;
                try { peer.send(line); } catch (_) { return; }
                if (sendCountEl) sendCountEl.textContent = axisTx.sentCount.toLocaleString() + ' cmd';
            },
            interp: ctlInterp ? parseInt(ctlInterp.value, 10) : 100,
        });
        return axisTx;
    }
    function setCtlAllowed(on) {
        ctlAllowed = !!on;
        if (ctlPanel) ctlPanel.classList.toggle('hidden', !ctlAllowed);
        if (ctlState) ctlState.textContent = ctlAllowed ? '허용됨' : '스트리머가 꺼둠';
        if (!ctlAllowed && axisTx) axisTx.stop();
    }
    Object.keys(ctlAxes).forEach((k) => {
        const el = ctlAxes[k]; if (!el) return;
        el.addEventListener('input', () => {
            const v = parseInt(el.value, 10);
            const lbl = $('ctl-' + k + '-v'); if (lbl) lbl.textContent = v;
            const tx = ensureTx(); if (tx) tx.set(k, v);
        });
    });
    if (ctlInterp) ctlInterp.addEventListener('input', () => {
        const v = parseInt(ctlInterp.value, 10);
        const lbl = $('ctl-interp-v'); if (lbl) lbl.textContent = v;
        if (axisTx) axisTx.setInterp(v);
    });
    // 데스크톱 키보드 — 콘솔과 같은 키 배치
    const CTL_KEYS = { ArrowUp:['L0',+5], ArrowDown:['L0',-5], ArrowLeft:['R0',-5], ArrowRight:['R0',+5], KeyW:['R2',+5], KeyS:['R2',-5] };
    document.addEventListener('keydown', (e) => {
        if (!ctlAllowed) return;
        if (document.activeElement && ['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName)) return;
        const m = CTL_KEYS[e.code]; if (!m) return;
        e.preventDefault();
        const [k, d] = m, el = ctlAxes[k]; if (!el) return;
        const v = Math.max(0, Math.min(99, parseInt(el.value, 10) + d));
        el.value = v; const lbl = $('ctl-' + k + '-v'); if (lbl) lbl.textContent = v;
        const tx = ensureTx(); if (tx) tx.set(k, v);
    });

    // ── 폰으로 조작 — 폰 센서 → 스트리머 기기 (허용됐을 때만) ──
    const motion = window.PulseLiveMotion.create({
        send: (line) => { if (peer && peer.connected) peer.send(line); },
        block: () => !(peer && peer.connected) ? '연결되면 켤 수 있습니다' : !ctlAllowed ? '스트리머가 조종을 껐습니다' : '',
    });

    // ── 내 카메라 → 스트리머 ──
    // 마이크와 **다른 스트림**으로 보낸다. 같은 스트림에 트랙을 얹으면 스트리머 쪽에서
    // 이미 Audio 요소에 물린 스트림이라 영상이 안 보인다. 별도 스트림이면 'stream' 이벤트가
    // 새로 뜨고 비디오 트랙 유무로 분기할 수 있다 (스트리머 캠을 받는 쪽과 같은 규칙).
    // 기본 OFF — 사용자가 직접 눌러야만 켜진다.
    let camStream = null, camOn = false;
    const inAudios = [];                  // 수신 음성 요소들 — 소리 출력 장치 변경에 쓴다
    const CAM = window.PulseCamera;

    // ── ⚙ 설정 — 카메라·마이크·소리 출력 선택 ──────────────────────────
    // 연결 전에도 고를 수 있어야 한다(그래서 버튼은 항상 보인다).
    // ⚠ 권한을 한 번도 안 줬으면 장치 이름이 빈 값이라 '카메라 1/2' 로만 보인다 —
    //   스트림을 연 뒤 다시 채우면 실제 이름이 나온다.
    const MIC_KEY = 'pulse_mic_device', SPK_KEY = 'pulse_spk_device';

    function refillDevices() {
        if (!CAM) return;
        CAM.fillSelect(camSelect, () => { if (camOn) { setCam(false).then(() => setCam(true)); } });
        CAM.fillKindSelect(micSelect, 'audioinput',  MIC_KEY, switchMic);
        CAM.fillKindSelect(spkSelect, 'audiooutput', SPK_KEY, switchSpeaker);
    }

    /** 마이크 교체 — 통화 중이면 트랙만 바꾼다(재협상 없이). 음소거 상태는 유지. */
    async function switchMic(deviceId) {
        if (!CAM) return;
        if (!micStream) { CAM.diag(camDiag, '마이크 선택 저장됨 — 통화 시작 때 적용됩니다'); return; }
        let fresh;
        try { fresh = await CAM.openMic({ deviceId }); }
        catch (e) { CAM.diag(camDiag, '⚠ ' + (e.pulseReason || e.message), 'bad'); return; }
        const nt = fresh.getAudioTracks()[0], ot = micStream.getAudioTracks()[0];
        if (!nt) { CAM.diag(camDiag, '⚠ 마이크 트랙을 얻지 못했습니다', 'bad'); return; }
        nt.enabled = micOn;                               // 꺼둔 상태였으면 그대로 꺼둔다
        if (peer && ot) { try { await peer.replaceTrack(ot, nt, micStream); } catch (e) { console.warn('replaceTrack', e); } }
        // ⚠ micStream 을 새 객체로 바꾸면 다음 교체가 'never added' 로 실패한다 → 트랙만 갈아끼운다
        CAM.swapTrack(micStream, ot, nt);
        CAM.diag(camDiag, '마이크 변경됨 · ' + (nt.label || '마이크'));
    }

    /** 소리 출력 교체 — 받고 있는 오디오 요소 전부에 적용 */
    async function switchSpeaker(deviceId) {
        if (!CAM) return;
        if (!inAudios.length) { CAM.diag(camDiag, '소리 출력 선택 저장됨 — 통화가 연결되면 적용됩니다'); return; }
        let warn = null;
        for (const a of inAudios) warn = (await CAM.applySink(a, deviceId)) || warn;
        CAM.diag(camDiag, warn ? '⚠ ' + warn : '소리 출력 변경됨', warn ? 'warn' : 'ok');
    }

    if (btnSettings && setPanel) {
        btnSettings.addEventListener('click', () => {
            const show = setPanel.classList.contains('hidden');
            setPanel.classList.toggle('hidden', !show);
            btnSettings.classList.toggle('btn-primary', show);
            btnSettings.classList.toggle('btn-ghost', !show);
            if (show) refillDevices();                    // 열 때마다 최신 목록으로 (장치 꽂았을 수 있다)
        });
    }
    if (CAM) {
        const bad = CAM.unsupportedReason();
        if (bad) {
            CAM.diag(camDiag, '⚠ ' + bad, 'bad');
            if (setPanel) setPanel.classList.remove('hidden');   // 원인이 바로 보이게 펼쳐 둔다
        }
        refillDevices();
        // 장치가 꽂히거나 빠지면 목록을 갱신한다
        if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
            navigator.mediaDevices.addEventListener('devicechange', refillDevices);
        }
    }

    async function setCam(on) {
        if (!peer) return;
        if (on) {
            if (!CAM) { stateEl.textContent = '카메라 모듈을 불러오지 못했습니다'; return; }
            CAM.diag(camDiag, '카메라 여는 중…');
            try {
                camStream = await CAM.open({ deviceId: camSelect ? camSelect.value : '' });
            } catch (e) {
                // 예전에는 '권한이 없습니다' 한 줄로 끝나 원인을 못 봤다 — 실제 사유를 적는다
                CAM.diag(camDiag, '⚠ ' + (e.pulseReason || e.message), 'bad');
                return;
            }
            try { peer.addStream(camStream); } catch (e) { console.warn('addStream', e); }
            if (myCam) {
                myCam.classList.remove('hidden');
                const warn = await CAM.attach(myCam, camStream);
                CAM.diag(camDiag, (warn ? '⚠ ' + warn + ' · ' : '송신 중 · ') + CAM.describe(camStream), warn ? 'warn' : 'ok');
            }
            CAM.fillSelect(camSelect);     // 권한을 받은 뒤라 이제 카메라 이름이 보인다
            camOn = true;
        } else {
            if (camStream) {
                try { peer.removeStream(camStream); } catch (_) {}
                for (const t of camStream.getTracks()) t.stop();
                camStream = null;
            }
            if (myCam) { myCam.srcObject = null; myCam.classList.add('hidden'); }
            if (CAM) CAM.diag(camDiag, '카메라 꺼짐');
            camOn = false;
        }
        if (btnCam) {
            btnCam.classList.toggle('btn-primary', camOn);
            btnCam.classList.toggle('btn-secondary', !camOn);
            btnCam.textContent = camOn ? '📷 ON' : '📷 카메라';
        }
    }
    if (btnCam) btnCam.addEventListener('click', () => setCam(!camOn));

    btnMic.addEventListener('click', () => {
        if (!micStream) return;
        micOn = !micOn;
        for (const t of micStream.getAudioTracks()) t.enabled = micOn;
        btnMic.classList.toggle('btn-primary', micOn);
        btnMic.classList.toggle('btn-secondary', !micOn);
        btnMic.textContent = micOn ? '🎤 ON' : '🎤 마이크';
    });

    btnHangup.addEventListener('click', () => endCall(false));

    let ending = false;
    function endCall(remote) {
        if (ending) return; ending = true;
        stopFsEngine();
        follow.stop();
        motion.stop();
        if (session)     { try { session.destroy(); } catch (_) {} session = null; }
        if (peer)        { try { peer.destroy(); } catch (_) {} peer = null; }
        if (micStream)   { for (const t of micStream.getTracks()) t.stop(); micStream = null; }
        if (camStream)   { for (const t of camStream.getTracks()) t.stop(); camStream = null; }
        if (axisTx)      { try { axisTx.stop(); } catch (_) {} }
        if (elapsedTimer){ clearInterval(elapsedTimer); elapsedTimer = null; }
        if (socket)      { socket.emit('hangup'); socket.disconnect(); socket = null; }
        stateEl.textContent = remote ? 'BJ가 종료했습니다' : '종료됨';
        if (Dev && Dev.isConnected) Dev.send('L050I500');
        setTimeout(() => location.href = '/bj', 1500);
    }
})();
