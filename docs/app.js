const $ = (id) => document.getElementById(id);
const icons = {
  map: 'M2 6l6-3 8 3 6-3v15l-6 3-8-3-6 3zM8 3v15m8-12v15',
  bars: 'M4 20v-7h3v7zm7 0V4h3v16zm7 0V9h3v11z',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  github:
    'M9 22v-3.5c-3.8 1.2-4.4-1.6-4.4-1.6-.6-1.4-1.6-1.7-1.6-1.7M15.5 22v-3.6c0-1-.3-1.8-1-2.3 3.3-.4 6.5-1.6 6.5-7a5 5 0 0 0-1.3-3.4c.1-.7.6-2-.2-3.7-1.6-.2-3 .7-4.1 1.4a13 13 0 0 0-6.8 0C7.5 2.7 6 1.8 4.5 2c-.8 1.7-.3 3-.2 3.7A5 5 0 0 0 3 9.1c0 5.4 3.2 6.6 6.5 7-.6.5-.7 1.4-.5 2.4',
  calendar: 'M4 5h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V6q0-1 1-1M8 3v4m8-4v4M3 10h18',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  target: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M22 12h-4M6 12H2M12 2v4m0 12v4M12 12h.1',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  sort: 'M4 6h16M4 12h12M4 18h7',
  close: 'M6 6l12 12M18 6 6 18',
  change: 'M4 8h15L15 4m5 12H5l4 4',
  download: 'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  brief: 'M3 7h18v13H3zM8 7V4h8v3M3 12q9 4 18 0M12 12v4',
};
function icon(key) {
  return (
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[key] +
    '"/></svg>'
  );
}
document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));
const num = (v) => Math.round(v).toLocaleString('en-US');
const delta = (a, b) => 100 * (b / a - 1);
const pct = (v) => (v < 0 ? '−' : v > 0 ? '+' : '') + Math.abs(v).toFixed(1) + '%';
const hour = (i) => (i % 12 || 12) + (i < 12 ? ' AM' : ' PM');
const colors = ['#57a0d9', '#38ceb9', '#cee271', '#ffb352', '#fc6955'];
const limits = [1000, 5000, 15000, 30000, Infinity];
const grade = (v) => limits.findIndex((limit) => v < limit);
const sum = (arr) => arr.reduce((a, b) => a + b, 0);
const mean = (arr) => sum(arr) / arr.length;
const escapeHtml = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const clean = (s) =>
  s
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .replace(/\b(?:n|s|e|w|ne|sw|nw|se|eb|wb|sb|nb|nr|sr|mlk|us)\b/gi, (c) => c.toUpperCase())
    .replace(/\bBr\b/g, 'Bridge')
    .replace(/\bRp\b/g, 'Ramp');
function prepare(row) {
  const [street, place] = row.label.split(', ');
  const [direction, ...other] = place.split(' ');
  const dirs = {
    N: 'North',
    S: 'South',
    W: 'West',
    E: 'East',
    NW: 'Northwest',
    NE: 'Northeast',
    SW: 'Southwest',
    SE: 'Southeast',
  };
  row.street = clean(street);
  row.place = (dirs[direction.split('/')[0]] || direction) + ' of ' + clean(other.join(' '));
  row.search = (row.street + ' ' + row.place + ' ' + row.label + ' ' + row.key).toLowerCase();
  row.total = { wd: sum(row.wd), we: sum(row.we) };
  return row;
}
let dataset, rows, overview, selected, ranking, matched, shapes;
let kind = 'wd',
  offset = 0,
  reverse = false;
const year = () => $('year').value;
const yearList = ['2023', '2024', '2025'];
const size = 6;
const canvas = $('canvas'),
  ctx = canvas.getContext('2d');
let width,
  height,
  fit,
  zoom = 1,
  ox,
  oy,
  focusKey = null;
