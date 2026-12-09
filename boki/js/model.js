/* ─────────────────────────────────────────
   model.js — 今週はどこか、今日は何を解くか、どこが苦手か

   画面はここで決めた並びを見せるだけにする。出題の順番を画面側で
   いじり始めると、「今日のドリル」と「論点の練習」で考え方がずれるため。
   ───────────────────────────────────────── */

var Model = (function () {
  'use strict';

  var EXAM_RANGE_CHANGE = new Date(2027, 3, 1).getTime();   // 新しい出題区分表の適用日

  /* ── 週 ───────────────────────────────── */

  /** 今日が何週目か（0はじまり）。開始前は -1、12週を過ぎたら 12 */
  function weekIndex(ts) {
    var start = UI.startOfDay(Store.settings().startDate);
    var d = UI.startOfDay(ts == null ? Date.now() : ts);
    if (d < start) return -1;
    return Math.min(Math.floor(Math.round((d - start) / UI.DAY) / 7), Bank.WEEKS.length);
  }

  function weekStart(i) { return UI.addDays(Store.settings().startDate, i * 7); }
  function weekEnd(i) { return UI.addDays(weekStart(i), 6); }

  /** 範囲を学ぶ週（W1〜W7）が終わって、全範囲の演習に入っているか */
  function inPractice(wi) { return wi >= 0 && (wi >= Bank.WEEKS.length || Bank.WEEKS[wi].topics.length === 0); }

  /**
   * 今週の論点。開始前は W1 の論点を先取りする。演習期間は全論点。
   * 「これまでの論点」は、今週より前の週で扱った論点（交互練習で混ぜる用）。
   */
  function currentTopics(wi) {
    if (wi < 0) return Bank.WEEKS[0].topics.slice();
    if (inPractice(wi)) return Bank.TOPICS.map(function (t) { return t.id; });
    return Bank.WEEKS[wi].topics.slice();
  }

  function earlierTopics(wi) {
    var out = [];
    var upto = Math.min(wi, Bank.WEEKS.length);
    for (var i = 0; i < upto; i++) out = out.concat(Bank.WEEKS[i].topics);
    return out;
  }

  function daysToExam() { return UI.daysFromToday(Store.settings().examDate); }

  /** 試験日が新しい出題範囲の適用日以降になっているか（2月受験の予定が延びたときの警告用） */
  function examAfterRangeChange() { return UI.startOfDay(Store.settings().examDate) >= EXAM_RANGE_CHANGE; }

  /* ── 出題 ─────────────────────────────── */

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function isDue(id, today) {
    var p = Store.progressOf(id);
    return p.stage >= 0 && p.due <= today;
  }

  function isNew(id) { return Store.progressOf(id).stage < 0; }

  /** 今日が復習日になっている問題（期限の古い順、間違いが新しい順） */
  function dueQuestions() {
    var today = UI.today();
    return Bank.QUESTIONS.filter(function (q) { return isDue(q.id, today); })
      .sort(function (a, b) {
        var pa = Store.progressOf(a.id), pb = Store.progressOf(b.id);
        return (pa.due - pb.due) || (pa.stage - pb.stage);
      });
  }

  function inTopics(list) {
    var set = {};
    list.forEach(function (t) { set[t] = true; });
    return function (q) { return !!set[q.t]; };
  }

  /**
   * 今日のドリルの中身。
   *   1. 復習日が来た問題（間違えたものを先に忘れないうちに）
   *   2. 今週の論点のまだ解いていない問題
   *   3. これまでの論点のまだ解いていない問題
   *   4. それでも足りなければ、解いたことのある問題のうち正答率の低いもの
   * 最後に混ぜる。論点ごとに固めず混ぜたほうが、どの解き方を使うかを
   * 自分で選ぶ練習になる（交互練習）。
   */
  function plan() {
    var n = Store.settings().perDrill;
    var wi = weekIndex();
    var picked = [], used = {};
    function take(list, limit) {
      for (var i = 0; i < list.length && picked.length < limit; i++) {
        if (used[list[i].id]) continue;
        used[list[i].id] = true;
        picked.push(list[i]);
      }
    }
    var due = dueQuestions();
    take(due, n);
    var dueCount = picked.length;

    var cur = Bank.QUESTIONS.filter(inTopics(currentTopics(wi)));
    var early = Bank.QUESTIONS.filter(inTopics(earlierTopics(wi)));
    take(cur.filter(function (q) { return isNew(q.id); }), n);
    take(shuffle(early.filter(function (q) { return isNew(q.id); })), n);
    var newCount = picked.length - dueCount;

    var pool = cur.concat(early);
    take(weakestFirst(pool), n);

    return {
      questions: shuffle(picked),
      dueCount: dueCount,
      newCount: newCount,
      extraCount: picked.length - dueCount - newCount,
      dueTotal: due.length
    };
  }

  /** 解いたことのある問題を、正答率の低い順・最後に解いた日が古い順に */
  function weakestFirst(list) {
    return list.filter(function (q) { return !isNew(q.id); }).sort(function (a, b) {
      var pa = Store.progressOf(a.id), pb = Store.progressOf(b.id);
      return (rate(pa) - rate(pb)) || (pa.last - pb.last);
    });
  }

  function rate(p) { return p.n ? p.ok / p.n : 0; }

  /** 1つの論点だけの練習。まだ解いていないもの → 復習日が来たもの → 苦手順 */
  function topicDrill(topicId) {
    var n = Store.settings().perDrill;
    var today = UI.today();
    var qs = Bank.questionsOf(topicId);
    var order = qs.filter(function (q) { return isNew(q.id); })
      .concat(qs.filter(function (q) { return isDue(q.id, today); }))
      .concat(weakestFirst(qs));
    var seen = {}, out = [];
    order.forEach(function (q) { if (!seen[q.id] && out.length < n) { seen[q.id] = true; out.push(q); } });
    return out;
  }

  /** 最後に間違えた問題だけ（最後の解答が不正解のもの） */
  function missedQuestions() {
    return Bank.QUESTIONS.filter(function (q) {
      var p = Store.progressOf(q.id);
      return p.n > 0 && p.stage === 0;
    });
  }

  /* ── 集計 ─────────────────────────────── */

  /** 論点の習熟。mastered は2回以上続けて正解した（段2以上）問題の数 */
  function topicStats(topicId) {
    var qs = Bank.questionsOf(topicId);
    var s = { total: qs.length, seen: 0, mastered: 0, n: 0, ok: 0 };
    qs.forEach(function (q) {
      var p = Store.progressOf(q.id);
      if (p.n > 0) s.seen += 1;
      if (p.stage >= 2) s.mastered += 1;
      s.n += p.n;
      s.ok += p.ok;
    });
    return s;
  }

  /** 期間内の解答数と正解数。side を渡すと商業／工業に絞る */
  function answered(fromTs, side) {
    var r = { n: 0, ok: 0 };
    Store.log().forEach(function (e) {
      if (e.d < fromTs) return;
      if (side) {
        var q = Bank.question(e.q);
        var t = q && Bank.topic(q.t);
        if (!t || t.side !== side) return;
      }
      r.n += 1;
      if (e.ok) r.ok += 1;
    });
    return r;
  }

  /** 何日続けて解いているか。今日まだ解いていなければ昨日までで数える */
  function streak() {
    var days = {};
    Store.log().forEach(function (e) { days[UI.startOfDay(e.d)] = true; });
    var d = UI.today();
    if (!days[d]) d = UI.addDays(d, -1);
    var n = 0;
    while (days[d]) { n += 1; d = UI.addDays(d, -1); }
    return n;
  }

  /** 苦手な論点。3回以上解いた論点のうち正答率の低い順 */
  function weakTopics(limit) {
    return Bank.TOPICS.map(function (t) {
      var s = topicStats(t.id);
      return { topic: t, stats: s, rate: s.n ? s.ok / s.n : 1 };
    }).filter(function (x) { return x.stats.n >= 3 && x.rate < 1; })
      .sort(function (a, b) { return a.rate - b.rate; })
      .slice(0, limit);
  }

  /** この先7日の復習予定の数（今日の分には期限切れも含める） */
  function upcomingReviews() {
    var today = UI.today();
    var out = [];
    for (var i = 0; i < 7; i++) out.push({ day: UI.addDays(today, i), count: 0 });
    Bank.QUESTIONS.forEach(function (q) {
      var p = Store.progressOf(q.id);
      if (p.stage < 0) return;
      var i = Math.max(0, UI.daysFromToday(p.due));
      if (i < 7) out[i].count += 1;
    });
    return out;
  }

  /**
   * 受験予約の目安。引き継ぎ資料の「模試で80点前後が2回続いたら予約」を
   * そのまま判定する。「前後」の幅は2点とみて、78点以上を数える。
   */
  var MOCK_LINE = 78;
  function mockReady() {
    var m = Store.mocks();
    if (m.length < 2) return false;
    return m[m.length - 1].score >= MOCK_LINE && m[m.length - 2].score >= MOCK_LINE;
  }

  return {
    weekIndex: weekIndex, weekStart: weekStart, weekEnd: weekEnd, inPractice: inPractice,
    currentTopics: currentTopics, daysToExam: daysToExam, examAfterRangeChange: examAfterRangeChange,
    plan: plan, topicDrill: topicDrill, missedQuestions: missedQuestions, dueQuestions: dueQuestions,
    topicStats: topicStats, answered: answered, streak: streak, weakTopics: weakTopics,
    upcomingReviews: upcomingReviews, mockReady: mockReady, MOCK_LINE: MOCK_LINE, shuffle: shuffle
  };
})();
