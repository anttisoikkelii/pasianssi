// Klondike-pasianssin säännöt. Ei riippuvuuksia, ei DOMia.
// Kortti: {s: maa 0-3 (♠ ♥ ♣ ♦), r: arvo 1-13, up: kuvapuoli ylös}
var Peli = (function () {
  var SUITS = ['♠', '♥', '♣', '♦'];
  var RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  function red(c) { return c.s % 2 === 1; }
  function id(c) { return c.s * 13 + c.r - 1; }
  function top(p) { return p[p.length - 1]; }

  function deal(rand) {
    rand = rand || Math.random;
    var deck = [];
    for (var s = 0; s < 4; s++) for (var r = 1; r <= 13; r++) deck.push({ s: s, r: r, up: false });
    for (var i = deck.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var x = deck[i]; deck[i] = deck[j]; deck[j] = x;
    }
    var st = { stock: [], waste: [], f: [[], [], [], []], t: [[], [], [], [], [], [], []], moves: 0 };
    for (var c = 0; c < 7; c++) {
      for (var k = 0; k <= c; k++) {
        var card = deck.pop();
        card.up = k === c;
        st.t[c].push(card);
      }
    }
    st.stock = deck; // loput, kuvapuoli alas
    return st;
  }

  function clone(st) { return JSON.parse(JSON.stringify(st)); }

  // Mistä pinosta puhutaan: {k:'w'} pakan viereinen, {k:'f', i}, {k:'t', i}
  function pile(st, loc) {
    if (loc.k === 'w') return st.waste;
    if (loc.k === 's') return st.stock;
    if (loc.k === 'f') return st.f[loc.i];
    return st.t[loc.i];
  }

  // Voiko kortin (tai pinon jonka alin se on) laittaa kohteeseen?
  function canPlace(st, card, count, dest) {
    if (dest.k === 'f') {
      if (count !== 1) return false;
      var f = st.f[dest.i], ft = top(f);
      if (!ft) return card.r === 1;
      return ft.s === card.s && ft.r === card.r - 1;
    }
    if (dest.k === 't') {
      var t = st.t[dest.i], tt = top(t);
      if (!tt) return card.r === 13;
      return tt.up && red(tt) !== red(card) && tt.r === card.r + 1;
    }
    return false;
  }

  // Kaikki lailliset kohteet siinä järjestyksessä kuin automaattisiirto niitä kokeilee:
  // kotipino ensin, sitten ei-tyhjä sarake vasemmalta, sitten tyhjä sarake.
  function targets(st, from, index) {
    var src = pile(st, from);
    if (index < 0 || index >= src.length) return [];
    var card = src[index];
    if (!card.up) return [];
    if (from.k === 'w' && index !== src.length - 1) return [];
    if (from.k === 'f' && index !== src.length - 1) return [];
    var count = src.length - index;
    var out = [], i;
    if (from.k !== 'f' && count === 1) {
      // oman maan kotipino ensin, sitten ensimmäinen tyhjä ässälle
      var order = [];
      for (i = 0; i < 4; i++) if (top(st.f[i]) && top(st.f[i]).s === card.s) order.push(i);
      for (i = 0; i < 4; i++) if (!st.f[i].length) order.push(i);
      for (var o = 0; o < order.length; o++) {
        if (canPlace(st, card, 1, { k: 'f', i: order[o] })) { out.push({ k: 'f', i: order[o] }); break; }
      }
    }
    var empty = [];
    for (i = 0; i < 7; i++) {
      if (from.k === 't' && from.i === i) continue;
      var d = { k: 't', i: i };
      if (!canPlace(st, card, count, d)) continue;
      if (st.t[i].length) out.push(d); else empty.push(d);
    }
    // Kuninkaan siirto tyhjästä sarakkeesta toiseen tyhjään ei hyödytä
    var fromEmptyBase = from.k === 't' && index === 0;
    if (!fromEmptyBase && empty.length) out.push(empty[0]);
    return out;
  }

  function flipTops(st) {
    for (var i = 0; i < 7; i++) {
      var tt = top(st.t[i]);
      if (tt && !tt.up) tt.up = true;
    }
  }

  // Tekee siirron, palauttaa true jos onnistui. Muuttaa tilaa.
  function move(st, from, index, dest) {
    var src = pile(st, from);
    if (index < 0 || index >= src.length) return false;
    var card = src[index];
    if (!card.up) return false;
    var count = src.length - index;
    if ((from.k === 'w' || from.k === 'f') && count !== 1) return false;
    if (from.k === dest.k && from.i === dest.i) return false;
    if (!canPlace(st, card, count, dest)) return false;
    var moving = src.splice(index, count);
    var dst = pile(st, dest);
    for (var m = 0; m < moving.length; m++) dst.push(moving[m]);
    flipTops(st);
    st.moves++;
    return true;
  }

  // Pakan napautus: käännä yksi, tai kierrätä jos pakka on tyhjä.
  function draw(st) {
    if (st.stock.length) {
      var c = st.stock.pop(); c.up = true; st.waste.push(c); st.moves++;
      return true;
    }
    if (st.waste.length) {
      while (st.waste.length) { var w = st.waste.pop(); w.up = false; st.stock.push(w); }
      st.moves++;
      return true;
    }
    return false;
  }

  function won(st) {
    for (var i = 0; i < 4; i++) if (st.f[i].length !== 13) return false;
    return true;
  }

  // Voiko loput pelata automaattisesti? Pakka ja käännetty tyhjiä, kaikki kortit näkyvissä.
  function canAutoFinish(st) {
    if (st.stock.length || st.waste.length) return false;
    for (var i = 0; i < 7; i++) for (var k = 0; k < st.t[i].length; k++) if (!st.t[i][k].up) return false;
    return !won(st);
  }

  // Yksi askel automaattista lopetusta: pienin kortti kotipinoon.
  function autoStep(st) {
    var best = null;
    for (var i = 0; i < 7; i++) {
      var p = st.t[i];
      if (!p.length) continue;
      var c = top(p);
      var tg = targets(st, { k: 't', i: i }, p.length - 1);
      if (tg.length && tg[0].k === 'f' && (!best || c.r < best.r)) best = { r: c.r, i: i, d: tg[0] };
    }
    if (!best) return false;
    return move(st, { k: 't', i: best.i }, st.t[best.i].length - 1, best.d);
  }

  return {
    SUITS: SUITS, RANKS: RANKS, red: red, id: id, deal: deal, clone: clone, pile: pile,
    canPlace: canPlace, targets: targets, move: move, draw: draw, won: won,
    canAutoFinish: canAutoFinish, autoStep: autoStep
  };
})();
if (typeof module !== 'undefined') module.exports = Peli;
