/* 공개 라이브 시청자 측 */
(function () {
    const CFG = window.__WATCH__;
    if (!CFG) return;
    const $ = (id) => document.getElementById(id);
    const bjVideo = $('bj-video');
    const stateEl = $('w-state');
    const elapsedEl = $('w-elapsed');
    const viewerCntEl = $('w-viewer-count');
    const chatLog = $('chat-log');
    const chatInp = $('chat-input');
    const chatSend = $('chat-send');
    const btnLeave = $('btn-leave');

    const socket = io();
    let peer = null;
    let startMs = 0;
    let elapsedTimer = null;

    // ── 디바이스: 스트리머 제어 수신 ──
    const Dev = window.PulseDevice;
    const devStatusEl = $('w-dev-status');
    const devRecvEl = $('w-dev-recv');
    function renderDev(s) {
        if (!devStatusEl) return;
        devStatusEl.innerHTML = s.connected
            ? `<span style="color: var(--c-green); font-weight:600;">● 연결됨</span> · ${s.kind === 'serial' ? 'USB' : 'BLE'}`
            : '상단 메뉴에서 기기를 연결한 뒤 따라하기를 누르면 스트리머의 움직임을 따라갑니다.';
    }
    // ── 따라하기 — 기본 꺼짐. 시청자가 직접 켜야만 기기가 움직인다 ──
    const follow = window.PulseLiveUI.createFollow();
    if (devRecvEl) setInterval(() => { devRecvEl.textContent = follow.recv.toLocaleString(); }, 500);
    if (Dev) { renderDev(Dev.getStatus()); Dev.onChange(renderDev); }
    socket.on('bcast-tcode', ({ cmd }) => {
        follow.feed(cmd);        // 검증·속도 제한 후 Dev.sendRemote 로 나간다
    });

    // ── 스트리머 기기 조종 (시청자 → 스트리머) ──
    // 서버가 상태를 정한다(허용 여부 · 누가 조종 중인지). 여기서는 그대로 보여주고,
    // 조종권이 나(mine)일 때만 보낸다. 송신은 1:1 통화와 같은 axis_sender(33ms 병합·변화율 제한).
    const wcBox = $('wc-box'), wcState = $('wc-state'), wcReq = $('wc-req'), wcPanel = $('wc-panel');
    const wcSent = $('wc-sent'), wcInterp = $('wc-interp');
    const wcAxes = { L0: $('wc-L0'), R0: $('wc-R0'), R2: $('wc-R2') };
    let wc = { allow: false, mine: false, requested: false, holderNick: null }, wcTx = null;
    function wcEnsureTx() {
        if (wcTx || !window.PulseAxisSender) return wcTx;
        wcTx = window.PulseAxisSender.create({
            send: (line) => {
                if (!wc.mine || !socket.connected) return;
                socket.emit('bctl-tcode', { cmd: line });
                if (wcSent) wcSent.textContent = wcTx.sentCount.toLocaleString();
            },
            interp: wcInterp ? parseInt(wcInterp.value, 10) : 100,
        });
        return wcTx;
    }
    function wcRender(s) {
        wc = s || { allow: false, mine: false, requested: false, holderNick: null };
        if (!wcBox) return;
        wcBox.classList.toggle('hidden', !wc.allow);
        wcPanel.classList.toggle('hidden', !wc.mine);
        if (!wc.mine && wcTx) { wcTx.stop(); wcTx = null; }
        wcState.textContent = wc.mine ? '조종 중' : wc.requested ? '요청 보냄' : wc.holderNick ? (wc.holderNick + ' 님 조종 중') : '';
        wcReq.textContent = wc.mine ? '조종 그만하기' : wc.requested ? '요청 취소' : '조종 요청';
    }
    if (wcReq) wcReq.addEventListener('click', () => {
        socket.emit((wc.mine || wc.requested) ? 'bctl-cancel' : 'bctl-request');
    });
    Object.keys(wcAxes).forEach((k) => {
        const el = wcAxes[k]; if (!el) return;
        el.addEventListener('input', () => {
            const v = parseInt(el.value, 10);
            const lbl = $('wc-' + k + '-v'); if (lbl) lbl.textContent = v;
            if (!wc.mine) return;
            const tx = wcEnsureTx(); if (tx) tx.set(k, v);
        });
    });
    if (wcInterp) wcInterp.addEventListener('input', () => {
        const v = parseInt(wcInterp.value, 10);
        const lbl = $('wc-interp-v'); if (lbl) lbl.textContent = v;
        if (wcTx) wcTx.setInterp(v);
    });
    // 폰으로 조작 — 조종권이 나일 때만. 슬라이더와 같은 bctl-tcode 로 나간다
    const motion = window.PulseLiveMotion.create({
        send: (line) => socket.emit('bctl-tcode', { cmd: line }),
        block: () => !socket.connected ? '연결되면 켤 수 있습니다' : !wc.mine ? '조종권이 없습니다' : '',
    });
    socket.on('bctl-state', wcRender);
    socket.on('broadcast-paused', () => wcRender(null));    // 스트리머가 돌아오면 다시 꺼진 상태로 시작한다

    // ── 합류·재합류 ── 스트리머나 내 인터넷이 잠깐 끊겨도 이어서 본다
    const REJOIN_MS = 3000, REJOIN_MAX = 9;      // 서버가 스트리머를 기다리는 20초보다 조금 길게
    let joinedOnce = false, ended = false, rejoinN = 0, rejoinTimer = null, bcasterId = null;
    function join() {
        clearTimeout(rejoinTimer); rejoinTimer = null;
        if (!ended && socket.connected) socket.emit('viewer-join', { broadcasterUserId: CFG.bjUserId });
    }
    function scheduleRejoin() {
        if (ended || rejoinTimer) return;
        if (++rejoinN > REJOIN_MAX) { endWatch(true); return; }
        stateEl.innerHTML = '<span style="color: var(--c-yellow);">● 연결이 끊겨 다시 연결하는 중…</span>';
        rejoinTimer = setTimeout(join, REJOIN_MS);
    }
    function dropPeer() {
        const p = peer; peer = null;
        if (p) { try { p.destroy(); } catch (_) {} }
        clearInterval(elapsedTimer);
    }
    socket.on('connect', join);
    socket.on('disconnect', () => {
        wcRender(null);           // 서버에서 조종권도 풀린다
        if (!ended) stateEl.innerHTML = '<span style="color: var(--c-yellow);">● 연결이 끊겨 다시 연결하는 중…</span>';
    });
    socket.on('broadcast-paused', () => {
        stateEl.innerHTML = '<span style="color: var(--c-yellow);">● 스트리머가 다시 연결하는 중…</span>';
    });
    socket.on('broadcast-resumed', join);

    socket.on('viewer-ready', ({ broadcasterId, broadcasterName, mode }) => {
        const isVoice = (mode === 'voice');
        clearTimeout(rejoinTimer); rejoinTimer = null;
        dropPeer();
        joinedOnce = true;
        bcasterId = broadcasterId;
        stateEl.innerHTML = `<span style="color: var(--c-green); font-weight:600;">● LIVE</span> — ${broadcasterName}`
            + (isVoice ? ' <span class="text-faint" style="font-size:11px;">📻 음성 방송</span>' : '');
        // 음성 방송이면 검은 비디오 대신 안내 화면을 보여준다 (오디오는 그대로 재생)
        if (isVoice) {
            const ph = document.getElementById('w-voice-ph');
            if (ph) { ph.style.display = 'flex'; bjVideo.style.height = '0'; }
        }
        const p = peer = new SimplePeer({ initiator: false, trickle: true });
        peer.on('connect', () => { rejoinN = 0; });
        peer.on('signal', (d) => socket.emit('bcast-signal', { to: broadcasterId, data: d }));
        peer.on('stream', (stream) => {
            bjVideo.srcObject = stream;
            bjVideo.play().catch(()=>{});
            if (!startMs) startMs = Date.now();
            clearInterval(elapsedTimer);
            elapsedTimer = setInterval(() => {
                const s = Math.floor((Date.now() - startMs) / 1000);
                elapsedEl.textContent = `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
            }, 1000);
        });
        peer.on('close', () => { if (peer === p) { peer = null; scheduleRejoin(); } });
        peer.on('error', (e) => console.warn(e));
    });

    socket.on('bcast-signal', ({ from, data }) => { if (peer && from === bcasterId) try { peer.signal(data); } catch (_) {} });
    socket.on('viewer-count', ({ count }) => viewerCntEl.textContent = count);
    socket.on('broadcast-ended', () => endWatch(true));
    socket.on('viewer-failed', () => { if (joinedOnce) { scheduleRejoin(); return; } stateEl.innerHTML = '<span style="color: var(--c-pink);">⚠ BJ 오프라인</span>'; });
    socket.on('chat-msg', ({ text, sender, ts }) => {
        const div = document.createElement('div');
        div.style.marginBottom = '4px';
        const nameEl = document.createElement('span');
        nameEl.style.cssText = 'color: var(--c-pink); font-weight: 600;';
        nameEl.textContent = sender;          // textContent — XSS 차단
        const txtEl = document.createElement('span');
        txtEl.className = 'text-dim';
        txtEl.textContent = ' ' + text;
        div.append(nameEl, txtEl);
        chatLog.appendChild(div);
        chatLog.scrollTop = chatLog.scrollHeight;
    });

    /* ── 후원 ──────────────────────────────────────────────
     * 결제는 서버 API로만 이뤄지고, 알림은 서버가 방송 룸에 쏜다.
     * (클라이언트가 소켓으로 후원을 '주장'하는 경로는 없음 — 위조 방지) */
    const donateState = document.getElementById('donate-state');
    const donateMsg   = document.getElementById('donate-msg');

    document.querySelectorAll('.donate-amt').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const amount = parseInt(btn.dataset.amt, 10);
            if (!confirm(`${amount.toLocaleString()} Ruby를 후원할까요?`)) return;
            document.querySelectorAll('.donate-amt').forEach(b => b.disabled = true);
            donateState.textContent = '후원 처리 중…';
            try {
                const r = await fetch('/bj/donate', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-csrf-token': (document.querySelector('meta[name=csrf-token]') || {}).content || '',
                    },
                    body: JSON.stringify({ toBjUserId: CFG.bjUserId, amount, message: donateMsg.value.trim() }),
                });
                const j = await r.json();
                if (j.ok) {
                    donateState.innerHTML = '<span style="color:var(--c-green);">✓ 후원 완료 · 잔액 '
                        + Number(j.balance).toLocaleString() + ' Ruby</span>';
                    donateMsg.value = '';
                } else if (j.reason === 'INSUFFICIENT') {
                    donateState.innerHTML = '<span style="color:var(--c-pink);">잔액 부족 (보유 '
                        + Number(j.balance || 0).toLocaleString() + ')</span>';
                } else {
                    donateState.innerHTML = '<span style="color:var(--c-pink);">후원 실패: ' + (j.reason || '오류') + '</span>';
                }
            } catch (_) {
                donateState.innerHTML = '<span style="color:var(--c-pink);">네트워크 오류</span>';
            }
            document.querySelectorAll('.donate-amt').forEach(b => b.disabled = false);
        });
    });

    // 서버가 결제 확정 후 보내는 후원 알림 — 방송 룸 전원이 함께 본다
    socket.on('donation', ({ from, amount, message }) => {
        const div = document.createElement('div');
        div.style.cssText = 'margin:6px 0;padding:7px 9px;border-radius:7px;'
            + 'background:rgba(255,184,94,.12);border:1px solid rgba(255,184,94,.35);';
        const head = document.createElement('div');
        head.style.cssText = 'color:var(--c-yellow);font-weight:700;font-size:12px;';
        head.textContent = '💎 ' + from + ' 님이 ' + Number(amount).toLocaleString() + ' Ruby 후원!';
        div.appendChild(head);
        if (message) {
            const m = document.createElement('div');
            m.className = 'text-dim';
            m.style.fontSize = '11px';
            m.textContent = message;          // textContent — XSS 차단
            div.appendChild(m);
        }
        chatLog.appendChild(div);
        chatLog.scrollTop = chatLog.scrollHeight;
    });

    chatSend.addEventListener('click', sendChat);
    chatInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });
    function sendChat() {
        const text = chatInp.value.trim();
        if (!text) return;
        socket.emit('chat-msg', { broadcasterUserId: CFG.bjUserId, text, sender: CFG.myName });
        chatInp.value = '';
    }

    btnLeave.addEventListener('click', () => endWatch(false));

    function endWatch(remote) {
        if (ended) return;
        ended = true;
        clearTimeout(rejoinTimer);
        follow.stop();
        motion.stop();
        wcRender(null);
        dropPeer();
        socket.emit('viewer-leave');
        socket.disconnect();
        stateEl.textContent = remote ? '방송이 종료되었습니다' : '시청 종료';
        setTimeout(() => location.href = '/bj/live-lobby', 1500);
    }
})();
