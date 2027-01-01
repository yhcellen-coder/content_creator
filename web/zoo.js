/* 鼠、牛、虎、兔、龍、蛇：本專案原創插畫。只有固定圖形，不含任何使用者輸入。 */
var Zoo = (function () {
  'use strict';
  var INK = '#3a2c24', O = ' stroke="#3a2c24" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"'; // 線條跟著歡樂營 logo
  function eyes(x1, x2, y, r) {
    return '<g class="eye" fill="' + INK + '"><circle cx="' + x1 + '" cy="' + y + '" r="' + r + '"/><circle cx="' + x2 + '" cy="' + y + '" r="' + r + '"/></g>';
  }
  function cheeks(x1, x2, y, c) { return '<g fill="' + c + '"><ellipse cx="' + x1 + '" cy="' + y + '" rx="9" ry="8"/><ellipse cx="' + x2 + '" cy="' + y + '" rx="9" ry="8"/></g>'; }
  function smile(x, y, w, d) { // 張嘴笑
    return '<path d="M' + (x - w) + ' ' + y + 'Q' + x + ' ' + (y + 5) + ' ' + (x + w) + ' ' + y + 'Q' + (x + w - 2) + ' ' + (y + d) + ' ' + x + ' ' + (y + d) + 'Q' + (x - w + 2) + ' ' + (y + d) + ' ' + (x - w) + ' ' + y + 'Z" fill="#7c2f3b"/>' +
      '<path d="M' + (x - w * .55) + ' ' + (y + d * .8) + 'Q' + x + ' ' + (y + d * .42) + ' ' + (x + w * .55) + ' ' + (y + d * .8) + 'Q' + x + ' ' + (y + d * 1.12) + ' ' + (x - w * .55) + ' ' + (y + d * .8) + 'Z" fill="#f58a8f"/>';
  }
  function body(c, belly, shirt) {
    return '<path d="M34 224C32 178 58 156 100 156s68 22 66 68Z" fill="' + c + '"' + O + '/>' + (belly ? '<path d="M66 224c-2-30 12-46 34-46s36 16 34 46Z" fill="' + belly + '"/>' : '') + (shirt || '');
  }
  function arm(c, d, paw, side) { return '<g class="arm ' + side + '"><path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="33" stroke-linecap="round"/>' + paw.replace('/>', O + '/>') + '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="22" stroke-linecap="round"/>' + paw + '</g>'; }

  var ART = {
    rat:
      arm('#8cc8ee', 'M152 190Q182 176 180 142', '<circle cx="180" cy="140" r="14" fill="#f7b9bd"/>', 'r') +
      body('#8cc8ee', '#eef7fd') +
      '<g class="head"><g class="ear l"><circle cx="45" cy="60" r="37" fill="#8cc8ee"' + O + '/><circle cx="47" cy="63" r="24" fill="#f7b9bd"/></g><g class="ear r"><circle cx="155" cy="60" r="37" fill="#8cc8ee"' + O + '/><circle cx="153" cy="63" r="24" fill="#f7b9bd"/></g>' +
      '<path d="M100 42c40 0 60 26 60 58 0 24-22 46-44 60-10 7-22 7-32 0-22-14-44-36-44-60 0-32 20-58 60-58Z" fill="#a5d6f5"' + O + '/>' +
      '<path d="M100 104c24 0 36 12 32 28-3 12-12 21-20 27-7 5-17 5-24 0-8-6-17-15-20-27-4-16 8-28 32-28Z" fill="#eef6fb"/>' +
      '<path d="M88 47q2-15 13-19-3 9 0 13 5-9 13-10-5 9-3 16Z" fill="#3a2c24"/>' + eyes(74, 126, 96, 7.5) + cheeks(56, 144, 116, '#f0a184') +
      '<path d="M94 143h12v11q-6 4-12 0Z" fill="#fff" stroke="#c9d8e4" stroke-width="1.5"/><path d="M100 143v12" stroke="#c9d8e4" stroke-width="1.5"/><path d="M84 138q8 8 16 3 8 5 16-3" fill="none" stroke="' + INK + '" stroke-width="3.6" stroke-linecap="round"/>' +
      '<ellipse cx="100" cy="122" rx="12" ry="9" fill="#ef7f8b"/><ellipse cx="96" cy="119" rx="3.6" ry="2.4" fill="#fbd0d3"/>' +
      '<path d="M50 126l-26-5M52 136l-25 5M150 126l26-5M148 136l25 5" stroke="#3a2c24" stroke-width="3" stroke-linecap="round"/></g>',
    ox:
      arm('#c98b55', 'M48 192Q22 182 22 150', '<path d="M8 149q0-16 14-16t14 16q-14 7-28 0Z" fill="#5b4038"/>', 'l') +
      body('#c98b55', '#f6dfbd') +
      '<g class="head"><path d="M58 62C30 62 14 42 20 14c12 20 26 26 50 26Z" fill="#fff3d6"' + O + '/><path d="M142 62c28 0 44-20 38-48-12 20-26 26-50 26Z" fill="#fff3d6"' + O + '/><path d="M20 14c-1 8 0 14 3 20 4-2 7-5 8-8-5-3-8-7-11-12ZM180 14c1 8 0 14-3 20-4-2-7-5-8-8 5-3 8-7 11-12Z" fill="#b98a5d"/>' +
      '<g class="ear l"><path d="M54 76C34 64 14 68 8 82c14 16 32 16 48 8Z" fill="#b87843"' + O + '/><path d="M48 80c-12-6-24-5-29 2 10 7 20 7 29 2Z" fill="#f3b7a4"/></g><g class="ear r"><path d="M146 76c20-12 40-8 46 6-14 16-32 16-48 8Z" fill="#b87843"' + O + '/><path d="M152 80c12-6 24-5 29 2-10 7-20 7-29 2Z" fill="#f3b7a4"/></g>' +
      '<path d="M100 36c32 0 52 18 52 50 0 20-6 34-10 46-5 18-22 26-42 26s-37-8-42-26c-4-12-10-26-10-46 0-32 20-50 52-50Z" fill="#d99c65"' + O + '/>' +
      '<path d="M100 36c10 0 16 4 17 16 1 18-6 46-17 54-11-8-18-36-17-54 1-12 7-16 17-16Z" fill="#f6dfbd"/>' +
      '<path d="M74 46c2-16 14-24 30-22-4 4-4 7-3 9 7-5 15-5 22 0-7 3-8 7-7 11 4-1 8 0 11 3-14 12-38 13-53-1Z" fill="#6d4534"' + O + '/>' + eyes(70, 130, 88, 7.5) +
      '<path d="M100 106c30 0 46 12 46 30 0 17-18 28-46 28s-46-11-46-28c0-18 16-30 46-30Z" fill="#f8c9b6"' + O + '/><ellipse cx="80" cy="124" rx="6.5" ry="5" fill="#b56c60"/><ellipse cx="120" cy="124" rx="6.5" ry="5" fill="#b56c60"/>' + smile(100, 138, 20, 18) + cheeks(52, 148, 108, '#e08a62') + '</g>' +
      '<path d="M78 170q22 12 44 0l-3 9q-19 9-38 0Z" fill="#e2503f"/><path d="M88 182q0-13 12-13t12 13l4 9H84Z" fill="#ffc83a"' + O + '/><circle cx="100" cy="194" r="4.5" fill="#c98a12"/>',
    tiger:
      arm('#ee9a4d', 'M48 190Q20 176 24 142', '<circle cx="24" cy="139" r="16" fill="#fff3dd"/>', 'l') + arm('#ee9a4d', 'M152 190Q180 176 176 142', '<circle cx="176" cy="139" r="16" fill="#fff3dd"/>', 'r') +
      body('#ee9a4d', '#fff3dd', '<path d="M38 200l20 5-21 7ZM162 200l-20 5 21 7Z" fill="' + INK + '"/>') +
      '<g class="head"><g class="ear l"><circle cx="50" cy="50" r="25" fill="#ee9a4d"' + O + '/><circle cx="52" cy="53" r="14" fill="#fff3dd"/></g><g class="ear r"><circle cx="150" cy="50" r="25" fill="#ee9a4d"' + O + '/><circle cx="148" cy="53" r="14" fill="#fff3dd"/></g>' +
      '<path d="M100 32c44 0 68 28 68 66s-28 64-68 64-68-26-68-64 24-66 68-66Z" fill="#f5ab5c"' + O + '/>' +
      '<path d="M34 110c14-10 30-10 44-2 14-8 30-8 44 0 14-8 30-8 44 2-6 32-32 52-66 52s-60-20-66-52Z" fill="#fff3dd"/>' +
      '<g fill="none" stroke="' + INK + '" stroke-width="7" stroke-linecap="round"><path d="M84 45q16-5 32 0M87 58q13-3 26 0M100 43v27M84 71q16-4 32 0"/><path d="M38 84l17 4M36 100l15 1M162 84l-17 4M164 100l-15 1"/></g>' + eyes(70, 130, 96, 8) + cheeks(52, 148, 120, '#e98a62') +
      '<path d="M88 111q12-6 24 0-3 11-12 13-9-2-12-13Z" fill="#e8636b"/>' + smile(100, 129, 21, 22) + '<path d="M84 131l4 8 5-6ZM116 131l-4 8-5-6Z" fill="#fff"/></g>',
    rabbit:
      arm('#fff', 'M150 192Q180 180 178 148', '<circle cx="178" cy="145" r="13" fill="#fff"/>', 'r') +
      body('#fff', '#ffe3e6') +
      '<g class="head"><g class="ear l"><path d="M62 72C42 44 40 4 58 -8c20-4 32 34 30 72Z" fill="#fff"' + O + '/><path d="M66 60C54 38 52 14 60 4c12 2 18 28 18 54Z" fill="#ffb3c0"/></g>' +
      '<g class="ear r"><path d="M112 64c-2-38 8-64 26-70 22-2 48 20 46 42-12 10-26 2-36-10-4 18-8 30-12 44Z" fill="#fff"' + O + '/><path d="M122 58c0-28 6-46 17-50 7 0 12 3 17 7-14 3-20 20-24 45Z" fill="#ffb3c0"/></g>' +
      '<path d="M100 50c40 0 62 22 62 56 0 33-26 54-62 54s-62-21-62-54c0-34 22-56 62-56Z" fill="#fff"' + O + '/>' + eyes(72, 128, 102, 8) + cheeks(54, 146, 122, '#f3ab95') +
      '<path d="M91 115q9-5 18 0-2 9-9 11-7-2-9-11Z" fill="#f47c92"/><path d="M93 135h14v13q-7 4-14 0Z" fill="#fff" stroke="#e7cfd6" stroke-width="1.5"/><path d="M100 135v14" stroke="#e7cfd6" stroke-width="1.5"/><path d="M82 129q9 10 18 1 9 9 18-1" fill="none" stroke="' + INK + '" stroke-width="3.6" stroke-linecap="round"/></g>' +
      '<g class="carrot"><path d="M28 156q16-8 24 4-6 30-34 56-4-34 10-60Z" fill="#ff8b3d"' + O + '/><path d="M29 176l12 3M24 192l10 3" stroke="#d9651b" stroke-width="3.5" stroke-linecap="round"/><path d="M36 156q-14-18-4-30 8 8 8 20 8-14 20-12-2 16-16 24Z" fill="#57b368"' + O + '/></g><circle cx="46" cy="186" r="15" fill="#fff"' + O + '/>',
    dragon:
      arm('#7fcb8a', 'M48 190Q20 178 22 146', '<circle cx="22" cy="143" r="14" fill="#f8df52"/>', 'l') + arm('#7fcb8a', 'M152 190Q180 178 178 146', '<circle cx="178" cy="143" r="14" fill="#f8df52"/>', 'r') +
      body('#7fcb8a', '#fdf3c4', '<path d="M72 192h56M68 208h64" stroke="#e6cf73" stroke-width="5" stroke-linecap="round"/>') +
      '<g class="head"><path d="M66 50C60 34 46 30 42 8c10 2 16 8 20 14 0-10 4-16 10-20 0 20 12 26 16 44Z" fill="#f8df52"' + O + '/><path d="M134 50c6-16 20-20 24-42-10 2-16 8-20 14 0-10-4-16-10-20 0 20-12 26-16 44Z" fill="#f8df52"' + O + '/>' +
      '<g class="ear l"><path d="M46 84C26 74 12 78 4 92c8 2 10 6 10 12 8-3 14-1 18 4 6-4 12-5 18-3Z" fill="#dc6a4e"' + O + '/></g><g class="ear r"><path d="M154 84c20-10 34-6 42 8-8 2-10 6-10 12-8-3-14-1-18 4-6-4-12-5-18-3Z" fill="#dc6a4e"' + O + '/></g>' +
      '<path d="M100 42c38 0 58 22 58 56 0 38-26 62-58 62s-58-24-58-62c0-34 20-56 58-56Z" fill="#93d89c"' + O + '/>' +
      '<path d="M84 48q4-16 16-22 12 6 16 22-16 9-32 0Z" fill="#dc6a4e"' + O + '/>' + eyes(72, 128, 92, 8) + cheeks(56, 144, 114, '#f0a184') +
      '<path d="M100 106c26 0 40 10 40 26 0 18-16 30-40 30s-40-12-40-30c0-16 14-26 40-26Z" fill="#fdf3c4"' + O + '/><ellipse cx="86" cy="119" rx="5" ry="4" fill="#7a9a54"/><ellipse cx="114" cy="119" rx="5" ry="4" fill="#7a9a54"/>' + smile(100, 131, 20, 20) +
      '<path d="M84 133l4 7 5-6ZM116 133l-4 7-5-6Z" fill="#fff"/><path d="M62 124Q40 120 34 134M138 124q22-4 28 10" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/></g>',
    snake:
      '<path d="M28 224C14 196 34 176 62 180c-6-18 10-34 38-34s46 14 40 34c30-4 46 16 32 44Z" fill="#b9a3e3"' + O + '/><path d="M60 180q40 22 80 0M30 206q70 26 140 0" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/>' +
      '<g fill="#f8df52"><circle cx="62" cy="200" r="7"/><circle cx="100" cy="208" r="7"/><circle cx="138" cy="200" r="7"/></g>' +
      '<g class="arm r"><path d="M166 196q26-8 20-34-3-12 6-18" fill="none" stroke="' + INK + '" stroke-width="22" stroke-linecap="round"/><path d="M166 196q26-8 20-34-3-12 6-18" fill="none" stroke="#b9a3e3" stroke-width="11" stroke-linecap="round"/></g>' +
      '<g class="head"><path d="M100 44c42 0 66 22 66 56 0 36-28 58-66 58s-66-22-66-58c0-34 24-56 66-56Z" fill="#cbb8ee"' + O + '/>' +
      '<path d="M100 60l13 12-13 12-13-12Z" fill="#f8df52"' + O.replace('"6"', '"4.5"') + '/><circle cx="68" cy="64" r="5" fill="#a48bd6"/><circle cx="132" cy="64" r="5" fill="#a48bd6"/>' + eyes(68, 132, 98, 8.5) + cheeks(52, 148, 120, '#f0a184') +
      '<path d="M78 122q22 18 44 0" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/><path d="M100 131v17M100 148l-8 10M100 148l8 10" fill="none" stroke="#dc4f43" stroke-width="6" stroke-linecap="round"/><circle cx="93" cy="111" r="2.6" fill="' + INK + '"/><circle cx="107" cy="111" r="2.6" fill="' + INK + '"/>' +
      '<path d="M58 50C60 26 78 16 100 16s40 10 42 34q-42-14-84 0Z" fill="#6fbff2"' + O + '/><path d="M134 42q26-2 36 12-20 6-38-4Z" fill="#6fbff2"' + O + '/><circle cx="100" cy="15" r="6" fill="#f8df52"' + O.replace('"6"', '"4.5"') + '/></g>'
  };
  var KINDS = ['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake'], NAMES = { rat: '鼠', ox: '牛', tiger: '虎', rabbit: '兔', dragon: '龍', snake: '蛇' };
  function el(kind, cls) {
    var d = document.createElement('span');
    d.className = 'zoo ' + kind + (cls ? ' ' + cls : '');
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<svg viewBox="0 -14 200 238" focusable="false">' + ART[kind] + '</svg>';
    return d;
  }
  function troupe(cls) { // 六隻一排
    var d = document.createElement('div');
    d.className = 'troupe' + (cls ? ' ' + cls : ''); d.setAttribute('aria-hidden', 'true');
    KINDS.forEach(function (k) { d.appendChild(el(k)); });
    return d;
  }
  return { kinds: KINDS, names: NAMES, el: el, troupe: troupe, pick: function (i) { return KINDS[((i % 6) + 6) % 6]; } };
})();
