/* ─────────────────────────────────────────
   record.js — 「記録」の画面

   どこが苦手か、復習がどれだけ控えているか、模試が何点だったか。
   次に何を解くかを決める材料だけを並べる。グラフは置かない。
   1日に数十問の記録では、数字で見たほうが早いため。
   ───────────────────────────────────────── */

var RecordView = (function () {
  'use strict';

  var el = UI.el, btn = UI.btn;

  function render(host) {
    UI.clear(host);
    host.appendChild(summary());
    host.appendChild(missed());
    host.appendChild(weak());
    host.appendChild(upcoming());
    host.appendChild(mocks());
  }

  function summary() {
    var g = group('これまで');
    var week = Model.answered(UI.addDays(UI.today(), -6));
    var all = Model.answered(0);
    var sh = Model.answered(0, 'shogyo');
    var ko = Model.answered(0, 'kogyo');
    var box = el('div', 'stats');
    box.appendChild(TodayView.stat('7日間', week.n + '問'));
    box.appendChild(TodayView.stat('合計', all.n + '問'));
    box.appendChild(TodayView.stat('商業の正答率', pct(sh)));
    box.appendChild(TodayView.stat('工業の正答率', pct(ko)));
    g.appendChild(box);
    return g;
  }

  function pct(r) { return r.n ? Math.round(r.ok / r.n * 100) + '%' : '―'; }

  function missed() {
    var list = Model.missedQuestions();
    var g = group('最後に間違えた問題', list.length + '問');
    if (!list.length) {
      g.appendChild(el('p', 'muted-note', 'いまは残っていません。'));
      return g;
    }
    g.appendChild(btn('btn btn-primary btn-wide', '間違えた問題だけ解く', function () {
      Drill.start('間違えた問題', Model.shuffle(list.slice()).slice(0, Store.settings().perDrill));
    }));
    return g;
  }

  function weak() {
    var list = Model.weakTopics(5);
    var g = group('苦手な論点', '3回以上解いた論点のうち正答率の低い順');
    if (!list.length) {
      g.appendChild(el('p', 'muted-note', 'もう少し解くと、ここに出てきます。'));
      return g;
    }
    var rows = el('div', 'rows');
    list.forEach(function (x) {
      var row = btn('row row-btn', '', function () { Drill.start(x.topic.name, Model.topicDrill(x.topic.id)); });
      var main = el('div', 'row-main');
      main.appendChild(el('div', 'row-title', x.topic.name));
      main.appendChild(el('div', 'row-sub', x.stats.n + '回解いて ' + x.stats.ok + '回正解'));
      row.appendChild(main);
      row.appendChild(el('span', 'rate' + (x.rate < 0.6 ? ' rate-low' : ''), Math.round(x.rate * 100) + '%'));
      rows.appendChild(row);
    });
    g.appendChild(rows);
    return g;
  }

  function upcoming() {
    var days = Model.upcomingReviews();
    var g = group('復習の予定', '間違えた問題は翌日、正解するたびに3日・1週間・2週間・1か月後');
    var strip = el('div', 'days');
    days.forEach(function (d, i) {
      var c = el('div', 'day' + (i === 0 ? ' day-today' : ''));
      c.appendChild(el('div', 'day-label', i === 0 ? '今日' : UI.fmtDate(d.day).replace(/^\d+\//, '')));
      c.appendChild(el('div', 'day-count', String(d.count)));
      strip.appendChild(c);
    });
    g.appendChild(strip);
    return g;
  }

  function mocks() {
    var g = group('模試の点数', Model.MOCK_LINE + '点以上が2回続いたら受験予約の目安');
    var list = Store.mocks();

    if (list.length) {
      var rows = el('div', 'rows');
      list.slice().reverse().forEach(function (m) {
        var row = el('div', 'row');
        var main = el('div', 'row-main');
        main.appendChild(el('div', 'row-title', UI.fmtDate(m.date)));
        row.appendChild(main);
        row.appendChild(el('span', 'score' + (m.score >= 70 ? ' score-pass' : ''), m.score + '点'));
        row.appendChild(btn('iconbtn', '×', function () {
          var before = Store.removeMock(m.id);
          UI.toast('模試の記録を消しました', '取り消す', function () { Store.restoreMocks(before); });
        }));
        rows.appendChild(row);
      });
      g.appendChild(rows);
      if (Model.mockReady()) g.appendChild(el('p', 'ready-note', '目安を満たしています。テストセンターの空きを確認して予約しましょう。'));
    }

    var form = el('div', 'mock-form');
    var date = el('input', 'input');
    date.type = 'date';
    date.value = UI.dateValue(UI.today());
    date.setAttribute('aria-label', '模試の日付');
    var score = el('input', 'input');
    score.type = 'text';
    score.setAttribute('inputmode', 'numeric');
    score.placeholder = '点数';
    score.setAttribute('aria-label', '模試の点数');
    form.appendChild(date);
    form.appendChild(score);
    form.appendChild(btn('btn btn-primary', '残す', function () {
      var d = UI.parseDateValue(date.value);
      var s = UI.parseNum(score.value);
      if (d == null || s == null || s < 0 || s > 100) { UI.toast('日付と0〜100の点数を入れてください'); return; }
      Store.addMock(d, Math.round(s));
      UI.toast('模試の点数を残しました');
    }));
    g.appendChild(form);
    return g;
  }

  function group(name, note) {
    var g = el('div', 'group');
    var h = el('div', 'group-head');
    h.appendChild(el('span', 'group-name', name));
    if (note) h.appendChild(el('span', 'group-count', note));
    g.appendChild(h);
    return g;
  }

  return { render: render, group: group };
})();
