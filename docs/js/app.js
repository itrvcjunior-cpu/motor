/* NYC Road Safety Explorer: ตรรกะแดชบอร์ด
   ข้อมูลอยู่ใน window.D (data/cube.js, data/map.js) ทุกอย่างทำงานในเบราว์เซอร์ ไม่มีเซิร์ฟเวอร์ */
(function () {
  'use strict';
  const D = window.D;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const fmt = d3.format(','), f1 = d3.format('.1f'), f0 = d3.format('.0f');
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const SVGNS = 'http://www.w3.org/2000/svg';

  const YMIN = 2012, YMAX = 2023;
  const BTH = ['บรุกลิน', 'ควีนส์', 'แมนฮัตตัน', 'บรองซ์', 'สเตเทนไอแลนด์', 'ไม่ทราบเขต'];
  const DOWTH = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'];
  const DOW_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const THM = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const DEF = { y0: YMIN, y1: YMAX, b: -1, trend: 'cmp', hour: 'n', rank: 'n', layer: 'n', period: 'all' };
  const S = Object.assign({}, DEF);

  // ---------- คำแปลและไอคอน ----------
  const FTH = {
    'Unspecified': 'ไม่ระบุสาเหตุ', 'Driver Inattention/Distraction': 'ผู้ขับไม่มีสมาธิ/เสียสมาธิ', 'Failure to Yield Right-of-Way': 'ไม่ให้ทางตามสิทธิ์',
    'Following Too Closely': 'ขับตามชิดเกินไป', 'Other Vehicular': 'สาเหตุอื่นจากยานพาหนะ', 'Backing Unsafely': 'ถอยหลังไม่ปลอดภัย',
    'Passing or Lane Usage Improper': 'แซงหรือใช้เลนไม่ถูกต้อง', 'Fatigued/Drowsy': 'เหนื่อยล้า/ง่วง', 'Turning Improperly': 'เลี้ยวไม่ถูกต้อง',
    'Passing Too Closely': 'แซงชิดเกินไป', 'Unsafe Lane Changing': 'เปลี่ยนเลนไม่ปลอดภัย', 'Traffic Control Disregarded': 'ฝ่าฝืนสัญญาณจราจร',
    'Driver Inexperience': 'ผู้ขับขาดประสบการณ์', 'Unsafe Speed': 'ขับเร็วเกินกำหนด', 'Lost Consciousness': 'หมดสติ',
    'Pavement Slippery': 'ผิวถนนลื่น', 'Alcohol Involvement': 'เกี่ยวข้องกับแอลกอฮอล์', 'Reaction to Uninvolved Vehicle': 'ตอบสนองต่อรถคันอื่นที่ไม่ได้ชน',
    'Prescription Medication': 'ผลของยาที่แพทย์สั่ง', 'View Obstructed/Limited': 'ทัศนวิสัยถูกบัง/จำกัด', 'Outside Car Distraction': 'เสียสมาธิจากภายนอกรถ',
    'Oversized Vehicle': 'รถขนาดใหญ่เกินไป', 'Pedestrian/Bicyclist/Other Pedestrian Error/Confusion': 'คนเดินเท้า/จักรยานผิดพลาดหรือสับสน', 'Physical Disability': 'ข้อจำกัดทางร่างกาย',
    'Aggressive Driving/Road Rage': 'ขับก้าวร้าว/อารมณ์รุนแรง', 'Passenger Distraction': 'ผู้โดยสารรบกวนสมาธิ', 'Brakes Defective': 'เบรกชำรุด',
    'Fell Asleep': 'หลับใน', 'Obstruction/Debris': 'สิ่งกีดขวาง/เศษวัสดุ', 'Glare': 'แสงจ้า', 'Illness': 'เจ็บป่วยขณะขับ', 'Failure to Keep Right': 'ไม่ชิดขวา',
    'Other Electronic Device': 'อุปกรณ์อิเล็กทรอนิกส์อื่น', 'Steering Failure': 'พวงมาลัยขัดข้อง', 'Pavement Defective': 'ผิวถนนชำรุด', 'Tire Failure/Inadequate': 'ยางขัดข้อง',
    'Animals Action': 'สัตว์วิ่งตัดหน้า', 'Drugs (Illegal)': 'ยาเสพติด', 'OTHER': 'ปัจจัยอื่นๆ รวม'
  };
  const VTH = {
    'STATION WAGON/SPORT UTILITY VEHICLE': ['SUV / สเตชันแวกอน', 'car'], 'SEDAN': ['เก๋ง', 'car'], 'PASSENGER VEHICLE': ['รถนั่งส่วนบุคคล (หมวดกว้าง)', 'car'],
    'TAXI': ['แท็กซี่', 'taxi'], 'PICK-UP TRUCK': ['รถกระบะ', 'truck'], 'VAN': ['รถตู้', 'van'], 'BUS': ['รถบัส', 'bus'], 'BICYCLE': ['จักรยาน', 'bike'],
    'BOX TRUCK': ['รถบรรทุกตู้ทึบ', 'truck'], 'UNKNOWN': ['ไม่ทราบประเภท', 'car'], 'OTHER': ['อื่นๆ', 'car'], 'MOTORCYCLE': ['มอเตอร์ไซค์', 'moto'],
    'LARGE COM VEH(6 OR MORE TIRES)': ['รถเชิงพาณิชย์ใหญ่ (6+ ล้อ)', 'truck'], 'SMALL COM VEH(4 TIRES)': ['รถเชิงพาณิชย์เล็ก (4 ล้อ)', 'van'],
    'TRACTOR TRUCK DIESEL': ['หัวลากดีเซล', 'truck'], 'LIVERY VEHICLE': ['รถรับจ้าง', 'car'], 'AMBULANCE': ['รถพยาบาล', 'van'], 'DUMP': ['รถดั๊มพ์', 'truck'],
    'CONVERTIBLE': ['รถเปิดประทุน', 'car'], 'E-BIKE': ['จักรยานไฟฟ้า (e-bike)', 'bike'], 'FLAT BED': ['รถบรรทุกแบบแคร่', 'truck'], 'E-SCOOTER': ['สกูตเตอร์ไฟฟ้า', 'scooter'],
    'GARBAGE OR REFUSE': ['รถขยะ', 'truck'], 'MOPED': ['มอเปด', 'moto'], 'CARRY ALL': ['รถอเนกประสงค์', 'van'], 'TOW TRUCK / WRECKER': ['รถลากจูง', 'truck'],
    'MOTORSCOOTER': ['สกูตเตอร์เครื่องยนต์', 'moto'], 'MOTORBIKE': ['มอเตอร์ไบค์', 'moto'], 'TRACTOR TRUCK GASOLINE': ['หัวลากเบนซิน', 'truck'], 'FIRE TRUCK': ['รถดับเพลิง', 'truck'],
    'SCOOTER': ['สกูตเตอร์', 'scooter'], 'TRUCK': ['รถบรรทุก', 'truck'], 'CHASSIS CAB': ['รถแชสซีส์', 'truck'], 'TANKER': ['รถบรรทุกถังน้ำมัน', 'truck']
  };
  const MODE_ICON = { 'E-BIKE': 'bike', 'E-SCOOTER': 'scooter', 'BICYCLE': 'bike', 'MOTORCYCLE': 'moto', 'TAXI': 'taxi', 'BUS': 'bus' };
  const MODE_TH = { 'E-BIKE': 'จักรยานไฟฟ้า', 'E-SCOOTER': 'สกูตเตอร์ไฟฟ้า', 'BICYCLE': 'จักรยาน', 'MOTORCYCLE': 'มอเตอร์ไซค์', 'TAXI': 'แท็กซี่', 'BUS': 'รถบัส' };
  const FRAGILE = new Set(['MOTORCYCLE', 'BICYCLE', 'E-BIKE', 'E-SCOOTER', 'MOPED', 'MOTORSCOOTER', 'MOTORBIKE', 'SCOOTER']);

  function icon(id, cls) {
    const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('class', 'ic' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true');
    const u = document.createElementNS(SVGNS, 'use'); u.setAttribute('href', '#i-' + id); s.appendChild(u); return s;
  }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // ---------- สถานะและ URL ----------
  function readQuery() {
    const p = new URLSearchParams(location.search);
    if (p.has('y')) { const [a, b] = p.get('y').split('-').map(Number); if (a >= YMIN && b <= YMAX && a <= b) { S.y0 = a; S.y1 = b; } }
    if (p.has('b')) { const v = +p.get('b'); if (v >= -1 && v <= 5) S.b = v; }
    [['trend', ['cmp', 'kill']], ['hour', ['n', 'ic', 'k']], ['rank', ['n', 'ic', 'k']], ['layer', ['n', 'k', 'vk']], ['period', ['all', 'pre', 'post']]]
      .forEach(([k, ok]) => { if (p.has(k) && ok.includes(p.get(k))) S[k] = p.get(k); });
  }
  function writeQuery() {
    const p = new URLSearchParams();
    if (S.y0 !== DEF.y0 || S.y1 !== DEF.y1) p.set('y', S.y0 + '-' + S.y1);
    if (S.b !== DEF.b) p.set('b', S.b);
    ['trend', 'hour', 'rank', 'layer', 'period'].forEach((k) => { if (S[k] !== DEF[k]) p.set(k, S[k]); });
    const q = p.toString();
    try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) { /* เปิดจากไฟล์ในเครื่อง */ }
  }
  function set(patch) { Object.assign(S, patch); writeQuery(); renderAll(); }

  const inY = (y) => y >= S.y0 && y <= S.y1;
  const inB = (b) => S.b === -1 || b === S.b;

  // ---------- เคล็ดลับ (tooltip) ----------
  const tipEl = $('#tip');
  function showTip(rows, ev) {
    tipEl.replaceChildren();
    rows.forEach((r) => {
      if (typeof r === 'string') { tipEl.appendChild(el('div', 't-h', r)); return; }
      const d = el('div', 't-r'); d.append(el('span', '', r[0]), el('b', '', r[1])); tipEl.appendChild(d);
    });
    tipEl.hidden = false;
    const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY - h - 12;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (x < 8) x = 8; if (y < 8) y = ev.clientY + 16;
    tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
  }
  const hideTip = () => { tipEl.hidden = true; };
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.chart,.map-box,.mini,.rank,.boro')) hideTip(); });

  function svgNode(W, H, label) {
    return d3.create('svg').attr('width', W).attr('height', H).attr('viewBox', [0, 0, W, H]).attr('role', 'img').attr('aria-label', label);
  }
  function legend(items) {
    const d = el('div', 'legend');
    items.forEach(([c, t]) => { const s = el('span'); const i = el('i'); i.style.background = c; s.append(i, t); d.appendChild(s); });
    return d;
  }
  const signPct = (a, b) => { if (!a) return '–'; const v = (b / a - 1) * 100; return (v > 0 ? '+' : v < 0 ? '−' : '') + f0(Math.abs(v)) + '%'; };

  // ---------- ตัวกรองและ KPI ----------
  const ALL = (() => { const t = { n: 0, ic: 0, inj: 0, k: 0 }; D.trend.rows.forEach((r) => { t.n += r[3]; t.ic += r[4]; t.inj += r[5]; t.k += r[6]; }); return t; })();
  function totals() {
    const t = { n: 0, ic: 0, inj: 0, k: 0, pk: 0, ck: 0, mk: 0 };
    D.trend.rows.forEach((r) => { if (inY(r[0]) && inB(r[2])) { t.n += r[3]; t.ic += r[4]; t.inj += r[5]; t.k += r[6]; t.pk += r[7]; t.ck += r[8]; t.mk += r[9]; } });
    return t;
  }
  function buildControls() {
    ['y0', 'y1'].forEach((id) => {
      const s = $('#' + id);
      for (let y = YMIN; y <= YMAX; y++) { const o = el('option', '', y + (y === 2012 ? ' (เริ่ม ก.ค.)' : y === 2023 ? ' (ถึง ต.ค.)' : '')); o.value = y; s.appendChild(o); }
      s.addEventListener('change', () => {
        let a = +$('#y0').value, b = +$('#y1').value;
        if (id === 'y0' && a > b) b = a; if (id === 'y1' && b < a) a = b;
        set({ y0: a, y1: b });
      });
    });
    const chips = $('#chips');
    [['ทุกเขต', -1]].concat(BTH.map((n, i) => [n, i])).forEach(([n, v]) => {
      const b = el('button', 'chip', n); b.type = 'button'; b.dataset.b = v; b.addEventListener('click', () => set({ b: S.b === v ? -1 : v })); chips.appendChild(b);
    });
    $('#btn-reset').addEventListener('click', () => { Object.assign(S, DEF); writeQuery(); renderAll(); mapReset(); });
    [['trend', 'trend'], ['hour', 'hour'], ['rank', 'rank'], ['layer', 'layer'], ['period', 'period']].forEach(([attr, key]) => {
      $$('[data-' + attr + ']').forEach((b) => b.addEventListener('click', () => set({ [key]: b.dataset[attr] })));
    });
    $$('[data-csv]').forEach((b) => b.addEventListener('click', () => exportCsv(b.dataset.csv)));
    $('#btn-help').addEventListener('click', () => { const d = $('#dlg-help'); if (d.showModal) d.showModal(); });
    $('#btn-theme').addEventListener('click', toggleTheme);
  }
  function syncControls() {
    $('#y0').value = S.y0; $('#y1').value = S.y1;
    $$('.chip').forEach((c) => c.setAttribute('aria-pressed', String(+c.dataset.b === S.b)));
    [['trend', 'trend'], ['hour', 'hour'], ['rank', 'rank'], ['layer', 'layer'], ['period', 'period']].forEach(([attr, key]) => {
      $$('[data-' + attr + ']').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === S[key])));
    });
  }
  function renderKpis() {
    const t = totals();
    $('#k-n').textContent = fmt(t.n);
    $('#k-n-s').textContent = 'คิดเป็น ' + f1(100 * t.n / ALL.n) + '% ของทั้งชุดข้อมูล';
    $('#k-inj').textContent = fmt(t.inj);
    $('#k-inj-s').textContent = t.n ? 'เฉลี่ย ' + f1(100 * t.inj / t.n) + ' คนต่อ 100 เหตุ' : '';
    $('#k-k').textContent = fmt(t.k);
    const ks = $('#k-k-s'); ks.replaceChildren();
    [['person', 'คนเดินเท้า', t.pk], ['bike', 'จักรยาน', t.ck], ['car', 'ผู้ขับขี่', t.mk]].forEach(([ic, lb, v], i) => {
      const s = el('span'); s.style.cssText = 'display:inline-flex;align-items:center;gap:3px;margin-right:10px'; s.title = lb;
      const g = icon(ic); g.style.cssText = 'width:15px;height:15px'; s.append(g, el('b', '', fmt(v))); ks.appendChild(s);
    });
    $('#k-pct').textContent = t.n ? f1(100 * t.ic / t.n) + '%' : '–';
    $('#k-pct-s').textContent = 'ทั้งชุดข้อมูล ' + f1(100 * ALL.ic / ALL.n) + '%';
    const sum = $('#summary'); sum.replaceChildren('กำลังดู: ');
    const yb = el('b', '', S.y0 === S.y1 ? 'ปี ' + S.y0 : 'ปี ' + S.y0 + '–' + S.y1); const bb = el('b', '', S.b === -1 ? 'ทุกเขต' : 'เขต' + BTH[S.b]); const nb = el('b', '', fmt(t.n) + ' เหตุ');
    sum.append(yb, ' · ', bb, ' · ', nb);
  }

  // ---------- 1 แนวโน้ม ----------
  let trendRows = [];
  function renderTrend() {
    const host = $('#chart-trend'); host.replaceChildren();
    const map = new Map();
    D.trend.rows.forEach((r) => { if (!inB(r[2])) return; const key = r[0] * 12 + r[1] - 1; const a = map.get(key) || [0, 0, 0]; a[0] += r[3]; a[1] += r[5]; a[2] += r[6]; map.set(key, a); });
    const keys = [...map.keys()].sort((a, b) => a - b); keys.pop();
    trendRows = keys.map((k) => ({ t: new Date(Date.UTC(Math.floor(k / 12), k % 12, 1)), n: map.get(k)[0], inj: map.get(k)[1], k: map.get(k)[2] }));
    const rows = trendRows, kill = S.trend === 'kill';
    const W = Math.max(300, host.clientWidth), H = W < 560 ? 290 : 350, m = { t: 14, r: W < 560 ? 44 : 60, b: 30, l: W < 560 ? 40 : 50 };
    const x = d3.scaleUtc().domain([rows[0].t, rows[rows.length - 1].t]).range([m.l, W - m.r]);
    const series = kill ? [{ key: 'k', label: 'ผู้เสียชีวิตต่อเดือน', c: css('--c-k') }] : [{ key: 'n', label: 'เหตุต่อเดือน', c: css('--c-n') }, { key: 'inj', label: 'ผู้บาดเจ็บต่อเดือน', c: css('--c-i') }];
    const ymax = d3.max(rows, (r) => d3.max(series, (s) => r[s.key])) * 1.06;
    const y = d3.scaleLinear().domain([0, ymax]).nice().range([H - m.b, m.t]);
    const svg = svgNode(W, H, kill ? 'กราฟเส้นผู้เสียชีวิตรายเดือน' : 'กราฟเส้นจำนวนเหตุและผู้บาดเจ็บรายเดือน');
    svg.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(5)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
    if (S.y0 !== YMIN || S.y1 !== YMAX) {
      const a = Math.max(m.l, x(new Date(Date.UTC(S.y0, 0, 1)))), b = Math.min(W - m.r, x(new Date(Date.UTC(S.y1 + 1, 0, 1))));
      svg.append('rect').attr('class', 'selection').attr('x', a).attr('y', m.t).attr('width', Math.max(0, b - a)).attr('height', H - m.b - m.t);
    }
    const l0 = x(new Date(Date.UTC(2020, 2, 1))), l1 = x(new Date(Date.UTC(2020, 5, 1)));
    svg.append('rect').attr('x', l0).attr('y', m.t).attr('width', l1 - l0).attr('height', H - m.b - m.t).style('fill', css('--muted')).attr('opacity', .22);
    svg.append('text').attr('class', 'note').attr('x', l0 - 5).attr('y', m.t + 11).attr('text-anchor', 'end').text('โควิด-19 มี.ค. 2020');
    const line = (k) => d3.line().x((r) => x(r.t)).y((r) => y(r[k])).curve(d3.curveLinear);
    series.forEach((s) => {
      svg.append('path').attr('d', line(s.key)(rows)).attr('fill', 'none').style('stroke', s.c).attr('stroke-width', kill ? 1.2 : 2.1).attr('opacity', kill ? .5 : 1).attr('stroke-linejoin', 'round');
      const last = rows[rows.length - 1];
      if (!kill) { svg.append('circle').attr('cx', x(last.t)).attr('cy', y(last[s.key])).attr('r', 3.6).style('fill', s.c); svg.append('text').attr('class', 'val').attr('x', x(last.t) + 8).attr('y', y(last[s.key]) + 4).text(fmt(last[s.key])); }
    });
    if (kill) {
      const ma = rows.map((r, i) => ({ t: r.t, v: i >= 11 ? d3.mean(rows.slice(i - 11, i + 1), (q) => q.k) : null })).filter((q) => q.v != null);
      svg.append('path').attr('d', d3.line().x((r) => x(r.t)).y((r) => y(r.v))(ma)).attr('fill', 'none').style('stroke', css('--c-k')).attr('stroke-width', 2.6);
      const l = ma[ma.length - 1]; svg.append('text').attr('class', 'val').attr('x', x(l.t) + 8).attr('y', y(l.v) + 4).text(f0(l.v));
    }
    svg.append('g').attr('class', 'ax').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(d3.utcYear.every(W < 560 ? 2 : 1)).tickFormat(d3.utcFormat('%Y')).tickSizeOuter(0));
    svg.append('g').attr('class', 'ax').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(d3.format('~s')).tickSize(0)).call((g) => g.select('.domain').remove());
    const hair = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).style('stroke', css('--muted')).attr('opacity', 0);
    const dots = series.map((s) => svg.append('circle').attr('r', 4.5).style('fill', s.c).style('stroke', css('--surface')).attr('stroke-width', 2).attr('opacity', 0));
    const brush = d3.brushX().extent([[m.l, m.t], [W - m.r, H - m.b]]).on('end', (ev) => {
      if (!ev.selection || !ev.sourceEvent) return;
      const [a, b] = ev.selection.map(x.invert);
      let y0 = Math.max(YMIN, a.getUTCFullYear()); let y1 = Math.min(YMAX, Math.max(y0, new Date(b.getTime() - 1).getUTCFullYear()));
      gb.call(brush.move, null); set({ y0, y1 });
    });
    const gb = svg.append('g').attr('class', 'brush').call(brush);
    const bis = d3.bisector((r) => r.t).center;
    svg.on('pointermove', (ev) => {
      const [px] = d3.pointer(ev, svg.node()); if (px < m.l || px > W - m.r) return;
      const r = rows[bis(rows, x.invert(px))];
      hair.attr('x1', x(r.t)).attr('x2', x(r.t)).attr('opacity', .6);
      dots.forEach((d, i) => d.attr('cx', x(r.t)).attr('cy', y(r[series[i].key])).attr('opacity', 1));
      showTip([THM[r.t.getUTCMonth()] + ' ' + r.t.getUTCFullYear(), ['เหตุ', fmt(r.n)], ['ผู้บาดเจ็บ', fmt(r.inj)], ['ผู้เสียชีวิต', fmt(r.k)]], ev);
    }).on('pointerleave', () => { hideTip(); hair.attr('opacity', 0); dots.forEach((d) => d.attr('opacity', 0)); });
    host.append(legend(series.map((s) => [s.c, s.label]).concat(kill ? [[css('--c-k'), 'ค่าเฉลี่ยเคลื่อนที่ 12 เดือน']] : [])), svg.node(), el('p', 'hint', 'ลากบนกราฟเพื่อเลือกช่วงปี · ไม่แสดงเดือน ต.ค. 2023 เพราะข้อมูลถึงวันที่ 13'));
    // ข้อสังเกต
    const sumY = (yr) => rows.filter((r) => r.t.getUTCFullYear() === yr).reduce((a, r) => ({ n: a.n + r.n, inj: a.inj + r.inj, k: a.k + r.k }), { n: 0, inj: 0, k: 0 });
    const a = sumY(2019), b = sumY(2022), ins = $('#ins-trend'); ins.replaceChildren('เทียบปี 2022 กับ 2019' + (S.b === -1 ? '' : ' (เขต' + BTH[S.b] + ')') + ': เหตุ ');
    ins.append(el('b', '', signPct(a.n, b.n)), ' · ผู้บาดเจ็บ ', el('b', '', signPct(a.inj, b.inj)), ' · ผู้เสียชีวิต ', el('b', '', signPct(a.k, b.k)));
  }

  // ---------- 2 ช่วงเวลา ----------
  function hourAgg() {
    const a = Array.from({ length: 24 }, () => ({ n: 0, ic: 0, k: 0 }));
    D.time.rows.forEach((r) => { if (inY(r[0]) && inB(r[1])) { const o = a[r[3]]; o.n += r[4]; o.ic += r[5]; o.k += r[6]; } });
    return a;
  }
  const hv = (o, m) => (m === 'n' ? o.n : !o.n ? 0 : m === 'ic' ? 100 * o.ic / o.n : 1000 * o.k / o.n);
  function renderHour() {
    const host = $('#chart-hour'); host.replaceChildren();
    const a = hourAgg(), m = S.hour, tot = a.reduce((s, o) => ({ n: s.n + o.n, ic: s.ic + o.ic, k: s.k + o.k }), { n: 0, ic: 0, k: 0 });
    const col = m === 'n' ? css('--c-n') : m === 'ic' ? css('--c-i') : css('--c-k');
    const W = Math.max(280, host.clientWidth), H = 280, mg = { t: 20, r: 6, b: 30, l: m === 'n' ? 44 : 38 };
    const vals = a.map((o) => hv(o, m)), minN = Math.max(30, tot.n * 0.0005);
    const x = d3.scaleBand().domain(d3.range(24)).range([mg.l, W - mg.r]).padding(.16);
    const y = d3.scaleLinear().domain([0, (d3.max(vals) || 1) * 1.12]).nice().range([H - mg.b, mg.t]);
    const rank = d3.range(24).filter((h) => a[h].n >= minN).sort((p, q) => vals[q] - vals[p]).slice(0, 3);
    const svg = svgNode(W, H, 'แท่งตัวชี้วัดรายชั่วโมง');
    svg.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(4)).join('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
    svg.append('g').selectAll('rect').data(d3.range(24)).join('rect').attr('x', (h) => x(h)).attr('width', x.bandwidth()).attr('y', (h) => y(vals[h])).attr('height', (h) => y(0) - y(vals[h])).attr('rx', 2)
      .style('fill', col).attr('opacity', (h) => (rank.includes(h) ? 1 : .5))
      .on('pointermove', (ev, h) => showTip([String(h).padStart(2, '0') + ':00–' + String(h).padStart(2, '0') + ':59', ['เหตุ', fmt(a[h].n)], ['% มีผู้บาดเจ็บ', f1(hv(a[h], 'ic')) + '%'], ['เสียชีวิต/1,000 เหตุ', f1(hv(a[h], 'k'))], ['ผู้เสียชีวิต', fmt(a[h].k)]], ev)).on('pointerleave', hideTip);
    const labelled = []; rank.forEach((h) => { if (!labelled.some((q) => Math.abs(q - h) <= 1)) labelled.push(h); });
    svg.append('g').selectAll('text').data(labelled).join('text').attr('class', 'val').attr('x', (h) => x(h) + x.bandwidth() / 2).attr('y', (h) => y(vals[h]) - 5).attr('text-anchor', 'middle').text((h) => (m === 'n' ? d3.format('.2s')(vals[h]) : f1(vals[h])));
    if (m !== 'n') { const avg = hv(tot, m); svg.append('line').attr('class', 'ref').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', y(avg)).attr('y2', y(avg)); svg.append('text').attr('class', 'note').attr('x', W - mg.r).attr('y', y(avg) - 4).attr('text-anchor', 'end').text('เฉลี่ย ' + f1(avg) + (m === 'ic' ? '%' : '')); }
    svg.append('g').attr('class', 'ax').attr('transform', `translate(0,${H - mg.b})`).call(d3.axisBottom(x).tickValues(d3.range(0, 24, 3)).tickFormat((h) => String(h).padStart(2, '0')).tickSizeOuter(0));
    svg.append('g').attr('class', 'ax').attr('transform', `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(m === 'n' ? d3.format('~s') : m === 'ic' ? (v) => v + '%' : d3.format('~g')).tickSize(0)).call((g) => g.select('.domain').remove());
    host.appendChild(svg.node());
    const topN = d3.range(24).sort((p, q) => a[q].n - a[p].n)[0], topK = d3.range(24).filter((h) => a[h].n >= minN).sort((p, q) => hv(a[q], 'k') - hv(a[p], 'k'))[0];
    const ins = $('#ins-hour'); ins.replaceChildren();
    if (!tot.n) { ins.textContent = 'ไม่มีข้อมูลในช่วงที่เลือก'; return; }
    ins.append('เหตุมากที่สุดช่วง ', el('b', '', String(topN).padStart(2, '0') + ':00'), ' (' + fmt(a[topN].n) + ' เหตุ) · อัตราเสียชีวิตสูงสุดช่วง ', el('b', '', String(topK).padStart(2, '0') + ':00'), ' (' + f1(hv(a[topK], 'k')) + ' ต่อ 1,000 เหตุ เทียบเฉลี่ย ' + f1(hv(tot, 'k')) + ')');
  }
  function renderHeat() {
    const host = $('#chart-heat'); host.replaceChildren();
    const g = Array.from({ length: 7 }, () => new Array(24).fill(0));
    D.time.rows.forEach((r) => { if (inY(r[0]) && inB(r[1])) g[r[2]][r[3]] += r[4]; });
    const max = d3.max(g, (row) => d3.max(row)) || 1;
    const W = Math.max(280, host.clientWidth), mg = { t: 4, r: 4, b: 40, l: W < 520 ? 50 : 62 }, cw = (W - mg.l - mg.r) / 24, ch = 28, H = mg.t + ch * 7 + mg.b;
    const col = d3.interpolateRgb(css('--surface-2'), css('--c-n'));
    const svg = svgNode(W, H, 'แผนภูมิความร้อนจำนวนเหตุ วันในสัปดาห์ × ชั่วโมง');
    DOW_ORDER.forEach((dw, ri) => { for (let h = 0; h < 24; h++) {
      svg.append('rect').attr('x', mg.l + h * cw + .5).attr('y', mg.t + ri * ch + .5).attr('width', cw - 1).attr('height', ch - 1).attr('rx', 3).style('fill', col(Math.sqrt(g[dw][h] / max)))
        .on('pointermove', (ev) => showTip(['วัน' + DOWTH[dw] + ' ' + String(h).padStart(2, '0') + ':00', ['เหตุ', fmt(g[dw][h])]], ev)).on('pointerleave', hideTip);
    } });
    svg.append('g').selectAll('text').data(DOW_ORDER).join('text').attr('class', 'note').attr('x', mg.l - 6).attr('y', (v, i) => mg.t + i * ch + ch / 2 + 4).attr('text-anchor', 'end').text((v) => DOWTH[v]);
    svg.append('g').selectAll('text').data(d3.range(0, 24, 3)).join('text').attr('class', 'note').attr('x', (h) => mg.l + h * cw + cw / 2).attr('y', mg.t + ch * 7 + 15).attr('text-anchor', 'middle').text((h) => String(h).padStart(2, '0'));
    const gx = mg.l, gy = mg.t + ch * 7 + 24, gw = Math.min(140, W - mg.l - 90);
    svg.append('text').attr('class', 'note').attr('x', gx).attr('y', gy + 9).text('น้อย');
    for (let i = 0; i < 24; i++) svg.append('rect').attr('x', gx + 30 + i * (gw / 24)).attr('y', gy).attr('width', gw / 24 + .5).attr('height', 10).style('fill', col(Math.sqrt(i / 23)));
    svg.append('text').attr('class', 'note').attr('x', gx + 36 + gw).attr('y', gy + 9).text('มาก (' + fmt(max) + ')');
    host.appendChild(svg.node());
    const night = (days) => d3.sum(days, (dw) => d3.sum(g[dw].slice(0, 4))) / days.length;
    const we = night([6, 0]), wd = night([1, 2, 3, 4, 5]), ins = $('#ins-heat'); ins.replaceChildren();
    if (!wd) { ins.textContent = 'ไม่มีข้อมูลในช่วงที่เลือก'; return; }
    ins.append('ช่วง 00:00–03:59 ของเช้าวันเสาร์และอาทิตย์มีเหตุเฉลี่ยวันละ ', el('b', '', fmt(Math.round(we))), ' เหตุ เทียบ ', el('b', '', fmt(Math.round(wd))), ' ในวันธรรมดา (' + f1(we / wd) + ' เท่า)');
  }

  // ---------- 3 แผนที่ ----------
  const cells = D.map.rows.map((r) => ({ li: r[0], oi: r[1], n: [r[2], r[3]], k: [r[4], r[5]], vk: [r[6], r[7]], ic: [r[8], r[9]] }));
  const cellIdx = new Map(cells.map((c) => [c.li + '_' + c.oi, c]));
  const LAT0 = 40.485, LAT1 = 40.925, LON0 = -74.27, LON1 = -73.68, LATS = D.map.latStep, LONS = D.map.lonStep;
  const BLAB = [['MANHATTAN', 40.79, -73.965], ['BROOKLYN', 40.64, -73.95], ['QUEENS', 40.72, -73.80], ['BRONX', 40.855, -73.865], ['STATEN ISLAND', 40.575, -74.15]];
  const BLABTH = { MANHATTAN: 'แมนฮัตตัน', BROOKLYN: 'บรุกลิน', QUEENS: 'ควีนส์', BRONX: 'บรองซ์', 'STATEN ISLAND': 'สเตเทนไอแลนด์' };
  const canvas = $('#map'), ctx = canvas.getContext('2d');
  let mW = 600, mH = 560, scale = 1, ox = 0, oy = 0, tr = d3.zoomIdentity, zoomB;
  const cosφ = Math.cos(40.7 * Math.PI / 180);
  const px = (lon) => ox + (lon - LON0) * cosφ * scale, py = (lat) => oy + (LAT1 - lat) * scale;
  const pIdx = () => (S.period === 'pre' ? [0] : S.period === 'post' ? [1] : [0, 1]);
  const cv = (c, f) => pIdx().reduce((s, i) => s + c[f][i], 0);

  function mapSize() {
    const box = $('#map-box'), dpr = Math.min(2, window.devicePixelRatio || 1);
    mW = Math.max(280, box.clientWidth); mH = Math.round(Math.min(mW * 0.94, 640));
    canvas.width = mW * dpr; canvas.height = mH * dpr; canvas.style.height = mH + 'px'; canvas.dataset.dpr = dpr;
    const wDeg = (LON1 - LON0) * cosφ, hDeg = LAT1 - LAT0; scale = Math.min(mW / wDeg, mH / hDeg) * 0.98;
    ox = (mW - wDeg * scale) / 2; oy = (mH - hDeg * scale) / 2;
    if (zoomB) zoomB.translateExtent([[0, 0], [mW, mH]]).extent([[0, 0], [mW, mH]]);
  }
  function drawMap() {
    const dpr = +canvas.dataset.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, mW, mH);
    ctx.fillStyle = css('--surface-2'); ctx.fillRect(0, 0, mW, mH);
    const layer = S.layer, vals = cells.map((c) => cv(c, 'n')), vmax = d3.max(vals) || 1;
    const base = d3.interpolateRgb(css('--surface-2'), css('--c-n')), ink = d3.interpolateRgb(css('--surface'), css('--c-n'));
    ctx.save(); ctx.translate(tr.x, tr.y); ctx.scale(tr.k, tr.k);
    cells.forEach((c, i) => {
      const v = vals[i]; if (!v) return;
      const t = Math.log(1 + v) / Math.log(1 + vmax);
      ctx.fillStyle = layer === 'n' ? ink(.14 + .86 * t) : base(.12 + .5 * t);
      const x0 = px(c.oi * LONS), x1 = px((c.oi + 1) * LONS), y0 = py((c.li + 1) * LATS), y1 = py(c.li * LATS);
      ctx.fillRect(x0, y0, x1 - x0 + .35, y1 - y0 + .35);
    });
    ctx.restore();
    if (layer !== 'n') {
      const f = layer, kmax = d3.max(cells, (c) => cv(c, f)) || 1;
      ctx.fillStyle = css('--c-k'); ctx.strokeStyle = css('--surface'); ctx.lineWidth = .8; ctx.globalAlpha = .62;
      cells.forEach((c) => { const v = cv(c, f); if (!v) return;
        const cx = tr.x + tr.k * px((c.oi + .5) * LONS), cy = tr.y + tr.k * py((c.li + .5) * LATS);
        if (cx < -20 || cy < -20 || cx > mW + 20 || cy > mH + 20) return;
        const r = (2.6 + 5.2 * Math.sqrt(v / kmax)) * Math.min(1.8, Math.sqrt(tr.k));
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.2832); ctx.fill(); ctx.stroke(); });
      ctx.globalAlpha = 1;
    }
    if (tr.k < 5) {
      ctx.font = '600 12px ' + css('--font'); ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = css('--surface'); ctx.fillStyle = css('--ink');
      BLAB.forEach(([nm, la, lo]) => { const x = tr.x + tr.k * px(lo), y = tr.y + tr.k * py(la); ctx.strokeText(BLABTH[nm], x, y); ctx.fillText(BLABTH[nm], x, y); });
    }
    legendMap(vmax);
  }
  function legendMap(vmax) {
    const lg = $('#map-legend'); lg.replaceChildren();
    if (S.layer === 'n') {
      lg.append(el('div', '', 'เหตุต่อช่อง'));
      const b = el('div', 'bar'); b.style.background = `linear-gradient(90deg, ${css('--surface')}, ${css('--c-n')})`; lg.append(b);
      const r = el('div', 'lg-row'); r.append(el('span', '', '1'), el('span', '', fmt(vmax))); lg.append(r);
    } else {
      lg.append(el('div', '', (S.layer === 'k' ? 'ผู้เสียชีวิต' : 'คนเดินเท้า/จักรยานเสียชีวิต') + ' (ขนาดวง = จำนวน)'));
    }
    const per = { all: 'ทุกปี', pre: 'ถึงปี 2019', post: 'ตั้งแต่ปี 2020' }[S.period];
    const tot = cells.reduce((s, c) => s + cv(c, S.layer), 0);
    const ins = $('#ins-map'); ins.replaceChildren('ช่วง ', el('b', '', per), ' · ');
    ins.append({ n: 'เหตุที่มีพิกัด ', k: 'ผู้เสียชีวิตที่มีพิกัด ', vk: 'คนเดินเท้า/จักรยานเสียชีวิตที่มีพิกัด ' }[S.layer], el('b', '', fmt(tot)), ' (เหตุที่ไม่มีพิกัดหรือพิกัดผิดไม่แสดงบนแผนที่)');
  }
  function mapReset() { if (zoomB) d3.select(canvas).call(zoomB.transform, d3.zoomIdentity); }
  function initMap() {
    mapSize();
    zoomB = d3.zoom().scaleExtent([1, 14]).translateExtent([[0, 0], [mW, mH]]).extent([[0, 0], [mW, mH]])
      .filter((ev) => (ev.type !== 'wheel' || ev.ctrlKey || ev.metaKey) && !ev.button)
      .on('zoom', (ev) => { tr = ev.transform; canvas.style.touchAction = tr.k > 1 ? 'none' : 'pan-y'; drawMap(); });
    d3.select(canvas).call(zoomB).on('dblclick.zoom', null);
    $('#z-in').addEventListener('click', () => d3.select(canvas).transition().duration(200).call(zoomB.scaleBy, 1.7));
    $('#z-out').addEventListener('click', () => d3.select(canvas).transition().duration(200).call(zoomB.scaleBy, 1 / 1.7));
    $('#z-reset').addEventListener('click', mapReset);
    canvas.addEventListener('pointermove', (ev) => {
      const r = canvas.getBoundingClientRect(), mx = (ev.clientX - r.left), my = (ev.clientY - r.top);
      const bx = (mx - tr.x) / tr.k, by = (my - tr.y) / tr.k;
      const lon = LON0 + (bx - ox) / (cosφ * scale), lat = LAT1 - (by - oy) / scale;
      const c = cellIdx.get(Math.floor(lat / LATS) + '_' + Math.floor(lon / LONS));
      if (!c || !cv(c, 'n')) { hideTip(); return; }
      showTip(['พื้นที่ประมาณ 330 × 340 ม.', ['เหตุ', fmt(cv(c, 'n'))], ['เหตุที่มีผู้บาดเจ็บ', fmt(cv(c, 'ic'))], ['ผู้เสียชีวิต', fmt(cv(c, 'k'))], ['คนเดินเท้า/จักรยานเสียชีวิต', fmt(cv(c, 'vk'))]], ev);
    });
    canvas.addEventListener('pointerleave', hideTip);
    drawMap();
  }

  // ---------- เปรียบเทียบเขต ----------
  function renderBoro() {
    const host = $('#boro-list'); host.replaceChildren();
    const a = Array.from({ length: 6 }, () => ({ n: 0, ic: 0, k: 0 }));
    D.trend.rows.forEach((r) => { if (inY(r[0])) { const o = a[r[2]]; o.n += r[3]; o.ic += r[4]; o.k += r[6]; } });
    const order = [0, 1, 2, 3, 4].sort((p, q) => a[q].n - a[p].n).concat([5]), max = d3.max(a, (o) => o.n) || 1;
    order.forEach((i) => {
      const o = a[i], row = el('div', 'bo' + (S.b === i ? ' sel' : '') + (i === 5 ? ' unk' : '')); row.tabIndex = 0; row.setAttribute('role', 'button'); row.setAttribute('aria-pressed', String(S.b === i));
      const nm = el('div', 'b-n'); nm.append(el('div', '', BTH[i]), el('span', '', fmt(o.n) + ' เหตุ'));
      const bar = el('div', 'bar'); const fill = el('i'); fill.style.width = (100 * o.n / max) + '%'; if (i === 5) fill.style.background = css('--c-v'); bar.appendChild(fill);
      const m1 = el('div', 'm'); m1.append(el('b', '', o.n ? f1(100 * o.ic / o.n) + '%' : '–'), 'มีผู้บาดเจ็บ');
      const m2 = el('div', 'm'); m2.append(el('b', '', o.n ? f1(1000 * o.k / o.n) : '–'), 'ตาย/1,000');
      row.append(nm, bar, m1, m2);
      const go = () => set({ b: S.b === i ? -1 : i });
      row.addEventListener('click', go); row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      host.appendChild(row);
    });
  }

  // ---------- 4 จัดอันดับ ----------
  function rankAgg(cube) {
    const a = cube.names.map(() => ({ n: 0, ic: 0, k: 0 }));
    cube.rows.forEach((r) => { if (inY(r[0]) && inB(r[1])) { const o = a[r[2]]; o.n += r[3]; o.ic += r[4]; o.k += r[5]; } });
    return a.map((o, i) => Object.assign(o, { name: cube.names[i] }));
  }
  function renderRank(hostId, cube, kind) {
    const host = $(hostId); host.replaceChildren();
    const m = S.rank, col = m === 'n' ? css('--c-n') : m === 'ic' ? css('--c-i') : css('--c-k');
    let items = rankAgg(cube).filter((o) => o.n > 0);
    const val = (o) => (m === 'n' ? o.n : m === 'ic' ? 100 * o.ic / o.n : 1000 * o.k / o.n);
    if (m !== 'n') items = items.filter((o) => o.n >= 300 && o.name !== 'OTHER');
    items.sort((p, q) => val(q) - val(p)); items = items.slice(0, 12);
    if (!items.length) { host.appendChild(el('p', 'empty', 'ไม่มีรายการที่มีเหตุมากพอในช่วงที่เลือก')); return; }
    const max = val(items[0]) || 1;
    items.forEach((o) => {
      const row = el('div', 'rk' + (kind === 'veh' && FRAGILE.has(o.name) ? ' fragile' : ''));
      let th = o.name, ic = null;
      if (kind === 'veh') { const v = VTH[o.name]; th = v ? v[0] : o.name; ic = icon(v ? v[1] : 'car'); } else { th = FTH[o.name] || o.name; ic = icon('warn'); }
      const nm = el('div', 'nm', th); nm.append(el('small', '', o.name === th ? '' : o.name));
      const bar = el('div', 'bar'); const f = el('i'); f.style.width = Math.max(1.5, 100 * val(o) / max) + '%'; f.style.background = col; bar.appendChild(f);
      const v = el('div', 'v', m === 'n' ? fmt(o.n) : m === 'ic' ? f0(val(o)) + '%' : f1(val(o)));
      row.append(ic, nm, bar, v);
      row.addEventListener('pointermove', (ev) => showTip([th, ['เหตุ', fmt(o.n)], ['% มีผู้บาดเจ็บ', f1(100 * o.ic / o.n) + '%'], ['เสียชีวิต/1,000 เหตุ', f1(1000 * o.k / o.n)], ['ผู้เสียชีวิต', fmt(o.k)]], ev));
      row.addEventListener('pointerleave', hideTip);
      host.appendChild(row);
    });
  }
  function renderModes() {
    const host = $('#chart-modes'); host.replaceChildren();
    D.modes.forEach((nm, mi) => {
      const byY = new Map(); D.modeCube.rows.forEach((r) => { if (r[2] === mi && inB(r[1])) byY.set(r[0], (byY.get(r[0]) || 0) + r[3]); });
      const rows = d3.range(YMIN, YMAX + 1).map((y) => ({ y, v: byY.get(y) || 0 }));
      const peak = rows.reduce((a, r) => (r.v > a.v ? r : a), rows[0]);
      const card = el('div', 'mini'), h = el('h4'); h.append(icon(MODE_ICON[nm] || 'car'), MODE_TH[nm] || nm); const sm = el('small', '', 'สูงสุด ' + fmt(peak.v) + ' เหตุ (' + peak.y + ')');
      const W = 200, H = 76, m = { t: 6, r: 6, b: 16, l: 6 };
      const x = d3.scaleLinear().domain([YMIN, YMAX]).range([m.l, W - m.r]), y = d3.scaleLinear().domain([0, (peak.v || 1) * 1.1]).range([H - m.b, m.t]);
      const svg = svgNode(W, H, 'เหตุที่ ' + (MODE_TH[nm] || nm) + ' เกี่ยวข้อง รายปี'); svg.attr('viewBox', [0, 0, W, H]).style('width', '100%').style('height', 'auto');
      if (S.y0 !== YMIN || S.y1 !== YMAX) svg.append('rect').attr('x', x(S.y0) - 3).attr('y', m.t).attr('width', Math.max(6, x(S.y1) - x(S.y0) + 6)).attr('height', H - m.b - m.t).style('fill', css('--accent')).attr('opacity', .22);
      svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', css('--line'));
      svg.append('path').attr('d', d3.line().x((r) => x(r.y)).y((r) => y(r.v))(rows)).attr('fill', 'none').style('stroke', css('--c-n')).attr('stroke-width', 2).attr('stroke-linejoin', 'round');
      svg.append('g').selectAll('circle').data(rows).join('circle').attr('cx', (r) => x(r.y)).attr('cy', (r) => y(r.v)).attr('r', (r) => (r.y === peak.y ? 3.6 : 2.4)).style('fill', (r) => (r.y === 2012 || r.y === 2023 ? css('--surface') : css('--c-n'))).style('stroke', css('--c-n')).attr('stroke-width', 1.4);
      svg.append('text').attr('class', 'note').attr('x', m.l).attr('y', H - 2).style('fill', css('--muted')).style('font-size', '10px').text('2012'); svg.append('text').attr('class', 'note').attr('x', W - m.r).attr('y', H - 2).attr('text-anchor', 'end').style('fill', css('--muted')).style('font-size', '10px').text('2023');
      const bis = d3.bisector((r) => r.y).center;
      svg.append('rect').attr('width', W).attr('height', H).attr('fill', 'transparent').on('pointermove', (ev) => { const [mx] = d3.pointer(ev); const r = rows[bis(rows, x.invert(mx))]; showTip([(MODE_TH[nm] || nm) + ' ปี ' + r.y + (r.y === 2012 || r.y === 2023 ? ' (ไม่เต็มปี)' : ''), ['เหตุ', fmt(r.v)]], ev); }).on('pointerleave', hideTip);
      card.append(h, sm, svg.node()); host.appendChild(card);
    });
  }

  // ---------- ส่งออก CSV ----------
  function exportCsv(which) {
    let text = '';
    if (which === 'trend') text = 'month,collisions,injured,killed\n' + trendRows.map((r) => r.t.getUTCFullYear() + '-' + String(r.t.getUTCMonth() + 1).padStart(2, '0') + ',' + r.n + ',' + r.inj + ',' + r.k).join('\n');
    const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'nyc_collisions_monthly.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- ธีม ----------
  function curTheme() { return document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); }
  function toggleTheme() {
    const t = curTheme() === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t;
    try { localStorage.setItem('theme', t); } catch (e) { /* ไม่เก็บค่าได้ก็ไม่เป็นไร */ }
    themeIcon(); renderAll();
  }
  function themeIcon() { const u = $('#btn-theme use'); if (u) u.setAttribute('href', curTheme() === 'dark' ? '#i-sun' : '#i-moon'); }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { themeIcon(); renderAll(); });

  // ---------- วาดทั้งหมด ----------
  function renderAll() {
    syncControls(); renderKpis(); renderTrend(); renderHour(); renderHeat(); renderBoro();
    renderRank('#rank-veh', D.vehicle, 'veh'); renderRank('#rank-fac', D.factor, 'fac'); renderModes();
    if (canvas.dataset.dpr) drawMap();
  }
  let rt;
  function onResize() { clearTimeout(rt); rt = setTimeout(() => { mapSize(); renderAll(); }, 150); }

  readQuery(); buildControls(); themeIcon(); initMap(); renderAll();
  let lastW = document.body.clientWidth;
  new ResizeObserver(() => { const w = document.body.clientWidth; if (w !== lastW) { lastW = w; onResize(); } }).observe(document.body);
})();
