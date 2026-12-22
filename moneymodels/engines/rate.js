/* ==========================================================================
   moneymodels/engines/rate.js, the rating and the moves. MM-007.
   --------------------------------------------------------------------------
   Pure. A store state in, a reading out: a score out of 100, the five parts
   it is made of, and every move the page can try, each with what it would
   be worth. Nothing is written.

     Rate.use(tables)        the rules in data/rating.json
     Rate.read(state)        { ready, missing, score, verdict, figures,
                               parts, moves, fixes, none }
     Rate.whatIf(state, ids) a stack of moves laid together: from, to, the facts changed
     Rate.field(key)         the level field that asks for a fact

   One formula, one function: every money figure comes from engines/model.js
   (Model.recipe over a values map); this file only decides which facts go
   in. An offer the owner says they do not have counts as typed zeros, which
   is an answer, not a blank. A missing fact still makes the rating "not
   yet" and is named in `missing`.

   A move is scored by running the same reading again with one thing
   changed. Its worth is the change in a month's cohort: customers times
   30-day cash, less what was spent to get them (and the same over a
   lifetime). That is arithmetic on the numbers typed, not a forecast.
   ========================================================================== */
(function (root, factory) {
  var Model = (typeof module === 'object' && module.exports) ? require('./model.js') : (root.MM && root.MM.Model);
  var api = factory(Model);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) { root.MM = root.MM || {}; root.MM.Rate = api; }
})(typeof self !== 'undefined' ? self : null, function (Model) {
  'use strict';
  var RT = null, FIELDS = {};
  function use(tables) {
    RT = tables.rating; FIELDS = {};
    tables.levels.levels.forEach(function (lv) { (lv.fields || []).forEach(function (f) { FIELDS[f.key] = { key: f.key, kind: f.kind, label: f.label, help: f.help || '', level: lv.id, planet: lv.planet }; }); });
    return api;
  }
  function has(v) { return v !== null && v !== undefined && v !== ''; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function field(key) { return FIELDS[key] || null; }

  /* The facts the reading runs on: what was typed, with an absent offer's
     numbers set to the zeros "I do not have one" means. */
  function effective(facts) {
    var v = {}, none = {};
    Object.keys(facts || {}).forEach(function (k) { if (has(facts[k])) v[k] = facts[k]; });
    RT.offers.forEach(function (o) {
      if (v[o.flag] === 'no') { none[o.id] = true; Object.keys(o.none).forEach(function (k) { v[k] = o.none[k]; }); }
    });
    return { v: v, none: none };
  }
  function missingOf(v, none) {
    var out = [];
    RT.core.forEach(function (k) { if (!has(v[k])) out.push({ key: k, section: sectionOf(k) }); });
    RT.offers.forEach(function (o) { if (!none[o.id]) o.keys.forEach(function (k) { if (!has(v[k])) out.push({ key: k, section: o.id, offer: o.id }); }); });
    return out;
  }
  function sectionOf(key) { var s = RT.form.filter(function (f) { return f.keys.indexOf(key) >= 0 || (f.optional || []).indexOf(key) >= 0; })[0]; return s ? s.id : null; }
  function fig(id, v) { var r = Model.recipe(id, null, v); return r && r.ready && typeof r.value === 'number' ? r.value : null; }

  function figures(v) {
    var timed = has(v.upWhen) && has(v.planFirstShare) && has(v.contFirstDays);
    var cac = fig('cac', v), planned = fig('gp30', v), cash30 = timed ? fig('cash30Verified', v) : planned;
    var ltgp = fig('ltgp', v), collected = fig('collected30', v), attrGp = fig('attrGp', v);
    var n = v.newCustomers, spend = v.adSpend;
    return { timed: timed, cac: cac, cash30: cash30, planned30: planned, collected30: collected, ltgp: ltgp, attrGp: attrGp,
      ratio30: cac > 0 && cash30 !== null ? cash30 / cac : null, ltgpCac: cac > 0 && ltgp !== null ? ltgp / cac : null,
      net30: cash30 !== null && cac !== null ? cash30 - cac : null,
      month30: cash30 !== null && has(n) && has(spend) ? n * cash30 - spend : null,
      monthLife: ltgp !== null && has(n) && has(spend) ? n * ltgp - spend : null,
      freeCustomers: cac === 0 };
  }

  /* What each measure reads. null means "cannot say yet". */
  var MEASURE = {
    ratio30: function (c) { return c.f.freeCustomers ? Infinity : c.f.ratio30; },
    ltgpCac: function (c) { return c.f.freeCustomers ? Infinity : c.f.ltgpCac; },
    margin30: function (c) { return c.f.collected30 > 0 && c.f.planned30 !== null ? c.f.planned30 / c.f.collected30 * 100 : null; },
    coversCac: function (c) { return c.f.freeCustomers ? Infinity : (c.f.cac > 0 && c.f.attrGp !== null ? c.f.attrGp / c.f.cac : null); },
    attrConversion: function (c) { return has(c.v.attrConversion) ? c.v.attrConversion : null; },
    upTake: function (c) { return has(c.v.upTake) ? c.v.upTake : null; },
    stepUp: function (c) { return !has(c.v.upPrice) || !has(c.v.attrPrice) ? null : c.v.attrPrice > 0 ? c.v.upPrice / c.v.attrPrice : (c.v.upPrice > 0 ? Infinity : 0); },
    downTake: function (c) { return has(c.v.downTake) ? c.v.downTake : null; },
    contJoin: function (c) { return has(c.v.contJoin) ? c.v.contJoin : null; },
    churn: function (c) { return has(c.v.churn) ? c.v.churn : null; },
    design: function (c) {
      var lv = Model.level(c.part.checklist); if (!lv) return null;
      var t = (c.checks || {})[lv.id]; if (!t) return null;            /* never opened: not rated */
      return lv.items.filter(function (it) { return t[it.id]; }).length / lv.items.length * 100;
    }
  };
  function scoreMeasure(m, value) {
    if (m.id === 'design') return clamp01(value / 100);
    if (m.lowerIsBetter) return value <= m.target ? 1 : clamp01(m.target / value);
    return value === Infinity ? 1 : clamp01(value / m.target);
  }
  function parts(v, none, checks, f) {
    return RT.parts.map(function (p) {
      if (p.offer && none[p.offer]) return { id: p.id, label: p.label, weight: p.weight, score: 0, absent: true, measures: [] };
      var ms = [], wsum = 0, acc = 0;
      p.measures.forEach(function (m) {
        var value = MEASURE[m.id]({ v: v, f: f, checks: checks, part: p });
        if (value === null || value === undefined || (typeof value === 'number' && isNaN(value))) { if (!m.optional) ms.push({ id: m.id, label: m.label, says: m.says, unit: m.unit || null, target: m.target, value: null, score: null }); return; }
        var s = scoreMeasure(m, value);
        ms.push({ id: m.id, label: m.label, says: m.says, unit: m.id === 'design' ? 'percent' : (m.unit || null), target: m.id === 'design' ? 100 : m.target, lowerIsBetter: !!m.lowerIsBetter, value: value, score: Math.round(s * 100) });
        wsum += m.weight; acc += m.weight * s;
      });
      return { id: p.id, label: p.label, weight: p.weight, score: wsum ? Math.round(acc / wsum * 100) : null, absent: false, measures: ms };
    });
  }
  function evaluate(facts, checks) {
    var e = effective(facts), missing = missingOf(e.v, e.none), ready = missing.length === 0;
    var f = figures(e.v), ps = ready ? parts(e.v, e.none, checks, f) : [];
    var score = ready && ps.every(function (p) { return p.score !== null; }) ? Math.round(ps.reduce(function (s, p) { return s + p.weight * p.score; }, 0) / 100) : null;
    return { v: e.v, none: e.none, missing: missing, ready: ready && score !== null, figures: f, parts: ps, score: score };
  }

  /* ---- The moves --------------------------------------------------------------- */
  function holds(rule, v) {
    var x = v[rule.key]; if (!has(x)) return false;
    return rule.op === '>' ? x > rule.value : rule.op === '<' ? x < rule.value : rule.op === '>=' ? x >= rule.value : rule.op === '<=' ? x <= rule.value : x === rule.value;
  }
  function applyChange(facts, ch) {
    var x = facts[ch.key], y = ch.op === 'add' ? x + ch.value : ch.op === 'mul' ? x * ch.value : ch.value;
    if (has(ch.max) && y > ch.max) y = ch.max;
    if (has(ch.min) && y < ch.min) y = ch.min;
    if (FIELDS[ch.key] && FIELDS[ch.key].kind === 'cents') y = Math.round(y);   /* money stays whole cents */
    facts[ch.key] = y;
    return { key: ch.key, from: x, to: y };
  }
  function costShare(v, priceKey, costKey) { return v[priceKey] > 0 && has(v[costKey]) ? v[costKey] / v[priceKey] : RT.defaultCostShare / 100; }
  function addition(def, base) {
    var v = base.v, a = def.assume, basis = v[a.priceOf];
    if (!base.none[def.offer]) return null;
    if (def.requires && base.none[def.requires]) return { blocked: 'A ' + offerLabel(def.offer) + ' follows an ' + offerLabel(def.requires) + '. Add that first.' };
    if (!(basis > 0)) return { blocked: 'Needs a paid ' + (a.priceOf === 'attrPrice' ? 'first offer' : 'upsell') + ' to size it against.' };
    var price = Math.round(basis * a.priceTimes), share = a.priceOf === 'upPrice' ? costShare(v, 'upPrice', 'upCost') : costShare(v, 'attrPrice', 'attrCost'), cost = Math.round(price * share), set = {};
    if (def.offer === 'up') set = { hasUpsell: 'yes', upPrice: price, upCost: cost, upTake: a.take };
    if (def.offer === 'down') set = { hasDownsell: 'yes', downPrice: price, downCost: cost, downTake: a.take };
    if (def.offer === 'cont') set = { hasContinuity: 'yes', contPrice: price, contCost: cost, contJoin: a.join, churn: a.churn };
    return { set: set };
  }
  function offerLabel(id) { var o = RT.offers.filter(function (x) { return x.id === id; })[0]; return o ? o.label : id; }
  function delta(base, next) {
    var b = base.figures, n = next.figures;
    return { d30: n.month30 !== null && b.month30 !== null ? Math.round(n.month30 - b.month30) : null, dLife: n.monthLife !== null && b.monthLife !== null ? Math.round(n.monthLife - b.monthLife) : null,
      ratioFrom: b.ratio30, ratioTo: n.ratio30, dScore: next.score !== null && base.score !== null ? next.score - base.score : null, scoreTo: next.score };
  }
  /* One move laid onto a set of facts. Returns the new facts and what changed, or
     null when the move does not apply to them. Used for a single move and for a
     stack of them (whatIf), so both go through the same door. */
  function lay(def, facts, checks) {
    var base = evaluate(facts, checks), f2 = {};
    if (def.assume) {
      var a = addition(def, base); if (!a) return null; if (a.blocked) return { blocked: a.blocked };
      Object.keys(facts).forEach(function (k) { if (has(facts[k])) f2[k] = facts[k]; });
      Object.keys(a.set).forEach(function (k) { f2[k] = a.set[k]; });
      return { facts: f2, changes: [], set: a.set };
    }
    if (def.needs && base.none[def.needs]) return null;
    /* A change applies when its fact is there and its offer exists. A move marked
       `partial` runs on whichever of its changes apply; any other needs them all. */
    var live = def.changes.filter(function (c) { var o = offerOfKey(c.key); return has(base.v[c.key]) && !(o && base.none[o]); });
    if (!live.length || (!def.partial && live.length < def.changes.length)) return null;
    if (def.when && !def.when.every(function (r) { return holds(r, base.v); })) return null;
    Object.keys(facts).forEach(function (k) { if (has(facts[k])) f2[k] = facts[k]; });
    var changes = live.map(function (c) { f2[c.key] = base.v[c.key]; return applyChange(f2, c); });
    if (changes.every(function (c) { return c.from === c.to; })) return null;
    return { facts: f2, changes: changes, set: null };
  }
  function offerOfKey(key) { var o = RT.offers.filter(function (x) { return x.keys.indexOf(key) >= 0 || (key in x.none); })[0]; return o ? o.id : null; }
  function defOf(id) { return RT.moves.concat(RT.additions, RT.stress || []).filter(function (x) { return x.id === id; })[0] || null; }
  function single(def, kind, facts, checks, base) {
    var l = lay(def, facts, checks); if (!l) return null;
    if (l.blocked) return { id: def.id, kind: kind, part: def.part || null, label: def.label, how: def.how, level: def.level || null, changes: [], assumes: null, blocked: l.blocked, d30: null, dLife: null, ratioFrom: null, ratioTo: null, dScore: null, scoreTo: null };
    var next = evaluate(l.facts, checks), d = delta(base, next);
    return { id: def.id, kind: kind, part: def.part || null, label: def.label, how: def.how, level: def.level || null, changes: l.changes, assumes: def.assumes || null, set: l.set, d30: d.d30, dLife: d.dLife, ratioFrom: d.ratioFrom, ratioTo: d.ratioTo, dScore: d.dScore, scoreTo: d.scoreTo };
  }
  /* A stack of moves, laid one on another in the order given. */
  function whatIf(state, ids) {
    var facts = {}, checks = (state && state.checks) || {}, applied = [], skipped = [];
    Object.keys((state && state.facts) || {}).forEach(function (k) { if (has(state.facts[k])) facts[k] = state.facts[k]; });
    var base = evaluate(facts, checks);
    (ids || []).forEach(function (id) {
      var def = defOf(id), l = def ? lay(def, facts, checks) : null;
      if (!l || l.blocked) { skipped.push(id); return; }
      facts = l.facts; applied.push(id);
    });
    var next = evaluate(facts, checks), d = delta(base, next), changed = {};
    Object.keys(facts).forEach(function (k) { if (facts[k] !== ((state && state.facts) || {})[k]) changed[k] = facts[k]; });
    return { applied: applied, skipped: skipped, ready: base.ready && next.ready, from: { score: base.score, figures: base.figures }, to: { score: next.score, figures: next.figures, verdict: next.ready ? verdict(next.score) : null }, d30: d.d30, dLife: d.dLife, dScore: d.dScore, facts: changed };
  }
  function moves(facts, checks, base) {
    var out = [];
    RT.moves.forEach(function (def) { var m = single(def, 'tune', facts, checks, base); if (m) out.push(m); });
    RT.additions.forEach(function (def) { var m = single(def, 'add', facts, checks, base); if (m) out.push(m); });
    return out;
  }
  function stresses(facts, checks, base) {
    var out = [];
    (RT.stress || []).forEach(function (def) { var m = single(def, 'stress', facts, checks, base); if (m) out.push(m); });
    return out;
  }
  function rank(list, by) {
    var key = by === 'life' ? 'dLife' : 'd30';
    return list.slice().sort(function (a, b) { var x = a[key], y = b[key]; return (y === null ? -Infinity : y) - (x === null ? -Infinity : x); });
  }
  /* The checks that are not true yet, weakest part first: fixes that cost nothing to try. */
  function fixes(ps, checks) {
    var out = [];
    RT.parts.filter(function (p) { return p.checklist; }).forEach(function (p) {
      var read = ps.filter(function (x) { return x.id === p.id; })[0]; if (!read || read.absent) return;
      var lv = Model.level(p.checklist), t = (checks || {})[lv.id] || {};
      lv.items.forEach(function (it) { if (!t[it.id]) out.push({ part: p.id, partLabel: p.label, level: lv.id, id: it.id, text: it.text, partScore: read.score }); });
    });
    return out.sort(function (a, b) { return a.partScore - b.partScore; });
  }
  function verdict(score) { return RT.verdicts.filter(function (x) { return score >= x.min; })[0] || RT.verdicts[RT.verdicts.length - 1]; }

  function read(state) {
    state = state || { facts: {}, checks: {} };
    var base = evaluate(state.facts || {}, state.checks || {});
    var out = { ready: base.ready, missing: base.missing, none: base.none, figures: base.figures, parts: base.parts, score: base.score, verdict: base.ready ? verdict(base.score) : null, moves: [], stress: [], fixes: [], values: base.v };
    if (!base.ready) return out;
    out.moves = moves(state.facts || {}, state.checks || {}, base);
    out.stress = stresses(state.facts || {}, state.checks || {}, base);
    out.fixes = fixes(base.parts, state.checks || {});
    return out;
  }
  var api = { use: use, read: read, whatIf: whatIf, rank: rank, field: field, rules: function () { return RT; } };
  return api;
});
