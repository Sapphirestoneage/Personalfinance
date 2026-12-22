/* ==========================================================================
   moneymodels/rate.js, the Rate my offer page (MM-007, MM-008). Draws only:
   every figure comes from engines/rate.js (which reads engines/model.js),
   every picture from shared/charts.js, every value from shared/store.js.

   Nothing here needs typing: a kind of business loads a starting point, each
   number has values to tap and a minus and a plus, and each move has a
   "Try it" that stacks it into a what-if. A box still takes typing for the
   number no tap offers.

   LIVE-FORM: #rt-form is built once (buildForm) and never rebuilt. A tap or
   a keystroke repaints #results, the chips, the status words and the phone
   bar only (paint), and a region's markup is replaced only when it changed.
   ========================================================================== */
(function () {
  'use strict';
  var Tables = MM.Tables, Store = MM.Store, Model = MM.Model, Rate = MM.Rate, Charts = MM.Charts, Inputs = MM.Inputs;
  var T = null, RT = null, rankBy = 'd30', asking = false, tried = [], undoState = null;
  /* Published on its own, the page has no workbook beside it to link to. */
  var standalone = !!document.querySelector('meta[name="mm:standalone"]');
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(v, u, s) { return Model.fmt(v, u, s); }
  /* Replace a region's markup only when it changed. A box that loses focus to a
     click repaints the page first; if the button under the pointer were rebuilt
     with the same markup, the click would land on nothing. */
  function put(host, html) { if (host.__html === html) return false; host.innerHTML = html; host.__html = html; return true; }
  function say(text, canUndo) { put(el('rt-say'), esc(text || '') + (canUndo && undoState ? ' <button type="button" class="rt-link" data-act="undo">Undo</button>' : '')); }
  function unitOf(kind) { return kind === 'cents' ? 'cents' : kind === 'percent' ? 'percent' : kind === 'days' ? 'days' : 'count'; }
  function money(c) { return (c < 0 ? '-' : '+') + fmt(Math.abs(c), 'cents'); }
  function keyOf() { return rankBy === 'life' ? 'dLife' : 'd30'; }
  function windowWords() { return rankBy === 'life' ? 'over their lifetime' : 'in the first 30 days'; }
  function levelRef(id) {
    var lv = id ? Model.level(id) : null; if (!lv) return '';
    var p = Model.planetList().filter(function (x) { return x.id === lv.planet; })[0];
    var words = p.label + ', level ' + lv.level + ': ' + lv.title;
    return standalone ? 'In the workbook: ' + esc(words) + '.' : '<a href="index.html#planet/' + esc(lv.planet) + '/' + esc(lv.id) + '">The lesson: ' + esc(words) + '</a>';
  }
  function remember() { undoState = JSON.parse(JSON.stringify(Store.load())); }

  /* ---- The form, built once ---------------------------------------------------- */
  function fieldHtml(key, optional, st) {
    var f = Rate.field(key), a = Inputs.AFFIX[f.kind] || ['', ''], id = 'in-' + key, name = RT.names[key] || f.label;
    return '<div class="rt-field" data-field="' + esc(key) + '"><label for="' + id + '">' + esc(f.label) + (optional ? ' <span class="opt">optional</span>' : '') + '</label>'
      + '<div class="rt-stepper"><button type="button" class="rt-pm" id="less-' + esc(key) + '" data-step="-1" data-key="' + esc(key) + '" aria-label="Less: ' + esc(name) + '">&minus;</button>'
      + '<span class="rt-shell">' + (a[0] ? '<span class="affix">' + a[0] + '</span>' : '') + '<input id="' + id + '" type="text" inputmode="decimal" data-key="' + esc(key) + '" data-kind="' + esc(f.kind) + '" value="' + esc(Inputs.show(f.kind, st.facts[key])) + '" placeholder="tap below" aria-describedby="' + id + '-h"/>' + (a[1] ? '<span class="affix">' + a[1] + '</span>' : '') + '</span>'
      + '<button type="button" class="rt-pm" id="more-' + esc(key) + '" data-step="1" data-key="' + esc(key) + '" aria-label="More: ' + esc(name) + '">+</button></div>'
      + '<div class="rt-chips" id="chips-' + esc(key) + '" role="group" aria-label="Values to tap for ' + esc(name) + '"></div>'
      + '<span class="help" id="' + id + '-h">' + esc(f.help) + '</span></div>';
  }
  function buildForm(st) {
    var html = '<fieldset class="rt-sec" id="sec-start" style="margin:0"><div class="rt-sec-head"><h2>What kind of business is it?</h2><span class="rt-chip">one tap</span></div><p class="lede">Pick the closest. It loads a made-up starting point so there is something to nudge, never a benchmark.</p><div class="rt-kinds" id="rt-kinds"></div></fieldset>';
    html += RT.form.map(function (sec) {
      var offer = sec.offer ? RT.offers.filter(function (o) { return o.id === sec.offer; })[0] : null;
      return '<fieldset class="rt-sec" id="sec-' + esc(sec.id) + '" style="margin:0"><div class="rt-sec-head"><h2>' + esc(sec.title) + '</h2><span class="rt-chip" id="chip-' + esc(sec.id) + '"></span></div><p class="lede">' + esc(sec.lede) + '</p>'
        + (sec.what ? '<details class="rt-what"><summary>What is this for?</summary><p>' + esc(sec.what) + '</p></details>' : '')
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
    function setBox(key, v) { var inp = el('in-' + key); inp.value = Inputs.show(inp.getAttribute('data-kind'), v); Store.setFact(key, v); paint(); }
    form.querySelectorAll('input[data-kind]').forEach(function (inp) {
      var k = inp.getAttribute('data-key'), kind = inp.getAttribute('data-kind');
      inp.addEventListener('input', function () { clearTimeout(timers[k]); timers[k] = setTimeout(function () { Store.setFact(k, Inputs.parse(kind, inp.value)); paint(); }, 300); });
      inp.addEventListener('change', function () { clearTimeout(timers[k]); var v = Inputs.parse(kind, inp.value), was = Store.load().facts[k]; inp.value = Inputs.show(kind, v); if ((was === undefined ? null : was) === v) return; Store.setFact(k, v); paint(); });
    });
    /* Every tap on the form: a value to pick, a minus or a plus, a yes or a not yet, a kind of business. */
    form.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null; if (!b || !form.contains(b)) return;
      if (b.hasAttribute('data-pick')) { setBox(b.getAttribute('data-key'), Number(b.getAttribute('data-pick'))); return; }
      if (b.hasAttribute('data-step')) { var k = b.getAttribute('data-key'); clearTimeout(timers[k]); setBox(k, Inputs.step(Rate.field(k).kind, Store.load().facts[k], Number(b.getAttribute('data-step')))); return; }
      if (b.hasAttribute('data-flag')) { Store.setFact(b.getAttribute('data-flag'), b.getAttribute('data-value')); paint(); return; }
      if (b.hasAttribute('data-start')) { loadStart(b.getAttribute('data-start')); }
    });
    form.querySelectorAll('input[type="checkbox"]').forEach(function (c) { c.addEventListener('change', function () { Store.setCheck(c.getAttribute('data-level'), c.getAttribute('data-item'), c.checked); paint(); }); });
  }
  function loadStart(id) {
    var s = RT.starts.filter(function (x) { return x.id === id; })[0]; if (!s) return;
    remember();
    var prev = Store.load(), facts = { startKind: s.id }; Object.keys(s.facts).forEach(function (k) { facts[k] = s.facts[k]; });
    tried = []; refill(Store.swap({ facts: facts, quizzes: prev.quizzes, checks: {} }));
    say(s.label + ' loaded. ' + RT.startsNote, Store.hasAnything(undoState)); paint();
  }
  /* Put the stored values back in the boxes (after a starting point, the example, an undo or a reset). */
  function refill(st) {
    el('rt-form').querySelectorAll('input[data-kind]').forEach(function (inp) { inp.value = Inputs.show(inp.getAttribute('data-kind'), st.facts[inp.getAttribute('data-key')]); });
    el('rt-form').querySelectorAll('input[type="checkbox"]').forEach(function (c) { c.checked = !!(st.checks[c.getAttribute('data-level')] || {})[c.getAttribute('data-item')]; });
  }
  /* The values a box offers to tap. A cost is offered as a share of its price once the price is known. */
  function chipsFor(key, st) {
    var f = Rate.field(key), u = unitOf(f.kind), of = RT.picksShareOf[key], price = of ? st.facts[of] : undefined, cur = st.facts[key], list;
    if (of && price > 0) list = RT.shares.map(function (sh) { var v = Math.round(price * sh / 100); return { v: v, label: sh + '% of price', sub: fmt(v, 'cents') }; });
    else list = (RT.picks[key] || []).map(function (x) { var v = f.kind === 'cents' ? x * 100 : x; return { v: v, label: fmt(v, u), sub: '' }; });
    return list.map(function (c) { return '<button type="button" class="rt-pick" data-key="' + esc(key) + '" data-pick="' + c.v + '" aria-pressed="' + (cur === c.v) + '">' + esc(c.label) + (c.sub ? ' <small>' + esc(c.sub) + '</small>' : '') + '</button>'; }).join('');
  }
  /* The parts of the form that follow the answers, without rebuilding a box. */
  function paintForm(st, R) {
    put(el('rt-kinds'), RT.starts.map(function (s) { return '<button type="button" class="rt-kind" id="start-' + esc(s.id) + '" data-start="' + esc(s.id) + '" aria-pressed="' + (st.facts.startKind === s.id) + '"><b>' + esc(s.label) + '</b><span>' + esc(s.blurb) + '</span></button>'; }).join(''));
    RT.offers.forEach(function (o) {
      var flag = st.facts[o.flag], filled = o.keys.some(function (k) { return st.facts[k] !== undefined; }), yes = flag === 'yes' || (flag !== 'no' && filled), no = flag === 'no';
      el('has-' + o.id + '-yes').setAttribute('aria-pressed', yes ? 'true' : 'false');
      el('has-' + o.id + '-no').setAttribute('aria-pressed', no ? 'true' : 'false');
      el('fields-' + o.id).hidden = no; el('none-' + o.id).hidden = !no;
    });
    RT.form.forEach(function (sec) {
      var chip = el('chip-' + sec.id), none = sec.offer && R.none[sec.offer];
      var left = sec.keys.filter(function (k) { return st.facts[k] === undefined; }).length;
      var text = none ? 'not yet' : !sec.keys.length ? 'optional' : left ? left + ' to go' : 'done';
      chip.textContent = text; chip.className = 'rt-chip' + (text === 'done' ? ' is-done' : '');
      sec.keys.concat(sec.optional || []).forEach(function (k) { put(el('chips-' + k), chipsFor(k, st)); });
    });
    RT.parts.filter(function (p) { return p.checklist; }).forEach(function (p) {
      var lv = Model.level(p.checklist), t = st.checks[lv.id], n = t ? lv.items.filter(function (it) { return t[it.id]; }).length : 0;
      el('checkn-' + p.id).textContent = t ? n + ' of ' + lv.items.length : 'not rated';
    });
  }

  /* ---- The top of the page ----------------------------------------------------- */
  function paintActions(st) {
    var any = Store.hasAnything(st), host = el('rt-actions');
    var html = asking ? '<span class="rt-none">' + (standalone ? 'Clear every number on this page?' : 'Clear every number on this page and in the workbook?') + '</span><button type="button" class="slaf-btn slaf-btn--primary" data-act="clear-yes" id="btn-clear-yes">Yes, clear it</button><button type="button" class="slaf-btn slaf-btn--quiet" data-act="clear-no" id="btn-clear-no">Keep it</button>'
      : '<button type="button" class="slaf-btn' + (any ? '' : ' slaf-btn--primary') + '" data-act="demo" id="btn-demo">' + (any ? 'Replace with example numbers' : 'Try with example numbers') + '</button>' + (any ? '<button type="button" class="slaf-btn slaf-btn--quiet" data-act="reset" id="btn-reset">Start over</button>' : '');
    put(host, html);
  }
  function act(name, b) {
    if (name === 'demo') { remember(); tried = []; refill(Store.loadDemo(T.demo, T.levels.levels)); say('Example numbers loaded: a made-up six-week fitness challenge. Tap any number and the rating follows.', Store.hasAnything(undoState)); paint(); }
    else if (name === 'reset') { asking = true; paint(); el('btn-clear-no').focus(); }
    else if (name === 'clear-yes') { remember(); asking = false; tried = []; refill(Store.reset()); say('Cleared.', true); paint(); }
    else if (name === 'clear-no') { asking = false; paint(); }
    else if (name === 'undo') { if (!undoState) return; var back = undoState; undoState = null; tried = []; refill(Store.swap(back)); say('Put back.'); paint(); }
    else if (name === 'rank') { rankBy = b.getAttribute('data-rank'); paint(); }
    else if (name === 'try') { var id = b.getAttribute('data-id'), i = tried.indexOf(id); if (i >= 0) tried.splice(i, 1); else tried.push(id); paint(); }
    else if (name === 'whatif-clear') { tried = []; paint(); }
    else if (name === 'whatif-keep') {
      var w = Rate.whatIf(Store.load(), stack()); if (!w.applied.length) return;
      remember(); var st = Store.load(); Object.keys(w.facts).forEach(function (k) { st.facts[k] = w.facts[k]; });
      tried = []; refill(Store.swap(st)); say('Those are your numbers now.', true); paint();
    }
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
      put(host, '<div class="rt-card rt-empty"><div class="rt-scorecard">' + Charts.score(null) + '<div><h2>Your rating appears here</h2><p class="rt-lede" style="font-size:var(--text-sm)">Pick a kind of business to start from, or tap in four numbers and say "I have one" or "Not yet" for the other three offers.</p></div></div>'
        + '<ul><li>A score out of 100, and what it means</li><li>The moves, ranked by the dollars each would add in a month</li><li>A what-if: tick moves and stress tests to see them together</li></ul>'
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
  function tryBtn(m) { var on = tried.indexOf(m.id) >= 0; return m.blocked ? '' : '<button type="button" class="rt-try" data-act="try" data-id="' + esc(m.id) + '" id="try-' + esc(m.id) + '" aria-pressed="' + on + '">' + (on ? 'In the what-if' : 'Try it') + '</button>'; }
  /* The moves in the what-if, in the order they make sense: offers added first, then tuned, then stressed. */
  function stack() {
    var order = RT.additions.concat(RT.moves, RT.stress).map(function (d) { return d.id; });
    return tried.slice().sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
  }
  function paintWhatIf(st, R) {
    var host = el('rt-whatif');
    if (!R.ready || !tried.length) { put(host, ''); return; }
    var w = Rate.whatIf(st, stack()), defs = RT.additions.concat(RT.moves, RT.stress);
    function name(id) { var d = defs.filter(function (x) { return x.id === id; })[0]; return d ? d.label : id; }
    function pair(k, a, b, unit, good) { return '<div class="rt-fig"><span class="k">' + esc(k) + '</span><span class="v"><span class="was">' + esc(a) + '</span> <span class="to">to</span> <span class="is-' + good + '">' + esc(b) + '</span></span></div>'; }
    var f0 = w.from.figures, f1 = w.to.figures, up = w.d30 >= 0;
    put(host, '<div class="rt-card rt-whatif"><div class="rt-cardhead"><h2>What if: ' + w.applied.length + (w.applied.length === 1 ? ' change' : ' changes together') + '</h2></div>'
      + '<p class="rt-none">' + esc(w.applied.map(name).join(' + ')) + '.' + (w.skipped.length ? ' Left out, because it no longer applies: ' + esc(w.skipped.map(name).join(', ')) + '.' : '') + '</p>'
      + '<div class="rt-figs">' + pair('Score', String(w.from.score), String(w.to.score), null, w.dScore >= 0 ? 'good' : 'out')
      + pair('30-day ratio', f0.ratio30 === null ? 'free' : fmt(f0.ratio30, 'ratio'), f1.ratio30 === null ? 'free' : fmt(f1.ratio30, 'ratio'), null, ratioStatus(f1.ratio30))
      + pair('A month of customers', fmt(f0.month30, 'cents'), fmt(f1.month30, 'cents'), null, up ? 'good' : 'out')
      + pair('The same month, over a lifetime', fmt(f0.monthLife, 'cents'), fmt(f1.monthLife, 'cents'), null, w.dLife >= 0 ? 'good' : 'out') + '</div>'
      + '<p class="rt-none" style="font-size:var(--text-xs)">' + esc(money(w.d30)) + ' a month in the first 30 days, ' + esc(money(w.dLife)) + ' over a lifetime. Changes overlap, so together is not the sum of each alone.</p>'
      + '<div class="rt-actions"><button type="button" class="slaf-btn slaf-btn--primary" data-act="whatif-keep" id="btn-whatif-keep">Make these my numbers</button><button type="button" class="slaf-btn slaf-btn--quiet" data-act="whatif-clear" id="btn-whatif-clear">Clear the what-if</button></div></div>');
  }
  function paintMoves(st, R) {
    var card = el('rt-movescard'), host = el('rt-moves'), head = el('rt-moves-head'); card.hidden = !R.ready; if (!R.ready) return;
    var key = keyOf(), window_ = windowWords();
    var ranked = Rate.rank(R.moves, rankBy), gains = ranked.filter(function (m) { return m[key] > 0; }), rest = ranked.filter(function (m) { return !(m[key] > 0); });
    var max = gains.length ? gains[0][key] : 1, top = gains[0], n = R.values.newCustomers;
    put(head, '<div class="rt-cardhead"><h2>What moves the needle most</h2><div class="rt-rank" role="group" aria-label="Rank the moves by"><button type="button" id="rank-d30" data-act="rank" data-rank="d30" aria-pressed="' + (rankBy === 'd30') + '">First 30 days</button><button type="button" id="rank-life" data-act="rank" data-rank="life" aria-pressed="' + (rankBy === 'life') + '">Lifetime</button></div></div>');
    var html = '<p class="rt-lede" style="font-size:var(--text-sm)">Each move is tried on your numbers, one at a time. The dollars are what a month of ' + esc(fmt(n, 'count')) + ' customers would add ' + window_ + ' if the move worked. Tap "Try it" on any of them to see several together.</p>';
    if (top) html += '<div class="rt-top"><span class="slaf-eyebrow">Start here</span><b>' + esc(top.label) + '</b><span class="gain">' + esc(money(top[key])) + ' <small>a month, ' + window_ + '</small></span><p>' + esc(top.how) + '</p>' + (top.assumes ? '<p class="assumes">' + esc(top.assumes) + ' Tap the real numbers in to replace the guess.</p>' : '') + '<p class="what">' + esc(changeLine(top)) + '</p><p class="what">' + levelRef(top.level) + '</p><div>' + tryBtn(top) + '</div></div>';
    else html += '<p class="rt-none">No move here adds money ' + window_ + ' on these numbers. Try the other window.</p>';
    if (gains.length > 1) html += '<ol class="rt-moves">' + gains.slice(1).map(function (m, i) {
      return '<li class="rt-move"><div class="rt-move-head"><span class="rk">' + (i + 2) + '</span><b>' + esc(m.label) + '</b><span class="gain">' + esc(money(m[key])) + '</span>' + tryBtn(m) + '</div><div class="rt-track"><i style="width:' + Math.max(1, m[key] / max * 100).toFixed(1) + '%"></i></div>'
        + '<details><summary>How, and what changes</summary><p class="how">' + esc(m.how) + '</p>' + (m.assumes ? '<p>' + esc(m.assumes) + '</p>' : '') + '<p>' + esc(changeLine(m)) + '</p><p>' + levelRef(m.level) + '</p></details></li>';
    }).join('') + '</ol>';
    if (rest.length) html += '<div class="rt-sub">No gain ' + window_ + '</div><ol class="rt-moves">' + rest.map(function (m) {
      var other = rankBy === 'life' ? m.d30 : m.dLife, otherWords = rankBy === 'life' ? 'in the first 30 days' : 'over a lifetime';
      var g = m.blocked ? '<span class="gain is-nil">not sized</span>' : m[key] < 0 ? '<span class="gain is-loss">' + esc(money(m[key])) + '</span>' : '<span class="gain is-nil">$0</span>';
      return '<li class="rt-move"><div class="rt-move-head"><span class="rk"></span><b>' + esc(m.label) + '</b>' + g + tryBtn(m) + '</div><p>' + esc(m.blocked ? m.blocked : (other > 0 ? 'Worth ' + money(other) + ' a month ' + otherWords + '. ' : '') + (m[key] < 0 ? 'On these numbers it costs money ' + window_ + ': check the price covers delivery.' : '')) + '</p></li>';
    }).join('') + '</ol>';
    put(host, html);
  }
  function paintStress(st, R) {
    var host = el('rt-stress'); if (!R.ready || !R.stress.length) { put(host, ''); return; }
    var key = keyOf(), window_ = windowWords(), list = R.stress.slice().sort(function (a, b) { return a[key] - b[key]; });
    var worst = Math.max.apply(null, list.map(function (m) { return Math.abs(m[key]); }).concat([1]));
    put(host, '<div class="rt-card"><h2>Stress tests</h2><p class="rt-lede" style="font-size:var(--text-sm)">What if it gets worse, or you spend more? Each is tried alone on your numbers; the dollars are the change to a month of customers ' + window_ + '. Tap "Try it" to stack several, with moves or without.</p><ol class="rt-moves">'
      + list.map(function (m) {
        var v = m[key], cls = v < 0 ? 'is-loss' : v > 0 ? '' : 'is-nil';
        return '<li class="rt-move"><div class="rt-move-head"><span class="rk"></span><b>' + esc(m.label) + '</b><span class="gain ' + cls + '">' + esc(v === 0 ? '$0' : money(v)) + '</span>' + tryBtn(m) + '</div><div class="rt-track"><i class="' + (v < 0 ? 'is-loss' : '') + '" style="width:' + Math.max(1, Math.abs(v) / worst * 100).toFixed(1) + '%"></i></div><p>' + esc(m.how) + ' ' + esc(changeLine(m)) + '</p></li>';
      }).join('') + '</ol></div>');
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
    var host = el('rt-how'); if (host.__html) return;
    put(host, '<details class="rt-how"><summary>How the score is built</summary><div class="rt-table-wrap"><table class="rt-table"><thead><tr><th scope="col">Part</th><th scope="col">Measure</th><th scope="col">Full marks at</th><th scope="col">Weight</th></tr></thead><tbody>'
      + RT.parts.map(function (p) { return p.measures.map(function (m, i) { return '<tr>' + (i === 0 ? '<th scope="row" rowspan="' + p.measures.length + '">' + esc(p.label) + ' (' + p.weight + '%)</th>' : '') + '<td>' + esc(m.label) + '. ' + esc(m.says) + '</td><td class="n">' + (m.id === 'design' ? 'every check' : esc(fmt(m.target, m.unit)) + (m.lowerIsBetter ? ' or under' : '')) + '</td><td class="n">' + m.weight + '%</td></tr>'; }).join(''); }).join('')
      + '</tbody></table></div><p class="rt-none" style="font-size:var(--text-xs);margin-top:var(--space-2)">' + esc(RT.confidenceNote) + '</p></details>');
  }
  function paintBar(st, R) {
    var bar = el('rt-bar'); bar.hidden = false;
    if (!R.ready) { put(bar, '<b>No score yet</b><span>' + R.missing.length + ' answers to go</span>'); return; }
    if (tried.length) { var w = Rate.whatIf(st, stack()); put(bar, '<b>What if: ' + w.from.score + ' to ' + w.to.score + '</b><span>' + esc(money(w[keyOf()])) + ' a month</span>'); return; }
    var top = Rate.rank(R.moves, rankBy).filter(function (m) { return m[keyOf()] > 0; })[0];
    put(bar, '<b>Score ' + R.score + '</b><span>' + (top ? esc(top.label + ' ' + money(top[keyOf()])) : esc(R.verdict.label)) + '</span>');
  }
  function paint() {
    var st = Store.load(), R = Rate.read(st);
    /* A move that no longer applies drops out of the what-if on its own. */
    if (R.ready) { var live = {}; R.moves.concat(R.stress).forEach(function (m) { if (!m.blocked) live[m.id] = true; }); tried = tried.filter(function (id) { return live[id]; }); } else tried = [];
    paintActions(st); paintForm(st, R); paintScore(st, R); paintWhatIf(st, R); paintMoves(st, R); paintStress(st, R); paintParts(st, R); paintChart(st, R); paintFixes(st, R); paintHow(); paintBar(st, R);
  }

  Tables.load('data/').then(function (tables) {
    T = tables; RT = T.rating; Model.use(T); Rate.use(T);
    if (standalone) { var w = el('rt-workbook'); if (w) w.hidden = true; }
    buildForm(Store.load());
    /* Every tap outside the form: the buttons carry what they do. */
    document.addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('button[data-act]') : null; if (b) act(b.getAttribute('data-act'), b); });
    paint();
  }).catch(function (e) { el('rt-say').textContent = 'The page could not load its tables (' + e.message + '). Reload to try again.'; });
})();
