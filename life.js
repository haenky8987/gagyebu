/* 우리집 — 홈 · 캘린더 · 부동산 · 결제 자동입력 설치 (app.js 가 init 으로 도구를 넘겨줌) */
(function () {
  'use strict';
  var X; // app.js 에서 받은 도구
  var data = null; // { events, notes, properties, contracts, scans }
  var view = { calYm: '', calDay: '', calType: 'all', calMode: 'month', calYear: 0, estateMode: 'units', estateYear: new Date().getFullYear(), loading: false };

  var TYPES = [
    { id: '부동산', color: 'var(--c1)', icon: '🏠' },
    { id: '부동산 준비', color: 'var(--c7)', icon: '📝' },
    { id: '주요일정', color: 'var(--c2)', icon: '⭐' },
    { id: '여행', color: 'var(--c3)', icon: '✈️' },
    { id: '기념일', color: 'var(--c5)', icon: '🎉' },
    { id: '세금', color: 'var(--c4)', icon: '🧾' },
    { id: '계약', color: 'var(--c8)', icon: '📄' },
    { id: '기타', color: 'var(--c0)', icon: '•' }
  ];
  var TYPE_BY = {}; TYPES.forEach(function (t) { TYPE_BY[t.id] = t; });
  var TAX_BY_MONTH = { 1: '부가세', 2: '사업장현황신고', 5: '종소세', 7: '재산세', 9: '재산세·합산배제', 11: '종소세 중간예납', 12: '종부세' };
  /** 매년 반복되는 세금 일정 (기한이 토·일이면 월요일로 미룸, 공휴일은 홈택스에서 확인) */
  var TAX_FIXED = [
    { m: 2, from: 1, to: 10, title: '주택임대사업자 사업장현황신고', memo: '전년도 임대수입 신고 · 홈택스 · 2/1~2/10' },
    { m: 5, from: 1, to: 31, title: '종합소득세 신고·납부', memo: '전년도 소득 (임대소득 포함) · 홈택스 · 5/1~5/31 (성실신고확인대상은 6/30까지)' },
    { m: 7, from: 16, to: 31, title: '재산세 납부 (주택 1/2 · 건축물)', memo: '위택스 · 7/16~7/31' },
    { m: 9, from: 16, to: 30, title: '재산세 납부 (주택 1/2 · 토지)', memo: '위택스 · 9/16~9/30' },
    { m: 9, from: 16, to: 30, title: '종부세 합산배제 신고 (임대주택)', memo: '임대주택을 종합부동산세에서 빼려면 신고 · 홈택스 · 9/16~9/30' },
    { m: 11, from: 1, to: 30, title: '종합소득세 중간예납 납부', memo: '고지서 금액 납부 · 11/30까지' },
    { m: 12, from: 1, to: 15, title: '종합부동산세 납부', memo: '홈택스 · 12/1~12/15' }
  ];
  function bizDay(y, m, d) { // 토·일이면 다음 월요일
    var dt = new Date(y, m - 1, d), w = dt.getDay();
    if (w === 6) dt.setDate(dt.getDate() + 2); else if (w === 0) dt.setDate(dt.getDate() + 1);
    return X.ymd(dt);
  }
  var taxCache = {};
  function taxEvents(y) {
    if (taxCache[y]) return taxCache[y];
    var out = [];
    TAX_FIXED.forEach(function (t, i) {
      var start = y + '-' + pad(t.m) + '-' + pad(t.from), end = bizDay(y, t.m, t.to);
      out.push({ id: 'tx_s_' + y + '_' + i, date: start, ym: start.slice(0, 7), type: '세금', title: t.title + ' 시작', memo: t.memo, fixedTax: true });
      out.push({ id: 'tx_e_' + y + '_' + i, date: end, ym: end.slice(0, 7), type: '세금', title: t.title + ' 마감', memo: t.memo, fixedTax: true });
    });
    return (taxCache[y] = out);
  }
  var SHORTCUT_URL = 'shortcut/%EA%B0%80%EA%B3%84%EB%B6%80%EA%B2%B0%EC%A0%9C.shortcut';

  function typeOf(id) { return TYPE_BY[id] || TYPE_BY['기타']; }
  function E(s) { return X.esc(s); }
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { return X.today(); }
  function addDays(ds, n) { var p = ds.split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2] + n); return X.ymd(d); }
  function dayDiff(a, b) { // b - a (일)
    var pa = a.split('-'), pb = b.split('-');
    return Math.round((new Date(+pb[0], +pb[1] - 1, +pb[2]) - new Date(+pa[0], +pa[1] - 1, +pa[2])) / 86400000);
  }
  function dday(ds) { var n = dayDiff(today(), ds); return n === 0 ? 'D-DAY' : n > 0 ? 'D-' + n : 'D+' + (-n); }
  function shortDate(ds) { var p = ds.split('-'); return (+p[1]) + '.' + (+p[2]); }
  function yDate(ds) { var p = ds.split('-'); return p[0].slice(2) + '.' + (+p[1]) + '.' + (+p[2]); }
  function ymLabel(ym) { var p = ym.split('-'); return p[0] + '년 ' + (+p[1]) + '월'; }
  function eok(n) { // 보증금 표기: 2억 3,000만
    n = Number(n) || 0; if (!n) return '0';
    var e = Math.floor(n / 100000000), m = Math.round((n % 100000000) / 10000);
    return (e ? e + '억' : '') + (m ? (e ? ' ' : '') + m.toLocaleString('ko-KR') + '만' : '') + (!e && !m ? n.toLocaleString('ko-KR') : '');
  }
  function man(n) { n = Number(n) || 0; return n >= 10000 && n % 10000 === 0 ? (n / 10000).toLocaleString('ko-KR') + '만' : n.toLocaleString('ko-KR'); }

  // ───────────── 데이터 ─────────────
  function load() { if (!data) data = X.LS.get('life', null); return data; }
  function sync() {
    if (!X.configured()) return Promise.resolve();
    var p = X.isDemo() ? Promise.resolve(Demo()) : X.api('life');
    return p.then(function (d) {
      data = { events: d.events || [], notes: d.notes || [], properties: d.properties || [], contracts: d.contracts || [], scans: d.scans || [], contractSince: d.contractSince || '' };
      X.LS.set('life', data);
      view.lifeError = '';
    }).catch(function (e) { view.lifeError = e.message || String(e); }) // 서버가 옛 버전이어도 가계부 동기화는 계속
      .then(syncAi);
  }
  // ───────────── AI 비서 우편함 ─────────────
  var AI_ST = { '대기': ['wait', '처리 대기'], '처리중': ['wait', '처리 중'], '완료': ['ok', '완료'], '확인필요': ['warn', '확인 필요'], '실패': ['err', '못 했어요'] };
  function aiList() { return X.LS.get('aiReqs', []); }
  function syncAi() {
    if (!X.configured() || X.isDemo()) return Promise.resolve();
    return X.api('aiList', { limit: 40 }).then(function (r) { X.LS.set('aiReqs', r.requests || []); view.aiError = ''; })
      .catch(function (e) { view.aiError = e.message || String(e); });
  }
  function aiItem(r, full) {
    var st = AI_ST[r.status] || ['wait', r.status || '대기'];
    return '<div class="aiq"><div class="aiq-h"><span class="aist ' + st[0] + '">' + E(st[1]) + '</span><span class="faint">' + E(String(r.at || '').replace('T', ' ').slice(5, 16)) + ' · ' + E(r.user || '') + '</span>' +
      (full && r.status === '대기' ? '<button class="link" data-aicancel="' + E(r.id) + '">취소</button>' : '') + '</div>' +
      '<div class="aiq-t">' + E(r.text) + '</div>' +
      (r.reply ? '<div class="aiq-r">🤖 ' + E(r.reply) + '</div>' : '') + '</div>';
  }
  function aiCardHtml() {
    var list = aiList();
    var pending = list.filter(function (r) { return r.status === '대기' || r.status === '처리중'; }).length;
    return '<div class="card aicard" id="aiCard"><div class="card-h"><h3>🤖 AI 비서에게 맡기기</h3>' + (list.length ? '<button class="link" id="aiAll">전체 보기 ›</button>' : '') + '</div>' +
      '<textarea id="aiText" rows="2" placeholder="예) 어제 이마트 핸니카드 8만 3천원 / 302호 1월 월세 들어왔어 / 다음 달 15일 세무사 미팅"></textarea>' +
      '<div class="ai-row"><button class="mic" id="aiMic" type="button" aria-label="말로 입력"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/></svg><span>말로 하기</span></button>' +
      '<span class="faint grow">' + (pending ? '⏳ 대기 ' + pending + '건 · ' : '') + '30분 안에 정리돼요</span><button class="btn primary small" id="aiSend">보내기</button></div>' +
      (view.aiError ? '<p class="faint">AI 비서 연결 오류: ' + E(view.aiError) + '</p>' : '') +
      list.slice(0, 3).map(function (r) { return aiItem(r, false); }).join('') + '</div>';
  }
  function bindAiCard() {
    var b = $('#aiSend'); if (!b) return;
    b.onclick = function () {
      var t = $('#aiText').value.trim();
      if (!t) { X.toast('맡길 내용을 적어 주세요'); return; }
      if (X.isDemo()) { X.toast('데모에서는 보낼 수 없어요'); return; }
      b.disabled = true; b.textContent = '보내는 중…';
      X.api('aiAsk', { user: X.cfg.user, text: t }).then(function (r) {
        var list = aiList(); list.unshift(r.request); X.LS.set('aiReqs', list);
        X.toast('AI 비서에게 맡겼어요. 30분 안에 처리돼요'); X.render();
      }).catch(function (e) { X.toast('보내기 실패: ' + e.message, 4000); b.disabled = false; b.textContent = '보내기'; });
    };
    var a = $('#aiAll'); if (a) a.onclick = openAiList;
    var mic = $('#aiMic'); if (mic) mic.onclick = toggleVoice;
  }
  // ── 말로 입력 (브라우저 음성 인식, 안 되면 키보드 받아쓰기 안내) ──
  var rec = null;
  function toggleVoice() {
    var ta = $('#aiText'), mic = $('#aiMic');
    if (rec) { rec.stop(); return; }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var fallback = function (msg) {
      ta.focus();
      X.toast(msg || '키보드 왼쪽 아래 🎤 버튼을 누르고 말해 주세요', 4000);
    };
    if (!SR) { fallback(); return; }
    try {
      rec = new SR();
    } catch (e) { rec = null; fallback(); return; }
    rec.lang = 'ko-KR';
    rec.interimResults = true;
    rec.continuous = false;
    var base = ta.value ? ta.value.replace(/\s*$/, ' ') : '';
    rec.onresult = function (ev) {
      var t = '';
      for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
      ta.value = base + t;
    };
    rec.onerror = function (ev) {
      var denied = ev.error === 'not-allowed' || ev.error === 'service-not-allowed';
      rec = null; mic.classList.remove('on');
      fallback(denied ? '마이크 권한이 없어요. 키보드의 🎤 받아쓰기로 말해 주세요' : null);
    };
    rec.onend = function () {
      rec = null; mic.classList.remove('on'); mic.querySelector('span').textContent = '말로 하기';
      if (ta.value.trim()) X.toast('다 들었어요. 내용을 확인하고 보내기를 누르세요');
    };
    try {
      rec.start();
      mic.classList.add('on'); mic.querySelector('span').textContent = '듣는 중… (누르면 멈춤)';
    } catch (e) { rec = null; fallback(); }
  }
  function openAiList() {
    var m = $('#modal');
    function draw() {
      m.innerHTML = '<div class="sheet"><div class="sheet-head"><h2>🤖 AI 비서 요청</h2><button class="x" id="qClose">✕</button></div>' +
        '<p class="muted" style="margin-top:-4px">맥의 Claude AI 비서가 30분마다 확인해서 처리하고 답을 남겨요. "확인 필요"는 내용이 애매해서 다시 물어본 거예요. 아래 칸에 답을 적어 새로 보내 주세요.</p>' +
        (aiList().length ? aiList().map(function (r) { return aiItem(r, true); }).join('') : '<div class="empty small">아직 요청이 없어요</div>') + '</div>';
      m.classList.remove('hidden');
      $('#qClose').onclick = function () { X.closeModal(); X.render(); };
      m.onclick = function (ev) { if (ev.target === m) { X.closeModal(); X.render(); } };
      $$('[data-aicancel]').forEach(function (c) {
        c.onclick = function () {
          if (!confirm('이 요청을 취소할까요?')) return;
          X.api('aiCancel', { id: c.dataset.aicancel }).then(function () {
            X.LS.set('aiReqs', aiList().filter(function (r) { return r.id !== c.dataset.aicancel; })); draw(); X.toast('취소했어요');
          }).catch(function (e) { X.toast(e.message, 3500); });
        };
      });
    }
    draw();
    syncAi().then(function () { if ($('#qClose')) draw(); });
  }
  function events() { return (load() || {}).events || []; }
  function props() { return (load() || {}).properties || []; }
  function contracts() { return (load() || {}).contracts || []; }
  function noteOf(ym) { return ((load() || {}).notes || []).filter(function (n) { return n.ym === ym; })[0] || null; }

  /** 호실별 계약: 지금 계약(cur) · 다음 계약(next) · 지난 계약(past) */
  function unitContracts(unit, at) {
    at = at || today();
    var list = contracts().filter(function (c) { return c.unit === unit; }).sort(function (a, b) { return (a.start || '') < (b.start || '') ? -1 : 1; });
    var cur = null, next = null, past = [];
    list.forEach(function (c) {
      if (c.start && c.start > at) { if (!next || c.start < next.start) next = c; }
      else if (!c.end || c.end >= at) cur = c; // 가장 늦게 시작한 계약이 현재
      else past.push(c);
    });
    return { cur: cur, next: next, past: past, all: list };
  }
  function monthlyDue(c) { // 매달 받을 돈 (월세+관리비+주차비+부가세)
    if (!c) return 0;
    var r = Number(c.rent) || 0;
    return r + (Number(c.mgmt) || 0) + (Number(c.parking) || 0) + (c.vat === 'Y' ? Math.round(r * 0.1) : 0);
  }
  function contractAt(unit, ym) { // 그 달에 유효한 계약 (그 달 중순 기준)
    return unitContracts(unit, ym + '-15').cur;
  }
  function rentReceived(unit, ym) {
    var y = Number(ym.slice(0, 4));
    return X.getYear(y).filter(function (t) { return t.kind === '수입' && t.big === '임대수익' && t.sub === unit && t.date.slice(0, 7) === ym; })
      .reduce(function (s, t) { return s + t.amount; }, 0);
  }

  /** 계약서에서 자동으로 만들어지는 일정 (입주 · 만기 · 재계약 확인) */
  /** 다음 계약이 만기 전에 시작하면 그 전날을 실제 종료일로 봄 */
  function followerOf(c) {
    return contracts().filter(function (x) { return x.unit === c.unit && x.id !== c.id && x.start && c.start && x.start > c.start && (!c.end || x.start <= addDays(c.end, 1)); })
      .sort(function (a, b) { return a.start < b.start ? -1 : 1; })[0] || null;
  }
  function effEnd(c) { var f = followerOf(c); return f && c.end && f.start <= c.end ? addDays(f.start, -1) : c.end; }
  function derivedEvents() {
    var out = [];
    contracts().forEach(function (c) {
      var who = c.unit + (c.tenant ? ' ' + c.tenant : '');
      var f = followerOf(c), end = effEnd(c);
      if (c.start) out.push({ id: 'k_s_' + c.id, date: c.start, ym: c.start.slice(0, 7), type: '계약', title: who + ' 계약 시작' + (c.kind ? ' (' + c.kind + ')' : ''), derived: c.id });
      if (end) {
        out.push({ id: 'k_e_' + c.id, date: end, ym: end.slice(0, 7), type: '계약', title: who + (end !== c.end ? ' 퇴거 (새 계약 시작 전날)' : ' 계약 만기'), derived: c.id });
        if (!f) {
          var remind = addDays(end, -60);
          out.push({ id: 'k_r_' + c.id, date: remind, ym: remind.slice(0, 7), type: '계약', title: c.unit + (/단기/.test(c.kind || '') ? ' 퇴거 준비 · 다음 세입자 구하기 (2달 전)' : ' 재계약 의사 확인 (만기 2달 전)'), derived: c.id });
        }
      }
    });
    // 같은 날 같은 호실 '만기'와 다음 계약 '시작'이 이어지면 만기만 남기지 않고 둘 다 보여줌
    return out;
  }
  function allEvents() {
    var y = new Date().getFullYear(), cy = Number((view.calYm || today()).slice(0, 4)), tax = [];
    for (var k = Math.min(y, cy) - 1; k <= Math.max(y, cy) + 1; k++) tax = tax.concat(taxEvents(k));
    return events().concat(derivedEvents(), tax);
  }
  function upcoming(n, days) {
    var t = today(), lim = addDays(t, days || 60);
    return allEvents().filter(function (e) { return e.date && e.date >= t && e.date <= lim && e.done !== 'Y'; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).slice(0, n);
  }

  // ───────────── 홈 ─────────────
  function renderHome() {
    var t = today(), ym = t.slice(0, 7), mth = +ym.slice(5);
    var hour = new Date().getHours();
    var hi = hour < 6 ? '늦은 밤이에요' : hour < 11 ? '좋은 아침이에요' : hour < 17 ? '좋은 오후예요' : '편안한 저녁이에요';
    var txs = X.getYear(Number(ym.slice(0, 4))).filter(function (x) { return x.date.slice(0, 7) === ym; });
    var spend = 0, review = 0;
    txs.forEach(function (x) { if (x.kind !== '수입') spend += x.amount; if (x.status === '확인필요') review++; });
    var due = 0, got = 0, units = 0, paid = 0;
    props().forEach(function (p) {
      var c = contractAt(p.id, ym); if (!c || !monthlyDue(c)) return;
      units++; due += monthlyDue(c); var r = rentReceived(p.id, ym); got += Math.min(r, monthlyDue(c)); if (r >= monthlyDue(c) * 0.95) paid++;
    });
    var up = upcoming(6, 45);
    var html = '<div class="greet"><div class="gd">' + X.dayLabel(t) + '</div><h1>' + E(X.cfg.user || '우리') + '님, ' + hi + '</h1></div>';
    var travel = events().filter(function (e) { return e.type === '여행' && e.ym === ym; })[0];
    if (travel || TAX_BY_MONTH[mth]) {
      html += '<div class="pills">' + (travel ? '<span class="pill" style="--pc:var(--c3)">✈️ ' + E(travel.title) + '</span>' : '') +
        (TAX_BY_MONTH[mth] ? '<span class="pill" style="--pc:var(--c4)">🧾 이달 세금 · ' + E((noteOf(ym) || {}).tax || TAX_BY_MONTH[mth]) + '</span>' : '') + '</div>';
    }
    html += aiCardHtml();
    html += '<div class="tiles">' +
      tile('money', '이번 달 쓴 돈', X.wonShort(spend) + '원', review ? '확인필요 ' + review + '건' : txs.length + '건 기록', review ? 'warn' : '') +
      tile('estate', mth + '월 임대 입금', units ? paid + ' / ' + units + '곳' : '-', units ? X.wonShort(got) + ' / ' + X.wonShort(due) : '계약 정보 없음', units && paid < units ? 'warn' : '') +
      tile('cal', '다가오는 일정', up.length + '개', up[0] ? dday(up[0].date) + ' ' + up[0].title.slice(0, 14) : '45일 안에 없음', '') +
      tile('auto', '문자·알림 연결', X.LS.get('autoDone', false) ? '켜짐' : '연결하기', X.LS.get('autoDone', false) ? '결제 → 가계부 자동' : '버튼 하나로 시작', X.LS.get('autoDone', false) ? 'ok' : 'accent') +
      '</div>';

    html += '<div class="card"><div class="card-h"><h3>다가오는 일정</h3><button class="link" data-go="cal">캘린더 ›</button></div>' +
      (up.length ? '<div class="evlist">' + up.map(evRow).join('') + '</div>' : '<div class="empty small">45일 안에 잡힌 일정이 없어요</div>') + '</div>';

    // 계약 만기 다가옴 (120일)
    var soon = [];
    props().forEach(function (p) {
      var u = unitContracts(p.id); var c = u.cur;
      if (c && c.end && dayDiff(t, c.end) <= 120 && !followerOf(c)) soon.push({ p: p, c: c });
    });
    if (soon.length) {
      html += '<div class="card"><div class="card-h"><h3>재계약 챙길 곳</h3><button class="link" data-go="estate">부동산 ›</button></div>' +
        soon.map(function (s) {
          return '<button class="row-btn" data-unit="' + E(s.p.id) + '"><span class="ut">' + E(s.p.id) + '</span><span class="grow">' + E(s.c.tenant || '') + ' · ' + shortDate(s.c.end) + ' 만기</span><span class="dd' + (dayDiff(t, s.c.end) <= 60 ? ' hot' : '') + '">' + dday(s.c.end) + '</span></button>';
        }).join('') + '</div>';
    }
    // 이달 임대 미입금
    var unpaid = props().map(function (p) { var c = contractAt(p.id, ym); return { p: p, c: c, due: monthlyDue(c), got: rentReceived(p.id, ym) }; })
      .filter(function (r) { return r.due && r.got < r.due * 0.95 && r.c.payDay && Number(r.c.payDay) <= +t.slice(8); });
    if (unpaid.length) {
      html += '<div class="card"><div class="card-h"><h3>입금일 지났는데 기록이 없어요</h3></div>' + unpaid.map(function (r) {
        return '<div class="row-btn static"><span class="ut">' + E(r.p.id) + '</span><span class="grow">' + E(r.c.tenant || '') + ' · 매월 ' + r.c.payDay + '일 · ' + X.won(r.due) + '</span>' +
          '<button class="btn small primary" data-pay="' + E(r.p.id) + '" data-ym="' + ym + '">입금 확인</button></div>';
      }).join('') + '</div>';
    }
    return html;
  }
  function tile(go, k, v, s, tone) {
    return '<button class="tile2 ' + (tone || '') + '" data-go="' + go + '"><span class="k">' + k + '</span><span class="v num">' + E(v) + '</span><span class="s">' + E(s) + '</span></button>';
  }
  function evRow(e) {
    var ty = typeOf(e.type);
    return '<button class="ev" data-ev="' + E(e.id) + '"><span class="ebar" style="background:' + ty.color + '"></span>' +
      '<span class="ed"><b>' + (e.date ? shortDate(e.date) : '이달') + '</b><small>' + (e.date ? X.DOW[new Date(e.date + 'T00:00').getDay()] : '') + '</small></span>' +
      '<span class="et' + (e.done === 'Y' ? ' done' : '') + '">' + E(e.title) + '<small>' + E(e.type) + (e.memo ? ' · ' + E(e.memo) : '') + '</small></span>' +
      (e.date ? '<span class="dd' + (dayDiff(today(), e.date) <= 7 && dayDiff(today(), e.date) >= 0 ? ' hot' : '') + '">' + dday(e.date) + '</span>' : '') + '</button>';
  }
  function bindHome() {
    bindAiCard();
    $$('[data-go]').forEach(function (b) {
      b.onclick = function () {
        var g = b.dataset.go;
        if (g === 'auto') return openAutoSetup();
        X.go(g === 'money' ? 'list' : g);
      };
    });
    bindEvRows();
    $$('[data-unit]').forEach(function (b) { b.onclick = function () { openUnit(b.dataset.unit); }; });
    $$('[data-pay]').forEach(function (b) { b.onclick = function (ev) { ev.stopPropagation(); confirmPay(b.dataset.pay, b.dataset.ym); }; });
  }
  function bindEvRows() {
    $$('[data-ev]').forEach(function (b) {
      b.onclick = function () {
        var e = allEvents().filter(function (x) { return x.id === b.dataset.ev; })[0];
        if (!e) return;
        if (e.derived) { var c = contracts().filter(function (x) { return x.id === e.derived; })[0]; if (c) openUnit(c.unit); return; }
        if (e.fixedTax) { X.toast('🧾 ' + e.title + '\n' + e.memo + '\n(매년 자동으로 들어가는 일정이에요)', 4500); return; }
        openEvent(e);
      };
    });
  }

  // ───────────── 캘린더 ─────────────
  function calSeg() {
    return '<div class="seg calseg"><button type="button" data-cm="month" class="' + (view.calMode !== 'year' ? 'on' : '') + '">1달</button>' +
      '<button type="button" data-cm="year" class="' + (view.calMode === 'year' ? 'on' : '') + '">1년</button></div>';
  }
  function typeChips() {
    var chips = [['all', '전체']].concat(TYPES.filter(function (t) { return t.id !== '기타'; }).map(function (t) { return [t.id, t.id]; }));
    return '<div class="toolbar"><div class="chips">' + chips.map(function (c) {
      return '<button class="chip' + (view.calType === c[0] ? ' on' : '') + '" data-ct="' + E(c[0]) + '">' + (c[0] !== 'all' ? '<i class="sw" style="background:' + typeOf(c[0]).color + '"></i>' : '') + E(c[1]) + '</button>';
    }).join('') + '</div></div>';
  }
  function renderCal() { return calSeg() + (view.calMode === 'year' ? renderYear() : renderMonth()); }
  function bindCal() {
    $$('[data-cm]').forEach(function (b) { b.onclick = function () { view.calMode = b.dataset.cm; X.render(); window.scrollTo(0, 0); }; });
    if (view.calMode === 'year') bindYear(); else bindMonth();
  }

  // ── 1년 보기 ──
  function renderYear() {
    var y = view.calYear || Number((view.calYm || today()).slice(0, 4));
    view.calYear = y;
    var all = allEvents().filter(function (e) { return e.ym && e.ym.slice(0, 4) === String(y) && (view.calType === 'all' || e.type === view.calType); });
    var html = '<div class="period"><button id="yPrev" aria-label="이전 해">‹</button><button class="label" id="yThis">' + y + '년</button><button id="yNext" aria-label="다음 해">›</button></div>';
    html += typeChips();
    var yg = noteOf(String(y));
    if (yg && yg.goal) html += '<div class="goal">🎯 ' + y + ' 목표 · ' + E(yg.goal) + '</div>';
    var curYm = today().slice(0, 7);
    html += '<div class="ygrid">';
    for (var m = 1; m <= 12; m++) {
      var ym = y + '-' + pad(m);
      var list = all.filter(function (e) { return e.ym === ym; });
      var travel = list.filter(function (e) { return e.type === '여행'; });
      var rest = list.filter(function (e) { return e.type !== '여행'; }).sort(function (a, b) {
        return (a.date || ym + '-99') < (b.date || ym + '-99') ? -1 : 1;
      });
      var tax = ((noteOf(ym) || {}).tax) || TAX_BY_MONTH[m];
      html += '<button type="button" class="ymon' + (ym === curYm ? ' now' : '') + (ym < curYm ? ' past' : '') + '" data-ym="' + ym + '">' +
        '<div class="ymh"><b>' + m + '월</b>' + (list.length ? '<span class="cnt">' + list.length + '</span>' : '') + '</div>' +
        (travel.length || tax ? '<div class="ytags">' + travel.map(function (t) { return '<span class="pill" style="--pc:var(--c3)">✈️ ' + E(t.title) + '</span>'; }).join('') +
          (tax && (view.calType === 'all' || view.calType === '세금') ? '<span class="pill" style="--pc:var(--c4)">🧾 ' + E(tax) + '</span>' : '') + '</div>' : '') +
        '<div class="ylist">' + rest.slice(0, 6).map(function (e) {
          return '<div class="yi' + (e.done === 'Y' ? ' done' : '') + '"><i style="background:' + typeOf(e.type).color + '"></i><span class="yd">' + (e.date ? +e.date.slice(8) + '일' : '·') + '</span><span class="yt">' +
            E(e.title.replace(/^\d{1,2}\/\d{1,2}\s*|^\d{1,2}일\s*/, '')) + '</span></div>';
        }).join('') + (rest.length > 6 ? '<div class="ymore">+' + (rest.length - 6) + '개 더</div>' : '') +
        (!list.length && !tax ? '<div class="yempty">일정 없음</div>' : '') + '</div></button>';
    }
    html += '</div><p class="faint" style="text-align:center">달을 누르면 그 달 캘린더로 넘어가요</p>';
    return html;
  }
  function bindYear() {
    $('#yPrev').onclick = function () { view.calYear--; X.render(); };
    $('#yNext').onclick = function () { view.calYear++; X.render(); };
    $('#yThis').onclick = function () { view.calYear = new Date().getFullYear(); X.render(); };
    $$('[data-ct]').forEach(function (b) { b.onclick = function () { view.calType = b.dataset.ct; X.render(); }; });
    $$('.ymon[data-ym]').forEach(function (b) { b.onclick = function () { view.calYm = b.dataset.ym; view.calDay = ''; view.calMode = 'month'; X.render(); window.scrollTo(0, 0); }; });
  }

  // ── 1달 보기 ──
  function renderMonth() {
    if (!view.calYm) view.calYm = today().slice(0, 7);
    var ym = view.calYm, p = ym.split('-'), y = +p[0], m = +p[1];
    var evs = allEvents().filter(function (e) { return e.ym === ym && (view.calType === 'all' || e.type === view.calType); });
    var dated = {}, undated = [];
    evs.forEach(function (e) { if (e.date && e.type !== '여행') (dated[e.date] = dated[e.date] || []).push(e); else undated.push(e); });
    var html = '<div class="period"><button id="cPrev" aria-label="이전 달">‹</button><button class="label" id="cToday">' + ymLabel(ym) + '</button><button id="cNext" aria-label="다음 달">›</button></div>';
    var travel = events().filter(function (e) { return e.type === '여행' && e.ym === ym; });
    var note = noteOf(ym), tax = (note && note.tax) || TAX_BY_MONTH[m];
    if (travel.length || tax) {
      html += '<div class="pills">' + travel.map(function (t) { return '<button class="pill" data-ev="' + E(t.id) + '" style="--pc:var(--c3)">✈️ ' + E(t.title) + '</button>'; }).join('') +
        (tax ? '<span class="pill" style="--pc:var(--c4)">🧾 ' + E(tax) + '</span>' : '') + '</div>';
    }
    var chips = [['all', '전체']].concat(TYPES.filter(function (t) { return t.id !== '기타'; }).map(function (t) { return [t.id, t.id]; }));
    html += '<div class="toolbar"><div class="chips">' + chips.map(function (c) {
      return '<button class="chip' + (view.calType === c[0] ? ' on' : '') + '" data-ct="' + E(c[0]) + '">' + (c[0] !== 'all' ? '<i class="sw" style="background:' + typeOf(c[0]).color + '"></i>' : '') + E(c[1]) + '</button>';
    }).join('') + '</div></div>';

    var first = new Date(y, m - 1, 1).getDay(), n = new Date(y, m, 0).getDate(), td = today();
    html += '<div class="lcal">' + X.DOW.map(function (d, i) { return '<div class="cal-h' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') + '">' + d + '</div>'; }).join('');
    for (var i = 0; i < first; i++) html += '<div class="lc blank"></div>';
    for (var d = 1; d <= n; d++) {
      var ds = ym + '-' + pad(d), dow = (first + d - 1) % 7, list = dated[ds] || [];
      html += '<button type="button" class="lc' + (ds === td ? ' today' : '') + (ds === view.calDay ? ' sel' : '') + '" data-day="' + ds + '">' +
        '<span class="dn' + (dow === 0 ? ' sun' : dow === 6 ? ' sat' : '') + '">' + d + '</span>' +
        list.slice(0, 2).map(function (e) { return '<span class="lab" style="--pc:' + typeOf(e.type).color + '">' + E(e.title.replace(/^\d{1,2}\/\d{1,2}\s*|^\d{1,2}일\s*/, '')) + '</span>'; }).join('') +
        (list.length > 2 ? '<span class="more">+' + (list.length - 2) + '</span>' : '') + '</button>';
    }
    html += '</div>';

    if (view.calDay && view.calDay.slice(0, 7) === ym) {
      var dl = dated[view.calDay] || [];
      html += '<div class="card"><div class="card-h"><h3>' + X.dayLabel(view.calDay) + '</h3><button class="btn small primary" id="addOnDay">＋ 일정</button></div>' +
        (dl.length ? '<div class="evlist">' + dl.map(evRow).join('') + '</div>' : '<div class="empty small">이날 일정이 없어요</div>') + '</div>';
    }
    var days = Object.keys(dated).sort();
    html += '<div class="card"><div class="card-h"><h3>' + m + '월 일정</h3><button class="btn small" id="addEv">＋ 일정 추가</button></div>';
    if (!days.length && !undated.length) html += '<div class="empty small">이 달 일정이 없어요</div>';
    if (days.length) html += '<div class="evlist">' + days.map(function (ds) { return dated[ds].map(evRow).join(''); }).join('') + '</div>';
    var und = undated.filter(function (e) { return e.type !== '여행'; });
    if (und.length) html += '<div class="sub-h">날짜 미정 · 이달 할 일</div><div class="evlist">' + und.map(evRow).join('') + '</div>';
    html += '</div>';

    if (note && (note.renew || note.cash || note.goal || note.deposit || note.income)) {
      html += '<div class="card"><h3>' + m + '월 메모</h3>' +
        (note.renew ? setRow('재계약 시 수정사항', E(note.renew)) : '') +
        (note.deposit ? setRow('보증금 변동', '<b class="num">' + eok(note.deposit) + '</b>') : '') +
        (note.income !== '' && note.income != null ? setRow('수입 · 지출', '<span class="num">' + X.wonShort(note.income) + ' · ' + X.wonShort(note.expense) + '</span>') : '') +
        (note.assetNoStock ? setRow('주식 제외 자산', '<span class="num">' + X.wonShort(note.assetNoStock) + '</span>') : '') +
        (note.stock ? setRow('주식 평가액', '<span class="num">' + X.wonShort(note.stock) + '</span>') : '') +
        (note.cash ? setRow('총 현금 자산', '<b class="num">' + X.wonShort(note.cash) + '</b>') : '') + '</div>';
    }
    var yg = noteOf(String(y));
    if (yg && yg.goal) html += '<div class="goal">🎯 ' + y + ' 목표 · ' + E(yg.goal) + '</div>';
    return html;
  }
  function setRow(k, v) { return '<div class="set-row"><span class="muted">' + k + '</span><span style="text-align:right">' + v + '</span></div>'; }
  function bindMonth() {
    function shift(d) { var p = view.calYm.split('-'); var dt = new Date(+p[0], +p[1] - 1 + d, 1); view.calYm = X.ymOf(dt); view.calYear = dt.getFullYear(); view.calDay = ''; X.render(); }
    $('#cPrev').onclick = function () { shift(-1); };
    $('#cNext').onclick = function () { shift(1); };
    $('#cToday').onclick = function () { view.calYm = today().slice(0, 7); view.calDay = today(); X.render(); };
    $$('[data-ct]').forEach(function (b) { b.onclick = function () { view.calType = b.dataset.ct; X.render(); }; });
    $$('.lc[data-day]').forEach(function (c) { c.onclick = function () { view.calDay = view.calDay === c.dataset.day ? '' : c.dataset.day; X.render(); }; });
    var a = $('#addEv'); if (a) a.onclick = function () { openEvent(null, view.calDay || ''); };
    var b2 = $('#addOnDay'); if (b2) b2.onclick = function () { openEvent(null, view.calDay); };
    bindEvRows();
  }

  function openEvent(e, presetDate) {
    var isNew = !e;
    e = e ? Object.assign({}, e) : { id: '', date: presetDate || '', ym: (presetDate || view.calYm || today()).slice(0, 7), type: view.calType !== 'all' && view.calType !== '계약' ? view.calType : '주요일정', title: '', memo: '', user: X.cfg.user, done: '' };
    var undatedMode = !e.date;
    var m = $('#modal');
    function draw() {
      m.innerHTML = '<div class="sheet"><div class="sheet-head"><h2>' + (isNew ? '새 일정' : '일정') + '</h2><button class="x" id="eClose" aria-label="닫기">✕</button></div>' +
        '<div class="field"><label>제목</label><input type="text" id="eTitle" value="' + E(e.title) + '" placeholder="예: 302호 계약서 작성"></div>' +
        '<div class="field"><label>종류</label><div class="chips">' + TYPES.filter(function (t) { return t.id !== '계약'; }).map(function (t) {
          return '<button type="button" class="chip' + (e.type === t.id ? ' on' : '') + '" data-et="' + E(t.id) + '"><i class="sw" style="background:' + t.color + '"></i>' + E(t.id) + '</button>';
        }).join('') + '</div></div>' +
        '<div class="field"><label>날짜</label><div class="seg"><button type="button" data-dm="d" class="' + (!undatedMode ? 'on' : '') + '">날짜 지정</button><button type="button" data-dm="m" class="' + (undatedMode ? 'on' : '') + '">이달 중 (날짜 미정)</button></div>' +
        (undatedMode ? '<input type="month" id="eYm" value="' + E(e.ym) + '">' : '<input type="date" id="eDate" value="' + E(e.date || (e.ym ? e.ym + '-01' : today())) + '">') + '</div>' +
        '<div class="field"><label>메모</label><textarea id="eMemo" placeholder="자세한 내용">' + E(e.memo) + '</textarea></div>' +
        (!isNew ? '<div class="set-row"><span>완료했어요</span><label class="switch"><input type="checkbox" id="eDone"' + (e.done === 'Y' ? ' checked' : '') + '><span></span></label></div>' : '') +
        '<div class="actions"><button class="btn primary" id="eSave">저장</button></div>' +
        (!isNew ? '<div class="actions"><button class="btn danger" id="eDel">삭제</button></div>' : '') +
        (e.source && e.source !== '앱' ? '<p class="faint">출처: ' + E(e.source) + '</p>' : '') + '</div>';
      m.classList.remove('hidden');
      $('#eClose').onclick = X.closeModal;
      m.onclick = function (ev) { if (ev.target === m) X.closeModal(); };
      $$('[data-et]').forEach(function (b) { b.onclick = function () { keep(); e.type = b.dataset.et; draw(); }; });
      $$('[data-dm]').forEach(function (b) { b.onclick = function () { keep(); undatedMode = b.dataset.dm === 'm'; if (undatedMode) e.date = ''; draw(); }; });
      $('#eSave').onclick = save;
      var del = $('#eDel'); if (del) del.onclick = function () {
        if (!confirm('이 일정을 지울까요?')) return;
        mutate(function (d) { d.events = d.events.filter(function (x) { return x.id !== e.id; }); });
        X.closeModal(); X.render();
        remote('deleteEvent', { id: e.id });
      };
      if (isNew) setTimeout(function () { var t = $('#eTitle'); if (t) t.focus(); }, 50);
    }
    function keep() {
      e.title = $('#eTitle').value; e.memo = $('#eMemo').value;
      var d = $('#eDate'), y = $('#eYm');
      if (d) { e.date = d.value; e.ym = d.value.slice(0, 7); } if (y) e.ym = y.value;
      var dn = $('#eDone'); if (dn) e.done = dn.checked ? 'Y' : '';
    }
    function save() {
      keep();
      if (!e.title.trim()) { X.toast('제목을 적어 주세요'); return; }
      if (undatedMode) e.date = '';
      if (!e.ym) { X.toast('날짜를 골라 주세요'); return; }
      if (!e.id) e.id = 'e' + X.uid().slice(1);
      e.user = e.user || X.cfg.user;
      var copy = Object.assign({}, e, { done: e.done === 'Y' });
      mutate(function (d) { d.events = d.events.filter(function (x) { return x.id !== e.id; }).concat([Object.assign({}, e)]); });
      X.closeModal(); view.calYm = e.ym; if (e.date) view.calDay = e.date;
      X.render(); X.toast('저장했어요');
      remote('saveEvent', { event: copy });
    }
    draw();
  }
  function mutate(fn) { load(); if (!data) data = { events: [], notes: [], properties: [], contracts: [], scans: [] }; fn(data); X.LS.set('life', data); }
  function remote(action, payload) {
    if (X.isDemo()) return Promise.resolve();
    return X.api(action, payload).catch(function (err) { X.toast('서버 저장 실패: ' + err.message + ' (다시 시도해 주세요)', 4000); return sync().then(X.render); });
  }

  // ───────────── 부동산 ─────────────
  function renderEstate() {
    var ps = props();
    if (!ps.length) return '<div class="empty">부동산 정보가 아직 없어요.<br>' + (view.lifeError ? '서버 응답: ' + E(view.lifeError) + '<br>' : '') + '서버를 새 버전으로 올렸는지 확인해 주세요.</div>';
    var t = today(), ym = t.slice(0, 7);
    var dep = 0, mon = 0, leased = 0;
    ps.forEach(function (p) { var c = unitContracts(p.id).cur; if (c) { dep += Number(c.deposit) || 0; mon += monthlyDue(c); leased++; } });
    var html = '<div class="hero estate-hero"><div class="hk">맡아 둔 보증금</div><div class="hv num">' + eok(dep) + '<small>원</small></div>' +
      '<div class="sub"><span>매달 들어올 돈 <b class="num">' + X.wonShort(mon) + '</b></span><span>임대 중 <b class="num">' + leased + '</b> / ' + ps.length + '곳</span></div></div>';
    html += '<div class="seg"><button type="button" data-em="units" class="' + (view.estateMode === 'units' ? 'on' : '') + '">호실</button><button type="button" data-em="rent" class="' + (view.estateMode === 'rent' ? 'on' : '') + '">월세 입금표</button></div>';
    if (view.estateMode === 'rent') html += rentTable();
    else html += '<div class="units">' + ps.map(unitCard).join('') + '</div>';
    var review = contracts().filter(function (c) { return c.status; });
    html += '<div class="card"><h3>계약서 자동 반영</h3>' +
      '<p class="muted" style="margin-top:0">재계약하면 계약서를 사진(또는 PDF)으로 찍어 구글 드라이브 <b>부동산 › 호실 폴더</b>에 올리세요. 1시간 안에 읽어서 여기와 캘린더(입주·만기·재계약 알림)에 자동으로 반영해요.</p>' +
      (review.length ? '<div class="notice"><span>⚠️ 자동으로 읽은 계약 중 확인할 곳 ' + review.length + '건</span></div>' : '') +
      '<div class="actions"><button class="btn" id="scanNow">지금 바로 확인</button></div>' +
      (((load() || {}).scans || []).length ? '<div class="sub-h">최근 처리</div>' + data.scans.slice(0, 5).map(function (s) {
        return '<div class="scan"><span>' + E(s.fileName) + '</span><small>' + E(s.result) + '</small></div>';
      }).join('') : '') + '</div>';
    return html;
  }
  function unitCard(p) {
    var u = unitContracts(p.id), c = u.cur, t = today();
    var status = p.status === '실거주' ? ['실거주', 'live'] : c ? ['임대중', 'ok'] : ['공실', 'warn'];
    var h = '<button class="ucard" data-unit="' + E(p.id) + '"><div class="uh"><span class="un">' + E(p.name || p.id) + '</span><span class="st ' + status[1] + '">' + status[0] + '</span></div>';
    if (c) {
      var cend = effEnd(c);
      var total = Math.max(1, dayDiff(c.start, cend)), gone = Math.min(total, Math.max(0, dayDiff(c.start, t)));
      var left = dayDiff(t, cend);
      h += '<div class="ut2">' + E(c.tenant || '임차인 미입력') + (c.status ? ' <span class="badge warn">확인필요</span>' : '') + '</div>' +
        '<div class="money"><b class="num">' + eok(c.deposit) + '</b>' + (Number(c.rent) ? ' / 월 <b class="num">' + man(c.rent) + '</b>' : '') +
        (monthlyDue(c) && monthlyDue(c) !== Number(c.rent) ? ' <span class="faint">(관리비 등 포함 ' + man(monthlyDue(c)) + ')</span>' : '') + '</div>' +
        '<div class="term"><div class="tb"><i style="width:' + Math.round(gone / total * 100) + '%"></i></div><div class="tl"><span>' + yDate(c.start) + '</span><span class="' + (left <= 90 ? 'hot' : '') + '">' + yDate(cend) + (cend !== c.end ? ' 퇴거' : ' 만기') + ' · ' + dday(cend) + '</span></div></div>';
    } else if (p.memo) h += '<div class="ut2 muted">' + E(p.memo) + '</div>';
    if (u.next) h += '<div class="nextc">다음 계약 ' + yDate(u.next.start) + '~ · ' + E(u.next.tenant || '') + ' · ' + eok(u.next.deposit) + (Number(u.next.rent) ? '/' + man(u.next.rent) : '') + '</div>';
    return h + '</button>';
  }
  function rentTable() {
    var y = view.estateYear, ymNow = today().slice(0, 7);
    var html = '<div class="period"><button id="ryPrev">‹</button><div class="label">' + y + '년 월세 입금</div><button id="ryNext">›</button></div>';
    html += '<div class="card tablewrap"><table class="rtab"><thead><tr><th>호실</th>' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return '<th>' + m + '</th>'; }).join('') + '</tr></thead><tbody>';
    var colGot = {}, colDue = {};
    props().forEach(function (p) {
      html += '<tr><th>' + E(p.id) + '</th>';
      for (var m = 1; m <= 12; m++) {
        var ym = y + '-' + pad(m), c = contractAt(p.id, ym), due = monthlyDue(c), got = rentReceived(p.id, ym);
        colGot[m] = (colGot[m] || 0) + got; colDue[m] = (colDue[m] || 0) + due;
        var cls = !due ? (got ? 'full' : 'none') : got >= due * 0.95 ? 'full' : got > 0 ? 'part' : ym < ymNow ? 'miss' : ym === ymNow ? 'wait' : 'none';
        var label = cls === 'full' ? '✓' : cls === 'part' ? '일부' : cls === 'miss' ? '미입금' : cls === 'wait' ? '·' : '';
        html += '<td><button class="rc ' + cls + '" data-cell="' + E(p.id) + '|' + ym + '" title="' + E(p.id + ' ' + ym + ' 받을 돈 ' + X.won(due) + ' / 기록 ' + X.won(got)) + '">' + label + '</button></td>';
      }
      html += '</tr>';
    });
    html += '<tr class="tot"><th>합계</th>';
    for (var m2 = 1; m2 <= 12; m2++) html += '<td class="num">' + (colGot[m2] ? X.wonShort(colGot[m2]) : '') + '</td>';
    html += '</tr></tbody></table></div>';
    html += '<p class="faint">✓ 입금 기록 있음 · 미입금 = 지난달인데 기록 없음 · 칸을 누르면 입금 기록을 넣거나 볼 수 있어요. 가계부의 수입 › 임대수익 기록과 연결돼요.</p>';
    return html;
  }
  function bindEstate() {
    $$('[data-em]').forEach(function (b) { b.onclick = function () { view.estateMode = b.dataset.em; X.render(); if (b.dataset.em === 'rent') X.ensureYear(view.estateYear); }; });
    $$('[data-unit]').forEach(function (b) { b.onclick = function () { openUnit(b.dataset.unit); }; });
    var a = $('#ryPrev'); if (a) a.onclick = function () { view.estateYear--; X.ensureYear(view.estateYear); X.render(); };
    var b = $('#ryNext'); if (b) b.onclick = function () { view.estateYear++; X.ensureYear(view.estateYear); X.render(); };
    $$('[data-cell]').forEach(function (c) { c.onclick = function () { var p = c.dataset.cell.split('|'); confirmPay(p[0], p[1]); }; });
    var s = $('#scanNow'); if (s) s.onclick = function () {
      if (X.isDemo()) { X.toast('데모에서는 확인할 수 없어요'); return; }
      s.disabled = true; s.textContent = '드라이브 확인 중… (최대 1분)';
      X.api('scanContracts').then(function (r) {
        X.toast(r.results && r.results.length ? r.results.map(function (x) { return x.result; }).join('\n') : '새로 올라온 계약서가 없어요', 4500);
        return sync();
      }).catch(function (e) { X.toast('확인 실패: ' + e.message, 4000); }).then(function () { X.render(); });
    };
  }
  function confirmPay(unit, ym) {
    var c = contractAt(unit, ym), due = monthlyDue(c), got = rentReceived(unit, ym);
    var txs = X.getYear(Number(ym.slice(0, 4))).filter(function (t) { return t.kind === '수입' && t.big === '임대수익' && t.sub === unit && t.date.slice(0, 7) === ym; });
    var m = $('#modal');
    var day = c && c.payDay ? Math.min(Number(c.payDay), new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate()) : 1;
    var date = ym + '-' + pad(day);
    if (date > today()) date = today() < ym + '-01' ? ym + '-01' : today();
    m.innerHTML = '<div class="sheet"><div class="sheet-head"><h2>' + E(unit) + ' · ' + (+ym.slice(5)) + '월 입금</h2><button class="x" id="pClose">✕</button></div>' +
      (c ? '<div class="set-row"><span class="muted">' + E(c.tenant || '') + ' · 매월 ' + E(c.payDay || '-') + '일 ' + E(c.payTiming || '') + '</span><b class="num">' + X.won(due) + '</b></div>' : '<p class="muted">이 달에 해당하는 계약이 없어요</p>') +
      (txs.length ? '<div class="sub-h">기록된 입금</div>' + txs.map(function (t) { return '<div class="set-row"><span>' + E(t.date) + ' ' + E(t.desc) + '</span><span class="num">' + X.won(t.amount) + '</span></div>'; }).join('') : '') +
      '<div class="field"><label>입금액</label><input type="number" id="pAmt" inputmode="numeric" value="' + Math.max(0, due - got) + '"></div>' +
      '<div class="field"><label>입금일</label><input type="date" id="pDate" value="' + date + '"></div>' +
      '<div class="actions"><button class="btn primary" id="pSave">가계부에 입금 기록</button></div></div>';
    m.classList.remove('hidden');
    $('#pClose').onclick = X.closeModal;
    m.onclick = function (ev) { if (ev.target === m) X.closeModal(); };
    $('#pSave').onclick = function () {
      var amt = Number($('#pAmt').value); if (!(amt > 0)) { X.toast('금액을 확인해 주세요'); return; }
      X.saveTx({ id: X.uid(), date: $('#pDate').value || today(), kind: '수입', big: '임대수익', sub: unit, desc: unit + (c && c.tenant ? ' ' + c.tenant : ''), amount: amt, currency: 'KRW', localAmount: null, rate: null,
        method: '계좌이체', user: X.cfg.user, trip: '', memo: (+ym.slice(5)) + '월분 월세', fixed: false, source: '앱', status: '' });
      X.closeModal(); X.toast('입금 기록했어요');
    };
  }

  function openUnit(unit) {
    var p = props().filter(function (x) { return x.id === unit; })[0] || { id: unit, name: unit };
    var u = unitContracts(unit);
    var m = $('#modal');
    function cBlock(c, label) {
      if (!c) return '';
      return '<div class="cblock"><div class="cbh"><b>' + label + '</b>' + (c.status ? '<span class="badge warn">' + E(c.status) + '</span>' : '') + '<button class="btn small" data-edit="' + E(c.id) + '">수정</button></div>' +
        setRow('임차인', E(c.tenant || '-') + (c.phone ? ' · <a href="tel:' + E(String(c.phone).replace(/[^\d]/g, '')) + '">' + E(c.phone) + '</a>' : '')) +
        setRow('구분', E(c.kind || '-')) +
        setRow('보증금', '<b class="num">' + eok(c.deposit) + '원</b>') +
        (Number(c.rent) ? setRow('월세', '<span class="num">' + X.won(c.rent) + (c.vat === 'Y' ? ' + 부가세 ' + X.won(Math.round(c.rent * 0.1)) : '') + '</span>') : '') +
        (Number(c.mgmt) ? setRow('관리비', '<span class="num">' + X.won(c.mgmt) + '</span>') : '') +
        (Number(c.parking) ? setRow('주차비', '<span class="num">' + X.won(c.parking) + '</span>') : '') +
        (monthlyDue(c) ? setRow('매달 받을 돈', '<b class="num">' + X.won(monthlyDue(c)) + '</b>') : '') +
        (c.payDay ? setRow('입금일', '매월 ' + E(c.payDay) + '일 ' + E(c.payTiming || '')) : '') +
        setRow('기간', E(c.start || '?') + ' ~ ' + E(c.end || '?') + (c.end ? ' <span class="dd">' + dday(c.end) + '</span>' : '')) +
        (c.signed ? setRow('계약일', E(c.signed)) : '') +
        (c.memo ? '<div class="cmemo">' + E(c.memo) + '</div>' : '') +
        (c.fileId ? '<a class="btn small linkbtn" href="https://drive.google.com/file/d/' + encodeURIComponent(c.fileId) + '/view" target="_blank" rel="noopener">📄 계약서 보기' + (c.fileName ? ' · ' + E(c.fileName) : '') + '</a>' : '') + '</div>';
    }
    m.innerHTML = '<div class="sheet"><div class="sheet-head"><h2>' + E(p.name || unit) + '</h2><button class="x" id="uClose">✕</button></div>' +
      '<p class="muted" style="margin-top:-6px">' + E(p.address || '') + (p.area ? ' · ' + E(p.area) : '') + (p.owner ? ' · 명의 ' + E(p.owner) : '') + '</p>' +
      (p.memo ? '<div class="cmemo">' + E(p.memo) + '</div>' : '') +
      cBlock(u.cur, '지금 계약') + cBlock(u.next, '다음 계약') +
      (u.past.length ? '<details class="past"><summary>지난 계약 ' + u.past.length + '건</summary>' + u.past.slice().reverse().map(function (c) { return cBlock(c, (c.start || '') + ' ~ ' + (c.end || '')); }).join('') + '</details>' : '') +
      '<div class="actions"><button class="btn primary" id="uAdd">＋ 새 계약 직접 입력</button></div>' +
      (p.folderId ? '<div class="actions"><a class="btn linkbtn" href="https://drive.google.com/drive/folders/' + encodeURIComponent(p.folderId) + '" target="_blank" rel="noopener">📁 이 호실 드라이브 폴더 (계약서 올리기)</a></div>' : '') + '</div>';
    m.classList.remove('hidden');
    $('#uClose').onclick = X.closeModal;
    m.onclick = function (ev) { if (ev.target === m) X.closeModal(); };
    $('#uAdd').onclick = function () { openContract(null, unit); };
    $$('[data-edit]').forEach(function (b) { b.onclick = function () { openContract(contracts().filter(function (c) { return c.id === b.dataset.edit; })[0], unit); }; });
  }

  function openContract(c, unit) {
    var isNew = !c;
    c = c ? Object.assign({}, c) : { unit: unit, kind: '월세', tenant: '', phone: '', deposit: '', rent: '', mgmt: '', parking: '', vat: '', payDay: '', payTiming: '', start: '', end: '', signed: '', memo: '', status: '' };
    var m = $('#modal');
    function f(id, label, val, type, ph) { return '<div class="field"><label>' + label + '</label><input type="' + (type || 'text') + '" id="' + id + '" value="' + E(val == null ? '' : val) + '"' + (type === 'number' ? ' inputmode="numeric"' : '') + (ph ? ' placeholder="' + E(ph) + '"' : '') + '></div>'; }
    m.innerHTML = '<div class="sheet"><div class="sheet-head"><h2>' + E(unit) + ' ' + (isNew ? '새 계약' : '계약 수정') + '</h2><button class="x" id="kClose">✕</button></div>' +
      (c.status ? '<div class="notice"><span>⚠️ ' + E(c.status) + ' — 계약서와 비교해 고친 뒤 저장하면 확인 완료돼요</span></div>' : '') +
      '<div class="two">' + f('kTenant', '임차인', c.tenant) + f('kPhone', '연락처', c.phone, 'tel') + '</div>' +
      '<div class="field"><label>구분</label><div class="chips">' + ['월세', '전세', '전세+월세', '단기거주', '보증금 있는 월세'].map(function (k) { return '<button type="button" class="chip' + (c.kind === k ? ' on' : '') + '" data-kk="' + k + '">' + k + '</button>'; }).join('') + '</div></div>' +
      '<div class="two">' + f('kDep', '보증금 (원)', c.deposit, 'number', '30000000') + f('kRent', '월세 (원)', c.rent, 'number') + '</div>' +
      '<div class="two">' + f('kMgmt', '관리비 (원)', c.mgmt, 'number') + f('kPark', '주차비 (원)', c.parking, 'number') + '</div>' +
      '<div class="two">' + f('kDay', '입금일 (매월)', c.payDay, 'number', '15') + '<div class="field"><label>선불/후불</label><div class="chips">' + ['선불', '후불'].map(function (k) { return '<button type="button" class="chip' + (c.payTiming === k ? ' on' : '') + '" data-kt="' + k + '">' + k + '</button>'; }).join('') + '</div></div></div>' +
      '<div class="set-row"><span>월세 부가세 별도 (상가)</span><label class="switch"><input type="checkbox" id="kVat"' + (c.vat === 'Y' ? ' checked' : '') + '><span></span></label></div>' +
      '<div class="two">' + f('kStart', '시작일', c.start, 'date') + f('kEnd', '종료일', c.end, 'date') + '</div>' +
      f('kSigned', '계약일', c.signed, 'date') +
      '<div class="field"><label>특약 · 메모</label><textarea id="kMemo">' + E(c.memo) + '</textarea></div>' +
      '<div class="actions"><button class="btn primary" id="kSave">저장</button></div>' +
      (!isNew ? '<div class="actions"><button class="btn danger" id="kDel">이 계약 삭제</button></div>' : '') + '</div>';
    m.classList.remove('hidden');
    $('#kClose').onclick = function () { openUnit(unit); };
    $$('[data-kk]').forEach(function (b) { b.onclick = function () { c.kind = b.dataset.kk; $$('[data-kk]').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
    $$('[data-kt]').forEach(function (b) { b.onclick = function () { c.payTiming = c.payTiming === b.dataset.kt ? '' : b.dataset.kt; $$('[data-kt]').forEach(function (x) { x.classList.toggle('on', x.dataset.kt === c.payTiming); }); }; });
    $('#kSave').onclick = function () {
      var n = function (id) { var v = $(id).value.replace(/[^\d]/g, ''); return v === '' ? '' : Number(v); };
      Object.assign(c, { tenant: $('#kTenant').value.trim(), phone: $('#kPhone').value.trim(), deposit: n('#kDep'), rent: n('#kRent'), mgmt: n('#kMgmt'), parking: n('#kPark'),
        payDay: n('#kDay'), vat: $('#kVat').checked ? 'Y' : '', start: $('#kStart').value, end: $('#kEnd').value, signed: $('#kSigned').value, memo: $('#kMemo').value, status: '' });
      if (!c.start || !c.end) { X.toast('시작일과 종료일을 넣어 주세요'); return; }
      if (c.end < c.start) { X.toast('종료일이 시작일보다 빨라요'); return; }
      if (!c.id) { c.id = 'c' + X.uid().slice(1); c.source = '앱'; }
      mutate(function (d) { d.contracts = d.contracts.filter(function (x) { return x.id !== c.id; }).concat([Object.assign({}, c)]); });
      remote('saveContract', { contract: Object.assign({}, c, { vat: c.vat === 'Y' }) });
      X.toast('저장했어요'); openUnit(unit); X.render();
    };
    var del = $('#kDel'); if (del) del.onclick = function () {
      if (!confirm('이 계약 기록을 지울까요? (드라이브의 계약서 파일은 그대로 있어요)')) return;
      mutate(function (d) { d.contracts = d.contracts.filter(function (x) { return x.id !== c.id; }); });
      remote('deleteContract', { id: c.id });
      openUnit(unit); X.render();
    };
  }

  // ───────────── 결제 자동입력: "이 폰 연결하기" 버튼 ─────────────
  function isIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function autoStep() { return X.LS.get('autoStep', 0); } // 0 시작 전 · 1 단축어 받음 · 2 완료
  function autoCardHtml() {
    var st = autoStep();
    var done = st >= 2 || X.LS.get('autoDone', false);
    return '<div class="card autocard" id="autoCard"><div class="ac-top"><span class="ac-ic">📱</span><div><h3>이 휴대폰 문자·알림 연결</h3>' +
      '<p class="muted">카드 결제 문자·카드사 앱 알림·애플페이가 오면 가계부에 저절로 기록돼요.</p></div></div>' +
      (done ? '<div class="ac-ok">✓ 이 폰은 연결됐어요 (' + E(X.cfg.user || '') + ')</div>' : st === 1 ? '<div class="ac-mid">거의 다 됐어요. 마지막 한 단계만 남았어요.</div>' : '') +
      '<div class="actions"><button class="btn primary big" id="autoOpen">' + (done ? '연결 상태 보기 · 다시 연결' : st === 1 ? '마지막 단계 이어서 하기' : '이 폰 연결하기') + '</button></div></div>';
  }
  function openAutoSetup() {
    var m = $('#modal');
    function draw() {
      var st = autoStep();
      var who = X.cfg.user || '홍키';
      var h = '<div class="sheet"><div class="sheet-head"><h2>이 폰 연결하기</h2><button class="x" id="aClose">✕</button></div>';
      if (!isIOS()) h += '<div class="notice"><span>📱 이 버튼은 <b>아이폰</b>에서 이 앱을 열고 눌러야 해요.</span></div>';
      h += '<div class="stepper"><span class="' + (st >= 0 ? 'on' : '') + '">1 단축어 받기</span><span class="' + (st >= 1 ? 'on' : '') + '">2 자동 실행 켜기</span><span class="' + (st >= 2 ? 'on' : '') + '">3 완료</span></div>';
      if (st === 0) {
        h += '<div class="bigstep"><p>아래 버튼을 누르면 <b>접속 코드가 자동으로 복사</b>되고 단축어 화면이 열려요.</p>' +
          '<ol class="mini"><li><b>단축어 추가</b>를 누르세요.</li><li>접속 코드 칸을 길게 눌러 <b>붙여넣기</b>.</li><li>이름 칸은 <b>' + E(who) + '</b> 그대로 두면 돼요.</li></ol>' +
          '<div class="actions"><button class="btn primary big" id="aGet">단축어 받기 (코드 자동 복사)</button></div>' +
          '<p class="faint">단축어를 추가하고 이 앱으로 돌아오면 다음 단계가 자동으로 나와요.</p>' +
          '<div class="actions"><button class="btn" id="aHave">맥에서 AirDrop으로 이미 받았어요 →</button></div></div>';
      } else if (st === 1) {
        h += '<div class="bigstep"><p><b>마지막 단계</b> · 애플은 문자를 읽는 자동 실행만큼은 <b>폰 주인이 직접 한 번 켜도록</b> 정해 두었어요. 아래 순서대로 눌러 주세요 (iOS 27 기준, 1분).</p>' +
          '<ol class="mini">' +
          '<li>아래 <b>단축어 앱 열기</b> → <b>가계부결제</b> 단축어를 엽니다</li>' +
          '<li><b>편집</b> → <b>자동화</b> → 트리거 목록에서 <b>메시지</b></li>' +
          '<li><b>메시지 포함 내용</b>에 키보드로 <b>승인</b> 입력 → 완료</li>' +
          '<li>다시 <b>편집</b> → <b>ⓘ</b> → <b>개인정보 보호</b> → <b>잠겨 있을 때 실행 허용</b> 켜기 (묻지 않고 바로 실행)</li></ol>' +
          '<p class="faint">iOS 26 이하라면: 단축어 앱 아래 <b>자동화</b> 탭 → ＋ → 메시지 → 메시지 포함 "승인" → 즉시 실행 → 가계부결제.</p>' +
          '<div class="actions"><a class="btn primary big" href="shortcuts://" id="aApp">단축어 앱 열기</a></div>' +
          '<details class="more"><summary>카드사 앱 알림·애플페이도 연결하기 (선택)</summary>' +
          '<p>같은 <b>편집 → 자동화</b>에서 트리거를 하나 더 추가해요: <b>앱 알림</b>(카드사 앱 선택) 또는 <b>지갑</b>(카드 선택).</p></details>' +
          '<div class="actions"><button class="btn" id="aBack">← 단축어 다시 받기</button><button class="btn" id="aFin">다 했어요</button></div></div>';
      } else {
        h += '<div class="bigstep"><div class="ac-ok">✓ 연결됐어요. 이제 결제 문자가 오면 몇 초 안에 가계부에 들어가요.</div>' +
          '<p class="muted">시험해 보려면 다른 폰에서 이 폰으로 <b>"현대카드 승인 1,000원 시험가게"</b>라고 문자를 보내 보세요. 가계부 내역에 들어오면 성공이에요 (지우면 돼요).</p>' +
          '<div class="actions"><button class="btn" id="aTest">서버 연결 확인</button><button class="btn" id="aReset">처음부터 다시</button></div></div>';
      }
      h += '<p class="faint">같은 결제가 문자·알림·애플페이로 겹쳐 와도 한 번만 기록돼요. 모르는 가게는 "확인필요"로 들어가요.</p></div>';
      m.innerHTML = h;
      m.classList.remove('hidden');
      $('#aClose').onclick = function () { X.closeModal(); X.render(); };
      m.onclick = function (ev) { if (ev.target === m) { X.closeModal(); X.render(); } };
      var el;
      if ((el = $('#aGet'))) el.onclick = function () {
        X.LS.set('autoStep', 1);
        var go = function () { location.href = SHORTCUT_URL; };
        if (navigator.clipboard && X.cfg.token) navigator.clipboard.writeText(X.cfg.token).then(function () { X.toast('접속 코드를 복사했어요. 붙여넣기 하세요', 3000); setTimeout(go, 500); }, go);
        else go();
      };
      if ((el = $('#aHave'))) el.onclick = function () { X.LS.set('autoStep', 1); draw(); };
      if ((el = $('#aBack'))) el.onclick = function () { X.LS.set('autoStep', 0); draw(); };
      if ((el = $('#aFin'))) el.onclick = function () {
        X.LS.set('autoStep', 2); X.LS.set('autoDone', true); draw();
        if (!X.isDemo()) X.api('sms', { user: X.cfg.user, text: '' }).then(function () { X.toast('서버 연결도 정상이에요 ✓'); }).catch(function (e) { X.toast('서버 연결 확인 실패: ' + e.message, 4000); });
      };
      if ((el = $('#aTest'))) el.onclick = function () {
        if (X.isDemo()) { X.toast('데모에서는 확인할 수 없어요'); return; }
        X.api('sms', { user: X.cfg.user, text: '' }).then(function () { X.toast('서버 연결 정상이에요 ✓'); }).catch(function (e) { X.toast('연결 실패: ' + e.message); });
      };
      if ((el = $('#aReset'))) el.onclick = function () { X.LS.set('autoStep', 0); X.LS.set('autoDone', false); draw(); };
    }
    draw();
    // 단축어 앱에서 돌아오면 다음 단계를 바로 보여줌
    if (!openAutoSetup._bound) {
      openAutoSetup._bound = true;
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible' && $('#aClose') && $('.stepper')) draw();
      });
    }
  }

  // ───────────── 데모 데이터 ─────────────
  function Demo() {
    var y = new Date().getFullYear(), ym = today().slice(0, 7);
    return {
      events: [{ id: 'de1', date: addDays(today(), 3), ym: addDays(today(), 3).slice(0, 7), type: '주요일정', title: '세무사 미팅', memo: '', done: '' },
        { id: 'de2', date: '', ym: ym, type: '부동산 준비', title: '301호 재계약 의사 묻기', memo: '', done: '' },
        { id: 'de3', date: '', ym: ym, type: '여행', title: '치앙마이', memo: '', done: '' }],
      notes: [], scans: [],
      properties: [{ id: '301호', name: '샘플 301호', address: '서울 어딘가', status: '임대중', order: 1 }, { id: '상가', name: '샘플 상가', address: '서울 어딘가', status: '임대중', order: 2 }],
      contracts: [{ id: 'dc1', unit: '301호', tenant: '홍길동', deposit: 50000000, rent: 1150000, mgmt: 100000, parking: 0, payDay: 26, payTiming: '선불', start: (y - 1) + '-04-26', end: (y + 1) + '-04-26', kind: '월세' },
        { id: 'dc2', unit: '상가', tenant: '김상가', deposit: 30000000, rent: 2400000, mgmt: 0, parking: 0, vat: 'Y', payDay: 10, payTiming: '선불', start: (y - 1) + '-12-10', end: y + '-12-09', kind: '월세' }]
    };
  }

  window.Life = {
    init: function (ctx) { X = ctx; },
    sync: sync,
    render: function (tab) {
      if (tab === 'home') return { html: renderHome(), bind: bindHome };
      if (tab === 'cal') return { html: renderCal(), bind: bindCal };
      if (tab === 'estate') return { html: renderEstate(), bind: bindEstate };
      return null;
    },
    openEvent: function () { openEvent(null, view.calDay || ''); },
    autoCardHtml: autoCardHtml,
    bindAutoCard: function () {
      var card = document.getElementById('autoCard'), v = document.getElementById('view');
      if (card && v && v.firstChild !== card) v.insertBefore(card, v.firstChild); // 설정 탭 맨 위로
      var b = document.getElementById('autoOpen'); if (b) b.onclick = openAutoSetup;
    },
    openAutoSetup: openAutoSetup,
    estateYear: function () { return view.estateYear; }
  };
})();
