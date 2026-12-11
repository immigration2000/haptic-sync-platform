/**
 * 스트리머의 지금 상태 — 소켓 메모리가 기준이다.
 *
 * DB 의 bj_profiles.is_online 하나로 '통화 대기'와 '공개 방송'을 같이 적어서, 방송만 하는 스트리머가
 * 통화 목록에 온라인으로 뜨고, 방송을 끝내면 통화 대기 중인데 오프라인으로 떴다 (2026-12-12).
 *   ready = 지금 통화를 걸 수 있다 · busy = 통화 중 · live = 공개 방송 중 (ready/busy 와 겹칠 수 있다)
 */
let probe = () => ({ ready: false, busy: false, live: false });

module.exports = {
    /** bj_signaling 이 조회 함수를 넣어준다 */
    set: (fn) => { probe = fn; },
    get: (userId) => probe(userId),

    /** 목록 카드용 — is_online(통화 가능)을 실제 상태로 바꾸고 state 를 붙여 앞으로 정렬한다
     *  state: ready | live | busy | off */
    decorate(list) {
        const rank = { ready: 0, live: 1, busy: 2, off: 3 };
        return list.map((b) => {
            const p = probe(b.id);
            const state = p.ready ? 'ready' : p.live ? 'live' : p.busy ? 'busy' : 'off';
            return Object.assign({}, b, { is_online: p.ready ? 1 : 0, is_live: p.live, state });
        }).sort((a, b) => rank[a.state] - rank[b.state]);
    },
};
