/* ==========================================================================
   moneymodels/rate.js, the Rate my offer page (MM-007). Draws only: every
   figure comes from engines/rate.js (which reads engines/model.js), every
   picture from shared/charts.js, every value from shared/store.js.

   LIVE-FORM: #rt-form is built once (buildForm) and never rebuilt. Typing
   repaints #results, the status chips and the phone bar only (paint).
   ========================================================================== */
(function () {
  'use strict';
  var Tables = MM.Tables, Store = MM.Store, Model = MM.Model, Rate = MM.Rate, Charts = MM.Charts, Inputs = MM.Inputs;
  var T = null, RT = null, rankBy = 'd30', asking = false;
  /* Published on its own, the page has no workbook beside it to link to. */
  var standalone = !!document.querySelector('meta[name="mm:standalone"]');
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(v, u, s) { return Model.fmt(v, u, s); }
  function say(t) { el('rt-say').textContent = t || ''; }
  /* Replace a region's markup only when it changed. A box that loses focus to a
     click repaints the page first; if the button under the pointer were rebuilt
     with the same markup, the click would land on nothing. Returns true when
     the markup was replaced, so the caller knows to wire it again. */
  function put(host, html) { if (host.__html === html) return false; host.innerHTML = html; host.__html = html; return true; }
  function unitOf(kind) { return kind === 'cents' ? 'cents' : kind === 'percent' ? 'percent' : kind === 'days' ? 'days' : 'count'; }
  function money(c) { return (c < 0 ? '-' : '+') + fmt(Math.abs(c), 'cents'); }
  function levelRef(id) {
    var lv = Model.level(id); if (!lv) return '';
    var p = Model.planetList().filter(function (x) { return x.id === lv.planet; })[0];
    var words = p.label + ', level ' + lv.level + ': ' + lv.title;
    return standalone ? 'In the workbook: ' + esc(words) + '.' : '<a href="index.html#planet/' + esc(lv.planet) + '/' + esc(lv.id) + '">The lesson: ' + esc(words) + '</a>';
  }

  /* ---- The form, built once ---------------------------------------------------- */
  function fieldHtml(key, optional, st) {
    var f = Rate.field(key), a = Inputs.AFFIX[f.kind] || ['', ''], id = 'in-' + key;
    return '<div class="rt-field" data-field="' + esc(key) + '"><label for="' + id + '">' + esc(f.label) + (optional ? ' <span class="opt">optional</span>' : '') + '</label>'
      + '<span class="rt-shell">' + (a[0] ? '<span class="affix">' + a[0] + '</span>' : '') + '<input id="' + id + '" type="text" inputmode="decimal" data-key="' + esc(key) + '" data-kind="' + esc(f.kind) + '" value="' + esc(Inputs.show(f.kind, st.facts[key])) + '" placeholder="not yet" aria-describedby="' + id + '-h"/>' + (a[1] ? '<span class="affix">' + a[1] + '</span>' : '') + '</span>'
      + '<span class="help" id="' + id + '-h">' + esc(f.help) + '</span></div>';
  }
  function buildForm(st) {
    var html = RT.form.map(function (sec) {
      var offer = sec.offer ? RT.offers.filter(function (o) { return o.id === sec.offer; })[0] : null;
      return '<fieldset class="rt-sec" id="sec-' + esc(sec.id) + '" style="margin:0"><div class="rt-sec-head"><h2>' + esc(sec.title) + '</h2><span class="rt-chip" id="chip-' + esc(sec.id) + '"></span></div><p class="lede">' + esc(sec.lede) + '</p>'
        + (offer ? '<div class="rt-seg" role="group" aria-label="Do you have ' + esc(offer.label === 'upsell' ? 'an upsell' : 'a ' + offer.label) + '?"><button type="button" id="has-' + esc(offer.id) + '-yes" data-flag="' + esc(offer.flag) + '" data-value="yes">I have one</button><button type="button" id="has-' + esc(offer.id) + '-no" data-flag="' + esc(offer.flag) + '" data-value="no">Not yet</button></div><p class="rt-none" id="none-' + esc(offer.id) + '" hidden>Scored as zero for now. The moves list shows what adding one could be worth.</p>' : '')
        + '<div class="rt-fields" id="fields-' + esc(sec.id) + '">' + sec.keys.map(function (k) { return fieldHtml(k, false, st); }).join('') + (sec.optional || []).map(function (k) { return fieldHtml(k, true, st); }).join('') + '</div></fieldset>';
    }).join('');
    /* The offer itself: the four design lists, optional. */
    html += '<fieldset class="rt-sec" id="sec-design" style="margin:0"><div class="rt-sec-head"><h2>The offer itself</h2><span class="rt-chip">optional</span></div><p class="lede">Tick what is true of each offer as it stands. A list you never open is left out of the score; once you tick one box, the whole list counts.</p>'
      + RT.parts.filter(function (p) { return p.checklist; }).map(function (p) {
        var lv = Model.level(p.checklist), t = st.checks[lv.id] || {};
        return '<details class="rt-checks" id="checks-' + esc(p.id) + '"><summary>' + esc(p.label) + '<span class="n" id="checkn-' + esc(p.id) + '"></span></summary><ul>' + lv.items.map(function (it) { return '<li><label><input type="checkbox" id="ck-' + esc(lv.id) + '-' + esc(it.id) + '" data-level="' + esc(lv.id) + '" data-item="' + esc(it.id) + '"' + (t[it.id] ? ' checked' : '') + '/><span>' + esc(it.text) + '</span></label></li>'; }).join('') + '</ul></details>';
      }).join('') + '</fieldset>';
    var form = el('rt-form'); form.innerHTML = html;
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    var timers = {};
    form.querySelectorAll('input[data-kind]').forEach(function (inp) {
      var k = inp.getAttribute('data-key'), kind = inp.getAttribute('data-kind');
      inp.addEventListener('input', function () { clearTimeout(timers[k]); timers[k] = setTimeout(function () { Store.setFact(k, Inputs.parse(kind, inp.value)); paint(); }, 300); });
      inp.addEventListener('change', function () { clearTimeout(timers[k]); var v = Inputs.parse(kind, inp.value), was = Store.load().facts[k]; inp.value = Inputs.show(kind, v); if ((was === undefined ? null : was) === v) return; Store.setFact(k, v); paint(); });
    });
    form.querySelectorAll('button[data-flag]').forEach(function (b) { b.addEventListener('click', function () { Store.setFact(b.getAttribute('data-flag'), b.getAttribute('data-value')); paint(); }); });
    form.querySelectorAll('input[type="checkbox"]').forEach(function (c) { c.addEventListener('change', function () { Store.setCheck(c.getAttribute('data-level'), c.getAttribute('data-item'), c.checked); paint(); }); });
  }
  /* Put the stored values back in the boxes (after the example loads or a reset). */
  function refill(st) {
    el('rt-form').querySelectorAll('input[data-kind]').forEach(function (inp) { inp.value = Inputs.show(inp.getAttribute('data-kind'), st.facts[inp.getAttribute('data-key')]); });
    el('rt-form').querySelectorAll('input[type="checkbox"]').forEach(function (c) { c.checked = !!(st.checks[c.getAttribute('data-level')] || {})[c.getAttribute('data-item')]; });
  }
  /* The parts of the form that follow the answers, without rebuilding a box. */
  function paintForm(st, R) {
    RT.offers.forEach(function (o) {
      var flag = st.facts[o.flag], filled = o.keys.some(function (k) { return st.facts[k] !== undefined; }), yes = flag === 'yes' || (flag !== 'no' && filled), no = flag === 'no';
      el('has-' + o.id + '-yes').setAttribute('aria-pressed', yes ? 'true' : 'false');
      el('has-' + o.id + '-no').setAttribute('aria-pressed', no ? 'true' : 'false');
      el('fields-' + o.id).hidden = no; el('none-' + o.id).hidden = !no;
    });
    RT.form.forEach(function (sec) {
      var chip = el('chip-' + sec.id), offer = sec.offer, none = offer && R.none[offer];
      var left = sec.keys.filter(function (k) { return st.facts[k] === undefined; }).length;
      var text = none ? 'not yet' : !sec.keys.length ? 'optional' : left ? left + ' to go' : 'done';
      chip.textContent = text; chip.className = 'rt-chip' + (text === 'done' ? ' is-done' : '');
    });
    RT.parts.filter(function (p) { return p.checklist; }).forEach(function (p) {
      var lv = Model.level(p.checklist), t = st.checks[lv.id], n = t ? lv.items.filter(function (it) { return t[it.id]; }).length : 0;
      el('checkn-' + p.id).textContent = t ? n + ' of ' + lv.items.length : 'not rated';
    });
  }

  /* ---- The top of the page ----------------------------------------------------- */
  function paintActions(st) {
    var any = Store.hasAnything(st), host = el('rt-actions');
    var html = asking ? '<span class="rt-none">' + (standalone ? 'Clear every number on this page?' : 'Clear every number on this page and in the workbook?') + '</span><button type="button" class="slaf-btn slaf-btn--primary" id="btn-clear-yes">Yes, clear it</button><button type="button" class="slaf-btn slaf-btn--quiet" id="btn-clear-no">Keep it</button>'
      : '<button type="button" class="slaf-btn' + (any ? '' : ' slaf-btn--primary') + '" id="btn-demo">' + (any ? 'Replace with example numbers' : 'Try with example numbers') + '</button>' + (any ? '<button type="button" class="slaf-btn slaf-btn--quiet" id="btn-reset">Start over</button>' : '');
    if (!put(host, html)) return;
    var demo = el('btn-demo'); if (demo) demo.onclick = function () { var s2 = Store.loadDemo(T.demo, T.levels.levels); refill(s2); say('Example numbers loaded: a made-up six-week fitness challenge. Change any box and the rating follows.'); paint(); };
    var reset = el('btn-reset'); if (reset) reset.onclick = function () { asking = true; paint(); el('btn-clear-no').focus(); };
    var yes = el('btn-clear-yes'); if (yes) yes.onclick = function () { asking = false; refill(Store.reset()); say('Cleared.'); paint(); };
    var no = el('btn-clear-no'); if (no) no.onclick = function () { asking = false; paint(); };
  }

  /* ---- The rating --------------------------------------------------------------- */
  function band(score) { return score >= 70 ? 'good' : score >= 50 ? 'watch' : 'out'; }
  function ratioStatus(x) { return x === null ? 'none' : x >= 2 ? 'good' : x >= 1 ? 'watch' : 'out'; }
  function figHtml(k, v, cls, s) { return '<div class="rt-fig"><span class="k">' + esc(k) + '</span><span class="v is-' + cls + '">' + v + '</span><span class="s">' + s + '</span></div>'; }
  function paintScore(st, R) {
    var f = R.figures, host = el('rt-score');
    if (!R.ready) {
      var bySec = {}; R.missing.forEach(function (m) { (bySec[m.section] = bySec[m.section] || []).push(m.key); });
      var need = RT.form.filter(function (s) { return bySec[s.id]; }).map(function (s) { return '<a href="#sec-' + esc(s.id) + '">' + esc(s.title + ': ' + bySec[s.id].length + ' to go') + '</a>'; }).join('');
      var early = (f.cac !== null ? figHtml('Cost of a customer', esc(fmt(f.cac, 'cents')), 'none', 'What you spent, divided by the customers you got.') : '') + (f.attrGp !== null ? figHtml('First offer keeps', esc(fmt(f.attrGp, 'cents')), 'none', 'Price less delivery, per buyer.') : '');
      put(host, '<div class="rt-card rt-empty"><div class="rt-scorecard">' + Charts.score(null) + '<div><h2>Your rating appears here</h2><p class="rt-lede" style="font-size:var(--text-sm)">Four numbers and three yes-or-no answers are enough. Say "Not yet" for any offer you do not have; that is an answer, and the rating will show what adding it could be worth.</p></div></div>'
        + '<ul><li>A score out of 100, and what it means</li><li>The moves, ranked by the dollars each would add in a month</li><li>The five parts of the model, each against its target</li></ul>'
        + (need ? '<div class="rt-need">' + need + '</div>' : '') + (early ? '<div class="rt-figs">' + early + '</div>' : '') + '</div>');
      return;
    }
    var ratio = f.freeCustomers ? 'free' : fmt(f.ratio30, 'ratio'), rs = f.freeCustomers ? 'good' : ratioStatus(f.ratio30);
    put(host, '<div class="rt-card"><div class="rt-scorecard">' + Charts.score(R.score, band(R.score)) + '<div><div class="rt-verdict">' + esc(R.verdict.label) + '</div><p>' + esc(R.verdict.says) + '</p></div></div><div class="rt-figs">'
      + figHtml('30-day ratio', esc(ratio), rs, esc(fmt(f.cash30, 'cents')) + ' back in the first 30 days for every ' + esc(fmt(f.cac, 'cents')) + ' spent getting a customer.' + (f.timed ? '' : ' Assumes every payment lands in the first month.'))
      + figHtml('LTGP to CAC', esc(f.freeCustomers ? 'free' : fmt(f.ltgpCac, 'ratio')), f.freeCustomers ? 'good' : (f.ltgpCac >= 3 ? 'good' : f.ltgpCac >= 1 ? 'watch' : 'out'), esc(fmt(f.ltgp, 'cents')) + ' of gross profit over a customer\'s whole stay. The book wants 3x.')
      + figHtml('A month of customers', esc(fmt(f.month30, 'cents')), f.month30 >= 0 ? 'good' : 'out', 'Left after 30 days from ' + esc(fmt(R.values.newCustomers, 'count')) + ' customers, once the cost of getting them is paid.')
      + '</div></div>');
  }
  function changeLine(m) {
    var bits = m.changes.map(function (c) { var f = Rate.field(c.key), u = unitOf(f.kind); return (RT.names[c.key] || f.label) + ': ' + fmt(c.from, u) + ' to ' + fmt(c.to, u); });
    if (m.ratioFrom !== null && m.ratioTo !== null && Math.abs(m.ratioTo - m.ratioFrom) >= 0.05) bits.push('30-day ratio: ' + fmt(m.ratioFrom, 'ratio') + ' to ' + fmt(m.ratioTo, 'ratio'));
    if (m.dScore) bits.push('score: ' + (m.dScore > 0 ? '+' : '') + m.dScore);
    return bits.join('. ') + (bits.length ? '.' : '');
  }
  function paintMoves(st, R) {
    var card = el('rt-movescard'), host = el('rt-moves'), head = el('rt-moves-head'); card.hidden = !R.ready; if (!R.ready) return;
    var key = rankBy === 'life' ? 'dLife' : 'd30', window_ = rankBy === 'life' ? 'over their lifetime' : 'in the first 30 days';
    var ranked = Rate.rank(R.moves, rankBy), gains = ranked.filter(function (m) { return m[key] > 0; }), rest = ranked.filter(function (m) { return !(m[key] > 0); });
    var max = gains.length ? gains[0][key] : 1, top = gains[0], n = R.values.newCustomers;
    if (put(head, '<div class="rt-cardhead"><h2>What moves the needle most</h2><div class="rt-rank" role="group" aria-label="Rank the moves by"><button type="button" id="rank-d30" aria-pressed="' + (rankBy === 'd30') + '">First 30 days</button><button type="button" id="rank-life" aria-pressed="' + (rankBy === 'life') + '">Lifetime</button></div></div>')) {
      el('rank-d30').onclick = function () { rankBy = 'd30'; paint(); };
      el('rank-life').onclick = function () { rankBy = 'life'; paint(); };
    }
    var html = '<p class="rt-lede" style="font-size:var(--text-sm)">Each move is tried on your numbers, one at a time. The dollars are what a month of ' + esc(fmt(n, 'count')) + ' customers would add ' + window_ + ' if the move worked.</p>';
    if (top) html += '<div class="rt-top"><span class="slaf-eyebrow">Start here</span><b>' + esc(top.label) + '</b><span class="gain">' + esc(money(top[key])) + ' <small>a month, ' + window_ + '</small></span><p>' + esc(top.how) + '</p>' + (top.assumes ? '<p class="assumes">' + esc(top.assumes) + ' Type the real numbers to replace the guess.</p>' : '') + '<p class="what">' + esc(changeLine(top)) + '</p><p class="what">' + levelRef(top.level) + '</p></div>';
    else html += '<p class="rt-none">No move here adds money ' + window_ + ' on these numbers. Try the other window.</p>';
    if (gains.length > 1) html += '<ol class="rt-moves">' + gains.slice(1).map(function (m, i) {
      return '<li class="rt-move"><div class="rt-move-head"><span class="rk">' + (i + 2) + '</span><b>' + esc(m.label) + '</b><span class="gain">' + esc(money(m[key])) + '</span></div><div class="rt-track"><i style="width:' + Math.max(1, m[key] / max * 100).toFixed(1) + '%"></i></div>'
        + '<details><summary>How, and what changes</summary><p class="how">' + esc(m.how) + '</p>' + (m.assumes ? '<p>' + esc(m.assumes) + '</p>' : '') + '<p>' + esc(changeLine(m)) + '</p><p>' + levelRef(m.level) + '</p></details></li>';
    }).join('') + '</ol>';
    if (rest.length) html += '<div class="rt-sub">No gain ' + window_ + '</div><ol class="rt-moves">' + rest.map(function (m) {
      var other = rankBy === 'life' ? m.d30 : m.dLife, otherWords = rankBy === 'life' ? 'in the first 30 days' : 'over a lifetime';
      var g = m.blocked ? '<span class="gain is-nil">not sized</span>' : m[key] < 0 ? '<span class="gain is-loss">' + esc(money(m[key])) + '</span>' : '<span class="gain is-nil">$0</span>';
      return '<li class="rt-move"><div class="rt-move-head"><span class="rk"></span><b>' + esc(m.label) + '</b>' + g + '</div><p>' + esc(m.blocked ? m.blocked : (other > 0 ? 'Worth ' + money(other) + ' a month ' + otherWords + '. ' : '') + (m[key] < 0 ? 'On these numbers it costs money ' + window_ + ': check the price covers delivery.' : '')) + '</p></li>';
    }).join('') + '</ol>';
    put(host, html);
  }
  function paintParts(st, R) {
    var host = el('rt-parts'); if (!R.ready) { put(host, ''); return; }
    put(host, '<div class="rt-card"><h2>The five parts</h2>' + R.parts.map(function (p) {
      var ms = p.absent ? '<li>You do not have one yet, so it scores nothing. The moves above size what adding one could be worth.</li>' : p.measures.map(function (m) {
        if (m.value === null) return '<li>' + esc(m.label) + ': <b>not yet</b></li>';
        var v = m.value === Infinity ? 'no limit' : fmt(m.value, m.unit), t = fmt(m.target, m.unit);
        return '<li title="' + esc(m.says) + '">' + esc(m.label) + ': <b>' + esc(v) + '</b>, target ' + esc(t) + (m.lowerIsBetter ? ' or under' : '') + '</li>';
      }).join('');
      return '<div class="rt-part"><div class="rt-part-head"><b>' + esc(p.label) + '</b><span class="w">' + p.weight + '% of the score</span><span class="sc">' + p.score + '</span></div><div class="rt-track" role="img" aria-label="' + esc(p.label + ': ' + p.score + ' of 100') + '"><i class="is-' + band(p.score) + '" style="width:' + Math.max(1, p.score) + '%"></i></div><ul>' + ms + '</ul></div>';
    }).join('') + '</div>');
  }
  function paintChart(st, R) {
    var host = el('rt-chart'); if (!R.ready) { put(host, ''); return; }
    var w = Model.recipe('waterfall30', null, R.values);
    if (!w || !w.ready) { put(host, ''); return; }
    put(host, '<div class="rt-card"><h2>Where the 30 days come from</h2>' + Charts.draw(w.value, fmt)
      + '<p class="rt-none" style="font-size:var(--text-xs)">Gross profit per customer from each offer, as planned. ' + (R.figures.timed && Math.abs(R.figures.cash30 - R.figures.planned30) > 1 ? 'Checked against when each payment lands, ' + esc(fmt(R.figures.cash30, 'cents')) + ' of it arrives inside 30 days; the rating uses that figure.' : 'The dashed lines are the cost of a customer, once and twice.') + '</p>'
      + '<details class="rt-how"><summary>Show as a table</summary><div class="rt-table-wrap">' + Charts.table(w.value, fmt).replace('mm-table', 'rt-table') + '</div></details></div>');
  }
  function paintFixes(st, R) {
    var host = el('rt-fixes'); if (!R.ready || !R.fixes.length) { put(host, ''); return; }
    var rated = R.fixes.filter(function (f) { return st.checks[f.level]; }), seen = {};
    /* Nothing rated yet: the first two checks of each offer. Otherwise the unticked ones, weakest part first. */
    var list = rated.length ? rated.slice(0, 6) : R.fixes.filter(function (f) { seen[f.part] = seen[f.part] ? seen[f.part] + 1 : 1; return seen[f.part] <= 2; }).slice(0, 8);
    put(host, '<div class="rt-card"><h2>Fixes that cost nothing to try</h2><p class="rt-lede" style="font-size:var(--text-sm)">' + (rated.length ? 'Design checks that are not true yet, weakest part first.' : 'You have not rated the offers themselves yet. These are the first checks to look at; tick the true ones under "The offer itself".') + '</p><ul class="rt-fixlist">'
      + list.map(function (f) { return '<li><span>' + esc(f.partLabel) + '</span>' + esc(f.text) + '</li>'; }).join('') + '</ul></div>');
  }
  function paintHow() {
    var host = el('rt-how'); if (host.innerHTML) return;
    host.innerHTML = '<details class="rt-how"><summary>How the score is built</summary><div class="rt-table-wrap"><table class="rt-table"><thead><tr><th scope="col">Part</th><th scope="col">Measure</th><th scope="col">Full marks at</th><th scope="col">Weight</th></tr></thead><tbody>'
      + RT.parts.map(function (p) { return p.measures.map(function (m, i) { return '<tr>' + (i === 0 ? '<th scope="row" rowspan="' + p.measures.length + '">' + esc(p.label) + ' (' + p.weight + '%)</th>' : '') + '<td>' + esc(m.label) + '. ' + esc(m.says) + '</td><td class="n">' + (m.id === 'design' ? 'every check' : esc(fmt(m.target, m.unit)) + (m.lowerIsBetter ? ' or under' : '')) + '</td><td class="n">' + m.weight + '%</td></tr>'; }).join(''); }).join('')
      + '</tbody></table></div><p class="rt-none" style="font-size:var(--text-xs);margin-top:var(--space-2)">' + esc(RT.confidenceNote) + '</p></details>';
  }
  function paintBar(R) {
    var bar = el('rt-bar');
    if (!R.ready) { bar.hidden = false; put(bar, '<b>No score yet</b><span>' + R.missing.length + ' answers to go</span>'); return; }
    var top = Rate.rank(R.moves, rankBy).filter(function (m) { return m[rankBy === 'life' ? 'dLife' : 'd30'] > 0; })[0];
    bar.hidden = false;
    put(bar, '<b>Score ' + R.score + '</b><span>' + (top ? esc(top.label + ' ' + money(top[rankBy === 'life' ? 'dLife' : 'd30'])) : esc(R.verdict.label)) + '</span>');
  }
  function paint() {
    var st = Store.load(), R = Rate.read(st);
    paintActions(st); paintForm(st, R); paintScore(st, R); paintMoves(st, R); paintParts(st, R); paintChart(st, R); paintFixes(st, R); paintHow(); paintBar(R);
  }

  Tables.load('data/').then(function (tables) {
    T = tables; RT = T.rating; Model.use(T); Rate.use(T);
    if (standalone) { var w = el('rt-workbook'); if (w) w.hidden = true; }
    buildForm(Store.load()); paint();
  }).catch(function (e) { say('The page could not load its tables (' + e.message + '). Reload to try again.'); });
})();
