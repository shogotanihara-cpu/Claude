/* ─────────────────────────────────────────
   store.js — データ層（localStorage）

   問題の中身は bank.js に固定で入っている。ここに保存するのは
   「自分がどう解いたか」だけ。

     progress[問題ID] = { stage, due, n, ok, ng, last }
       - stage … 復習の段階。-1 は未出題、0〜4 が復習の間隔の段
       - due   … 次に出す日（epoch ミリ秒、その日の 0:00）
       - n / ok / ng … 解いた回数・正解・不正解
     log      … [{ d: 日付, q: 問題ID, ok: true/false }] 記録画面の集計用
     mocks    … [{ id, date, score }] 模試の点数
     weekDone … { 週番号: true } その週を終えたか（手で付ける）
     settings … 試験日・学習開始日・1回の問題数・解き方・表示中の画面

   保存先は端末のブラウザ内だけ。サーバーには何も送らない。
   ───────────────────────────────────────── */

var Store = (function () {
  'use strict';

  var KEY = 'boki.v1';     // 他のアプリ（actionlog.v1 / wake.v1 など）とは別の名前空間
  var VERSION = 1;
  var LOG_MAX = 20000;     // 1日50問を1年続けても収まる量。これを超えたら古いものから捨てる

  var state = null;
  var listeners = [];

  function uid() {
    return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* 既定の日付は、引き継ぎ資料のスケジュール（W1が12/8始まり、2月末に受験）に合わせる */
  function blank() {
    return {
      version: VERSION,
      progress: {},
      log: [],
      mocks: [],
      weekDone: {},
      settings: {
        startDate: new Date(2026, 11, 8).getTime(),
        examDate:  new Date(2027, 1, 27).getTime(),
        perDrill: 12,
        mode: 'input',       // input … 本番と同じく入力して採点 / think … 頭で解いて答えを見る
        view: 'today'
      }
    };
  }

  function num(v, fallback) { return (typeof v === 'number' && isFinite(v)) ? v : fallback; }

  /**
   * 古い世代のデータを、消さずに足りないものだけ補って読み込む。
   * 今は VERSION 1 しかないが、後から項目が増えたときにここで面倒を見る。
   */
  function migrate(raw) {
    var s = raw && typeof raw === 'object' ? raw : {};
    var out = blank();

    if (s.progress && typeof s.progress === 'object') {
      Object.keys(s.progress).forEach(function (id) {
        var p = s.progress[id] || {};
        out.progress[id] = {
          stage: num(p.stage, -1),
          due:   num(p.due, 0),
          n:     num(p.n, 0),
          ok:    num(p.ok, 0),
          ng:    num(p.ng, 0),
          last:  num(p.last, 0)
        };
      });
    }
    if (Array.isArray(s.log)) {
      out.log = s.log.filter(function (e) { return e && e.q; }).map(function (e) {
        return { d: num(e.d, 0), q: String(e.q), ok: !!e.ok };
      });
    }
    if (Array.isArray(s.mocks)) {
      out.mocks = s.mocks.filter(function (m) { return m && typeof m.score === 'number'; }).map(function (m) {
        return { id: m.id || uid(), date: num(m.date, 0), score: m.score };
      });
    }
    if (s.weekDone && typeof s.weekDone === 'object') {
      Object.keys(s.weekDone).forEach(function (k) { if (s.weekDone[k]) out.weekDone[k] = true; });
    }
    var st = s.settings || {};
    out.settings.startDate = num(st.startDate, out.settings.startDate);
    out.settings.examDate  = num(st.examDate, out.settings.examDate);
    out.settings.perDrill  = num(st.perDrill, out.settings.perDrill);
    if (st.mode === 'input' || st.mode === 'think') out.settings.mode = st.mode;
    if (typeof st.view === 'string') out.settings.view = st.view;
    out.version = VERSION;
    return out;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      state = raw ? migrate(JSON.parse(raw)) : blank();
    } catch (e) {
      state = blank();
    }
    return state;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      if (window.UI) UI.toast('保存できませんでした。ブラウザの空き容量を確認してください');
    }
  }

  function emit() { listeners.forEach(function (fn) { fn(); }); }
  function onChange(fn) { listeners.push(fn); }

  function commit(silent) { save(); if (!silent) emit(); }

  /* ── 読み出し ─────────────────────────── */

  function settings() { return state.settings; }
  function progressOf(id) {
    return state.progress[id] || { stage: -1, due: 0, n: 0, ok: 0, ng: 0, last: 0 };
  }
  function allProgress() { return state.progress; }
  function log() { return state.log; }
  function mocks() {
    return state.mocks.slice().sort(function (a, b) { return a.date - b.date; });
  }
  function weekDone(i) { return !!state.weekDone[i]; }

  /* ── 書き込み ─────────────────────────── */

  /* 復習の間隔（日）。間違えたら翌日、正解するたびに3日→1週間→2週間→1か月と延ばす。
     引き継ぎ資料の「翌日・3日後・1週間後・2週間後」に、その先の1か月を足した */
  var INTERVALS = [1, 3, 7, 14, 30];

  /**
   * 1問の結果を記録して、次に出す日を決める。
   * ドリルの途中で何度も呼ばれるので、画面の再描画は起こさない（silent）。
   */
  function record(id, ok) {
    var today = UI.today();
    var p = progressOf(id);
    p = { stage: p.stage, due: p.due, n: p.n + 1, ok: p.ok, ng: p.ng, last: today };
    if (ok) {
      p.ok += 1;
      // 初見で正解したものは翌日ではなく3日後から。知っている問題に翌日つき合わされないように
      p.stage = p.stage < 0 ? 1 : Math.min(p.stage + 1, INTERVALS.length - 1);
    } else {
      p.ng += 1;
      p.stage = 0;
    }
    p.due = UI.addDays(today, INTERVALS[p.stage]);
    state.progress[id] = p;
    state.log.push({ d: Date.now(), q: id, ok: !!ok });
    if (state.log.length > LOG_MAX) state.log.splice(0, state.log.length - LOG_MAX);
    commit(true);
  }

  function setSetting(key, value) {
    state.settings[key] = value;
    commit();
  }

  function setWeekDone(i, on) {
    if (on) state.weekDone[i] = true; else delete state.weekDone[i];
    commit();
  }

  function addMock(date, score) {
    var m = { id: uid(), date: date, score: score };
    state.mocks.push(m);
    commit();
    return m;
  }

  function removeMock(id) {
    var before = JSON.stringify(state.mocks);
    state.mocks = state.mocks.filter(function (m) { return m.id !== id; });
    commit();
    return before;
  }

  function restoreMocks(json) {
    try { state.mocks = migrate({ mocks: JSON.parse(json) }).mocks; } catch (e) { /* 戻せなければそのまま */ }
    commit();
  }

  /* ── 書き出し・復元 ───────────────────── */

  function exportJSON() {
    return JSON.stringify(state, null, 1);
  }

  /** 復元。中身がおかしければ false を返し、今のデータには触らない */
  function importJSON(text) {
    var parsed;
    try { parsed = JSON.parse(text); } catch (e) { return false; }
    if (!parsed || typeof parsed !== 'object' || !parsed.progress) return false;
    state = migrate(parsed);
    commit();
    return true;
  }

  function resetAll() {
    var keep = state.settings;
    state = blank();
    state.settings.startDate = keep.startDate;
    state.settings.examDate = keep.examDate;
    state.settings.perDrill = keep.perDrill;
    state.settings.mode = keep.mode;
    commit();
  }

  load();

  return {
    INTERVALS: INTERVALS,
    settings: settings, progressOf: progressOf, allProgress: allProgress,
    log: log, mocks: mocks, weekDone: weekDone,
    record: record, setSetting: setSetting, setWeekDone: setWeekDone,
    addMock: addMock, removeMock: removeMock, restoreMocks: restoreMocks,
    exportJSON: exportJSON, importJSON: importJSON, resetAll: resetAll,
    onChange: onChange
  };
})();
