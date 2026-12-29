// 🧪 Oberflächen-Test der Karte und der Offline-App (Browser, ohne Home Assistant). Start: node tests/ui/ui.test.mjs
// Optional: SHOTS=ordner → Screenshots dort speichern.
import { chromium } from "playwright";
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const app = path.join(root, "custom_components/fixkosten/www/app");
const srv = http.createServer((q, r) => {
  const url = q.url.split("?")[0];
  if (url === "/favicon.ico") { r.statusCode = 204; r.end(); return; }
  if (url.startsWith("/auth/")) { r.statusCode = 503; r.end("{}"); return; }
  let f = url === "/" ? path.join(root, "tests/ui/harness.html")
    : url.startsWith("/fixkosten/app/") ? path.join(app, url.slice(15) || "index.html")
    : url.startsWith("/fixkosten/files/") ? path.join(root, "custom_components/fixkosten/www", url.slice(17))
    : path.join(root, url);
  r.setHeader("content-type", f.endsWith(".js") ? "text/javascript" : f.endsWith(".svg") ? "image/svg+xml" : f.endsWith(".png") ? "image/png" : f.endsWith(".json") ? "application/json" : f.endsWith(".webmanifest") ? "application/manifest+json" : "text/html");
  try { const buf = fs.readFileSync(f); r.end(/\.(png|webp)$/.test(f) ? buf : buf.toString().replaceAll("__FK_VERSION__", JSON.parse(fs.readFileSync(path.join(root, "custom_components/fixkosten/manifest.json"), "utf8")).version)); } catch (e) { r.statusCode = 404; r.end(); }
}).listen(0);
const port = srv.address().port;
const exe = process.env.PLAYWRIGHT_CHROMIUM || (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const b = await chromium.launch(exe ? { executablePath: exe } : {});
const shots = process.env.SHOTS;
const p = await b.newPage({ viewport: { width: 560, height: 1100 }, deviceScaleFactor: shots ? 2 : 1 });
const errs = [];
p.on("pageerror", (e) => errs.push(String(e)));
p.on("console", (m) => { if (m.type() === "error" || /Symbol fehlt/.test(m.text())) errs.push(m.text()); });
// 📥 Download-Zahl wie aus der Release-ZIP (im Repo steht nur ein Platzhalter mit 0)
await p.route("**/fixkosten/files/downloads.json*", (r) => r.fulfill({ json: { downloads: 1234, stand: "2026-11-27" } }));
await p.goto(`http://localhost:${port}/`);
await p.waitForFunction(() => window.__ready);
await p.waitForTimeout(200);

let fails = 0;
const check = (name, ok, info = "") => { console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : " – " + info}`); if (!ok) fails++; };
const sr = (js) => p.evaluate(`(() => { const h = document.querySelector('#c1').shadowRoot; ${js} })()`);
const shot = async (name) => { if (shots) await p.locator("#c1").screenshot({ path: path.join(shots, name) }); };

// Ausgaben: 1030 (Kfz-Steuer nur im März) – davon 865 bezahlt → offen 1030-865 = 165 (+ Kfz nur im März). Monat abhängig von heute:
const exp = await p.evaluate(() => { const m = new Date().getMonth() + 1; const fix = 800 + 65 + 12.99 + 50 + 45 + 58 + (m === 3 ? 120 : 0); return { open: fix - 865, avail: 1500 - (fix - 865) - 23.4 }; });
let big = await sr(`return h.querySelector('.big').textContent.trim();`);
const fmt = (v) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(v);
check("Verfügbar richtig gerechnet", big === fmt(exp.avail), `${big} statt ${fmt(exp.avail)}`);
check("Gruppen, Einnahmen, Töpfe sind zu", await sr(`return !h.querySelector('[data-a="paid"]') && !!h.querySelector('[data-a="sec"][data-v="g:g01"]') && !h.querySelector('[data-a="pot"]');`));
check("Kein Hinweis „Nächste Abbuchung“ oben mehr", await sr(`return !h.querySelector('.next');`));
check("Reiter: Übersicht · Statistik · Bearbeiten", await sr(`return [...h.querySelectorAll('.tab')].map((t) => t.dataset.v).join() === "home,stat,edit";`));
await shot("1a-zugeklappt.png");
await sr(`h.querySelector('[data-a="sec"][data-v="g:g01"]').click();`);
await sr(`h.querySelector('[data-a="sec"][data-v="g:g15"]').click();`);
check("Aufklappen zeigt Posten, Pausierte grau + abgehakt", await sr(`const r = [...h.querySelectorAll('.item.paused')]; return !!h.querySelector('[data-a="paid"][data-id="p1"]') && r.length === 1 && /Zeitschrift/.test(r[0].textContent) && r[0].classList.contains('done');`));
check("Aufgeklappt wird nicht gemerkt", await p.evaluate(() => localStorage.getItem("fixkosten_offen") === null));
await shot("1-uebersicht.png");
// ✅ 1.0.1-beta.1: abgehakt am … · 💶 Preis nur diesen Monat
check("Abgehakte Fixkosten zeigen das Datum", await sr(`return /\\d\\d\\.\\d\\d\\./.test(h.querySelector('[data-a="paid"][data-id="p1"]').closest('.item').querySelector('.meta').textContent) && !/\\d\\d\\.\\d\\d\\./.test(h.querySelector('[data-a="paid"][data-id="p4"]').closest('.item').textContent);`), await sr(`return h.querySelector('[data-a="paid"][data-id="p1"]').closest('.item').textContent;`));
await sr(`h.querySelector('.amt[data-a="mprice"][data-id="p4"]').click();`);
await p.waitForTimeout(60);
check("Betrag antippen öffnet „nur diesen Monat“ unter der Zeile (Zeile bleibt)", await sr(`const f = h.querySelector('form[data-a="mpsave"][data-id="p4"]'); return !!f && /Normal/.test(f.textContent) && f.previousElementSibling?.classList.contains("opened") && f.amount.value === "50";`));
await shot("14-preis-nur-diesen-monat.png");
await sr(`const f = h.querySelector('form[data-a="mpsave"]'); f.amount.value = "70"; f.requestSubmit();`);
await p.waitForTimeout(100);
check("Sonderpreis geschickt und gerechnet", await p.evaluate(() => fake.applied.some((o) => o.type === "posten_month" && o.id === "p4" && o.amount === 70 && o.month)) && (await sr(`return h.querySelector('.big').textContent.trim();`)) === fmt(exp.avail - 20), await sr(`return h.querySelector('.big').textContent.trim();`));
check("Sonderpreis: ✏️ nur … am Posten, Betrag 70", await sr(`const r = h.querySelector('.amt[data-id="p4"]').closest('.item'); return /nur /.test(r.querySelector('.tag.mp')?.textContent || '') && /70,00/.test(r.querySelector('.amt').textContent);`), await sr(`return h.querySelector('.amt[data-id="p4"]').closest('.item').textContent;`));
await shot("15-sonderpreis.png");
await sr(`h.querySelector('.amt[data-a="mprice"][data-id="p4"]').click();`);
await p.waitForTimeout(60);
await sr(`h.querySelector('[data-a="mpreset"][data-id="p4"]').click();`);
await p.waitForTimeout(100);
check("↺ zurück auf normal", await p.evaluate(() => fake.applied.some((o) => o.type === "posten_month" && o.id === "p4" && o.amount === "")) && (await sr(`return h.querySelector('.big').textContent.trim();`)) === fmt(exp.avail));
// ⏭️ 1.0.3-beta.6: Diesen Monat aussetzen
await sr(`h.querySelector('.amt[data-a="mprice"][data-id="p4"]').click();`);
await p.waitForTimeout(60);
await sr(`h.querySelector('[data-a="skip"][data-id="p4"][data-v="1"]').click();`);
await p.waitForTimeout(100);
check("⏭️ Aussetzen geschickt, zählt nicht mehr", await p.evaluate(() => fake.applied.some((o) => o.type === "posten_skip" && o.id === "p4" && o.value === true && o.month)) && (await sr(`return h.querySelector('.big').textContent.trim();`)) === fmt(exp.avail + 50), await sr(`return h.querySelector('.big').textContent.trim();`));
check("⏭️ Zeile bleibt sichtbar, abgehakt-grau mit „ausgesetzt“", await sr(`const r = h.querySelector('.amt[data-id="p4"]').closest('.item'); return r.classList.contains('done') && /ausgesetzt/.test(r.querySelector('.meta').textContent) && !h.querySelector('[data-a="paid"][data-id="p4"]');`), await sr(`return h.querySelector('.amt[data-id="p4"]').closest('.item').textContent;`));
await sr(`h.querySelector('.amt[data-a="mprice"][data-id="p4"]').click();`);
await p.waitForTimeout(60);
await shot("16-diesen-monat-aussetzen.png");
await sr(`h.querySelector('[data-a="skip"][data-id="p4"][data-v="0"]').click();`);
await p.waitForTimeout(100);
check("▶️ Doch abbuchen: wieder normal", await p.evaluate(() => fake.applied.some((o) => o.type === "posten_skip" && o.id === "p4" && o.value === false)) && (await sr(`return h.querySelector('.big').textContent.trim();`)) === fmt(exp.avail) && !!(await sr(`return !!h.querySelector('[data-a="paid"][data-id="p4"]');`)));
check("Schnellknöpfe haben verschiedene Farben", await sr(`const c = [...h.querySelectorAll('.quick .chip')].map((x) => getComputedStyle(x).borderTopColor); return c.length >= 3 && new Set(c).size === c.length;`));
// 🎨 beta.3: Farbe hängt am Namen – umsortieren ändert nichts; eigene Farbe gewinnt
const colBefore = await sr(`return h.querySelector('.quick .chip[data-v="Amazon"]').style.getPropertyValue('--qc');`);
await sr(`const c = h.host; c._server.settings.quick = ["Amazon", ...c._server.settings.quick.filter((q) => q !== "Amazon")]; c._force = true; c._render();`);
await p.waitForTimeout(60);
check("Schnellknopf behält Farbe beim Umsortieren", await sr(`return h.querySelector('.quick .chip').dataset.v === "Amazon" && h.querySelector('.quick .chip[data-v="Amazon"]').style.getPropertyValue('--qc') === "${colBefore}";`), colBefore);
await sr(`const c = h.host; c._server.settings.quick_colors = { amazon: "#123456" }; c._force = true; c._render();`);
await p.waitForTimeout(40);
check("Eigene Farbe für Schnellknopf", await sr(`return h.querySelector('.quick .chip[data-v="Amazon"]').style.getPropertyValue('--qc') === "#123456";`));
await sr(`const c = h.host; delete c._server.settings.quick_colors; c._force = true; c._render();`);
// 💳 Raten
await sr(`const c = h.host, d = c._server, [y, m] = d.month.split("-").map(Number), u = new Date(y, m - 1 + 2, 1); d.posten.find((p) => p.id === "p6").until = u.getFullYear() + "-" + String(u.getMonth() + 1).padStart(2, "0"); c._force = true; c._render();`);
await p.waitForTimeout(40);
check("Raten: „noch 3 Raten“ am Posten", await sr(`return /noch 3 Raten/.test(h.querySelector('[data-a="paid"][data-id="p6"]').closest('.item').textContent);`), await sr(`return h.querySelector('[data-a="paid"][data-id="p6"]').closest('.item').textContent;`));
await shot("16-raten.png");
await sr(`const c = h.host, d = c._server; d.posten.find((p) => p.id === "p6").until = "2020-01"; c._force = true; c._render();`);
await p.waitForTimeout(40);
check("Raten abbezahlt: zählt nicht mehr mit", await sr(`return !h.querySelector('[data-a="paid"][data-id="p6"]');`));
await sr(`const c = h.host; delete c._server.posten.find((p) => p.id === "p6").until; c._force = true; c._render();`);
check("Raten bis: Monat + Jahr als Auswahl (Jahr änderbar)", await sr(`const c = h.host, t = document.createElement("div"); t.innerHTML = c._form(c._server, "posten", { id: "p6", name: "Kredit", until: "2027-03" }); const m = t.querySelector('select[name="until_m"]'), y = t.querySelector('select[name="until_y"]'); return !!m && !!y && m.value === "03" && y.value === "2027" && y.options.length >= 10 && !t.querySelector('input[type="month"]');`));
await p.waitForTimeout(40);

// 💳 Ausgabe über Schnellknopf
await sr(`h.querySelector('[data-a="quick"][data-v="Bäckerei"]').click();`);
await p.waitForTimeout(80);
await sr(`const f = h.querySelector('form[data-a="booking"]'); f.amount.value = "5,75"; f.requestSubmit();`);
await p.waitForTimeout(80);
big = await sr(`return h.querySelector('.big').textContent.trim();`);
check("Ausgabe zieht sofort ab", big === fmt(exp.avail - 5.75), big);
check("Änderung an HA geschickt", await p.evaluate(() => fake.applied.some((o) => o.type === "booking_add" && o.name === "Bäckerei" && o.amount === 5.75)));
check("Ausgabe „Bäckerei“ hat die Farbe ihres Schnellknopfs", await sr(`const chip = h.querySelector('.quick .chip[data-v="Bäckerei"]'), row = [...h.querySelectorAll('.item[data-k="booking"]')].find((x) => /Bäckerei/.test(x.textContent)); return !!row && row.style.getPropertyValue('--cc') === chip.style.getPropertyValue('--qc');`));
// 🎨 beta.2: Namensanfang zählt („PayPal - Claude“ → PayPal), Orange nur ohne passenden Knopf
await sr(`const f = h.querySelector('form[data-a="booking"]'); f.name.value = "PayPal - Claude"; f.amount.value = "1"; f.requestSubmit();`);
await p.waitForTimeout(80);
await sr(`const f = h.querySelector('form[data-a="booking"]'); f.name.value = "PayPalX"; f.amount.value = "1"; f.requestSubmit();`);
await p.waitForTimeout(80);
check("„PayPal - Claude“ bekommt die PayPal-Farbe, „PayPalX“ bleibt orange, kein Knopf orange", await sr(`const row = (n) => [...h.querySelectorAll('.item[data-k="booking"]')].find((x) => x.querySelector('b').textContent === n); const pp = h.querySelector('.quick .chip[data-v="PayPal"]').style.getPropertyValue('--qc'); const chips = [...h.querySelectorAll('.quick .chip')].map((x) => x.style.getPropertyValue('--qc')); return row("PayPal - Claude").style.getPropertyValue('--cc') === pp && row("PayPalX").style.getPropertyValue('--cc') === "#ff9800" && !chips.includes("#ff9800");`));
await sr(`for (const n of ["PayPal - Claude", "PayPalX"]) { const r = [...h.querySelectorAll('.item[data-k="booking"]')].find((x) => x.querySelector('b').textContent === n); r.querySelector('[data-a="bdel"]').click(); }`);
await p.waitForTimeout(80);

check("Schnellknöpfe in einer Zeile zum Wischen", await sr(`const q = getComputedStyle(h.querySelector('.quick')); return q.flexWrap === "nowrap" && q.overflowX === "auto";`));
check("Heißt jetzt „Ausgaben“", await sr(`return /Ausgaben/.test(h.innerHTML) && !/Kartenzahlung/.test(h.innerHTML);`));
// ✏️ Ausgabe antippen = ändern
await sr(`h.querySelector('.item[data-k="booking"][data-id="b1"]').click();`);
await p.waitForTimeout(50);
await shot("2b-ausgabe-aendern.png");
await sr(`const f = h.querySelector('form[data-a="bsave"]'); f.name.value = "Tanken"; f.amount.value = "23,40"; f.requestSubmit();`);
await p.waitForTimeout(80);
check("Ausgabe ändern schickt Name und Betrag", await p.evaluate(() => fake.applied.some((o) => o.type === "booking_edit" && o.id === "b1" && o.name === "Tanken" && o.amount === 23.4)), await p.evaluate(() => JSON.stringify(fake.applied.filter((o) => o.type === "booking_edit"))));

check("Ausgaben abhaken mit dem Kreis vorne (wie Fixkosten)", await sr(`const b = h.querySelector('[data-a="clear"]'); return !!b && b.classList.contains('chk') && b.parentElement.firstElementChild === b && /abgebucht/.test(b.title);`));
// 👆 lange drücken zeigt den Namen, löst aber nichts aus
const cb = await p.evaluate(() => { const r = document.querySelector('#c1').shadowRoot.querySelector('[data-a="clear"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
const nApplied = await p.evaluate(() => fake.applied.length);
await p.mouse.move(cb.x, cb.y); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up();
await p.waitForTimeout(80);
check("Lange drücken zeigt Info statt abzubuchen", await p.evaluate((n) => toasts.some((t) => /abgebucht/.test(t)) && fake.applied.length === n, nApplied), await p.evaluate(() => toasts.join(" | ")));

// ↩️ Löschen mit Rückgängig
await sr(`h.querySelector('[data-a="bdel"][data-id="b1"]').click();`);
await p.waitForTimeout(80);
check("Löschen ohne Nachfrage, Rückgängig-Leiste da", await sr(`return !h.querySelector('[data-a="bdel"][data-id="b1"]') && !!h.querySelector('.undobar');`));
await shot("2a-rueckgaengig.png");
await sr(`h.querySelector('[data-a="undo"]').click();`);
await p.waitForTimeout(80);
check("Rückgängig holt die Ausgabe zurück", await sr(`return !!h.querySelector('[data-a="bdel"][data-id="b1"]') && !h.querySelector('.undobar');`) && await p.evaluate(() => fake.applied.some((o) => o.type === "restore" && o.item.id === "b1")));

// 📴 Offline: Haken setzen → Postausgang, Zahl ändert sich trotzdem
await p.evaluate(() => setOnline(false));
await sr(`h.querySelector('[data-a="paid"][data-id="p5"]').click();`);
await p.waitForTimeout(80);
const off = await sr(`return { banner: h.querySelector('.pill.wait')?.textContent || '', big: h.querySelector('.big').textContent.trim() };`);
check("Offline: Postausgang wird angezeigt", /1 wartet/.test(off.banner), off.banner);
check("Offline: Haken zählt sofort", off.big === fmt(exp.avail - 5.75 + 45), off.big);
check("Offline: Postausgang im Speicher", await p.evaluate(() => JSON.parse(localStorage.getItem("fixkosten_queue")).length === 1));
check("Offline: Karte meldet den Postausgang für den Hintergrund-Helfer", await p.evaluate(() => { let got = null; const f = (e) => { got = e.detail; }; window.addEventListener("fixkosten-queue", f); document.querySelector("#c1")._saveQueue(); window.removeEventListener("fixkosten-queue", f); return got?.key === "fixkosten_queue" && got.ops.length === 1 && got.book === ""; }));
await shot("2-offline.png");
await p.evaluate(() => setOnline(true));
await p.waitForTimeout(150);
check("Wieder online: nachgeschickt", await p.evaluate(() => fake.applied.some((o) => o.type === "paid" && o.id === "p5") && JSON.parse(localStorage.getItem("fixkosten_queue")).length === 0));
check("Wieder online: Meldung „1 Änderung nachgeschickt“ (wie Einkaufsliste)", await p.evaluate(() => toasts.some((t) => /Wieder online – 1 Änderung nachgeschickt/.test(t))), await p.evaluate(() => toasts.slice(-3).join(" | ")));
check("Online: normale Änderung meldet KEIN „Wieder online“", await (async () => { const n = await p.evaluate(() => toasts.filter((t) => /Wieder online/.test(t)).length); await sr(`h.querySelector('[data-a="paid"][data-id="p5"]').click();`); await p.waitForTimeout(120); await sr(`h.querySelector('[data-a="paid"][data-id="p5"]').click();`); await p.waitForTimeout(120); return n === await p.evaluate(() => toasts.filter((t) => /Wieder online/.test(t)).length); })());

// 🖱️ Schnellknopf-Leiste mit der Maus ziehen: schiebt die Leiste, löst aber keinen Knopf aus
{
  const box = await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._force = true; c._render(); const q = c.shadowRoot.querySelector('.quick'); q.scrollLeft = 0; const r = q.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, over: q.scrollWidth > q.clientWidth }; });
  if (box.over) {
    await p.mouse.move(box.x + box.w - 20, box.y + box.h / 2); await p.mouse.down();
    await p.mouse.move(box.x + box.w - 120, box.y + box.h / 2, { steps: 6 }); await p.mouse.up();
    await p.waitForTimeout(100);
    check("Schnellknöpfe: mit der Maus schiebbar, kein Knopf ausgelöst", await sr(`return h.querySelector('.quick').scrollLeft > 0 && !h.querySelector('.quick .chip.on');`), await sr(`return h.querySelector('.quick').scrollLeft + " on=" + (h.querySelector('.quick .chip.on')?.textContent);`));
  } else check("Schnellknöpfe: Leiste passt ohne Schieben", true);
}
// 🧮 Taschenrechner: 12,5 × 4 − 20 = 30
await sr(`h.querySelector('[data-a="calc"]').click();`);
for (const k of ["1", "2", ",", "5", "×", "4", "−", "2", "0"]) await sr(`h.querySelector('[data-a="ckey"][data-v="${k}"]').click();`);
const calcRes = await sr(`return h.querySelector('.calc .res').textContent.trim();`);
check("Taschenrechner rechnet", calcRes === fmt(30), calcRes);
// ⌨️ Taschenrechner per Tastatur: C, dann 7 * 3 Enter = 21
for (const k of ["Escape", "7", "*", "3", "Enter"]) await p.keyboard.press(k);
const kbRes = await sr(`return h.querySelector('.calc .expr').textContent.trim();`);
check("Taschenrechner per Tastatur", kbRes === "21", kbRes);
for (const k of ["Escape", "1", "2", ",", "5", "*", "4", "-", "2", "0"]) await p.keyboard.press(k);
check("Taschenrechner per Tastatur: wieder 12,5 × 4 − 20", (await sr(`return h.querySelector('.calc .res').textContent.trim();`)) === fmt(30));
await shot("1b-taschenrechner.png");
await sr(`h.querySelector('[data-a="cuse"][data-v="pay"]').click();`);
await p.waitForTimeout(80);
check("Rechner-Ergebnis landet in Ausgabe", await sr(`return h.querySelector('form[data-a="booking"]').amount.value === "30";`), await sr(`return h.querySelector('form[data-a="booking"]').amount.value;`));
await sr(`h.querySelector('form[data-a="booking"]').amount.value = ""; h.activeElement?.blur();`);

// 🙈 Beträge verstecken
check("Bildschirm-an-Knopf oben zwischen Auge und Schloss", await sr(`const b = [...h.querySelectorAll('.head .iconbtn, .iconbtn')].map((x) => x.dataset.a).join(','); return b.includes('hide,awake,lock');`));
await sr(`h.querySelector('[data-a="hide"]').click();`);
check("Verstecken: Beträge verschwommen", await sr(`return h.querySelectorAll('.hidden-amt').length > 5;`));
await sr(`h.querySelector('[data-a="hide"]').click();`);

// ✏️ Bearbeiten: neuen Posten anlegen
await sr(`h.querySelector('[data-a="tab"][data-v="edit"]').click();`);
await sr(`h.querySelector('[data-a="new"][data-k="posten"]').click();`);
await sr(`const f = h.querySelector('form[data-a="save"]'); f.name.value = "Fitnessstudio"; f.amount.value = "29,90"; f.group.value = "g15"; f.pay.value = "lastschrift"; h.querySelector('.months button[data-v="1"]').click(); f.requestSubmit();`);
await p.waitForTimeout(80);
const saved = await p.evaluate(() => fake.applied.find((o) => o.type === "posten_save"));
check("Posten anlegen schickt alle Felder", saved && saved.item.name === "Fitnessstudio" && saved.item.amount === 29.9 && saved.item.group === "g15" && saved.item.months.join() === "1", JSON.stringify(saved));
// 📂 1.0.3-beta.4: Bearbeiten ist zuklappbar – ＋ Neu hat „Fixkosten“ aufgeklappt, der Rest ist zu
check("Bearbeiten: ＋ Neu klappt Fixkosten auf, Töpfe sind zu, kein eigener Abschnitt „Gruppen“ mehr", await sr(`return !!h.querySelector('[data-grip="posten"]') && !h.querySelector('[data-grip="topf"]') && !!h.querySelector('[data-a="new"][data-k="gruppe"]') && ![...h.querySelectorAll('.ghead')].some((x) => /^\\s*Gruppen/.test(x.children[1]?.textContent || ''));`));
await p.evaluate(() => { const c = document.querySelector('#c1'); ["e:posten", "e:einnahme", "e:topf", "e:konto"].forEach((k) => c._openSec.add(k)); c._force = true; c._render(); });
check("Keine ▲▼-Pfeile mehr, nur der Griff", await sr(`return !h.querySelector('[data-a="mv"]') && h.querySelectorAll('[data-grip="gruppe"]').length === 2;`));
check("Griff ⠿ zum Ziehen da", await sr(`return h.querySelectorAll('[data-grip="posten"]').length >= 7 && h.querySelectorAll('[data-grip="topf"]').length === 3;`));
// ⠿ echtes Ziehen mit der Maus: PayPal-Topf ganz nach oben
const box = async (sel) => p.evaluate((q) => { const r = document.querySelector('#c1').shadowRoot.querySelector(q).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, top: r.y }; }, sel);
await sr(`h.querySelector('[data-row="t1"]').scrollIntoView({ block: "center" });`); // Bearbeiten ist jetzt länger (Gruppen + Knopf bei den Fixkosten)
const g = await box('[data-row="t3"] [data-grip]'), t1 = await box('[data-row="t1"]');
await p.mouse.move(g.x, g.y); await p.mouse.down(); await p.mouse.move(g.x, t1.top + 3, { steps: 8 }); await p.mouse.up();
await p.waitForTimeout(80);
const tord = await p.evaluate(() => fake.applied.filter((o) => o.type === "order" && o.kind === "topf").pop());
check("Ziehen am Griff sortiert Töpfe", tord && tord.ids.join() === "t3,t1,t2", JSON.stringify(tord));
check("Ziehen öffnet nicht aus Versehen den Eintrag", await sr(`return !h.querySelector('form[data-a="save"]');`));
// 📜 1.0.5-beta.3: Am Rand scrollt die Seite beim Ziehen von selbst mit (kleines Fenster, Topf ganz nach oben ziehen)
await p.setViewportSize({ width: 560, height: 420 });
await sr(`h.querySelector('[data-row="t2"]').scrollIntoView({ block: "end" });`);
await p.evaluate(() => window.scrollBy(0, 60));
const y0 = await p.evaluate(() => window.scrollY), g2 = await box('[data-row="t2"] [data-grip]');
await p.mouse.move(g2.x, g2.y); await p.mouse.down(); await p.mouse.move(g2.x, 8, { steps: 6 });
await p.waitForTimeout(120);
await p.waitForTimeout(130);
const ymid = await p.evaluate(() => window.scrollY);
await p.mouse.move(g2.x, 210, { steps: 3 }); // zurück in die Mitte → Scrollen hört auf
await p.waitForTimeout(150);
const ystop = await p.evaluate(() => window.scrollY); await p.waitForTimeout(150);
const ystop2 = await p.evaluate(() => window.scrollY);
await p.mouse.move(g2.x, 8, { steps: 3 }); await p.waitForTimeout(900); await p.mouse.up();
await p.waitForTimeout(80);
check("Ziehen am oberen Rand scrollt die Seite mit", ymid < y0 - 20, `vorher ${y0}, nachher ${ymid}`);
check("In der Mitte hört das Mitscrollen auf", ystop === ystop2, `${ystop} → ${ystop2}`);
const tord2 = await p.evaluate(() => fake.applied.filter((o) => o.type === "order" && o.kind === "topf").pop());
check("Nach dem Mitscrollen landet der Topf ganz oben", tord2 && tord2.ids[0] === "t2", JSON.stringify(tord2));
check("Nach dem Loslassen scrollt nichts weiter", await p.evaluate(async () => { const a = window.scrollY; window.scrollBy(0, 30); const b = window.scrollY; await new Promise((r) => setTimeout(r, 200)); return window.scrollY === b && b !== a - 1; }));
await p.setViewportSize({ width: 560, height: 1100 });
await shot("3-bearbeiten.png");

// 💵 Einnahmen abhaken
await sr(`h.querySelector('[data-a="tab"][data-v="home"]').click();`);
await sr(`h.querySelector('[data-a="sec"][data-v="einnahmen"]').click();`);
await p.waitForTimeout(50);
await sr(`h.querySelector('[data-a="recv"]').click();`);
await p.waitForTimeout(100);
check("Einnahme abhaken schickt „received“", await p.evaluate(() => fake.applied.some((o) => o.type === "received" && o.value === true)));
await sr(`h.querySelector('[data-a="sec"][data-v="einnahmen"]').click();`);

// 🏦 Kontostand auf eigener Seite
await sr(`h.querySelector('[data-a="tab"][data-v="home"]').click();`);
await sr(`h.querySelector('[data-a="balance"]').click();`);
check("Konto: eigene Seite, kein „Vorgemerkt“", await sr(`return !!h.querySelector('.pagehost form[data-a="kontosave"]') && !/orgemerkt/.test(h.innerHTML);`));
await shot("4c-konto.png");
await sr(`const f = h.querySelector('form[data-a="kontosave"]'); f.balance.value = "1500,00"; f.requestSubmit();`);
await p.waitForTimeout(80);
check("Konto speichern schickt Stand", await p.evaluate(() => fake.applied.some((o) => o.type === "konto" && o.balance === 1500)) && await sr(`return !!h.querySelector('.big');`));
// 🐷 Topf: rausnehmen
await p.waitForTimeout(200); // erst die Antwort von HA abwarten (zeichnet neu)
await sr(`h.querySelector('[data-a="sec"][data-v="toepfe"]').click();`);
await p.waitForTimeout(50);
await sr(`h.querySelector('.item[data-k="pot"][data-id="t2"]').click();`);
await p.waitForTimeout(50);
await shot("4d-topf.png");
await sr(`const f = h.querySelector('form[data-a="potmove"]'); f.amount.value = "50"; f.querySelector('button[value="take"]').click();`);
await p.waitForTimeout(80);
check("Topf: Rausnehmen schickt topf_take", await p.evaluate(() => fake.applied.some((o) => o.type === "topf_take" && o.id === "t2" && o.amount === 50)));
check("Topf: „geliehen“ in Orange", await sr(`const t = h.querySelector('.item[data-id="t2"] .tag.lent')?.textContent || ''; return /50,00/.test(t) && /geliehen/.test(t);`), await sr(`return h.querySelector('.item[data-id="t2"]')?.textContent || '-';`));
check("Topf-Liste: oranger Zettel ist nur Anzeige", await sr(`return !h.querySelector('.item[data-id="t2"] [data-a="lentoff"]');`));
await p.waitForTimeout(200); // erst die Antwort von HA abwarten (zeichnet neu)
await sr(`h.querySelector('.item[data-k="pot"][data-id="t2"]').click();`);
await p.waitForTimeout(50);
p.once("dialog", (dl) => dl.accept());
await shot("4e-topf-geliehen.png");
await sr(`h.querySelector('.potbox [data-a="lentoff"]').click();`);
await p.waitForTimeout(80);
check("Topf: orangen Zettel antippen = nicht mehr zurücklegen (topf_keep)", await p.evaluate(() => fake.applied.some((o) => o.type === "topf_keep" && o.id === "t2")) && await sr(`return !h.querySelector('.item[data-id="t2"] .tag.lent');`));
await sr(`h.querySelector('.item[data-k="pot"][data-id="t2"]').click();`);
await p.waitForTimeout(50);
await sr(`const f = h.querySelector('form[data-a="potmove"]'); f.amount.value = "50"; f.querySelector('button[value="take"]').click();`);
await p.waitForTimeout(150);
await sr(`h.querySelector('.item[data-k="pot"][data-id="t2"]').click();`);
await p.waitForTimeout(50);
await sr(`const f = h.querySelector('form[data-a="potmove"]'); f.querySelector('button[value="return"]').click();`);
await p.waitForTimeout(80);
check("Topf: Zurücklegen (Vorschlag = geliehen)", await p.evaluate(() => fake.applied.some((o) => o.type === "topf_return" && o.id === "t2" && o.amount === 50)) && await sr(`return !h.querySelector('.item[data-id="t2"] .tag.lent');`));
// ✏️ Topf: Stand korrigieren hat ein eigenes Feld (mit dem jetzigen Stand drin)
await p.waitForTimeout(150);
await sr(`h.querySelector('.item[data-k="pot"][data-id="t2"]').click();`);
await p.waitForTimeout(50);
check("Topf: schlank – nur Symbol-Knöpfe ohne Text, mit Namen für langes Drücken", await sr(`const b = [...h.querySelectorAll('.potbox form:not(.xfer) button')], x = [...h.querySelectorAll('.potbox form.xfer button')]; return b.length === 4 && x.length === 1 && [...b, ...x].every((y) => !y.textContent.trim() && y.title);`));
check("Topf: kein „Als neuen Stand setzen“ mehr am Betragsfeld", await sr(`return !h.querySelector('form[data-a="potmove"] button[value="set"]') && !!h.querySelector('form[data-a="potset"] input[name="stand"]').value;`));
await sr(`const f = h.querySelector('form[data-a="potset"]'); f.stand.value = "777"; f.requestSubmit();`);
await p.waitForTimeout(80);
check("Topf: Stand korrigieren schickt topf_save", await p.evaluate(() => fake.applied.some((o) => o.type === "topf_save" && o.item?.id === "t2" && o.item?.amount === 777)));
await p.waitForTimeout(150);
check("Töpfe zeigen das Datum der letzten Änderung", await sr(`return /\\d\\d\\.\\d\\d\\./.test(h.querySelector('.item[data-k="pot"][data-id="t2"] .meta')?.textContent || '');`), await sr(`return h.querySelector('.item[data-k="pot"][data-id="t2"]')?.textContent;`));
await sr(`h.querySelector('.item[data-k="pot"][data-id="t3"]').click();`);
await p.waitForTimeout(50);
await sr(`const f = h.querySelector('form[data-a="potset"]'); f.stand.value = ""; f.requestSubmit();`);
await p.waitForTimeout(80);
check("Stand korrigieren: leeres Feld = 0,00", await p.evaluate(() => fake.applied.some((o) => o.type === "topf_save" && o.item?.id === "t3" && o.item?.amount === 0)));
await p.waitForTimeout(150);
// 💾 CSV-Export: Kontostand-Zeile + Datum bei Töpfen
const csv = await p.evaluate(async () => { const c = document.querySelector('#c1') || document.querySelector('fixkosten-card'); let blob; const o = URL.createObjectURL; URL.createObjectURL = (b) => { blob = b; return "blob:x"; }; const ac = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () {}; c._export(c._data); URL.createObjectURL = o; HTMLAnchorElement.prototype.click = ac; return await blob.text(); });
check("CSV hat Kontostand-Zeile", /\nkontostand;Konto;1500,00;\d\d\.\d\d\.\d{4}/.test(csv), csv.slice(0, 200));
check("CSV hat Datum bei Töpfen", /\ntopf;[^;]+;[^;]+;\d\d\.\d\d\.\d{4}/.test(csv), csv);
check("Blaue Zahl = offene Fixkosten + offene Ausgaben", await sr(`const b = h.querySelector('.badge'); return /Ausgaben/.test(b?.title || '') && Number(b.textContent) === Number(b.title.match(/(\\d+) Fixkosten/)[1]) + Number(b.title.match(/(\\d+) Ausgaben/)[1]);`));
// 💳 Ausgaben einklappbar: Standard offen, zu = nur Liste weg, Eingabe bleibt
check("Ausgaben: Standard offen", await sr(`return !!h.querySelector('[data-a="sec"][data-v="ausgaben_zu"]') && !!h.querySelector('.item[data-k="booking"]');`));
await sr(`h.querySelector('[data-a="sec"][data-v="ausgaben_zu"]').click();`);
await p.waitForTimeout(50);
check("Ausgaben zugeklappt: Liste weg, Schnellknöpfe + Eingabe bleiben", await sr(`return !h.querySelector('.item[data-k="booking"]') && !!h.querySelector('form[data-a="booking"]') && !!h.querySelector('.quick .chip');`));
await sr(`h.querySelector('[data-a="sec"][data-v="ausgaben_zu"]').click();`);
await p.waitForTimeout(50);
// ↩️ Zurück-Taste am Handy: Einstellungen → Seite → zurück → zurück
await sr(`h.querySelector('.topbar [data-a="tab"][data-v="set"]').click();`);
await sr(`h.querySelector('[data-a="setgrp"][data-v="Rechnen"]').click(); h.querySelector('[data-a="sheet"][data-v="rechnen"]').click();`);
await p.waitForTimeout(300);
check("Zurück-Merkzettel im Verlauf", await p.evaluate(() => !!history.state?.fkCardGuard));
check("Warnung ausschaltbar", await sr(`return !!h.querySelector('[data-a="setwarnon"]');`));
await sr(`const c = h.querySelector('[data-a="setwarnon"]'); c.checked = false; c.dispatchEvent(new Event('change'));`);
await p.waitForTimeout(80);
check("Warnung aus schickt Einstellung, Grenze verschwindet", await p.evaluate(() => fake.applied.some((o) => o.type === "settings" && o.settings.warn_enabled === false)) && await sr(`return !h.querySelector('[data-a="setwarn"]');`));
await p.goBack(); await p.waitForTimeout(300);
check("Zurück: Seite zu, Einstellungen bleiben", await sr(`return !h.querySelector('.pagehost') && h.querySelectorAll('.lgbox').length === 5;`));
await p.goBack(); await p.waitForTimeout(300);
check("Zurück: dann Übersicht", await sr(`return !!h.querySelector('.big');`));

// 🔄 Neue Version: Hinweis mit „Neu laden“
await p.evaluate(() => { const c = document.querySelector('#c1'); c._server.version = "9.9.9"; c._force = true; c._render(); });
check("Neue Version: Leiste mit Neu laden", await sr(`return /Neue Version 9.9.9/.test(h.querySelector('.updbar')?.textContent || '') && !!h.querySelector('.updbar [data-a="reload"]');`));
await shot("4b-neue-version.png");
await p.evaluate(() => { const c = document.querySelector('#c1'); delete c._server.version; c._force = true; c._render(); });

// ⚙️ Einstellungen: Zahnrad oben in der Leiste
check("⚙️ sitzt oben in der Leiste, 🔒 in der Zeile darunter", await sr(`return !!h.querySelector('.topbar [data-a="tab"][data-v="set"]') && !!h.querySelector('.head [data-a="lock"]') && !h.querySelector('.head [data-v="set"]');`));
await sr(`h.querySelector('.topbar [data-a="tab"][data-v="set"]').click();`);
check("⚙️ wie Einkaufsliste: 5 Kästen, zugeklappt, ✕ oben", await sr(`return h.querySelectorAll('.lgbox').length === 5 && !h.querySelector('.lrow') && h.querySelector('.head [data-a="back"] ha-icon')?.getAttribute('icon') === 'mdi:close';`));
await sr(`h.querySelector('[data-a="setgrp"][data-v="App & Info"]').click();`);
check("Kasten aufklappen zeigt Zeilen mit bunten Symbolen", await sr(`return h.querySelectorAll('.lrow .ic').length === 5;`));
await shot("5-einstellungen.png");
check("⚙️ Gruppen-Kästchen: farbig mit Linien-Symbol statt Emoji (wie EL)", await sr(`const g = [...h.querySelectorAll('.lgroup .gem')]; return g.length === 5 && g.every((x) => x.querySelector('ha-icon') && !/\\p{Extended_Pictographic}/u.test(x.textContent) && x.style.background);`));
await sr(`h.querySelector('[data-a="sheet"][data-v="app"]').click();`);
check("Offline-App als Seite in der Karte, ← oben", await sr(`return /Zum Startbildschirm/.test(h.querySelector('.pagehost')?.textContent || '') && h.querySelector('.head [data-a="back"] ha-icon')?.getAttribute('icon') === 'mdi:arrow-left';`));
await shot("5b-offline-app.png");
await sr(`h.querySelector('.head [data-a="back"]').click();`);
await sr(`h.querySelector('[data-a="sheet"][data-v="news"]').click();`);
// 🧪 Beta-Kasten nur in Testversionen; in offiziellen Versionen steht er NICHT da
const fkVer = JSON.parse(fs.readFileSync(path.join(root, "custom_components/fixkosten/manifest.json"), "utf8")).version;
const hatBetaKasten = await sr(`return /Du bist in der Beta/.test(h.querySelector('.pagehost')?.textContent || '');`);
  const isBeta = /-beta/.test(fkVer);
  check(isBeta ? "Was ist neu: Beta-Kasten" : "Was ist neu: kein Beta-Kasten (offizielle Version)", isBeta ? hatBetaKasten : !hatBetaKasten && await sr(`return (h.querySelector('.pagehost')?.textContent || '').includes('bis Version ${fkVer}');`));
// Nach „Was ist neu“ zurück zur Einstellungsübersicht, bevor die nächste Gruppe geöffnet wird.
await sr(`h.querySelector('.head [data-a="back"]').click();`);
// 📊 Rückblick, 🩺 Gesundheit, 💣 Werkseinstellungen in ⚙️
await sr(`h.querySelector('[data-a="setgrp"][data-v="Daten"]').click(); h.querySelector('[data-a="sheet"][data-v="hist"]').click();`);
check("Rückblick in ⚙️: 4 Monate", await sr(`return h.querySelectorAll('.pagehost .hist .m').length === 4;`));
await shot("4-rueckblick.png");
await sr(`h.querySelector('.head [data-a="back"]').click(); h.querySelector('[data-a="sheet"][data-v="factory"]').click();`);
check("Werkseinstellungen-Seite mit rotem Knopf", await sr(`return !!h.querySelector('.pagehost .btn.danger[data-a="factory"]');`));
await sr(`h.querySelector('.head [data-a="back"]').click(); h.querySelector('[data-a="setgrp"][data-v="Gesundheit"]').click(); h.querySelector('[data-a="sheet"][data-v="check"]').click();`);
check("Alles ok? zeigt Funde", await sr(`return h.querySelectorAll('.pagehost .finding').length >= 1 || !!h.querySelector('.pagehost .okmsg');`));
await shot("5d-alles-ok.png");
await sr(`h.querySelector('.head [data-a="back"]').click(); h.querySelector('[data-a="sheet"][data-v="errors"]').click();`);
await p.waitForTimeout(100);
check("Fehler-Protokoll lädt", await sr(`return /Keine Fehler|Protokoll leeren/.test(h.querySelector('.pagehost')?.textContent || '');`), await sr(`return h.querySelector('.pagehost')?.textContent || '-';`));
await sr(`h.querySelector('.head [data-a="back"]').click(); h.querySelector('[data-a="sheet"][data-v="stats"]').click();`);
await p.waitForTimeout(100);
check("Ressourcen zeigen Speicher", await sr(`return /In Home Assistant/.test(h.querySelector('.pagehost')?.textContent || '');`));
await sr(`h.querySelector('.head [data-a="back"]').click();`);
await sr(`h.querySelector('[data-a="setgrp"][data-v="Rechnen"]').click();`);
await sr(`h.querySelector('[data-a="sheet"][data-v="quick"]').click();`);
await p.waitForTimeout(40);
await shot("6a-schnellknoepfe-liste.png");
check("Schnellknöpfe: Liste wie Kategorien (Farbstreifen, Symbol, Griff, antippen)", await sr(`const r = h.querySelectorAll('.pagehost .storelist[data-list="quick"] .storerow'); return r.length >= 3 && !!r[0].querySelector('.grip') && !!r[0].querySelector('.storepick ha-icon') && !!r[0].style.getPropertyValue('--sc') && !h.querySelector('[data-a="quicktext"]');`));
await sr(`const f = h.querySelector('form[data-a="qadd"]'); f.querySelector('input[name="name"]').value = "Tankstelle"; f.requestSubmit();`);
await p.waitForTimeout(50);
check("Schnellknöpfe: ＋ Neu hängt den Knopf hinten an", await p.evaluate(() => fake.applied.some((o) => o.type === "settings" && o.settings.quick?.at(-1) === "Tankstelle")));
await sr(`h.querySelector('[data-a="qsel"][data-v="Amazon"]').click();`);
await p.waitForTimeout(40);
check("Schnellknopf antippen: eigene Seite mit Farbe, Name, Löschen und Symbolen", await sr(`return /Amazon/.test(h.querySelector('.pagehost .storehead')?.textContent || "") && !!h.querySelector('[data-a="qcolor"]') && !!h.querySelector('[data-a="qrename"]') && !!h.querySelector('[data-a="qdel"]') && h.querySelectorAll('.qicons .qic').length > 10;`));
await sr(`h.querySelector('.qic[data-i="mdi:package-variant-closed"]').click();`);
await p.waitForTimeout(40);
await shot("6b-schnellknopf-einstellen.png");
check("Schnellknopf: Symbol wählen schickt quick_icons", await p.evaluate(() => fake.applied.some((o) => o.type === "settings" && o.settings.quick_icons?.amazon === "mdi:package-variant-closed")));
await sr(`const i = h.querySelector('[data-a="qrename"]'); i.value = "Amazon Prime"; i.dispatchEvent(new Event('change'));`);
await p.waitForTimeout(40);
check("Schnellknopf umbenennen: Name, Farbe und Symbol wandern mit", await p.evaluate(() => fake.applied.some((o) => o.type === "settings" && o.settings.quick?.includes("Amazon Prime") && !o.settings.quick.includes("Amazon") && "quick_icons" in o.settings)));
await sr(`h.querySelector('[data-a="qdel"]').click();`);
await p.waitForTimeout(40);
check("Schnellknopf löschen: mit Rückgängig", await sr(`return /Schnellknopf weg/.test(h.querySelector('.undobar')?.textContent || "") && !h.querySelector('.storehead');`));
await sr(`h.querySelector('.head [data-a="back"]').click();`);
await sr(`h.querySelector('[data-a="sheet"][data-v="rechnen"]').click();`);
await sr(`const c = h.querySelector('[data-a="setreset"]'); c.checked = false; c.dispatchEvent(new Event('change'));`);
await p.waitForTimeout(80);
check("Schalter Haken-Reset schickt Einstellung", await p.evaluate(() => fake.applied.some((o) => o.type === "settings" && o.settings.reset_checks === false)));
await sr(`h.querySelector('.head [data-a="back"]').click();`);

// 🔒 PIN einschalten (Zahlenfeld wie bei der Einkaufsliste) → sperren → falsche PIN → richtige PIN
const keys = async (pin) => { for (const k of pin) await sr(`h.querySelector('[data-a="pkey"][data-v="${k}"]').click();`); };
await sr(`h.querySelector('[data-a="setgrp"][data-v="App & Info"]').click();`);
await sr(`h.querySelector('[data-a="sheet"][data-v="pin"]').click();`);
await sr(`h.querySelector('[data-a="padstart"][data-v="set"]').click();`);
check("PIN-Zahlenfeld: 12 Tasten und Punkte", await sr(`return h.querySelectorAll('.ppad [data-a="pkey"]').length === 12 && !!h.querySelector('.pdots') && !h.querySelector('input[type="password"]');`));
await keys("4711");
check("Punkte zeigen 4 Ziffern", await sr(`return h.querySelector('.pdots').textContent === "●●●●";`));
await shot("5c-pin-zahlenfeld.png");
await keys("✔");
await keys("4711✔");
await p.waitForTimeout(120);
check("PIN gespeichert", await p.evaluate(() => fake.pin === "4711" && toasts.includes("🔒 PIN gespeichert")), await p.evaluate(() => toasts.join(" | ")));
await sr(`h.querySelector('[data-a="lock"]').click();`);
await p.waitForTimeout(50);
await sr(`h.querySelector('.topbar [data-a="tab"][data-v="set"]').click();`);
check("Gesperrt: PIN-Zahlenfeld als Seite", await sr(`return !!h.querySelector('.pagehost .ppad') && !h.querySelector('.lgbox');`));
await shot("7-pin-gesperrt.png");
for (const k of "0000") await p.keyboard.press(k);
await p.keyboard.press("Enter");
await p.waitForTimeout(80);
check("Falsche PIN (Tastatur) bleibt zu", await sr(`return !!h.querySelector('.ppad');`) && await p.evaluate(() => toasts.includes("❌ Falsche PIN")));
await keys("4711✔");
await p.waitForTimeout(80);
check("Richtige PIN entsperrt", await sr(`return !!h.querySelector('.lgbox') && !h.querySelector('.ppad');`));
check("Übersicht geht ohne PIN", await (async () => { await sr(`h.querySelector('[data-a="lock"]').click(); h.querySelector('[data-a="tab"][data-v="home"]').click();`); return sr(`return !!h.querySelector('.big');`); })());
check("Meine Konten zugeklappt", await sr(`return !!h.querySelector('[data-a="sec"][data-v="konten"]') && !h.querySelector('[data-a="copy"]');`));

// 📖 Anleitung wie bei der Einkaufsliste
await sr(`h.querySelector('.foot [data-v="guide"]').click();`);
check("Anleitung: Kästen, Was ist neu zuerst, Credits wie Einkaufsliste (Logo, ⭐ Stern + 4 Knöpfe, PayPal)", await sr(`const s = h.querySelectorAll('details.elg-sec'); return s.length >= 14 && /Was ist neu/.test(s[0].textContent) && !!h.querySelector('.elcredits a.elcbtn.pp') && h.querySelectorAll('.elcredits a.elcbtn').length === 5 && /fixkosten-card$/.test(h.querySelector('.elcredits a.elcbtn.star')?.href || '') && /mister-m\.webp/.test(h.querySelector('.elcredits .ellogo img')?.getAttribute('src') || '');`));
await p.waitForTimeout(150);
check("Credits: 📥 rund 1.234 Downloads (Stand letztes Release)", await sr(`const e = h.querySelector('.elcredits [data-fkdl]'); return !!e && !e.hidden && e.textContent.includes("rund 1.234 Downloads (Stand letztes Release)");`));
if (shots) await sr(`h.querySelector(".elcredits").closest("details").open = true;`), await p.locator("#c1 .elcredits").first().screenshot({ path: path.join(shots, "17-credits-downloads.png") });
await sr(`const q = h.querySelector('.elg-q'); q.value = "fingerabdruck"; q.dispatchEvent(new Event('input'));`);
check("Anleitung: Suche filtert", await sr(`const v = [...h.querySelectorAll('details.elg-sec')].filter((x) => !x.hidden); return v.length >= 1 && v.length < 5 && v.every((x) => x.open);`));
await sr(`const q = h.querySelector('.elg-q'); q.value = ""; q.dispatchEvent(new Event('input')); h.querySelector('details.elg-sec').open = true;`);
await shot("8-anleitung.png");

// 👁️ Ansicht, 🔤 Beschriftungen, 🐷 Sparschwein, 🧘 Ruhiger Modus, 📜 Verlauf (beta.13)
await sr(`h.querySelector('.topbar [data-a="tab"][data-v="set"]').click();`);
await new Promise((r) => setTimeout(r, 60));
if (await sr(`return !!h.querySelector('.ppad');`)) { await keys("4711✔"); await p.waitForTimeout(80); }
await sr(`h.querySelector('[data-a="setgrp"][data-v="Ansicht"]').click();`);
check("Ansicht: Gruppe mit Ansicht, Beschriftungen, Maskottchen, Ruhig", await sr(`return ["view", "labels", "mascot", "calm"].every((k) => h.querySelector('[data-a="sheet"][data-v="' + k + '"]')) && !h.querySelector('[data-a="sheet"][data-v="theme"]');`));
await sr(`h.querySelector('[data-a="sheet"][data-v="mascot"]').click();`);
check("Maskottchen: Vorschau mit 5 Gesichtern + 8 Kostümen", await sr(`return h.querySelectorAll('.mascotprev svg.mascot').length === 13 && h.querySelectorAll('.mascotprev span.now').length === 1;`));
await shot("mascot-kostueme.png");
check("Kostüme: Jahreszeit + Feiertage richtig", await p.evaluate(() => { const D = customElements.get("fixkosten-card").mascotDeco; if (!D) return false;
  const t = (y, m, d) => D(new Date(y, m - 1, d, 12));
  return t(2027, 4, 15) === "spring" && t(2027, 7, 1) === "summer" && t(2027, 9, 20) === "autumn" && t(2027, 2, 1) === "winter" && t(2027, 1, 10) === "winter"
    && t(2027, 3, 28) === "bunny" && t(2027, 3, 25) === "bunny" && t(2027, 3, 30) === "spring" && t(2027, 10, 31) === "pumpkin" && t(2027, 12, 24) === "santa" && t(2027, 12, 31) === "party" && t(2027, 12, 28) === "winter"; }));
await sr(`const x = h.querySelector('[data-a="setmascot"]'); x.checked = true; x.dispatchEvent(new Event('change'));`);
await new Promise((r) => setTimeout(r, 80));
check("Maskottchen: Sparschwein statt Geldbörse", await sr(`return !!h.querySelector('.head .mascotbox svg.mascot') && /mascot (happy|worried|shock|tired|sleep)/.test(h.querySelector('.head .mascotbox svg').getAttribute('class'));`));
await shot("9a-maskottchen.png");
await sr(`h.querySelector('.head [data-a="back"]').click(); h.querySelector('[data-a="sheet"][data-v="labels"]').click();`);
await sr(`const x = h.querySelector('[data-a="setlabels"]'); x.checked = true; x.dispatchEvent(new Event('change'));`);
await new Promise((r) => setTimeout(r, 80));
check("Beschriftungen: Text unter den Knöpfen (in ⚙️ nur Sperren/Zurück)", await sr(`return [...h.querySelectorAll('.head .iconbtn .lbl')].map((x) => x.textContent).join() .startsWith("Sperren,Zurück");`), await sr(`return [...h.querySelectorAll('.head .iconbtn .lbl')].map((x) => x.textContent).join();`));
check("Beschriftungen: Host hat Klasse labels", await p.evaluate(() => document.querySelector('#c1').classList.contains('labels')));
await sr(`h.querySelector('.head [data-a="back"]').click(); h.querySelector('[data-a="sheet"][data-v="calm"]').click();`);
await sr(`const x = h.querySelector('[data-a="setcalm"]'); x.checked = true; x.dispatchEvent(new Event('change'));`);
check("Ruhiger Modus: nur auf diesem Gerät (localStorage)", await p.evaluate(() => document.querySelector('#c1').classList.contains('calm') && localStorage.getItem('fixkosten_calm') === 'true'));
await sr(`const x = h.querySelector('[data-a="setcalm"]'); x.checked = false; x.dispatchEvent(new Event('change'));`);
await sr(`h.querySelector('.head [data-a="back"]').click(); h.querySelector('[data-a="sheet"][data-v="view"]').click();`);
check("Ansicht: 7 Schalter, alle an (ohne „Nächste Abbuchung“, mit „Nächste 30 Tage“)", await sr(`const x = [...h.querySelectorAll('[data-a="setview"]')]; return x.length === 7 && x.every((i) => i.checked);`));
await shot("9b-ansicht.png");
await sr(`const x = h.querySelector('[data-a="setview"][data-v="toepfe"]'); x.checked = false; x.dispatchEvent(new Event('change'));`);
await new Promise((r) => setTimeout(r, 80));
check("Ansicht: schickt view-Schalter", await p.evaluate(() => fake.applied.some((o) => o.type === "settings" && o.settings.view?.toepfe === false)));
await sr(`h.querySelector('.head [data-a="back"]').click(); h.querySelector('.head [data-a="back"]').click();`);
await new Promise((r) => setTimeout(r, 60));
check("Ansicht: Töpfe auf der Übersicht ausgeblendet", await sr(`return !h.querySelector('[data-a="sec"][data-v="toepfe"]') && !!h.querySelector('[data-a="sec"][data-v="ausgaben_zu"]');`));
await shot("9c-beschriftungen.png");
await sr(`h.querySelector('.topbar [data-a="tab"][data-v="set"]').click();`);
await new Promise((r) => setTimeout(r, 60));
if (await sr(`return !!h.querySelector('.ppad');`)) { await keys("4711✔"); await p.waitForTimeout(80); }
await sr(`h.querySelector('[data-a="setgrp"][data-v="Daten"]').click(); h.querySelector('[data-a="sheet"][data-v="log"]').click();`);
check("Verlauf: Einträge mit Uhrzeit und Name", await sr(`return h.querySelectorAll('.logrow').length > 3 && !!h.querySelector('.logday') && /Test/.test(h.querySelector('.logrow').textContent);`));
await shot("9d-verlauf.png");
await p.evaluate(() => { window.confirm = () => true; });
await sr(`h.querySelector('[data-a="logclear"]').click();`);
await new Promise((r) => setTimeout(r, 80));
check("Verlauf: leeren schickt log_clear", await p.evaluate(() => fake.applied.some((o) => o.type === "log_clear")));
// zurück auf Standard, damit die folgenden Prüfungen wie vorher laufen
await p.evaluate(() => { const c = document.querySelector('#c1'); c._send({ type: "settings", settings: { labels: false, mascot: false, view: { toepfe: true } } }); c._view = "home"; c._sheet = null; c._force = true; c._render(); });
await new Promise((r) => setTimeout(r, 80));

// 🙈 Einnahmen, Töpfe, Komplett verschleiert – antippen = 4 Sekunden sichtbar (beta.14)
await sr(`const t = h.querySelector('[data-a="sec"][data-v="toepfe"]'); if (t && !h.querySelector('[data-a="open"][data-k="pot"]')) t.click();`);
await new Promise((r) => setTimeout(r, 60));
check("Verschleiert: nur Summen (Komplett, Töpfe, Einnahmen), einzelne Töpfe klar", await sr(`return !!h.querySelector('.sum .veil[data-v="total"]') && !!h.querySelector('.ghead .veil[data-v="pots"]') && !h.querySelector('.item .veil') && !!h.querySelector('.ghead .veil[data-v="inc"]');`));
await shot("10a-verschleiert.png");
await sr(`h.querySelector('.ghead .veil[data-v="pots"]').click();`);
await new Promise((r) => setTimeout(r, 60));
check("Antippen: Summe sichtbar, Töpfe klappen NICHT zu", await sr(`return h.querySelector('.ghead .veil[data-v="pots"]').classList.contains('peek') && !!h.querySelector('[data-a="open"][data-k="pot"]');`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._force = true; c._render(); });
check("Bleibt sichtbar, auch wenn die Karte neu zeichnet", await sr(`return h.querySelector('.ghead .veil[data-v="pots"]').classList.contains('peek');`));
await new Promise((r) => setTimeout(r, 4200));
check("Nach 4 Sekunden wieder verschwommen", await sr(`return !h.querySelector('.veil.peek');`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._send({ type: "settings", settings: { veil: false } }); });
await new Promise((r) => setTimeout(r, 80));
check("Schalter aus: nichts mehr verschwommen", await sr(`return !h.querySelector('.veil') && !!h.querySelector('.sum');`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._send({ type: "settings", settings: { veil: true } }); });
await new Promise((r) => setTimeout(r, 80));

// 🔒 Ganze Karte mit PIN sperren (beta.16)
await p.evaluate(() => { const c = document.querySelector('#c1'); c._send({ type: "settings", settings: { lock_all: true } }); });
await new Promise((r) => setTimeout(r, 80));
await sr(`h.querySelector('.head [data-a="lock"]').click();`);
await new Promise((r) => setTimeout(r, 60));
check("Ganze Karte gesperrt: nur Zahlenfeld, keine Zahlen, kein Abbrechen", await sr(`return !!h.querySelector('.ppad') && !h.querySelector('.big') && !h.querySelector('.pcancel') && !h.querySelector('.badge') && !h.querySelector('[data-a="calc"]');`));
await shot("11-ganze-karte-gesperrt.png");
await keys("4711✔");
await p.waitForTimeout(80);
check("Richtige PIN zeigt die Übersicht", await sr(`return !!h.querySelector('.big') && !h.querySelector('.ppad');`));
// 📴 PIN ohne Netz: Karte prüft selbst mit dem Offline-Schlüssel (beta.21)
{
  const salt = "a1b2c3d4e5f60718293a4b5c6d7e8f90", hash = (await import("crypto")).pbkdf2Sync("4711", Buffer.from(salt, "hex"), 100000, 32, "sha256").toString("hex");
  await p.evaluate((po) => { fake.data.pin_off = null; cb && cb(JSON.parse(JSON.stringify(fake.data))); }, null);
  await p.waitForTimeout(60);
  await p.evaluate(() => setOnline(false));
  await sr(`h.querySelector('.head [data-a="lock"]').click();`);
  await keys("4711✔");
  await p.waitForTimeout(150);
  check("Offline ohne Schlüssel: ehrlicher Hinweis, bleibt zu", await sr(`return !!h.querySelector('.ppad');`) && await p.evaluate(() => toasts.some((t) => t.includes("kennt das Gerät noch nicht"))));
  await p.evaluate(() => setOnline(true));
  await p.evaluate((po) => { fake.data.pin_off = po; cb && cb(JSON.parse(JSON.stringify(fake.data))); }, { salt, iter: 100000, hash });
  await p.waitForTimeout(60);
  await p.evaluate(() => setOnline(false));
  await keys("0000✔");
  await p.waitForTimeout(400);
  check("Offline: falsche PIN bleibt zu", await sr(`return !!h.querySelector('.ppad');`) && await p.evaluate(() => toasts.at(-1) === "❌ Falsche PIN"));
  await keys("4711✔");
  await p.waitForTimeout(400);
  check("Offline: richtige PIN entsperrt", await sr(`return !!h.querySelector('.big') && !h.querySelector('.ppad');`), await p.evaluate(() => toasts.slice(-3).join(" | ")));
  await p.evaluate(() => setOnline(true));
  await p.waitForTimeout(100);
}
await sr(`h.querySelector('[data-a="tab"][data-v="set"]').click();`);
await sr(`h.querySelector('[data-a="setgrp"][data-v="App & Info"]').click(); h.querySelector('[data-a="sheet"][data-v="pin"]').click();`);
check("Schalter „Ganze Karte sperren“ in Schutz", await sr(`return !!h.querySelector('[data-a="setlockall"]')?.checked;`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._send({ type: "settings", settings: { lock_all: false } }); c._view = "home"; c._sheet = null; c._force = true; c._render(); });
await new Promise((r) => setTimeout(r, 80));

// 💱 Währung (beta.17)
await sr(`h.querySelector('[data-a="tab"][data-v="set"]').click();`);
await sr(`h.querySelector('[data-a="setgrp"][data-v="Rechnen"]')?.click(); h.querySelector('[data-a="sheet"][data-v="rechnen"]').click();`);
check("Währung: Auswahl in Rechnen & Warnung, Euro vorgewählt", await sr(`const x = h.querySelector('select[data-a="setcur"]'); return !!x && x.value === "EUR" && x.options.length >= 4;`));
await sr(`const x = h.querySelector('select[data-a="setcur"]'); x.value = "CHF"; x.dispatchEvent(new Event('change'));`);
await new Promise((r) => setTimeout(r, 80));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._sheet = null; c._force = true; c._render(); });
check("Währung CHF: große Zahl als CHF geschrieben, kein €", await sr(`const t = h.querySelector('.big').textContent; return /CHF/.test(t) && !/€/.test(t) && !/€/.test(h.querySelector('.tiles').textContent);`), await sr(`return h.querySelector('.big').textContent;`));
check("Währung CHF: Eingabefeld zeigt CHF", await sr(`return /CHF/.test(h.querySelector('form.add .amount').placeholder);`));
await shot("12-waehrung-chf.png");
await p.evaluate(() => { const c = document.querySelector('#c1'); c._send({ type: "settings", settings: { currency: "EUR" } }); c._force = true; c._render(); });
await new Promise((r) => setTimeout(r, 80));
check("Währung zurück auf €", await sr(`return /€/.test(h.querySelector('.big').textContent);`));

// ⚙️ beta.18: Zahnrad vor „Einstellungen“, in ⚙️ kein Rechner/Auge, Anleitung mit Buch-Symbol
await sr(`h.querySelector('[data-a="tab"][data-v="set"]').click();`);
check("Einstellungen: Zahnrad vor der Überschrift, kein Rechner/Auge", await sr(`return h.querySelector('.sethead ha-icon')?.getAttribute('icon') === 'mdi:cog-outline' && !h.querySelector('[data-a="calc"]') && !h.querySelector('[data-a="hide"]') && !!h.querySelector('[data-a="lock"]');`));
await shot("14-einstellungen-zahnrad.png");
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._sheet = null; c._force = true; c._render(); });
check("Übersicht: Rechner und Auge wieder da, Anleitung mit Buch-Symbol", await sr(`return !!h.querySelector('[data-a="calc"]') && !!h.querySelector('[data-a="hide"]') && h.querySelector('.foot ha-icon')?.getAttribute('icon') === 'mdi:book-open-page-variant-outline';`));

// ⓘ beta.19: Erklärungen zugeklappt, ⓘ am Schalter bzw. an der Überschrift klappt auf (wie Einkaufsliste)
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "set"; c._sheet = "rechnen"; c._force = true; c._render(); });
check("ⓘ: Währungs-Erklärung ist zu, ⓘ sitzt am Schalter", await sr(`const hi = h.querySelector('p.fhint'); const b = h.querySelector('.switch .finfo'); return !!hi && hi.hidden && !!b && b.getAttribute('aria-expanded') === 'false';`));
await sr(`h.querySelector('.switch .finfo').click();`);
check("ⓘ: antippen klappt auf", await sr(`return !h.querySelector('p.fhint').hidden && h.querySelector('.switch .finfo').getAttribute('aria-expanded') === 'true';`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._force = true; c._render(); });
check("ⓘ: bleibt nach neuem Zeichnen offen", await sr(`return !h.querySelector('p.fhint').hidden;`));
await shot("15-info-knopf.png");
await p.evaluate(() => { const c = document.querySelector('#c1'); c._sheet = "view"; c._force = true; c._render(); });
check("ⓘ: Seiten ohne Schalter davor haben das ⓘ an der Überschrift", await sr(`return !!h.querySelector('.pagehost .sechead .finfo') && h.querySelector('p.fhint').hidden;`));
await sr(`h.querySelector('.sechead .finfo').click();`);
check("ⓘ: Überschrift-ⓘ klappt auf", await sr(`return !h.querySelector('p.fhint').hidden;`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._sheet = null; c._force = true; c._render(); });

// 📊 Statistik-Reiter (1.0.1-beta.6): Durchschnitt, bester/schlechtester Monat, Vergleich, Jahressumme, Fixkosten-Anteil, Balken
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._sheet = null; c._force = true; c._render(); });
await sr(`h.querySelector('[data-a="tab"][data-v="stat"]').click();`);
// 📊 1.0.7-beta.7: Reiter-Pillen oben wie die Statistik der Einkaufsliste (Konto · Monate · Ausgaben), Konto zuerst
check("Statistik: Reiter-Pillen Konto · Monate · Ausgaben, Konto aktiv", await sr(`const t = [...h.querySelectorAll('.stattabs .tab')]; return t.map((x) => x.dataset.v).join() === "konto,monate,ausgaben" && t[0].classList.contains("active") && /Dein Konto im/.test(h.querySelector('.sec').textContent) && !/Dein Monat im Schnitt|Teurer geworden/.test(h.querySelector('ha-card').textContent);`));
await sr(`h.querySelector('.stattabs [data-v="ausgaben"]').click();`);
check("Statistik: Reiter Ausgaben zeigt Wofür + Teurer, sonst nichts", await sr(`const t = h.querySelector('ha-card').textContent; return h.querySelector('.stattabs [data-v="ausgaben"]').classList.contains("active") && /Wofür ging das Geld/.test(t) && /Teurer geworden/.test(t) && !/Dein Konto im|Dein Monat im Schnitt/.test(t);`));
await sr(`h.querySelector('.stattabs [data-v="monate"]').click();`);
check("Statistik: Reiter da und alle Teile sichtbar", await sr(`const t = h.querySelector('ha-card').textContent; return /Dein Monat im Schnitt/.test(t) && /Am meisten übrig/.test(t) && /im Vergleich/.test(t) && /bisher/.test(t) && /Fixkosten-Anteil/.test(t) && /Ausgegeben/.test(t) && h.querySelectorAll('.sec .finfo').length >= 5 && !/Karte|Verfügbar am Ende/.test(h.querySelector('.pagehost, ha-card').querySelector('table')?.textContent || '') && h.querySelectorAll('.hist .m').length >= 2;`), await sr(`return h.querySelector('ha-card').textContent.slice(0, 300);`));
check("Statistik: Vergleich mit Pfeil", await sr(`return !!h.querySelector('.trend');`));
await shot("16-statistik.png");
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._force = true; c._render(); });

// 🔢 „Was ist neu“ nach Version sortiert (1.0.2-beta.1): höchste oben, offizielle Version vor ihren Betas
check("Versionen: offiziell vor Beta, höchste zuerst", await p.evaluate(() => { const C = customElements.get("fixkosten-card"); return ["1.0.1-beta.6", "1.0.0", "1.0.2-beta.1", "1.0.1", "0.1.0-beta.23", "1.0.1-beta.10"].sort(C.verCmp).join() === "1.0.2-beta.1,1.0.1,1.0.1-beta.10,1.0.1-beta.6,1.0.0,0.1.0-beta.23"; }));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "guide"; c._force = true; c._render(); });
// offizielle Version: kein Kasten, nur „Die letzten Neuerungen bis Version …“ (max. 15), die neue Version zuerst
  if (!isBeta) check("Was ist neu: offiziell ohne Beta-Kasten, max. 15, neueste Version oben", await sr(`const e = h.querySelector('.elg'); const n = e?.querySelectorAll('ul > li').length || 0; return !e.querySelector('.betabox') && e.textContent.includes('bis Version ${fkVer}') && n > 0 && n <= 15;`));
  else check(`Was ist neu: Beta-Kasten für ${fkVer}, darunter max. 15`, await sr(`const e = h.querySelector('.elg'); const d = [...(e?.querySelectorAll('details.elg-sec') || [])].find((x) => /Was ist neu/.test(x.querySelector('summary')?.textContent || '')); const body = d?.querySelector(':scope > div'); const box = body?.querySelector(':scope > .betabox'); const b = [...(box?.querySelectorAll('li > b') || [])].map((x) => x.textContent); const rest = body?.querySelectorAll(':scope > ul > li').length; return b.length >= 1 && b[0] === "${fkVer}" && (box?.textContent || '').includes('Du bist in der Beta ${fkVer}') && /Die letzten Neuerungen bis Version/.test(body?.textContent || '') && rest > 0 && rest <= 15;`), await sr(`const e = h.querySelector('.elg'); const d = [...(e?.querySelectorAll('details.elg-sec') || [])].find((x) => /Was ist neu/.test(x.querySelector('summary')?.textContent || '')); const body = d?.querySelector(':scope > div'); const box = body?.querySelector(':scope > .betabox'); return JSON.stringify({ version: "${fkVer}", foundSection: !!d, bodyFound: !!body, boxText: box?.textContent || null, betaVersions: [...(box?.querySelectorAll('li > b') || [])].map((x) => x.textContent), officialHeading: body?.querySelector(':scope > p')?.textContent || null, officialItems: body?.querySelectorAll(':scope > ul > li').length ?? null });`));
await p.evaluate(() => { const c = document.querySelector('#c1'); const d = c.shadowRoot.querySelector('details.elg-sec'); if (d) d.open = true; });
await shot("19-was-ist-neu.png");
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._force = true; c._render(); });

// 💚 Offene Stände „Ich bekomme“ (1.0.2-beta.2): grün, eigene Summe, Verfügbar bleibt gleich
const availBefore = await p.evaluate(() => document.querySelector('#c1')._data.summary.available);
await p.evaluate(() => { const c = document.querySelector('#c1'); c._server.staende.push({ id: "s2", name: "Rückerstattung", amount: 25, note: "", dir: "get", updated: Date.now() }); c._openSec.add("staende"); c._view = "home"; c._force = true; c._render(); });
check("Ich bekomme: grüner Stand mit +25, Schuld bleibt rot", await sr(`const it = [...h.querySelectorAll('.item')].filter((x) => /Rückerstattung|Kumpel Tim/.test(x.textContent)); return it.length === 2 && it.some((x) => /Kumpel Tim/.test(x.textContent) && /ich muss zahlen/.test(x.textContent)) && it.some((x) => /Rückerstattung/.test(x.textContent) && /ich bekomme/.test(x.textContent) && !!x.querySelector('.amt .pos'));`));
check("Ich bekomme: Verfügbar unverändert, eigene Summe", await p.evaluate((a) => { const s = document.querySelector('#c1')._data.summary; return s.available === a && s.claims === 25 && s.debts === 40; }, availBefore));
check("Übersicht: Stand mit Datum", await sr(`return [...h.querySelectorAll('.item')].some((x) => /Rückerstattung/.test(x.textContent) && !!x.querySelector('.tag[title="eingetragen am"]'));`));
await shot("18-stand-ich-bekomme.png");
check("Schalter an: rot ab, grün dazu", await p.evaluate((a) => { const c = document.querySelector('#c1'); c._server.settings.debts_subtract = true; const v = c._data.summary.available; c._server.settings.debts_subtract = false; return Math.abs(v - (a - 40 + 25)) < 0.001; }, availBefore));
check("Übersicht: Stände nach Datum, neuestes oben (wie Ausgaben)", await p.evaluate(() => { const c = document.querySelector('#c1'); const r = c._server.staende.find((x) => x.name === "Rückerstattung"), k = c._server.staende.find((x) => x.name === "Kumpel Tim"); const old = [r.updated, k.updated]; r.updated = Date.now() - 86400000 * 3; k.updated = Date.now(); c._view = "home"; c._force = true; c._render(); const n = [...c.shadowRoot.querySelectorAll('.item b')].map((b) => b.textContent).filter((t) => /Rückerstattung|Kumpel Tim/.test(t)); [r.updated, k.updated] = old; return n.join() === "Kumpel Tim,Rückerstattung"; }));
check("Stände: Eingabe wie bei Ausgaben, kein 🧾 bei „ich muss zahlen“", await sr(`return !!h.querySelector('form[data-a="standadd"] input[name="name"]') && h.querySelectorAll('[data-a="sdir"]').length === 2 && !/🧾 ich muss zahlen/.test(h.textContent) && /ich muss zahlen/.test(h.textContent);`));
await shot("21-stand-eintragen.png");
check("Stände: „Ich bekomme“ eintragen schickt stand_save mit dir get", await p.evaluate(async () => { const c = document.querySelector('#c1'), h = c.shadowRoot; h.querySelector('[data-a="sdir"][data-v="get"]').click(); await new Promise((r) => setTimeout(r, 50)); const f = h.querySelector('form[data-a="standadd"]'); f.querySelector('[name="name"]').value = "Oma"; f.querySelector('[name="amount"]').value = "12,50"; f.requestSubmit(); await new Promise((r) => setTimeout(r, 150)); c._standDir = "pay"; const o = fake.applied.find((y) => y.type === "stand_save" && y.item?.name === "Oma"); return !!o && o.item.dir === "get" && o.item.amount === 12.5; }));
check("Stände: zugeklappt ist auch die Eingabe weg", await p.evaluate(() => { const c = document.querySelector('#c1'); c._openSec.delete("staende"); c._force = true; c._render(); const ok = !c.shadowRoot.querySelector('form[data-a="standadd"]'); c._openSec.add("staende"); c._force = true; c._render(); return ok; }));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "edit"; c._force = true; c._render(); });
check("Bearbeiten: keine offenen Stände mehr (stehen in der Übersicht)", await sr(`return !h.querySelector('[data-k="stand"]') && !/Offene Stände/.test(h.querySelector('ha-card').textContent);`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._server.staende = c._server.staende.filter((x) => x.id !== "s2"); c._view = "home"; c._force = true; c._render(); });

// 🧾 Offene Stände aufgeräumt (1.0.2-beta.3): zuklappbar, Summen oben, Datum zuerst, kein Herz, Antippen = Bearbeiten darunter
await p.evaluate(() => { const c = document.querySelector('#c1'); c._server.staende.push({ id: "s3", name: "Oma", amount: 15, note: "Geburtstag", dir: "get", updated: Date.now() }); c._openSec.delete("staende"); c._open = null; c._view = "home"; c._force = true; c._render(); });
check("Stände: beim Öffnen zu, Summen rot+grün in der Überschrift", await sr(`const g = [...h.querySelectorAll('.ghead.click')].find((x) => /Offene Stände/.test(x.textContent)); return !!g && !!g.querySelector('.neg') && !!g.querySelector('.pos') && ![...h.querySelectorAll('.item b')].some((b) => b.textContent === "Oma");`));
await sr(`[...h.querySelectorAll('.ghead.click')].find((x) => /Offene Stände/.test(x.textContent)).click();`);
check("Stände: aufgeklappt, Reihenfolge Datum → bekomme/zahle → Notiz, kein 💚", await sr(`const it = [...h.querySelectorAll('.item')].find((x) => /Oma/.test(x.textContent)); const t = [...it.querySelectorAll('.meta .tag')].map((x) => x.textContent); return t.length === 3 && it.querySelector('.meta .tag').title === "eingetragen am" && t[1] === "ich bekomme" && t[2] === "Geburtstag" && !h.innerHTML.includes("💚");`));
await sr(`[...h.querySelectorAll('.item')].find((x) => /Oma/.test(x.textContent)).querySelector('.n').click();`);
check("Stände: Antippen klappt Bearbeiten darunter auf", await sr(`const f = h.querySelector('form.edit[data-k="stand"]'); const prev = f?.previousElementSibling; return !!f && /Oma/.test(prev?.textContent || "") && f.dir.value === "get" && f.note.value === "Geburtstag" && !/💚/.test(f.innerHTML);`));
await shot("20-stand-bearbeiten.png");
await sr(`const f = h.querySelector('form.edit[data-k="stand"]'); f.amount.value = "20"; f.dir.value = "pay"; f.requestSubmit();`);
await p.waitForTimeout(200);
check("Stände: stand_save geschickt, Formular zu", await p.evaluate(() => { const c = document.querySelector('#c1'); const o = fake.applied.find((y) => y.type === "stand_save" && y.item?.id === "s3"); return !!o && o.item.amount === 20 && o.item.dir === "pay" && o.item.note === "Geburtstag" && !c.shadowRoot.querySelector('form.edit[data-k="stand"]'); }));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._server.staende = c._server.staende.filter((x) => x.id !== "s3"); c._queue = []; c._openSec.delete("staende"); c._view = "home"; c._force = true; c._render(); });

// 👤 Name bei Ausgaben nur mit Schalter (1.0.2-beta.2)
await p.evaluate(() => { const c = document.querySelector('#c1'); c._server.bookings[0].by = "Testperson"; c._server.settings.show_by = false; c._view = "home"; c._force = true; c._render(); });
check("Ausgaben: Name standardmäßig aus", await sr(`return ![...h.querySelectorAll('.item .tag')].some((t) => t.textContent === "Testperson");`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._server.settings.show_by = true; c._force = true; c._render(); });
check("Ausgaben: Name mit Schalter an", await sr(`return [...h.querySelectorAll('.item .tag')].some((t) => t.textContent === "Testperson");`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._server.settings.show_by = false; c._view = "set"; c._sheet = "view"; c._force = true; c._render(); });
check("Ansicht: Schalter „wer eingetragen hat“ da", await sr(`return !!h.querySelector('[data-a="setshowby"]');`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._sheet = null; c._force = true; c._render(); });

// 📈🎯📎 1.0.7-beta.2: Preis-Verlauf, Budget je Schnellknopf, Beleg-Foto
await p.evaluate(() => {
  const c = document.querySelector('#c1'), sv = fake.data, mk = sv.month; // wie Home Assistant: Stand ändern und neu schicken
  sv.posten.find((x) => x.id === "p3").prices = [{ ts: Date.now() - 60 * 864e5, old: 10.99, new: 12.99 }];
  sv.posten.find((x) => x.id === "p5").beleg = { ts: Date.now(), size: 1234, type: "jpeg" };
  sv.settings.quick_budgets = { "bäckerei": 40 };
  sv.bookings = sv.bookings.filter((b) => b.name !== "Bäckerei");
  sv.bookings.push({ id: "bb1", name: "Bäckerei", amount: 31, ts: Date.now() - 7200000, month: mk, cleared: true });
  cb(JSON.parse(JSON.stringify(sv)));
  c._view = "home"; c._openSec.add("g:g01"); c._openSec.add("g:g15"); c._force = true; c._render();
});
check("Preis: „📈 +2,00 € seit …“ am Posten", await sr(`return [...h.querySelectorAll('.tag.up')].some((t) => /\\+2,00\\s€ seit/.test(t.textContent));`), await sr(`return [...h.querySelectorAll('.tag')].map((t) => t.textContent).join("|");`));
check("Budget: Knopf zeigt „noch 9,00 €“ mit Balken", await sr(`const b = [...h.querySelectorAll('.quick .chip.bud')].find((x) => /Bäckerei/.test(x.textContent)); return !!b && /noch 9,00/.test(b.textContent) && b.style.getPropertyValue('--bw') === "78%";`), await sr(`return [...h.querySelectorAll('.quick .chip')].map((x) => x.outerHTML).join("|") + JSON.stringify(h.host._data.settings.quick_budgets) + h.host._data.month + JSON.stringify(h.host._data.bookings);`));
check("Beleg: „📎 Beleg“ am Posten", await sr(`return [...h.querySelectorAll('.tag[data-a="beleg"]')].length === 1;`));
await shot("20-preis-budget-beleg.png");
await sr(`h.querySelector('.tag[data-a="beleg"]').click();`);
await p.waitForFunction(() => !!document.querySelector('#c1').shadowRoot.querySelector('.belegview img'), null, { timeout: 3000 }).catch(() => {});
check("Beleg: Foto groß ansehen", await sr(`return !!h.querySelector('.belegview img') && /Handyvertrag/.test(h.querySelector('.belegview').textContent);`));
await shot("21-beleg-ansehen.png");
await sr(`h.querySelector('.belegview .btn[data-a="belegclose"]').click();`);
check("Beleg: Schließen", await sr(`return !h.querySelector('.belegview');`));
// Budget drüber: rot + Hinweis
await sr(`const f = h.querySelector('form.add'); f.querySelector('[name=name]').value = "Bäckerei"; f.querySelector('[name=amount]').value = "12"; f.requestSubmit();`);
await new Promise((r) => setTimeout(r, 120));
check("Budget: drüber = rot „3,00 € drüber“", await sr(`const b = [...h.querySelectorAll('.quick .chip.bud')].find((x) => /Bäckerei/.test(x.textContent)); return b?.classList.contains("over") && /3,00\\s€ drüber/.test(b.textContent);`), await sr(`return [...h.querySelectorAll('.quick .chip')].map((x) => x.textContent).join("|");`));
// Statistik
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "stat"; c._statTab = "ausgaben"; c._force = true; c._render(); });
check("Statistik: „Teurer geworden“ mit Streaming und Jahres-Mehrkosten", await sr(`const t = h.querySelector('ha-card').textContent; return /Teurer geworden/.test(t) && /Streaming/.test(t) && /24,00\\s€ im Jahr/.test(t);`));
await p.evaluate(() => { const s = document.querySelector('#c1').shadowRoot; [...s.querySelectorAll('.sechead')].find((x) => /Teurer/.test(x.textContent))?.scrollIntoView(); });
await shot("22-statistik-teurer.png");
// Bearbeiten: Preis-Verlauf + Beleg-Knöpfe im Formular
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "edit"; c._open = { kind: "posten", id: "p5" }; c._force = true; c._render(); });
check("Formular: Beleg ansehen/ersetzen/entfernen", await sr(`const f = h.querySelector('form.edit'); return !!f.querySelector('[data-a="beleg"]') && !!f.querySelector('input[type=file][data-a="belegfile"]') && !!f.querySelector('[data-a="belegdel"]');`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._open = { kind: "posten", id: "p3" }; c._force = true; c._render(); });
check("Formular: Preis-Verlauf 10,99 → 12,99", await sr(`const t = h.querySelector('form.edit .pricelist')?.textContent || ""; return /10,99.*12,99/.test(t);`));
// Foto hochladen (wird verkleinert und als JPEG geschickt)
await p.evaluate(async () => {
  const c = document.querySelector('#c1'); c._open = { kind: "posten", id: "p3" }; c._force = true; c._render();
  const cv = document.createElement("canvas"); cv.width = 3000; cv.height = 2000; const g = cv.getContext("2d"); g.fillStyle = "#c00"; g.fillRect(0, 0, 3000, 2000);
  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  const inp = c.shadowRoot.querySelector('input[type=file][data-a="belegfile"]'), dt = new DataTransfer(); dt.items.add(new File([blob], "rechnung.png", { type: "image/png" }));
  inp.files = dt.files; inp.dispatchEvent(new Event("change"));
});
await p.waitForFunction(() => (window.fake.msgs || []).some((m) => m.type === "fixkosten/beleg_set"), null, { timeout: 4000 }).catch(() => {});
check("Foto hochladen: verkleinert (max. 1600 px) als JPEG geschickt", await p.evaluate(async () => {
  const m = window.fake.msgs.find((x) => x.type === "fixkosten/beleg_set"); if (!m || m.posten !== "p3" || !/^data:image\/jpeg;base64,/.test(m.data)) return false;
  const i = new Image(); i.src = m.data; await i.decode(); return i.width === 1600 && i.height === 1067;
}));
await new Promise((r) => setTimeout(r, 100));
await shot("23-formular-beleg.png");
// 📄 PDF anhängen: kommt unverändert als data:application/pdf an, zu groß = Hinweis statt Senden
await p.evaluate(async () => {
  const c = document.querySelector('#c1'); fake.msgs = []; c._open = { kind: "posten", id: "p6" }; c._force = true; c._render();
  const inp = c.shadowRoot.querySelector('input[type=file][data-a="belegfile"]'), dt = new DataTransfer();
  dt.items.add(new File(["%PDF-1.4\n%%EOF"], "vertrag.pdf", { type: "application/pdf" })); inp.files = dt.files; inp.dispatchEvent(new Event("change"));
});
await p.waitForFunction(() => (window.fake.msgs || []).some((m) => m.type === "fixkosten/beleg_set"), null, { timeout: 4000 }).catch(() => {});
check("PDF anhängen: unverändert als PDF geschickt", await p.evaluate(() => { const m = fake.msgs.find((x) => x.type === "fixkosten/beleg_set"); return !!m && m.posten === "p6" && atob(m.data.split(",")[1]) === "%PDF-1.4\n%%EOF" && m.data.startsWith("data:application/pdf;base64,"); }));
await new Promise((r) => setTimeout(r, 100));
check("PDF: Formular zeigt „📄 PDF“ mit Größe", await sr(`return /PDF,\\s\\d+\\s?KB/.test(h.querySelector('form.edit').textContent);`), await sr(`return h.querySelector('form.edit .belegbox')?.parentElement.textContent;`));
await p.evaluate(async () => {
  const c = document.querySelector('#c1'); fake.msgs = []; c._force = true; c._render();
  const inp = c.shadowRoot.querySelector('input[type=file][data-a="belegfile"]'), dt = new DataTransfer();
  dt.items.add(new File([new Uint8Array(3_000_000)], "riesig.pdf", { type: "application/pdf" })); inp.files = dt.files; inp.dispatchEvent(new Event("change"));
});
await new Promise((r) => setTimeout(r, 150));
check("PDF zu groß: nicht geschickt, Hinweis", await p.evaluate(() => !fake.msgs.some((x) => x.type === "fixkosten/beleg_set")) && await p.evaluate(() => /zu groß/.test(toasts.at(-1) || "")));
await p.evaluate(() => { const c = document.querySelector('#c1'); c._open = null; c._view = "home"; c._openSec.add("g:g15"); c._force = true; c._render(); });
check("PDF: „📄 Beleg“ am Posten", await sr(`return [...h.querySelectorAll('.tag[data-a="beleg"]')].some((t) => /Beleg/.test(t.textContent) && t.title === "Beleg-PDF ansehen");`));
await sr(`[...h.querySelectorAll('.tag[data-a="beleg"]')].find((t) => t.title === "Beleg-PDF ansehen").click();`);
await p.waitForFunction(() => !!document.querySelector('#c1').shadowRoot.querySelector('.belegview a.btn'), null, { timeout: 3000 }).catch(() => {});
check("PDF ansehen: Vorschau + „PDF öffnen“ (Blob-Adresse)", await sr(`const a = h.querySelector('.belegview a.btn'); return !!a && a.href.startsWith("blob:") && /\\.pdf$/.test(a.getAttribute("download")) && !!h.querySelector('.belegview iframe.bvpdf');`));
await new Promise((r) => setTimeout(r, 400));
await shot("25-pdf-ansehen.png");
await sr(`h.querySelector('.belegview .btn[data-a="belegclose"]').click();`);
// 💶 Ohne Budget: Knopf zeigt, was diesen Monat schon ausgegeben wurde (bei 0 nichts)
await p.evaluate(() => { fake.data.bookings.push({ id: "nb1", name: "Netto, Lidl & Co.", amount: 31, ts: Date.now() - 3600000, month: fake.data.month, cleared: true }); cb(JSON.parse(JSON.stringify(fake.data))); });
await new Promise((r) => setTimeout(r, 60));
check("Ohne Budget: „31,00 € diesen Monat“, ohne Balken", await sr(`const b = [...h.querySelectorAll('.quick .chip')].find((x) => /Netto/.test(x.textContent)); return b?.classList.contains("spent") && /^31,00\\s€ diesen Monat$/.test(b.querySelector('small').textContent) && !b.querySelector('.bbar');`), await sr(`return [...h.querySelectorAll('.quick .chip')].map((x) => x.textContent).join("|");`));
check("Ohne Budget und 0 €: nur der Name", await sr(`const b = [...h.querySelectorAll('.quick .chip')].find((x) => /PayPal/.test(x.textContent)); return !!b && b.textContent.trim() === "PayPal" && !b.classList.contains("spent");`));
// 🏃 Zu langer kleiner Text = Lauftext, Knopf wird nicht breiter
const wPay = await sr(`return [...h.querySelectorAll('.quick .chip')].find((x) => /PayPal/.test(x.textContent)).offsetWidth;`);
await p.evaluate(() => { fake.data.settings.quick_budgets = { paypal: 99999 }; cb(JSON.parse(JSON.stringify(fake.data))); });
await new Promise((r) => setTimeout(r, 60));
check("Lauftext: „noch 99.999,00 €“ läuft, Knopf bleibt gleich breit", await sr(`const b = [...h.querySelectorAll('.quick .chip')].find((x) => /PayPal/.test(x.textContent)); return b.querySelector('small').classList.contains("run") && Math.abs(b.offsetWidth - ${wPay}) <= 2;`), await sr(`const b = [...h.querySelectorAll('.quick .chip')].find((x) => /PayPal/.test(x.textContent)); return b.outerHTML + " " + b.offsetWidth;`) + " vorher " + wPay);
// (Schriftbreite hängt vom Rechner ab – darum: läuft genau dann, wenn der Text nicht passt)
// 📱 1.0.7-beta.4: unsichtbar gezeichnet (Handy-App) → nach dem Sichtbarwerden misst die Karte nach
await p.evaluate(() => { const c = document.querySelector('#c1'); c.style.display = "none"; c._force = true; c._render(); });
await p.waitForTimeout(60);
const hiddenRun = await sr(`return [...h.querySelectorAll('.quick .chip small')].some((x) => x.classList.contains("run"));`);
await p.evaluate(() => { document.querySelector('#c1').style.display = ""; });
await p.waitForTimeout(150);
check("Lauftext: unsichtbar gezeichnet, danach sichtbar = läuft trotzdem", !hiddenRun && await sr(`const b = [...h.querySelectorAll('.quick .chip')].find((x) => /PayPal/.test(x.textContent)); return b.querySelector('small').classList.contains("run");`));
check("Lauftext: nur was nicht passt, läuft", await sr(`const sm = [...h.querySelectorAll('.quick .chip small')]; return sm.length > 0 && sm.every((x) => { const sp = x.firstElementChild, fits = x.classList.contains("run") ? sp.scrollWidth > x.clientWidth + 1 : sp.scrollWidth <= x.clientWidth + 1; return fits; });`));
await shot("26-schnellknoepfe-ohne-budget.png");
await p.evaluate(() => { fake.data.settings.quick_budgets = { "bäckerei": 40 }; cb(JSON.parse(JSON.stringify(fake.data))); });
await p.evaluate(() => { fake.data.bookings = fake.data.bookings.filter((b) => b.id !== "nb1"); delete fake.data.posten.find((x) => x.id === "p6").beleg; cb(JSON.parse(JSON.stringify(fake.data))); });
// Schnellknopf-Einstellung: Budget-Feld
await p.evaluate(() => { const c = document.querySelector('#c1'); c._open = null; c._view = "set"; c._sheet = "quick"; c._qSel = "Bäckerei"; c._force = true; c._render(); });
check("Schnellknopf: Budget-Feld mit 40", await sr(`const i = h.querySelector('input[data-a="qbudget"]'); return !!i && i.value === "40";`));
await shot("24-schnellknopf-budget.png");
await p.evaluate(() => { const c = document.querySelector('#c1'), sv = fake.data; delete sv.posten.find((x) => x.id === "p3").prices; delete sv.posten.find((x) => x.id === "p3").beleg; delete sv.posten.find((x) => x.id === "p5").beleg; sv.settings.quick_budgets = {}; sv.bookings = sv.bookings.filter((b) => b.name !== "Bäckerei"); cb(JSON.parse(JSON.stringify(sv))); c._view = "home"; c._sheet = null; c._qSel = null; c._force = true; c._render(); });

// 🌍 Englisch (beta.17): language: en → Wörterbuch laden, alles übersetzen, eigene Namen bleiben
await p.evaluate(() => { const c = document.querySelector('#c1'); c.setConfig({ title: "Fixkosten", language: "en" }); });
await p.waitForFunction(() => /Available/.test(document.querySelector('#c1').shadowRoot.querySelector('.hero .lbl')?.textContent || ""), null, { timeout: 4000 }).catch(() => {});
check("Englisch: „Available“, Reiter Overview/Statistics/Edit", await sr(`return /^Available/.test(h.querySelector('.hero .lbl').textContent) && [...h.querySelectorAll('.tab')].map((x) => x.textContent.trim()).join("|") === "Overview|Statistics|Edit";`), await sr(`return h.querySelector('.hero .lbl').textContent;`));
check("Englisch: eigene Namen bleiben deutsch (Schnellknopf „Bäckerei“)", await sr(`return [...h.querySelectorAll('.quick .chip')].some((x) => x.textContent.trim() === "Bäckerei");`));
check("Englisch: Euro englisch geschrieben (€ vorn)", await sr(`return /^-?€/.test(h.querySelector('.big').textContent.trim());`), await sr(`return h.querySelector('.big').textContent;`));
await shot("13-englisch.png");
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "stat"; c._statTab = "monate"; c._sheet = null; c._force = true; c._render(); });
await new Promise((r) => setTimeout(r, 80));
check("Englisch: Statistik übersetzt", await sr(`const t = h.querySelector('ha-card').textContent; return /Your average month/.test(t) && /compared/.test(t) && /so far/.test(t) && /Taken in/.test(t) && !/Durchschnitt|Vergleich|bisher|Einkommens|übrig|Übrig|ausgegeben|Eingenommen/.test(t);`), await sr(`return h.querySelector('ha-card').textContent.replace(/\s+/g, " ").slice(0, 900);`));
await shot("17-statistik-englisch.png");
await sr(`h.querySelector('[data-a="tab"][data-v="set"]').click();`);
check("Englisch: Einstellungen übersetzt", await sr(`const t = h.querySelector('ha-card').textContent; return /Calculation/.test(t) && /Health/.test(t) && !/Gesundheit|Rechnen/.test(t);`));
await p.evaluate(() => { const c = document.querySelector('#c1'); c.setConfig({ title: "Fixkosten" }); c._view = "home"; c._sheet = null; c._force = true; c._render(); });
await new Promise((r) => setTimeout(r, 80));
check("Zurück auf Deutsch", await sr(`return /^Verfügbar/.test(h.querySelector('.hero .lbl').textContent);`));

// 📱 Offline-App: Anmeldeseite lädt ohne Fehler
const a = await b.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: shots ? 2 : 1 });
a.on("pageerror", (e) => errs.push("app: " + String(e)));
await a.goto(`http://localhost:${port}/fixkosten/app/`);
await a.waitForSelector("#loginBtn");
check("App: Anmeldeseite da", await a.evaluate(() => document.querySelector("h1")?.textContent === "Fixkosten"));
check("App: Icon lädt", await a.evaluate(() => { const i = document.querySelector(".login img"); return i && i.complete && i.naturalWidth === 192; }));
if (shots) await a.screenshot({ path: path.join(shots, "6-app-anmeldung.png") });

// 🔄 Hintergrund-Helfer (sw.js): schickt den Postausgang ohne offene App nach – hier mit nachgebautem Home Assistant (WebSocket)
{
  const w = await b.newPage();
  w.on("pageerror", (e) => errs.push("sw: " + String(e)));
  await w.goto(`http://localhost:${port}/fixkosten/app/manifest.webmanifest`);
  await w.setContent("<!doctype html><title>sw</title>");
  await w.evaluate(() => {
    window.sent = [];
    window.WebSocket = class { // 🏠 nachgebautes Home Assistant
      constructor() { setTimeout(() => this.onmessage({ data: JSON.stringify({ type: "auth_required" }) }), 5); }
      send(t) {
        const m = JSON.parse(t);
        if (m.type === "auth") { setTimeout(() => this.onmessage({ data: JSON.stringify({ type: "auth_ok" }) }), 5); return; }
        sent.push(m);
        const results = m.ops.map((o) => ({ op_id: o.op_id, ok: o.op_id !== "o3", ...(o.op_id === "o3" ? { error: "gibt es nicht mehr" } : {}) }));
        setTimeout(() => this.onmessage({ data: JSON.stringify({ id: m.id, type: "result", success: true, result: { results } }) }), 5);
      }
      close() {}
    };
  });
  await w.addScriptTag({ content: fs.readFileSync(path.join(app, "sw.js"), "utf8").replaceAll("__FK_VERSION__", "test") });
  const r = await w.evaluate(async () => {
    await kvSet("auth", { access: "x", refresh: "r", expires: Date.now() + 600000, client_id: "c" });
    await kvSet("queues", { fixkosten_queue: { book: "", ops: [{ op_id: "o1", type: "paid", id: "p1" }, { op_id: "o2", type: "paid", id: "p2" }] }, fixkosten_queue_partnerin: { book: "Partnerin", ops: [{ op_id: "o3", type: "paid", id: "x" }] } });
    await flushQueue(true);
    return { sent, queues: await kvGet("queues"), flushed: await kvGet("flushed") };
  });
  check("Hintergrund: beide Bücher nachgeschickt (mit Buch-Namen)", r.sent.length === 2 && r.sent[0].type === "fixkosten/apply" && !r.sent[0].book && r.sent[1].book === "Partnerin", JSON.stringify(r.sent));
  check("Hintergrund: Postausgang danach leer, 2 angekommen gemerkt (abgelehnte nicht gezählt)", Object.keys(r.queues).length === 0 && r.flushed.n === 2 && r.flushed.ids.join() === "o1,o2,o3", JSON.stringify(r));
  await w.close();
  // 📱 App wieder öffnen (Stand wie eben vom Helfer gemerkt): Angekommenes fliegt aus dem Postausgang im Handy, Meldung „im Hintergrund nachgeschickt“
  await a.evaluate(async () => { await kvSet("flushed", { n: 2, ids: ["o1", "o2", "o3"] }); localStorage.setItem("fkapp_auth", JSON.stringify({ access: "x", refresh: "r", expires: Date.now() + 600000 })); localStorage.setItem("fixkosten_queue", JSON.stringify([{ op_id: "o1", type: "paid", id: "p1" }, { op_id: "o9", type: "paid", id: "p9" }])); });
  await a.reload();
  await a.waitForFunction(() => /im Hintergrund nachgeschickt/.test(document.querySelector("body > .toast")?.textContent || ""), null, { timeout: 4000 }).catch(() => {});
  const ar = await a.evaluate(() => ({ toast: document.querySelector("body > .toast")?.textContent || "", q: JSON.parse(localStorage.getItem("fixkosten_queue") || "[]").map((o) => o.op_id) }));
  check("App: Meldung „2 Änderungen wurden im Hintergrund nachgeschickt“", /2 Änderungen wurden im Hintergrund nachgeschickt/.test(ar.toast), ar.toast);
  check("App: Angekommenes aus dem Postausgang im Handy genommen, Rest wartet", ar.q.join() === "o9", ar.q.join());
  if (shots) { await a.waitForTimeout(400); await a.screenshot({ path: path.join(shots, "6b-app-hintergrund.png") }); }
  await a.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase("fixkosten-app"); });
}

