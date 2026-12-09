/* ─────────────────────────────────────────
   range.js — 「範囲」の画面

   12週の計画を週ごとに並べ、論点ごとの習熟をバーで見せる。
   論点をタップすると、その論点だけのドリルが始まる。
   上には試験のかたち（大問の構成・合格点）を置き、何を目指して
   解いているのかをいつでも確かめられるようにする。
   ───────────────────────────────────────── */

var RangeView = (function () {
  'use strict';

  var el = UI.el, btn = UI.btn;

  function render(host) {
    UI.clear(host);
    host.appendChild(examShape());

    var wi = Model.weekIndex();
    Bank.WEEKS.forEach(function (w, i) { host.appendChild(weekBlock(w, i, wi)); });

    host.appendChild(el('p', 'foot-note',
      '出題範囲は、日本商工会議所の「2022年度適用の出題区分表」（2027年3月末までの試験）に合わせています。'
      + '2027年4月からは新しい区分表になり、紙の手形・小切手の削除、リースの区分の廃止、ファクタリングの追加などがあります。'));
  }

  /* 試験のかたち。大問の中身は過去の出題から見た典型 */
  function examShape() {
    var box = el('div', 'card shape');
    box.appendChild(el('div', 'shape-title', '日商簿記2級のかたち'));
    box.appendChild(el('p', 'shape-lead', '90分・100点満点で70点以上が合格。商業簿記60点、工業簿記40点。ネット試験は画面で解答し、仕訳は勘定科目をプルダウンから選びます。'));
    var rows = [
      ['第1問', '商業', '仕訳5問。全範囲から出る。取りこぼさない'],
      ['第2問', '商業', '連結会計・株主資本等変動計算書・有価証券・固定資産など、1つの分野を深く'],
      ['第3問', '商業', '決算整理から財務諸表・精算表をつくる総合問題'],
      ['第4問', '工業', '工業の仕訳3問と、製造原価報告書・勘定記入など'],
      ['第5問', '工業', '標準原価計算の差異分析、直接原価計算・CVP分析など']
    ];
    var list = el('div', 'shape-list');
    rows.forEach(function (r) {
      var row = el('div', 'shape-row');
      row.appendChild(el('span', 'shape-no', r[0]));
      row.appendChild(el('span', 'qtag qtag-' + (r[1] === '工業' ? 'kogyo' : 'shogyo'), r[1]));
      row.appendChild(el('span', 'shape-desc', r[2]));
      list.appendChild(row);
    });
    box.appendChild(list);
    box.appendChild(el('p', 'shape-tip',
      '工業簿記はパターンが決まっていて満点を狙いやすく、合格者の多くがここで点を稼いでいます。'
      + '第2問・第3問の総合問題はこのアプリでは扱わないので、問題集と模試で時間を計って練習してください。'));
    return box;
  }

  function weekBlock(w, i, wi) {
    var g = el('div', 'group wk' + (i === wi ? ' wk-now' : ''));
    var head = el('div', 'group-head wk-head');
    var done = Store.weekDone(i);
    var check = btn('check' + (done ? ' on' : ''), '✓', function () { Store.setWeekDone(i, !done); });
    check.setAttribute('aria-label', 'W' + (i + 1) + 'を終えた');
    check.setAttribute('aria-pressed', done ? 'true' : 'false');
    head.appendChild(check);
    head.appendChild(el('span', 'group-name', 'W' + (i + 1) + ' ' + w.label));
    head.appendChild(el('span', 'group-count', UI.fmtDate(Model.weekStart(i)) + '〜' + UI.fmtDate(Model.weekEnd(i))));
    if (i === wi) head.appendChild(el('span', 'now-badge', '今週'));
    g.appendChild(head);

    var rows = el('div', 'rows');
    if (w.topics.length) {
      w.topics.forEach(function (id) { rows.appendChild(topicRow(id)); });
    } else {
      var r = el('div', 'row');
      var main = el('div', 'row-main');
      main.appendChild(el('div', 'row-title', '全範囲の演習'));
      main.appendChild(el('div', 'row-sub wrap', w.drill));
      r.appendChild(main);
      rows.appendChild(r);
    }
    g.appendChild(rows);
    return g;
  }

  function topicRow(id) {
    var t = Bank.topic(id);
    var s = Model.topicStats(id);
    var row = btn('row row-btn', '', function () { Drill.start(t.name, Model.topicDrill(id)); });
    var main = el('div', 'row-main');
    var title = el('div', 'row-title');
    title.appendChild(document.createTextNode(t.name));
    if (t.rev) title.appendChild(el('span', 'rev-badge', '4月から変更'));
    main.appendChild(title);

    var meter = el('div', 'meter');
    var fill = el('div', 'meter-fill');
    fill.style.width = (s.total ? Math.round(s.mastered / s.total * 100) : 0) + '%';
    var seen = el('div', 'meter-seen');
    seen.style.width = (s.total ? Math.round(s.seen / s.total * 100) : 0) + '%';
    meter.appendChild(seen);
    meter.appendChild(fill);
    main.appendChild(meter);

    var sub = s.seen
      ? '定着 ' + s.mastered + ' / ' + s.total + '問 ・ 正答率 ' + Math.round(s.ok / s.n * 100) + '%'
      : s.total + '問 ・ まだ解いていません';
    main.appendChild(el('div', 'row-sub', sub));
    row.appendChild(main);
    row.appendChild(el('span', 'row-go', '解く'));
    return row;
  }

  return { render: render };
})();