const pos = ([x, y]) => [ox + x * fit * zoom, oy + y * fit * zoom];
const markers = [];
const mapLabels = [
  ['B A L L A R D', -122.385, 47.67],
  ['F R E M O N T', -122.35, 47.651],
  ['U  D I S T R I C T', -122.307, 47.661],
  ['M A G N O L I A', -122.398, 47.646],
  ['Q U E E N  A N N E', -122.358, 47.633],
  ['C A P I T O L  H I L L', -122.312, 47.624],
  ['S E A T T L E', -122.334, 47.607, 2],
  ['W E S T  S E A T T L E', -122.383, 47.566],
  ['S O D O', -122.333, 47.581],
  ['B E A C O N  H I L L', -122.306, 47.56],
  ['G E O R G E T O W N', -122.32, 47.543],
  ['R A I N I E R  V A L L E Y', -122.272, 47.54],
  ['N O R T H G A T E', -122.33, 47.708],
  ['L A K E  C I T Y', -122.293, 47.717],
  ['G R E E N W O O D', -122.354, 47.694],
  ['R A V E N N A', -122.296, 47.679],
  ['Elliott Bay', -122.395, 47.6, 1],
  ['Lake Washington', -122.218, 47.61, 1],
  ['Puget Sound', -122.451, 47.65, 1],
];
function resizeMap() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  if (!width || !height) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const narrow = width < 620;
  fit = Math.min((height - (narrow ? 175 : 121)) / 1190, (width - 25) / 645);
  resetMap();
}
function resetMap() {
  zoom = 1;
  ox = width / 2 - 30 * fit;
  oy = height / 2 + 36 * fit + (width < 620 ? -15 : 8);
  drawMap();
}
function dot(x, y, r, fill, stroke, line = 1) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = line;
  ctx.stroke();
}
function drawMap() {
  if (!width || !shapes || !fit) return;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#0b1a29';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.strokeStyle = '#24374860';
  ctx.lineWidth = 0.6;
  for (let i = ox % 50; i < width; i += 50) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, height);
    ctx.stroke();
  }
  for (let i = oy % 50; i < height; i += 50) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(width, i);
    ctx.stroke();
  }
  ctx.translate(ox, oy);
  ctx.scale(fit * zoom, fit * zoom);
  ctx.fillStyle = '#243440';
  ctx.fill(shapes[0], 'evenodd');
  ctx.lineJoin = ctx.lineCap = 'round';
  ['#384b59', '#536472', '#78828b'].forEach((color, i) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = [0.7, 1.45, 2.2][i] / fit / Math.sqrt(zoom);
    ctx.stroke(shapes[i + 1]);
  });
  ctx.restore();
  markers.length = 0;
  for (let i = ranking.length - 1; i >= 0; i--) {
    const row = ranking[i],
      v = row.total[kind];
    const [x, y] = pos(row.point);
    if (x < -20 || x > width + 20 || y < -20 || y > height + 20) continue;
    const bucket = grade(v),
      color = colors[bucket];
    const r =
      ([2.8, 3.5, 4.25, 5.6, 7.2][bucket] + Math.min(2, Math.log2(zoom))) *
      (width < 520 ? 0.82 : 1);
    markers.push({ x, y, r, row });
    if (bucket >= 3) dot(x, y, r + 3, color + '30', 'transparent');
    dot(x, y, r, color + 'e8', '#0e2230', 0.9);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const [name, lon, lat, mode] of mapLabels) {
    let [x, y] = pos([(lon + 122.34) * 3370, (47.61 - lat) * 5000]);
    if (
      width < 620 &&
      zoom < 1.6 &&
      !mode &&
      ![
        'B A L L A R D',
        'N O R T H G A T E',
        'W E S T  S E A T T L E',
        'B E A C O N  H I L L',
      ].includes(name)
    )
      continue;
    if (width < 620 && zoom < 1.6 && name === 'Elliott Bay') continue;
    if (width < 620 && zoom < 1.6 && name === 'Lake Washington') y += 30;
    ctx.font =
      mode === 1
        ? 'italic 14px Georgia'
        : mode === 2
          ? 'bold 14px Inter, Arial'
          : '600 9px Inter, Arial';
    if (width < 620 && zoom < 1.6)
      ctx.font =
        mode === 1
          ? 'italic 11px Georgia'
          : mode === 2
            ? 'bold 12px Inter,Arial'
            : 'bold 8px Inter,Arial';
    const extent = ctx.measureText(name).width / 2;
    if (x < extent + 6 || x + extent > width - 6) continue;
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0b192ad9';
    ctx.strokeText(name, x, y);
    ctx.fillStyle = mode === 1 ? '#799bb5' : mode === 2 ? '#fff' : '#d2dfed';
    ctx.fillText(name, x, y);
  }
  for (const m of markers)
    if (m.row.key === focusKey || m.row === selected) {
      dot(m.x, m.y, 14, '#ffffff21', '#fff', 2);
      dot(m.x, m.y, 6, colors[grade(m.row.total[kind])], '#081725', 1.4);
    }
  $('plus').disabled = zoom >= 11.99;
  $('minus').disabled = zoom <= 1.001;
}
function scale(factor, x = width / 2, y = height / 2) {
  const next = Math.max(1, Math.min(12, zoom * factor));
  if (next === 1) return resetMap();
  ox = x + ((ox - x) * next) / zoom;
  oy = y + ((oy - y) * next) / zoom;
  zoom = next;
  drawMap();
}
$('plus').onclick = () => scale(1.5);
$('minus').onclick = () => scale(1 / 1.5);
$('home').onclick = resetMap;
function hover(key) {
  if (focusKey === key) return;
  focusKey = key;
  drawMap();
  document
    .querySelectorAll('#list button')
    .forEach((el) => el.classList.toggle('hot', +el.dataset.key === key));
}
function hideMapTip() {
  hover(null);
  $('mapTip').hidden = true;
}
function hit(x, y) {
  let best,
    dist = Infinity;
  for (const m of markers) {
    const d = Math.hypot(m.x - x, m.y - y);
    if (d <= m.r + 6 && d < dist) {
      best = m;
      dist = d;
    }
  }
  return best;
}
function tooltip(el, x, y, limit, content) {
  el.innerHTML = content;
  el.hidden = false;
  el.style.left = Math.min(limit - el.offsetWidth - 8, Math.max(8, x + 14)) + 'px';
  el.style.top = (y > el.offsetHeight + 18 ? y - el.offsetHeight - 10 : y + 12) + 'px';
}
let drag;
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  hideMapTip();
  drag = { x: e.clientX, y: e.clientY, ox, oy, moved: false };
};
canvas.onpointermove = (e) => {
  if (drag) {
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) {
      ox = drag.ox + dx;
      oy = drag.oy + dy;
      drawMap();
    }
    return;
  }
  const m = hit(e.offsetX, e.offsetY);
  canvas.style.cursor = m ? 'pointer' : 'grab';
  if (!m) return hideMapTip();
  hover(m.row.key);
  tooltip(
    $('mapTip'),
    m.x,
    m.y,
    width,
    '<b>' +
      escapeHtml(m.row.street) +
      '</b><br>' +
      escapeHtml(m.row.place) +
      '<br><strong>' +
      num(m.row.total[kind]) +
      '</strong> vehicles / day',
  );
};
canvas.onpointerup = (e) => {
  const m = hit(e.offsetX, e.offsetY);
  if (drag && !drag.moved && m) selectRow(m.row);
  drag = null;
  hideMapTip();
};
canvas.onpointercancel = () => {
  drag = null;
};
canvas.onpointerleave = hideMapTip;
canvas.onwheel = (e) => {
  if (window.innerWidth <= 950 && !e.ctrlKey) return;
  e.preventDefault();
  hideMapTip();
  scale(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.offsetX, e.offsetY);
};
canvas.onkeydown = (e) => {
  const shifts = {
    ArrowUp: [0, 45],
    ArrowDown: [0, -45],
    ArrowLeft: [45, 0],
    ArrowRight: [-45, 0],
  };
  if (shifts[e.key]) {
    e.preventDefault();
    ox += shifts[e.key][0];
    oy += shifts[e.key][1];
    drawMap();
  }
  if (e.key === '+' || e.key === '=') scale(1.5);
  if (e.key === '-') scale(1 / 1.5);
};
$('scale').innerHTML = ['0', '1k', '5k', '15k', '30k+']
  .map((s, i) => '<span style="--color:' + colors[i] + '">' + s + '</span>')
  .join('');
