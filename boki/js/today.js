/* ─────────────────────────────────────────
   today.js — 「今日」の画面（起動して最初に出る1枚）

   このアプリで一番大事な一動作は「今日の分を解く」。
   だから1枚目には、ドリルを始めるボタンを一番大きく置き、
   それを選ぶ材料（試験まであと何日・今週の範囲・復習がいくつ溜まっているか）
   だけを添える。成績の細かい集計は「記録」へ回す。
   ───────────────────────────────────────── */

var TodayView = (function () {
  'use strict';

  var el = UI.el, btn = UI.btn;

  function render(host) {
    UI.clear(host);
    var wi = Model.weekIndex();

    host.appendChild(countdown());
    host.appendChild(startCard());
    host.appendChild(modeSwitch());
    host.appendChild(weekCard(wi));
    host.appendChild(todayStats());
  }

  function countdown() {
    var s = Store.settings();
    var d = Model.daysToExam();
    var box = el('div', 'count');
    var main = el('div', 'count-main');
    if (d > 0) {
      main.appendChild(el('span', 'count-pre', '試験まで あと'));
      main.appendChild(el('span', 'count-num', String(d)));
      main.appendChild(el('span', 'count-unit', '日'));
    } else if (d === 0) {
      main.appendChild(el('span', 'count-num count-today', '今日が試験日'));
    } else {
      main.appendChild(el('span', 'count-pre', '予定の試験日を過ぎています'));
    }
    box.appendChild(main);
    box.appendChild(el('div', 'count-sub', '受験予定 ' + UI.fmtDate(s.examDate) + '（設定で変えられます）'));
    if (Model.examAfterRangeChange()) {
      box.appendChild(el('p', 'warn',
        '2027年4月1日以降の試験は、新しい出題範囲になります（紙の手形の削除、リースの区分の廃止など）。この問題集は3月末までの範囲で作っています。'));
    }
    return box;
  }

  function startCard() {
    var p = Model.plan();
    var box = el('div', 'start');
    var total = p.questions.length;

    if (!total) {
      box.appendChild(el('div', 'start-title', '今日の分は終わりました'));
      box.appendChild(el('p', 'start-note', '復習日が来ている問題はありません。「範囲」から論点を選んで先に進めることもできます。'));
      return box;
    }

    var b = btn('start-btn', '', function () { Drill.start('今日のドリル', p.questions); });
    b.appendChild(el('span', 'start-btn-main', '今日のドリルを始める'));
    b.appendChild(el('span', 'start-btn-sub', total + '問 ・ 約' + Math.max(5, Math.round(total * 1.5)) + '分'));
    box.appendChild(b);

    var parts = el('div', 'start-parts');
    parts.appendChild(part('復習', p.dueCount, 'due'));
    parts.appendChild(part('新しい問題', p.newCount, 'new'));
    if (p.extraCount) parts.appendChild(part('苦手の解き直し', p.extraCount, 'extra'));
    box.appendChild(parts);

    if (p.dueTotal > p.dueCount) {
      box.appendChild(el('p', 'start-note', '復習があと ' + (p.dueTotal - p.dueCount) + ' 問たまっています。もう1回解くと片付きます。'));
    }
    return box;
  }

  function part(label, n, kind) {
    var s = el('span', 'part part-' + kind);
    s.appendChild(el('b', null, String(n)));
    s.appendChild(document.createTextNode(' ' + label));
    return s;
  }

  /* 解き方の切り替え。通勤中は「頭で解く」、机では「入力して解く」と
     その場で選び直すことが多いので、設定画面ではなくここに置く */
  function modeSwitch() {
    var mode = Store.settings().mode;
    var wrap = el('div', 'seg');
    [['input', '入力して解く'], ['think', '頭で解く']].forEach(function (m) {
      var b = btn('seg-btn' + (mode === m[0] ? ' on' : ''), m[1], function () {
        Store.setSetting('mode', m[0]);
      });
      b.setAttribute('aria-pressed', mode === m[0] ? 'true' : 'false');
      wrap.appendChild(b);
    });
    var box = el('div', 'seg-wrap');
    box.appendChild(wrap);
    box.appendChild(el('p', 'seg-note', mode === 'input'
      ? '本番のネット試験と同じく、勘定科目を選んで金額を入力します'
      : '答えを頭の中で言ってから確認し、できたかどうかを自分でつけます'));
    return box;
  }

  function weekCard(wi) {
    var box = el('div', 'card week');
    var head = el('div', 'week-head');
    var shown = wi < 0 ? 0 : Math.min(wi, Bank.WEEKS.length - 1);
    var w = Bank.WEEKS[shown];

    if (wi >= Bank.WEEKS.length) {
      head.appendChild(el('span', 'week-no', '12週を終えました'));
      box.appendChild(head);
      box.appendChild(el('p', 'week-note', 'ここからは全範囲から出します。模試の点数は「記録」に残せます。'));
      return box;
    }

    head.appendChild(el('span', 'week-no', 'W' + (shown + 1) + ' ' + w.label));
    head.appendChild(el('span', 'week-date', UI.fmtDate(Model.weekStart(shown)) + '〜' + UI.fmtDate(Model.weekEnd(shown))));
    box.appendChild(head);

    if (wi < 0) {
      box.appendChild(el('p', 'week-note', 'W1は ' + UI.fmtDate(Store.settings().startDate) + ' から。今日のドリルはW1の論点を先取りします。'));
    }

    if (w.topics.length) {
      var chips = el('div', 'tchips');
      w.topics.forEach(function (id) {
        var t = Bank.topic(id);
        var s = Model.topicStats(id);
        var c = btn('tchip', '', function () { Drill.start(t.name, Model.topicDrill(id)); });
        c.appendChild(el('span', 'tchip-name', t.name));
        c.appendChild(el('span', 'tchip-prog', s.mastered + '/' + s.total));
        chips.appendChild(c);
      });
      box.appendChild(chips);
      box.appendChild(el('p', 'week-hint', '論点をタップすると、その論点だけを練習できます。右の数字は、続けて2回正解した問題の数です。'));
    } else {
      box.appendChild(el('p', 'week-note', '全範囲の演習期間です。今日のドリルは、全部の論点から復習と苦手を混ぜて出します。'));
    }

    var drill = el('div', 'week-drill');
    drill.appendChild(el('span', 'week-drill-label', '休日の演習'));
    drill.appendChild(el('span', null, w.drill));
    box.appendChild(drill);

    if (Model.inPractice(wi)) {
      var m = Store.mocks();
      var line = el('p', 'week-mock');
      if (Model.mockReady()) {
        line.textContent = '模試で' + Model.MOCK_LINE + '点以上が2回続きました。受験を予約する目安です。';
        line.classList.add('ready');
      } else {
        line.textContent = m.length
          ? '直近の模試 ' + m[m.length - 1].score + '点。' + Model.MOCK_LINE + '点以上が2回続いたら受験予約の目安です。'
          : '模試を解いたら「記録」に点数を残しましょう。80点前後が2回続いたら受験予約の目安です。';
      }
      box.appendChild(line);
    }
    return box;
  }

  function todayStats() {
    var t = Model.answered(UI.today());
    var box = el('div', 'stats');
    box.appendChild(stat('今日解いた', t.n + '問'));
    box.appendChild(stat('正答率', t.n ? Math.round(t.ok / t.n * 100) + '%' : '―'));
    box.appendChild(stat('連続', Model.streak() + '日'));
    return box;
  }

  function stat(label, value) {
    var s = el('div', 'stat');
    s.appendChild(el('div', 'stat-value', value));
    s.appendChild(el('div', 'stat-label', label));
    return s;
  }

  return { render: render, stat: stat };
})();
