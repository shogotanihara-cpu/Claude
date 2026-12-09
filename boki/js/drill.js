/* ─────────────────────────────────────────
   drill.js — 問題を解く画面

   1問ずつ出して、答え合わせのあとに解説を見せる。
   解き方は2つ。
     input … 本番のネット試験と同じく、勘定科目をプルダウンで選んで金額を打つ
     think … 頭の中で答えてから答えを見て、できたかどうかを自分でつける
             （通勤中など、両手で入力しづらいとき用）

   結果の記録は「次へ」を押した時点で行う。正解しても当てずっぽうだったときに
   「まぐれ」を押せば不正解として扱い、翌日の復習に回せるようにするため。
   間違えた問題は、そのドリルの最後にもう一度出す（記録はしない）。
   その場で解き直すと、思い出す練習になるから。
   ───────────────────────────────────────── */

var Drill = (function () {
  'use strict';

  var el = UI.el, btn = UI.btn;

  var S = null;   // いまのドリル。null なら解いていない

  function active() { return !!S; }

  /**
   * ドリルを始める。questions は Bank の問題の配列。
   * onEnd はドリルを閉じたときに呼ばれる。
   */
  function start(title, questions) {
    if (!questions.length) { UI.toast('出せる問題がありません'); return; }
    S = {
      title: title,
      queue: questions.map(function (q) { return { q: q, retry: false }; }),
      idx: 0,
      phase: 'ask',        // ask … 解いている / result … 答え合わせ後 / done … 終わり
      ok: null,            // 答え合わせの結果
      answer: null,        // 解答の控え（結果画面で「あなたの答え」を出す用）
      results: []          // { id, ok } 初回の結果だけ
    };
    window.scrollTo(0, 0);
    App.render();
  }

  function quit() {
    S = null;
    window.scrollTo(0, 0);
    App.render();
  }

  function cur() { return S.queue[S.idx]; }

  /* ── 描画 ─────────────────────────────── */

  function render(host) {
    UI.clear(host);
    if (S.phase === 'done') { renderDone(host); return; }

    var item = cur();
    var q = item.q;
    var t = Bank.topic(q.t);

    var head = el('div', 'drill-head');
    head.appendChild(btn('drill-quit', 'やめる', confirmQuit));
    var firstCount = S.queue.filter(function (x) { return !x.retry; }).length;
    var pos = item.retry ? '解き直し' : (Math.min(S.idx + 1, firstCount) + ' / ' + firstCount);
    head.appendChild(el('span', 'drill-pos', pos));
    head.appendChild(el('span', 'drill-title', S.title));
    host.appendChild(head);

    var bar = el('div', 'drill-bar');
    var fill = el('div', 'drill-bar-fill');
    fill.style.width = Math.round(Math.min(S.idx, firstCount) / firstCount * 100) + '%';
    bar.appendChild(fill);
    host.appendChild(bar);

    var card = el('div', 'qcard');
    var tags = el('div', 'qtags');
    tags.appendChild(el('span', 'qtag qtag-' + t.side, t.side === 'kogyo' ? '工業' : '商業'));
    tags.appendChild(el('span', 'qtag', t.name));
    tags.appendChild(el('span', 'qtag qtag-kind', q.k === 'j' ? '仕訳' : q.k === 'c' ? '選択' : '計算'));
    if (item.retry) tags.appendChild(el('span', 'qtag qtag-retry', 'さっき間違えた問題'));
    card.appendChild(tags);
    card.appendChild(el('p', 'qtext', q.q));
    host.appendChild(card);

    var mode = Store.settings().mode;
    var area = el('div', 'answer-area');
    host.appendChild(area);

    if (S.phase === 'ask') {
      if (q.k === 'c') renderChoices(area, q);
      else if (mode === 'think') renderThink(area, q);
      else if (q.k === 'j') renderJournalForm(area, q);
      else renderNumberForm(area, q);
    } else {
      renderResult(area, q);
    }
  }

  /* 選択問題。タップした時点で答え合わせ */
  function renderChoices(area, q) {
    var list = el('div', 'choices');
    q.ch.forEach(function (c, i) {
      list.appendChild(btn('choice', c, function () {
        S.answer = { choice: i };
        grade(i === q.ans);
      }));
    });
    area.appendChild(list);
  }

  /* 頭で解く。答えを見てから自己採点 */
  function renderThink(area, q) {
    area.appendChild(el('p', 'think-hint', q.k === 'j'
      ? '借方と貸方を頭の中で言ってから、答えを見てください'
      : '答えの数字を出してから、答えを見てください'));
    area.appendChild(btn('btn btn-primary btn-wide', '答えを見る', function () {
      S.answer = { think: true };
      S.ok = null;
      S.phase = 'result';
      App.render();
    }));
  }

  /* 仕訳の入力欄。本番に合わせて、行数は答えの行数より多めにとる */
  function renderJournalForm(area, q) {
    var rows = Math.max(3, q.dr.length, q.cr.length);
    var opts = Bank.accountOptions(q);
    var sides = {};

    ['dr', 'cr'].forEach(function (side) {
      var box = el('div', 'jside jside-' + side);
      box.appendChild(el('div', 'jside-label', side === 'dr' ? '借方' : '貸方'));
      sides[side] = [];
      for (var i = 0; i < rows; i++) {
        var row = el('div', 'jrow');
        var sel = el('select', 'jacct');
        sel.setAttribute('aria-label', (side === 'dr' ? '借方' : '貸方') + (i + 1) + '行目の勘定科目');
        var blankOpt = el('option', null, '勘定科目');
        blankOpt.value = '';
        sel.appendChild(blankOpt);
        opts.forEach(function (a) {
          var o = el('option', null, a);
          o.value = a;
          sel.appendChild(o);
        });
        var amt = moneyInput((side === 'dr' ? '借方' : '貸方') + (i + 1) + '行目の金額');
        row.appendChild(sel);
        row.appendChild(amt);
        box.appendChild(row);
        sides[side].push({ sel: sel, amt: amt });
      }
      area.appendChild(box);
    });

    var msg = el('p', 'form-msg');
    area.appendChild(msg);
    area.appendChild(btn('btn btn-primary btn-wide', '答え合わせ', function () {
      var mine = { dr: [], cr: [] };
      var bad = false;
      ['dr', 'cr'].forEach(function (side) {
        sides[side].forEach(function (r) {
          var a = r.sel.value;
          var v = UI.parseNum(r.amt.value);
          if (!a && r.amt.value.trim() === '') return;     // 使っていない行
          if (!a || v == null) bad = true;
          mine[side].push([a, v]);
        });
      });
      if (bad) { msg.textContent = '勘定科目と金額は、同じ行にそろえて入れてください'; return; }
      if (!mine.dr.length && !mine.cr.length) { msg.textContent = 'まだ何も入っていません'; return; }
      S.answer = { journal: mine };
      grade(sameEntry(mine.dr, q.dr) && sameEntry(mine.cr, q.cr));
    }));
  }

  function renderNumberForm(area, q) {
    var row = el('div', 'nrow');
    var input = moneyInput('答え');
    input.classList.add('ninput');
    row.appendChild(input);
    row.appendChild(el('span', 'nunit', q.unit || ''));
    area.appendChild(row);
    var msg = el('p', 'form-msg');
    area.appendChild(msg);
    area.appendChild(btn('btn btn-primary btn-wide', '答え合わせ', function () {
      var v = UI.parseNum(input.value);
      if (v == null) { msg.textContent = '数字で入れてください'; return; }
      S.answer = { number: v };
      grade(Math.abs(v - q.ans) < 1e-9);
    }));
    setTimeout(function () { input.focus(); }, 50);
  }

  /* 金額欄。全角で打っても通し、離れたら3桁区切りにして読みやすくする */
  function moneyInput(label) {
    var i = el('input', 'jamt');
    i.type = 'text';
    i.setAttribute('inputmode', 'decimal');
    i.setAttribute('autocomplete', 'off');
    i.setAttribute('aria-label', label);
    i.placeholder = '金額';
    i.addEventListener('blur', function () {
      var v = UI.parseNum(i.value);
      if (v != null && Math.abs(v) >= 1000 && v === Math.floor(v)) i.value = UI.yen(v);
    });
    return i;
  }

  /**
   * 仕訳の片側が同じか。行の順番は問わず、同じ科目が2行あれば足し合わせて比べる。
   * 本番でも行の順番は採点に関係しないため。
   */
  function sameEntry(mine, ans) {
    function sum(lines) {
      var m = {};
      lines.forEach(function (l) { m[l[0]] = (m[l[0]] || 0) + l[1]; });
      return m;
    }
    var a = sum(mine), b = sum(ans);
    var ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return kb.every(function (k) { return a[k] === b[k]; });
  }

  function grade(ok) {
    S.ok = ok;
    S.phase = 'result';
    App.render();
    window.scrollTo(0, 0);
  }

  /* ── 答え合わせ ───────────────────────── */

  function renderResult(area, q) {
    var think = S.answer && S.answer.think;
    if (!think) {
      var verdict = el('div', 'verdict ' + (S.ok ? 'verdict-ok' : 'verdict-ng'), S.ok ? '正解' : '不正解');
      area.appendChild(verdict);
    }

    var box = el('div', 'result');
    box.appendChild(el('div', 'result-label', '正しい答え'));
    if (q.k === 'j') box.appendChild(entryTable(q.dr, q.cr));
    else if (q.k === 'c') box.appendChild(el('p', 'result-answer', q.ch[q.ans]));
    else box.appendChild(el('p', 'result-answer', UI.yen(q.ans) + ' ' + (q.unit || '')));

    if (!think && !S.ok) {
      box.appendChild(el('div', 'result-label', 'あなたの答え'));
      if (S.answer.journal) box.appendChild(entryTable(S.answer.journal.dr, S.answer.journal.cr, q));
      else if (S.answer.choice != null) box.appendChild(el('p', 'result-mine', q.ch[S.answer.choice]));
      else if (S.answer.number != null) box.appendChild(el('p', 'result-mine', UI.yen(S.answer.number) + ' ' + (q.unit || '')));
    }

    box.appendChild(el('div', 'result-label', 'なぜそうなるか'));
    box.appendChild(el('p', 'result-ex', q.ex));
    var t = Bank.topic(q.t);
    if (t.rev) box.appendChild(el('p', 'result-rev', t.rev));
    area.appendChild(box);

    var row = el('div', 'result-actions');
    if (think) {
      row.appendChild(btn('btn btn-ng', 'できなかった', function () { next(false); }));
      row.appendChild(btn('btn btn-primary', 'できた', function () { next(true); }));
    } else if (S.ok) {
      row.appendChild(btn('btn btn-ghost', 'まぐれだった', function () { next(false); }));
      row.appendChild(btn('btn btn-primary', '次へ', function () { next(true); }));
    } else {
      row.appendChild(btn('btn btn-primary', '次へ', function () { next(false); }));
    }
    area.appendChild(row);
    if (!think && S.ok) area.appendChild(el('p', 'result-note', '自信がなかったら「まぐれだった」で明日の復習に回せます'));
  }

  /** 仕訳を表にする。answerQ を渡すと、答えにない行に印を付ける */
  function entryTable(dr, cr, answerQ) {
    var table = el('div', 'entry');
    var rows = Math.max(dr.length, cr.length);
    var head = el('div', 'entry-row entry-head');
    head.appendChild(el('span', null, '借方'));
    head.appendChild(el('span', null, '貸方'));
    table.appendChild(head);
    for (var i = 0; i < rows; i++) {
      var r = el('div', 'entry-row');
      r.appendChild(cell(dr[i], answerQ && answerQ.dr));
      r.appendChild(cell(cr[i], answerQ && answerQ.cr));
      table.appendChild(r);
    }
    return table;
  }

  function cell(line, answerSide) {
    var c = el('span', 'entry-cell');
    if (!line) return c;
    var wrong = answerSide && !answerSide.some(function (l) { return l[0] === line[0] && l[1] === line[1]; });
    if (wrong) c.classList.add('entry-wrong');
    c.appendChild(el('span', 'entry-acct', line[0] || '（科目なし）'));
    c.appendChild(el('span', 'entry-amt', line[1] == null ? '' : UI.yen(line[1])));
    return c;
  }

  /* ── 次の問題へ ───────────────────────── */

  function next(ok) {
    var item = cur();
    if (!item.retry) {
      Store.record(item.q.id, ok);
      S.results.push({ id: item.q.id, ok: ok });
      if (!ok) S.queue.push({ q: item.q, retry: true });
    }
    S.idx += 1;
    S.ok = null;
    S.answer = null;
    S.phase = S.idx >= S.queue.length ? 'done' : 'ask';
    App.render();
    window.scrollTo(0, 0);
  }

  function confirmQuit() {
    if (!S.results.length) { quit(); return; }
    UI.confirmSheet('ドリルをやめますか', 'ここまでに解いた ' + S.results.length + ' 問の結果は保存されています。', 'やめる', quit);
  }

  /* ── 終わり ───────────────────────────── */

  function renderDone(host) {
    var okN = S.results.filter(function (r) { return r.ok; }).length;
    var total = S.results.length;

    var box = el('div', 'done');
    box.appendChild(el('div', 'done-title', 'おつかれさまでした'));
    var score = el('div', 'done-score');
    score.appendChild(el('span', 'done-big', okN + ''));
    score.appendChild(el('span', 'done-of', ' / ' + total + ' 問 正解'));
    box.appendChild(score);
    var missed = S.results.filter(function (r) { return !r.ok; });
    box.appendChild(el('p', 'done-note', missed.length
      ? '間違えた ' + missed.length + ' 問は、明日の「今日のドリル」にまた出ます。'
      : '全問正解です。正解した問題は3日後以降にまた出ます。'));
    host.appendChild(box);

    if (missed.length) {
      var g = el('div', 'group');
      g.appendChild(groupHead('間違えた問題'));
      var rows = el('div', 'rows');
      missed.forEach(function (r) {
        var q = Bank.question(r.id);
        var row = el('div', 'row');
        var main = el('div', 'row-main');
        main.appendChild(el('div', 'row-title clamp2', q.q));
        main.appendChild(el('div', 'row-sub', Bank.topic(q.t).name));
        row.appendChild(main);
        rows.appendChild(row);
      });
      g.appendChild(rows);
      host.appendChild(g);
    }

    host.appendChild(btn('btn btn-primary btn-wide', 'もどる', quit));
  }

  function groupHead(text) {
    var h = el('div', 'group-head');
    h.appendChild(el('span', 'group-name', text));
    return h;
  }

  return { start: start, active: active, render: render, quit: quit, sameEntry: sameEntry };
})();