let chart;
const peak = (series) => series.indexOf(Math.max(...series));
function line(points) {
  return points.reduce((path, [x, y], i) => {
    if (!i) return 'M' + x + ',' + y;
    const [a, b] = points[i - 1],
      bend = (x - a) * 0.38;
    return path + 'C' + [a + bend, b, x - bend, y, x, y].join(' ');
  }, '');
}
function drawChart() {
  const w = $('chart').clientWidth,
    h = $('chart').clientHeight;
  if (!w || !overview) return;
  const row = selected || overview;
  const left = 42,
    right = w - 21,
    top = 10,
    bottom = h - 26;
  const max = Math.max(...row.wd, ...row.we);
  const unit =
    [
      1, 2, 4, 5, 10, 20, 25, 30, 40, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000,
      1250, 1500, 2000, 2500,
    ].find((v) => v * 4 >= max) || Math.ceil(max / 4);
  const x = (i) => left + (i / 23) * (right - left),
    y = (v) => bottom - ((bottom - top) * v) / (unit * 4);
  chart = { x, y, left, right, top, bottom, row };
  let svg = '';
  for (let i = 0; i <= 4; i++) {
    const yy = y(i * unit);
    svg +=
      '<text x="' +
      (left - 10) +
      '" y="' +
      (yy + 4) +
      '" text-anchor="end">' +
      num(i * unit) +
      '</text><path d="M' +
      left +
      ' ' +
      yy +
      'H' +
      right +
      '" stroke="#33414f" stroke-dasharray="3 4"/>';
  }
  for (const i of w > 460 ? [0, 4, 8, 12, 16, 20, 23] : [0, 6, 12, 18, 23]) {
    svg += '<text x="' + x(i) + '" y="' + (h - 2) + '" text-anchor="middle">' + hour(i) + '</text>';
  }
  for (const field of ['we', 'wd']) {
    const color = field === 'wd' ? '#54e0c6' : '#ffb45e',
      p = peak(row[field]);
    const d = line(row[field].map((v, i) => [x(i), y(v)]));
    svg += `<defs><linearGradient id="fill${field}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".17"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <path d="${d}V${bottom}H${left}Z" fill="url(#fill${field})"/>
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="${x(p)}" cy="${y(row[field][p])}" r="4" stroke="#101922" stroke-width="1.5" fill="${color}"/>`;
  }
  $('chart').innerHTML =
    '<svg width="100%" height="100%" aria-hidden="true">' + svg + '<g id="cross"/></svg>';
  hideHour();
}
let cursor = 16;
function showHour(h) {
  cursor = Math.max(0, Math.min(23, h));
  const { x, top, bottom, row } = chart;
  $('cross').innerHTML =
    '<path d="M' +
    x(cursor) +
    ' ' +
    top +
    'V' +
    bottom +
    '" stroke="#8da0b6" stroke-dasharray="4 3"/>';
  tooltip(
    $('chartTip'),
    x(cursor),
    $('chart').offsetTop + 5,
    $('chart').clientWidth,
    '<b>' +
      hour(cursor) +
      ' – ' +
      hour((cursor + 1) % 24) +
      '</b><br>Weekday · ' +
      num(row.wd[cursor]) +
      '<br>Weekend · ' +
      num(row.we[cursor]),
  );
}
function hideHour() {
  $('chartTip').hidden = true;
  if ($('cross')) $('cross').replaceChildren();
}
$('chart').onpointermove = $('chart').onpointerdown = (e) => {
  const xx = e.clientX - $('chart').getBoundingClientRect().left;
  showHour(Math.round(((xx - chart.left) * 23) / (chart.right - chart.left)));
};
$('chart').onblur = $('chart').onpointerleave = hideHour;
$('chart').onfocus = () => showHour(cursor);
$('chart').onkeydown = (e) => {
  if (e.key === 'Escape') hideHour();
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    showHour(cursor + (e.key === 'ArrowLeft' ? -1 : 1));
  }
};
function display() {
  const row = selected || overview;
  $('title').textContent = selected ? row.street : 'Seattle overview';
  $('subtitle').textContent = selected
    ? row.place + ' · Segment ' + row.key
    : 'Mean per segment · ' +
      rows.length +
      ' segments · ' +
      sum(rows.map((r) => r.studies.length)) +
      ' studies';
  $('back').hidden = !selected;
  $('rankings').hidden = !!selected;
  $('evidence').hidden = !selected;
  const { wd, we } = row.total;
  const labels = [
    ['brief', 'Weekday', num(wd), 'vehicles / day'],
    ['sun', 'Weekend', num(we), 'vehicles / day'],
    ['change', 'Difference', pct(delta(wd, we)), 'weekend vs. weekday'],
  ];
  $('metrics').innerHTML = labels
    .map(
      ([ico, key, value, caption]) =>
        `<div class="metric"><span>${icon(ico)}${key}</span><b>${value}</b><small>${caption}</small></div>`,
    )
    .join('');
  $('insight').innerHTML =
    'Traffic peaks at <b>' +
    hour(peak(row.wd)) +
    '</b> on weekdays and <b>' +
    hour(peak(row.we)) +
    '</b> on weekends.';
  drawChart();
  if (selected) {
    $('evidence').innerHTML =
      '<h2>Study records</h2><p>' +
      row.studies.length +
      ' combined-flow ' +
      (row.studies.length === 1 ? 'study' : 'studies') +
      ' · Select an ID to view the SDOT source.</p>' +
      row.studies
        .map(
          ([start, id]) =>
            `<div class="study"><span>Started ${start}</span><a href="https://data.seattle.gov/resource/xucb-vzhc.json?study_id=${id}">Study ${id} ↗</a></div>`,
        )
        .join('');
  }
  $('export').innerHTML = icon('download') + (selected ? 'Export hourly CSV' : 'Export CSV');
}
function selectRow(row, center = false) {
  $('query').blur();
  selected = row;
  closeSearch();
  hideMapTip();
  display();
  $('details').scrollTop = 0;
  if (center) {
    zoom = Math.max(2.5, zoom);
    ox = width / 2 - zoom * fit * row.point[0];
    oy = height / 2 - zoom * fit * row.point[1];
  }
  drawMap();
  if (window.innerWidth <= 950) $('details').scrollIntoView({ block: 'start' });
}
$('back').onclick = () => {
  selected = null;
  display();
  resetMap();
  $('details').scrollTop = 0;
};
function streetLabel(row) {
  return (
    '<span class="name"><strong>' +
    escapeHtml(row.street) +
    '</strong><small>' +
    escapeHtml(row.place) +
    '</small></span>'
  );
}
function list() {
  const sorted = reverse ? [...ranking].reverse() : ranking;
  $('rankings').querySelector('h2').textContent = reverse
    ? 'Quietest segments'
    : 'Busiest segments';
  const page = sorted.slice(offset, offset + size);
  $('list').innerHTML = page
    .map((row, i) => {
      const n = row.total[kind];
      return `<button class="street" data-key="${row.key}"><span class="n">${String(offset + i + 1).padStart(2, '0')}</span>${streetLabel(row)}
      <span class="bar"><span style="width:${Math.max(0.7, (n / ranking[0].total[kind]) * 100)}%;background:${colors[grade(n)]}"></span></span><b>${num(n)}</b>${icon('right')}</button>`;
    })
    .join('');
  $('list')
    .querySelectorAll('button')
    .forEach((b, i) => {
      b.onmouseenter = b.onfocus = () => hover(page[i].key);
      b.onmouseleave = b.onblur = () => hover(null);
      b.onclick = () => selectRow(page[i], true);
    });
  $('range').textContent =
    offset +
    1 +
    '–' +
    (offset + page.length) +
    ' of ' +
    rows.length +
    ' · ' +
    (kind === 'wd' ? 'Weekday' : 'Weekend') +
    ' avg.';
  $('previous').disabled = offset === 0;
  $('next').disabled = offset + size >= rows.length;
}
$('previous').onclick = () => {
  offset -= size;
  list();
};
$('next').onclick = () => {
  offset += size;
  list();
};
$('direction').onclick = () => {
  reverse = !reverse;
  offset = 0;
  list();
  $('direction').querySelector('span').textContent = reverse ? 'Lowest first' : 'Highest first';
};
function rank() {
  offset = 0;
  ranking = [...rows].sort((a, b) => b.total[kind] - a.total[kind] || a.key - b.key);
  document
    .querySelectorAll('[data-kind]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.kind === kind));
  list();
  drawMap();
}
document.querySelectorAll('[data-kind]').forEach(
  (button) =>
    (button.onclick = () => {
      kind = button.dataset.kind;
      rank();
    }),
);
function refresh() {
  selected = null;
  rows = dataset[year()];
  overview = { total: {} };
  for (const k of ['wd', 'we']) {
    overview[k] = Array.from({ length: 24 }, (_, h) => mean(rows.map((r) => r[k][h])));
    overview.total[k] = sum(overview[k]);
  }
  closeSearch();
  rank();
  display();
  resetMap();
}
$('year').onchange = refresh;
function closeSearch() {
  $('query').value = '';
  $('matches').hidden = true;
}
function search() {
  const q = $('query').value.trim().toLowerCase();
  const results = ranking
    .filter((r) => q.split(/\s+/).every((word) => r.search.includes(word)))
    .slice(0, 30);
  $('matches').hidden = !q;
  $('matches').innerHTML = results.length
    ? results.map((r) => '<button>' + streetLabel(r) + '</button>').join('')
    : '<p>No matching street this year.</p>';
  $('matches')
    .querySelectorAll('button')
    .forEach((b, i) => (b.onclick = () => selectRow(results[i], true)));
}
$('query').oninput = search;
$('query').onkeydown = (e) => {
  if (e.key === 'Enter') $('matches').querySelector('button')?.click();
};
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.search')) closeSearch();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSearch();
  if (
    e.key === '/' &&
    !$('explore').hidden &&
    !document.querySelector('dialog').open &&
    document.activeElement !== $('query')
  ) {
    e.preventDefault();
    $('query').focus();
  }
});
function csv(filename, records) {
  const content = records
    .map((row) =>
      row
        .map((value) => {
          let s = String(value);
          if (typeof value === 'string' && /^[=+@-]/.test(s)) s = "'" + s;
          return '"' + s.replaceAll('"', '""') + '"';
        })
        .join(','),
    )
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  a.download = filename + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2500);
}
$('export').onclick = () => {
  if (selected) {
    csv('segment-' + selected.key + '-' + year(), [
      ['hour_start_local', 'weekday_mean', 'weekend_mean'],
      ...selected.wd.map((v, i) => [i, v, selected.we[i]]),
    ]);
  } else {
    csv('seattle-' + year(), [
      [
        'segment',
        'location',
        'studies',
        'weekday_mean',
        'weekend_mean',
        'weekday_peak_hour',
        'weekend_peak_hour',
      ],
      ...ranking.map((r) => [
        r.key,
        r.label,
        r.studies.length,
        r.total.wd.toFixed(2),
        r.total.we.toFixed(2),
        peak(r.wd),
        peak(r.we),
      ]),
    ]);
  }
};
let reportYears;
$('cohort').onchange = comparison;
function comparison() {
  reportYears = $('cohort').value === 'two' ? yearList.slice(1) : yearList;
  const first = reportYears[0];
  $('sampleTitle').textContent =
    'Segments measured in ' + (first === '2024' ? 'both years' : 'all three years');
  $('compareHead').innerHTML =
    '<th>Street segment</th>' +
    reportYears.map((y) => '<th>' + y + '</th>').join('') +
    '<th>' +
    first +
    '–25</th>';
  matched = dataset['2025']
    .map((r) => reportYears.map((y) => dataset[y].find((t) => t.key === r.key)))
    .filter((series) => series.every(Boolean))
    .sort((a, b) => b.at(-1).total.wd - a.at(-1).total.wd);
  const groups = reportYears.map((y) => dataset[y]);
  const all = groups.map((rs) => mean(rs.map((r) => r.total.wd)));
  const same = reportYears.map((y, i) => mean(matched.map((series) => series[i].total.wd)));
  const max = Math.max(...all, ...same) * 1.06;
  $('comparisons').innerHTML = [all, same]
    .map(
      (series, i) => `<section>
    <h2>${i ? 'Same ' + matched.length + ' segments' : 'All sampled segments'}</h2><p>Mean vehicles per weekday per segment</p>
    ${series.map((v, j) => `<div class="compare-row"><span>${reportYears[j]}</span><span><i style="background:${i ? 'var(--mint)' : 'var(--gold)'};width:${(v * 100) / max}%"></i></span><b>${num(v)}</b></div>`).join('')}
    <p>${i ? 'Each segment appears in every year.' : 'Sample sizes by year: ' + groups.map((g) => g.length).join(' · ')}</p></section>`,
    )
    .join('');
  $('takeaway').innerHTML =
    'From 2024 to 2025, the full sample changed by <strong>' +
    pct(delta(all.at(-2), all.at(-1))) +
    '</strong>. Holding locations fixed, the change was <strong>' +
    pct(delta(same.at(-2), same.at(-1))) +
    '</strong>. The repeated sites tend to be busier, and study dates vary. Neither result measures citywide traffic growth.';
  $('matched').innerHTML = matched
    .map(
      (series) =>
        '<tr><td><button>' +
        streetLabel(series.at(-1)) +
        '</button></td>' +
        series.map((row) => '<td>' + num(row.total.wd) + '</td>').join('') +
        '<td>' +
        pct(delta(series[0].total.wd, series.at(-1).total.wd)) +
        '</td></tr>',
    )
    .join('');
  $('matched')
    .querySelectorAll('button')
    .forEach(
      (button, i) =>
        (button.onclick = () => {
          $('year').value = '2025';
          refresh();
          location.hash = 'explore';
          pending = matched[i].at(-1);
        }),
    );
}
$('exportMatched').onclick = () =>
  csv('seattle-matched-' + reportYears[0] + '-2025', [
    ['segment', 'location', ...reportYears],
    ...matched.map((series) => [
      series.at(-1).key,
      series.at(-1).label,
      ...series.map((r) => r.total.wd.toFixed(2)),
    ]),
  ]);
