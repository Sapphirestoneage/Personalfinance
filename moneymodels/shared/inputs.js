/* ==========================================================================
   moneymodels/shared/inputs.js, reading and showing a typed box. MM-007.
   --------------------------------------------------------------------------
   One place for what a box means, used by the workbook (app.js) and the
   rating page (rate.js). Empty is not zero: a blank box parses to null and
   the store drops the fact; a typed 0 is 0. Money is typed in dollars and
   kept in integer cents; percents are whole numbers.

     Inputs.parse(kind, raw)   -> number | null
     Inputs.show(kind, value)  -> the text to put back in the box
     Inputs.step(kind, value, dir)  the next value one tap away (dir -1 or 1)
     Inputs.AFFIX              { kind: [before, after] }
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) { root.MM = root.MM || {}; root.MM.Inputs = api; }
})(typeof self !== 'undefined' ? self : null, function () {
  'use strict';
  function parse(kind, raw) {
    var s = String(raw === null || raw === undefined ? '' : raw).replace(/[$,%\s]/g, '');
    if (s === '' || s === '-' || s === '.') return null;
    var x = Number(s); if (!isFinite(x)) return null;
    if (kind === 'cents') return Math.round(x * 100);
    if (kind === 'count' || kind === 'days') return Math.round(x);
    return Math.round(x * 100) / 100;
  }
  function show(kind, v) {
    if (v === null || v === undefined) return '';
    if (kind === 'cents') return (v / 100).toLocaleString('en-US', { minimumFractionDigits: v % 100 ? 2 : 0, maximumFractionDigits: 2 });
    return String(v);
  }
  /* One tap of minus or plus. The step grows with the number, so a $50 price
     moves by $5 and a $5,000 one by $100; nothing goes below zero, a percent
     stops at 100. A blank box starts from zero: the tap is the answer. */
  function step(kind, value, dir) {
    var v = (value === null || value === undefined) ? 0 : value, ref = dir < 0 ? v - 1 : v, by;
    if (kind === 'cents') by = ref < 10000 ? 500 : ref < 100000 ? 2500 : ref < 500000 ? 10000 : 50000;
    else if (kind === 'percent') by = ref < 15 ? 1 : 5;
    else if (kind === 'count') by = ref < 20 ? 1 : ref < 100 ? 5 : 10;
    else by = ref < 14 ? 1 : 7;
    var next = dir < 0 ? Math.ceil(v / by) * by - by : Math.floor(v / by) * by + by;
    if (next < 0) next = 0;
    if (kind === 'percent' && next > 100) next = 100;
    return next;
  }
  var AFFIX = { cents: ['$', ''], percent: ['', '%'], count: ['', ''], days: ['', 'days'] };
  return { parse: parse, show: show, step: step, AFFIX: AFFIX };
});
