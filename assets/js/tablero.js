/* Tablero de Seguimiento. Usa los mismos filtros que la tabla: cada indicador y cada barra lleva a sus registros. */
const boardShort = n => n >= 1e6 ? (n / 1e6).toFixed(2) + " M" : n >= 1e4 ? Math.round(n / 1e3) + " mil" : n >= 1e3 ? (n / 1e3).toFixed(1) + " mil" : String(Math.round(n));
const boardCount = n => n.toLocaleString("en-US");
const boardKey = x => /^\d{11}$/.test(segGet(x, "RUC")) ? segGet(x, "RUC") : segFold(segGet(x, "EMPRESA") || segWho(x));
function boardTop(rows) {
  const all = new Map();
  for (const x of rows) {
    const name = segGet(x, "EMPRESA") || segWho(x); if (name === "Sin empresa") continue;
    const k = boardKey(x), item = all.get(k) || { key: k, name, total: 0, n: 0 };
    item.total += segCounted(x); item.n++; all.set(k, item);
  }
  return [...all.values()].filter(x => x.total > 0).sort((a, b) => b.total - a.total).slice(0, 7);
}
const boardBars = (items, click, empty) => {
  const max = Math.max(...items.map(x => x.total), 1);
  return items.some(x => x.total) ? `<div class="board-bars">${items.map(x => `<button onclick="${esc(click(x))}" data-tip="${esc(`${x.name}: ${czMoney(x.total)} · ${boardCount(x.n)} registros`)}"><span>${esc(x.name)}</span><b>${czMoney(x.total)}</b><i><em style="width:${x.total ? Math.max(1, x.total / max * 100) : 0}%"></em></i></button>`).join("")}</div>` : `<p class="board-empty">${empty}</p>`;
};
/* Barras por mes; si el periodo es corto, por día. */
function boardTime(rows, span) {
  const dates = rows.map(x => segGet(x, "FECHA EMISION")).sort(); if (!dates.length) return { title: "Monto por mes", html: '<p class="board-empty">Sin registros en estas fechas.</p>' };
  const day = text => new Date(text + "T12:00:00Z"), text = d => d.toISOString().slice(0, 10);
  const from = span && /^\d{4}/.test(span[0]) ? span[0] : dates[0]; let to = span && /^\d{4}/.test(span[1]) ? span[1] : dates.at(-1);
  if (to > iso()) to = dates.at(-1) > iso() ? dates.at(-1) : iso();
  const byDay = (day(to) - day(from)) / 864e5 <= 31, slots = new Map();
  if (byDay) for (let d = day(from); text(d) <= to; d.setUTCDate(d.getUTCDate() + 1)) slots.set(text(d), { total: 0, n: 0 });
  else for (let d = day(from.slice(0, 7) + "-01"); text(d) <= to; d.setUTCMonth(d.getUTCMonth() + 1)) slots.set(text(d).slice(0, 7), { total: 0, n: 0 });
  for (const x of rows) { const s = slots.get(segGet(x, "FECHA EMISION").slice(0, byDay ? 10 : 7)); if (s) { s.total += segCounted(x); s.n++; } }
  const items = [...slots].slice(byDay ? -32 : -24), max = Math.max(...items.map(([, s]) => s.total), 1);
  const unit = 10 ** Math.floor(Math.log10(max)), top = [1, 2, 2.5, 5, 10].map(k => k * unit).find(k => k >= max), every = Math.ceil(items.length / 12), best = items.find(([, s]) => s.total === max);
  const name = k => byDay ? czDate(k) : segMonths[Number(k.slice(5)) - 1] + " " + k.slice(0, 4), tick = k => byDay ? Number(k.slice(8)) : segMonths[Number(k.slice(5)) - 1].slice(0, 3) + (k.endsWith("-01") || k === items[0][0] ? `<br>${k.slice(0, 4)}` : "");
  return { title: byDay ? "Monto por día" : "Monto por mes", html: `<div class="board-plot"><div class="board-axis">${[1, .5, 0].map(k => `<span style="bottom:${k * 100}%">${boardShort(top * k)}</span>`).join("")}</div><div class="board-columns">${items.map(([k, s], i) => `<button aria-label="${name(k)}: ${czMoney(s.total)}" data-tip="${name(k)}: ${czMoney(s.total)} · ${boardCount(s.n)} registros" onclick="boardDates('${k}')">${best?.[0] === k ? `<b style="bottom:calc(${s.total / top * 100}% + 4px)">${boardShort(s.total)}</b>` : ""}<i style="height:${s.total / top * 100}%"></i><small>${i % every ? "" : tick(k)}</small></button>`).join("")}</div></div>` };
}
function boardRender(list, found, span) {
  const rows = found.filter(x => !x.late && segGet(x, "FECHA EMISION") >= "2019"), sum = set => set.reduce((n, x) => n + segCounted(x), 0);
  const due = rows.filter(segIn.due), paid = rows.filter(x => segIn.paid(x)), shop = rows.filter(segIn.shop), total = sum(rows), collected = sum(paid), owed = sum(due);
  const age = x => Math.floor((Date.parse(iso()) - Date.parse(segGet(x, "FECHA EMISION"))) / 864e5);
  const ages = [["Hasta 30 días", -1e9, 30], ["De 31 a 60 días", 31, 60], ["De 61 a 90 días", 61, 90], ["Más de 90 días", 91, 1e9]].map(([name, a, b]) => { const set = due.filter(x => age(x) >= a && age(x) <= b); return { name, a, b, total: sum(set), n: set.length }; });
  const time = boardTime(rows, span), oldest = Math.max(0, ...shop.map(age)), out = found.length - rows.length, doubt = rows.filter(x => x.odd || x.skip).length;
  const tile = (label, value, note, tab, extra = "") => `<button class="board-card board-tile" onclick="boardOpen('${tab}')"><span>${label}</span><strong>${value}</strong>${extra}<small>${note}</small></button>`;
  const percent = total ? Math.round(collected / total * 100) : 0;
  list.innerHTML = `<div class="board-tiles">
    ${tile("Monto registrado", czMoney(total), `${boardCount(rows.length)} registros`, "all")}
    ${tile("Cobrado", czMoney(collected), `${percent} % del monto registrado`, "paid", `<i class="board-meter"><em style="width:${percent}%"></em></i>`)}
    ${tile("Por cobrar", czMoney(owed), `${boardCount(due.length)} registros`, "due")}
    ${tile("En taller", boardCount(shop.length), shop.length ? `el más antiguo: ${boardCount(oldest)} días` : "sin equipos pendientes", "shop")}
    ${tile("Por revisar", boardCount(rows.filter(segIn.review).length), `${czMoney(sum(rows.filter(segIn.review)))} en pendientes antiguos`, "review")}</div>
  <div class="board-grid"><section class="board-card board-wide"><h2>${time.title}</h2>${time.html}</section>
    <section class="board-card"><h2>Por cobrar según antigüedad</h2>${boardBars(ages, x => `boardAge(${x.a},${x.b})`, "No hay montos por cobrar.")}</section>
    <section class="board-card"><h2>Quiénes deben más</h2>${boardBars(boardTop(due), x => `boardOpen('due',${JSON.stringify(x.key)})`, "No hay montos por cobrar.")}</section>
    <section class="board-card board-wide"><h2>Empresas con mayor monto</h2>${boardBars(boardTop(rows), x => `boardOpen('all',${JSON.stringify(x.key)})`, "Sin registros.")}</section></div>
  <p class="board-note">Montos tal como están anotados: algunos incluyen IGV y otros no.${doubt ? ` No se suman ${boardCount(doubt)} registros repetidos o con monto dudoso.` : ""}${out ? ` No se cuentan ${boardCount(out)} registros sin fecha válida.` : ""}</p><div id="board-tip" role="status" hidden></div>`;
}
function boardToggle(on) { seg.board = on; seg.tab = "all"; seg.limit = 100; segRender(); window.scrollTo(0, 0); }
/* De un indicador a sus registros, conservando los filtros. */
function boardOpen(tab, search) { if (search) seg.search = [seg.search, search].filter(Boolean).join(" "); seg.board = false; seg.tab = tab; seg.limit = 100; segRender(); window.scrollTo(0, 0); }
/* Al pulsar una barra de tiempo, todo el tablero pasa a ese mes o día. */
function boardDates(k) {
  if (k.length === 10) Object.assign(seg, { period: "day", from: k, to: "" });
  else Object.assign(seg, { period: "range", from: k + "-01", to: new Date(Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5)), 0)).toISOString().slice(0, 10) });
  segRender();
}
function boardAge(a, b) {
  const back = days => new Date(Date.parse(iso()) - days * 864e5).toISOString().slice(0, 10), span = segSpan();
  const from = b > 1e8 ? "2019-01-01" : back(b), to = a < 0 ? iso() : back(a);
  seg.from = span && span[0] > from ? span[0] : from; seg.to = span && span[1] < to ? span[1] : to; seg.period = "range"; boardOpen("due");
}
function boardTip(e) {
  const tip = document.getElementById("board-tip"); if (!tip) return;
  const mark = e.target.closest?.("[data-tip]"); tip.hidden = !mark; if (!mark) return;
  tip.textContent = mark.dataset.tip; const r = mark.getBoundingClientRect(), x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top;
  tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, x - tip.offsetWidth / 2)) + "px"; tip.style.top = Math.max(8, y - tip.offsetHeight - 12) + "px";
}
for (const type of ["pointermove", "focusin"]) document.addEventListener(type, boardTip);
