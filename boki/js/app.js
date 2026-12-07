/* ─────────────────────────────────────────
   app.js — 画面の切り替えと設定

   画面は「今日」「範囲」「記録」「設定」の4枚。
   ドリルを解いている間は下タブを隠して、問題だけに集中できるようにする。
   ───────────────────────────────────────── */

var App = (function () {
  'use strict';

  var el = UI.el, btn = UI.btn;

  var VIEWS = [
    { key: 'today',  label: '今日', render: function (h) { TodayView.render(h); } },
    { key: 'range',  label: '範囲', render: function (h) { RangeView.render(h); } },
    { key: 'record', label: '記録', render: function (h) { RecordView.render(h); } },
    { key: 'set',    label: '設定', render: function (h) { renderSettings(h); } }
  ];

  var current = 'today';

  function go(key) {
    current = key;
    window.scrollTo(0, 0);           // 前の画面のスクロール位置を持ち込まない
    Store.setSetting('view', key);   // setSetting の中で再描画される
  }

  function view() { return VIEWS.filter(function (v) { return v.key === current; })[0] || VIEWS[0]; }

  /* ── 描画 ─────────────────────────────── */

  function render() {
    var host = document.getElementById('viewHost');
    var drilling = Drill.active();
    document.body.classList.toggle('drilling', drilling);
    document.getElementById('tabbar').hidden = drilling;
    document.getElementById('appbar').hidden = drilling;
    if (drilling) {
      host.className = 'view view-drill';
      Drill.render(host);
      return;
    }
    renderTabs();
    host.className = 'view view-' + current;
    view().render(host);
  }

  function renderTabs() {
    var bar = UI.clear(document.getElementById('tabbar'));
    VIEWS.forEach(function (v) {
      var b = btn('tab' + (v.key === current ? ' on' : ''), '', function () { go(v.key); });
      b.appendChild(icon(v.key));
      b.appendChild(el('span', 'tab-label', v.label));
      bar.appendChild(b);
    });
  }

  /* ── タブのアイコン ───────────────────── */

  var NS = 'http://www.w3.org/2000/svg';

  /* 記号の文字は環境によって化けるので、その場でSVGを組む。
     「今日」はアプリのアイコンと同じT字勘定の形 */
  var SHAPES = {
    today:  [['rect', { x: 3, y: 4.5, width: 18, height: 2.6, rx: 1.3 }],
             ['rect', { x: 10.7, y: 4.5, width: 2.6, height: 15, rx: 1.3 }],
             ['rect', { x: 4.5, y: 10, width: 4.5, height: 2, rx: 1 }],
             ['rect', { x: 15, y: 10, width: 4.5, height: 2, rx: 1 }],
             ['rect', { x: 4.5, y: 14, width: 3.5, height: 2, rx: 1 }],
             ['rect', { x: 15, y: 14, width: 3.5, height: 2, rx: 1 }]],
    range:  [['rect', { x: 3, y: 4.5, width: 4, height: 4, rx: 1.2 }],
             ['rect', { x: 9, y: 5.4, width: 12, height: 2.2, rx: 1.1 }],
             ['rect', { x: 3, y: 10, width: 4, height: 4, rx: 1.2 }],
             ['rect', { x: 9, y: 10.9, width: 12, height: 2.2, rx: 1.1 }],
             ['rect', { x: 3, y: 15.5, width: 4, height: 4, rx: 1.2, fill: 'none',
                        stroke: 'currentColor', 'stroke-width': 1.6 }],
             ['rect', { x: 9, y: 16.4, width: 8, height: 2.2, rx: 1.1 }]],
    record: [['rect', { x: 3.5, y: 13, width: 3.6, height: 7, rx: 1.2 }],
             ['rect', { x: 10.2, y: 8.5, width: 3.6, height: 11.5, rx: 1.2 }],
             ['rect', { x: 16.9, y: 4, width: 3.6, height: 16, rx: 1.2 }]],
    set:    [['rect', { x: 3, y: 5.4, width: 18, height: 2.2, rx: 1.1 }],
             ['rect', { x: 3, y: 10.9, width: 18, height: 2.2, rx: 1.1 }],
             ['rect', { x: 3, y: 16.4, width: 18, height: 2.2, rx: 1.1 }],
             ['circle', { cx: 15.5, cy: 6.5, r: 3, fill: 'var(--panel)',
                          stroke: 'currentColor', 'stroke-width': 1.8 }],
             ['circle', { cx: 8, cy: 12, r: 3, fill: 'var(--panel)',
                          stroke: 'currentColor', 'stroke-width': 1.8 }],
             ['circle', { cx: 16.5, cy: 17.5, r: 3, fill: 'var(--panel)',
                          stroke: 'currentColor', 'stroke-width': 1.8 }]]
  };

  function icon(key) {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'tab-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    (SHAPES[key] || []).forEach(function (s) {
      var node = document.createElementNS(NS, s[0]);
      Object.keys(s[1]).forEach(function (k) { node.setAttribute(k, s[1][k]); });
      if (!s[1].fill) node.setAttribute('fill', 'currentColor');
      svg.appendChild(node);
    });
    return svg;
  }

  /* ── 設定 ─────────────────────────────── */

  function renderSettings(host) {
    UI.clear(host);
    var s = Store.settings();

    var s1 = RecordView.group('予定');
    s1.appendChild(dateField('受験予定日', s.examDate, function (v) { Store.setSetting('examDate', v); }));
    s1.appendChild(el('p', 'sheet-note', '2027年4月1日以降の日付にすると、出題範囲が変わる旨の注意が出ます。'));
    s1.appendChild(dateField('W1の開始日', s.startDate, function (v) { Store.setSetting('startDate', v); }));
    s1.appendChild(el('p', 'sheet-note', '12週の計画はこの日から1週ずつ進みます。遅れたら、この日を後ろにずらしてください。'));
    host.appendChild(s1);

    var s2 = RecordView.group('ドリル');
    s2.appendChild(el('div', 'field-label', '1回の問題数'));
    var chips = el('div', 'chips');
    [10, 12, 15, 20].forEach(function (n) {
      chips.appendChild(btn('chip' + (s.perDrill === n ? ' chip-on' : ''), n + '問', function () {
        Store.setSetting('perDrill', n);
      }));
    });
    s2.appendChild(chips);
    s2.appendChild(el('p', 'sheet-note', '昼休みの30分なら12〜15問がちょうどよい量です。'));
    host.appendChild(s2);

    var s3 = RecordView.group('データ');
    s3.appendChild(el('p', 'sheet-note',
      '解いた記録はこの端末のブラウザの中だけに保存されます。サーバーには何も送られません。'
      + 'ブラウザのデータを消したり機種を変えたりすると消えるので、ときどき書き出してください。'));
    s3.appendChild(btn('btn btn-wide', 'バックアップを保存（JSON）', backup));
    var restore = el('label', 'btn btn-wide btn-file');
    restore.appendChild(el('span', null, 'バックアップから復元'));
    var file = el('input');
    file.type = 'file';
    file.accept = 'application/json,.json';
    file.addEventListener('change', function () { readBackup(file); });
    restore.appendChild(file);
    s3.appendChild(restore);
    s3.appendChild(btn('btn btn-danger btn-wide', '解いた記録をすべて消す', function () {
      UI.confirmSheet('記録をすべて消しますか', '解いた記録・復習の予定・模試の点数を消します。予定日と問題数の設定は残ります。',
        '消す', function () {
          var before = Store.exportJSON();
          Store.resetAll();
          UI.toast('消しました', '取り消す', function () { Store.importJSON(before); UI.toast('戻しました'); });
        });
    }));
    host.appendChild(s3);

    var s4 = RecordView.group('シワケについて');
    s4.appendChild(el('p', 'sheet-note',
      '日商簿記2級の仕訳と論点を、すき間時間に繰り返し解くためのアプリです。'
      + '間違えた問題は翌日、正解するたびに3日後・1週間後・2週間後・1か月後に出し直します。'
      + '問題は2027年3月末までの出題範囲（2022年度適用の出題区分表）で作っています。'));
    s4.appendChild(el('p', 'sheet-note',
      'ブラウザだけで動くので、共有メニューから「ホーム画面に追加」を選ぶと、アプリのように開けます。'
      + '一度開けば、電波のない場所でも使えます。'));
    s4.appendChild(el('p', 'sheet-note', '問題数: ' + Bank.QUESTIONS.length + '問 ・ 論点: ' + Bank.TOPICS.length));
    host.appendChild(s4);
  }

  function dateField(label, value, onChange) {
    var wrap = el('div');
    wrap.appendChild(el('div', 'field-label', label));
    var i = el('input', 'input');
    i.type = 'date';
    i.value = UI.dateValue(value);
    i.addEventListener('change', function () {
      var v = UI.parseDateValue(i.value);
      if (v != null) onChange(v);
    });
    wrap.appendChild(i);
    return wrap;
  }

  function backup() {
    var name = 'shiwake-' + UI.dateValue(Date.now()) + '.json';
    var blob = new Blob([Store.exportJSON()], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function readBackup(input) {
    var f = input.files && input.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      var before = Store.exportJSON();
      if (Store.importJSON(String(reader.result))) {
        UI.toast('復元しました', '取り消す', function () { Store.importJSON(before); UI.toast('戻しました'); });
      } else {
        UI.toast('このファイルは読み込めませんでした');
      }
      input.value = '';
    };
    reader.readAsText(f);
  }

  /* ── 起動 ─────────────────────────────── */

  function start() {
    var saved = Store.settings().view;
    if (VIEWS.some(function (v) { return v.key === saved; })) current = saved;
    Store.onChange(render);
    render();

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () { /* 使えなくても動く */ });
      });
    }
  }

  return { start: start, go: go, render: render };
})();

document.addEventListener('DOMContentLoaded', App.start);