let pending;
function route() {
  const compare = location.hash === '#compare';
  $('compare').hidden = !compare;
  $('explore').hidden = compare;
  $('exploreLink').removeAttribute('aria-current');
  $('compareLink').removeAttribute('aria-current');
  $(compare ? 'compareLink' : 'exploreLink').setAttribute('aria-current', 'page');
  window.scrollTo(0, 0);
  if (!compare) {
    resizeMap();
    drawChart();
    if (pending) {
      selectRow(pending, true);
      pending = null;
    }
  }
}
$('method').onclick = () => document.querySelector('dialog').showModal();
$('close').onclick = () => document.querySelector('dialog').close();
async function init() {
  const [traffic, paths] = await Promise.all(
    ['traffic', 'map'].map(async (file) => {
      const response = await fetch(file + '.json');
      if (!response.ok) throw Error('Could not fetch ' + file);
      return response.json();
    }),
  );
  dataset = traffic;
  for (const y of yearList) dataset[y].forEach(prepare);
  shapes = paths.map((path) => new Path2D(path));
  $('message').hidden = true;
  refresh();
  comparison();
  route();
  new ResizeObserver(resizeMap).observe(canvas);
  new ResizeObserver(drawChart).observe($('chart'));
  window.addEventListener('hashchange', route);
  document.fonts.ready.then(drawMap);
}
init().catch((e) => {
  console.error(e);
  $('message').hidden = false;
  $('message').textContent =
    'Could not load the data. Refresh the site or serve the docs folder over HTTP.';
});