// ⚠️ 1.0.3-beta.2: „Abbuchung fehlt?“ – fester Tag + 5 Tage ohne Haken = orange (nur testbar ab dem 6. des Monats)
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._sheet = null; c._open = null; c._openSec.clear(); c._force = true; c._render(); });
if (new Date().getDate() >= 6) {
  await p.evaluate(() => { const x = fake.data.posten.find((q) => q.id === "p6"); x.day = new Date().getDate() - 5; delete fake.data.paid.p6; for (const q of fake.data.posten) if (q.id !== "p6" && q.day) fake.data.paid[q.id] = { paid: true, ts: Date.now() }; /* nur p6 darf fehlen – sonst je nach Datum noch andere (z. B. am 26.) */ cb(JSON.parse(JSON.stringify(fake.data))); });
  await p.waitForTimeout(80);
  check("Abbuchung fehlt: oranger Hinweis oben, auch wenn die Gruppe zu ist", await sr(`const b = h.querySelector('.latehint'); return !!b && /Abbuchung fehlt\?/.test(b.textContent) && /Autoversicherung/.test(b.textContent) && !!h.querySelector('[data-v="g:g15"] .latecnt');`), await sr(`return h.querySelector('.latehint')?.textContent || '-';`));
  await sr(`h.querySelector('.latehint').click();`);
  await p.waitForTimeout(80);
  check("Abbuchung fehlt: Antippen klappt die Gruppe auf, Posten orange mit Hinweis", await sr(`const r = h.querySelector('[data-a="paid"][data-id="p6"]')?.closest('.item'); return !!r && r.classList.contains('late') && /Abbuchung fehlt\?/.test(r.querySelector('.tag.late')?.textContent || '') && !h.querySelector('[data-a="paid"][data-id="p5"]').closest('.item').classList.contains('late');`));
  await shot("22-abbuchung-fehlt.png");
  await sr(`h.querySelector('[data-a="paid"][data-id="p6"]').click();`);
  await p.waitForTimeout(150);
  check("Abbuchung fehlt: abhaken = nicht mehr orange", await sr(`return !h.querySelector('.latehint') && !h.querySelector('.item.late');`));
  await sr(`h.querySelector('[data-a="paid"][data-id="p6"]').click();`);
  await p.waitForTimeout(150);
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "set"; c._sheet = "rechnen"; c._force = true; c._render(); });
  check("Abbuchung fehlt: Schalter in ⚙️ → Rechnen & Warnung", await sr(`return !!h.querySelector('input[data-a="setlate"]')?.checked;`));
  await sr(`const i = h.querySelector('input[data-a="setlate"]'); i.checked = false; i.dispatchEvent(new Event("change"));`);
  await p.waitForTimeout(150);
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._sheet = null; c._force = true; c._render(); });
  check("Abbuchung fehlt: ausgeschaltet = kein Hinweis", await sr(`return !h.querySelector('.latehint');`));
  // ↩️ 1.0.4-beta.3: nach „Fixkosten-Haken zurücksetzen“ (reset_day = heute) diesen Monat keine Warnung für Tage bis heute
  await p.evaluate(() => { const n = new Date(); fake.data.settings.late_on = true; fake.data.month = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`; fake.data.reset_day = n.getDate(); cb(JSON.parse(JSON.stringify(fake.data))); });
  await p.waitForTimeout(80);
  check("Nach Zurücksetzen: kein „Abbuchung fehlt?“ und kein roter Rahmen", await sr(`return !h.querySelector('.latehint') && !h.querySelector('.item.late');`), await sr(`return h.querySelector('.latehint')?.textContent || '-';`));
  await p.evaluate(() => { fake.data.reset_day = 0; cb(JSON.parse(JSON.stringify(fake.data))); });
  await p.waitForTimeout(80);
  check("Ohne Zurücksetzen: Hinweis wieder da", await sr(`return /Abbuchung fehlt\?/.test(h.querySelector('.latehint')?.textContent || '');`));
  await p.evaluate(() => { fake.data.settings.late_on = true; const x = fake.data.posten.find((q) => q.id === "p6"); delete x.day; cb(JSON.parse(JSON.stringify(fake.data))); });
  await p.waitForTimeout(80);
}

// ⚠️ 1.0.3-beta.3: Ausgaben, die seit 5 Tagen nicht abgebucht sind – roter Rahmen, Hinweis oben, „seit X Tagen offen“
{
  await p.evaluate(() => { fake.data.bookings.push({ id: "bOld", name: "Tankstelle", amount: 40, ts: Date.now() - 6 * 86400000, month: fake.data.month, cleared: false }); cb(JSON.parse(JSON.stringify(fake.data))); const c = document.querySelector('#c1'); c._view = "home"; c._open = null; c._openSec.clear(); c._force = true; c._render(); });
  await p.waitForTimeout(80);
  check("Ausgabe 6 Tage offen: Hinweis oben mit rotem Rahmen", await sr(`const b = h.querySelector('.latehint'); return !!b && /Ausgabe noch nicht abgebucht\\?/.test(b.textContent) && /Tankstelle \\(seit 6 Tagen\\)/.test(b.textContent) && /rgb\\(219, 68, 55\\)|219, 68, 55/.test(getComputedStyle(b).borderColor);`), await sr(`const b = h.querySelector('.latehint'); return (b?.textContent || '-') + ' | ' + (b ? getComputedStyle(b).borderColor : '');`));
  check("Ausgabe 6 Tage offen: Zeile rot umrandet mit „seit 6 Tagen offen“, neue Ausgabe nicht", await sr(`const r = [...h.querySelectorAll('.item[data-k="booking"]')]; const old = r.find((x) => x.dataset.id === "bOld"), neu = r.find((x) => x.dataset.id === "b1"); return old?.classList.contains('late') && /seit 6 Tagen offen/.test(old.textContent) && !neu?.classList.contains('late') && /219, 68, 55/.test(getComputedStyle(old).boxShadow);`));
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "set"; c._sheet = "rechnen"; c._force = true; c._render(); });
  check("Schalter heißt „Nach 5 Tagen noch offen? Warnen“", await sr(`return /Nach 5 Tagen noch offen\\? Warnen/.test(h.querySelector('input[data-a="setlate"]')?.closest('label')?.textContent || '');`));
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._sheet = null; c._force = true; c._render(); });
  await shot("26-ausgabe-5-tage-offen.png");
  await p.evaluate(() => { fake.data.bookings = fake.data.bookings.filter((x) => x.id !== "bOld"); cb(JSON.parse(JSON.stringify(fake.data))); });
  await p.waitForTimeout(80);
}

// 🔀 1.0.3-beta.2: Umbuchen von Topf zu Topf · Ausgaben gehen immer vom Konto (kein „Bezahlt von“, Marco 19.11.)
{
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._open = null; c._openSec.clear(); c._force = true; c._render(); });
  check("Ausgaben: kein „Bezahlt von“ (immer vom Konto)", await sr(`return !h.querySelector('[data-a="paysrc"]') && !/Bezahlt von/.test(h.innerHTML);`));
  const t2 = await p.evaluate(() => fake.data.toepfe.find((x) => x.id === "t2").amount), t3 = await p.evaluate(() => fake.data.toepfe.find((x) => x.id === "t3").amount);
  await sr(`h.querySelector('[data-a="sec"][data-v="toepfe"]').click();`);
  await sr(`h.querySelector('.item[data-k="pot"][data-id="t2"]').click();`);
  await p.waitForTimeout(60);
  check("Umbuchen: Zeile mit anderen Töpfen (ohne sich selbst)", await sr(`const o = [...h.querySelectorAll('form[data-a="potxfer"] select option')].map((x) => x.value); return o.join() === "konto,bar,t1,t3" && !h.querySelector('.potpaid');`));
  await shot("24-topf-umbuchen.png");
  await sr(`const f = h.querySelector('form[data-a="potxfer"]'); f.to.value = "t3"; f.amount.value = "20"; f.requestSubmit();`);
  await p.waitForTimeout(200);
  check("Umbuchen: 20 von Bargeld nach PayPal, Summe gleich", await p.evaluate(([a, z]) => { const t = fake.data.toepfe; return t.find((x) => x.id === "t2").amount === a - 20 && t.find((x) => x.id === "t3").amount === z + 20 && fake.applied.some((o) => o.type === "topf_move"); }, [t2, t3]) && await p.evaluate(() => toasts.some((t) => /umgebucht/.test(t))));
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._undo = null; c._open = null; c._openSec.clear(); c._force = true; c._render(); });
}

// 💶 1.0.7-beta.5: Umbuchen nach Bargeld – Topf kleiner, Konto bleibt
{
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._open = null; c._openSec.clear(); c._openSec.add("toepfe"); c._force = true; c._render(); });
  const bal = await p.evaluate(() => fake.data.konto.balance), t1 = await p.evaluate(() => fake.data.toepfe.find((x) => x.id === "t1").amount);
  await sr(`h.querySelector('.item[data-k="pot"][data-id="t1"] .n').click();`);
  await p.waitForTimeout(80);
  await sr(`const f = h.querySelector('form[data-a="potxfer"]'); f.to.value = "bar"; f.amount.value = "50"; f.requestSubmit();`);
  await p.waitForTimeout(200);
  check("Umbuchen nach Bargeld: Topf −50, Kontostand gleich, Hinweis", await p.evaluate(([b, t]) => fake.data.konto.balance === b && fake.data.toepfe.find((x) => x.id === "t1").amount === t - 50 && fake.applied.some((o) => o.type === "topf_move" && o.to === "bar"), [bal, t1]) && await p.evaluate(() => toasts.some((x) => /bar rausgenommen/.test(x))), await p.evaluate(() => toasts.slice(-2).join(" | ")));
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._undo = null; c._open = null; c._openSec.clear(); c._force = true; c._render(); });
  check("Ausgaben: Knopf neben „Wofür?“ ist ein rotes Minus", await sr(`const b = h.querySelector('form[data-a="booking"] .addbtn'); return b.classList.contains("out") && getComputedStyle(b).backgroundColor !== getComputedStyle(h.querySelector('ha-card')).color;`));
}

// 📅 1.0.7-beta.5: Nach Tag sortieren, „am 02.“, Einnahmen wie Fixkosten · 📊 Wofür ging das Geld?
{
  await p.evaluate(() => { const c = document.querySelector('#c1'); fake.data.posten.find((x) => x.id === "p3").day = 2; fake.data.einnahmen[0].day = 27; cb(JSON.parse(JSON.stringify(fake.data))); c._view = "edit"; c._openSec.clear(); c._openSec.add("e:posten"); c._openSec.add("e:einnahme"); c._force = true; c._render(); });
  await p.waitForTimeout(80);
  check("Bearbeiten: Tage zweistellig („am 02.“)", await sr(`return /am 02\\./.test(h.querySelector('.olist[data-list="posten"]').textContent) && !/am 2\\./.test(h.textContent);`));
  check("Bearbeiten: Einnahmen mit „am 27.“ und Info dahinter", await sr(`const t = h.querySelector('.olist[data-list="einnahme"]').textContent; return /am 27\\./.test(t) && /30\\.01\\.2026/.test(t);`));
  await sr(`h.querySelector('[data-a="sortday"][data-v="posten"]').click();`);
  await p.waitForTimeout(150);
  check("Nach Tag sortieren: Knopf schickt sort_day, Posten mit Tag 02. steht in seiner Gruppe vorn", await p.evaluate(() => fake.applied.some((o) => o.type === "sort_day" && o.kind === "posten")) && await sr(`const rows = [...h.querySelectorAll('.olist[data-list="posten"] > *')]; const g = rows.findIndex((x) => x.classList.contains("gsub")); return /Streaming/.test(rows[g + 1]?.textContent || "");`), await sr(`return [...h.querySelectorAll('.olist[data-list="posten"] > *')].map((x) => x.textContent.slice(0, 20)).join(" | ");`));
  await shot("32-bearbeiten-nach-tag.png");
  const order = await p.evaluate(() => { const C = customElements.get("fixkosten-card"); return C.sortDay([{ id: "a" }, { id: "b", day: 5 }, { id: "c" }, { id: "d", day: 1 }], false, undefined, "a").map((x) => x.id).join(""); });
  check("Sortieren: mit Tag aufsteigend, ohne Tag hinten, gerade Tag entfernt = ganz hinten", order === "dbca", order);
  await p.evaluate(() => { const c = document.querySelector('#c1'); fake.data.bookings.push({ id: "w1", name: "Kino", amount: 60, ts: Date.now(), month: fake.data.month, cleared: true }, { id: "w2", name: "kino", amount: 20, ts: Date.now(), month: fake.data.month, cleared: true }, { id: "w3", name: "Geschenk Oma", amount: 25, ts: Date.now(), month: fake.data.month, cleared: true });
    fake.data.history = [...(fake.data.history || []), { month: `${fake.data.month.slice(0, 4)}-01`, fix_total: 1, income_total: 1, bookings: 30, available_end: 0, spent: { Kino: 30 } }]; cb(JSON.parse(JSON.stringify(fake.data))); c._view = "stat"; c._statTab = "ausgaben"; c._openSec.clear(); c._force = true; c._render(); });
  await p.waitForTimeout(80);
  check("Wofür ging das Geld?: Kasten da, Monat + Jahr erst zu", await sr(`const s = h.querySelector('.sec.spent-by'); return !!s && s.querySelectorAll('.ghead.spt').length === 2 && !s.querySelector('.spr');`));
  await sr(`h.querySelector('[data-a="sec"][data-v="st:mon"]').click();`);
  await sr(`h.querySelector('[data-a="sec"][data-v="st:yr"]').click();`);
  await p.waitForTimeout(80);
  const sp = await sr(`return [...h.querySelectorAll('.sec.spent-by .spr')].map((x) => x.querySelector('.spn').textContent + "=" + x.querySelector('.spa').textContent.replace(/\s/g, " ")).join(" | ");`);
  check("Wofür ging das Geld?: Kino zusammengezählt (Groß/klein egal), auch ohne Schnellknopf, Jahr mit Rückblick", /Kino=80,00.€/.test(sp) && /Geschenk Oma=25,00.€/.test(sp) && /Kino=110,00.€/.test(sp), sp);
  await sr(`h.querySelector('.sec.spent-by').scrollIntoView();`);
  await shot("33-wofuer-ging-das-geld.png");
  await p.evaluate(() => { const c = document.querySelector('#c1'); fake.data.bookings = fake.data.bookings.filter((b) => !/^w[123]$/.test(b.id)); fake.data.history.pop(); fake.data.posten.find((x) => x.id === "p3").day = 20; delete fake.data.einnahmen[0].day; cb(JSON.parse(JSON.stringify(fake.data))); c._view = "home"; c._openSec.clear(); c._force = true; c._render(); });
}

// 💡 1.0.7-beta.6: Vorschläge beim Tippen in „Wofür?“ (wie die Einkaufsliste) + 📊 Statistik-Kästen zum Einklappen
{
  const sg = await p.evaluate(() => {
    const S = customElements.get("fixkosten-card").suggest, now = Date.now();
    const d = { bookings: [{ name: "PayPal - McDonalds", ts: now }, { name: "PayPal - McDonalds", ts: now - 9e5 }, { name: "PayPal - Claude", ts: now - 5e6 }, { name: "Bäckerei", ts: now }], history: [{ month: "2026-01", spent: { "Kino": 30, "PayPal - Claude": 20 } }], settings: { quick: ["PayPal", "Bäckerei"] } };
    const names = (t) => S(d, t).map((r) => r.name + (r.fuzzy ? "~" : "")).join("|");
    return { pay: names("Pay"), mc: names("Mc"), typo: names("mcdonals"), one: names("p"), exact: names("bäckerei"), max: S({ bookings: Array.from({ length: 9 }, (_, i) => ({ name: "Test " + i, ts: i })) }, "te").length };
  });
  check("Vorschläge: „Pay“ → häufigste zuerst, Schnellknopf hinten", sg.pay === "PayPal - McDonalds|PayPal - Claude|PayPal", JSON.stringify(sg));
  check("Vorschläge: auch mitten im Wort („Mc“), Tippfehler gestrichelt, erst ab 2 Buchstaben, max. 5, genau getippt = kein Vorschlag", sg.mc === "PayPal - McDonalds" && sg.typo === "PayPal - McDonalds~" && sg.one === "" && sg.exact === "" && sg.max === 5, JSON.stringify(sg));
  await p.evaluate(() => { fake.data.bookings.push({ id: "bmc", name: "PayPal - McDonalds", amount: 12.49, ts: Date.now() - 6e4, month: fake.data.month, cleared: false }); cb(JSON.parse(JSON.stringify(fake.data))); const c = document.querySelector("#c1"); c._view = "home"; c._sheet = null; c._open = null; c._force = true; c._render(); });
  await p.waitForTimeout(80);
  const nameIn = p.locator('#c1 form[data-a="booking"] input[name="name"]');
  await nameIn.fill("Mc");
  await p.waitForTimeout(50);
  const pills = await sr(`const b = h.querySelector('.sugg'); return { hidden: b.hidden, html: [...b.querySelectorAll('.sug')].map((x) => x.firstElementChild.innerHTML).join('|'), col: b.querySelector('.sug')?.style.getPropertyValue('--sc'), qc: h.querySelector('.quick .chip[data-v="PayPal"]').style.getPropertyValue('--qc') };`);
  check("Vorschläge: Pillen unter „Wofür?“, getippter Teil fett, Farbe vom Schnellknopf „PayPal“, kein Betrag", !pills.hidden && pills.html === "PayPal - <b>Mc</b>Donalds" && pills.col === pills.qc && !/€|12,49/.test(pills.html), JSON.stringify(pills));
  await shot("vorschlaege.png");
  await p.locator("#c1 .sugg .sug").first().click();
  await p.waitForTimeout(80);
  const picked = await sr(`const f = h.querySelector('form[data-a="booking"]'); return { name: f.name.value, amount: f.amount.value, focus: h.activeElement?.name, hidden: h.querySelector('.sugg').hidden };`);
  check("Vorschlag antippen: Name drin, Pillen weg, Cursor im leeren Betragsfeld", picked.name === "PayPal - McDonalds" && picked.amount === "" && picked.focus === "amount" && picked.hidden, JSON.stringify(picked));
  await nameIn.fill("");
  await p.waitForTimeout(30);
  check("Vorschläge: leeres Feld = keine Pillen", await sr(`return h.querySelector('.sugg').hidden;`));
  await p.evaluate(() => { const c = document.querySelector("#c1"); c._quickName = null; fake.data.bookings = fake.data.bookings.filter((b) => b.id !== "bmc"); cb(JSON.parse(JSON.stringify(fake.data))); c._view = "stat"; c._statTab = null; c._openSec = new Set(); c._force = true; c._render(); });
  await p.waitForTimeout(80);
  const st = await sr(`const s = [...h.querySelectorAll('.sec')].filter((x) => x.querySelector(':scope > .sechead.click')); return { n: s.length, zu: s.filter((x) => x.classList.contains('zu')).length, shown: s.filter((x) => [...x.children].some((c) => !c.classList.contains('sechead') && getComputedStyle(c).display !== 'none')).length };`);
  check("Statistik: jeder Kasten zum Einklappen, Standard zu (nur Überschriften sichtbar)", st.n >= 2 && st.zu === st.n && st.shown === 0, JSON.stringify(st));
  await shot("statistik-zu.png");
  await p.locator("#c1 .sec .sechead.click").first().click();
  await p.waitForTimeout(60);
  const op = await sr(`const s = h.querySelector('.sec'); return { zu: s.classList.contains('zu'), curve: !!s.querySelector('svg.curve') && getComputedStyle(s.querySelector('svg.curve')).display !== 'none', chev: s.querySelector('.sechead .chev ha-icon')?.getAttribute('icon'), others: [...h.querySelectorAll('.sec.zu')].length };`);
  check("Statistik: Überschrift antippen = auf (Kurve sichtbar, ⌃), die anderen bleiben zu", !op.zu && op.curve && op.chev === "mdi:chevron-up" && op.others === st.n - 1, JSON.stringify(op));
  await shot("statistik-auf.png");
  await p.locator("#c1 .sec .sechead.click").first().click();
  await p.waitForTimeout(60);
  check("Statistik: nochmal antippen = wieder zu", await sr(`return h.querySelector('.sec').classList.contains('zu');`));
}

// 🐷 1.0.3-beta.4: Topf-Zahl direkt in der Zeile ändern · 🏦 Umbuchen aufs Konto · ↩️ Haken zurücksetzen unter Bearbeiten
{
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._open = null; c._openSec.clear(); c._openSec.add("toepfe"); c._force = true; c._render(); });
  check("Töpfe: kein ⓘ mehr in der Übersicht", await sr(`return !h.querySelector('[data-v="toepfe"] .finfo') && !h.querySelector('p.help');`));
  await sr(`h.querySelector('.amt[data-a="potamt"][data-id="t1"]').click();`);
  await p.waitForTimeout(80);
  check("Topf-Zahl antippen: Eingabefeld direkt in der Zeile, markiert, kein Fenster", await sr(`const f = h.querySelector('form.potinline[data-id="t1"]'), i = f?.querySelector('input'); return !!f && h.activeElement === i && i.selectionStart === 0 && i.selectionEnd === i.value.length && !h.querySelector('.potbox') && !h.querySelector('.pagehost');`));
  await shot("27-topf-zahl-direkt.png");
  await sr(`const f = h.querySelector('form.potinline'); f.stand.value = "1234,50"; f.requestSubmit();`);
  await p.waitForTimeout(150);
  check("Topf-Zahl: ✓ speichert, Zeile wieder normal", await p.evaluate(() => fake.applied.some((o) => o.type === "topf_save" && o.item.id === "t1" && o.item.amount === 1234.5)) && await sr(`return !h.querySelector('form.potinline') && /1\\.234,50/.test(h.querySelector('.amt[data-id="t1"]')?.textContent || '');`));
  await sr(`h.querySelector('.amt[data-a="potamt"][data-id="t1"]').click();`);
  await p.waitForTimeout(80);
  await sr(`h.querySelector('form.potinline input').blur();`);
  await p.waitForTimeout(300);
  check("Topf-Zahl: daneben tippen = abbrechen", await sr(`return !h.querySelector('form.potinline');`));
  // 🏦 aufs Konto umbuchen
  const bal = await p.evaluate(() => fake.data.konto.balance), t1 = await p.evaluate(() => fake.data.toepfe.find((x) => x.id === "t1").amount);
  await sr(`h.querySelector('.item[data-k="pot"][data-id="t1"] .n').click();`);
  await p.waitForTimeout(80);
  await sr(`const f = h.querySelector('form[data-a="potxfer"]'); f.to.value = "konto"; f.amount.value = "100"; f.requestSubmit();`);
  await p.waitForTimeout(200);
  check("Umbuchen aufs Konto: Topf −100, Kontostand +100", await p.evaluate(([b, t]) => fake.data.konto.balance === b + 100 && fake.data.toepfe.find((x) => x.id === "t1").amount === t - 100 && fake.applied.some((o) => o.type === "topf_move" && o.to === "konto"), [bal, t1]) && await p.evaluate(() => toasts.some((t) => /nach „Konto“ umgebucht/.test(t))));
  // ↩️ Haken zurücksetzen unter Bearbeiten, nicht mehr in ⚙️
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "set"; c._sheet = "rechnen"; c._force = true; c._render(); });
  check("⚙️: Knopf „Alle Haken jetzt zurücksetzen“ ist raus, Schalter bleibt", await sr(`return !h.querySelector('[data-a="resetnow"]') && !!h.querySelector('[data-a="setreset"]');`));
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._sheet = null; c._view = "edit"; c._openSec.clear(); c._force = true; c._render(); });
  check("Bearbeiten: alles zu, keine ⓘ", await sr(`return !h.querySelector('.olist') && !h.querySelector('.finfo') && !h.querySelector('p.help');`));
  await shot("28-bearbeiten-zu.png");
  await sr(`h.querySelector('[data-v="e:posten"]').click();`);
  await p.waitForTimeout(60);
  check("Bearbeiten: Fixkosten aufgeklappt mit Gruppen-Liste und Haken-Knopf", await sr(`return h.querySelectorAll('[data-grip="gruppe"]').length === 2 && !!(h.querySelector('[data-a="resetpart"][data-v="paid"]') || h.querySelector('[data-a="newmonth"]'));`));
  await shot("29-bearbeiten-fixkosten.png");
  const dlg = (dl) => dl.accept(); p.on("dialog", dlg);
  await p.evaluate(() => { window._lastConfirm = ""; window.confirm = (t) => { window._lastConfirm = t; return true; }; });
  // 🗓️ ab dem 20. steht dort „Neuen Monat starten“ – für den normalen Haken-Knopf kurz so tun, als liefe der nächste Monat schon
  const late20 = new Date().getDate() >= 20, curMonth = await p.evaluate(() => fake.data.month);
  const nextMonth = await p.evaluate(() => { const [y, m] = fake.data.month.split("-").map(Number); return `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`; });
  if (late20) { await p.evaluate((nm) => { fake.data.month = nm; cb(JSON.parse(JSON.stringify(fake.data))); }, nextMonth); await p.waitForTimeout(80); }
  await p.evaluate(() => { const id = fake.data.posten[0].id; fake.data.month_price = { [id]: 1 }; fake.data.skip = { [id]: Date.now() }; });
  await sr(`h.querySelector('[data-a="resetpart"][data-v="paid"]').click();`);
  await p.waitForTimeout(150);
  // ↩️ 1.0.4-beta.1: der Fixkosten-Knopf räumt auch Sonderpreise + Aussetzen weg und sagt das vorher
  check("Haken zurücksetzen (Fixkosten): Abfrage nennt Sonderpreise", await p.evaluate(() => /Sonderpreise/.test(window._lastConfirm)));
  check("Haken zurücksetzen (Fixkosten): Sonderpreise und Aussetzen weg", await p.evaluate(() => !Object.keys(fake.data.month_price || {}).length && !Object.keys(fake.data.skip || {}).length));
  await sr(`h.querySelector('[data-v="e:einnahme"]').click();`);
  await p.waitForTimeout(60);
  await sr(`h.querySelector('[data-a="resetpart"][data-v="received"]').click();`);
  await p.waitForTimeout(150);
  check("Haken zurücksetzen: Fixkosten und Einnahmen getrennt", await p.evaluate(() => { const r = fake.applied.filter((o) => o.type === "reset_checks").map((o) => o.scope); return r.includes("paid") && r.includes("received"); }));
  // 🗓️ 1.0.5-beta.1: „Neuen Monat starten“ (ab dem 20.): Rückfrage, nächster Monat zählt sofort, nur einmal pro Monat
  await p.evaluate((cm) => { fake.data.month = cm; fake.data.posten.push({ id: "pSil", name: "Silvester-Böller", amount: 31, day: 31, months: [Number(cm.slice(5, 7)) % 12 + 1], group: fake.data.groups[0].id, pay: "keine", active: true }); cb(JSON.parse(JSON.stringify(fake.data))); const c = document.querySelector('#c1'); c._view = "edit"; c._openSec.clear(); c._openSec.add("e:posten"); c._open = null; c._force = true; c._render(); }, curMonth);
  await p.waitForTimeout(80);
  if (late20) {
    check("Neuer Monat: Knopf heißt „Neuen Monat starten (…)“, kein normaler Haken-Knopf", await sr(`const b = h.querySelector('[data-a="newmonth"]'); return !!b && /Neuen Monat starten [(]/.test(b.textContent) && !h.querySelector('[data-a="resetpart"][data-v="paid"]');`));
    await shot("40-neuen-monat-knopf.png");
    await p.evaluate(() => { window.confirm = (t) => { window._lastConfirm = t; return false; }; });
    await sr(`h.querySelector('[data-a="newmonth"]').click();`);
    await p.waitForTimeout(100);
    check("Neuer Monat: Abbrechen bei der Rückfrage ändert nichts", await p.evaluate((cm) => fake.data.month === cm && /jetzt starten/.test(window._lastConfirm) && !fake.applied.some((o) => o.new_month), curMonth));
    await p.evaluate(() => { window.confirm = (t) => { window._lastConfirm = t; return true; }; });
    await sr(`h.querySelector('[data-a="newmonth"]').click();`);
    await p.waitForTimeout(200);
    check("Neuer Monat: gestartet, Dezember-Posten zählt mit", await p.evaluate((nm) => fake.data.month === nm && fake.applied.some((o) => o.type === "reset_checks" && o.new_month), nextMonth));
    check("Neuer Monat: danach normaler Knopf + „läuft schon“, kein zweites Mal", await sr(`return !h.querySelector('[data-a="newmonth"]') && !!h.querySelector('[data-a="resetpart"][data-v="paid"]') && /läuft schon/.test(h.textContent);`));
    await shot("41-neuer-monat-laeuft.png");
    await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._openSec.clear(); c._openSec.add("g:" + fake.data.groups[0].id); c._open = null; c._force = true; c._render(); });
    await p.waitForTimeout(60);
    check("Neuer Monat: Posten für den neuen Monat steht in der Übersicht, keine „Abbuchung fehlt?“", await sr(`return /Silvester-Böller/.test(h.textContent) && !h.querySelector('.tag.late');`));
    await shot("42-uebersicht-neuer-monat.png");
  } else check("Neuer Monat: vor dem 20. bleibt der normale Haken-Knopf", await sr(`return !h.querySelector('[data-a="newmonth"]') && !!h.querySelector('[data-a="resetpart"][data-v="paid"]');`));
  await p.evaluate((cm) => { fake.data.month = cm; fake.data.posten = fake.data.posten.filter((x) => x.id !== "pSil"); cb(JSON.parse(JSON.stringify(fake.data))); }, curMonth);
  await p.waitForTimeout(80);
  p.off("dialog", dlg);
  await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._openSec.clear(); c._open = null; c._force = true; c._render(); });
}

// ✅ 1.0.8-beta.3: Überfälligen Saison-Posten abhaken – bleibt sichtbar, zählt in der Summe, Haken rücknehmbar, weg erst beim Monatswechsel
{
  const saved = await p.evaluate(() => JSON.stringify(fake.data));
  const [y, m] = (await p.evaluate(() => fake.data.month)).split("-").map(Number);
  const prevNo = m === 1 ? 12 : m - 1, prev = `${m === 1 ? y - 1 : y}-${String(prevNo).padStart(2, "0")}`;
  await p.evaluate(([prev, prevNo]) => {
    fake.data.posten.push({ id: "pOd", name: "Kfz-Überfällig", amount: 120, months: [prevNo], group: fake.data.groups[0].id, pay: "lastschrift", active: true });
    fake.data.overdue = { pOd: prev };
    cb(JSON.parse(JSON.stringify(fake.data)));
    const c = document.querySelector('#c1'); c._view = "home"; c._openSec.clear(); c._openSec.add("g:" + fake.data.groups[0].id); c._open = null; c._force = true; c._render();
  }, [prev, prevNo]);
  await p.waitForTimeout(80);
  const state = () => p.evaluate(() => { const c = document.querySelector('#c1'), b = c.shadowRoot.querySelector('[data-a="paid"][data-id="pOd"]'), s = c._data.summary; return { row: !!b, on: !!b?.classList.contains("on"), tags: b?.closest(".item").textContent.replace(/\s+/g, " ") || "", total: s.fix_total, open: s.fix_open }; });
  const tap = async () => { await sr(`h.querySelector('[data-a="paid"][data-id="pOd"]').click();`); await p.waitForTimeout(150); };
  const s0 = await state();
  check("Überfällig: Posten steht offen da", s0.row && !s0.on && /überfällig seit/.test(s0.tags), JSON.stringify(s0));
  await shot("50-ueberfaellig-offen.png");
  await tap();
  const s1 = await state();
  check("Überfällig: abgehakt bleibt er stehen, Summe gleich, offen 120 weniger", s1.row && s1.on && !/überfällig/.test(s1.tags) && s1.total === s0.total && Math.abs(s0.open - s1.open - 120) < 0.01, JSON.stringify([s0, s1]));
  await shot("51-ueberfaellig-abgehakt.png");
  await tap();
  const s2 = await state();
  check("Überfällig: Haken zurück = wieder überfällig und offen", s2.row && !s2.on && /überfällig seit/.test(s2.tags) && s2.open === s0.open, JSON.stringify(s2));
  await p.evaluate((j) => { fake.data = JSON.parse(j); cb(JSON.parse(j)); }, saved);
  await p.waitForTimeout(80);
  const n = await p.evaluate(() => customElements.get("fixkosten-card").plan({ month: "2026-12", groups: [{ id: "g", start_day: 1 }], paid: {}, overdue: { a: "2026-11" }, settings: {}, konto: { balance: 0 }, posten: [{ id: "a", name: "Kfz", amount: 120, group: "g", months: [11] }], einnahmen: [], bookings: [] }, new Date(2026, 11, 15, 9)).rows.length);
  check("Überfällig: steht in „Nächste 30 Tage“ nur einmal", n === 1, String(n));

  // ➕ 1.0.8-beta.4: Posten gilt auch im laufenden Monat, der Vormonat ist offen – beide Beträge zusammen · offene letzte Rate zählt mit
  await p.evaluate(([prev, prevNo, m]) => {
    const g = fake.data.groups[0].id;
    fake.data.posten.push({ id: "pOd", name: "Heizöl-Doppelt", amount: 120, months: [prevNo, m], group: g, pay: "lastschrift", active: true },
      { id: "pRt", name: "Letzte-Rate-Offen", amount: 50, months: [prevNo], until: prev, group: g, pay: "lastschrift", active: true });
    cb(JSON.parse(JSON.stringify(fake.data)));
  }, [prev, prevNo, m]);
  await p.waitForTimeout(80);
  const ohne = await state();
  await p.evaluate((prev) => { fake.data.overdue = { pOd: prev, pRt: prev }; cb(JSON.parse(JSON.stringify(fake.data))); const c = document.querySelector('#c1'); c._force = true; c._render(); }, prev);
  await p.waitForTimeout(80);
  const mit = await state(), rate = await p.evaluate(() => document.querySelector('#c1').shadowRoot.querySelector('[data-a="paid"][data-id="pRt"]')?.closest(".item").textContent.replace(/\s+/g, " ") || "");
  check("Überfällig: zwei Monate hintereinander = beide Beträge, mit „davon … von früher“", /240,00/.test(mit.tags) && /davon.*120,00.*von früher/.test(mit.tags), mit.tags);
  check("Überfällig: alte Schuld (120) und offene letzte Rate (50) zählen bei „offen“ mit", Math.abs(mit.open - ohne.open - 170) < 0.01, JSON.stringify([ohne.open, mit.open]));
  check("Überfällig: offene letzte Rate heißt nicht „abbezahlt“", /letzte Rate/.test(rate) && !/abbezahlt/.test(rate), rate);
  await shot("52-ueberfaellig-zwei-monate.png");
  await p.evaluate((j) => { fake.data = JSON.parse(j); cb(JSON.parse(j)); }, saved);
  await p.waitForTimeout(80);
}

// 📈 1.0.3-beta.2: Kontostand-Kurve im Monat (Statistik)
await sr(`h.querySelector('[data-a="tab"][data-v="stat"]').click();`);
await p.waitForTimeout(60);
check("Kurve: steht oben in der Statistik, mit Satz, Linie und Vorschau", await sr(`const s = h.querySelector('.sec'); return /Dein Konto im/.test(s?.textContent || '') && /Am engsten|wird's eng|Minus/.test(s.textContent) && !!s.querySelector('svg.curve path.fut') && s.querySelectorAll('svg.curve rect.hit').length >= 28 && !!s.querySelector('.finfo');`), await sr(`return h.querySelector('.sec')?.textContent.slice(0, 200);`));
check("Kurve: Monatsende = „Verfügbar“", await p.evaluate(() => { const c = document.querySelector('#c1'); const k = c._curve(c._data); return Math.abs(k.fut[k.fut.length - 1][1] - c._data.summary.available) < 0.01; }));
check("Kurve: Vergangenheit aus den gemerkten Tagen", await p.evaluate(() => { const c = document.querySelector('#c1'); const k = c._curve(c._data); return new Date().getDate() < 2 || k.past.length === new Date().getDate(); }));
await shot("25-kontostand-kurve.png");
await p.evaluate(() => { const c = document.querySelector('#c1'); c._view = "home"; c._force = true; c._render(); });

// 📅 1.0.7-beta.1: Nächste 30 Tage – Rechnung mit festem Datum (15.12.2026, Monat läuft, über den Jahreswechsel)
const plan = await p.evaluate(() => {
  const C = customElements.get("fixkosten-card");
  const d = { month: "2026-12", groups: [{ id: "g01", start_day: 1 }, { id: "g15", start_day: 15 }], paid: { a: { paid: true } }, received: {}, skip: {}, month_price: { b: 70 }, settings: {}, konto: { balance: 1000 },
    posten: [{ id: "a", name: "Miete", amount: 800, group: "g01" }, { id: "b", name: "Strom", amount: 65, group: "g01", day: 20 }, { id: "c", name: "Kfz", amount: 120, group: "g15", months: [3] },
      { id: "e", name: "Rate", amount: 50, group: "g01", day: 3, until: "2026-12" }, { id: "f", name: "Handy", amount: 30, group: "g15", day: 10 }, { id: "g", name: "Pause", amount: 9, group: "g01", active: false },
      { id: "h", name: "Fitness", amount: 25, group: "g01", day: 1, contract_end: "2027-01-31", notice: 1 }],
    einnahmen: [{ id: "i", name: "Lohn", amount: 2000, date: "monatlich am 1." }, { id: "j", name: "Bonus", amount: 99, date: "irgendwann" }], bookings: [{ id: "k", name: "Bäcker", amount: 5, cleared: false }] };
  const r = C.plan(d, new Date(2026, 11, 15, 9));
  const off = C.plan({ ...d, settings: { plan_income: false } }, new Date(2026, 11, 15, 9));
  return { rows: r.rows.map((x) => `${x.date.getDate()}.${x.date.getMonth() + 1}:${x.name}:${x.amount}${x.late ? "!" : ""}`), out: r.out, inc: r.inc, after: r.after, noDay: r.noDay, offInc: off.inc };
});
check("30 Tage: richtige Zeilen (Sonderpreis, Monate, Raten-Ende, pausiert, überfällig = heute, Kündigungstag, Einnahme schon vorbei = nicht drin)", JSON.stringify(plan.rows) === JSON.stringify(["15.12:1:-5", "15.12:Fitness:-25!", "15.12:Handy:-30!", "15.12:Rate:-50!", "20.12:Strom:-70", "31.12:Fitness:0", "1.1:Fitness:-25", "1.1:Miete:-800", "1.1:Lohn:2000", "10.1:Handy:-30"]), JSON.stringify(plan.rows));
// ✅ 1.0.7-beta.3: Fester Tag bei Einnahmen + alter Haken (vom Vormonat) versteckt den nächsten Lohn nicht
const plan3 = await p.evaluate(() => {
  const C = customElements.get("fixkosten-card"), now = new Date(2026, 11, 16, 9), ts = (y, m, dd) => new Date(y, m, dd, 12).getTime();
  const base = { month: "2026-12", groups: [{ id: "g01", start_day: 1 }], paid: {}, skip: {}, month_price: {}, settings: {}, konto: { balance: 100 }, posten: [], bookings: [],
    einnahmen: [{ id: "l", name: "Lohn", amount: 2000, day: 27, date: "kommt im Vormonat" }, { id: "k", name: "Kindergeld", amount: 255, date: "am 20." }] };
  const row = (r) => r.rows.map((x) => `${x.date.getDate()}.${x.date.getMonth() + 1}:${x.name}`).join(",");
  return {
    old: row(C.plan({ ...base, received: { l: { paid: true, ts: ts(2026, 10, 27) }, k: { paid: true, ts: ts(2026, 10, 20) } } }, now)),
    fresh: row(C.plan({ ...base, received: { l: { paid: true, ts: ts(2026, 11, 22) }, k: { paid: true, ts: ts(2026, 11, 16) } } }, now)),
  };
});
check("30 Tage: fester Tag der Einnahme zählt, alter Haken vom Vormonat versteckt sie nicht", plan3.old === "20.12:Kindergeld,27.12:Lohn" && plan3.fresh === "", JSON.stringify(plan3));
check("30 Tage: Summe, Einnahmen, Konto danach, Einnahme ohne Tag gezählt", plan.out === 1035 && plan.inc === 2000 && plan.after === 1965 && plan.noDay === 1 && plan.offInc === 0, JSON.stringify(plan));
await sr(`h.querySelector('[data-a="tab"][data-v="stat"]').click();`);
await p.waitForTimeout(60);
check("30 Tage: Kasten unter der Kurve, mit Liste und Summe", await sr(`const s = [...h.querySelectorAll('.sec')]; return /Nächste 30 Tage/.test(s[1]?.textContent || '') && s[1].querySelectorAll('.prow').length > 0 && /Konto danach/.test(s[1].textContent);`));
await shot("30-naechste-30-tage.png");
await p.evaluate(() => { fake.data.settings.view = { ...(fake.data.settings.view || {}), plan: false }; cb(JSON.parse(JSON.stringify(fake.data))); });
await p.waitForTimeout(80);
check("30 Tage: über Ansicht ausblendbar", await sr(`return !/Nächste 30 Tage/.test(h.querySelector('ha-card').textContent);`));
// ⏰ Kündigungs-Wecker: Handyvertrag, letzter Kündigungstag in 10 Tagen → Hinweis oben + Schild am Posten
await p.evaluate(() => { const c = document.querySelector('#c1'), t = new Date(); t.setDate(t.getDate() + 10); const end = new Date(t.getFullYear(), t.getMonth() + 3, t.getDate());
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  delete fake.data.settings.view.plan; Object.assign(fake.data.posten.find((x) => x.name === "Handyvertrag"), { contract_end: iso(end), notice: 3 }); c._view = "home"; cb(JSON.parse(JSON.stringify(fake.data))); });
await p.waitForTimeout(80);
check("Wecker: Hinweis oben „Bald kündigen?“", await sr(`return /Bald kündigen\?/.test(h.querySelector('.cancelhint')?.textContent || '') && /Handyvertrag/.test(h.querySelector('.cancelhint').textContent);`));
await sr(`h.querySelector('.cancelhint').click();`);
await p.waitForTimeout(80);
check("Wecker: Antippen klappt die Gruppe auf, Posten hat „⏰ kündigen bis“", await sr(`const it = h.querySelector('.item.cancel'); return !!it && /kündigen bis/.test(it.textContent);`));
await shot("31-kuendigungs-wecker.png");
await sr(`h.querySelector('[data-a="tab"][data-v="stat"]').click();`);
await p.waitForTimeout(60);
check("Wecker: Kündigungstag steht in „Nächste 30 Tage“", await sr(`return !!h.querySelector('.prow.cancel');`));
await p.evaluate(() => { const c = document.querySelector('#c1'); fake.data.posten.find((x) => x.name === "Handyvertrag").cancelled = true; c._view = "home"; cb(JSON.parse(JSON.stringify(fake.data))); });
await p.waitForTimeout(80);
check("Wecker: „schon gekündigt“ = kein Hinweis mehr", await sr(`return !h.querySelector('.cancelhint');`));
await p.evaluate(() => { const x = fake.data.posten.find((x) => x.name === "Handyvertrag"); delete x.contract_end; delete x.notice; delete x.cancelled; cb(JSON.parse(JSON.stringify(fake.data))); });
await p.waitForTimeout(80);

// 📚 Zweites Buch: Karte mit „buch“ fragt nach genau diesem Buch, eigener Postausgang, Editor zeigt alle Bücher
const rb = await p.evaluate(async () => {
  fake.msgs = [];
  const c = document.createElement("fixkosten-card"); c.id = "c2"; c.setConfig({ buch: "Partnerin" }); document.body.append(c);
  c.hass = document.querySelector("#c1")._hass;
  await new Promise((res) => setTimeout(res, 80));
  const sub = fake.msgs.find((m) => m.type === "fixkosten/subscribe");
  const ed = document.createElement("fixkosten-card-editor"); document.body.append(ed);
  ed.setConfig({ buch: "Partnerin" }); ed.hass = c._hass;
  await new Promise((res) => setTimeout(res, 50));
  const opts = [...ed.querySelectorAll('select[data-k="buch"] option')].map((o) => [o.textContent, o.selected]);
  let changed = null; ed.addEventListener("config-changed", (e) => { changed = e.detail.config; });
  const sel = ed.querySelector('select[data-k="buch"]'); sel.value = ""; sel.dispatchEvent(new Event("change"));
  const out = { book: sub?.book, qk: c._qk, opts, changed, label: c.shadowRoot.querySelector(".hero .lbl")?.textContent || "" };
  c.remove(); ed.remove();
  return out;
});
check("Buch: Karte abonniert genau ihr Buch", rb.book === "Partnerin", JSON.stringify(rb));
check("Buch: eigener Postausgang im Handy", rb.qk === "fixkosten_queue_partnerin", rb.qk);
check("Buch: Editor zeigt beide Bücher, „Partnerin“ gewählt", rb.opts.length === 2 && rb.opts[1][0] === "Partnerin" && rb.opts[1][1], JSON.stringify(rb.opts));
check("Buch: Editor zurück auf erstes Buch entfernt „buch“", rb.changed && !("buch" in rb.changed), JSON.stringify(rb.changed));

// 📋 Kopieren, wenn das Handy die Zwischenablage sperrt (HA-App): Ersatzweg wie bei der Einkaufsliste, kein Fenster, kein Link
{
  let dialogs = 0; const onDlg = (dl) => { dialogs++; dl.dismiss(); }; p.on("dialog", onDlg);
  const r = await p.evaluate(async () => {
    const c = document.querySelector("#c1"), d = c._data || {};
    const oldUrl = d.app_url; d.app_url = "https://beispiel.ui.nabu.casa/fixkosten/app/";
    const oldCb = Object.getOwnPropertyDescriptor(Navigator.prototype, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("NotAllowedError")) } });
    const oldEx = document.execCommand; let copied = null;
    document.execCommand = (cmd) => { if (cmd === "copy") { const a = document.activeElement; const el = a?.shadowRoot?.activeElement || a; copied = (el?.value || "").slice(el.selectionStart, el.selectionEnd) || window.getSelection().toString(); } return true; };
    let toast = ""; const onT = (e) => { toast = e.detail?.message || ""; }; c.addEventListener("hass-notification", onT);
    const inp = document.createElement("input"); inp.id = "appUrl"; inp.value = d.app_url; c.shadowRoot.appendChild(inp);
    c._act({ dataset: { a: "appcopy" } }, new Event("click"));
    await new Promise((res) => setTimeout(res, 50));
    inp.remove(); c.removeEventListener("hass-notification", onT); document.execCommand = oldEx; delete navigator.clipboard; if (oldCb) Object.defineProperty(Navigator.prototype, "clipboard", oldCb); d.app_url = oldUrl;
    return { copied, toast };
  });
  p.off("dialog", onDlg);
  check("Offline-App-Adresse kopieren klappt auch ohne Zwischenablage-Erlaubnis (kein Fenster)", r.copied?.includes("/app/") && dialogs === 0 && /kopiert/i.test(r.toast), JSON.stringify({ ...r, dialogs }));
}
check("Keine Fehler in der Konsole", errs.length === 0, errs.join(" | "));
await b.close();
srv.close();
console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen` : "\nAlles grün 🎉");
process.exit(fails ? 1 : 0);
