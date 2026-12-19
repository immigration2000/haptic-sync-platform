/* BJ 공개 라이브 송출 (BJ 측, mesh 토폴로지) */
(function () {
    const CFG = window.__BROADCAST__;
    if (!CFG) return;

    const $ = (id) => document.getElementById(id);
    const myVideo   = $('my-video');
    const btnStart  = $('btn-start');
    const btnStop   = $('btn-stop');
    const bcStatus  = $('bc-status');
    const viewerCnt = $('viewer-count');
    const viewerListEl = $('viewer-list');
    const chatLog   = $('chat-log');
    const chatInp   = $('chat-input');
    const chatSend  = $('chat-send');

    const AUDIO = { echoCancellation:true, noiseSuppression:true, autoGainControl:true };
    let stream = null;
    let socket = null;
    const viewerPeers = new Map(); // viewerId → peer

    btnStart.addEventListener('click', async () => {
        // 방송 모드 — voice(음성방송·스푼형) | video(영상방송). 화면에서 고른 값.
        // 최종 확정은 서버가 서비스 태그로 검증해서 broadcast-ready로 돌려준다.
        const sel = document.querySelector('input[name="bcast-mode"]:checked');
        const wantMode = sel ? sel.value : 'video';

        if (wantMode === 'voice') {
            // 음성 방송은 카메라를 아예 요청하지 않는다 (불필요한 권한 요청 방지)
            try { stream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO }); }
            catch (e) { stream = null; }
        } else {
            // 카메라 → 실패 시 음성만 → 그것도 실패면 미디어 없이(디바이스 전용 송출).
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: AUDIO });
                myVideo.srcObject = stream;
            } catch (e) {
                try { stream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO }); if (stream) myVideo.srcObject = stream; }
                catch (e2) { stream = null; }
            }
        }
        socket = io();
        // 처음이든 재접속이든 연결될 때마다 방송을 (다시) 등록한다. 재접속이면 시청자가 다시 합류한다.
        socket.on('connect', () => {
            dropPeers();
            socket.emit('broadcast-start', { mode: wantMode });
        });
        socket.on('disconnect', () => {
            bcStatus.innerHTML = '<span style="color: var(--c-yellow);">● 연결이 끊겨 다시 연결하는 중…</span>';
        });
        socket.on('broadcast-taken', () => { cleanup(); bcStatus.textContent = '다른 창에서 방송을 시작해 이 창의 송출을 끝냈습니다'; });
        socket.on('broadcast-ready', (info) => {
            const mode = (info && info.mode) || wantMode;
            if (mode === 'voice') {
                myVideo.style.display = 'none';
                const ph = document.getElementById('voice-placeholder');
                if (ph) ph.style.display = 'flex';
            }
            bcStatus.innerHTML = '<span style="color: var(--c-green);">● 송출 중</span> — '
                + (mode === 'voice' ? '📻 음성 방송' : '📺 영상 방송') + ' · 시청자 대기 중';
            btnStart.classList.add('hidden');
            btnStop.classList.remove('hidden');
        });
        socket.on('viewer-incoming', ({ viewerId }) => addViewer(viewerId));
        socket.on('viewer-count', ({ count }) => viewerCnt.textContent = count);
        socket.on('bcast-signal', ({ from, data }) => {
            const p = viewerPeers.get(from);
            if (p) try { p.signal(data); } catch (_) {}
        });
        socket.on('viewer-left', ({ viewerId }) => removeViewer(viewerId));
        socket.on('chat-msg', ({ text, sender, ts }) => appendChat(sender, text, ts));

        // 후원 알림 — 서버가 결제 확정 후 방송 룸에 발송 (위조 불가)
        socket.on('donation', ({ from, amount, message }) => {
            appendChat('💎 후원', `${from} 님이 ${Number(amount).toLocaleString()} Ruby!` + (message ? ` — ${message}` : ''), Date.now());
        });
        socket.on('broadcast-ready', () => enableDeviceControl());
        socket.on('bctl-state', bctlRender);
        // 고른 시청자의 명령 → 내 기기. 서버가 조종권·형식을 확인했어도 원격 입력이므로 sendRemote 로 한 번 더 검증한다.
        socket.on('bctl-tcode', ({ cmd }) => {
            if (!bctl.allow || !bctl.holder || !Dev || !Dev.isConnected) return;
            const n = Dev.sendRemote(cmd);
            if (n) { bctlRecv += n; if (bctlRecvEl) bctlRecvEl.textContent = bctlRecv.toLocaleString(); }
        });
    });

    btnStop.addEventListener('click', () => {
        motion.stop();
        link.set(false);                  // 중앙 복귀 신호는 방송을 끝내기 전에 보내야 시청자에게 간다
        if (socket) socket.emit('broadcast-stop');
        cleanup();
    });

    function dropPeers() {
        const old = Array.from(viewerPeers.values());
        viewerPeers.clear();
        for (const p of old) try { p.destroy(); } catch(_){}
        renderViewerList();
    }
    function addViewer(viewerId) {
        removeViewer(viewerId);          // 재합류 — 옛 연결을 먼저 닫는다
        const peer = new SimplePeer({ initiator: true, trickle: true, stream: stream || undefined });
        viewerPeers.set(viewerId, peer);
        peer.on('signal', (d) => socket.emit('bcast-signal', { to: viewerId, data: d }));
        // 옛 연결이 늦게 닫히면서 새 연결을 지우지 않게 자기 것일 때만
        const gone = () => { if (viewerPeers.get(viewerId) === peer) removeViewer(viewerId); };
        peer.on('close', gone);
        peer.on('error', gone);
        renderViewerList();
    }
    function removeViewer(viewerId) {
        const p = viewerPeers.get(viewerId);
        if (p) try { p.destroy(); } catch(_){}
        viewerPeers.delete(viewerId);
        renderViewerList();
    }
    function renderViewerList() {
        if (!viewerPeers.size) { viewerListEl.textContent = '없음'; return; }
        viewerListEl.innerHTML = Array.from(viewerPeers.keys()).map(id => `• ${id.slice(0,8)}`).join('<br>');
    }

    // Chat
    chatSend.addEventListener('click', sendChat);
    chatInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });
    function sendChat() {
        const text = chatInp.value.trim();
        if (!text || !socket) return;
        socket.emit('chat-msg', { broadcasterUserId: CFG.userId, text, sender: CFG.name });
        chatInp.value = '';
    }
    function appendChat(sender, text, ts) {
        const div = document.createElement('div');
        div.style.marginBottom = '6px';
        const nameEl = document.createElement('span');
        nameEl.style.cssText = 'color: var(--c-pink); font-weight: 600;';
        nameEl.textContent = sender;          // textContent — XSS 차단
        const txtEl = document.createElement('span');
        txtEl.className = 'text-dim';
        txtEl.textContent = ' ' + text;
        div.append(nameEl, txtEl);
        chatLog.appendChild(div);
        chatLog.scrollTop = chatLog.scrollHeight;
    }

    // ── 디바이스 제어 (시청자 전원에게 TCode 브로드캐스트) ──
    const devPanel = $('bcast-device');
    const bdLog = $('bd-log');
    const interpEl = $('bd-interp');
    const bdAxes = { L0: $('bd-L0'), R0: $('bd-R0'), R2: $('bd-R2') };
    let interp = 100, broadcasting = false;

    function enableDeviceControl() {
        broadcasting = true;
        if (typeof bsPlay !== 'undefined' && bsPlay) bsPlay.disabled = !scriptAxes;
        if (devPanel) { devPanel.style.opacity = '1'; devPanel.style.pointerEvents = 'auto'; }
        if (bctlCard) { bctlCard.style.opacity = '1'; bctlCard.style.pointerEvents = 'auto'; }
        link.render();
    }
    const Dev = window.PulseDevice;   // 스트리머 본인 디바이스 (우상단에서 연결)
    const bdDevEl = $('bd-dev');
    function renderBdDev(s) {
        if (!bdDevEl) return;
        bdDevEl.innerHTML = s.connected
            ? `<span style="color: var(--c-green); font-weight:600;">● 본인 디바이스 연결됨</span> · ${s.kind === 'serial' ? 'USB' : 'BLE'} — 송신이 본인 기기에도 재생됩니다.`
            : '💡 우상단에서 <strong>본인 디바이스를 연결</strong>하면 같은 동작이 본인 기기에도 재생됩니다(미리보기).';
    }
    if (Dev) { renderBdDev(Dev.getStatus()); Dev.onChange(renderBdDev); }
    function sendTcode(cmd) {
        if (!broadcasting || !socket || !socket.connected) return;   // 끊긴 동안 쌓였다가 한꺼번에 나가지 않게
        socket.emit('bcast-tcode', { cmd });                 // 시청자 전원
        if (Dev && Dev.isConnected) { try { Dev.send(cmd); } catch (_) {} }  // 본인 디바이스도 같이
        logCmd(cmd);
    }
    function broadcastAxis(axis, pos) { sendTcode(`${axis}${String(pos).padStart(2,'0')}I${interp}`); }
    function logCmd(cmd) {
        if (!bdLog) return;
        const line = document.createElement('div'); line.textContent = '→ ' + cmd;
        bdLog.appendChild(line);
        while (bdLog.children.length > 5) bdLog.removeChild(bdLog.firstChild);
    }
    if (interpEl) interpEl.addEventListener('input', () => { interp = parseInt(interpEl.value, 10); $('bd-interp-v').textContent = interp; });
    Object.keys(bdAxes).forEach(k => {
        const el = bdAxes[k]; if (!el) return;
        el.addEventListener('input', () => { const v = parseInt(el.value, 10); $('bd-' + k + '-v').textContent = v; broadcastAxis(k, v); });
    });
    const DKEYS = { ArrowUp:['L0',+5], ArrowDown:['L0',-5], ArrowLeft:['R0',-5], ArrowRight:['R0',+5], KeyW:['R2',+5], KeyS:['R2',-5] };
    document.addEventListener('keydown', (e) => {
        if (!broadcasting) return;
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        const m = DKEYS[e.code]; if (!m) return;
        e.preventDefault();
        const [k, d] = m, el = bdAxes[k]; if (!el) return;
        const v = Math.max(0, Math.min(99, parseInt(el.value, 10) + d));
        el.value = v; $('bd-' + k + '-v').textContent = v; broadcastAxis(k, v);
    });

    // ── 내 기기 신호 보내기 (입력 기기 → 시청자 전원) ──
    const link = window.PulseLiveUI.createSend({
        send: (cmd) => { socket.emit('bcast-tcode', { cmd }); logCmd(cmd); },
        ready: () => !!(broadcasting && socket && socket.connected),
        waitText: '송출을 시작하면 켤 수 있습니다',
    });
    // 폰으로 조작 — 폰 센서 → '따라하기'를 켠 시청자 전원
    const motion = window.PulseLiveMotion.create({
        send: (cmd) => { socket.emit('bcast-tcode', { cmd }); logCmd(cmd); },
        block: () => !(broadcasting && socket && socket.connected) ? '송출을 시작하면 켤 수 있습니다'
                   : link.on ? '내 기기 신호를 보내는 중입니다 — 먼저 중지하세요' : '',
    });

    // ── 시청자 조종 (시청자 → 내 기기) ──────────────────────────
    // 기본 꺼짐. 서버가 상태(허용·조종자·요청 목록)를 갖고, 여기서는 보여주고 고르기만 한다.
    // 조종이 끝나는 순간(끄기·거두기·조종자 교체·나감) 내 기기는 가운데로 — 시청자가 밀어둔 위치에 머물지 않게.
    const bctlCard = $('bctl-card'), bctlAllowEl = $('bctl-allow'), bctlBody = $('bctl-body');
    const bctlHolderEl = $('bctl-holder'), bctlRevokeEl = $('bctl-revoke'), bctlReqsEl = $('bctl-reqs');
    const bctlRecvEl = $('bctl-recv'), bctlDevWarn = $('bctl-dev-warn');
    let bctl = { allow: false, holder: null, requests: [] }, bctlRecv = 0;
    function centerOwnDevice() {
        if (Dev && Dev.isConnected) { try { Dev.send('L050I300 R050I300 R150I300 R250I300'); } catch (_) {} }   // 드라이버 idle 과 같은 4축 한 줄
    }
    function bctlRender(s) {
        const prevHolder = bctl.holder && bctl.holder.viewerId;
        bctl = s || { allow: false, holder: null, requests: [] };
        const nowHolder = bctl.holder && bctl.holder.viewerId;
        if (prevHolder && prevHolder !== nowHolder) centerOwnDevice();
        if (bctlAllowEl) bctlAllowEl.checked = !!bctl.allow;
        if (bctlBody) bctlBody.classList.toggle('hidden', !bctl.allow);
        if (bctlHolderEl) bctlHolderEl.textContent = bctl.holder ? bctl.holder.nick : '없음';
        if (bctlRevokeEl) bctlRevokeEl.classList.toggle('hidden', !bctl.holder);
        if (bctlReqsEl) {
            bctlReqsEl.textContent = '';
            if (!bctl.requests.length) bctlReqsEl.textContent = '아직 없음';
            bctl.requests.forEach((r) => {
                const row = document.createElement('div');
                row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;';
                const name = document.createElement('span');
                name.textContent = r.nick;             // textContent — XSS 차단
                const btn = document.createElement('button');
                btn.type = 'button'; btn.className = 'btn btn-secondary btn-sm'; btn.textContent = '조종 맡기기';
                btn.addEventListener('click', () => { if (socket) socket.emit('bctl-grant', { viewerId: r.viewerId }); });
                row.append(name, btn);
                bctlReqsEl.appendChild(row);
            });
        }
        renderBctlDev();
    }
    function renderBctlDev() {
        if (bctlDevWarn) bctlDevWarn.classList.toggle('hidden', !!(Dev && Dev.isConnected));
    }
    if (Dev) Dev.onChange(renderBctlDev);
    if (bctlAllowEl) bctlAllowEl.addEventListener('change', () => {
        if (socket) socket.emit('bctl-allow', { on: bctlAllowEl.checked });
    });
    if (bctlRevokeEl) bctlRevokeEl.addEventListener('click', () => { if (socket) socket.emit('bctl-revoke'); });

    // ── 스크립트 재생 ─────────────────────────────────────────
    // 슬라이더를 손으로 움직이는 대신 funscript가 값을 만든다.
    // **나가는 경로는 슬라이더와 완전히 같다** — sendTcode() → bcast-tcode.
    // 그래서 시청자 쪽은 아무것도 안 바꿔도 된다.
    const bsFile = $('bs-file'), bsPlay = $('bs-play'), bsStop = $('bs-stop');
    const bsState = $('bs-state'), bsTime = $('bs-time');
    let scriptAxes = null, scriptEngine = null, scriptEndMs = 0, bsTimer = null;

    // 엔진은 <video>의 currentTime으로 시간을 읽는다. 라이브에는 영상이 없으므로
    // 같은 모양의 시계를 만들어 넣는다 (엔진은 이 세 가지만 본다).
    const clock = {
        _startedAt: 0, _pausedAt: 0, _paused: true,
        get paused() { return this._paused; },
        get ended()  { return false; },
        get currentTime() {
            return this._paused ? this._pausedAt : (performance.now() - this._startedAt) / 1000;
        },
        start() { this._startedAt = performance.now(); this._paused = false; },
        stop()  { this._pausedAt = 0; this._paused = true; },
    };

    function readFileText(f) {
        return new Promise((resolve) => {
            const r = new FileReader();
            r.onload  = () => resolve(String(r.result || ''));
            r.onerror = () => resolve('');
            r.readAsText(f);
        });
    }

    if (bsFile) bsFile.addEventListener('change', async () => {
        const FS = window.PulseFunscript;
        stopScript();
        scriptAxes = null; scriptEndMs = 0;
        const files = Array.from(bsFile.files || []);
        if (!files.length || !FS) { bsState.textContent = '파일 없음'; bsPlay.disabled = true; return; }

        const axes = {};
        for (const f of files) {
            let json = null;
            try { json = JSON.parse(await readFileText(f)); } catch (_) { continue; }
            // 축 판정·진폭 계산은 엔진 쪽 함수를 그대로 쓴다 (따로 구현하면 갈라진다)
            const ax = FS.buildAxis(json && json.actions, f.name);
            if (!ax) continue;
            axes[FS.axisFromFilename(f.name)] = ax;
            const last = ax.actions[ax.actions.length - 1];
            if (last && last.at > scriptEndMs) scriptEndMs = last.at;
        }
        const keys = Object.keys(axes);
        if (!keys.length) { bsState.textContent = '읽을 수 없는 파일'; bsPlay.disabled = true; return; }
        scriptAxes = axes;
        bsState.textContent = keys.join('·') + ' · ' + Math.round(scriptEndMs / 1000) + '초';
        bsPlay.disabled = !broadcasting;
    });

    function playScript() {
        const FS = window.PulseFunscript;
        if (!FS || !scriptAxes || !broadcasting) return;
        stopScript();
        for (const k of Object.keys(scriptAxes)) scriptAxes[k].index = 0;
        clock.start();
        scriptEngine = new FS.MultiAxisEngine({
            video: clock,
            axes: scriptAxes,
            sendOnce: true,
            // 성형은 하지 않는다 — 시청자마다 자기 강도·범위 설정이 따로 있다.
            // (shape 없이 intensity 1이면 shapeStroke가 원본 값을 그대로 돌려준다)
            onCommand: (cmd) => sendTcode(cmd),
        });
        scriptEngine.start();
        bsPlay.classList.add('hidden');
        bsStop.classList.remove('hidden');
        bsTimer = setInterval(() => {
            const t = clock.currentTime;
            bsTime.textContent = t.toFixed(1) + 's / ' + (scriptEndMs / 1000).toFixed(1) + 's';
            if (scriptEndMs && t * 1000 > scriptEndMs) stopScript();
        }, 200);
    }

    function stopScript() {
        if (bsTimer) { clearInterval(bsTimer); bsTimer = null; }
        if (scriptEngine) { try { scriptEngine.stop(); } catch (_) {} scriptEngine = null; }
        clock.stop();
        if (bsPlay) { bsPlay.classList.remove('hidden'); bsPlay.disabled = !(scriptAxes && broadcasting); }
        if (bsStop) bsStop.classList.add('hidden');
        if (bsTime) bsTime.textContent = '';
    }

    if (bsPlay) bsPlay.addEventListener('click', playScript);
    if (bsStop) bsStop.addEventListener('click', () => { stopScript(); sendTcode('L050I500'); });

    function cleanup() {
        stopScript();                     // 송출을 끊으면 스크립트도 멈춘다
        motion.stop();
        link.set(false);
        dropPeers();
        if (stream) for (const t of stream.getTracks()) t.stop();
        stream = null;
        // 바로 끊으면 서버가 방금 보낸 broadcast-stop 을 버린다(같은 묶음으로 도착하면 '끊긴 뒤 온 패킷' 취급)
        // → 시청자가 20초 동안 '다시 연결하는 중' 에 머문다. 조금 뒤에 끊는다.
        const s = socket;
        socket = null;
        if (s) { s.off(); setTimeout(() => s.disconnect(), 500); }
        broadcasting = false;
        link.render();
        if (devPanel) { devPanel.style.opacity = '0.5'; devPanel.style.pointerEvents = 'none'; }
        bctlRender(null);                 // 조종 중이었으면 내 기기를 가운데로
        if (bctlCard) { bctlCard.style.opacity = '0.5'; bctlCard.style.pointerEvents = 'none'; }
        btnStart.classList.remove('hidden');
        btnStop.classList.add('hidden');
        bcStatus.textContent = '송출 종료';
        viewerCnt.textContent = '0';
        renderViewerList();
    }

    window.addEventListener('beforeunload', () => { if (socket) socket.emit('broadcast-stop'); });
})();
