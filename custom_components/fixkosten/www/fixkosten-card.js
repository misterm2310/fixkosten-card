// 💶 Fixkosten-Karte – zeigt, wie viel Geld diesen Monat wirklich noch verfügbar ist.
// Läuft im Dashboard UND in der Offline-App (/fixkosten/app/). Kein Build-Schritt, reines JavaScript.
//
// So funktioniert's (für Doofe 😄):
// - Home Assistant schickt alle Daten („subscribe“).
// - Jede Änderung (Haken, Ausgabe, Kontostand …) wird als kleine „Änderung“ verschickt.
// - Klappt das Verschicken nicht (kein Netz), landet die Änderung im Postausgang und wird später nachgeschickt.
//   Bis dahin rechnet die Karte selbst so, als wäre sie schon angekommen.
const FK_VERSION = "1.0.8-beta.4";
const FK_IS_BETA = /-beta/.test(FK_VERSION);

const PAY = {
  ueberweisung: ["Überweisung", "ü"], dauerauftrag: ["Dauerauftrag", "d"], lastschrift: ["Lastschrift", "l"],
  paypal: ["PayPal", "p"], amex: ["Amex", "a"], google: ["Google", "g"], bar: ["Bar", "b"], keine: ["–", "-"],
};
const MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const QKEY = "fixkosten_queue";
const PAYPAL = "https://paypal.me/MarcoStrickmann";
const REPO = "https://github.com/misterm2310/fixkosten-card";
// 📥 Download-Zahl für die Credits: liegt als kleine Datei in der Release-ZIP (vom Release geschrieben).
// Wird nur EINMAL vom eigenen Home Assistant geladen – kein Aufruf an GitHub. Fehlt sie: keine Zeile.
let FK_DL = null, fkDlLoad = null;
const fkLoadDownloads = () => fkDlLoad ||= fetch(`/fixkosten/files/downloads.json?v=${FK_VERSION}`, { cache: "no-cache" })
  .then((r) => (r.ok ? r.json() : null)).then((j) => { const n = Number(j?.downloads); FK_DL = n > 0 ? n : 0; }).catch(() => { FK_DL = 0; });
const fkDlText = () => (FK_DL > 0 ? `📥 ${FK_LANG === "en" ? `about ${FK_DL.toLocaleString("en")} downloads (as of last release)` : `rund ${FK_DL.toLocaleString("de-DE")} Downloads (Stand letztes Release)`}` : "");

// 📖 Anleitung – einfach erklärt, Kapitel zum Aufklappen
const FK_GUIDE = [
  { icon: "cash-check", color: "#43a047", title: "Was heißt „Verfügbar“?", text: `Die große Zahl oben ist das Geld, das du diesen Monat <b>wirklich</b> noch ausgeben kannst:<br><b>Kontostand</b> − <b>Fixkosten, die noch nicht abgehakt sind</b> − <b>Ausgaben, die noch nicht abgebucht sind</b>.<br>Grün = im Plus · Rot = im Minus. Die Warngrenze (⚙️ → „Rechnen & Warnung“, dort auch ganz ausschaltbar) schaltet nur den Warn-Sensor für Automationen.` },
  { icon: "bank-outline", color: "#0288d1", title: "Kontostand eintragen", text: `Tippe auf die Kachel <b>„Konto“</b> und gib den Stand aus deiner Bank-App ein. Es öffnet sich eine eigene Seite, wie bei der Einkaufsliste. Das Datum auf der Kachel zeigt, wann du ihn zuletzt eingetragen hast.` },
  { icon: "calendar-month-outline", color: "#3949ab", title: "Fixkosten abhaken", text: `Deine Fixkosten stehen in Gruppen wie <b>„ab dem 1.“</b> und <b>„ab dem 15.“</b>. Die Gruppen sind <b>zugeklappt</b>: Tipp auf die Überschrift klappt sie auf. Beim nächsten Öffnen ist wieder alles zu (nur die Ausgaben sind offen). Rechts steht „2 / 4“ und was noch offen ist.<br>Ist ein Posten vom Konto abgebucht: <b>Kreis antippen</b> ✅ – dahinter steht dann, <b>wann</b> du abgehakt hast. Am Monatsanfang gehen die Haken von selbst wieder auf (Schalter in ⚙️ → „Rechnen & Warnung“).<br>Hat ein Posten einen <b>festen Tag</b> (z. B. am 5.), steht „am 5.“ direkt am Posten. <b>Ratenzahlung?</b> Beim Posten „Raten bis“ eintragen – dann steht dran, wie viele Raten noch kommen, und nach der letzten zählt er nicht mehr mit 🎉. <b>Pausierte</b> Posten (⏸️) stehen grau und abgehakt mit drin und zählen nicht mit.<br><b>Preis nur diesen Monat anders?</b> (z. B. Nachzahlung, teurere Handyrechnung) Hinten auf den <b>Betrag tippen</b>, neuen Preis rein, ✓. Er gilt <b>nur diesen Monat</b> (✏️ am Posten), nächsten Monat ist automatisch wieder der gespeicherte Preis da. ↺ stellt ihn sofort zurück.` },
  { icon: "credit-card-outline", color: "#ff9800", title: "Ausgaben", text: `Etwas bezahlt (Karte, PayPal, bar …), das noch nicht vom Konto abgebucht ist? Schnellknopf antippen (z. B. „Bäckerei“) oder selbst etwas eintippen, Betrag rein, <b>＋</b>. Der Betrag ist <b>sofort</b> von „Verfügbar“ abgezogen.<br>Taucht er auf dem Konto auf: den <b>Kreis vorne</b> antippen (wie bei den Fixkosten) (lange drücken zeigt, was ein Knopf macht). Dann steckt er im Kontostand und fliegt aus der Rechnung. Vertippt? <b>Eintrag antippen</b> = Name und Betrag ändern. Die Schnellknöpfe stellst du in ⚙️ → „Schnellknöpfe“ ein – wie die Kategorien der Einkaufsliste: ＋ Neu, ⠿ ziehen = Reihenfolge, antippen = Name, Farbe und Symbol ändern. Jeder bekommt von selbst eine <b>eigene, feste Farbe</b> (bleibt gleich, auch wenn du die Reihenfolge änderst) – dort kannst du sie auch selbst wählen. Ausgaben, die genauso heißen oder so anfangen (z. B. „PayPal - Claude“), tragen unten die gleiche Farbe. Orange = passt zu keinem Knopf.` },
  { icon: "calculator-variant-outline", color: "#7b1fa2", title: "Taschenrechner", text: `Oben auf 🧮 tippen. Rechnet mit + − × ÷ und %. <b>V</b> setzt „Verfügbar“ ein. Am PC geht auch die <b>Tastatur</b>: Ziffern, + − * /, Komma oder Punkt, Enter = Ergebnis, ⌫ löscht, Esc = C.<br>Das Ergebnis übernimmst du mit einem Tipp als <b>Ausgabe</b>, als <b>Kontostand</b> oder kopierst es.` },
  { icon: "piggy-bank-outline", color: "#e91e63", title: "Töpfe, offene Stände, Konten", text: `<b>🐷 Töpfe:</b> Was wo liegt (Sparkonto, Bargeld zu Hause, PayPal …). Antippen = <b>➖ Rausnehmen</b> oder <b>➕ Zurücklegen</b>. Darunter: <b>Stand korrigieren</b> mit grünem Haken ✓ (z. B. nach dem Nachzählen; leeres Feld = 0). Unter jedem Topf steht, <b>wann</b> er zuletzt geändert wurde. Auf den Namen tippen klappt wieder zu. Was du rausnimmst, steht in Orange als „geliehen“ dabei, bis du es zurücklegst (auch in Teilbeträgen). Kommt es nicht mehr zurück: Topf öffnen und den <b>orangen Zettel antippen</b> → weg. „Komplett“ = Verfügbar + alle Töpfe (also schon ohne offene Fixkosten und Ausgaben).<br><b>🧾 Offene Stände:</b> Was du noch begleichen musst – oder mit <b>„Ich bekomme“</b> (grün) Geld, das dir jemand schuldet (z. B. Kumpel, Rückerstattung). Die Liste ist zugeklappt, oben stehen beide Summen (rot und grün) – Tipp auf die Überschrift klappt sie auf. <b>Neu eintragen</b> wie bei den Ausgaben: oben „Ich muss zahlen“ oder „Ich bekomme“ wählen, Name und Betrag rein, <b>＋</b>. Das neueste Datum steht oben. Unter dem Namen stehen Datum, „ich bekomme“ / „ich muss zahlen“ und die Notiz. <b>Eintrag antippen</b> = Name, Betrag, Datum, Richtung und Notiz ändern (wie bei den Ausgaben). Erledigt oder bekommen? Grünen Haken ✓ antippen. Mit dem Schalter in ⚙️ → „Rechnen &amp; Warnung“ rechnet „Verfügbar“ sie mit: rote gehen ab, grüne kommen dazu. Ohne Schalter sind sie nur Erinnerung.<br><b>🏦 Meine Konten:</b> Deine IBANs. 📋 kopiert sie für Überweisungen.<br><b>💵 Einnahmen</b> sind nur Info und ändern „Verfügbar“ nicht. Mit dem Kreis hakst du ab, ob sie schon auf dem Konto gebucht sind (geht am Monatsanfang wieder auf).` },
  { icon: "alert-outline", color: "#fb8c00", title: "Abbuchung fehlt, umbuchen, Kurve", text: `<b>⚠️ Nach 5 Tagen noch offen?</b> Hat ein Posten einen <b>festen Tag</b> und ist <b>5 Tage</b> danach noch nicht abgehakt – oder steht eine <b>Ausgabe</b> seit 5 Tagen bei „noch nicht abgebucht“ –, bekommt die Zeile einen <b>roten Rahmen</b> und oben erscheint ein rot umrandeter Hinweis (antippen zeigt die Zeilen). Entweder vergessen zu haken – oder die Bank hat nicht abgebucht. Abschaltbar in ⚙️ → „Rechnen & Warnung“ → „Nach 5 Tagen noch offen? Warnen“.<br><b>⏭️ Wird diesen Monat gar nicht abgebucht?</b> Hinten auf den Betrag tippen → <b>„Diesen Monat aussetzen“</b>. Dann zählt der Posten diesen Monat nicht mit und es gibt keine Warnung. Nächsten Monat ist er von selbst wieder da.<br><b>🔀 Umbuchen:</b> Topf antippen → <b>„Umbuchen nach“</b> → Topf wählen, Betrag rein, ⇄. Das Geld wandert von Topf zu Topf, Konto und „Verfügbar“ bleiben gleich.<br><b>📈 Dein Konto im Monat:</b> Ganz oben im Reiter 📊 Statistik siehst du den Kontostand Tag für Tag: durchgezogen = so war's, gestrichelt = was noch kommt (offene Fixkosten an ihrem Tag). Der Punkt zeigt den engsten Tag.<br><b>📅 Nächste 30 Tage:</b> Darunter die Liste, was in den nächsten 30 Tagen abgeht (auch aus dem nächsten Monat), mit Summe und Kontostand danach. Einnahmen stehen grün dazwischen, wenn ihr Datum einen Tag hat (z. B. „am 1.“).<br><b>⏰ Kündigungs-Wecker:</b> Beim Posten „Vertrag läuft bis“ und „Kündigungsfrist“ eintragen. 30 Tage vor dem letzten Kündigungstag meldet die Karte „⏰ kündigen bis …“. Gekündigt? „schon gekündigt“ anhaken.` },
  { icon: "piggy-bank-outline", color: "#e91e63", title: "Töpfe direkt ändern, aufs Konto umbuchen, Bearbeiten", text: `<b>🐷 Topf-Zahl direkt ändern:</b> In der Übersicht bei einem Topf auf die <b>Zahl</b> tippen – sie wird zum Eingabefeld, neue Zahl rein, ✓ oder Enter. Daneben tippen = abbrechen.<br><b>🏦 Aufs Konto umbuchen:</b> Topf-Namen antippen → „Umbuchen nach“ → <b>🏦 Konto</b>. Der Topf wird kleiner, der Kontostand und „Verfügbar“ steigen – endgültig (anders als ➖, das ist „geliehen“ mit oranger Erinnerung).<br><b>📂 Bearbeiten aufgeräumt:</b> Alle Abschnitte sind zugeklappt, Antippen klappt auf. Die <b>Gruppen</b> stehen jetzt bei den Fixkosten (＋ Gruppe). <b>↩️ Haken zurücksetzen</b> gibt es dort je bei Fixkosten und bei Einnahmen (nicht mehr in ⚙️).` },
  { icon: "pencil-outline", color: "#00897b", title: "Bearbeiten", text: `Unter <b>„Bearbeiten“</b> legst du alles an (＋ Neu) oder tippst einen Eintrag zum Ändern an. Posten können auf <b>bestimmte Monate</b> beschränkt werden (z. B. Kfz-Steuer nur im März) oder <b>pausiert</b> werden. Neue Gruppen bekommen einen Starttag (1–28).<br><b>Reihenfolge ändern:</b> am Griff ⠿ vorne ziehen. Fixkosten kannst du so auch in eine andere Gruppe schieben. Das klappt auch bei Gruppen, Töpfen, Einnahmen, offenen Ständen und Konten.` },
  { icon: "chart-bar", color: "#5e35b1", title: "Rückblick", text: `Am Monatsende merkt sich die Karte den Monat von selbst: Fixkosten, Ausgaben, Einnahmen und was am Ende übrig war (bis zu 3 Jahre). Du findest ihn im Reiter <b>📊 Statistik</b> (und in ⚙️ → Daten → Rückblick). Dort stehen auch Durchschnitt, bester und schlechtester Monat, Vergleich zum Vormonat und Vorjahr, die Jahressumme und wie viel Prozent deines Einkommens für Fixkosten weggehen.` },
  { icon: "stethoscope", color: "#00897b", title: "Gesundheit, Fehler und Werkseinstellungen", text: `In ⚙️ → <b>🩺 Gesundheit</b>: <b>„Alles ok?“</b> sucht nach Dingen, die nicht zusammenpassen (Posten ohne Gruppe, alter Kontostand, vergessene Ausgaben …) und sagt, wie man es repariert. <b>Fehler-Protokoll</b> zeigt, was beim Speichern nicht geklappt hat. <b>Ressourcen</b> zeigt, wie viel Platz alles braucht.<br><b>💣 Werkseinstellungen</b> (⚙️ → Daten, nur Admins): alles zurück auf Anfang, nur die PIN bleibt. Zwei Sicherheitsfragen – vorher lieber „Als CSV sichern“.` },
  { icon: "eye-off-outline", color: "#607d8b", title: "Beträge verstecken", text: `Das 👁️ oben verschwimmt alle Beträge und IBANs, z. B. wenn jemand mitschaut. Nochmal tippen = wieder zeigen. Mit <code>privat: true</code> im Karten-YAML startet die Karte versteckt.` },
  { icon: "book-multiple-outline", color: "#8e24aa", title: "Mehrere Bücher (eins pro Person)", text: `Wie bei mehreren Anlagen: <b>Einstellungen → Geräte &amp; Dienste → Fixkosten → Eintrag hinzufügen</b> und einen Namen geben (z. B. „Partnerin“). Jedes Buch hat eigene Fixkosten, Töpfe, Kontostand, PIN und Sensoren.<br>Neue Karte anlegen, im Karten-Editor bei <b>„Welches Buch?“</b> wählen und unter <b>Sichtbarkeit</b> nur die passende Person anhaken. Ehrlich: Ordnung, kein Tresor – ein HA-Admin kann alles sehen.` },
  { icon: "cellphone-lock", color: "#1e88e5", title: "Offline-App mit Fingerabdruck", text: `Deine Adresse für die App steht in ⚙️ → <b>„Offline-App“</b> (mit Kopieren-Knopf). Im Handy-Browser öffnen → anmelden → im Browser-Menü „Zum Startbildschirm“.<br>Ohne Netz siehst du den letzten Stand. Was du einträgst, wartet im <b>Postausgang</b> (oben „⏳ wartet“) und wird von selbst nachgeschickt – auf Android sogar, wenn die App schon zu ist, sobald das Netz zurück ist. Nichts zählt doppelt.<br>Unten in der App: <b>„👆 Fingerabdruck-Sperre“</b>. Ist sie an, sperrt das 🔒 Schloss oben die ganze App sofort. Abmelden löscht nur die Kopie im Handy, in Home Assistant bleibt alles erhalten.` },
  { icon: "shield-key-outline", color: "#455a64", title: "PIN-Sperre und Seitenleiste", text: `In ⚙️ unter <b>„Schutz (PIN)“</b> legst du eine PIN (4–8 Ziffern) fest. Dann fragen ⚙️ und „Bearbeiten“ danach. Übersicht, Abhaken und Ausgaben gehen weiter ohne PIN. Das 🔓 Schloss unter der Leiste (neben 🧮 und 👁️) sperrt sofort wieder (sonst nach 10 Minuten Ruhe). Die PIN tippst du wie am Handy auf dem Zahlenfeld ein.<br><b>PIN vergessen?</b> Kein Drama: Ein Admin geht auf <b>Einstellungen → Geräte & Dienste → Fixkosten → Konfigurieren</b> und hakt <b>„PIN zurücksetzen“</b> an.<br>Im selben Fenster schaltest du auch <b>„In der Seitenleiste anzeigen“</b> an oder aus.` },
  { icon: "upload", color: "#546e7a", title: "CSV einlesen und sichern", text: `In ⚙️ → <b>„Daten (CSV)“</b> (nur Admins): Datei wählen oder Text einfügen → „Einlesen“. Spalten: <b>Typ;Name;Betrag;Gruppe/Datum;Zahlart;Notiz</b>. „Als CSV sichern“ lädt alles als Datei herunter.` },
  { icon: "storefront-outline", color: "#1e88e5", title: "Installieren und Updates (HACS / Marketplace)", text: `Fixkosten kommt über <b>HACS</b>. Ab <b>Home Assistant 2026.11</b> steckt HACS direkt in Home Assistant und heißt <b>Einstellungen → Marketplace</b>. Dort findest du Fixkosten, Updates und die Beta-Versionen – alles andere bleibt gleich.<br>Die kleinen <b>ⓘ</b> in ⚙️ klappen die Erklärung zu einem Schalter auf.` },
  { icon: "lock-outline", color: "#455a64", title: "Datenschutz", text: `Alles bleibt in <b>deinem</b> Home Assistant. Keine Cloud, kein Tracking, nichts geht ins Internet. IBANs stehen bewusst in keinem Sensor.` },
  { icon: "eye-outline", color: "#00897b", title: "Verlauf, Ansicht und Sparschwein", text: `<b>📜 Verlauf</b> (⚙️ → Daten): wer hat wann was geändert – abgehakt, Kontostand, Ausgaben, Töpfe … Die letzten 300 Einträge, ausschaltbar, Admins können ihn leeren.<br><b>👁️ Ansicht</b> (⚙️ → Ansicht, gilt für alle): Abschnitte wie Töpfe, Einnahmen oder Meine Konten ausblenden. <b>Beschriftungen</b> zeigen kurzen Text unter den Symbol-Knöpfen. <b>Ruhiger Modus</b> (nur dieses Gerät): gedämpfte Farben, nichts bewegt sich. In der Offline-App gibt es noch <b>Hell / Dunkel</b>.<br><b>🐷 Sparschwein</b> (⚙️ → Ansicht → Maskottchen): sitzt oben links und zeigt, wie es um dein Geld steht – fröhlich im Plus, skeptisch knapp über der Warngrenze, erschrocken im Minus. Sind alle Fixkosten abgehakt, hüpft es. Morgens gähnt es, ab 21 Uhr schläft es. Antippen = zurück zur Übersicht.` },
  { icon: "lightbulb-outline", color: "#fbc02d", title: "Vorschläge beim Tippen, Statistik zum Einklappen", text: `<b>💡 Vorschläge:</b> Tippst du bei den Ausgaben in „Wofür?“ mindestens 2 Buchstaben, erscheinen darunter bis zu 5 runde Knöpfe mit Namen, die du schon mal benutzt hast – wie bei der Einkaufsliste. Gefunden wird auch mitten im Wort („Mc“ findet „PayPal - McDonalds“), der getippte Teil ist fett, die häufigsten stehen vorne. Gestrichelter Rand = nur ungefähr getroffen (Tippfehler). Antippen = Name steht drin und du tippst gleich den Betrag. Die Karte lernt das von selbst aus deinen Ausgaben, da musst du nichts einstellen.<br><b>📊 Statistik zum Einklappen:</b> Jeder Kasten in der Statistik ist erst mal zu. Überschrift antippen = auf, nochmal = zu. Oben wählst du mit den runden Reitern <b>Konto</b>, <b>Monate</b> oder <b>Ausgaben</b> – wie in der Statistik der Einkaufsliste.` },
  { icon: "trending-up", color: "#e53935", title: "Preis-Verlauf, Budgets und Belege", text: `<b>📈 Preis-Verlauf:</b> Änderst du unter „Bearbeiten“ den Betrag eines Postens, merkt sich die Karte den alten Preis. 12 Monate lang steht am Posten „📈 +2,00 € seit …“ (billiger: grün 📉). Alle Änderungen siehst du im Formular, die Summe in 📊 Statistik → <b>„Teurer geworden“</b>. „Nur diesen Monat“ zählt nicht.<br><b>🎯 Budget je Schnellknopf:</b> ⚙️ → Schnellknöpfe → Knopf antippen → „Budget im Monat“. Der Knopf zeigt dann „noch … €“ und einen Balken: grün, ab 80 % orange, drüber rot. Gezählt werden alle Ausgaben mit genau diesem Namen in diesem Monat. Ohne Budget steht klein, was du diesen Monat schon ausgegeben hast (z. B. „31,00 € diesen Monat“). Zu lang für den Knopf = Lauftext.<br><b>📎 Beleg (Foto oder PDF):</b> Unter „Bearbeiten“ einen Posten öffnen → „Foto oder PDF anhängen“. Fotos werden verkleinert, PDFs bleiben wie sie sind (bis 2,9 MB). Alles liegt nur in deinem Home Assistant (Ordner <code>fixkosten_belege</code>, auch in der Sicherung). „📎 Beleg“ bzw. „📄 Beleg“ am Posten antippen = ansehen (PDF am PC in der Karte, am Handy über „PDF öffnen“). Geht nur mit Netz.` },
];
// 🆕 Was ist neu – das Neueste oben (wie bei der Einkaufsliste)
const FK_NEWS = [
  ["1.0.8-beta.4", "📊 <b>Überfälliges zählt nur einmal:</b> Eine Rechnung, die offen in den nächsten Monat rutscht, steht in der Statistik nur noch in dem Monat, in dem du sie bezahlst – vorher zählte sie doppelt (120 € Kfz-Steuer wurden zu 240 € im Jahr). · ➕ <b>Zwei Monate hintereinander:</b> Gilt ein Posten z. B. im November und Dezember und der November bleibt offen, stehen im Dezember beide Beträge zusammen da („davon 120 € von früher“). Ein Haken gilt für beide. · 💳 <b>Offene letzte Rate:</b> Ist die letzte Rate eines Postens mit bestimmten Monaten noch nicht bezahlt, zählt sie jetzt richtig bei „offen“ und „Verfügbar“ mit, statt als „abbezahlt“ dazustehen."],
  ["1.0.8-beta.3", "✅ <b>Überfällige Posten richtig abhaken:</b> Hakst du einen überfälligen Posten ab (z. B. die Kfz-Steuer aus dem letzten Monat), bleibt er jetzt bis zum nächsten Monatswechsel abgehakt stehen. Vertippt? Einfach nochmal antippen, dann ist er wieder offen. Der Betrag zählt in der Monatssumme und im Rückblick mit – vorher verschwand der Posten sofort ganz. · 📅 <b>Nächste 30 Tage:</b> Ein überfälliger Posten steht dort nur noch einmal, nicht im nächsten Monat gleich nochmal."],
  ["1.0.8-beta.2", "📅 <b>Offene saisonale Fixkosten bleiben erhalten:</b> Wird ein Monatswechsel gemacht und eine nur in diesem Monat gültige Fixkosten-Rechnung wurde noch nicht abgehakt, bleibt sie als überfälliger Posten sichtbar. Die Karte zeigt, aus welchem Monat sie stammt. Sobald du sie bezahlst oder löschst, ist sie nicht mehr überfällig."],
  ["1.0.7", "🎉 <b>Offizielle Version 1.0.7:</b> Alles aus 7 Betas ist jetzt fest drin – danke fürs Testen! · 📅 <b>Nächste 30 Tage</b> in der Statistik: was abgeht, mit Datum, Betrag und Kontostand danach · ⏰ <b>Kündigungs-Wecker</b> gegen die heimliche Vertragsverlängerung · 📈 <b>Preis-Erhöhungs-Melder</b> mit Kasten „Teurer geworden“ · 🎯 <b>Budget je Schnellknopf</b> („noch 9 €“) · 📎 <b>Beleg am Posten</b> als Foto oder PDF · 📅 <b>Fester Tag bei Einnahmen</b> und Sortieren nach Tag · 💶 <b>Umbuchen nach Bargeld</b> · 💡 <b>Vorschläge beim Tippen</b> in „Wofür?“ · 📊 <b>Statistik im Look der Einkaufsliste:</b> Reiter Konto · Monate · Ausgaben, „Wofür ging das Geld?“ als Rangliste, alle Kästen zum Einklappen"],
  ["1.0.7-beta.7", "📊 <b>Statistik im Look der Einkaufsliste:</b> Oben stehen jetzt drei runde Reiter wie in der Statistik der Einkaufsliste – <b>Konto</b> (Kurve + Nächste 30 Tage), <b>Monate</b> (Schnitt, Vergleich, Jahr bisher, Fixkosten-Anteil, Monat für Monat) und <b>Ausgaben</b> (Wofür ging das Geld?, Teurer geworden). Antippen = umschalten. Die Balken bei „Wofür ging das Geld?“ sind jetzt Ranglisten wie bei der Einkaufsliste: Name · Balken · Betrag. Alle Zahlen bleiben gleich, die Kästen lassen sich weiter einklappen."],
  ["1.0.7-beta.6", "💡 <b>Vorschläge beim Tippen:</b> Tippst du bei den Ausgaben in „Wofür?“ ein paar Buchstaben (z. B. „Pay“), erscheinen darunter runde Knöpfe mit Namen, die du schon mal benutzt hast – genau wie bei der Einkaufsliste. Auch mitten im Wort („Mc“ findet „PayPal - McDonalds“), der getippte Teil ist fett, höchstens 5, die häufigsten vorne. Gestrichelt = nur ungefähr getroffen (Tippfehler). Antippen = Name steht drin und der Cursor springt direkt ins Betragsfeld. Die Karte lernt das von selbst aus deinen Ausgaben. · 📊 <b>Statistik zum Einklappen:</b> Jeder Kasten in der Statistik ist jetzt erst mal zu – Überschrift antippen = auf, nochmal = zu. So siehst du auf einen Blick, was es alles gibt."],
  ["1.0.7-beta.5", "📅 <b>Nach festem Tag sortiert:</b> Speicherst du bei einem Posten (oder einer Einnahme) einen festen Tag, rutscht er unter „Bearbeiten“ in seiner Gruppe an die richtige Stelle – 01., 05., 27. … Ohne Tag kommt er hinten dran. Für die Liste, die du schon hast: Knopf <b>„Nach Tag sortieren“</b> unter Fixkosten bzw. Einnahmen. Ziehen am ⠿ geht weiterhin. · 🔢 <b>Tage zweistellig:</b> überall „am 02.“ statt „am 2.“. · 💵 <b>Einnahmen unter „Bearbeiten“ wie die Fixkosten:</b> mit „am 27.“ vorne und der Info dahinter. · 💶 <b>Umbuchen nach „Bargeld“:</b> Topf antippen → Umbuchen nach → 💶 Bargeld. Das Geld geht aus dem Topf raus, der Kontostand bleibt (du hast es ja in der Hand). · 📊 <b>Wofür ging das Geld?</b> Neuer Kasten in der Statistik: alle Ausgaben nach „Wofür?“ zusammengezählt, mit Balken und Anteil – „Im Dezember“ und „2026 bisher“, beide zum Aufklappen. Fürs Jahr zählt die Karte ab jetzt mit. · ➖ <b>Rotes Minus bei den Ausgaben:</b> Der Knopf neben „Wofür?“ ist jetzt rot mit Minus statt grün mit Plus – Geld geht ja raus."],
  ["1.0.7-beta.4", "🏃 <b>Lauftext auch in der Handy-App:</b> Die App zeichnet die Karte oft, solange sie noch unsichtbar ist – dann hielt die Karte jeden Text für „passt“ und ließ ihn nie laufen. Jetzt misst sie nach, sobald die Schnellknöpfe sichtbar werden oder ihre Größe ändern. (Hast du am Handy „Animationen entfernen“ bzw. „Bewegung reduzieren“ an, wird der Text absichtlich nur mit „…“ abgeschnitten.)"],
  ["1.0.7-beta.3", "💬 <b>Schnellknopf ohne Budget:</b> Da steht jetzt wieder „31,00 € diesen Monat“ – passt es nicht in den Knopf, läuft es als Lauftext durch. · 📅 <b>Fester Tag bei Einnahmen:</b> Unter „Bearbeiten“ → Einnahme gibt es jetzt das Feld „Fester Tag“, genau wie bei den Ausgaben. Kommt dein Lohn z. B. immer am 27., trag 27 ein – dann steht er in „Nächste 30 Tage“ am richtigen Tag und in der Übersicht als „am 27.“. Stand bisher „am 27.“ im Info-Feld, wird das schon vorgeschlagen. · ✅ <b>Alter Haken versteckt den Lohn nicht mehr:</b> Hast du den Lohn schon im Vormonat abgehakt (z. B. am 27.11. und dann „Neuen Monat starten“), fehlte die nächste Zahlung (27.12.) in „Nächste 30 Tage“ und das Konto rutschte dort scheinbar ins Minus. Jetzt zählt ein Haken nur, wenn er höchstens 10 Tage vor dem Tag gesetzt wurde."],
  ["1.0.7-beta.2", "📈 <b>Preis-Erhöhungs-Melder:</b> Änderst du unter „Bearbeiten“ den Betrag eines Postens, merkt sich die Karte den alten Preis. Am Posten steht dann z. B. „📈 +2,00 € seit Dez. 2026“ (billiger = grün 📉), im Formular der ganze Preis-Verlauf, und in der Statistik der neue Kasten <b>„Teurer geworden“</b> mit „so viel zahlst du jetzt mehr als vor einem Jahr“. · 🎯 <b>Budget je Schnellknopf:</b> In ⚙️ → Schnellknöpfe → Knopf antippen → „Budget im Monat“. Dann zeigt der Knopf „noch 9 €“ und einen dünnen Balken (grün, ab 80 % orange, drüber rot), beim Drüberrutschen gibt's einen kurzen Hinweis. Ohne Budget steht klein, was du diesen Monat schon dafür ausgegeben hast (z. B. „31,00 €“). Passt der kleine Text nicht in den Knopf, läuft er als Lauftext durch. · 📎 <b>Beleg am Posten – Foto oder PDF:</b> Unter „Bearbeiten“ → Posten → „Foto oder PDF anhängen“ (Vertrag, Rechnung …). Fotos werden vorher verkleinert, PDFs kommen unverändert rein (bis 2,9 MB). Alles liegt nur in deinem Home Assistant (Ordner fixkosten_belege) und ist über keine offene Adresse erreichbar. In der Übersicht steht „📎 Beleg“ (Foto) oder „📄 Beleg“ (PDF) am Posten – antippen = ansehen; PDFs am PC direkt in der Karte, am Handy über „PDF öffnen“. Geht nur mit Netz."],
  ["1.0.7-beta.1", "📅 <b>Nächste 30 Tage:</b> Neu im Reiter 📊 Statistik unter der Kurve – eine Liste, was in den nächsten 30 Tagen abgeht, mit Datum und Betrag, auch schon aus dem nächsten Monat. Unten steht die Summe und ungefähr, was danach noch auf dem Konto ist. Einnahmen stehen grün dazwischen (abschaltbar in ⚙️ → Rechnen &amp; Warnung), ganz ausblenden geht in ⚙️ → Ansicht. · ⏰ <b>Kündigungs-Wecker:</b> Beim Posten jetzt „Vertrag läuft bis“, „Kündigungsfrist“ und „Verlängert sich um“ eintragen. 30 Tage vor dem letzten Kündigungstag steht oben und am Posten „⏰ kündigen bis …“ – gegen die heimliche Verlängerung. Schon gekündigt? Haken bei „schon gekündigt“, dann zählt der Posten nach dem Laufzeit-Ende nicht mehr mit. Neuer Sensor „Bald kündigen“ für eigene Handy-Meldungen."],
  ["1.0.6", "🎉 <b>Offizielle Version 1.0.6:</b> Die Beta ist jetzt fest drin – danke fürs Testen! · 🔧 <b>Frische Werkzeuge im Hintergrund:</b> Die automatische Prüfung auf GitHub nutzt die neueste Version vom Node-Werkzeug (setup-node 7). In der Karte ändert sich nichts – nur die Technik dahinter bleibt aktuell."],
  ["1.0.6-beta.1", "🔧 <b>Frische Werkzeuge im Hintergrund:</b> Die automatische Prüfung auf GitHub nutzt jetzt die neueste Version vom Node-Werkzeug (setup-node 7, vorgeschlagen vom 🐶 Wachhund Dependabot). In der Karte ändert sich nichts – nur die Technik dahinter bleibt aktuell."],
  ["1.0.5", "🎉 <b>Offizielle Version 1.0.5:</b> Alles aus 3 Betas ist jetzt fest drin – danke fürs Testen! · 🗓️ <b>Neuen Monat starten:</b> Ab dem 20. startet der Fixkosten-Knopf schon den nächsten Monat (z. B. am Gehaltstag) – Posten nur für diesen Monat zählen sofort mit, der alte Monat kommt in die Statistik · 📜 <b>Ziehen scrollt am Rand mit:</b> Zeile am Griff ⠿ nach ganz oben oder unten ziehen – die Seite rollt von selbst hinterher · 🇬🇧 <b>Englische Anleitung komplett</b>, so ausführlich wie die deutsche"],
  ["1.0.5-beta.3", "📜 <b>Ziehen scrollt am Rand mit:</b> Wenn du eine Zeile am Griff ⠿ nach ganz oben oder ganz unten ziehst, scrollt die Seite jetzt von selbst weiter – je näher am Rand, desto schneller. So kommst du auch bei langen Listen bis zum Ziel, ohne loszulassen. Das Umsortieren selbst bleibt genau so flüssig wie bisher."],
  ["1.0.5-beta.2", "🇬🇧 <b>Englische Anleitung komplett:</b> Die README auf Englisch ist jetzt genauso ausführlich wie die deutsche – mit allen Funktionen im Detail, Bedienung, Einstellungen, CSV, Monatswechsel, Karten-Optionen, Sensoren, mehreren Büchern und Fragen. · 🐶 <b>Wachhund für den Bauplan:</b> Einmal im Monat schaut GitHub (Dependabot), ob die Prüf- und Release-Werkzeuge veraltet sind, und schlägt ein Update vor. An der Karte selbst ändert sich nichts."],
  ["1.0.5-beta.1", "🗓️ <b>Neuen Monat starten:</b> Ab dem 20. heißt der Knopf unter „Bearbeiten“ → Fixkosten <b>„Neuen Monat starten“</b>. Drück ihn am Gehaltstag – dann rechnet die Karte schon mit dem nächsten Monat: Posten „nur im Dezember“ zählen sofort mit (auch in „Verfügbar“), der alte Monat kommt in die Statistik. Mit Rückfrage, nur einmal pro Monat, und um Mitternacht am 1. passiert nichts doppelt. Die Einnahmen-Haken bleiben."],
  ["1.0.4", "🎉 <b>Offizielle Version 1.0.4:</b> Alles aus 4 Betas ist jetzt fest drin – danke fürs Testen! · ↩️ <b>„Fixkosten-Haken zurücksetzen“ macht einen frischen Monat:</b> auch Sonderpreise und „⏭️ Diesen Monat aussetzen“ fliegen raus · 🤫 Danach ist Ruhe: Posten, deren Tag schon vorbei war, melden diesen Monat kein „⚠️ Abbuchung fehlt?“ mehr · ⭐ <b>Stern-Knopf</b> in den Credits · 📦 Jede Version kommt als ZIP, so zählt GitHub die Downloads · 📥 <b>Download-Zahl</b> in den Credits (rund N Downloads, ohne Internet)"],
  ["1.0.4-beta.4", "📥 <b>Download-Zahl in den Credits:</b> Unter 🙏 Credits steht jetzt „rund N Downloads (Stand letztes Release)“. Die Zahl schreibt GitHub beim Release in eine kleine Datei, die mit in die ZIP kommt – die Karte liest sie nur bei dir zu Hause, es geht nichts ins Internet. Zwischen zwei Versionen bleibt die Zahl darum gleich."],
  ["1.0.4-beta.3", "🤫 <b>Nach „Fixkosten-Haken zurücksetzen“ ist Ruhe:</b> Posten, deren Tag schon vor dem Zurücksetzen war, melden diesen Monat kein „⚠️ Abbuchung fehlt?“ mehr – kein roter Hinweis oben, kein roter Rahmen, auch nicht im Sensor. Ab dem 1. warnt wieder alles wie gewohnt. Die Abfrage vor dem Zurücksetzen sagt es dazu."],
  ["1.0.4-beta.2", "⭐ <b>Stern-Knopf in den Credits:</b> Gefällt dir die Karte? Unter 🙏 Credits führt „⭐ Gib uns einen Stern“ direkt zu GitHub · 📦 <b>Download-Zähler:</b> Jede neue Version hängt jetzt als fertige ZIP-Datei am Release, HACS lädt diese ZIP – so zählt GitHub endlich mit, wie oft die Fixkosten geladen werden (Schild oben im README). Es wird nichts getrackt und nichts von dir übertragen."],
  ["1.0.4-beta.1", "↩️ <b>„Fixkosten-Haken zurücksetzen“ macht jetzt einen frischen Monat:</b> Der Knopf unter „Bearbeiten“ nimmt nicht nur die Haken weg, sondern auch alle <b>Sonderpreise</b> („nur diesen Monat“) und alle <b>„⏭️ Diesen Monat aussetzen“</b> – genau wie der Monatswechsel. Danach gilt überall wieder der gespeicherte Preis. Die Abfrage vorher sagt es dazu. Der Einnahmen-Knopf bleibt, wie er war."],
  ["1.0.3", "🎉 <b>Offizielle Version 1.0.3:</b> Alles aus 6 Betas ist jetzt fest drin – danke fürs Testen! · ⏭️ <b>Diesen Monat aussetzen:</b> Betrag antippen → Posten zählt diesen Monat nirgends mit, nächsten Monat von selbst wieder da · ⚠️ <b>Nach 5 Tagen noch offen? Warnen</b> – für Fixkosten mit festem Tag und für Ausgaben, mit rotem Rahmen und Hinweis oben (abschaltbar in ⚙️) · 🔀 <b>Umbuchen</b> von Topf zu Topf oder aufs Konto · 🐷 Topf-Zahl antippen = direkt in der Zeile ändern · 📈 <b>Dein Konto im Monat:</b> Kontostand-Kurve Tag für Tag in der Statistik · 📂 „Bearbeiten“ zum Zuklappen, Gruppen bei den Fixkosten, ↩️ Haken zurücksetzen getrennt für Fixkosten und Einnahmen · 🧹 Weniger ⓘ (Erklärungen in ⚙️) · 🔄 Offline-App schickt den Postausgang im Hintergrund nach"],
  ["1.0.3-beta.6", "⏭️ <b>Diesen Monat aussetzen:</b> Wird ein Posten diesen Monat nicht abgebucht? Hinten auf den Betrag tippen → <b>„Diesen Monat aussetzen“</b>. Er zählt dann nirgends mit, auch keine „Abbuchung fehlt?“-Warnung. Nächsten Monat ist er von selbst wieder da. Versehen? Gleiche Stelle → „Doch abbuchen“."],
  ["1.0.3-beta.5", "🧹 <b>Weniger ⓘ:</b> In der Übersicht und unter „Bearbeiten“ sind die ⓘ wieder weg – zu aufdringlich. Erklärungen gibt's nur noch in ⚙️ Einstellungen (und in der Statistik)."],
  ["1.0.3-beta.4", "🐷 <b>Topf-Zahl direkt ändern:</b> In der Übersicht auf die Zahl eines Topfs tippen – sie wird gleich zum Eingabefeld (keine extra Seite), ✓ oder Enter speichert, daneben tippen bricht ab. · 🏦 <b>Umbuchen aufs Konto:</b> bei „Umbuchen nach“ steht jetzt auch das Konto – Topf kleiner, Kontostand und „Verfügbar“ größer. · 📂 <b>„Bearbeiten“ zum Zuklappen</b> wie die Übersicht (beim Öffnen alles zu, ＋ Neu klappt auf). · 🗂️ <b>Gruppen stehen bei den Fixkosten</b> (＋ Gruppe), der eigene Abschnitt unten ist weg. · ↩️ <b>Haken zurücksetzen</b> jetzt unter „Bearbeiten“ – je ein Knopf für Fixkosten und für Einnahmen; der Knopf in ⚙️ ist raus (der Schalter für den Monatsanfang bleibt). · ⓘ an allen neuen Sachen."],
  ["1.0.3-beta.3", "⚠️ <b>Nach 5 Tagen noch offen? Warnen</b> – jetzt auch für <b>Ausgaben</b>: Steht eine Ausgabe seit 5 Tagen bei „noch nicht abgebucht“, steht sie oben im Hinweis und bekommt „⚠️ seit X Tagen offen“. · 🟥 <b>Roter Rahmen</b> beim Hinweis oben und bei allen betroffenen Zeilen (Fixkosten und Ausgaben). · Der Schalter in ⚙️ → Rechnen & Warnung heißt jetzt <b>„Nach 5 Tagen noch offen? Warnen“</b> und gilt für beides."],
  ["1.0.3-beta.2", "⚠️ <b>Abbuchung fehlt?</b> Hat ein Posten einen festen Tag und ist 5 Tage danach noch nicht abgehakt, wird er <b>orange</b> – oben steht ein Hinweis, antippen klappt die Gruppe auf (vergessen zu haken oder hat die Bank nicht abgebucht?). Abschaltbar in ⚙️ → „Rechnen & Warnung“. · 🔀 <b>Umbuchen:</b> Topf antippen → „Umbuchen nach“ → Geld wandert von Topf zu Topf, Konto und „Verfügbar“ bleiben gleich. · 📈 <b>Dein Konto im Monat:</b> neue Kurve ganz oben in der Statistik – Tag für Tag sehen, wann es eng wird (durchgezogen = so war's, gestrichelt = was noch kommt, Punkt = engster Tag)."],
  ["1.0.3-beta.1", "🔄 <b>Offline-App schickt im Hintergrund nach</b> – wie bei der Einkaufsliste: Hast du ohne Netz etwas eingetragen und machst die App zu, schickt das Handy den <b>Postausgang</b> von selbst los, sobald das Netz wieder da ist (Android/Chrome; iPhone beim nächsten Öffnen). Beim nächsten Öffnen siehst du kurz „✅ … im Hintergrund nachgeschickt“. · ✅ Im Dashboard und in der App meldet die Karte <b>„Wieder online – N Änderungen nachgeschickt“</b>, wenn Gemerktes angekommen ist. Nichts zählt doppelt."],
  ["1.0.2", "🎉 <b>Offizielle Version 1.0.2:</b> Alles aus 4 Betas ist jetzt fest drin – danke fürs Testen! · 💚 <b>Offene Stände in beide Richtungen</b> („Ich muss zahlen“ rot, „Ich bekomme“ grün) – direkt in der Übersicht eintragen, ändern und erledigen, zum Zuklappen, neuestes Datum oben, Datum änderbar · 📊 <b>Statistik zum Verstehen:</b> ganze Sätze statt Zahlenkacheln, Ausgegeben/Eingenommen/Übrig, Vergleich als Satz, ⓘ an jedem Kasten · 🖱️ Schnellknöpfe am PC mit der Maus ziehen · ⌨️ Taschenrechner per Tastatur · 🔢 „Was ist neu“ wie bei der Einkaufsliste, richtig sortiert"],
  ["1.0.2-beta.4", "🧾 <b>Offene Stände direkt in der Übersicht eintragen:</b> aufklappen, oben <b>„Ich muss zahlen“</b> oder <b>„Ich bekomme“</b> wählen, Name und Betrag rein, <b>＋</b> – wie bei den Ausgaben. Zugeklappt ist auch die Eingabe weg. · 📅 <b>Sortiert wie die Ausgaben:</b> das neueste Datum steht oben. · ✏️ Ändern, löschen und erledigen geht alles in der Übersicht, darum sind die offenen Stände unter <b>„Bearbeiten“</b> raus (nur wenn du sie in ⚙️ → Ansicht ausblendest, stehen sie dort noch). · 📅 Beim Bearbeiten lässt sich das <b>Datum</b> ändern (Ändern von Name oder Betrag lässt das Datum jetzt in Ruhe). · Das 🧾 bei „ich muss zahlen“ ist weg. · 🖱️ Die <b>Schnellknöpfe</b> bei den Ausgaben lassen sich am PC jetzt mit der <b>Maus ziehen</b> (oder mit dem Mausrad schieben). · ⌨️ Der <b>Taschenrechner</b> geht am PC auch mit der Tastatur (Ziffern, + − * /, Enter = Ergebnis, ⌫, Esc = C). · 📊 <b>Statistik zum Verstehen:</b> ganze Sätze statt Zahlenkacheln („Du gibst im Monat … aus und nimmst … ein“), überall dieselben Wörter (<b>Ausgegeben</b> = Fixkosten + Ausgaben, <b>Eingenommen</b>, <b>Übrig</b>), der Vergleich als Satz („9 % weniger als im August 👍“), die Tabelle mit nur 4 Spalten und an jedem Kasten ein <b>ⓘ</b>, das erklärt, was die Zahl bedeutet."],
  ["1.0.2-beta.3", "🧾 <b>Offene Stände aufgeräumt:</b> zum <b>Zuklappen</b> wie Töpfe und Einnahmen (beim Öffnen zu), die roten und grünen Summen stehen in der Überschrift. · ✏️ <b>Antippen = Bearbeiten</b> klappt direkt darunter auf, wie bei den Ausgaben (Name, Betrag, ich bekomme / ich muss zahlen, Notiz, ✓ Speichern) – der grüne Haken zum Erledigen bleibt. · 📅 Unter dem Namen zuerst das <b>Datum</b>, dann „ich bekomme“ / „ich muss zahlen“, dann die Notiz. · Das 💚 Herz bei „ich bekomme“ ist weg, Grün bleibt."],
  ["1.0.2-beta.2", "💚 <b>Offene Stände in beide Richtungen:</b> Beim Stand wählst du jetzt <b>„Ich muss zahlen“</b> (rot, wie bisher) oder <b>„Ich bekomme“</b> (grün) – z. B. „Kumpel schuldet mir 50 €“ oder eine Rückerstattung. In der Übersicht stehen sie so, wie du sie eingetragen hast, mit Datum, oben beide Summen. · 🧮 Der Schalter in ⚙️ → Rechnen &amp; Warnung heißt jetzt <b>„Offene Stände bei Verfügbar mitrechnen“</b>: rote gehen ab, grüne kommen dazu (ⓘ erklärt es). Aus = beide nur Erinnerung. · 👤 Wer eine Ausgabe eingetragen hat, steht nur noch da, wenn du es in <b>⚙️ → Ansicht</b> einschaltest (Standard aus). · Im CSV heißt „Ich bekomme“ <b>forderung</b>, neuer Sensor „Offene Stände ich bekomme“. · 🆕 <b>„Was ist neu“ wie bei der Einkaufsliste:</b> oben der orange Beta-Kasten mit jeder Beta (höchste oben), darunter „Die letzten Neuerungen bis Version …“ (höchstens 15). · 📖 Anleitung: die Untertitel unter den Überschriften stehen wieder am richtigen Kasten."],
  ["1.0.2-beta.1", "🔢 <b>„Was ist neu“ richtig sortiert:</b> Die höchste Version steht immer oben, eine offizielle Version vor ihren Betas – egal in welcher Reihenfolge sie eingetragen wurden."],
  ["1.0.1", "🎉 <b>Offizielle Version 1.0.1:</b> Alles aus 6 Betas ist jetzt fest drin – danke fürs Testen! · 📊 Neuer Reiter <b>Statistik</b> (Ø pro Monat, bester und schlechtester Monat, Vergleich, Jahressumme, Fixkosten-Anteil) · ⚡ Schnellknöpfe wie die Kategorien der Einkaufsliste (Farbe, Symbol, ziehen) · 💶 Preis nur für diesen Monat · 💳 Raten bis Monat/Jahr · ✅ Datum beim Abhaken · ⓘ Erklärungen zum Antippen statt Textwand"],
  ["1.0.1-beta.6", "📊 <b>Neuer Reiter „Statistik“</b> neben Übersicht und Bearbeiten: Ø pro Monat (ausgegeben, Einnahmen, übrig), 🏆 bester und 🙈 schlechtester Monat, <b>Vergleich</b> zum Vormonat und Vorjahr (▲ rot = mehr ausgegeben), <b>Jahressumme</b>, <b>Fixkosten-Anteil</b> am Einkommen und die Monats-Balken. Der Rückblick steht weiter auch in ⚙️ → Daten."],
  ["1.0.1-beta.5", "ⓘ <b>Weniger Textwand in ⚙️:</b> Die Erklärungen sind jetzt zugeklappt. Ein kleines <b>ⓘ</b> neben dem Schalter (oder neben der Überschrift) klappt sie auf – wie bei der Einkaufsliste. · 🛒 <b>Marketplace:</b> Ab Home Assistant 2026.11 steckt HACS in Home Assistant drin und heißt <b>Einstellungen → Marketplace</b>. Steht jetzt in der Anleitung und im README."],
  ["1.0.1-beta.4", "⚡ <b>Schnellknöpfe wie die Kategorien der Einkaufsliste:</b> unter ⚙️ → Schnellknöpfe jede Zeile mit Farbe und <b>Symbol</b>, ⠿ ziehen = Reihenfolge, ＋ Neu, antippen = Name, Farbe und Symbol ändern, 🗑️ löschen mit Rückgängig. Das Symbol steht auch auf dem Knopf. · ✏️ <b>Bearbeiten klappt unter der Zeile auf</b> (Preis nur diesen Monat, Ausgaben, Töpfe, Bearbeiten) – die Zeile bleibt stehen, nochmal antippen = zu, wie in der Einkaufsliste. · 📅 <b>Raten bis</b> jetzt mit Monat + Jahr zum Auswählen – das Jahr lässt sich überall ändern."],
  ["1.0.1-beta.3", "🎨 <b>Schnellknöpfe behalten ihre Farbe</b>, auch wenn du sie umsortierst – und unter ⚙️ → Schnellknöpfe kannst du jede Farbe selbst wählen. · ⭕ <b>Ausgaben abhaken mit dem Kreis vorne</b>, genau wie bei den Fixkosten. · 💳 <b>Ratenzahlung:</b> beim Posten „Raten bis“ eintragen – dran steht, wie viele Raten noch kommen, danach zählt er nicht mehr mit. · 🧹 Der Hinweis „Nächste Abbuchung“ oben ist weg – der feste Tag steht weiter am Posten."],
  ["1.0.1-beta.2", "🎨 <b>Ausgaben-Farben repariert:</b> Fängt der Name mit einem Schnellknopf an (z. B. „PayPal - Claude“), bekommt die Ausgabe dessen Farbe. Kein Schnellknopf ist mehr orange – Orange heißt jetzt nur noch „passt zu keinem Knopf“."],
  ["1.0.1-beta.1", "💶 <b>Preis nur für diesen Monat:</b> hinten auf den Betrag eines Postens tippen und z. B. die Nachzahlung eintragen – nächsten Monat gilt wieder der gespeicherte Preis. · ✅ Abgehakte Fixkosten zeigen, <b>wann</b> sie abgehakt wurden. · 🐷 Töpfe zeigen das <b>Datum der letzten Änderung</b>, „Stand korrigieren“ mit leerem Feld = 0. · 🎨 <b>Schnellknöpfe bunt</b> – und die passenden Ausgaben unten in derselben Farbe."],
  ["1.0.0", "🎉 <b>Erste offizielle Version!</b> Alles aus 23 Betas ist jetzt fest drin – danke fürs Testen! · 💶 Verfügbar-Rechnung, Fixkosten und Einnahmen abhaken, Ausgaben, 🐷 Töpfe, 🧮 Taschenrechner, Rückblick und 📜 Verlauf · 🔒 PIN (auch ohne Netz, auf Wunsch für die ganze Karte), 🙈 verschwommene Summen, 📱 Offline-App mit Fingerabdruck · 🌍 Englisch und andere Währungen (CHF, USD …), 📚 mehrere Bücher, 💡 Bildschirm-an-Knopf"],
  ["0.1.0-beta.23", "📋 <b>Kopieren klappt jetzt auch in der HA-App:</b> Sperrt das Handy die Zwischenablage, kopiert die Karte auf dem Ersatzweg wie bei der Einkaufsliste – statt ein Fenster aufzumachen. Gilt für die Adresse der Offline-App, IBANs und das Ergebnis im Taschenrechner."],
  ["0.1.0-beta.22", "💡 Der Knopf <b>Bildschirm immer an</b> sieht jetzt aus wie bei der Einkaufsliste (blau, wenn an) · 🌑 Geht das Handy-Display aus, ist auch „Bildschirm an“ wieder aus"],
  ["0.1.0-beta.21", "📴🔒 <b>PIN geht jetzt auch ohne Netz:</b> Ist die Verbindung weg, prüft die Karte die PIN selbst – die ganze Karte, ⚙️ und „Bearbeiten“ lassen sich also auch offline entsperren. Einmal die PIN <b>mit Netz</b> eintippen, dann kennt das Gerät den Schlüssel. PIN ändern oder ausschalten geht weiter nur mit Netz."],
  ["0.1.0-beta.20", "💡 Neuer Knopf <b>Bildschirm anlassen</b> oben zwischen 👁️ und 🔒 (wie beim Kegelclub): einmal antippen, dann geht das Handy beim Abarbeiten nicht mehr aus"],
  ["0.1.0-beta.19", "🙏 <b>Credits wie bei der Einkaufsliste:</b> Mister-M-Logo, Version, Knöpfe für GitHub, 💡 Idee oder Wunsch, 🐞 Fehler melden und Spenden mit PayPal – in ⚙️ → Credits und unten in der Anleitung."],
  ["0.1.0-beta.18", "⚙️ <b>Zahnrad vor „Einstellungen“</b> wie bei der Einkaufsliste. · 🧮 In den Einstellungen sind <b>Rechner und Auge ausgeblendet</b> – dort braucht man sie nicht. · 📖 <b>Anleitung</b> mit demselben Buch-Symbol wie die Einkaufsliste. · 🚪 Offline-App: „Abmelden“ ohne Symbol, wie bei der Einkaufsliste."],
  ["0.1.0-beta.17", "🌍 <b>Englisch:</b> Ist Home Assistant nicht auf Deutsch (oder steht <code>language: en</code> in der Karte), spricht die Karte Englisch. Deine eigenen Namen bleiben, wie sie sind. · 💱 <b>Währung wählbar</b> (⚙️ → Rechnen &amp; Warnung): Euro, Schweizer Franken, US-Dollar, Pfund und mehr. Ändert nur Zeichen und Schreibweise, es wird nichts umgerechnet. · 👗 <b>Sparschwein-Kostüme:</b> Blume im Frühling, Sonnenbrille im Sommer, Blatt im Herbst, Schal im Winter, Hasenohren zu Ostern – wie der Einkaufswagen der Einkaufsliste."],
  ["0.1.0-beta.16", "🔒 <b>Ganze Karte mit PIN sperren</b> (⚙️ → App &amp; Info → Schutz, Standard aus): Dann zeigt die Karte zuerst das Zahlenfeld – erst nach der PIN sieht man Zahlen. Nach 10 Minuten Ruhe oder mit 🔒 ist sie wieder zu."],
  ["0.1.0-beta.15", "🙈 Verschwommen sind jetzt nur noch die <b>Summen</b>: hinter „Einnahmen“, hinter „Töpfe“ und bei „Komplett“. Die einzelnen Einnahmen und Töpfe sind wieder klar zu sehen."],
  ["0.1.0-beta.14", "🙈 <b>Einnahmen, Töpfe und „Komplett“ sind verschwommen</b>, falls jemand mitschaut. Am PC Maus drüber = zeigen, am Handy auf den Betrag drücken = <b>4 Sekunden</b> sichtbar, dann verschwimmt er wieder. Abschaltbar in ⚙️ → Ansicht → „Ansicht – für alle“."],
  ["0.1.0-beta.13", "📜 <b>Verlauf</b> (⚙️ → Daten): wer hat wann was geändert – abgehakt, Kontostand, Ausgaben, Töpfe (die letzten 300, ausschaltbar). · 👁️ Neue Gruppe <b>Ansicht</b> wie bei der Einkaufsliste: Abschnitte für alle ein- und ausblenden, <b>Beschriftungen</b> unter den Symbol-Knöpfen, <b>Ruhiger Modus</b> und in der Offline-App <b>Hell / Dunkel</b>. · 👆 Der Knopf <b>„Fingerabdruck-Sperre“</b> erscheint in der Offline-App nur noch, wo es auch geht (Fingerabdruck oder Face ID und https). · 🐷 <b>Maskottchen Sparschwein</b> (Standard aus): freut sich im Plus, guckt skeptisch knapp über der Warngrenze, erschrickt im Minus und hüpft, wenn alle Fixkosten abgehakt sind."],
  ["0.1.0-beta.12", "📚 <b>Mehrere Bücher</b> (wie mehrere Anlagen bei Solis): Einstellungen → Geräte &amp; Dienste → Fixkosten → <b>Eintrag hinzufügen</b>, z. B. eins pro Person. Jedes Buch hat eigene Daten, Sensoren und PIN. Im Karten-Editor wählst du bei „Welches Buch?“, und mit der Sichtbarkeit der Karte sieht jeder nur sein eigenes. Dein bisheriges Buch bleibt genau wie es ist."],
  ["0.1.0-beta.11", "📂 Die Karte <b>merkt sich aufgeklappte Kategorien nicht mehr</b>: Beim Öffnen sieht sie immer gleich aus – Ausgaben offen, alles andere zu."],
  ["0.1.0-beta.10", "🔵 Die <b>blaue Zahl oben</b> zählt jetzt offene Fixkosten <b>und</b> Ausgaben, die noch nicht abgebucht sind. · 🐷 „Nicht mehr zurücklegen“ gibt es nur noch <b>im geöffneten Topf</b> (orangen Zettel dort antippen) – in der Liste passiert beim Antippen nichts aus Versehen."],
  ["0.1.0-beta.9", "🐷 <b>Orangen „geliehen“-Zettel antippen</b> = „nicht mehr zurücklegen“: der Zettel ist weg, das Geld gilt als ausgegeben. · 💳 <b>Ausgaben einklappbar</b> (Standard offen) – zugeklappt bleiben Schnellknöpfe und Eingabe da. · 💾 <b>CSV-Sicherung</b> hat jetzt den <b>Kontostand</b> (mit Datum) und das <b>Datum bei Töpfen</b> – beides kommt beim Einlesen wieder rein. · 🧹 „Bleibt nach Fixkosten“ ist weg (hat nur verwirrt)."],
  ["0.1.0-beta.8", "🐷 <b>Topf-Fenster schlank:</b> nur noch zwei Zeilen. Oben Betrag mit ➖ und ➕, darunter „Stand korrigieren“ mit grünem Haken ✓ und ✕. Nur Symbole – lange drücken zeigt, was ein Knopf macht. Auf den Topf-Namen tippen klappt wieder zu."],
  ["0.1.0-beta.7", "🎛️ <b>Symbole wie bei der Einkaufsliste:</b> Emojis vorn an Knöpfen und Überschriften werden zu schlichten Linien-Symbolen, die Gruppen in ⚙️ haben farbige Kästchen mit weißem Symbol. · 🟢 <b>„Verfügbar“ ist im Plus immer grün</b>, rot nur im Minus. · 🐷 <b>Topf:</b> „Stand korrigieren“ hat jetzt ein eigenes Feld – der Betrag für Rausnehmen/Zurücklegen setzt nie mehr aus Versehen den Stand. · 🚪 Offline-App: klarer Text, dass <b>Abmelden</b> nur die Kopie im Handy löscht."],
  ["0.1.0-beta.6", "💵 <b>Einnahmen zum Abhaken</b> – so siehst du, ob der Lohn schon da ist (Haken gehen am Monatsanfang mit zurück). · 📊 Der <b>Rückblick</b> wohnt jetzt in ⚙️ → Daten, oben bleiben Übersicht und Bearbeiten. · 💣 <b>Werkseinstellungen</b> wie bei der Einkaufsliste (⚙️ → Daten, nur Admins, zwei Sicherheitsfragen, die PIN bleibt). · 🩺 Neue Gruppe <b>Gesundheit</b>: „Alles ok?“ findet z. B. Posten ohne Gruppe, alten Kontostand oder vergessene Ausgaben, dazu Fehler-Protokoll und Ressourcen. · 🎨 Symbole und Namen in ⚙️ wie bei der Einkaufsliste."],
  ["0.1.0-beta.5", "✅ „abgebucht“ und „beglichen“ sind nur noch ein <b>grüner Haken</b>. <b>Lange drücken</b> auf einen Symbol-Knopf zeigt, was er macht (wie bei der Einkaufsliste). · ↩️ Die <b>Zurück-Taste am Handy</b> geht in der Karte einen Schritt zurück (PIN → Einstellungen → Übersicht), statt alles zu schließen. · 🔕 <b>Warnung ausschaltbar</b> (⚙️ → Rechnen &amp; Warnung): dann bleibt „Verfügbar“ grün und der Warn-Sensor aus. · 🏦 Die Kachel <b>„Konto“</b> öffnet eine eigene Seite zum Eintragen. · 🗑️ <b>„Vorgemerkt“ ist weg</b> – die Ausgaben machen das schon. · 🐷 <b>Töpfe:</b> ➖ Rausnehmen und ➕ Zurücklegen (auch in Teilbeträgen), Geliehenes steht in Orange dabei."],
  ["0.1.0-beta.4", "🔢 <b>PIN wie am Handy:</b> Zahlenfeld mit Punkten, ⌫ und ✔ – genau wie bei der Einkaufsliste (am PC geht auch die Tastatur). · ⚙️ <b>Zahnrad oben in der Leiste</b>, darunter das 🔒 Schloss zum sofort Sperren (in der Offline-App mit Fingerabdruck-Sperre sperrt es die ganze App). · 🪟 Einstellungen, PIN und Anleitung öffnen als <b>Seite in der Karte</b> mit ← / ✕ oben rechts. · ↔️ Schnellknöpfe in einer Zeile zum <b>Wischen</b>. · 🔄 <b>„Neu laden“</b>-Hinweis, wenn eine neue Version da ist. · 🏦 <b>Meine Konten</b> zum Einklappen. · ⠿ <b>Gruppen</b> lassen sich jetzt auch verschieben. · 💳 „Kartenzahlungen“ heißen jetzt <b>„Ausgaben“</b> (Karte, PayPal, bar …) und lassen sich per Antippen <b>ändern</b>. · ⠿ Verschieben nur noch am Griff (ohne ▲▼). · 📖 Anleitung im Look der Einkaufsliste, mit Suche und „Was ist neu“."],
  ["0.1.0-beta.3", "🎨 Optik wie die Einkaufsliste (Leiste über der Karte, Farbstreifen je Gruppe, Rückgängig-Leiste). · ⚙️ Einstellungen als Kästen mit bunten Symbolen. · 🐷 „Komplett“ = Verfügbar + Töpfe."],
  ["0.1.0-beta.2", "📂 Gruppen, Einnahmen und Töpfe zum Einklappen. · ⏸️ Pausierte stehen grau und abgehakt mit drin. · 📅 Hinweis nur bei festem Tag. · ⠿ Verschieben. · ↩️ Rückgängig nach dem Löschen. · 📱 Adresse der Offline-App mit Kopieren-Knopf."],
  ["0.1.0-beta.1", "🎉 Erste Beta: Verfügbar-Rechnung, Ausgaben mit Schnellknöpfen, Taschenrechner, Töpfe, offene Stände, Rückblick, CSV, PIN-Sperre und Offline-App mit Fingerabdruck."],
];
const FK_NOSLEEP = { mp4: "data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAANQbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAB9AAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAnp0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAB9AAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAEAAAABAAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAfQAAAAAAABAAAAAAHybWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAAUABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABnW1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAV1zdGJsAAAAuXN0c2QAAAAAAAAAAQAAAKlhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAEAAQABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAAL2F2Y0MBQsAK/+EAF2dCwArZBCbARAAAAwAEAAADACg8SJkgAQAFaMuDyyAAAAAQcGFzcAAAAAEAAAABAAAAFGJ0cnQAAAAAAAAL5AAAC+QAAAAYc3R0cwAAAAAAAAABAAAACgAACAAAAAAYc3RzcwAAAAAAAAACAAAAAQAAAAYAAAAcc3RzYwAAAAAAAAABAAAAAQAAAAoAAAABAAAAPHN0c3oAAAAAAAAAAAAAAAoAAAKMAAAACgAAAAsAAAAKAAAACgAAABsAAAAKAAAACwAAAAoAAAAKAAAAFHN0Y28AAAAAAAAAAQAAA4AAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYwLjE2LjEwMAAAAAhmcmVlAAADAW1kYXQAAAJtBgX//2ncRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY0IHIzMTA4IDMxZTE5ZjkgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDIzIC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MCByZWY9MyBkZWJsb2NrPTE6MDowIGFuYWx5c2U9MHgxOjB4MTExIG1lPWhleCBzdWJtZT03IHBzeT0xIHBzeV9yZD0xLjAwOjAuMDAgbWl4ZWRfcmVmPTEgbWVfcmFuZ2U9MTYgY2hyb21hX21lPTEgdHJlbGxpcz0xIDh4OGRjdD0wIGNxbT0wIGRlYWR6b25lPTIxLDExIGZhc3RfcHNraXA9MSBjaHJvbWFfcXBfb2Zmc2V0PS0yIHRocmVhZHM9MiBsb29rYWhlYWRfdGhyZWFkcz0xIHNsaWNlZF90aHJlYWRzPTAgbnI9MCBkZWNpbWF0ZT0xIGludGVybGFjZWQ9MCBibHVyYXlfY29tcGF0PTAgY29uc3RyYWluZWRfaW50cmE9MCBiZnJhbWVzPTAgd2VpZ2h0cD0wIGtleWludD01IGtleWludF9taW49MSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTUgcmM9Y3JmIG1idHJlZT0xIGNyZj0yMy4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCBpcF9yYXRpbz0xLjQwIGFxPTE6MS4wMACAAAAAF2WIhAR8mKAANiMnJyddddddddddddeAAAAABkGaOAj4RgAAAAdBmlQCPhGAAAAABkGaYBHwjAAAAAZBmoAR8IwAAAAXZYiCAU8mKAAP78nJyddddddddddddeAAAAAGQZo4CPhGAAAAB0GaVAI+EYAAAAAGQZpgEPCMAAAABkGagD/CMA==", webm: "data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAALCEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggEeTbuMU6uEHFO7a1OsggKs7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsirXsYMPQkBNgI1MYXZmNjAuMTYuMTAwV0GNTGF2ZjYwLjE2LjEwMESJiECfQAAAAAAAFlSua8GuAQAAAAAAADjXgQFzxYiU74J2vpmbxJyBACK1nIN1bmSIgQCGhVZfVlA4g4EBI+ODhAvrwgDgibCBQLqBQJqBAhJUw2f8c3OgY8CAZ8iaRaOHRU5DT0RFUkSHjUxhdmY2MC4xNi4xMDBzc9ZjwItjxYiU74J2vpmbxGfIoUWjh0VOQ09ERVJEh5RMYXZjNjAuMzEuMTAyIGxpYnZweGfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDIuMDAwMDAwMDAwAB9DtnVBB+eBAKOqgQAAgPACAJ0BKkAAQAAARwiFhYiFhIgCAgAGcDxCYAqyIPcwAP7/q1CAo5aBAMgA0QEAARAQABgAGFgv9AAIjoAAo5aBAZAA0QEAARAQABgAGFgv9AAIjoAAo5aBAlgA0QEAARAQABgAGFgv9AAIjoAAo5aBAyAA0QEAARAQABgAGFgv9AAIjoAAo5aBA+gA0QEAARAQABgAGFgv9AAIjoAAo5aBBLAA0QEAARAQABgAGFgv9AAIjoAAo5aBBXgA0QEAARAQFGAAYWC/0AAiOgAAo5aBBkAA0QEAARAQABgAGFgv9AAIjoAAo5aBBwgA0QEAARAQABgAGFgv9AAIjoAAHFO7a5G7j7OBALeK94EB8YIBn/CBAw==" };
async function fkKeepAwake(ov, noVideo) { // noVideo: in der HA-App bringt der Video-Trick nichts (dort hilft nur deren Einstellung)
  let lock = null, vid = null, mode = "", over = false;
  const getLock = async () => {
    try {
      const l = await navigator.wakeLock?.request("screen");
      if (l) { lock = l; l.addEventListener?.("release", () => { if (lock === l) lock = null; }); }
    } catch (_) { /* dann das Video */ }
  };
  const startVideo = async () => {
    try {
      vid = document.createElement("video");
      vid.muted = true; vid.defaultMuted = true; vid.loop = true; vid.playsInline = true;
      vid.setAttribute("muted", ""); vid.setAttribute("playsinline", ""); vid.setAttribute("loop", ""); vid.setAttribute("aria-hidden", "true");
      vid.style.cssText = "position:fixed;left:0;bottom:0;width:48px;height:48px;opacity:.02;pointer-events:none;z-index:0";
      for (const [t, d] of [["video/mp4", FK_NOSLEEP.mp4], ["video/webm", FK_NOSLEEP.webm]]) { const so = document.createElement("source"); so.src = d; so.type = t; vid.append(so); }
      document.body.append(vid); // nicht ins Fenster: dessen Inhalt wird teils neu aufgebaut
      await vid.play();
      return !vid.paused;
    } catch (_) { return false; }
  };
  await getLock();
  if (lock) mode = "lock";
  else if (!noVideo && await startVideo()) mode = "video";
  const onVis = () => { // Handy zwischendurch weggelegt und wieder da: neu anfordern
    if (over || document.visibilityState !== "visible") return;
    if (mode === "lock" && !lock) getLock();
    if (mode === "video" && vid?.paused) vid.play().catch(() => {});
  };
  document.addEventListener("visibilitychange", onVis);
  const stop = () => {
    if (over) return;
    over = true;
    clearInterval(watch);
    document.removeEventListener("visibilitychange", onVis);
    try { lock?.release(); } catch (_) { /* egal */ }
    try { vid?.pause(); vid?.remove(); } catch (_) { /* egal */ }
  };
  const watch = setInterval(() => { if (ov && !ov.isConnected) stop(); }, 1000);
  return { mode, stop };
}
function fkVerCmp(a, b) {
  const p = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?/.exec(String(v).trim()); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? Infinity : +m[4]] : [0, 0, 0, Infinity]; };
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}
const GUIDE_EMO = ["💶", "🏦", "📅", "💳", "🧮", "🐷", "✏️", "📊", "🩺", "🙈", "📚", "📱", "🔒", "📄", "🛒", "🛡️", "👁️"];
const GUIDE_SUB = ["die große Zahl oben", "Stand aus der Bank-App", "Kreis antippen", "Bäckerei & Co.", "🧮 oben in der Karte", "Töpfe, Stände, IBANs", "neu, ändern, verschieben", "Monate im Vergleich", "Alles ok?, Fehler, Reset", "👁️ oben in der Karte", "eins pro Person", "ohne Netz, mit Fingerabdruck", "PIN, Schloss, Seitenleiste", "Datei einlesen und sichern", "Einstellungen → Marketplace", "alles bleibt bei dir", "Verlauf, Ansicht, Sparschwein"];
const FK_CARDS = new Set(); // ↩️ alle Fixkosten-Karten auf der Seite (für die Zurück-Taste)
const DKEY = "fixkosten_data";
const HKEY = "fixkosten_hidden";
const CALMKEY = "fixkosten_calm"; // 🧘 Ruhiger Modus – nur dieses Gerät
const THEMEKEY = "fkapp_theme";   // 🌓 Hell / Dunkel – nur in der Offline-App
const fkTheme = () => { try { return localStorage.getItem(THEMEKEY) || "auto"; } catch (_) { return "auto"; } };
// 👁️ Was man für alle ausblenden kann (gleiche Schlüssel wie VIEW_KEYS in manager.py)
const FK_VIEW = [["ausgaben", "credit-card-outline", "Ausgaben", "Schnellknöpfe, Eingabe und Liste"], ["fixkosten", "calendar-month-outline", "Fixkosten-Gruppen", "„ab dem 1.“, „ab dem 15.“ …"], ["einnahmen", "cash-plus", "Einnahmen", "Lohn & Co. zum Abhaken"], ["staende", "file-document-alert-outline", "Offene Stände", "was du noch zahlen musst oder bekommst"], ["toepfe", "piggy-bank-outline", "Töpfe", "Sparkonto, Bargeld …"], ["konten", "bank-outline", "Meine Konten", "IBANs zum Kopieren"], ["plan", "calendar-clock", "Nächste 30 Tage", "in 📊 Statistik: was wann abgeht"]];
const OKEY = "fixkosten_offen"; // 📂 alter Merkzettel fürs Aufklappen (wird nicht mehr benutzt, nur noch weggeräumt)

const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// 💱 Währung (⚙️ → Rechnen & Warnung). CHF wird schweizerisch geschrieben (CHF 1’234.50), der Rest deutsch (1.234,50 €)
const FK_CUR = { EUR: "Euro (€)", CHF: "Schweizer Franken (CHF)", USD: "US-Dollar ($)", GBP: "Britisches Pfund (£)", PLN: "Polnischer Złoty (zł)", CZK: "Tschechische Krone (Kč)", DKK: "Dänische Krone (kr)", SEK: "Schwedische Krone (kr)", NOK: "Norwegische Krone (kr)", HUF: "Ungarischer Forint (Ft)" };
const FK_MONEY = { key: "", fmt: null, code: "EUR", sym: "€", dec: "," };
function fkSetMoney(code, lang = "de") {
  code = FK_CUR[code] ? code : "EUR";
  const key = `${code}|${lang}`;
  if (FK_MONEY.key === key) return;
  const loc = code === "CHF" ? (lang === "en" ? "en-CH" : "de-CH") : (lang === "en" ? "en-IE" : "de-DE");
  const fmt = new Intl.NumberFormat(loc, { style: "currency", currency: code });
  const parts = fmt.formatToParts(1234.5);
  Object.assign(FK_MONEY, { key, fmt, code, sym: parts.find((x) => x.type === "currency")?.value || code, dec: parts.find((x) => x.type === "decimal")?.value || "," });
}
fkSetMoney("EUR");
const money = (v) => FK_MONEY.fmt.format(Number(v) || 0);
const uid = () => (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "").slice(0, 16) : Math.random().toString(36).slice(2) + Date.now().toString(36));
const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
function parseMoney(v) {
  if (typeof v === "number") return Math.round(v * 100) / 100;
  let s = String(v ?? "").replace("−", "-").replace(/\b(EUR|CHF|SFr\.?|Fr\.|USD|US\$|GBP|PLN|CZK|DKK|SEK|NOK|HUF|zł|Kč|kr\.?|Ft)(?![a-z])|[€$£]/gi, "").replace(/[\s  '’]/g, ""); // 💱 Zeichen weg
  if (!s) return 0;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, ""); // 1.234,56 oder 1,234.56
  else if (s.includes(",")) s = s.replace(",", ".");
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
  put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* voll/privat */ } },
};

// 🌍 Englisch als zweite Sprache (wie bei der Einkaufsliste): Die Karte ist auf Deutsch geschrieben. Ist Home Assistant
// NICHT auf Deutsch (oder steht in der Karte „language: en“), holt sie einmal das Wörterbuch fixkosten-en.json und übersetzt,
// was sie anzeigt. Deine eigenen Namen (Posten, Töpfe, Gruppen …) bleiben, wie sie sind.
let FK_LANG = "de", FK_DICT = null, FK_PATTERNS = [], FK_DICT_PROMISE = null, FK_DICT_FAIL = 0;
const FK_USER = new Set(); // ✋ Namen, die die Leute selbst getippt haben – nie übersetzen
const FK_ATTRS = ["placeholder", "title", "aria-label", "alt"];
const FK_SKIP = "textarea,style,script,option[data-user],[translate=no]";
const FK_INLINE = new Set(["B", "I", "EM", "STRONG", "BR", "CODE", "U", "SMALL"]);
const fkNorm = (t) => String(t).replace(/\s+/g, " ").trim();
function fkWantLang(hass, config) {
  const want = String(config?.language || "auto").toLowerCase();
  const l = want !== "auto" ? want : String(hass?.locale?.language || hass?.language || "de").toLowerCase();
  return l.startsWith("de") ? "de" : "en";
}
function fkLoadDict() {
  if (!FK_DICT_PROMISE && Date.now() - FK_DICT_FAIL > 60000) {
    FK_DICT_PROMISE = fetch(`/fixkosten/files/fixkosten-en.json?v=${FK_VERSION}`).then((r) => r.json()).then((raw) => {
      const dict = {}, pats = [];
      for (const [de, en] of Object.entries(raw)) {
        if (de.startsWith("//")) continue; // Kommentar-Zeilen
        const key = fkNorm(de);
        if (!key.includes("{}")) { dict[key] = en; continue; }
        const parts = key.split("{}");
        pats.push([new RegExp("^" + parts.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.*?)") + "$", "s"), en, parts.join("").length]);
      }
      pats.sort((a, b) => b[2] - a[2]); // genauere Muster zuerst
      FK_DICT = dict; FK_PATTERNS = pats;
      for (const c of FK_CARDS) { c._force = true; c._render(); }
    }).catch(() => { FK_DICT_PROMISE = null; FK_DICT_FAIL = Date.now(); });
  }
  return FK_DICT_PROMISE || Promise.resolve();
}
// 📝 Ein Text auf Englisch (oder unverändert, wenn es ihn im Wörterbuch nicht gibt)
function fkT(text, depth = 0) {
  if (FK_LANG === "de" || !FK_DICT || text == null) return text;
  const raw = String(text), key = fkNorm(raw);
  if (!key || !/[A-Za-zÄÖÜäöüß]/.test(key) || FK_USER.has(key)) return raw;
  const lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0], wrap = (x) => lead + x + trail;
  if (key in FK_DICT) return wrap(FK_DICT[key]);
  for (const [rx, en] of FK_PATTERNS) {
    const m = key.match(rx);
    if (m) return wrap(en.replace(/\{(\d)\}/g, (_, i) => { const g = m[Number(i) + 1] ?? ""; return depth < 2 ? fkT(g, depth + 1) : g; }));
  }
  const m = depth < 2 && key.match(/^([^\p{L}\p{N}„“"(<]+?)\s(.+)$/u); // „🐷 Töpfe“: Zeichen vorne weg, Rest übersetzen
  if (m) { const rest = fkT(m[2], depth + 1); if (rest !== m[2]) return wrap(`${m[1]} ${rest}`); }
  return raw;
}
// 🧱 Ein Absatz mit <b>fett</b> darin wird als Ganzes übersetzt (sonst zerfällt der Satz in Stücke)
function fkBlockKey(el) {
  if (!el.firstElementChild || el.closest(FK_SKIP)) return null;
  let words = false;
  for (const n of el.childNodes) {
    if (n.nodeType === 3) { if (/[A-Za-zÄÖÜäöüß]/.test(n.data)) words = true; }
    else if (n.nodeType === 1) { if (!FK_INLINE.has(n.tagName) || n.firstElementChild || n.attributes.length) return null; }
  }
  return words ? fkNorm(el.innerHTML) : null;
}
function fkTranslateTree(root) {
  if (FK_LANG === "de" || !FK_DICT || !root) return;
  const w = document.createTreeWalker(root, 5 /* Elemente + Text */);
  let n = w.nextNode();
  while (n) {
    if (n.nodeType === 1) {
      if (n.matches(FK_SKIP)) { n = w.nextSibling() || fkNext(w); continue; }
      for (const a of FK_ATTRS) { const v = n.getAttribute(a); if (v) { const t = fkT(v); if (t !== v) n.setAttribute(a, t); } }
      const bk = fkBlockKey(n);
      if (bk) { const t = fkT(bk); if (t !== bk) { n.innerHTML = t; n = w.nextSibling() || fkNext(w); continue; } }
    } else if (n.parentElement && !n.parentElement.closest(FK_SKIP)) { const t = fkT(n.data); if (t !== n.data) n.data = t; }
    n = w.nextNode();
  }
}
function fkNext(w) { let p; while ((p = w.parentNode())) { const s = w.nextSibling(); if (s) return s; } return null; }
const fkConfirm = (t) => confirm(fkT(t));
// ✋ Alles, was die Leute selbst benannt haben, landet in FK_USER und wird nie übersetzt
function fkCollectUser(d) {
  FK_USER.clear();
  if (!d) return;
  const add = (x) => { const k = fkNorm(x ?? ""); if (k) FK_USER.add(k); };
  for (const k of ["posten", "groups", "einnahmen", "toepfe", "staende", "konten", "bookings"]) for (const it of d[k] || []) { add(it.name); add(it.note); add(it.bank); add(it.owner); }
  for (const q of d.settings?.quick || []) add(q);
  add(d.book?.title);
}
const fkLoc = () => (FK_LANG === "en" ? "en-GB" : "de-DE");
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// 🔒 Entsperrt gilt für alle Fixkosten-Karten dieser Seite, bis 🔒 angetippt wird oder 10 Minuten nichts passiert
const PIN_LOCK = { until: 0 };
const pinOpen = () => PIN_LOCK.until > Date.now();
const pinTouch = () => { if (pinOpen()) PIN_LOCK.until = Date.now() + 10 * 60 * 1000; };
// 📴 PIN ohne Netz prüfen: HA schickt einen Offline-Schlüssel (PBKDF2-SHA256), die Karte rechnet genauso nach.
// Ohne https (z. B. http://192.168…) gibt es kein crypto.subtle – dann rechnet ein kleines SHA-256 hier im Code.
const PINOFF_FAIL = "fixkosten_pinfehler";
function pinSha256(bytes) {
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const l = bytes.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n);
  m.set(bytes); m[l] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(n - 4, l * 8); dv.setUint32(n - 8, Math.floor(l / 0x20000000));
  const w = new Uint32Array(64), r = (x, c) => (x >>> c) | (x << (32 - c));
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) w[i] = (w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10))) | 0;
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  const out = new Uint8Array(32), ov = new DataView(out.buffer);
  H.forEach((v, i) => ov.setUint32(i * 4, v));
  return out;
}
function pinPbkdf2Js(pw, salt, iter) { // 🐢 Notfall ohne crypto.subtle (1 Block = 32 Byte reicht)
  let key = pw; if (key.length > 64) key = pinSha256(key);
  const ip = new Uint8Array(64).fill(0x36), op = new Uint8Array(64).fill(0x5c);
  for (let i = 0; i < key.length; i++) { ip[i] ^= key[i]; op[i] ^= key[i]; }
  const hmacf = (msg) => { const a = new Uint8Array(64 + msg.length); a.set(ip); a.set(msg, 64); const b = new Uint8Array(96); b.set(op); b.set(pinSha256(a), 64); return pinSha256(b); };
  const s1 = new Uint8Array(salt.length + 4); s1.set(salt); s1[salt.length + 3] = 1;
  let u = hmacf(s1); const t = u.slice();
  for (let i = 1; i < iter; i++) { u = hmacf(u); for (let j = 0; j < 32; j++) t[j] ^= u[j]; }
  return t;
}
async function pinPbkdf2(pin, saltHex, iter) {
  const pw = new TextEncoder().encode(String(pin)), salt = new Uint8Array((saltHex.match(/../g) || []).map((h) => parseInt(h, 16)));
  let out;
  try {
    const k = await crypto.subtle.importKey("raw", pw, "PBKDF2", false, ["deriveBits"]);
    out = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, k, 256));
  } catch (_) { out = pinPbkdf2Js(pw, salt, iter); }
  return Array.from(out, (b) => b.toString(16).padStart(2, "0")).join("");
}
// ✔ / ✘ / Wartezeit – auch offline: 5× falsch = 1 Minute Pause, danach jedes Mal doppelt so lang (höchstens 1 Stunde)
async function pinCheckOffline(off, pin) {
  const f = store.get(PINOFF_FAIL, { n: 0, until: 0 });
  if (f.until > Date.now()) return { wait: Math.ceil((f.until - Date.now()) / 1000) };
  if (!off || !off.salt || !off.hash || !off.iter) return { unknown: true };
  const ok = (await pinPbkdf2(pin, off.salt, off.iter)) === off.hash;
  if (ok) { store.put(PINOFF_FAIL, { n: 0, until: 0 }); return { ok: true }; }
  f.n = (f.n || 0) + 1;
  if (f.n >= 5) f.until = Date.now() + Math.min(3600, 60 * 2 ** (f.n - 5)) * 1000;
  store.put(PINOFF_FAIL, f);
  return { ok: false };
}
// 🎨 Farben wie bei der Einkaufsliste: jede Gruppe bekommt ihre Farbe (Streifen links + Punkt im Kopf)
const GROUP_COLORS = ["#1e88e5", "#fb8c00", "#8e24aa", "#00897b", "#e53935", "#6d4c41", "#3949ab"];
// ⚡ Schnellknöpfe: jeder bekommt automatisch eine eigene Farbe – passende Ausgaben unten tragen dieselbe.
// 🟠 Orange gibt es hier NICHT: das bleibt für Ausgaben ohne passenden Knopf (sonst sieht „PayPal - Claude“ aus wie „Bäckerei“)
const QUICK_COLORS = ["#1e88e5", "#43a047", "#8e24aa", "#e53935", "#00897b", "#6d4c41", "#3949ab", "#d81b60", "#00acc1", "#546e7a"]; // 10 gut unterscheidbare Farben (kein Orange, kein Hellgrün/Gelb)
// 🔎 Passt, wenn der Name genau so heißt ODER damit anfängt („PayPal - Claude“ → „PayPal“). Der längste passende Knopf gewinnt.
// 🎨 Feste Farbe je Knopf-NAME (nicht je Platz): Umsortieren ändert nichts. Selbst gewählte Farbe (⚙️) gewinnt.
const fkHash = (t) => { let h = 0; for (const c of t) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
function quickColors(d) {
  const own = d.settings?.quick_colors || {}, used = new Set(), out = {};
  const names = [...new Set((d.settings?.quick || []).map((q) => String(q).trim().toLowerCase()).filter(Boolean))];
  for (const n of names) if (own[n]) { out[n] = own[n]; used.add(own[n]); }
  for (const n of [...names].sort()) { // alphabetisch verteilen, damit zwei Knöpfe nicht dieselbe Farbe bekommen
    if (out[n]) continue;
    let i = fkHash(n) % QUICK_COLORS.length;
    for (let k = 0; k < QUICK_COLORS.length && used.has(QUICK_COLORS[i]); k++) i = (i + 1) % QUICK_COLORS.length;
    out[n] = QUICK_COLORS[i]; used.add(out[n]);
  }
  return out;
}
// ⚡ Symbol je Schnellknopf (wie die Kategorien der Einkaufsliste): selbst gewählt oder keins
const QUICK_ICONS = ["cart-outline", "basket-outline", "bread-slice-outline", "food-outline", "hamburger", "coffee-outline", "glass-mug-variant", "pizza", "store-outline", "shopping-outline", "package-variant-closed", "truck-delivery-outline", "credit-card-outline", "cash", "bank-transfer", "wallet-outline", "google", "gas-station-outline", "car-outline", "bus", "train", "medical-bag", "pill", "tshirt-crew-outline", "gift-outline", "gamepad-variant-outline", "movie-open-outline", "paw", "baby-carriage", "home-outline", "tools", "cellphone", "dots-horizontal"];
const qiconOf = (d, q) => { const v = d.settings?.quick_icons?.[String(q || "").trim().toLowerCase()]; return v ? (v.includes(":") ? v : "mdi:" + v) : null; };
const qcolOf = (d, q) => quickColors(d)[String(q || "").trim().toLowerCase()] || QUICK_COLORS[0];
// 🔎 Passt, wenn der Name genau so heißt ODER damit anfängt („PayPal - Claude“ → „PayPal“). Der längste passende Knopf gewinnt.
const qcol = (d, name) => {
  const k = String(name || "").trim().toLowerCase();
  let best = null, len = 0;
  (d.settings?.quick || []).forEach((q) => { const n = String(q).trim().toLowerCase(); if (n && n.length > len && (k === n || (k.startsWith(n) && !/[\p{L}\p{N}]/u.test(k[n.length])))) { best = q; len = n.length; } });
  return best == null ? null : qcolOf(d, best);
};
const fkUntil = (u) => { const [y, m] = String(u || "").split("-"); return m ? `${m}/${y}` : ""; };
const fkDay = (ts) => new Date(ts).toLocaleDateString(fkLoc(), { day: "2-digit", month: "2-digit" });
const gcol = (d, gid) => { const i = d.groups.findIndex((g) => g.id === gid); return i < 0 ? "#9e9e9e" : GROUP_COLORS[i % GROUP_COLORS.length]; };
const ic = (name) => `<ha-icon icon="mdi:${name}"></ha-icon>`;
// 📈 Preis-Verlauf: Was hat der Posten vor einem Jahr gekostet? Zählt nur dauerhafte Änderungen (Betrag unter „Bearbeiten“),
// nicht „nur diesen Monat“. Ergebnis null = in den letzten 12 Monaten nichts geändert.
const priceChange = (p, now = Date.now()) => {
  const list = (p?.prices || []).filter((x) => x && Number(x.ts) >= now - 365 * 864e5);
  if (!list.length) return null;
  const before = Number(list[0].old) || 0, after = Number(p.amount) || 0, diff = Math.round((after - before) * 100) / 100;
  if (!before || !diff) return null;
  return { before, after, diff, pct: Math.round((diff / before) * 100), ts: Number(list[list.length - 1].ts) };
};
// 🎯 Budget je Schnellknopf: Limit im Monat und was mit dem Namen diesen Monat schon ausgegeben wurde
const qbudOf = (d, q) => Number(d.settings?.quick_budgets?.[String(q || "").trim().toLowerCase()]) || 0;
const qspentOf = (d, q) => { const k = String(q || "").trim().toLowerCase(); return (d.bookings || []).filter((b) => b.month === d.month && String(b.name || "").trim().toLowerCase() === k).reduce((a, b) => a + (Number(b.amount) || 0), 0); };
// 📎 Foto vor dem Hochladen verkleinern (lange Seite max. 1600 px, JPEG) – schont Speicher und Fire TV
const FK_PDF_MAX = 2_900_000; // 📄 PDF kommt unverändert rein – größer passt nicht durch eine Home-Assistant-Nachricht
const fkSize = (n) => (Number(n) >= 1e6 ? `${(n / 1e6).toFixed(1).replace(".", FK_MONEY.dec)} MB` : `${Math.max(1, Math.round((Number(n) || 0) / 1e3))} KB`);
const fkIsPdf = (file) => file?.type === "application/pdf" || /\.pdf$/i.test(file?.name || "");
const fkReadDataUrl = (file) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^;,]*/, "data:application/pdf")); r.onerror = () => bad(r.error); r.readAsDataURL(file); });
// 📄 data-URL → Blob-Adresse (Browser zeigen PDFs aus data: nicht an)
const fkBlobUrl = (dataUrl) => { const [h, b64] = dataUrl.split(","), bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return URL.createObjectURL(new Blob([u], { type: h.slice(5, h.indexOf(";")) })); };
async function fkShrinkPhoto(file, max = 1600) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); // durchsichtige PNGs bekommen weißes Papier
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  let q = 0.82, url = c.toDataURL("image/jpeg", q);
  while (url.length > 2_800_000 && q > 0.4) { q -= 0.15; url = c.toDataURL("image/jpeg", q); }
  return url;
}

const FK_EMOJI_ICONS = {
  "🏷": "mdi:tag-outline", "✏": "mdi:pencil-outline", "✍": "mdi:account-edit-outline", "📷": "mdi:camera-outline", "📖": "mdi:book-open-variant", "➕": "mdi:plus",
  "📍": "mdi:map-marker-outline", "👁": "mdi:eye-outline", "🛒": "mdi:cart-outline", "✅": "mdi:check-circle-outline", "🔄": "mdi:sync", "🔁": "mdi:repeat",
  "⚠": "mdi:alert-outline", "📋": "mdi:clipboard-text-outline", "📊": "mdi:chart-bar", "✔": "mdi:check", "🧂": "mdi:shaker-outline", "⏳": "mdi:timer-sand",
  "⌛": "mdi:timer-sand", "🏪": "mdi:store-outline", "📧": "mdi:email-outline", "↩": "mdi:undo-variant", "⇄": "mdi:swap-horizontal",
  "🤷": "mdi:map-marker-question-outline", "🕒": "mdi:clock-outline", "💡": "mdi:lightbulb-outline", "🧾": "mdi:receipt-text-outline", "🎉": "mdi:party-popper",
  "👥": "mdi:account-group-outline", "👪": "mdi:account-multiple-outline", "👤": "mdi:account-outline", "⏲": "mdi:pot-steam-outline", "⏱": "mdi:timer-outline",
  "🧲": "mdi:magnet", "🗓": "mdi:calendar-month-outline", "📅": "mdi:calendar-outline", "🚫": "mdi:cancel", "🥫": "mdi:food-variant", "📈": "mdi:chart-line",
  "🧽": "mdi:delete-sweep-outline", "🧹": "mdi:broom", "💣": "mdi:nuke", "🔧": "mdi:wrench-outline", "📝": "mdi:note-text-outline", "⭐": "mdi:star-outline",
  "⌨": "mdi:keyboard-outline", "🗞": "mdi:newspaper-variant-outline", "🖼": "mdi:image-outline", "🔒": "mdi:lock-outline", "🔓": "mdi:lock-open-variant-outline",
  "📦": "mdi:package-variant-closed", "🔥": "mdi:fire", "🤖": "mdi:robot-happy-outline", "🔠": "mdi:format-size", "⚙": "mdi:cog-outline", "🗂": "mdi:shape-outline",
  "🗺": "mdi:map-outline", "🧠": "mdi:brain", "🗣": "mdi:microphone-outline", "🌐": "mdi:web", "🍽": "mdi:silverware-fork-knife", "📄": "mdi:file-document-outline",
  "🧮": "mdi:calculator-variant-outline", "🔊": "mdi:volume-high", "📳": "mdi:vibrate", "🎌": "mdi:flag-outline", "👋": "mdi:hand-wave-outline", "🔐": "mdi:key-outline",
  "📏": "mdi:ruler", "✖": "mdi:close", "🗑": "mdi:delete-outline", "▥": "mdi:barcode", "🧩": "mdi:puzzle-outline", "🧰": "mdi:toolbox-outline", "🔢": "mdi:numeric", "🎨": "mdi:palette-outline", "🔀": "mdi:shuffle-variant", "✓": "mdi:check", "🍕": "mdi:pizza", "🍝": "mdi:pasta", "🥔": "mdi:food-variant", "🥚": "mdi:egg-outline", "🥦": "mdi:carrot", "🍗": "mdi:food-drumstick-outline", "🐟": "mdi:fish", "🍲": "mdi:pot-steam-outline", "💨": "mdi:weather-windy", "🍰": "mdi:cake-variant-outline", "🎛": "mdi:tune-variant", "💾": "mdi:content-save-outline", "🩺": "mdi:stethoscope", "📱": "mdi:cellphone", "🧪": "mdi:flask-outline", "👨‍🍳": "mdi:chef-hat", "🛍": "mdi:shopping-outline", "🪟": "mdi:window-open-variant", "✨": "mdi:creation-outline", "👆": "mdi:gesture-tap", "💳": "mdi:credit-card-outline", "🙏": "mdi:hand-heart-outline", "🐙": "mdi:github", "🐞": "mdi:bug-outline", "🔍": "mdi:magnify", "📥": "mdi:tray-arrow-down", "🕘": "mdi:history", "🌓": "mdi:theme-light-dark", "🛡": "mdi:shield-outline",
};
// 🎨 Farben zu den Symbolen (damit es nicht trist wird): nur außerhalb von Knöpfen/Links, dort gilt die Schriftfarbe des Knopfes
const FK_EMOJI_COLORS = {
  "🧹": "#fb8c00", "✍": "#5c6bc0", "📍": "#e53935", "🏷": "#d81b60", "🛒": "#43a047", "✅": "#43a047", "⚠": "#f9a825", "🔧": "#607d8b", "🥫": "#8d6e63",
  "🧾": "#3949ab", "📖": "#1e88e5", "⭐": "#f9a825", "🔒": "#546e7a", "🔓": "#546e7a", "📷": "#1e88e5", "📝": "#6d4c41", "✏": "#6d4c41", "💡": "#f9a825",
  "🎉": "#ab47bc", "🔥": "#ef6c00", "🕒": "#546e7a", "🌐": "#1e88e5", "🔊": "#1e88e5", "📊": "#00897b", "🧂": "#8d6e63", "🏪": "#43a047", "📧": "#1e88e5",
  "🔄": "#1e88e5", "🔁": "#1e88e5", "📋": "#1e88e5", "🗓": "#43a047", "📅": "#43a047", "👥": "#8e24aa", "👪": "#8e24aa", "👤": "#8e24aa", "🧲": "#e53935",
  "🚫": "#e53935", "🗑": "#e53935", "💣": "#b71c1c", "🧽": "#fb8c00", "📈": "#00897b", "🗞": "#d81b60", "🤖": "#5e35b1", "🧠": "#5e35b1", "🤷": "#78909c",
  "⏳": "#fb8c00", "⌛": "#fb8c00", "↩": "#1e88e5", "⇄": "#1e88e5", "🔠": "#546e7a", "🗂": "#fb8c00", "🗺": "#43a047", "🗣": "#1e88e5", "📦": "#8d6e63",
  "🍽": "#fb8c00", "📄": "#546e7a", "🧮": "#00897b", "📳": "#546e7a", "🎌": "#e53935", "👋": "#fb8c00", "🔐": "#546e7a", "📏": "#546e7a", "🧪": "#8e24aa",
  "👨‍🍳": "#e53935", "🛍": "#43a047", "🪟": "#1e88e5", "✨": "#f9a825", "👆": "#1e88e5", "💳": "#00acc1", "🙏": "#ec407a", "🐞": "#e53935", "🔍": "#546e7a",
  "📥": "#1e88e5", "🕘": "#546e7a", "🌓": "#546e7a", "🛡": "#455a64", "⌨": "#546e7a", "🖼": "#1e88e5", "⏲": "#ef6c00", "⏱": "#26a69a", "▥": "#6d4c41", "🍝": "#f9a825", "🥔": "#8d6e63", "🥚": "#fbc02d", "🥦": "#43a047", "🍗": "#bf6b3a", "🐟": "#1e88e5", "🍲": "#ef6c00", "💨": "#546e7a", "🧩": "#8e24aa", "🧰": "#546e7a", "🔢": "#1e88e5", "🎨": "#ec407a", "🔀": "#1e88e5",
};
// 🧩 Farben der großen Gruppen-Kästchen in den Einstellungen (Emoji der Gruppe → Farbe)
const FK_GEM_COLORS = { "🧮": "#00897b", "📋": "#1e88e5", "🎛": "#8e24aa", "💾": "#43a047", "🩺": "#e53935", "👁": "#00897b", "📱": "#3949ab" };

// 🐷 Extra-Symbole nur für die Fixkosten
Object.assign(FK_EMOJI_ICONS, { "🐷": "mdi:piggy-bank-outline", "🏦": "mdi:bank-outline", "💵": "mdi:cash", "➖": "mdi:minus", "💰": "mdi:cash-multiple" });
Object.assign(FK_EMOJI_COLORS, { "🐷": "#e91e63", "🏦": "#1e88e5", "💵": "#43a047", "💰": "#43a047" });
const FK_EMOJI_RX = new RegExp("^\\s*(" + Object.keys(FK_EMOJI_ICONS).sort((a, b) => b.length - a.length).join("|") + ")\\uFE0F?(?=\\s|$)\\s*", "u");
const FK_ICON_PARENTS = "button,h2,h3,h4,summary,legend,label,b,span,li,a,small,p,.lbl,.ic";
const FK_ICON_SKIP = "option,select,textarea,input,ha-icon,style,script,[data-noicon]";
// 🎛️ Wie bei der Einkaufsliste: Emoji vorn an Knöpfen/Überschriften → Linien-Symbol (sieht auf jedem Gerät gleich aus)
function fkIconizeTree(root) {
  if (!root) return;
  const nodes = []; const w = document.createTreeWalker(root, 4 /* Text */); let n; while ((n = w.nextNode())) nodes.push(n);
  for (const t of nodes) {
    const p = t.parentElement;
    if (!p || !p.matches(FK_ICON_PARENTS) || p.closest(FK_ICON_SKIP)) continue; // eigene Namen bekommen data-noicon
    let first = p.firstChild; // das Emoji muss ganz vorn stehen
    while (first && first !== t && ((first.nodeType === 3 && !first.data.trim()) || (p.tagName === "LABEL" && first.nodeType === 1 && first.matches("input")))) first = first.nextSibling;
    if (first !== t) continue;
    const m = FK_EMOJI_RX.exec(t.data);
    if (!m) continue;
    const key = m[1];
    const ic = document.createElement("ha-icon");
    ic.setAttribute("icon", FK_EMOJI_ICONS[key]);
    ic.dataset.eli = "1";
    const gem = p.classList.contains("gem"); // großes Kästchen in den Einstellungen: farbiger Grund, weißes Symbol
    const plain = !gem && !p.closest("button,a,.tgl,.swline"); // Knöpfe und Links behalten ihre Schriftfarbe
    const flex = /flex/.test(getComputedStyle(p).display || "");
    ic.style.cssText = `--mdc-icon-size:${gem ? "1.25em" : "1.2em"};vertical-align:-.22em;flex:none;${flex || gem ? "" : "margin-right:.3em;"}${plain && FK_EMOJI_COLORS[key] ? `color:${FK_EMOJI_COLORS[key]};` : ""}`;
    if (gem) { p.style.setProperty("background", FK_GEM_COLORS[key] || FK_EMOJI_COLORS[key] || "#607d8b"); p.style.color = "#fff"; }
    const rest = t.data.slice(m[0].length);
    t.data = rest;
    if (p.tagName === "LABEL") { const wrap = document.createElement("span"); p.insertBefore(wrap, t); wrap.append(ic, t); }
    else p.insertBefore(ic, t);
  }
}

// 🧮 Taschenrechner: rechnet „12,50 + 3 × 2“ selbst aus (Punkt vor Strich, % = geteilt durch 100). Kein eval – sicher.
function calcEval(expr) {
  const src = String(expr || "").replace(/\s/g, "");
  if (!src) return null;
  const toks = src.match(/\d+(?:[.,]\d*)?|[-+×÷%−]/g);
  if (!toks || toks.join("") !== src) return null;
  const out = [], ops = [];
  const prec = { "+": 1, "−": 1, "-": 1, "×": 2, "÷": 2 };
  const apply = () => {
    const o = ops.pop(), b = out.pop(), a = out.pop();
    if (a === undefined || b === undefined) throw new Error("x");
    out.push(o === "+" ? a + b : o === "×" ? a * b : o === "÷" ? (b === 0 ? NaN : a / b) : a - b);
  };
  let expectNum = true, sign = 1;
  try {
    for (const t of toks) {
      if (/\d/.test(t)) { out.push(sign * Number(t.replace(",", "."))); sign = 1; expectNum = false; }
      else if (t === "%") { if (expectNum) return null; out.push(out.pop() / 100); }
      else if (expectNum && (t === "−" || t === "-")) sign = -sign;
      else if (expectNum) return null;
      else { while (ops.length && prec[ops[ops.length - 1]] >= prec[t]) apply(); ops.push(t); expectNum = true; }
    }
    if (expectNum) return null;
    while (ops.length) apply();
  } catch (_) { return null; }
  const r = out[0];
  return out.length === 1 && Number.isFinite(r) ? Math.round(r * 100) / 100 : null;
}
const numDe = (v) => (FK_MONEY.dec === "," ? String(v).replace(".", ",") : String(v)); // ✍️ Zahl fürs Eingabefeld, passend zur Währung
// 📋 Text kopieren – mit Ersatzweg wie bei der Einkaufsliste, falls das Handy die Zwischenablage sperrt (z. B. in der HA-App oder ohne https)
function fkCopy(text, inp) {
  const old = () => {
    try {
      let tmp = null;
      if (!inp) { tmp = document.createElement("textarea"); tmp.value = text; tmp.setAttribute("readonly", ""); tmp.style.cssText = "position:fixed;opacity:0;top:0;left:0"; document.body.appendChild(tmp); }
      (inp || tmp).select();
      document.execCommand?.("copy");
      tmp?.remove();
    } catch (_) { /* egal */ }
  };
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).catch(old);
  old();
  return Promise.resolve();
}

// ---------------------------------------------------------------- 🧮 Rechnen (genau wie in manager.py)
// 💳 Ratenzahlung: „until“ = letzter Monat (JJJJ-MM). Danach zählt der Posten nicht mehr mit.
const ratesLeft = (d, it) => { if (!it.until) return null; const [y, m] = String(d.month || monthKey()).split("-").map(Number), [uy, um] = it.until.split("-").map(Number); return (uy - y) * 12 + (um - m) + 1; };
function countsThisMonth(d, it) {
  if (it.active === false) return false;
  if (d.skip?.[it.id]) return false; // ⏭️ diesen Monat ausgesetzt – zählt nirgends mit, keine Warnung
  return !!d.overdue?.[it.id] || dueThisMonth(d, it); // ⚠️ alte Schuld zählt immer, auch nach der letzten Rate oder dem Vertragsende
}
// 📅 Ist der Posten laut Raten, Vertrag und „Nur in diesen Monaten“ in diesem Monat selbst dran (ohne alte Schuld)?
function dueThisMonth(d, it) {
  if (it.until && ratesLeft(d, it) < 1) return false;
  if (it.cancelled && it.contract_end && String(d.month || monthKey()) > String(it.contract_end).slice(0, 7)) return false; // ✂️ gekündigt: nach dem letzten Laufzeit-Monat ist Schluss
  const m = it.months || [];
  return !m.length || m.includes(Number(String(d.month || monthKey()).slice(5, 7)));
}
// ⏰ Kündigungs-Wecker (genau wie cancel_info/cancel_soon in manager.py): „Läuft bis“ minus Kündigungsfrist = letzter Kündigungstag.
// Verpasst? Dann verlängert sich der Vertrag um „Verlängerung“ Monate (Standard 12) und der Wecker fängt von vorne an.
const FK_CANCEL_DAYS = 30;
const fkAddMonths = (t, n) => { const y = t.getFullYear(), m = t.getMonth() + n, last = new Date(y, m + 1, 0).getDate(); return new Date(y, m, Math.min(t.getDate(), last)); };
const fkIso = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
function fkCancelInfo(it, now = new Date()) {
  if (!it.contract_end || it.notice == null || it.notice === "") return null;
  const [y, m, dd] = String(it.contract_end).split("-").map(Number);
  if (!y || !m || !dd) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()), renew = Number(it.renew ?? 12) || 0, notice = Number(it.notice) || 0;
  let end = new Date(y, m - 1, dd), dl = fkAddMonths(end, -notice);
  for (let i = 0; i < 600 && dl < today && renew > 0 && !it.cancelled; i++) { end = fkAddMonths(end, renew); dl = fkAddMonths(end, -notice); }
  return { end: fkIso(end), deadline: fkIso(dl), days: Math.round((dl - today) / 86400000) };
}
function cancelSoon(d, now = new Date()) {
  if (d.settings?.cancel_on === false) return [];
  return (d.posten || []).filter((p) => !p.cancelled && p.active !== false).map((p) => ({ id: p.id, name: p.name, group: p.group, amount: p.amount, ...(fkCancelInfo(p, now) || { days: -1 }) }))
    .filter((x) => x.deadline && x.days >= 0 && x.days <= FK_CANCEL_DAYS).sort((a, b) => (a.deadline < b.deadline ? -1 : 1));
}
const fkL = (de, en) => (FK_LANG === "en" ? en : de); // Texte mit Zahlen gleich zweisprachig (das Wörterbuch kann keine Zahlen)
const fkDmy = (iso) => { const [y, m, dd] = String(iso || "").split("-"); return dd ? `${dd}.${m}.${y}` : ""; };
// 🗓️ „Neuen Monat starten“ (Gehaltstag): ab dem 20. darf man den nächsten Monat schon von Hand anfangen – einmal pro Monat
const FK_NEW_MONTH_DAY = 20;
const MONTHS_LONG = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const MONTHS_LONG_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const fkNextMonth = (key) => { const [y, m] = String(key || monthKey()).split("-").map(Number); return `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`; };
const fkMonthName = (key) => (FK_LANG === "en" ? MONTHS_LONG_EN : MONTHS_LONG)[Number(String(key).slice(5, 7)) - 1] || "";
const fkAhead = (d, now = new Date()) => String(d.month || "") > monthKey(now); // 🗓️ nächster Monat läuft schon (von Hand vorgezogen)
// ⚠️ Alte Schuld eines überfälligen Postens (steht nur extra in overdue_sum, wenn sie vom gespeicherten Preis abweicht)
const pdebt = (d, p) => (d.overdue?.[p.id] ? d.overdue_sum?.[p.id] ?? p.amount : 0);
// 💶 Normaler Betrag in diesem Monat: der gespeicherte – bei Überfälligem die alte Schuld, plus der Monat selbst, wenn der Posten wieder dran ist
const pnorm = (d, p) => (d.overdue?.[p.id] ? fkR2(pdebt(d, p) + (dueThisMonth(d, p) ? p.amount : 0)) : p.amount);
// 💶 Betrag eines Postens in diesem Monat: Sonderpreis (nur dieser Monat) oder der normale
function pamt(d, p) { const v = d.month_price?.[p.id]; return v == null ? pnorm(d, p) : v; }
// ⚠️ „Abbuchung fehlt?“ (genau wie late_items in manager.py): fester Tag + 5 Tage vorbei und noch kein Haken.
// Am 31. im 30-Tage-Monat zählt der letzte Tag des Monats.
const FK_LATE_DAYS = 5;
const fkLastDay = (now = new Date()) => new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
// ⚠️ Ausgaben, die seit 5 Tagen (oder länger) „noch nicht abgebucht“ sind (genau wie late_bookings in manager.py)
function lateBookings(d, now = Date.now()) {
  if (d.settings?.late_on === false) return [];
  return (d.bookings || []).filter((b) => !b.cleared && b.ts && now - b.ts >= FK_LATE_DAYS * 86400000)
    .map((b) => ({ id: b.id, name: b.name, amount: b.amount, days: Math.floor((now - b.ts) / 86400000) }));
}
function lateItems(d, now = new Date()) {
  if (d.settings?.late_on === false || fkAhead(d, now)) return []; // 🗓️ im vorgezogenen Monat kann noch nichts fehlen
  const today = now.getDate(), last = fkLastDay(now);
  const rd = d.month === monthKey(now) ? Number(d.reset_day) || 0 : 0; // ↩️ von Hand zurückgesetzt: Tage bis dahin warnen diesen Monat nicht (Marco)
  return d.posten.filter((p) => p.day && countsThisMonth(d, p) && !d.paid?.[p.id]?.paid && Math.min(Number(p.day), last) > rd && today >= Math.min(Number(p.day), last) + FK_LATE_DAYS)
    .map((p) => ({ id: p.id, name: p.name, day: Number(p.day), amount: pamt(d, p), group: p.group }));
}
function summary(d) {
  const today = fkAhead(d) ? 0 : new Date().getDate(); // 🗓️ vorgezogener Monat: noch nichts „jetzt fällig“
  const groups = [...(d.groups || [])]; // ⠿ Reihenfolge wie in der Liste
  const paid = d.paid || {};
  let fixTotal = 0, fixOpen = 0, next = null;
  const gi = groups.map((g) => {
    const items = d.posten.filter((p) => p.group === g.id && countsThisMonth(d, p));
    const open = items.filter((p) => !paid[p.id]?.paid);
    const total = items.reduce((s, p) => s + pamt(d, p), 0), openSum = open.reduce((s, p) => s + pamt(d, p), 0);
    const due = today >= (g.start_day || 1);
    fixTotal += total; fixOpen += openSum;
    if (open.length && !next) next = { name: open[0].name, amount: pamt(d, open[0]), group: g.name, start_day: g.start_day, due };
    return { ...g, due, total, open: openSum, count: items.length, done: items.length - open.length };
  });
  const known = new Set(groups.map((g) => g.id));
  for (const p of d.posten) if (!known.has(p.group) && countsThisMonth(d, p)) { fixTotal += pamt(d, p); if (!paid[p.id]?.paid) fixOpen += pamt(d, p); }
  const incomeTotal = d.einnahmen.filter((e) => countsThisMonth(d, e)).reduce((s, e) => s + e.amount, 0);
  const k = d.konto || {};
  const bookingsOpen = d.bookings.filter((b) => !b.cleared).reduce((s, b) => s + b.amount, 0);
  const bookingsMonth = d.bookings.filter((b) => b.month === d.month).reduce((s, b) => s + b.amount, 0);
  const pots = d.toepfe.reduce((s, t) => s + t.amount, 0);
  const debts = d.staende.filter((x) => x.dir !== "get").reduce((s, x) => s + x.amount, 0); // 🧾 ich muss zahlen
  const claims = d.staende.filter((x) => x.dir === "get").reduce((s, x) => s + x.amount, 0); // 💚 ich bekomme
  const available = (k.balance || 0) - fixOpen - bookingsOpen - (d.settings?.debts_subtract ? debts - claims : 0); // 🧾 Schalter: rot ab, grün dazu
  return {
    month: d.month, today, available, balance: k.balance || 0, balance_updated: k.updated || 0,
    fix_total: fixTotal, fix_open: fixOpen, fix_paid: fixTotal - fixOpen, income_total: incomeTotal, surplus: incomeTotal - fixTotal,
    bookings_open: bookingsOpen, bookings_month: bookingsMonth, pots_total: pots, debts, claims, total: pots + available,
    warn: d.settings?.warn_enabled !== false && available < (d.settings?.warn_below || 0), pots_lent: d.toepfe.reduce((x, t) => x + (Number(t.lent) || 0), 0), next, groups: gi,
    late: lateItems(d), late_bookings: lateBookings(d), cancel: cancelSoon(d),
  };
}
// 🔢 1.0.7-beta.5: Tage immer zweistellig („am 02.“ statt „am 2.“ – Marco)
const fkDD = (n) => String(Number(n) || 0).padStart(2, "0");
// 📅 1.0.7-beta.5: nach festem Tag sortieren, ohne Tag hinten (wie manager._sort_by_day) – Posten jede Gruppe für sich
function fkSortDay(list, isPosten, group, last) { // last = id, die gerade ihren Tag verloren hat → ganz hinten
  const groups = isPosten ? (group !== undefined ? [group] : [...new Set(list.map((x) => x.group))]) : [null];
  for (const g of groups) {
    const idx = list.map((x, i) => (!isPosten || x.group === g ? i : -1)).filter((i) => i >= 0);
    const items = idx.map((i) => list[i]).map((x, n) => ({ x, n })).sort((a, b) => (a.x.day ? Number(a.x.day) : a.x.id === last ? 100 : 99) - (b.x.day ? Number(b.x.day) : b.x.id === last ? 100 : 99) || a.n - b.n).map((o) => o.x);
    idx.forEach((i, n) => { list[i] = items[n]; });
  }
  return list;
}
// 📊 1.0.7-beta.5: Ausgaben nach „Wofür?“ zusammenzählen (Groß/klein egal, erster Name gewinnt)
function fkSpentBy(bookings, month) {
  const m = new Map();
  for (const b of bookings || []) {
    if (month && b.month !== month) continue;
    const name = String(b.name || "").trim() || "?", k = name.toLowerCase(), r = m.get(k) || { name, amount: 0 };
    r.amount += Number(b.amount) || 0; m.set(k, r);
  }
  return m;
}
const fkR2 = (v) => Math.round(v * 100) / 100;
// 💡 1.0.7-beta.6: Vorschläge beim Tippen in „Wofür?“ (wie die Einkaufsliste) – lernt aus deinen Ausgaben, nichts extra gespeichert.
// Quellen: Ausgaben (alle, die die Karte noch hat), Jahres-Zählung je Monat (history[].spent) und die Schnellknöpfe.
// Treffer: Name enthält das Getippte (Wortanfang zuerst); sonst „ungefähr“ (alle Buchstaben in der Reihenfolge, z. B. „mcdonals“). Höchstens 5, häufigste und neueste oben.
// Ohne Betrag (Marco 18.12.: nur der Name, danach springt der Cursor ins leere Betragsfeld).
function fkSuggest(d, text, max = 5) {
  const q = String(text || "").trim().toLowerCase();
  if (q.length < 2) return [];
  const all = new Map(), add = (name, n, ts) => {
    const nm = String(name || "").trim(); if (!nm || nm === "…" || nm === "?") return;
    const k = nm.toLowerCase(), r = all.get(k) || { name: nm, n: 0, ts: 0 };
    r.n += n; r.ts = Math.max(r.ts, Number(ts) || 0); all.set(k, r);
  };
  for (const b of d?.bookings || []) add(b.name, 1, b.ts);
  for (const x of d?.history || []) for (const nm of Object.keys(x.spent || {})) add(nm, 1, 0);
  for (const nm of d?.settings?.quick || []) add(nm, 0.5, 0);
  const sub = (k) => { let i = 0; for (const ch of k) if (ch === q[i]) i++; return i >= q.length; };
  const out = [];
  for (const [k, r] of all) {
    if (k === q) continue; // steht schon genau so da
    const at = k.indexOf(q);
    if (at >= 0) out.push({ ...r, at, len: q.length, word: at === 0 || !/[\p{L}\p{N}]/u.test(k[at - 1]), fuzzy: false });
    else if (q.length >= 3 && sub(k)) out.push({ ...r, at: -1, len: 0, word: false, fuzzy: true });
  }
  out.sort((a, b) => a.fuzzy - b.fuzzy || b.word - a.word || b.n - a.n || b.ts - a.ts || a.name.localeCompare(b.name));
  return out.slice(0, max);
}
// 📅 Nächste 30 Tage (1.0.7-beta.1): was wann abgeht (und reinkommt) – auch über den Monatswechsel.
// Laufender Monat = mit Haken, Sonderpreis und „aussetzen“; die Monate danach = gespeicherter Preis, ohne Haken.
// Offene Posten, deren Tag schon vorbei ist, stehen bei „heute“ (genau wie bei der Kurve). Einnahmen, deren Tag vorbei ist, fehlen (sind meist schon da).
// Einnahmen haben nur ein Info-Datum: die erste Zahl mit Punkt („30.01.2026“ → 30., „monatlich am 1.“ → 1.); ohne Zahl = nicht drin.
const fkIncDay = (t) => { const m = String(t || "").match(/(\d{1,2})\./); const n = m ? Number(m[1]) : 0; return n >= 1 && n <= 31 ? n : 0; };
// 📅 Fester Tag der Einnahme (1.0.7-beta.3), sonst wie bisher aus dem Info-Datum
const fkIncDayOf = (e) => { const n = Number(e?.day); return n >= 1 && n <= 31 ? n : fkIncDay(e?.date); };
const FK_RECV_EARLY = 10;
function fkPlan(d, now = new Date(), days = 30) {
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), end = new Date(t0); end.setDate(end.getDate() + days - 1);
  const rows = [], groups = d.groups || [], withInc = d.settings?.plan_income !== false;
  let noDay = 0, mk = d.month || monthKey(now);
  const at = (key, day) => { const [y, m] = key.split("-").map(Number); return new Date(y, m - 1, Math.min(day, new Date(y, m, 0).getDate())); };
  for (let i = 0; i < 3; i++, mk = fkNextMonth(mk)) {
    const first = i === 0, dm = first ? d : { ...d, month: mk, skip: {}, month_price: {}, overdue: {} };
    for (const p of d.posten || []) {
      if (!countsThisMonth(dm, p) || (first && d.paid?.[p.id]?.paid)) continue;
      const day = p.day ? Number(p.day) : Number(groups.find((g) => g.id === p.group)?.start_day || 1);
      let dt = at(mk, day), late = false;
      if (dt < t0) { if (!first) continue; dt = t0; late = true; }
      if (dt <= end) rows.push({ date: dt, name: p.name, amount: -(first ? pamt(d, p) : p.amount), kind: "fix", late, id: p.id });
    }
    if (!withInc) continue;
    for (const e of d.einnahmen || []) {
      if (!countsThisMonth(dm, e)) continue;
      const day = fkIncDayOf(e);
      const rec = first && d.received?.[e.id];
      if (!day) { if (first && !rec?.paid) noDay++; continue; }
      const dt = at(mk, day);
      // ✅ Haken zählt nur, wenn er höchstens FK_RECV_EARLY Tage vor dem Tag gesetzt wurde – sonst gehört er zur Zahlung davor
      // (Lohn am 27.11. abgehakt + „Neuen Monat starten“ → der Lohn am 27.12. kommt trotzdem noch)
      if (rec?.paid && !(rec.ts && rec.ts < dt.getTime() - FK_RECV_EARLY * 864e5)) continue;
      if (dt < t0) continue; // 💵 schon vorbei = meist längst auf dem Konto (Einnahmen-Haken sind nur Info) – nicht doppelt zählen
      if (dt <= end) rows.push({ date: dt, name: e.name, amount: Number(e.amount) || 0, kind: "inc", late: false, id: e.id });
    }
  }
  const open = (d.bookings || []).filter((b) => !b.cleared), openSum = open.reduce((a, b) => a + (Number(b.amount) || 0), 0);
  if (openSum) rows.push({ date: t0, name: `${open.length}`, amount: -openSum, kind: "book", late: false });
  if (d.settings?.cancel_on !== false) for (const p of d.posten || []) { // ⏰ letzter Kündigungstag steht mit drin (ohne Betrag)
    const ci = p.cancelled || p.active === false ? null : fkCancelInfo(p, now);
    if (!ci || ci.days < 0 || ci.days >= days) continue;
    const [y, m, dd] = ci.deadline.split("-").map(Number);
    rows.push({ date: new Date(y, m - 1, dd), name: p.name, amount: 0, kind: "cancel", late: false, id: p.id });
  }
  rows.sort((a, b) => a.date - b.date || (a.amount > 0) - (b.amount > 0) || a.name.localeCompare(b.name));
  const out = fkR2(-rows.filter((r) => r.amount < 0).reduce((a, r) => a + r.amount, 0)), inc = fkR2(rows.filter((r) => r.amount > 0).reduce((a, r) => a + r.amount, 0));
  const bal = Number(d.konto?.balance) || 0;
  return { rows, out, inc, start: t0, end, balance: bal, after: fkR2(bal - out + inc), noDay, withInc };
}
// Eine Änderung schon mal hier anwenden (damit man sofort sieht, was passiert – auch ohne Netz)
const KIND = { posten: "posten", einnahme: "einnahmen", topf: "toepfe", stand: "staende", konto: "konten", gruppe: "groups" };
function applyLocal(d, op) {
  const t = op.type;
  const [kind, verb] = t.split("_");
  if (KIND[kind] && verb === "save") {
    const list = d[KIND[kind]], it = op.item || {};
    const old = it.id && list.find((x) => x.id === it.id);
    const next = { ...(old || { id: it.id || op.op_id, active: true, months: [], pay: "keine", group: d.groups[0]?.id }), ...it };
    if ("amount" in it && kind !== "konto") next.amount = Math.abs(parseMoney(it.amount)) || 0;
    const was = old ? `${old.day || ""}|${old.group || ""}` : null;
    if (old) Object.assign(old, next); else list.push(next);
    if ((kind === "posten" || kind === "einnahme") && "day" in it && was !== `${next.day || ""}|${next.group || ""}`) fkSortDay(list, kind === "posten", kind === "posten" ? next.group : undefined, next.day ? undefined : next.id); // 📅 Tag gespeichert = an die richtige Stelle
  } else if (KIND[kind] && verb === "delete") {
    d[KIND[kind]] = d[KIND[kind]].filter((x) => x.id !== op.id);
    if (d.month_price) delete d.month_price[op.id];
    if (d.skip) delete d.skip[op.id];
    if (d.overdue) delete d.overdue[op.id];
    if (d.overdue_sum) delete d.overdue_sum[op.id];
  } else if (t === "posten_skip") { // ⏭️ Diesen Monat aussetzen (value false = doch abbuchen)
    if (op.month && op.month !== d.month) return;
    d.skip = d.skip || {};
    if (op.value === false) delete d.skip[op.id]; else d.skip[op.id] = op.ts || Date.now();
  } else if (t === "posten_month") { // 💶 Preis nur für diesen Monat
    if (op.month && op.month !== d.month) return;
    d.month_price = d.month_price || {};
    if (op.amount == null || String(op.amount).trim() === "") delete d.month_price[op.id]; else d.month_price[op.id] = Math.abs(parseMoney(op.amount)) || 0;
  } else if (t === "paid") {
    if (!op.month || op.month === d.month) d.paid[op.id] = { paid: !!op.value, ts: op.ts }; // ⚠️ „überfällig“ bleibt bis zum Monatswechsel gemerkt (Haken rücknehmbar)
  } else if (t === "received") {
    d.received = d.received || {};
    if (!op.month || op.month === d.month) d.received[op.id] = { paid: !!op.value, ts: op.ts };
  } else if (t === "reset_checks" && op.new_month) { // 🗓️ Neuen Monat starten (Rückblick rechnet Home Assistant)
    if (fkAhead(d)) return;
    const marks = d.overdue || {}, sums = d.overdue_sum || {}, over = {}, oSum = {}; // ⚠️ genau wie _carry_overdue in manager.py
    for (const p of d.posten) {
      if (d.paid?.[p.id]?.paid) continue; // bezahlte fliegen erst jetzt raus
      const n = new Set(p.months || []).size, seasonal = n > 0 && n < 12;
      if (countsThisMonth(d, p) && (marks[p.id] || seasonal)) {
        const v = fkR2(pamt(d, p));
        over[p.id] = marks[p.id] || d.month;
        if (v !== fkR2(p.amount)) oSum[p.id] = v;
      } else if (marks[p.id]) { over[p.id] = marks[p.id]; if (p.id in sums) oSum[p.id] = sums[p.id]; } // pausiert oder ausgesetzt
    }
    d.overdue = over; d.overdue_sum = oSum;
    d.month = fkNextMonth(d.month); d.paid = {}; d.month_price = {}; d.skip = {}; d.reset_day = 0;
  } else if (t === "reset_checks") { if (op.scope !== "received") { d.paid = {}; d.month_price = {}; d.skip = {}; d.reset_day = fkAhead(d) ? 0 : new Date().getDate(); } if (op.scope !== "paid") d.received = {}; } // ↩️ scope: nur Fixkosten (mit Sonderpreisen + Aussetzen) / nur Einnahmen
  else if (t === "konto") {
    if ("balance" in op) { d.konto.balance = parseMoney(op.balance); d.konto.updated = op.ts; }
  } else if (t === "booking_add") {
    if (d.bookings.some((b) => b.id === op.op_id)) return; // schon bei HA angekommen
    d.bookings.push({ id: op.op_id, name: op.name, amount: parseMoney(op.amount), ts: op.ts, month: [monthKey(new Date(op.ts)), String(d.month || "")].sort().pop(), cleared: false, waiting: true }); // 🗓️ nach „Neuen Monat starten“ schon im neuen Monat
  } else if (t === "booking_clear") { const b = d.bookings.find((x) => x.id === op.id); if (b) b.cleared = !!op.value; }
  else if (t === "booking_edit") { const b = d.bookings.find((x) => x.id === op.id); if (b) { if ("name" in op) b.name = op.name; if ("amount" in op) b.amount = parseMoney(op.amount); } }
  else if (t === "sort_day") { if (op.kind === "posten" || op.kind === "einnahme") fkSortDay(d[KIND[op.kind]], op.kind === "posten"); }
  else if (t === "topf_move") { // 🔀 Umbuchen von Topf zu Topf
    const a = d.toepfe.find((x) => x.id === op.id), z = d.toepfe.find((x) => x.id === op.to), v = Math.abs(parseMoney(op.amount)) || 0;
    if (a && v && op.to === "bar") { a.amount = fkR2((Number(a.amount) || 0) - v); a.updated = op.ts || Date.now(); } // 💶 bar raus, Konto bleibt
    else if (a && v && op.to === "konto") { a.amount = fkR2((Number(a.amount) || 0) - v); a.updated = op.ts || Date.now(); d.konto.balance = fkR2((Number(d.konto.balance) || 0) + v); } // 🏦 aufs Konto
    else if (a && z && a !== z && v) { a.amount = fkR2((Number(a.amount) || 0) - v); z.amount = fkR2((Number(z.amount) || 0) + v); a.updated = z.updated = op.ts || Date.now(); }
  }
  else if (t === "topf_take" || t === "topf_return") {
    const p = d.toepfe.find((x) => x.id === op.id), v = Math.abs(parseMoney(op.amount)) || 0;
    if (p && v) { p.updated = op.ts || Date.now(); p.amount = Math.round(((Number(p.amount) || 0) + (t === "topf_take" ? -v : v)) * 100) / 100; p.lent = Math.max(0, Math.round(((Number(p.lent) || 0) + (t === "topf_take" ? v : -v)) * 100) / 100); }
  }
  else if (t === "topf_keep") { const p = d.toepfe.find((x) => x.id === op.id); if (p) { p.lent = 0; p.updated = op.ts || Date.now(); } }
  else if (t === "booking_delete") d.bookings = d.bookings.filter((x) => x.id !== op.id);
  else if (t === "restore") {
    const key = op.kind === "booking" ? "bookings" : KIND[op.kind];
    if (key && op.item?.id && !d[key].some((x) => x.id === op.item.id)) d[key].splice(Math.min(op.index ?? d[key].length, d[key].length), 0, { ...op.item });
  }
  else if (t === "order" && KIND[op.kind]) {
    const key = KIND[op.kind], pos = new Map((op.ids || []).map((x, i) => [x, i]));
    d[key] = d[key].map((x, i) => [x, i]).sort((a, b) => (pos.get(a[0].id) ?? 1e6 + a[1]) - (pos.get(b[0].id) ?? 1e6 + b[1])).map((x) => x[0]);
    if (op.kind === "posten") for (const x of d[key]) { const g = op.groups?.[x.id]; if (g && d.groups.some((y) => y.id === g)) x.group = g; }
  }
  else if (t === "settings") d.settings = { ...d.settings, ...op.settings, view: { ...(d.settings.view || {}), ...(op.settings?.view || {}) }, warn_below: "warn_below" in (op.settings || {}) ? parseMoney(op.settings.warn_below) : d.settings.warn_below };
  else if (t === "log_clear") d.log = [];
}

// ---------------------------------------------------------------- 🐷 Maskottchen Sparschwein (wie der Einkaufswagen der Einkaufsliste)
function fkMascotMood(d, now = new Date()) {
  const hr = now.getHours();
  if (hr >= 21 || hr < 6) return "sleep"; // 😴 ab 21 Uhr bis 6 Uhr
  if (hr < 9) return "tired";             // 🥱 morgens gähnen
  const s = d.summary, st = d.settings || {};
  if (s.available < 0) return "shock";    // 😱 im Minus
  if (st.warn_enabled !== false && s.available < (Number(st.warn_below) || 0)) return "worried"; // 😐 knapp
  return "happy";                         // 😄 im Plus
}
function fkEaster(y) { // 🐣 Gauß'sche Osterformel (wie bei der Einkaufsliste)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}
function fkMascotDeco(now = new Date()) {
  const m = now.getMonth() + 1, day = now.getDate();
  if ((m === 12 && day === 31) || (m === 1 && day === 1)) return "party";
  if (m === 12 && day <= 26) return "santa";
  const today = new Date(now.getFullYear(), now.getMonth(), day), diff = Math.round((today - fkEaster(now.getFullYear())) / 86400000);
  if (diff >= -3 && diff <= 1) return "bunny"; // 🐰 Gründonnerstag bis Ostermontag
  if ((m === 10 && day >= 17) || (m === 11 && day <= 7)) return "pumpkin"; // 🎃 17.10.–7.11. wie bei der Einkaufsliste
  // 👗 Sonst das Kostüm der Jahreszeit: Frühling = Blume, Sommer = Sonnenbrille, Herbst = Blatt, Winter = Schal
  return m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter";
}
function fkMascotSvg(mood, deco = "") {
  const k = "currentColor";
  const eye = mood === "sleep" || mood === "tired" ? `<path d="M20.4 11.6q1.3 1 2.6 0" fill="none" stroke="${k}" stroke-width="1.2" stroke-linecap="round"/>`
    : mood === "shock" ? `<circle cx="21.7" cy="11.4" r="1.6" fill="#fff" stroke="${k}" stroke-width=".9"/><circle cx="21.7" cy="11.4" r=".6" fill="${k}"/>`
    : mood === "worried" ? `<circle cx="21.7" cy="11.8" r="1.1" fill="${k}"/><path d="M20.2 9.6l3-.8" stroke="${k}" stroke-width="1" stroke-linecap="round"/>`
    : `<circle cx="21.7" cy="11.6" r="1.2" fill="${k}"/>`;
  const mouth = { happy: `<path d="M24.2 17.6q1.8 1.6 3.6 0" fill="none" stroke="${k}" stroke-width="1.2" stroke-linecap="round"/>`,
    worried: `<path d="M24.4 18.2h3.2" stroke="${k}" stroke-width="1.2" stroke-linecap="round"/>`,
    shock: `<ellipse cx="26" cy="18.4" rx="1.2" ry="1.4" fill="${k}"/>`,
    tired: `<ellipse cx="26" cy="18.4" rx="1.4" ry="1.8" fill="${k}"/>`,
    sleep: `<path d="M24.6 18q1.4.8 2.8 0" fill="none" stroke="${k}" stroke-width="1" stroke-linecap="round"/>` }[mood] || "";
  const extra = mood === "shock" ? `<path d="M17.4 6.4q1.4 2.2 0 3.2q-1.4-1 0-3.2z" fill="#4fc3f7"/>`
    : mood === "sleep" ? `<text x="25" y="7" font-size="5.5" font-weight="700" fill="${k}" opacity=".7">z</text><text x="28.4" y="3.8" font-size="4" font-weight="700" fill="${k}" opacity=".5">z</text>`
    : mood === "happy" ? `<path d="M29.5 3.5l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z" fill="#fdd835"/>` : "";
  const hat = { santa: `<path d="M15.4 6.6q4-7.4 10.6-1.2l-1.8 1.4z" fill="#e53935"/><rect x="14.6" y="5.6" width="11.4" height="2.4" rx="1.2" fill="#fff"/><circle cx="26.4" cy="4.4" r="1.6" fill="#fff"/>`,
    party: `<path d="M17.6 6.8l3-7 3 7z" fill="#ab47bc" stroke="#6a1b9a" stroke-width=".5"/><circle cx="20.6" cy=".4" r="1.2" fill="#fdd835"/>`,
    pumpkin: `<g transform="translate(5 24)"><ellipse cx="0" cy="0" rx="4.6" ry="3.8" fill="#fb8c00" stroke="#e65100" stroke-width=".6"/><path d="M0-3.8q-1.8 3.8 0 7.6M-2.4-3.2q-2 3.2 0 6.4M2.4-3.2q2 3.2 0 6.4" fill="none" stroke="#e65100" stroke-width=".5"/><path d="M0-3.8v-1.6q.8-.8 2-.6" fill="none" stroke="#43a047" stroke-width="1.2" stroke-linecap="round"/></g>`,
    bunny: `<ellipse cx="17.8" cy="1.8" rx="1.6" ry="4.6" transform="rotate(-14 17.8 6)" fill="#f8bbd0" stroke="${k}" stroke-width=".9"/><ellipse cx="21.4" cy="1.6" rx="1.6" ry="4.6" transform="rotate(12 21.4 6)" fill="#f8bbd0" stroke="${k}" stroke-width=".9"/>`,
    spring: `<g transform="translate(24.2 5.2) scale(1.25)"><circle cx="0" cy="-1.5" r="1.2" fill="#f48fb1"/><circle cx="1.5" cy="0" r="1.2" fill="#f48fb1"/><circle cx="0" cy="1.5" r="1.2" fill="#f48fb1"/><circle cx="-1.5" cy="0" r="1.2" fill="#f48fb1"/><circle cx="0" cy="0" r="1" fill="#fdd835"/></g>`,
    summer: `<path d="M18.8 10h6.2v1.4q0 2.6-2.6 2.6h-1q-2.6 0-2.6-2.6z" fill="#263238"/><path d="M18.4 10h7" stroke="#263238" stroke-width=".9" stroke-linecap="round"/><path d="M19.4 11l-4.2-1.4" stroke="#263238" stroke-width="1" stroke-linecap="round"/><path d="M20.2 10.6l1.2 1" stroke="#fff" stroke-width=".6" stroke-linecap="round" opacity=".7"/>`,
    autumn: `<g transform="translate(13.2 4.6) rotate(-18) scale(1.2)"><path d="M0 0q3.2-4.2 6.4.2q-3.2 3.4-6.4-.2z" fill="#ef6c00"/><path d="M.2-.2l4.2-.6" stroke="#8d4a00" stroke-width=".5"/></g>`,
    winter: `<path d="M18.2 18.4q2.6 3 2.2 7.4" fill="none" stroke="#c62828" stroke-width="2.6" stroke-linecap="round"/><path d="M19.6 25.6l-.2 1.6M20.6 25.6l.2 1.6" stroke="#c62828" stroke-width=".6" stroke-linecap="round"/><path d="M17.2 7.4q2.4 8 .6 16.4" fill="none" stroke="#e53935" stroke-width="3.2" stroke-linecap="round"/><path d="M17.2 10.6l2.4-.4M18 14.6l2.4-.2M17.8 18.6l2.4.2" stroke="#fff" stroke-width=".9" stroke-linecap="round"/>` }[deco] || "";
  return `<svg class="mascot ${mood}" viewBox="0 0 34 30" width="32" height="28" style="overflow:visible" aria-hidden="true">
    <path d="M4.6 14.6q-3.2-.6-2.4-3q.8-1.8 2.4-.4" fill="none" stroke="${k}" stroke-width="1.2" stroke-linecap="round"/>
    <rect x="8.4" y="21" width="3.4" height="5.4" rx="1.4" fill="#f8bbd0" stroke="${k}" stroke-width="1.2"/><rect x="20" y="21" width="3.4" height="5.4" rx="1.4" fill="#f8bbd0" stroke="${k}" stroke-width="1.2"/>
    <ellipse cx="16" cy="15.4" rx="11.6" ry="8.6" fill="#f8bbd0" stroke="${k}" stroke-width="1.4"/>
    <path d="M17.6 7.6l1.4-4.4 3.4 3.6" fill="#f48fb1" stroke="${k}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M11.4 8.4h5" stroke="${k}" stroke-width="1.4" stroke-linecap="round"/>
    <ellipse cx="27.6" cy="14.8" rx="3" ry="2.6" fill="#f48fb1" stroke="${k}" stroke-width="1.2"/><circle cx="26.8" cy="14.8" r=".55" fill="${k}"/><circle cx="28.6" cy="14.8" r=".55" fill="${k}"/>
    ${mood === "happy" ? `<circle cx="20.4" cy="15.6" r="1.4" fill="#ec407a" opacity=".45"/>` : ""}
    ${eye}${mouth}${extra}${hat}</svg>`;
}

// ---------------------------------------------------------------- 🎨 Aussehen
const CSS = `
:host { display:block; --fk-green:var(--success-color,#43a047); --fk-yellow:var(--warning-color,#ffa600); --fk-red:var(--error-color,#db4437); --pc:var(--primary-color,#03a9f4); }
ha-card { display:block; padding:12px 12px 8px; overflow:hidden; background:var(--ha-card-background, var(--card-background-color)); border-radius:var(--ha-card-border-radius, 12px); }
* { box-sizing:border-box; }
button { font:inherit; color:inherit; }
ha-icon { --mdc-icon-size:20px; display:inline-flex; }
input, select, textarea { font:inherit; font-size:.95em; color:var(--primary-text-color); background:var(--card-background-color, var(--ha-card-background, #fff)); border:1px solid color-mix(in srgb, var(--primary-text-color, #000) 22%, transparent); border-radius:12px; padding:9px 10px; min-width:0; width:100%; outline:none; }
input::placeholder, textarea::placeholder { color:var(--secondary-text-color); opacity:.75; }
input:focus, select:focus, textarea:focus { border-color:var(--pc); box-shadow:0 0 0 2px color-mix(in srgb, var(--pc) 18%, transparent); }
input.swchk { -webkit-appearance:none; appearance:none; flex:none; width:40px; height:22px; margin:0; border:0; border-radius:12px; background:#bdbdbd; position:relative; cursor:pointer; transition:background .15s; padding:0; box-shadow:none; }
input.swchk::after { content:""; position:absolute; top:2px; left:2px; width:18px; height:18px; border-radius:50%; background:#fff; box-shadow:0 1px 2px rgba(0,0,0,.3); transition:left .15s; }
input.swchk:checked { background:var(--pc); }
input.swchk:checked::after { left:20px; }
/* 🟢 Leiste oben – wie bei der Einkaufsliste */
.topbar { display:flex; align-items:center; gap:8px; margin:0 4px 8px; font-size:13px; color:var(--secondary-text-color); }
.topbar .grow { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-align:center; color:var(--primary-text-color); }
.topbar .ver { opacity:.8; }
.topbar .lbl { display:none; }
.pill { cursor:pointer; border-radius:999px; padding:2px 10px; background:color-mix(in srgb, var(--fk-green) 18%, transparent); color:var(--primary-text-color); white-space:nowrap; border:0; font-size:13px; }
.pill.wait { background:color-mix(in srgb, var(--fk-yellow) 25%, transparent); }
.pill.off { background:color-mix(in srgb, var(--fk-red) 20%, transparent); }
.iconbtn { background:none; border:0; cursor:pointer; padding:6px; border-radius:50%; display:inline-flex; color:var(--secondary-text-color); line-height:0; }
.iconbtn:hover { background:var(--secondary-background-color, rgba(127,127,127,.12)); color:var(--primary-text-color); }
.iconbtn.on { color:var(--pc); }
.iconbtn.awake.on { color:var(--primary-color,#03a9f4); }
/* 🏷️ Kopf in der Karte – wie bei der Einkaufsliste: Symbol + Zähler links, Werkzeuge rechts */
.head { display:flex; align-items:center; gap:4px; margin:0 2px 8px; min-height:36px; }
.title { display:flex; align-items:center; gap:8px; font-size:1.25em; font-weight:600; flex:1; min-width:0; }
.title .logo { cursor:pointer; display:inline-flex; }
.badge { cursor:pointer; background:var(--pc); color:var(--text-primary-color,#fff); border-radius:999px; padding:1px 9px; font-size:.75em; font-weight:600; }
.tabs { display:flex; gap:6px; overflow-x:auto; padding:2px 2px 8px; scrollbar-width:none; }
.tabs::-webkit-scrollbar { display:none; }
.tab { -webkit-user-select:none; user-select:none; flex:0 0 auto; border:1.5px solid color-mix(in srgb, var(--pc) 55%, transparent); background:transparent; border-radius:999px; padding:5px 12px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; font-size:.9em; }
.tab ha-icon { --mdc-icon-size:18px; }
.tab.active { background:var(--pc); border-color:var(--pc); color:var(--text-primary-color,#fff); }
.tip { display:flex; align-items:center; gap:8px; border-radius:12px; padding:9px 12px; margin:2px 2px 8px; background:color-mix(in srgb, var(--fk-yellow) 18%, transparent); font-size:.9em; }
.hero { border-radius:12px; padding:12px 14px; margin:2px 2px 10px; background:color-mix(in srgb, var(--hc, var(--fk-green)) 12%, transparent); }
.hero .lbl { font-size:.85em; color:var(--secondary-text-color); }
.big { font-size:2.4em; font-weight:700; line-height:1.15; color:var(--hc, var(--fk-green)); font-variant-numeric:tabular-nums; cursor:pointer; }
.bar { height:8px; background:color-mix(in srgb, var(--primary-text-color) 10%, transparent); border-radius:5px; overflow:hidden; margin-top:8px; }
.bar i { display:block; height:100%; background:var(--hc, var(--fk-green)); border-radius:5px; }
.tiles { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin:0 2px 10px; }
.tile { background:var(--secondary-background-color, rgba(127,127,127,.06)); border:1px solid var(--divider-color, rgba(127,127,127,.25)); border-radius:16px; padding:10px 12px; text-align:left; min-width:0; color:var(--primary-text-color); }
.tile.click:hover { border-color:var(--pc); }
.tile.click { cursor:pointer; }
.tile b { display:block; font-size:1em; font-variant-numeric:tabular-nums; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.tile span { font-size:.75em; color:var(--secondary-text-color); display:flex; align-items:center; gap:3px; }
.tile span ha-icon { --mdc-icon-size:13px; }
.next { display:flex; align-items:center; gap:8px; border-radius:12px; padding:9px 12px; margin:0 2px 6px; background:color-mix(in srgb, var(--fk-yellow) 15%, transparent); font-size:.92em; }
.next ha-icon { color:var(--fk-yellow); }
.ghead { display:flex; align-items:center; gap:6px; font-size:.8em; font-weight:600; text-transform:uppercase; letter-spacing:.04em; color:var(--secondary-text-color); padding:12px 4px 2px; }
.ghead .gdot { width:22px; height:22px; flex:none; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; background:color-mix(in srgb, var(--gc, var(--pc)) 18%, transparent); color:var(--gc, var(--pc)); }
.ghead .gdot ha-icon { --mdc-icon-size:16px; }
.ghead.click { cursor:pointer; border-radius:10px; }
.ghead.click:hover { background:var(--secondary-background-color, rgba(127,127,127,.08)); }
.ghead .chev { display:inline-flex; color:var(--secondary-text-color); }
.ghead.click .n { margin-left:auto; }
.ghead .n { margin-left:auto; font-weight:500; text-transform:none; letter-spacing:0; font-size:.9em; }
/* 🧾 Zeilen wie bei der Einkaufsliste: kompakt, farbiger Streifen links */
.item { display:flex; align-items:center; gap:8px; padding:5px 4px 5px 6px; border-radius:12px; border-left:4px solid var(--cc, transparent); transition:opacity .25s, background .2s; }
.item.click:hover { background:color-mix(in srgb, var(--pc) 6%, transparent); }
.item.click { cursor:pointer; }
.item.opened, .item:has(+ .edit) { background:color-mix(in srgb, var(--pc) 10%, transparent); } /* ✏️ die Zeile bleibt stehen, darunter klappt das Bearbeiten auf (wie in der Einkaufsliste) */
.chk { width:26px; height:26px; flex:none; border-radius:50%; border:2px solid var(--pc); background:none; cursor:pointer; color:#fff; padding:0; display:inline-flex; align-items:center; justify-content:center; }
.chk ha-icon { --mdc-icon-size:17px; }
.chk.on { background:var(--fk-green); border-color:var(--fk-green); }
.item.done .n b { opacity:.6; text-decoration:line-through; }
.n { flex:1; min-width:0; padding:2px 0; }
.n b { font-weight:500; display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.meta { font-size:.75em; color:var(--secondary-text-color); display:flex; flex-wrap:wrap; gap:3px 6px; margin-top:2px; }
.tag { border-radius:8px; padding:0 6px; background:color-mix(in srgb, var(--primary-text-color, #000) 6%, transparent); white-space:nowrap; }
.tag.wait { background:color-mix(in srgb, var(--fk-yellow) 25%, transparent); color:var(--primary-text-color); }
.amt { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
.neg { color:var(--fk-red); } .pos { color:var(--fk-green); }
.quick { display:flex; flex-wrap:nowrap; gap:6px; margin:4px 2px 6px; overflow-x:auto; scrollbar-width:none; -webkit-overflow-scrolling:touch; padding-bottom:2px; } /* ↔️ volle Leiste = wischen, wie die Reiter der Einkaufsliste */
.quick::-webkit-scrollbar { display:none; }
@media (hover:hover) and (pointer:fine) { .quick { cursor:grab; user-select:none; } }
.chip { flex:0 0 auto; white-space:nowrap; border:1.5px solid var(--divider-color, rgba(127,127,127,.35)); background:transparent; border-radius:999px; padding:7px 14px; cursor:pointer; font-size:.95em; }
.chip.on { background:var(--pc); border-color:var(--pc); color:var(--text-primary-color,#fff); }
.chip[style*="--qc"] { border-color:var(--qc); color:var(--qc); font-weight:500; }
.chip.on[style*="--qc"] { background:var(--qc); border-color:var(--qc); color:#fff; }
.chip ha-icon { --mdc-icon-size:18px; margin:-2px 4px 0 -4px; }
/* 🎯 Budget-Balken unten im Schnellknopf + „noch 9 €“ */
.chip.bud { position:relative; overflow:hidden; padding-bottom:9px; }
.chip.bud .bbar { position:absolute; left:0; bottom:0; height:4px; width:var(--bw); background:var(--bc); border-radius:0 3px 3px 0; }
.chip.bud small, .chip.spent small { display:block; font-size:.72em; font-weight:600; line-height:1.1; opacity:.85; width:0; min-width:100%; overflow:hidden; white-space:nowrap; } /* macht den Knopf nie breiter als sein Name */
.chip small > span { display:inline-block; }
.chip small.run > span { padding-left:100%; animation:fkrun var(--rt, 6s) linear infinite; } /* 🏃 zu lang = Lauftext */
@keyframes fkrun { to { transform:translateX(-100%); } }
@media (prefers-reduced-motion: reduce) { .chip small.run > span { animation:none; padding-left:0; } .chip small.run { text-overflow:ellipsis; } }
.chip.spent { padding-bottom:5px; }
.chip.on.spent small { color:#fff; }
.chip.bud.over small { color:#e53935; opacity:1; }
.chip.on.bud small { color:#fff; }
/* 📈 Preis teurer / billiger */
.tag.up { color:#c62828; background:color-mix(in srgb, #e53935 14%, transparent); font-weight:600; }
.tag.down { color:#2e7d32; background:color-mix(in srgb, #43a047 14%, transparent); font-weight:600; }
.tag.click { cursor:pointer; text-decoration:underline dotted; }
.pricelist { margin:2px 0 0; padding-left:18px; }
.belegbox { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.belegbox input[type=file] { display:none; }
.f .wide { grid-column:1 / -1; }
.f label.btn { flex-direction:row; font-size:.9em; color:var(--primary-text-color); gap:6px; }
.belegbox { margin-top:4px; }
.belegbox label.btn { cursor:pointer; }
/* 📎 Beleg-Foto groß ansehen */
.belegview { position:fixed; inset:0; z-index:20; background:rgba(0,0,0,.82); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:16px; gap:10px; }
.belegview img { max-width:100%; max-height:calc(100% - 70px); border-radius:8px; background:#fff; }
.belegview .bvpdf { width:min(900px, 100%); flex:1; min-height:0; border:0; border-radius:8px; background:#fff; }
.belegview a.btn { text-decoration:none; }
.belegview .bvtitle { color:#fff; font-weight:600; }
.belegview .btn { background:#fff; color:#222; }
/* ⚡ Schnellknöpfe-Liste wie die Kategorien der Einkaufsliste */
.srow { display:flex; align-items:center; gap:6px; margin:5px 0; }
.srow input.grow { flex:1; min-width:80px; }
.srow input[type=color] { width:42px; height:42px; padding:2px; flex:0 0 auto; cursor:pointer; box-sizing:border-box; }
.storelist { display:flex; flex-direction:column; gap:6px; margin-bottom:8px; }
.storerow { border:1px solid color-mix(in srgb, var(--primary-text-color, #000) 22%, transparent); border-left:6px solid var(--sc); border-radius:12px; background:var(--card-background-color, var(--ha-card-background, #fff)); padding:2px 4px 2px 6px; margin:0; }
.storerow.drag { box-shadow:0 2px 8px rgba(0,0,0,.25); }
.storepick { flex:1; display:flex; align-items:center; gap:10px; min-width:0; padding:8px 10px; border:0; background:none; color:var(--primary-text-color); font:inherit; text-align:left; cursor:pointer; }
.storepick ha-icon { color:var(--sc); flex:0 0 auto; }
.storepick span { display:flex; flex-direction:column; min-width:0; }
.storepick b { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:500; }
.storepick small { color:var(--secondary-text-color); font-size:.78em; }
.storehead { display:flex; align-items:center; gap:8px; font-size:1.1em; margin:4px 2px 8px; }
.storehead ha-icon { color:var(--sc); }
.qicons { display:grid; grid-template-columns:repeat(auto-fill, minmax(44px, 1fr)); gap:6px; margin:6px 0 10px; }
.qic { height:44px; border-radius:10px; border:1.5px solid var(--divider-color, rgba(127,127,127,.35)); background:none; color:var(--primary-text-color); cursor:pointer; display:flex; align-items:center; justify-content:center; }
.qic.on { border-color:var(--pc); background:color-mix(in srgb, var(--pc) 15%, transparent); color:var(--pc); }
.amt.click { cursor:pointer; border-radius:8px; padding:2px 4px; margin:-2px -4px; }
.amt.click:hover { background:rgba(127,127,127,.12); }
.tag.mp { color:#fb8c00; border-color:#fb8c00; }
form.add { display:grid; grid-template-columns:1fr 110px 48px; gap:6px; margin:2px 2px 6px; }
form.add.pinf { grid-template-columns:1fr 48px; }
/* 💡 Vorschläge unter „Wofür?“ – Pillen wie bei der Einkaufsliste, in der Farbe des passenden Schnellknopfs */
.sugg { display:flex; flex-wrap:wrap; gap:6px; margin:-2px 2px 8px; }
.sugg[hidden] { display:none; }
.sug { --sc:var(--primary-color,#03a9f4); border:1.5px solid color-mix(in srgb, var(--sc) 45%, transparent); background:color-mix(in srgb, var(--sc) 8%, transparent); color:var(--primary-text-color); border-radius:999px; padding:7px 12px; cursor:pointer; font:inherit; font-size:.95em; display:inline-block; max-width:100%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.sug b { color:var(--sc); }
.sug.fuzzy { border-style:dashed; }
.potbox { padding:8px 10px; }
.pothead { cursor:pointer; margin:0 0 6px; }
.potrow { display:grid; grid-template-columns:1fr auto auto; gap:6px; align-items:center; margin:0 0 6px; }
.potrow.set { grid-template-columns:auto 1fr auto auto; margin:0; }
.potrow.set.mp3 { grid-template-columns:auto 1fr auto auto auto; }
.potrow input.amount { text-align:right; min-width:0; }
.lentbtn { border:0; font:inherit; font-size:.85em; cursor:pointer; display:inline-flex; align-items:center; gap:2px; vertical-align:middle; }
.lentbtn ha-icon { --mdc-icon-size:14px; }
.potlbl { font-size:.85em; color:var(--secondary-text-color); }
.potrow.xfer { grid-template-columns:auto 1fr 1fr auto; margin:6px 0 0; } .potrow.xfer select { min-width:0; }
.item.late { background:color-mix(in srgb, var(--fk-red) 8%, transparent); box-shadow:inset 0 0 0 1.5px var(--fk-red); }
.tag.late { color:#e65100; border-color:#fb8c00; background:color-mix(in srgb, #fb8c00 18%, transparent); font-weight:600; }
.latehint { display:flex; gap:8px; align-items:flex-start; width:100%; text-align:left; font:inherit; font-size:.9em; border:1.5px solid var(--fk-red); color:var(--primary-text-color); background:color-mix(in srgb, var(--fk-red) 8%, transparent); border-radius:12px; padding:8px 10px; margin:0 0 10px; cursor:pointer; }
.latehint .lines { display:flex; flex-direction:column; gap:2px; } .latehint ha-icon { color:var(--fk-red); --mdc-icon-size:20px; flex:none; } .latehint b { color:var(--fk-red); }
.latecnt { color:#ef6c00; font-weight:700; display:inline-flex; align-items:center; gap:1px; } .latecnt ha-icon { --mdc-icon-size:15px; }
svg.curve { width:100%; height:auto; display:block; margin:4px 0; overflow:visible; }
svg.curve .past { fill:none; stroke:var(--pc); stroke-width:2; stroke-linejoin:round; }
svg.curve .fut { fill:none; stroke:var(--pc); stroke-width:2; stroke-dasharray:5 4; stroke-linejoin:round; opacity:.75; }
svg.curve .warnl { stroke:#fb8c00; stroke-width:1; stroke-dasharray:2 3; } svg.curve .zero { stroke:var(--fk-red); stroke-width:1; }
svg.curve .todayl { stroke:var(--divider-color, rgba(127,127,127,.4)); stroke-width:1; }
svg.curve .lowdot { stroke:var(--card-background-color, #fff); stroke-width:2; }
svg.curve .lbl { font-size:10px; fill:var(--secondary-text-color); } svg.curve .lbl.strong { font-size:11px; font-weight:700; fill:var(--primary-text-color); }
svg.curve .hit { fill:transparent; } svg.curve .hit:hover { fill:color-mix(in srgb, var(--pc) 10%, transparent); }
.legend i.lpast, .legend i.lfut { width:16px; height:0; border-radius:0; border-top:2px solid var(--pc); background:none !important; } .legend i.lfut { border-top-style:dashed; }
.iconbtn.potbtn { border:1.5px solid var(--divider-color, rgba(127,127,127,.35)); padding:7px; }
form.add input.amount { text-align:right; }
.addbtn { border:0; border-radius:12px; background:var(--fk-green); color:#fff; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; }
.addbtn ha-icon { --mdc-icon-size:26px; } .addbtn.out { background:var(--fk-red); }
.btn { box-sizing:border-box; min-height:40px; border:1px solid color-mix(in srgb, var(--primary-text-color, #000) 22%, transparent); background:transparent; color:var(--primary-text-color); border-radius:12px; padding:8px 14px; cursor:pointer; font:inherit; font-size:.9em; font-weight:500; display:inline-flex; align-items:center; justify-content:center; gap:6px; transition:background .15s, border-color .15s; }
.btn:hover:not([disabled]) { border-color:var(--pc); background:color-mix(in srgb, var(--pc) 6%, transparent); }
.btn:active:not([disabled]) { transform:scale(.97); }
.btn ha-icon { --mdc-icon-size:18px; }
.btn.main { border:1px solid transparent; background:var(--pc); color:var(--text-primary-color,#fff); }
.btn.main:hover:not([disabled]) { background:color-mix(in srgb, var(--pc) 88%, #000); border-color:transparent; }
.btn.ok { color:var(--fk-green); border-color:color-mix(in srgb, var(--fk-green) 45%, transparent); }
.btn.small { padding:5px 10px; min-height:32px; font-size:.85em; }
.sum { display:flex; justify-content:space-between; padding:8px 6px 0; font-weight:600; }
.edit { border:1px solid var(--divider-color, rgba(127,127,127,.2)); border-radius:12px; padding:10px; margin:6px 2px; }
.f { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
.f label { display:flex; flex-direction:column; gap:3px; font-size:.8em; color:var(--secondary-text-color); }
.f label.wide { grid-column:1 / -1; }
.months { display:flex; flex-wrap:wrap; gap:4px; }
.months button { border:1.5px solid color-mix(in srgb, var(--pc) 45%, transparent); background:none; border-radius:999px; padding:3px 9px; font-size:.85em; cursor:pointer; }
.months button.on { background:var(--pc); color:#fff; border-color:var(--pc); }
.btnrow { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
.btnrow.end { justify-content:flex-end; }
.switch { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 4px; border-bottom:1px solid var(--divider-color, rgba(127,127,127,.15)); }
.switch span { display:flex; align-items:center; gap:8px; }
.hist { display:flex; align-items:flex-end; gap:6px; height:150px; padding:8px 0 0; border-bottom:1px solid var(--divider-color); }
.hist .m { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; height:100%; gap:2px; min-width:0; }
.hist .m span { font-size:10.5px; color:var(--secondary-text-color); }
.stiles { display:grid; grid-template-columns:repeat(auto-fit, minmax(96px, 1fr)); gap:8px; margin:0 0 8px; }
.stile { display:flex; flex-direction:column; gap:2px; padding:10px; border-radius:12px; background:color-mix(in srgb, var(--primary-text-color, #000) 5%, transparent); min-width:0; }
.stile b { font-size:1.05em; overflow-wrap:anywhere; } .stile small { color:var(--secondary-text-color); font-size:.78em; }
.trend { font-weight:700; white-space:nowrap; } .trend.up { color:var(--error-color, #e53935); } .trend.down { color:var(--success-color, #43a047); }
.plan { display:flex; flex-direction:column; gap:2px; margin:4px 0 6px; }
.prow { display:grid; grid-template-columns:78px 1fr auto; gap:8px; align-items:center; padding:6px 8px; border-radius:10px; background:color-mix(in srgb, var(--fk-red) 6%, transparent); }
.prow.inc { background:color-mix(in srgb, var(--fk-green) 9%, transparent); } .prow.cancel { background:color-mix(in srgb, #fb8c00 12%, transparent); }
.prow .pd { font-size:.85em; color:var(--secondary-text-color); white-space:nowrap; } .prow .pn { min-width:0; overflow-wrap:anywhere; } .prow .pn .meta { display:block; } .prow .pa { font-weight:600; white-space:nowrap; }
.psum { display:flex; justify-content:space-between; padding:2px 8px; } .psum.end { border-top:1px solid var(--divider-color, rgba(127,127,127,.3)); margin-top:4px; padding-top:6px; } .psum.end b { font-size:1.15em; }
.share { margin:0 2px 6px; } .share b { font-size:1.3em; } .share.small b { font-size:1em; }
.spr { display:flex; align-items:center; gap:8px; margin:3px 0; padding:0 2px; } /* 📊 Wofür ging das Geld? – 1.0.7-beta.7 Balken-Rangliste wie die Statistik der Einkaufsliste */
.spr .spn { flex:0 0 38%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.spr .spb { flex:1; height:10px; border-radius:5px; background:var(--divider-color, rgba(127,127,127,.2)); overflow:hidden; } .spr .spb i { display:block; height:100%; border-radius:5px; min-width:3px; }
.spr .spa { flex:0 0 auto; min-width:2.2em; text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; color:var(--secondary-text-color); } .spr .spa small { opacity:.75; margin-left:4px; }
.sec .ghead.spt { margin:4px 0 2px; }
.sharebar { height:10px; border-radius:5px; background:var(--divider-color, rgba(127,127,127,.2)); overflow:hidden; margin:0 2px 6px; } .sharebar i { display:block; height:100%; border-radius:5px; }
.stattabs { margin:0 0 6px; } /* 📊 Reiter-Pillen oben in der Statistik (wie EL ⚙️ → Daten → Statistik) */
.legend { display:flex; flex-wrap:wrap; gap:12px; font-size:12px; color:var(--secondary-text-color); margin:6px 4px; }
.legend i { display:inline-block; width:10px; height:10px; border-radius:3px; margin-right:4px; vertical-align:-1px; }
table { width:100%; border-collapse:collapse; font-size:13px; margin-top:8px; }
td, th { padding:6px 4px; border-bottom:1px solid var(--divider-color); text-align:right; font-variant-numeric:tabular-nums; }
td:first-child, th:first-child { text-align:left; }
.hidden-amt { filter:blur(7px); user-select:none; }
.empty { text-align:center; padding:22px 8px; color:var(--secondary-text-color); }
.small { font-size:.82em; color:var(--secondary-text-color); margin:6px 4px; }
/* 📖 Knöpfe UNTER der Karte – wie bei der Einkaufsliste */
.foot { display:flex; justify-content:center; gap:10px; margin:14px 6px 8px; font-size:13px; color:var(--secondary-text-color); }
.foot button { font:inherit; color:inherit; background:none; text-decoration:underline; border:1px solid var(--divider-color, rgba(127,127,127,.3)); border-radius:12px; padding:8px 18px; cursor:pointer; }
.foot button.on { border-color:var(--pc); color:var(--pc); }
.foot button { display:inline-flex; align-items:center; gap:6px; }
.foot button ha-icon { --mdc-icon-size:18px; }
details.gsec { border-radius:12px; margin:6px 2px; background:var(--secondary-background-color, rgba(127,127,127,.08)); }
details.gsec summary { list-style:none; cursor:pointer; display:flex; align-items:center; gap:10px; padding:10px 12px; font-weight:600; }
details.gsec summary::-webkit-details-marker { display:none; }
details.gsec .gdot { width:28px; height:28px; flex:none; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; background:color-mix(in srgb, var(--gc) 20%, transparent); color:var(--gc); }
details.gsec .gdot ha-icon { --mdc-icon-size:17px; }
details.gsec .gtext { padding:0 14px 12px 50px; font-size:.92em; line-height:1.5; }
a.btn { text-decoration:none; color:inherit; }
a.btn.paypal { background:#0070ba; border-color:#0070ba; color:#fff; }
/* 🙏 Credits – wie bei der Einkaufsliste */
.elcredits { text-align:center; } .elcredits p { margin:8px 0; }
.ellogo { background:#fff; border-radius:16px; padding:10px; display:inline-block; max-width:100%; box-shadow:0 1px 4px rgba(0,0,0,.12); }
.ellogo img { display:block; max-width:100%; width:200px; height:auto; }
.elcbtns { display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin:12px 0; }
a.elcbtn { color:var(--primary-text-color); background:var(--secondary-background-color, rgba(127,127,127,.12)); border-radius:12px; padding:10px 14px; text-decoration:none; font-weight:500; }
a.elcbtn.pp { display:inline-flex; align-items:center; gap:8px; background:#0070BA; color:#fff; border:2px solid #003087; font-weight:700; }
.elcbtn.pp svg { width:20px; height:20px; flex:none; }
a.elcbtn.star { background:#fbc02d; color:#3e2723; border:2px solid #f57f17; font-weight:700; }
.elcsmall { opacity:.7; font-size:.9em; }
a { color:var(--pc); }
/* 🧮 Taschenrechner */
.calc { border-radius:12px; padding:10px; margin:0 2px 10px; background:var(--secondary-background-color, rgba(127,127,127,.1)); }
.calc .disp { display:flex; flex-direction:column; align-items:flex-end; background:var(--card-background-color); border-radius:10px; padding:6px 12px; margin-bottom:8px; min-height:62px; }
.calc .expr { font-size:.9em; color:var(--secondary-text-color); min-height:1.3em; word-break:break-all; text-align:right; }
.calc .res { font-size:1.8em; font-weight:600; font-variant-numeric:tabular-nums; }
.calc .keys { display:grid; grid-template-columns:repeat(4,1fr); gap:6px; }
.calc .keys button { border:0; border-radius:10px; padding:12px 0; font-size:1.15em; cursor:pointer; background:var(--card-background-color); }
.calc .keys button.op { color:var(--pc); font-weight:600; }
.calc .keys button.eq { background:var(--pc); color:#fff; }
.calc .keys button.cl { color:var(--fk-red); }
/* ⏸️ pausiert */
.item.paused .chk { opacity:.6; cursor:default; }
/* ⠿ Verschieben */
.olist { display:flex; flex-direction:column; }

.grip { display:inline-flex; color:var(--secondary-text-color); cursor:grab; touch-action:none; padding:4px 2px; margin:-4px 0; }
.item.drag { background:color-mix(in srgb, var(--pc) 12%, transparent); box-shadow:0 2px 8px rgba(0,0,0,.25); }
form.item.potinline { gap:6px; } form.item.potinline input { width:120px; text-align:right; }
.ghead .btn.small { margin-left:4px; }
.gsub { font-size:.78em; font-weight:600; color:var(--secondary-text-color); text-transform:uppercase; letter-spacing:.04em; padding:8px 6px 2px; }
/* ⚙️ Einstellungen wie bei der Einkaufsliste: ein Kasten pro Zweck, Zeilen mit bunten Symbol-Kästchen */
.sethead { font-weight:600; font-size:1.05em; margin:4px 4px 2px; display:flex; align-items:center; gap:8px; }
.lgbox { margin:10px 0 0; border:1px solid var(--divider-color, rgba(127,127,127,.25)); border-radius:12px; overflow:hidden; }
.lgroup { display:flex; align-items:center; gap:12px; width:100%; margin:0; padding:10px 12px; font:inherit; font-size:1em; color:var(--primary-text-color); background:color-mix(in srgb, var(--primary-text-color, #000) 3%, transparent); border:0; cursor:pointer; text-align:left; }
.lgroup[aria-expanded="true"] { border-bottom:1px solid var(--divider-color, rgba(127,127,127,.25)); }
.lgroup b, .lrow b { display:block; font-weight:600; }
.lrow b { font-weight:500; }
.lgroup small, .lrow small { display:block; color:var(--secondary-text-color); font-size:.8em; font-weight:400; }
.lgroup .gem { width:36px; height:36px; flex:none; border-radius:12px; display:flex; align-items:center; justify-content:center; font-size:18px; background:color-mix(in srgb, var(--primary-text-color, #000) 7%, transparent); }
.lgroup .grow, .lrow .grow { flex:1 1 auto; min-width:0; }
.lgroup > ha-icon, .lrow > ha-icon:last-child { flex:none; color:var(--secondary-text-color); }
.lrow { display:flex; align-items:center; gap:12px; width:calc(100% - 4px); margin:0 0 0 4px; text-align:left; padding:10px 12px; cursor:pointer; border:0; border-top:1px solid var(--divider-color, rgba(127,127,127,.25)); background:none; color:var(--primary-text-color); font:inherit; }
.lgroup + .lrow { border-top:0; }
.lrow:hover { background:color-mix(in srgb, var(--pc) 6%, transparent); }
.lrow > ha-icon:last-child { opacity:.5; }
.ic { --ic:#607d8b; width:36px; height:36px; flex:none; border-radius:12px; display:flex; align-items:center; justify-content:center; background:var(--ic); color:#fff; }
.ic ha-icon { --mdc-icon-size:20px; color:#fff; }
.pagebody textarea, .pagebody input[readonly] { width:100%; }
/* ↩️ Rückgängig-Leiste unten in der Mitte – wie bei der Einkaufsliste */
/* ✓ nur ein grüner Haken – was er macht, zeigt langes Drücken (wie bei der Einkaufsliste) */
.iconbtn.okbtn { color:var(--fk-green); border:1.5px solid color-mix(in srgb, var(--fk-green) 45%, transparent); padding:5px; }
.iconbtn.okbtn:hover { background:color-mix(in srgb, var(--fk-green) 12%, transparent); color:var(--fk-green); }
.iconbtn.potbtn.okbtn { padding:7px; }
.finding { border:1px solid var(--divider-color, rgba(127,127,127,.25)); border-left:4px solid var(--fk-yellow); border-radius:12px; padding:8px 10px; margin:6px 0; }
.okmsg { color:var(--fk-green); font-weight:600; }
.btn.danger { color:#fff; background:#c62828; border-color:#c62828; }
.tag.lent, .lenttxt { color:#ef6c00; } .tag.lent { background:color-mix(in srgb, #fb8c00 18%, transparent); }
.undobar { position:fixed; left:50%; bottom:calc(20px + env(safe-area-inset-bottom, 0px)); transform:translateX(-50%); z-index:50; max-width:calc(100vw - 24px); display:flex; align-items:center; gap:12px; padding:8px 8px 8px 16px; border-radius:24px; background:#323232; color:#fff; box-shadow:0 3px 12px rgba(0,0,0,.35); font-size:.92em; }
.undobar .ut { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.undobar .ub { border:0; border-radius:16px; padding:7px 12px; background:#fff; color:#222; font:inherit; font-weight:600; cursor:pointer; white-space:nowrap; }
/* 🔄 Neue Version – wie bei der Einkaufsliste */
.updbar { margin:0 2px 8px; padding:8px 10px; border-radius:12px; background:color-mix(in srgb, var(--primary-color,#03a9f4) 14%, transparent); font-size:.88em; display:flex; align-items:center; gap:8px; }
.updbar b { flex:1; }
/* 🪟 Seiten IN der Karte – wie bei der Einkaufsliste (Symbol + Titel, ← / ✕ oben rechts) */
.sec { margin:4px 2px 16px; }
.sechead { display:flex; align-items:center; gap:12px; margin-bottom:10px; }
.sechead h3 { min-width:0; margin:0; font-size:1em; }
/* 📊 1.0.7-beta.6: jeder Statistik-Kasten zum Einklappen (Überschrift antippen), Standard zu */
.sechead.click { cursor:pointer; border-radius:10px; margin-left:-4px; margin-right:-4px; padding:2px 4px; }
.sechead.click:hover { background:var(--secondary-background-color, rgba(127,127,127,.08)); }
.sechead .chev { margin-left:auto; flex:none; color:var(--secondary-text-color); }
.sec.zu { margin-bottom:6px; }
.sec.zu .sechead { margin-bottom:0; }
.sec.zu > :not(.sechead), .sec.zu .finfo { display:none !important; }
.finfo { flex:none; width:20px; height:20px; padding:0; border-radius:50%; border:1.5px solid var(--primary-color, #03a9f4); background:none; color:var(--primary-color, #03a9f4); font:700 11px/1 serif; font-style:italic; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; }
.finfo[aria-expanded="true"] { background:var(--primary-color, #03a9f4); color:#fff; }
.fhint { margin:4px 2px 8px; padding:8px 10px; border-radius:10px; background:color-mix(in srgb, var(--primary-color, #03a9f4) 10%, transparent); }
.fhint[hidden] { display:none; }
.pagebody p { line-height:1.4; }
/* 🔢 PIN-Eingabe wie am Handy – wie bei der Einkaufsliste */
.pinpad { text-align:center; max-width:300px; width:100%; margin:0 auto; }
.pinpad .pdots { font-size:28px; letter-spacing:10px; min-height:40px; margin:10px 0 16px; }
.pinpad .ppad { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; }
.pinpad .ppad .btn { font-size:24px; padding:16px 0; margin:0; width:100%; }
.pinpad .pcancel { margin-top:18px; }
.btn.primary { border:1px solid transparent; background:var(--pc); color:var(--text-primary-color,#fff); }
/* 📖 Anleitung wie bei der Einkaufsliste */
.elg { font:15px/1.5 Roboto, sans-serif; }
.elg h2 { font-size:20px; margin:6px 0 4px; }
.elg .elg-sub { color:var(--secondary-text-color); margin:0 0 12px; font-size:14px; }
.elg-q { width:100%; margin:0 0 10px; font-size:16px; padding:10px 12px; }
.elg-none { color:var(--secondary-text-color); margin:8px 2px; }
.elg-sec { border:1px solid var(--divider-color, rgba(127,127,127,.3)); border-radius:12px; margin:10px 0 0; overflow:hidden; }
.elg-sec[hidden] { display:none; }
.elg-sec summary { cursor:pointer; padding:10px 12px; font-weight:600; font-size:16px; list-style:none; display:flex; align-items:center; gap:12px; background:color-mix(in srgb, var(--primary-text-color, #000) 3%, transparent); }
.elg-sec summary::-webkit-details-marker { display:none; }
.elg-sec summary::after { content:""; flex:none; width:8px; height:8px; margin:0 6px 4px auto; border-right:2px solid var(--secondary-text-color); border-bottom:2px solid var(--secondary-text-color); transform:rotate(45deg); transition:transform .2s; }
.elg-sec[open] summary::after { transform:rotate(225deg); margin-bottom:-4px; }
.elg-sec[open] summary { border-bottom:1px solid var(--divider-color, rgba(127,127,127,.3)); }
.elg-ic { flex:none; width:36px; height:36px; border-radius:12px; display:flex; align-items:center; justify-content:center; font-size:18px; background:color-mix(in srgb, var(--primary-text-color, #000) 7%, transparent); }
.elg-tt { flex:1; min-width:0; } .elg-tt b { display:block; } .elg-tt small { display:block; font-weight:400; font-size:12.5px; color:var(--secondary-text-color); }
.elg-sec > div { padding:8px 12px 12px; }
.elg-sec ul { margin:4px 0; padding-left:20px; } .elg-sec li { margin:4px 0; }
.betabox { border:1px solid #fb8c00; border-radius:12px; padding:10px 12px; margin:0 0 12px; background:rgba(251,140,0,.1); }
ol.steps { padding-left:22px; }
ol.steps li { margin:3px 0; }
/* 🔤 Beschriftungen unter Symbol-Knöpfen (⚙️ → Ansicht) */
.iconbtn .lbl { font-size:10px; line-height:1.1; font-weight:500; }
:host(.labels) .iconbtn:has(.lbl) { flex-direction:column; align-items:center; gap:2px; border-radius:10px; padding:4px 5px; }
:host(.labels) .topbar .lbl { display:inline; }
:host(.labels) .topbar .iconbtn { flex-direction:column; align-items:center; gap:2px; border-radius:10px; }
/* 🧘 Ruhiger Modus (nur dieses Gerät) */
:host(.calm) *, :host(.calm) *::before, :host(.calm) *::after { animation:none !important; transition:none !important; }
:host(.calm) .gdot, :host(.calm) .ic, :host(.calm) .gem, :host(.calm) .hero, :host(.calm) .badge, :host(.calm) .mascot { filter:saturate(.35); }
/* 🐷 Maskottchen */
.mascotbox { color:var(--primary-text-color); }
.mascot.happy { animation:fkwob 2.6s ease-in-out infinite; transform-origin:50% 90%; }
.mascotbox.hop .mascot { animation:fkhop .7s ease-out 2; }
@keyframes fkwob { 0%,100% { transform:rotate(0); } 25% { transform:rotate(-4deg); } 75% { transform:rotate(4deg); } }
@keyframes fkhop { 0%,100% { transform:translateY(0); } 40% { transform:translateY(-7px); } }
@media (prefers-reduced-motion: reduce) { .mascot, .mascotbox .mascot { animation:none !important; } }
.mascotprev { display:flex; flex-wrap:wrap; gap:14px; margin:10px 0; color:var(--primary-text-color); }
.mascotprev > span { display:flex; flex-direction:column; align-items:center; gap:2px; }
.mascotprev svg { width:44px; height:39px; }
.mascotprev small { font-size:11px; color:var(--secondary-text-color); }
.mascotprev > span.now { outline:2px solid #ec407a; outline-offset:3px; border-radius:10px; }
/* 📜 Verlauf */
.logday { margin:12px 0 4px; font-size:.8em; font-weight:600; color:var(--secondary-text-color); text-transform:uppercase; letter-spacing:.03em; }
.logrow { display:flex; align-items:baseline; gap:8px; padding:4px 2px; border-bottom:1px solid var(--divider-color, rgba(127,127,127,.15)); font-size:.9em; }
.logrow .lt { flex:none; width:42px; color:var(--secondary-text-color); font-variant-numeric:tabular-nums; }
.logrow .lx { flex:1; min-width:0; }
.switch .vt { display:flex; flex-direction:column; } .switch .vt small { color:var(--secondary-text-color); font-size:.82em; }
/* 🙈 verschleierte Beträge: PC = Maus drüber, Handy = antippen (4 Sekunden) */
.veil { filter:blur(6px); cursor:pointer; user-select:none; -webkit-user-select:none; transition:filter .2s; }
.veil.peek { filter:none; }
@media (hover:hover) { .veil:hover { filter:none; } }
`;

class FixkostenCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._view = "home";
    this._open = null;          // welcher Eintrag gerade bearbeitet wird
    this._quickName = null;     // gewählter Schnellknopf
    this._qk = QKEY; this._dk = DKEY; // 📚 je Buch eigener Postausgang + eigener gemerkter Stand
    this._queue = store.get(this._qk, []);
    this._server = null;        // letzter Stand von Home Assistant
    this._hidden = store.get(HKEY, null);
    this._openSec = new Set(); // 📂 nichts merken (Marco): beim Öffnen immer Standard – Ausgaben offen, Rest zu
    try { localStorage.removeItem(OKEY); } catch (_) { /* alter Merkzettel weg */ }
    this._sheet = null;         // welche Einstellungs-Seite offen ist
    this._pad = null;           // 🔢 PIN-Zahlenfeld (entsperren, PIN ändern …)
    // 👆 Knöpfe nur mit Symbol: lange drücken zeigt kurz, was sie machen (wie bei der Einkaufsliste) – der Druck löst dann nichts aus
    const root = this.shadowRoot;
    let lpTimer = null, lpFired = false;
    const lpBtn = (t) => { const b = t?.closest?.("button"); return b && !(b.innerText || "").trim() && (b.getAttribute("title") || b.getAttribute("aria-label")) ? b : null; };
    root.addEventListener("pointerdown", (e) => {
      const b = lpBtn(e.target);
      clearTimeout(lpTimer); lpFired = false;
      if (!b) return;
      const text = b.getAttribute("title") || b.getAttribute("aria-label");
      lpTimer = setTimeout(() => { lpFired = true; try { navigator.vibrate?.(20); } catch (_) { /* egal */ } this._toast(text); }, 550);
    }, true);
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) root.addEventListener(ev, () => clearTimeout(lpTimer), true);
    root.addEventListener("click", (e) => { if (lpFired) { lpFired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    root.addEventListener("contextmenu", (e) => { if (lpBtn(e.target)) e.preventDefault(); }, true);
    // 🖱️ Schnellknopf-Leiste am PC mit der Maus ziehen (und mit dem Mausrad) – am Handy wischt man ja eh (Marco)
    let qd = null;
    root.addEventListener("pointerdown", (e) => {
      const bar = e.pointerType === "mouse" && e.button === 0 && e.target.closest?.(".quick");
      qd = bar && bar.scrollWidth > bar.clientWidth ? { bar, x: e.clientX, left: bar.scrollLeft, moved: false } : null;
    });
    root.addEventListener("pointermove", (e) => {
      if (!qd) return;
      if (!e.buttons) { qd = null; return; } // Maustaste schon los (außerhalb losgelassen)
      const dx = e.clientX - qd.x;
      if (!qd.moved && Math.abs(dx) < 6) return; // kleiner Wackler = normaler Klick
      qd.moved = true; qd.bar.scrollLeft = qd.left - dx; e.preventDefault();
    });
    root.addEventListener("pointerup", () => { if (qd?.moved) { const b = qd.bar; b.dataset.dragged = "1"; setTimeout(() => delete b.dataset.dragged, 60); } qd = null; });
    root.addEventListener("click", (e) => { if (e.target.closest?.(".quick")?.dataset.dragged) { e.stopImmediatePropagation(); e.preventDefault(); } }, true); // nach dem Ziehen keinen Knopf auslösen
    root.addEventListener("wheel", (e) => { const bar = e.target.closest?.(".quick"); if (!bar || bar.scrollWidth <= bar.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; bar.scrollLeft += e.deltaY; e.preventDefault(); }, { passive: false });
    // ⌨️ Am PC: Ziffern, ⌫, Enter und Esc gehen auch auf dem PIN-Zahlenfeld
    this._onKey = (e) => {
      if (this._calc && this.isConnected && !this._padShown && !e.ctrlKey && !e.metaKey && !e.altKey) { // 🧮 Taschenrechner per Tastatur (Marco) – nicht, wenn man gerade in einem Feld tippt
        const t = e.composedPath?.()[0];
        if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || "")) return;
        const map = { "+": "+", "-": "−", "*": "×", x: "×", X: "×", "/": "÷", ":": "÷", "%": "%", ",": ",", ".": ",", "=": "=", Enter: "=", Backspace: "⌫", Delete: "C", Escape: "C", v: "V", V: "V" };
        const k = /^\d$/.test(e.key) ? e.key : map[e.key];
        const b = k && this.shadowRoot.querySelector(`.calc [data-a="ckey"][data-v="${k}"]`);
        if (!b) return;
        e.preventDefault(); e.stopPropagation();
        b.click();
        return;
      }
      if (!this._padShown || !this.isConnected || !this._pad) return;
      if (/^\d$/.test(e.key)) this._padPress(e.key);
      else if (e.key === "Backspace") this._padPress("⌫");
      else if (e.key === "Enter" || e.code === "NumpadEnter") this._padPress("✔");
      else if (e.key === "Escape") this.shadowRoot.querySelector('[data-a="back"]')?.click();
      else return;
      e.preventDefault(); e.stopPropagation();
    };
  }

  static getStubConfig() { return { title: "Fixkosten" }; }
  getCardSize() { return 8; }
  static getConfigElement() { return document.createElement("fixkosten-card-editor"); }
  setConfig(config) {
    this._config = { title: "Fixkosten", ...config };
    // 📚 Welches Buch? (leer = erstes Buch). Jedes Buch hat im Handy seinen eigenen Postausgang.
    const book = String(this._config.buch || "").trim();
    if (book !== (this._book ?? "")) {
      const changed = this._book !== undefined;
      this._book = book;
      const sfx = book ? "_" + book.toLowerCase().replace(/[^a-z0-9äöüß]+/g, "_") : "";
      this._qk = QKEY + sfx; this._dk = DKEY + sfx;
      this._queue = store.get(this._qk, []);
      if (changed) { this._unsub?.then((u) => u?.()).catch(() => {}); this._unsub = null; this._server = null; if (this._hass) { this._subscribe(); this._render(); } }
    }
    if (this._hidden == null) this._hidden = !!this._config.privat; // 🙈 Beträge erst nach Antippen zeigen
    if (this._hass) { const before = FK_LANG; this._useLang(); if (before !== FK_LANG) { this._force = true; this._render(); } }
  }
  // 🌍 Sprache: „language:“ in der Karte (de/en) oder die Sprache von Home Assistant
  _useLang() {
    const lang = fkWantLang(this._hass, this._config);
    if (lang !== FK_LANG) { FK_LANG = lang; for (const c of FK_CARDS) if (c !== this) { c._force = true; c._render(); } }
    if (FK_LANG !== "de") fkLoadDict();
  }

  get _app() { return !!window.__fkOfflineApp; }
  _bk() { return this._book ? { book: this._book } : {}; } // 📚 an jede Anfrage: welches Buch

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    this._useLang(); // 🌍
    if (first) {
      if (this._app) this._server = store.get(this._dk, null); // 📱 letzter Stand – auch ohne Netz
      this._subscribe();
      this._render();
    }
    if (hass.connected !== false) this._flush();
  }

  connectedCallback() { if (this._hass && !this._unsub) this._subscribe(); document.addEventListener("keydown", this._onKey, true); }
  disconnectedCallback() { this._tickRO?.disconnect(); this._awakeStop(); this._unsub?.then((u) => u?.()).catch(() => {}); this._unsub = null; document.removeEventListener("keydown", this._onKey, true); }

  _subscribe() {
    if (this._unsub || !this._hass?.connection) return;
    this._unsub = this._hass.connection.subscribeMessage((data) => {
      this._server = data;
      if (this._app) store.put(this._dk, data);
      this._render();
    }, { type: "fixkosten/subscribe", ...this._bk() }).catch((err) => { this._err = err?.message || String(err); this._unsub = null; this._render(); });
  }

  // Der Stand, den man sieht = Stand von HA + alles, was noch im Postausgang liegt
  get _data() {
    if (!this._server) return null;
    const d = JSON.parse(JSON.stringify(this._server));
    for (const k of ["groups", "posten", "einnahmen", "toepfe", "staende", "konten", "bookings", "history"]) d[k] = d[k] || [];
    d.paid = d.paid || {}; d.received = d.received || {}; d.konto = d.konto || {}; d.settings = d.settings || {}; d.log = d.log || [];
    for (const op of this._queue) applyLocal(d, op);
    d.summary = summary(d);
    return d;
  }

  // ---------------------------------------------------------------- 📮 Änderungen verschicken (mit Postausgang)
  _send(op) {
    op = { op_id: uid(), ts: Date.now(), ...op };
    this._queue.push(op);
    if (this._hass?.connected === false) this._wasOff = true; // 📴 ohne Netz eingetragen – später „Wieder online“ melden
    this._saveQueue();
    this._render();
    this._flush();
    return op;
  }
  // 💾 Postausgang im Handy speichern – und der Offline-App Bescheid sagen (die kann im Hintergrund nachschicken, wie bei der Einkaufsliste)
  _saveQueue() {
    store.put(this._qk, this._queue);
    try { window.dispatchEvent(new CustomEvent("fixkosten-queue", { detail: { key: this._qk, book: this._book || "", ops: this._queue.slice() } })); } catch (_) { /* egal */ }
  }
  // 🔄 Offline-App: Diese Änderungen hat der Hintergrund-Helfer schon nach Home Assistant gebracht – aus dem Postausgang nehmen
  _dropSent(ids) {
    const done = new Set(ids || []);
    const before = this._queue.length;
    this._queue = this._queue.filter((o) => !done.has(o.op_id));
    if (this._queue.length === before) return 0;
    this._saveQueue();
    this._render();
    return before - this._queue.length;
  }
  async _flush() {
    if (this._flushing || !this._queue.length || !this._hass) return;
    this._flushing = true;
    try {
      const batch = this._queue.slice(0, 100);
      const res = await this._hass.callWS({ type: "fixkosten/apply", ops: batch, ...this._bk() });
      const done = new Set(batch.map((o) => o.op_id));
      const failed = (res?.results || []).filter((r) => !r.ok);
      this._queue = this._queue.filter((o) => !done.has(o.op_id));
      this._saveQueue();
      this._sentOff = (this._sentOff || 0) + (this._wasOff ? batch.length - failed.length : 0);
      if (failed.length) this._toast("⚠️ " + failed.map((f) => f.error).join(", "));
      this._render();
      if (this._queue.length) setTimeout(() => this._flush(), 50);
      else if (this._wasOff) { // ✅ Netz wieder da und alles angekommen – kurz Bescheid sagen (wie bei der Einkaufsliste)
        const n = this._sentOff;
        this._wasOff = false; this._sentOff = 0;
        if (n > 0 && !failed.length) this._toast(n === 1 ? "✅ Wieder online – 1 Änderung nachgeschickt" : `✅ Wieder online – ${n} Änderungen nachgeschickt`);
      }
    } catch (_) {
      // 📴 kein Netz – bleibt im Postausgang, nächster Versuch beim nächsten Kontakt
      this._wasOff = true;
      clearTimeout(this._retry);
      this._retry = setTimeout(() => this._flush(), 15000);
    } finally { this._flushing = false; }
  }

  _toast(message) {
    this.dispatchEvent(new CustomEvent("hass-notification", { detail: { message: fkT(message) }, bubbles: true, composed: true }));
  }

  // ---------------------------------------------------------------- 🖼️ Zeichnen (Optik wie die Einkaufsliste)
  _m(v, cls = "") { return `<span class="${cls} ${this._hidden ? "hidden-amt" : ""}">${money(v)}</span>`; }
  // 🙈 Verschleierter Betrag (Einnahmen, Töpfe, Komplett): PC = Maus drüber, Handy = antippen → 4 Sekunden sichtbar
  _mv(v, key, cls = "") {
    if (this._hidden || this._data?.settings?.veil === false) return this._m(v, cls);
    const on = this._peek?.key === key && this._peek.until > Date.now();
    return `<span class="${cls} veil ${on ? "peek" : ""}" data-a="peek" data-v="${esc(key)}" title="Antippen = 4 Sekunden zeigen">${money(v)}</span>`;
  }
  // 📂 Abschnitt zum Auf- und Zuklappen (Standard: zu)
  _ghc(key, icon, color, title, right = "") {
    const open = this._openSec.has(key);
    return `<div class="ghead click" data-a="sec" data-v="${esc(key)}"><span class="gdot" style="--gc:${color}">${ic(icon)}</span><span>${title}</span><span class="n">${right}</span><span class="chev">${ic(open ? "chevron-up" : "chevron-down")}</span></div>`;
  }
  _gh(icon, color, title, right = "") {
    return `<div class="ghead"><span class="gdot" style="--gc:${color}">${ic(icon)}</span><span>${title}</span><span class="n">${right}</span></div>`;
  }
  _inHaApp() { return !!this._hass?.auth?.external && !this._app; }
  _awakeHint() { return this._inHaApp() ? "💡 Bildschirm bleibt nur an mit: HA-App → Einstellungen → Companion App → „Keep screen On“ einschalten" : "💡 Der Bildschirm kann hier nicht angehalten werden – bitte in den Handy-Einstellungen die Bildschirmzeit erhöhen"; }
  _awakeStop() { this._awakeOn = false; if (this._awakeVis) document.removeEventListener("visibilitychange", this._awakeVis); this._awakeVis = null; try { this._awakeH?.stop(); } catch (_) { /* egal */ } this._awakeH = null; }
  _lb(t) { return this._labels ? `<span class="lbl">${esc(t)}</span>` : ""; } // 🔤 Beschriftung unter einem Symbol-Knopf
  _greet() {
    const h = new Date().getHours();
    const g = h < 11 ? "☀️ Guten Morgen" : h < 18 ? "🌤️ Hallo" : "🌙 Guten Abend";
    const name = String(this._hass?.user?.name || "").split(" ")[0];
    return name ? `${g}, ${esc(name)}` : g;
  }

  _render() {
    // ✍️ Nicht neu zeichnen, während jemand tippt – sonst springt der Cursor weg
    if (this._dragging) { this._pending = true; return; } // ⠿ beim Ziehen nicht neu zeichnen
    const a = this.shadowRoot.activeElement;
    if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT") && !this._force) { this._pending = true; return; }
    this._force = false;
    const d = this._data;
    fkSetMoney(d?.settings?.currency, FK_LANG); // 💱
    this._labels = !!d?.settings?.labels; // 🔤 Text unter den Symbol-Knöpfen (für alle)
    this.classList.toggle("labels", this._labels);
    this.classList.toggle("calm", !!store.get(CALMKEY, false)); // 🧘 Ruhiger Modus (nur dieses Gerät)
    const online = this._hass?.connected !== false;
    const q = this._queue.length;
    const pill = q ? `<button class="pill wait" data-a="tab" data-v="home">⏳ ${q} ${q === 1 ? "wartet" : "warten"}</button>`
      : online ? `<button class="pill" data-a="tab" data-v="home">🟢 verbunden</button>`
      : `<button class="pill off" data-a="tab" data-v="home">${this._app ? "📴 offline – letzter Stand" : "🔴 keine Verbindung"}</button>`;
    // 🟢 Leiste ÜBER der Karte (mit ⚙️ wie bei der Einkaufsliste) und Knöpfe UNTER der Karte
    const top = `<div class="topbar">${pill}<span class="grow">${this._greet()}</span>${d ? `<button class="iconbtn ${this._view === "set" ? "on" : ""}" data-a="tab" data-v="set" title="Einstellungen">${ic("cog-outline")}<span class="lbl">Einstellungen</span></button>` : ""}<span class="ver" translate="no">v${FK_VERSION}</span></div>`;
    const lockAll = !!(d && d.pin && d.settings?.lock_all && !(this._app && window.__fkAppLock?.on?.())); // in der Offline-App mit Fingerabdruck reicht der Fingerabdruck // 🔒 ganze Karte gesperrt (Schalter in ⚙️ → Schutz)
    const locked = !!(d && d.pin && !pinOpen() && (lockAll || this._view === "edit" || this._view === "set"));
    this._lockAll = lockAll && locked;
    if (lockAll && !locked) { clearTimeout(this._relockT); this._relockT = setTimeout(() => { this._force = true; this._render(); }, Math.max(1000, PIN_LOCK.until - Date.now() + 500)); } // ⏳ nach 10 Min. Ruhe wieder zu
    if (locked && this._pad?.step !== "unlock") this._pad = { purpose: "unlock", step: "unlock", buf: "", back: "home" };
    if (!locked && this._pad?.step === "unlock") this._pad = null;
    const page = !d ? null : this._pad ? this._padPage(d) : this._view === "guide" ? { icon: "book-open-variant", color: "#3949ab", title: "Anleitung", html: this._guideView() }
      : this._view === "konto" ? this._kontoPage(d) : this._view === "set" && this._sheet ? this._sheetPage(d) : null;
    this._padShown = !!(d && this._pad);
    if (this._view !== "set") this._setOpen = null; // 🗂️ wie bei der Einkaufsliste: wer die Einstellungen verlässt, findet beim nächsten Mal alles zugeklappt
    // ✕ / ← oben rechts wie bei der Einkaufsliste: ✕ = zurück zur Übersicht, ← = eine Stufe zurück
    const deeper = !!(this._pad ? this._pad.back === "sheet" : this._view === "set" && this._sheet);
    const showBack = !!(d && !this._lockAll && (this._view === "set" || this._view === "guide" || this._view === "konto" || this._pad));
    const appLock = this._app && !!window.__fkAppLock?.on?.();
    const isLocked = d?.pin && !pinOpen();
    if (this._lockAll) this._calc = null; // 🔒 gesperrt: kein Rechner (der kennt „Verfügbar“)
    const inSet = this._view === "set"; // ⚙️ in den Einstellungen braucht man weder Rechner noch Auge (wie bei der Einkaufsliste)
    if (inSet) this._calc = null;
    const tools = this._lockAll ? "" : `${inSet ? "" : `<button class="iconbtn ${this._calc ? "on" : ""}" data-a="calc" title="Taschenrechner">${ic("calculator-variant-outline")}${this._lb("Rechner")}</button>
      <button class="iconbtn ${this._hidden ? "on" : ""}" data-a="hide" title="Beträge ${this._hidden ? "zeigen" : "verstecken"}">${ic(this._hidden ? "eye-off-outline" : "eye-outline")}${this._lb(this._hidden ? "Zeigen" : "Verstecken")}</button>
      <button class="iconbtn awake ${this._awakeOn ? "on" : ""}" data-a="awake" title="${this._awakeOn ? "Bildschirm immer an – antippen zum Ausschalten" : "Bildschirm immer an (antippen)"}" aria-label="Bildschirm immer an">${ic(this._awakeOn ? "lightbulb-on" : "lightbulb-outline")}${this._lb("Bildschirm")}</button>`}
      <button class="iconbtn" data-a="lock" title="${appLock ? "App jetzt sperren" : isLocked ? "Gesperrt – PIN nötig für ⚙️ und Bearbeiten" : "Jetzt sperren"}">${ic(isLocked && !appLock ? "lock-outline" : "lock-open-variant-outline")}${this._lb(isLocked && !appLock ? "Gesperrt" : "Sperren")}</button>
      ${showBack ? `<button class="iconbtn" data-a="back" title="${deeper ? "Zurück" : "Schließen"}">${ic(deeper ? "arrow-left" : "close")}${this._lb(deeper ? "Zurück" : "Schließen")}</button>` : ""}`;
    let body;
    if (!d) {
      body = this._err ? `<div class="empty">⚠️ ${esc(this._err)}<br>Ist die Integration „Fixkosten“ eingerichtet?</div>` : `<div class="empty">⏳ Lade …</div>`;
    } else {
      const openFix = d.summary.groups.reduce((n, g) => n + g.count - g.done, 0), openBk = d.bookings.filter((b) => !b.cleared).length;
      const open = openFix + openBk; // 🔵 offene Fixkosten + Ausgaben, die noch nicht abgebucht sind
      const tabs = [["home", "view-dashboard-outline", "Übersicht"], ["stat", "chart-bar", "Statistik"], ["edit", "pencil-outline", "Bearbeiten"]]; // 📊 Statistik als eigener Reiter (der Rückblick steht zusätzlich in ⚙️ → Daten)
      // 🐷 Maskottchen statt Geldbörse (Schalter in ⚙️ → Ansicht) – hüpft einmal, wenn die letzte Fixkosten abgehakt wird
      const hop = this._prevOpenFix > 0 && openFix === 0 && d.posten.length > 0;
      this._prevOpenFix = openFix;
      const logo = d.settings.mascot ? `<span class="logo mascotbox ${hop ? "hop" : ""}" data-a="tab" data-v="home" title="Zurück zur Übersicht">${fkMascotSvg(fkMascotMood(d), fkMascotDeco())}</span>`
        : `<span class="logo" data-a="tab" data-v="home" title="Zurück zur Übersicht">${ic("wallet-outline")}</span>`;
      body = `<div class="head"><div class="title">${logo}${open && !this._lockAll ? `<span class="badge" data-a="tab" data-v="home" title="noch offen: ${openFix} Fixkosten, ${openBk} Ausgaben">${open}</span>` : ""}</div>${tools}</div>`;
      body += this._updHtml(d);
      if (!page && this._view !== "set") body += `<div class="tabs">${tabs.map(([k, i, l]) => `<button class="tab ${this._view === k ? "active" : ""}" data-a="tab" data-v="${k}">${ic(i)}${l}</button>`).join("")}</div>`;
      if (this._calc) body += this._calcView(d);
      if (!locked) pinTouch();
      body += page ? `<div class="sec pagehost"><div class="sechead"><span class="ic" style="--ic:${page.color}">${ic(page.icon)}</span><h3>${page.title}</h3></div><div class="pagebody">${page.html}</div></div>`
        : this._view === "edit" ? this._editView(d) : this._view === "stat" ? this._statView(d) : this._view === "set" ? this._setView(d) : this._homeView(d);
    }
    this.shadowRoot.innerHTML = `<style>${CSS}</style>${top}<ha-card>${body}</ha-card>
      <div class="foot"><button class="${this._view === "guide" ? "on" : ""}" data-a="tab" data-v="${this._view === "guide" ? "home" : "guide"}">${ic("book-open-page-variant-outline")}<span>Anleitung</span></button></div>
      ${this._belegView ? `<div class="belegview" data-a="belegclose" data-v="bg" role="dialog" aria-label="Beleg-Foto"><div class="bvtitle">${this._belegView.pdf ? "📄" : "📎"} ${esc(this._belegView.name)}</div>${!this._belegView.src ? `<div class="bvtitle">⏳ Lade …</div>` : this._belegView.pdf ? `${matchMedia("(hover:hover) and (pointer:fine)").matches ? `<iframe class="bvpdf" src="${this._belegView.url}" title="Beleg-PDF"></iframe>` : ""}<a class="btn" href="${this._belegView.url}" target="_blank" rel="noopener" download="${esc(String(this._belegView.name).replace(/[^\p{L}\p{N} _-]/gu, "") || "Beleg")}.pdf">${ic("file-pdf-box")}PDF öffnen</a>` : `<img src="${this._belegView.src}" alt="Beleg-Foto">`}<button class="btn" data-a="belegclose">${ic("close")}Schließen</button></div>` : ""}
      ${this._undo ? `<div class="undobar" role="status"><span class="ut">${esc(this._undo.label)}</span><button class="ub" data-a="undo">↩️ Rückgängig</button></div>` : ""}`;
    if (FK_LANG !== "de" && FK_DICT) { // 🌍 erst übersetzen, dann Emojis zu Symbolen machen
      try { fkCollectUser(this._data); if (this._config?.title && this._config.title !== "Fixkosten") FK_USER.add(fkNorm(this._config.title)); fkTranslateTree(this.shadowRoot); } catch (_) { /* dann eben Deutsch */ }
    }
    try { this._helpify(); } catch (_) { /* ⓘ ist nur Komfort */ }
    if (!window.__fkNoIcons) try { fkIconizeTree(this.shadowRoot); } catch (_) { /* Symbole sind nur Deko */ } // (__fkNoIcons nur für den Text-Sammler der Tests)
    this._bind();
    this._tickers();
    FK_CARDS.add(this);
    try { window.dispatchEvent(new CustomEvent("fixkosten-nav")); } catch (_) { /* egal */ }
  }

  // 🏃 Kleiner Text unter einem Schnellknopf passt nicht? Dann läuft er durch (Tempo nach Länge, nur wenn nötig – schont den Fire TV)
  // 1.0.7-beta.4: Handy-App zeichnet die Karte oft unsichtbar (alles 0 px) → ResizeObserver misst nach, sobald die Knöpfe sichtbar werden/ihre Größe ändern
  _tickers() {
    const all = [...this.shadowRoot.querySelectorAll(".chip small")];
    if (typeof ResizeObserver !== "undefined") {
      this._tickRO ||= new ResizeObserver(() => { if (this._tickRaf) return; this._tickRaf = requestAnimationFrame(() => { this._tickRaf = 0; this._tickMeasure(); }); });
      this._tickRO.disconnect();
      for (const sm of all) this._tickRO.observe(sm);
    }
    this._tickMeasure(all);
  }
  _tickMeasure(all = this.shadowRoot.querySelectorAll(".chip small")) {
    for (const sm of all) {
      const sp = sm.firstElementChild;
      if (!sp || !sm.clientWidth) continue; // unsichtbar: nichts entscheiden, der ResizeObserver meldet sich, wenn's sichtbar wird
      const run = sm.classList.contains("run"), pad = run ? sm.clientWidth : 0; // laufend hat der span vorne 100 % Abstand
      const need = sp.scrollWidth - pad > sm.clientWidth + 1;
      if (need === run) continue;
      sm.classList.toggle("run", need);
      if (need) sm.style.setProperty("--rt", `${Math.max(4, Math.round((sp.scrollWidth + sm.clientWidth) / 25))}s`);
    }
  }
  // ↩️ Zurück-Taste am Handy: ist die Karte gerade auf ihrer Startseite? Sonst geht „Zurück“ einen Schritt zurück.
  fixkostenIsRoot() { return !this._pad && !this._open && !["set", "guide", "konto"].includes(this._view); }
  fixkostenBack() {
    if (this.fixkostenIsRoot()) return false;
    if (this._pad?.step === "unlock") { this._pad = null; this._view = "home"; this._sheet = null; }
    else if (this._pad) { const back = this._pad.back; this._pad = null; if (back !== "sheet") { this._view = "home"; this._sheet = null; } }
    else if (this._open) this._open = null;
    else if (this._view === "set" && this._sheet === "quick" && this._qSel != null) this._qSel = null;
    else if (this._view === "set" && this._sheet) this._sheet = null;
    else { this._view = "home"; this._sheet = null; }
    this._force = true; this._render();
    return true;
  }

  // 🔄 Neue Version da? (Home Assistant hat eine andere Version als die geladene Karte) – wie bei der Einkaufsliste
  _updHtml(d) {
    const server = d.version;
    if (!server || server === FK_VERSION) return "";
    return fkVerCmp(server, FK_VERSION) > 0
      ? `<div class="updbar">🔄 <b>Neue Version ${esc(server)} ist da (hier läuft noch ${FK_VERSION}).</b><button class="btn small" data-a="reload">Neu laden</button></div>`
      : `<div class="updbar">🔄 <b>Die Karte ist schon ${FK_VERSION}, Home Assistant noch ${esc(server)} – bitte Home Assistant neu starten.</b></div>`;
  }

  // 🧮 Taschenrechner (rechnet selbst – kein eval)
  _calcView(d) {
    const c = this._calc;
    const res = calcEval(c.expr);
    const keys = [["C", "cl"], ["⌫", "cl"], ["%", "op"], ["÷", "op"], ["7"], ["8"], ["9"], ["×", "op"], ["4"], ["5"], ["6"], ["−", "op"], ["1"], ["2"], ["3"], ["+", "op"], ["V", "op"], ["0"], [","], ["=", "eq"]];
    return `<div class="calc"><div class="disp"><div class="expr">${esc(c.expr || " ")}</div><div class="res">${res == null ? "–" : money(res)}</div></div>
      <div class="keys">${keys.map(([k, cl]) => `<button class="${cl || ""}" data-a="ckey" data-v="${k}" title="${k === "V" ? "Verfügbar einsetzen" : ""}">${k}</button>`).join("")}</div>
      <div class="btnrow"><button class="btn small" data-a="cuse" data-v="pay" ${res == null ? "disabled" : ""}>${ic("credit-card-outline")}Als Ausgabe</button>
      <button class="btn small" data-a="cuse" data-v="balance" ${res == null ? "disabled" : ""}>${ic("bank-outline")}Als Kontostand</button>
      <button class="btn small" data-a="cuse" data-v="copy" ${res == null ? "disabled" : ""}>${ic("content-copy")}Kopieren</button></div></div>`;
  }

  _homeView(d) {
    const s = d.summary;
    const hc = s.available < 0 ? "var(--fk-red)" : "var(--fk-green)"; // 🟢 im Plus immer grün, 🔴 nur im Minus (die Warngrenze steuert nur den Warn-Sensor)
    const pct = s.balance > 0 ? Math.max(0, Math.min(100, (s.available / Math.max(s.balance, 1)) * 100)) : 0;
    const quick = d.settings.quick || [];
    const openBookings = d.bookings.filter((b) => !b.cleared).sort((a, b) => b.ts - a.ts);
    const multiBy = !!d.settings.show_by; // 👤 Name nur, wenn in ⚙️ → Ansicht eingeschaltet
    const upd = s.balance_updated ? new Date(s.balance_updated).toLocaleDateString(fkLoc(), { day: "2-digit", month: "2-digit" }) : "nie";
    let h = `<div class="hero" style="--hc:${hc}"><div class="lbl">Verfügbar${d.book && !d.book.primary ? ` · ${esc(d.book.title)}` : ""} · ${esc(this._monthName(d.month))}</div>
      <div class="big" data-a="hide">${this._m(s.available)}</div><div class="bar"><i style="width:${pct.toFixed(0)}%"></i></div></div>
      <div class="tiles">
        <button class="tile click" data-a="balance"><span>${ic("bank-outline")}Konto ${upd}</span><b>${this._m(s.balance)}</b></button>
        <div class="tile"><span>${ic("calendar-clock")}Fixkosten offen</span><b>${this._m(-s.fix_open, "neg")}</b></div>
        <div class="tile"><span>${ic("credit-card-outline")}Ausgaben offen</span><b>${this._m(-s.bookings_open, "neg")}</b></div>
      </div>`;
    // ⚠️ „Abbuchung fehlt?“ – oben ein kleiner oranger Hinweis, weil die Gruppen zugeklappt sind. Antippen klappt die Gruppe auf.
    // ⚠️ Nach 5 Tagen noch offen? Fixkosten mit festem Tag + Ausgaben, die noch nicht abgebucht sind – roter Rahmen (Marco)
    const vw = d.settings.view || {}, late = vw.fixkosten !== false ? s.late || [] : [], lateB = vw.ausgaben !== false ? s.late_bookings || [] : [];
    const canc = vw.fixkosten !== false ? cancelSoon(d) : []; // ⏰ Kündigungs-Wecker (immer frisch gerechnet – Datum zählt, nicht der Monat)
    if (canc.length) h += `<button class="latehint click cancelhint" data-a="lateopen" data-v="${esc(canc[0].group || "-")}" data-c="1" title="Antippen = zeigen">${ic("alarm")}<span class="lines"><span translate="no"><b>${canc.length === 1 ? fkL("Bald kündigen?", "Cancel soon?") : fkL(`${canc.length} Verträge bald kündigen?`, `${canc.length} contracts to cancel soon?`)}</b> ${canc.map((x) => `<span data-user>${esc(x.name)}</span> (${fkL("bis", "by")} ${esc(fkDmy(x.deadline))}${x.days === 0 ? fkL(", heute!", ", today!") : x.days === 1 ? fkL(", morgen", ", tomorrow") : fkL(`, noch ${x.days} Tage`, `, ${x.days} days left`)})`).join(" · ")}</span><span class="small">Sonst verlängert sich der Vertrag. Gekündigt? Am Posten „schon gekündigt“ anhaken.</span></span></button>`;
    if (late.length || lateB.length) {
      const lines = [];
      if (late.length) lines.push(`<span><b>${late.length === 1 ? "Abbuchung fehlt?" : `${late.length} Abbuchungen fehlen?`}</b> ${late.map((x) => `${esc(x.name)} (am ${fkDD(x.day)}.)`).join(" · ")}</span>`);
      if (lateB.length) lines.push(`<span><b>${lateB.length === 1 ? "Ausgabe noch nicht abgebucht?" : `${lateB.length} Ausgaben noch nicht abgebucht?`}</b> ${lateB.map((x) => `${esc(x.name)} (seit ${x.days} Tagen)`).join(" · ")}</span>`);
      h += `<button class="latehint click" data-a="lateopen" data-v="${late.length ? esc(late[0].group || "-") : ""}" title="Antippen = zeigen">${ic("alert-outline")}<span class="lines">${lines.join("")}</span></button>`;
    }
    const v = d.settings.view || {}, show = (k) => v[k] !== false; // 👁️ Ansicht für alle (der Hinweis „Nächste Abbuchung“ oben ist weg – Marco: der Tag steht am Posten)

    // 💳 Ausgaben
    if (show("ausgaben")) {
    const bOpen = !this._openSec.has("ausgaben_zu"); // 💳 Standard offen – zugeklappt verschwindet nur die Liste, Schnellknöpfe + Eingabe bleiben
    h += `<div class="ghead click" data-a="sec" data-v="ausgaben_zu"><span class="gdot" style="--gc:#ff9800">${ic("credit-card-outline")}</span><span>Ausgaben</span><span class="n">noch nicht abgebucht · ${this._m(-s.bookings_open)}${!bOpen && openBookings.length ? ` · ${openBookings.length}` : ""}</span><span class="chev">${ic(bOpen ? "chevron-up" : "chevron-down")}</span></div>`;
    const qchip = (q) => { // 🎯 mit Budget: dünner Balken unten + „noch 9 €“ (rot, wenn drüber)
      // ohne Budget: „31,00 € diesen Monat“ (bei 0 € gar nichts) – Marco 16.12. (beta.3: Text doch wieder mit rein). Zu lang für den Knopf = Lauftext (_tickers)
      const bud = qbudOf(d, q), sp = qspentOf(d, q), over = bud && sp > bud, pct = bud ? Math.min(100, Math.round((sp / bud) * 100)) : 0;
      const col = over ? "#e53935" : pct >= 80 ? "#fb8c00" : "#43a047", sub = bud || sp > 0;
      const small = bud ? (over ? `${esc(money(sp - bud))} drüber` : `noch ${esc(money(bud - sp))}`) : sp > 0 ? `${esc(money(sp))} diesen Monat` : "";
      return `<button class="chip ${this._quickName === q ? "on" : ""} ${bud ? "bud" : sub ? "spent" : ""} ${over ? "over" : ""}" style="--qc:${qcolOf(d, q)}${bud ? `;--bw:${pct}%;--bc:${col}` : ""}" data-a="quick" data-v="${esc(q)}" ${bud ? `title="${esc(`${money(sp)} von ${money(bud)} diesen Monat`)}"` : ""}>${qiconOf(d, q) ? `<ha-icon icon="${esc(qiconOf(d, q))}"></ha-icon>` : ""}${esc(q)}${sub ? `<small class="${this._hidden ? "hidden-amt" : ""}" ${bud ? "" : `title="${esc(`${money(sp)} diesen Monat`)}"`}><span>${small}</span></small>` : ""}${bud ? `<i class="bbar"></i>` : ""}</button>`;
    };
    h += `<div class="quick">${quick.map(qchip).join("")}</div>
      <form class="add" data-a="booking"><input name="name" placeholder="Wofür? z. B. Bäckerei" value="${esc(this._quickName || "")}" autocomplete="off">
      <input name="amount" class="amount" placeholder="${money(0)}" inputmode="decimal" autocomplete="off" value="${esc(this._prefAmount || "")}"><button class="addbtn out" type="submit" title="Eintragen">${ic("minus")}</button></form><div class="sugg" hidden></div>`; // 💡 Vorschläge beim Tippen (1.0.7-beta.6) · ➖ rot: Geld geht raus (Marco, 1.0.7-beta.5)
    if (bOpen) h += openBookings.length ? openBookings.map((b) => { const lb = lateB.find((x) => x.id === b.id); return (`<div class="item click ${lb ? "late" : ""}" style="--cc:${qcol(d, b.name) || "#ff9800"}" data-a="open" data-k="booking" data-id="${esc(b.id)}" title="Antippen = ändern"><button class="chk" data-a="clear" data-id="${esc(b.id)}" title="Antippen, wenn es auf dem Konto abgebucht ist" aria-label="abgebucht"></button><div class="n"><b>${esc(b.name)}</b><div class="meta"><span class="tag">${new Date(b.ts).toLocaleDateString(fkLoc(), { weekday: "short", day: "2-digit", month: "2-digit" })}</span>${lb ? `<span class="tag late" title="Seit ${lb.days} Tagen nicht abgebucht – vergessen zu haken oder hat die Bank nicht abgebucht?">⚠️ seit ${lb.days} Tagen offen</span>` : ""}${b.by && multiBy ? `<span class="tag">${esc(b.by)}</span>` : ""}${this._queue.some((o) => o.op_id === b.id) ? `<span class="tag wait">⏳ wartet</span>` : ""}</div></div>
      <div class="amt">${this._m(-b.amount, "neg")}</div>
      <button class="iconbtn" data-a="bdel" data-id="${esc(b.id)}" title="Löschen">${ic("close")}${this._lb("löschen")}</button></div>` + (this._open?.kind === "booking" && this._open.id === b.id ? this._bookingForm(b) : "")); }).join("") : `<div class="empty">Nichts offen 🎉</div>`;
    }

    // 📋 Fixkosten nach Gruppen
    // ⏸️ Pausierte stehen mit drin, gelten aber als abgehakt (zählen nicht mit)
    const shown = (p) => p.active === false || !!d.skip?.[p.id] || countsThisMonth(d, p); // ⏭️ ausgesetzte auch
    if (show("fixkosten")) {
    for (const g of s.groups) {
      const items = d.posten.filter((p) => p.group === g.id && shown(p));
      if (!items.length) continue;
      const k = "g:" + g.id, sumOpen = items.filter((p) => countsThisMonth(d, p) && !d.paid[p.id]?.paid).reduce((x, p) => x + pamt(d, p), 0);
      const nLate = late.filter((x) => x.group === g.id).length; // ⚠️ auch zugeklappt sichtbar
      h += this._ghc(k, "calendar-month-outline", gcol(d, g.id), esc(g.name), `${nLate ? `<span class="latecnt" title="Abbuchung fehlt?">${ic("alert-outline")}${nLate}</span> ` : ""}${g.done} / ${g.count}${sumOpen ? ` · ${this._m(-sumOpen, "neg")}` : " ✅"}`);
      if (this._openSec.has(k)) h += items.map((p) => this._postenRow(d, p)).join("");
    }
    const loose = d.posten.filter((p) => !d.groups.some((g) => g.id === p.group) && shown(p));
    if (loose.length) h += this._ghc("g:-", "calendar-month-outline", "#9e9e9e", "Ohne Gruppe", String(loose.length)) + (this._openSec.has("g:-") ? loose.map((p) => this._postenRow(d, p)).join("") : "");
    if (!d.posten.length) h += `<div class="empty">Noch keine Fixkosten. Unter „Bearbeiten“ anlegen oder unter ⚙️ eine CSV-Datei einlesen.</div>`;
    }

    // 💰 Einnahmen (nur Info)
    if (d.einnahmen.length && show("einnahmen")) {
      h += this._ghc("einnahmen", "cash-plus", "var(--fk-green)", "Einnahmen (Info)", this._mv(s.income_total, "inc", "pos"));
      if (this._openSec.has("einnahmen")) h += d.einnahmen.filter((e) => countsThisMonth(d, e)).map((e) => { const on = !!d.received?.[e.id]?.paid; return `<div class="item ${on ? "done" : ""}" style="--cc:var(--fk-green)"><button class="chk ${on ? "on" : ""}" data-a="recv" data-id="${esc(e.id)}" aria-label="ist gebucht" title="${on ? "Ist gebucht ✓ – antippen = doch nicht" : "Antippen, wenn es auf dem Konto ist"}">${on ? ic("check") : ""}</button><div class="n"><b>${esc(e.name)}</b>${e.day || e.date ? `<div class="meta">${e.day ? `<span class="tag" title="fester Tag">am ${fkDD(e.day)}.</span>` : ""}${e.date ? `<span class="tag">${esc(e.date)}</span>` : ""}</div>` : ""}</div><div class="amt">${this._m(e.amount, "pos")}</div></div>`; }).join("");
    }
    // 🧾 Offene Stände
    if (show("staende")) {
      const cl = s.claims ?? d.staende.filter((x) => x.dir === "get").reduce((a, x) => a + x.amount, 0), hasPay = d.staende.some((x) => x.dir !== "get");
      // 📅 Sortierung wie bei den Ausgaben: neuestes Datum oben
      const list = [...d.staende].sort((a, b) => (b.updated || 0) - (a.updated || 0)), sOpen = this._openSec.has("staende");
      // 📂 zuklappbar wie Töpfe und Einnahmen (beim Öffnen zu), Summen rot/grün in der Überschrift
      h += this._ghc("staende", "file-document-alert-outline", "var(--fk-red)", "Offene Stände", `${d.settings.debts_subtract && d.staende.length ? "mitgerechnet · " : ""}${[hasPay ? this._m(-s.debts, "neg") : "", cl ? this._m(cl, "pos") : ""].filter(Boolean).join(" · ") || "nichts offen"}${!sOpen && d.staende.length ? ` · ${d.staende.length}` : ""}`);
      // ➕ Eingabe wie bei den Ausgaben – klappt hier aber mit zu (Marco). Oben wählen: ich muss zahlen / ich bekomme
      if (sOpen) {
        const get = this._standDir === "get";
        h += `<div class="quick"><button class="chip ${get ? "" : "on"}" style="--qc:var(--fk-red)" data-a="sdir" data-v="pay">Ich muss zahlen</button><button class="chip ${get ? "on" : ""}" style="--qc:var(--fk-green)" data-a="sdir" data-v="get">Ich bekomme</button></div>
      <form class="add" data-a="standadd"><input name="name" placeholder="${get ? "Von wem? z. B. Kumpel" : "Wem? z. B. Handwerker"}" autocomplete="off">
      <input name="amount" class="amount" placeholder="${money(0)}" inputmode="decimal" autocomplete="off"><button class="addbtn" type="submit" title="Eintragen">${ic("plus")}</button></form>`;
        // 🧾 so wie eingetragen (rot = ich muss zahlen, grün = ich bekomme) · unter dem Namen: Datum → bekomme/zahle → Notiz
        // ✏️ Antippen = Bearbeiten klappt darunter auf (wie bei den Ausgaben), grüner Haken = erledigt
        h += list.length ? list.map((x) => { const get = x.dir === "get"; return `<div class="item click" style="--cc:var(${get ? "--fk-green" : "--fk-red"})" data-a="open" data-k="stand" data-id="${esc(x.id)}" title="Antippen = ändern"><div class="n"><b>${esc(x.name)}</b><div class="meta">${x.updated ? `<span class="tag" title="eingetragen am">${new Date(x.updated).toLocaleDateString(fkLoc(), { weekday: "short", day: "2-digit", month: "2-digit", ...(new Date(x.updated).getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) })}</span>` : ""}<span class="tag">${get ? "ich bekomme" : "ich muss zahlen"}</span>${x.note ? `<span class="tag">${esc(x.note)}</span>` : ""}</div></div><div class="amt">${get ? this._m(x.amount, "pos") : this._m(-x.amount, "neg")}</div>
        <button class="iconbtn okbtn" data-a="settle" data-id="${esc(x.id)}" title="${get ? "✓ Habe ich bekommen" : "✓ Ist beglichen"}" aria-label="${get ? "bekommen" : "beglichen"}">${ic("check-bold")}${this._lb(get ? "bekommen" : "beglichen")}</button></div>` + (this._open?.kind === "stand" && this._open.id === x.id ? this._form(d, "stand", x) : ""); }).join("") : `<div class="empty">Nichts offen 🎉</div>`;
      }
    }
    // 🐷 Töpfe
    if (d.toepfe.length && show("toepfe")) {
      h += this._ghc("toepfe", "piggy-bank-outline", "#e91e63", "Töpfe", this._mv(s.pots_total, "pots"));
      // ✏️ Zahl antippen = direkt in der Zeile ändern (wie der Kontostand, aber ohne eigene Seite) · Name antippen = ➖ ➕ · Stand · Umbuchen
      if (this._openSec.has("toepfe")) h += d.toepfe.map((t) => ((this._potEdit === t.id ? `<form class="item potinline" style="--cc:#e91e63" data-a="potset" data-id="${esc(t.id)}"><div class="n"><b>${esc(t.name)}</b></div><input name="stand" class="amount" inputmode="decimal" autocomplete="off" aria-label="Neuer Stand" value="${numDe(Number(t.amount) || 0)}"><button class="iconbtn potbtn okbtn" type="submit" title="Speichern" aria-label="speichern">${ic("check-bold")}</button></form>` : `<div class="item click" style="--cc:#e91e63" data-a="open" data-k="pot" data-id="${esc(t.id)}" title="Antippen = rausnehmen, zurücklegen, umbuchen"><div class="n"><b>${esc(t.name)}</b>${t.lent > 0 || t.updated ? `<div class="meta">${t.updated ? `<span class="tag" title="zuletzt geändert">${new Date(t.updated).toLocaleDateString(fkLoc(), { weekday: "short", day: "2-digit", month: "2-digit" })}</span>` : ""}${t.lent > 0 ? `<span class="tag lent">${this._m(t.lent)} geliehen</span>` : ""}</div>` : ""}</div><div class="amt click" data-a="potamt" data-id="${esc(t.id)}" title="Antippen = neuen Stand eintippen">${this._m(t.amount)}</div></div>`) + (this._open?.kind === "pot" && this._open.id === t.id ? this._potForm(t) : ""))).join("");
      h += `<div class="sum"><span>Komplett (Verfügbar + Töpfe)</span>${this._mv(s.total, "total")}</div>`;
    }
    // 🏦 Meine Konten (nur Info)
    if (d.konten.length && show("konten")) {
      h += this._ghc("konten", "bank-outline", "var(--pc)", "Meine Konten", String(d.konten.length));
      if (this._openSec.has("konten")) h += d.konten.map((k) => `<div class="item"><div class="n"><b>${esc(k.name)}</b><div class="meta"><span class="tag ${this._hidden ? "hidden-amt" : ""}" style="font-family:monospace">${esc(k.iban)}</span>${k.note ? `<span class="tag">${esc(k.note)}</span>` : ""}</div></div>
        <button class="iconbtn" data-a="copy" data-id="${esc(k.id)}" title="IBAN kopieren">${ic("content-copy")}${this._lb("kopieren")}</button></div>`).join("");
    }
    return h;
  }
  // 🐷 Topf: rausnehmen, zurücklegen oder Stand ändern
  _potForm(t) {
    // 🐷 Schlank (Marco): Kopf antippen = zu · Zeile 1 Betrag ➖ ➕ · Zeile 2 Stand korrigieren ✓ ✕ – nur Symbole, lange drücken zeigt den Namen
    // 🔀 Zeile 3: umbuchen – aufs 🏦 Konto (Kontostand steigt, endgültig) oder in einen anderen Topf
    const lent = Number(t.lent) || 0, others = this._data.toepfe.filter((x) => x.id !== t.id);
    const xfer = `<form class="potrow xfer" data-a="potxfer" data-id="${esc(t.id)}"><span class="potlbl">Umbuchen nach</span><select name="to" aria-label="Umbuchen nach"><option value="konto">🏦 Konto</option><option value="bar">💶 Bargeld</option>${others.map((x) => `<option value="${esc(x.id)}" data-user>${esc(x.name)}</option>`).join("")}</select><input name="amount" class="amount" inputmode="decimal" autocomplete="off" placeholder="Betrag ${FK_MONEY.sym}" aria-label="Betrag zum Umbuchen"><button class="iconbtn potbtn okbtn" type="submit" title="Umbuchen" aria-label="Umbuchen">${ic("swap-horizontal")}${this._lb("umbuchen")}</button></form>`;
    return `<div class="edit potbox" style="--cc:#e91e63"><div class="pothead" data-a="cancel" title="Zuklappen"><b>${esc(t.name)}</b> · ${this._m(t.amount)}${lent > 0 ? ` <button type="button" class="tag lent lentbtn" data-a="lentoff" data-id="${esc(t.id)}" title="Antippen = nicht mehr zurücklegen">${this._m(lent)} geliehen ${ic("close")}</button>` : ""}</div>
      <form class="potrow" data-a="potmove" data-id="${esc(t.id)}"><input name="amount" class="amount" inputmode="decimal" autocomplete="off" placeholder="Betrag ${FK_MONEY.sym}" aria-label="Betrag" value="${lent > 0 ? numDe(lent) : ""}"><button class="iconbtn potbtn" type="submit" name="act" value="take" title="Rausnehmen" aria-label="Rausnehmen">${ic("minus")}${this._lb("raus")}</button><button class="iconbtn potbtn okbtn" type="submit" name="act" value="return" title="Zurücklegen" aria-label="Zurücklegen">${ic("plus")}${this._lb("zurück")}</button></form>
      <form class="potrow set" data-a="potset" data-id="${esc(t.id)}"><span class="potlbl">Stand korrigieren</span><input name="stand" class="amount" inputmode="decimal" autocomplete="off" aria-label="Stand korrigieren" value="${numDe(Number(t.amount) || 0)}"><button class="iconbtn potbtn okbtn" type="submit" title="Stand speichern" aria-label="Stand speichern">${ic("check-bold")}${this._lb("speichern")}</button><button type="button" class="iconbtn potbtn" data-a="cancel" title="Abbrechen" aria-label="Abbrechen">${ic("close")}${this._lb("abbrechen")}</button></form>${xfer}</div>`;
  }
  // 🏦 Kontostand eintragen – eigene Seite wie bei der Einkaufsliste
  _kontoPage(d) {
    const upd = d.summary.balance_updated ? new Date(d.summary.balance_updated).toLocaleString(fkLoc(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "noch nie";
    return { icon: "bank-outline", color: "#0288d1", title: "Kontostand", html: `<p class="small">Den Stand aus deiner Bank-App eintragen. Zuletzt: <b>${upd}</b></p>
      <form class="edit" data-a="kontosave"><div class="f"><label class="wide">Kontostand (${FK_MONEY.sym})<input name="balance" inputmode="decimal" autocomplete="off" value="${numDe(d.summary.balance)}"></label></div>
      <div class="btnrow end"><button type="button" class="btn" data-a="back">${ic("close")}Abbrechen</button><button class="btn main" type="submit">${ic("check")}Speichern</button></div></form>` };
  }
  // ✏️ Ausgabe ändern (Name und Betrag)
  _bookingForm(b) {
    return `<form class="edit" data-a="bsave" data-id="${esc(b.id)}" style="--cc:#ff9800"><div class="f"><label class="wide">Wofür?<input name="name" value="${esc(b.name)}" autocomplete="off"></label>
      <label>Betrag (${FK_MONEY.sym})<input name="amount" inputmode="decimal" autocomplete="off" value="${numDe(b.amount)}"></label></div>
      <div class="btnrow end"><button type="button" class="btn" data-a="bdel" data-id="${esc(b.id)}">${ic("delete-outline")}Löschen</button><button type="button" class="btn" data-a="cancel">${ic("close")}Abbrechen</button><button class="btn main" type="submit">${ic("check")}Speichern</button></div></form>`;
  }
  _postenRow(d, p) {
    const paused = p.active === false, skipped = !paused && !!d.skip?.[p.id]; // ⏭️ diesen Monat ausgesetzt
    const on = paused || skipped || !!d.paid[p.id]?.paid;
    const special = d.month_price?.[p.id], mon = this._monthName(d.month).split(" ")[0];
    const mpOpen = this._open?.kind === "mprice" && this._open.id === p.id;
    const late = !on && (d.summary?.late || []).some((x) => x.id === p.id); // ⚠️ Abbuchung fehlt?
    const ci = p.cancelled ? null : fkCancelInfo(p), cSoon = !!ci && d.settings.cancel_on !== false && !paused && ci.days >= 0 && ci.days <= FK_CANCEL_DAYS; // ⏰ Kündigungs-Wecker
    const cTag = p.cancelled && p.contract_end ? `<span class="tag" translate="no" title="${fkL("Schon gekündigt – nach dem Laufzeit-Ende zählt der Posten nicht mehr", "Already cancelled – after the end of the term the item stops counting")}">✂️ ${fkL("gekündigt zum", "cancelled as of")} ${esc(fkDmy(p.contract_end))}</span>`
      : cSoon ? `<span class="tag late" translate="no" title="${fkL(`Läuft bis ${esc(fkDmy(ci.end))} – sonst verlängert er sich`, `Runs until ${esc(fkDmy(ci.end))} – otherwise it renews`)}">⏰ ${fkL("kündigen bis", "cancel by")} ${esc(fkDmy(ci.deadline))}</span>`
      : ci ? `<span class="tag" translate="no" title="${fkL("Läuft bis", "Runs until")} ${esc(fkDmy(ci.end))}">📄 ${fkL("kündbar bis", "cancellable until")} ${esc(fkDmy(ci.deadline))}</span>` : "";
    const pc = paused ? null : priceChange(p); // 📈 teurer/billiger in den letzten 12 Monaten
    const pcTag = pc ? `<span class="tag ${pc.diff > 0 ? "up" : "down"} ${this._hidden ? "hidden-amt" : ""}" title="${esc(`Vorher ${money(pc.before)}, jetzt ${money(pc.after)} (${pc.diff > 0 ? "+" : ""}${pc.pct} %)`)}">${pc.diff > 0 ? "📈 +" : "📉 −"}${esc(money(Math.abs(pc.diff)))} seit ${esc(new Date(pc.ts).toLocaleDateString(fkLoc(), { month: "short", year: "numeric" }))}</span>` : "";
    const belegTag = p.beleg ? (p.beleg.type === "pdf" ? `<span class="tag click" data-a="beleg" data-id="${esc(p.id)}" title="Beleg-PDF ansehen">📄 Beleg</span>` : `<span class="tag click" data-a="beleg" data-id="${esc(p.id)}" title="Beleg-Foto ansehen">📎 Beleg</span>`) : "";
    const mpForm = () => { // 💶 Preis nur für diesen Monat – klappt UNTER der Zeile auf, die Zeile bleibt stehen (wie in der Einkaufsliste)
      return `<form class="edit potbox" data-a="mpsave" data-id="${esc(p.id)}" style="--cc:${gcol(d, p.group)}"><div class="pothead" data-a="cancel" title="Zuklappen">Normal ${this._m(pnorm(d, p))}</div>
        <div class="potrow set${special != null ? " mp3" : ""}"><span class="potlbl">Nur im ${esc(mon)}</span><input name="amount" class="amount" inputmode="decimal" autocomplete="off" aria-label="Preis nur diesen Monat" value="${numDe(pamt(d, p))}"><button class="iconbtn potbtn okbtn" type="submit" title="Preis nur für diesen Monat speichern" aria-label="speichern">${ic("check-bold")}${this._lb("speichern")}</button>${special != null ? `<button type="button" class="iconbtn potbtn" data-a="mpreset" data-id="${esc(p.id)}" title="Wieder normaler Preis" aria-label="normaler Preis">${ic("restore")}${this._lb("normal")}</button>` : ""}<button type="button" class="iconbtn potbtn" data-a="cancel" title="Abbrechen" aria-label="Abbrechen">${ic("close")}${this._lb("abbrechen")}</button></div>
        <p class="small">Gilt nur diesen Monat. Nächsten Monat ist wieder ${this._m(p.amount)} da.</p>
        <div class="btnrow">${skipped ? `<button type="button" class="btn" data-a="skip" data-id="${esc(p.id)}" data-v="0">${ic("restore")}Doch abbuchen</button>` : `<button type="button" class="btn" data-a="skip" data-id="${esc(p.id)}" data-v="1">${ic("skip-next")}Diesen Monat aussetzen</button>`}</div></form>`;
    };
    return `<div class="item ${on ? "done" : ""} ${mpOpen ? "opened" : ""} ${paused ? "paused" : ""} ${late ? "late" : ""} ${cSoon ? "cancel" : ""}" style="--cc:${late || cSoon ? "#fb8c00" : gcol(d, p.group)}">${paused ? `<span class="chk on" title="pausiert – zählt nicht mit">${ic("pause")}</span>` : skipped ? `<span class="chk on" title="diesen Monat ausgesetzt – zählt nicht mit">${ic("skip-next")}</span>` : `<button class="chk ${on ? "on" : ""}" data-a="paid" data-id="${esc(p.id)}" aria-label="abhaken">${on ? ic("check") : ""}</button>`}
      <div class="n"><b>${esc(p.name)}</b><div class="meta">${paused ? `<span class="tag">⏸️ pausiert</span>` : ""}${skipped ? `<span class="tag" title="Nächsten Monat wird wieder normal abgebucht">⏭️ im ${esc(mon)} ausgesetzt</span>` : ""}${d.overdue?.[p.id] ? (on ? `<span class="tag" translate="no" title="${fkL("War überfällig und ist jetzt bezahlt – bleibt bis zum nächsten Monat hier stehen", "Was overdue and is paid now – stays here until next month")}">📅 ${fkL("aus", "from")} ${esc(fkMonthName(d.overdue[p.id]))}</span>` : `<span class="tag late" translate="no" title="${fkL("Noch nicht bezahlt, aus einem früheren Monat übernommen", "Not paid yet, carried over from an earlier month")}">⚠️ ${fkL("überfällig seit", "overdue since")} ${esc(fkMonthName(d.overdue[p.id]))}</span>`) : ""}${d.overdue?.[p.id] && special == null && dueThisMonth(d, p) ? `<span class="tag" translate="no" title="${fkL("Der Betrag ist die alte Rechnung und die von diesem Monat zusammen – ein Haken gilt für beide", "The amount is the old bill plus this month’s – one tick covers both")}">${fkL("davon", "of which")} ${this._m(pdebt(d, p))} ${fkL("von früher", "from before")}</span>` : ""}${p.day ? `<span class="tag">am ${fkDD(p.day)}.</span>` : ""}${pcTag}${belegTag}${late ? `<span class="tag late" title="Seit dem ${fkDD(p.day)}. fällig und noch kein Haken: vergessen zu haken – oder hat die Bank nicht abgebucht?">⚠️ Abbuchung fehlt?</span>` : ""}${cTag}${p.until ? `<span class="tag" title="Ratenzahlung bis ${esc(fkUntil(p.until))}">${this._rates(d, p)}</span>` : ""}<span class="tag">${esc((PAY[p.pay] || PAY.keine)[0])}</span>${!paused && on && d.paid[p.id]?.ts ? `<span class="tag" title="abgehakt am">✓ ${fkDay(d.paid[p.id].ts)}</span>` : ""}${special != null ? `<span class="tag mp" title="normal ${esc(money(pnorm(d, p)))}">✏️ nur ${esc(mon)}</span>` : ""}${p.note ? `<span class="tag">${esc(p.note)}</span>` : ""}</div></div>
      <div class="amt ${paused ? "" : "click"}" ${paused ? "" : `data-a="mprice" data-id="${esc(p.id)}" title="Antippen = Preis nur für diesen Monat ändern"`}>${this._m(-pamt(d, p), "neg")}</div></div>${mpOpen ? mpForm() : ""}`;
  }
  // 💳 „noch 3 Raten“ / „letzte Rate“ / „abbezahlt 🎉“
  _rates(d, p) { const n = ratesLeft(d, p); if (n != null && n < 1 && d.overdue?.[p.id] && !d.paid?.[p.id]?.paid) return "letzte Rate"; return n == null ? "" : n < 1 ? "abbezahlt 🎉" : n === 1 ? "letzte Rate" : `noch ${n} Raten`; }
  _monthName(mk) { const m = Number(String(mk || "").slice(5, 7)); return m ? (FK_LANG === "en" ? MONTHS_EN : MONTHS)[m - 1] + " " + String(mk).slice(0, 4) : ""; }

  _editView(d) {
    // ⠿ Griff vorne zum Ziehen. Posten lassen sich auch in eine andere Gruppe ziehen.
    const row = (kind, it, rowText, sortable) => (`<div class="item click ${it.active === false ? "done" : ""}" data-a="open" data-k="${kind}" data-id="${esc(it.id)}" ${sortable ? `data-row="${esc(it.id)}"` : ""}>${sortable ? `<span class="grip" data-grip="${kind}" title="Ziehen zum Verschieben">${ic("drag")}</span>` : ""}<div class="n"><b>${it.active === false ? "⏸️ " : ""}${esc(it.name)}</b>${rowText(it) ? `<div class="meta">${rowText(it).filter(Boolean).map((x) => `<span class="tag">${esc(x)}</span>`).join("")}</div>` : ""}</div>${"amount" in it ? `<div class="amt">${this._m(it.amount)}</div>` : ""}${sortable ? "" : `<span class="iconbtn">${ic("pencil-outline")}</span>`}</div>` + (this._open?.kind === kind && this._open.id === it.id ? this._form(d, kind, it) : ""));
    // 📂 Alles zuklappbar wie in der Übersicht (beim Öffnen zu, Name + Anzahl im Kopf). ＋ Neu klappt den Abschnitt auf.
    const isOpen = (kind) => this._openSec.has("e:" + kind) || (this._open && (this._open.kind === kind || (kind === "posten" && this._open.kind === "gruppe")));
    const newBtn = (kind, label = "Neu") => `<button class="btn small" data-a="new" data-k="${kind}">${ic("plus")}${label}</button>`;
    const head = (kind, icon, color, title, n, help = "", btns = newBtn(kind)) => `<div class="ghead click" data-a="sec" data-v="e:${kind}"><span class="gdot" style="--gc:${color}">${ic(icon)}</span><span>${title}</span><span class="n">${n}</span>${btns}<span class="chev">${ic(isOpen(kind) ? "chevron-up" : "chevron-down")}</span></div>`; // ⓘ nur noch in ⚙️ – hier zu aufdringlich (Marco)
    const form = (kind) => (this._open?.kind === kind && this._open.id === "new" ? this._form(d, kind, {}) : "");
    const list = (kind, items, rowText, sortable = true) => (items.length ? `<div class="olist" data-list="${kind}">${items.map((it) => row(kind, it, rowText, sortable)).join("")}</div>` : `<div class="empty">Noch leer.</div>`);
    const resetBtn = (scope, label) => `<div class="btnrow"><button class="btn" data-a="resetpart" data-v="${scope}">${ic("undo-variant")}${label}</button></div>`;
    const groups = [...d.groups];
    const ptext = (p) => [p.day ? `am ${fkDD(p.day)}.` : "", p.until ? `${this._rates(d, p)} · bis ${fkUntil(p.until)}` : "", (PAY[p.pay] || PAY.keine)[0], p.months?.length ? p.months.map((m) => MONTHS[m - 1]).join(", ") : ""];
    // 📋 Fixkosten: eine Liste mit Gruppen-Trennern – wer unter einen Trenner gezogen wird, landet in dieser Gruppe.
    // 🗂️ Darunter die Gruppen selbst (gehören zu den Fixkosten, Marco) mit ＋ Gruppe, und ↩️ Haken zurücksetzen.
    const loose = d.posten.filter((p) => !groups.some((g) => g.id === p.group));
    let h = head("posten", "calendar-month-outline", "var(--pc)", "Fixkosten", String(d.posten.length),
      "⠿ Am Griff ziehen = Reihenfolge ändern, auch in eine andere Gruppe. <b>＋ Gruppe</b> legt eine Gruppe an (z. B. „ab dem 15.“), Gruppe antippen = Name, Starttag oder löschen. <b>↩️ Haken zurücksetzen</b> nimmt alle Fixkosten-Haken dieses Monats weg, dazu alle Sonderpreise und „Aussetzen“ (wie sonst automatisch am Monatsanfang).",
      newBtn("posten") + newBtn("gruppe", "Gruppe"));
    if (isOpen("posten")) {
      h += form("posten") + (d.posten.length ? `<div class="olist" data-list="posten">`
        + groups.map((g) => `<div class="gsub" data-gid="${esc(g.id)}">${esc(g.name)}</div>` + d.posten.filter((p) => p.group === g.id).map((p) => row("posten", p, ptext, true)).join("")).join("")
        + (loose.length ? `<div class="gsub">ohne Gruppe</div>` + loose.map((p) => row("posten", p, ptext, true)).join("") : "") + `</div>` : `<div class="empty">Noch leer.</div>`);
      h += `<div class="gsub">🗂️ Gruppen</div>` + form("gruppe") + list("gruppe", groups, (g) => [`ab dem ${fkDD(g.start_day)}.`]);
      h += `<div class="btnrow"><button class="btn" data-a="sortday" data-v="posten">${ic("sort-calendar-ascending")}Nach Tag sortieren</button></div>`; // 📅 jede Gruppe für sich, ohne Tag hinten
      h += this._monthBtn(d) || resetBtn("paid", "Fixkosten-Haken zurücksetzen");
    }
    h += head("einnahme", "cash-plus", "var(--fk-green)", "Einnahmen (Info)", String(d.einnahmen.length), "<b>↩️ Haken zurücksetzen</b> nimmt alle Einnahmen-Haken („ist auf dem Konto“) dieses Monats weg – die Fixkosten bleiben, wie sie sind.");
    if (isOpen("einnahme")) h += form("einnahme") + list("einnahme", d.einnahmen, (e) => [e.day ? `am ${fkDD(e.day)}.` : "", e.date]) + `<div class="btnrow"><button class="btn" data-a="sortday" data-v="einnahme">${ic("sort-calendar-ascending")}Nach Tag sortieren</button></div>` + resetBtn("received", "Einnahmen-Haken zurücksetzen"); // 💵 wie Fixkosten (1.0.7-beta.5)
    h += head("topf", "piggy-bank-outline", "#e91e63", "Töpfe", String(d.toepfe.length));
    if (isOpen("topf")) h += form("topf") + list("topf", d.toepfe, () => null);
    // 🧾 Offene Stände werden in der Übersicht angelegt, geändert und erledigt – hier nur noch, wenn sie dort ausgeblendet sind (sonst käme man nicht mehr ran)
    if (d.settings.view?.staende === false) {
      h += head("stand", "file-document-alert-outline", "var(--fk-red)", "Offene Stände", String(d.staende.length));
      if (isOpen("stand")) h += form("stand") + list("stand", d.staende, (x) => [x.dir === "get" ? "ich bekomme" : "ich muss zahlen", x.note]);
    }
    h += head("konto", "bank-outline", "var(--pc)", "Meine Konten (Info)", String(d.konten.length));
    if (isOpen("konto")) h += form("konto") + list("konto", d.konten, (k) => [k.iban]);
    return h;
  }

  // ↩️ Löschen mit „Rückgängig“ statt Nachfrage
  _removeWithUndo(kind, id, op, label) {
    const d = this._data, key = kind === "booking" ? "bookings" : KIND[kind];
    const idx = d[key].findIndex((x) => x.id === id);
    if (idx < 0) return;
    const item = JSON.parse(JSON.stringify(d[key][idx]));
    delete item.waiting;
    clearTimeout(this._undoT);
    this._undo = { label: `${label}: „${item.name}“`, op: { type: "restore", kind, item, index: idx } };
    this._undoT = setTimeout(() => { this._undo = null; this._force = true; this._render(); }, 8000);
    this._send(op);
  }

  // ⠿ Reihenfolge aus der Liste ablesen und an HA schicken
  _sendOrder(listEl) {
    if (listEl.dataset.list === "quick") { this._quickSave([...listEl.children].map((x) => x.dataset.row).filter(Boolean)); return; } // ⚡ neue Reihenfolge der Schnellknöpfe
    const kind = listEl.dataset.list, ids = [], groups = {};
    let gid = null;
    for (const el of listEl.children) {
      if (el.classList.contains("gsub")) gid = el.dataset.gid || null;
      else if (el.dataset.row) { ids.push(el.dataset.row); if (kind === "posten" && gid) groups[el.dataset.row] = gid; }
    }
    this._send({ type: "order", kind, ids, ...(kind === "posten" ? { groups } : {}) });
  }
  // ⚡ Schnellknöpfe wie die Kategorien der Einkaufsliste: erst die Liste, antippen = nur diesen Knopf einstellen
  _quickHtml(d) {
    const st = d.settings, list = st.quick || [];
    const sel = this._qSel != null ? list.find((q) => q === this._qSel) : null;
    const icOf = (q) => qiconOf(d, q) || "mdi:lightning-bolt-outline";
    if (sel != null) {
      const k = String(sel).trim().toLowerCase(), cur = qiconOf(d, sel), own = !!st.quick_colors?.[k];
      return `
        <div class="storehead" style="--sc:${qcolOf(d, sel)}"><ha-icon icon="${esc(icOf(sel))}"></ha-icon><b>${esc(sel)}</b></div>
        <div class="srow"><input type="color" data-a="qcolor" data-v="${esc(k)}" value="${qcolOf(d, sel)}" title="Farbe"><input class="grow" data-a="qrename" data-v="${esc(sel)}" value="${esc(sel)}" maxlength="30" placeholder="Name, z. B. Bäckerei" title="Name"><button class="iconbtn" data-a="qdel" data-v="${esc(sel)}" title="Löschen">${ic("trash-can-outline")}</button></div>
        ${own ? `<div class="btnrow"><button class="btn" data-a="qcolreset" data-v="${esc(k)}">${ic("restore")}Wieder automatische Farbe</button></div>` : ""}
        <p class="small" style="margin-top:10px"><b>🎯 Budget im Monat</b> (leer = keins) – dann zeigt der Knopf „noch … €“ und einen Balken:</p>
        <div class="srow"><input class="grow amount" data-a="qbudget" data-v="${esc(k)}" inputmode="decimal" autocomplete="off" placeholder="z. B. 40" value="${qbudOf(d, sel) ? numDe(qbudOf(d, sel)) : ""}" aria-label="Budget im Monat"></div>
        <p class="small" style="margin-top:10px"><b>Symbol</b> – antippen zum Wählen:</p>
        <div class="qicons"><button class="qic ${cur ? "" : "on"}" data-a="qicon" data-v="${esc(k)}" data-i="" title="Kein Symbol">${ic("close")}</button>${QUICK_ICONS.map((n) => `<button class="qic ${cur === "mdi:" + n ? "on" : ""}" data-a="qicon" data-v="${esc(k)}" data-i="mdi:${n}" title="${n}">${ic(n)}</button>`).join("")}</div>
        <div class="btnrow end"><button class="btn main" data-a="qback">${ic("check")}Fertig</button></div>
        <p class="small">Name, Farbe, Symbol und Budget ändern, 🗑️ löscht den Knopf (mit Rückgängig). Ausgaben mit dem alten Namen behalten ihren Namen.</p>`;
    }
    return `
        <p class="small">Die Knöpfe über „Wofür?“ bei den Ausgaben – genau wie die Kategorien der Einkaufsliste.</p>
        <div class="storelist" data-list="quick">${list.map((q) => `<div class="srow storerow" data-row="${esc(q)}" style="--sc:${qcolOf(d, q)}"><span class="grip" data-grip="quick" title="Ziehen zum Verschieben">${ic("drag")}</span><button class="storepick grow" type="button" data-a="qsel" data-v="${esc(q)}"><ha-icon icon="${esc(icOf(q))}"></ha-icon><span><b>${esc(q)}</b><small>antippen zum Einstellen</small></span></button></div>`).join("")}</div>
        ${list.length < 16 ? `<form class="srow" data-a="qadd"><input class="grow" name="name" maxlength="30" placeholder="Neuer Knopf, z. B. Tankstelle" autocomplete="off"><button class="btn main" type="submit" title="Hinzufügen">${ic("plus")}Neu</button></form>` : `<p class="small">Mehr als 16 Knöpfe gehen nicht.</p>`}
        <p class="small">⠿ ziehen = Reihenfolge. Knopf antippen = Name, Farbe und Symbol ändern. Jeder Knopf behält seine Farbe, auch beim Umsortieren.</p>`;
  }
  _quickSave(list, extra = {}) {
    this._send({ type: "settings", settings: { quick: list, ...extra } });
  }
  // 📜 Nächster Vorfahre, der wirklich scrollt (auch über die Schatten-Grenze hinweg) – sonst die ganze Seite (wie bei der Einkaufsliste)
  _dragScroller(el) {
    for (let n = el; n; n = n.parentElement || n.getRootNode?.()?.host) {
      if (n === document.body || n === document.documentElement) break;
      const oy = getComputedStyle(n).overflowY;
      if ((oy === "auto" || oy === "scroll") && n.scrollHeight > n.clientHeight + 1) return n;
    }
    return document.scrollingElement || document.documentElement;
  }
  _startDrag(grip, ev) {
    const row = grip.closest("[data-row]"), list = row?.parentElement;
    if (!row || !list) return;
    ev.preventDefault(); ev.stopPropagation();
    this._dragging = true;
    row.classList.add("drag");
    const before = [...list.children].map((x) => x.dataset.row || x.dataset.gid || "-").join();
    const sc = this._dragScroller(row), dg = { y: ev.clientY, raf: 0, on: true };
    const place = () => { // Zeile live an die Stelle hängen, über der gerade der Finger ist – die anderen rücken sofort nach
      const y = dg.y;
      const others = [...list.children].filter((x) => x !== row && (x.dataset.row || x.classList.contains("gsub")));
      let target = null;
      for (const o of others) { const r = o.getBoundingClientRect(); if (y < r.top + r.height / 2) { target = o; break; } }
      if (target && target.classList.contains("gsub") && target === list.firstElementChild) target = target.nextElementSibling;
      if (target) { if (target !== row.nextElementSibling) list.insertBefore(row, target); }
      else if (row !== list.lastElementChild) list.appendChild(row);
    };
    const tick = () => { // 📜 Am oberen/unteren Rand scrollt die Seite von selbst mit – je näher am Rand, desto schneller
      dg.raf = 0;
      if (!dg.on) return;
      const win = sc === document.scrollingElement || sc === document.documentElement;
      const top = win ? 0 : sc.getBoundingClientRect().top, bot = win ? window.innerHeight : sc.getBoundingClientRect().bottom;
      const edge = Math.min(90, (bot - top) / 5); // oben großzügig: dort sitzt oft die feste Kopfzeile von Home Assistant
      const v = dg.y < top + edge ? -Math.ceil((top + edge - dg.y) / 4) : dg.y > bot - edge ? Math.ceil((dg.y - (bot - edge)) / 4) : 0;
      if (v) {
        const was = sc.scrollTop;
        sc.scrollTop += Math.max(-18, Math.min(18, v));
        if (sc.scrollTop !== was) place(); // Seite hat sich bewegt → Zeile wandert mit
        dg.raf = requestAnimationFrame(tick);
      }
    };
    const move = (e) => {
      dg.y = e.clientY;
      place();
      if (!dg.raf) dg.raf = requestAnimationFrame(tick);
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      dg.on = false; cancelAnimationFrame(dg.raf);
      row.classList.remove("drag");
      this._dragging = false; this._dragEnd = Date.now();
      const after = [...list.children].map((x) => x.dataset.row || x.dataset.gid || "-").join();
      if (after !== before) this._sendOrder(list); else if (this._pending) { this._pending = false; this._force = true; this._render(); }
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  }
  _form(d, kind, it) {
    const isNew = !it.id;
    const f = [`<label class="wide">Name<input name="name" value="${esc(it.name || "")}" required></label>`];
    if (kind === "konto") f.push(`<label class="wide">IBAN<input name="iban" value="${esc(it.iban || "")}" autocapitalize="characters" spellcheck="false" style="font-family:monospace"></label>`, `<label class="wide">Notiz (z. B. BIC/BLZ)<input name="note" value="${esc(it.note || "")}"></label>`);
    if (kind !== "gruppe" && kind !== "konto") f.push(`<label>Betrag (${FK_MONEY.sym})<input name="amount" inputmode="decimal" value="${it.amount != null ? numDe(it.amount) : ""}"></label>`);
    if (kind === "posten") {
      f.push(`<label>Gruppe<select name="group">${d.groups.map((g) => `<option value="${esc(g.id)}" ${g.id === (it.group || d.groups[0]?.id) ? "selected" : ""}>${esc(g.name)}</option>`).join("")}</select></label>`);
      f.push(`<label>Fester Tag (frei lassen = keiner)<input name="day" type="number" min="1" max="31" inputmode="numeric" placeholder="z. B. 5" value="${it.day || ""}"></label>`);
      { // 💳 Raten bis: zwei einfache Auswahlen (Monat + Jahr) statt Kalender – da lässt sich das Jahr überall ändern
        const [uy, um] = String(it.until || "").split("-");
        const y0 = new Date().getFullYear(), years = [];
        for (let y = Math.min(y0, Number(uy) || y0); y <= Math.max(y0 + 15, Number(uy) || 0); y++) years.push(y);
        const MON = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
        f.push(`<label>Raten bis (letzter Monat, leer = keine Raten)<span style="display:flex;gap:6px"><select name="until_m" style="flex:1"><option value="">– keine Raten –</option>${MON.map((n, i) => `<option value="${String(i + 1).padStart(2, "0")}" ${Number(um) === i + 1 ? "selected" : ""}>${n}</option>`).join("")}</select><select name="until_y" style="flex:none;width:auto">${years.map((y) => `<option value="${y}" ${String(y) === (uy || String(y0)) ? "selected" : ""}>${y}</option>`).join("")}</select></span></label>`);
      }
      // ⏰ Kündigungs-Wecker: Laufzeit-Ende, Frist und Verlängerung (alles freiwillig)
      f.push(`<label>Vertrag läuft bis (leer = kein Wecker)<input name="contract_end" type="date" value="${esc(it.contract_end || "")}"></label>`);
      f.push(`<label>Kündigungsfrist (Monate)<input name="notice" type="number" min="0" max="24" inputmode="numeric" placeholder="z. B. 3" value="${it.notice ?? ""}"></label>`);
      f.push(`<label>Verlängert sich um (Monate, 0 = gar nicht)<input name="renew" type="number" min="0" max="36" inputmode="numeric" placeholder="12" value="${it.renew ?? ""}"></label>`);
      f.push(`<label class="wide" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" class="swchk" name="cancelled" ${it.cancelled ? "checked" : ""}> schon gekündigt (kein Wecker, nach dem Laufzeit-Ende zählt er nicht mehr)</label>`);
      f.push(`<label>Zahlart<select name="pay">${Object.entries(PAY).map(([k, v]) => `<option value="${k}" ${k === (it.pay || "keine") ? "selected" : ""}>${v[0]}</option>`).join("")}</select></label>`);
      if (it.prices?.length) { // 📈 Preis-Verlauf (neueste oben)
        f.push(`<div class="wide small"><b>📈 Preis-Verlauf</b><ul class="pricelist">${[...it.prices].reverse().map((x) => `<li>${esc(new Date(x.ts).toLocaleDateString(fkLoc(), { day: "2-digit", month: "2-digit", year: "numeric" }))}: ${this._m(x.old)} → ${this._m(x.new)}</li>`).join("")}</ul></div>`);
      }
      // 📎 Beleg als Foto oder 📄 PDF (Vertrag, Rechnung …) – geht nur mit Netz
      f.push(isNew ? `<div class="wide small">📎 Beleg: erst speichern, dann hier ein Foto oder PDF anhängen.</div>`
        : `<div class="wide"><div class="small"><b>📎 Beleg</b> (Foto oder PDF: Vertrag, Rechnung …)${it.beleg?.type === "pdf" ? ` · 📄 PDF, ${esc(fkSize(it.beleg.size))}` : ""}</div><div class="belegbox">${it.beleg ? `<button type="button" class="btn" data-a="beleg" data-id="${esc(it.id)}">${ic(it.beleg.type === "pdf" ? "file-pdf-box" : "image-outline")}Ansehen</button>` : ""}
          <label class="btn">${ic(it.beleg ? "camera-retake-outline" : "paperclip")}${it.beleg ? "Ersetzen" : "Foto oder PDF anhängen"}<input type="file" accept="image/*,application/pdf,.pdf" data-a="belegfile" data-id="${esc(it.id)}"></label>
          ${it.beleg ? `<button type="button" class="btn" data-a="belegdel" data-id="${esc(it.id)}">${ic("delete-outline")}Entfernen</button>` : ""}${this._belegBusy === it.id ? `<span class="small">⏳ lädt hoch …</span>` : ""}</div></div>`);
    }
    if (kind === "einnahme") f.push(`<label>Fester Tag (frei lassen = keiner)<input name="day" type="number" min="1" max="31" inputmode="numeric" placeholder="z. B. 27" value="${it.day || (isNew ? "" : fkIncDay(it.date) || "")}"></label>`); // 📅 1.0.7-beta.3
    if (kind === "einnahme") f.push(`<label>Datum / Info<input name="date" value="${esc(it.date || "")}" placeholder="z. B. 30.01.2026"></label>`);
    if (kind === "stand") { const t = it.updated ? new Date(it.updated) : new Date(), iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; f.push(`<label>Datum<input name="date" type="date" value="${iso}"></label>`); } // 📅 Datum änderbar (Marco)
    if (kind === "stand") f.push(`<label>Wer zahlt?<select name="dir"><option value="pay" ${it.dir !== "get" ? "selected" : ""}>Ich muss zahlen</option><option value="get" ${it.dir === "get" ? "selected" : ""}>Ich bekomme</option></select></label>`, `<label>Notiz<input name="note" value="${esc(it.note || "")}"></label>`);
    if (kind === "posten" || kind === "einnahme") {
      f.push(`<label class="wide">Notiz<input name="note" value="${esc(it.note || "")}"></label>`);
      const months = it.months || [];
      f.push(`<label class="wide">Nur in diesen Monaten (nichts gewählt = jeden Monat)<div class="months">${MONTHS.map((m, i) => `<button type="button" data-a="month" data-v="${i + 1}" class="${months.includes(i + 1) ? "on" : ""}">${m}</button>`).join("")}</div></label>`);
      f.push(`<label class="wide" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" class="swchk" name="active" ${it.active === false ? "" : "checked"}> aktiv (aus = pausiert, zählt nicht mit)</label>`);
    }
    if (kind === "gruppe") f.push(`<label>Starttag (1–28)<input name="start_day" type="number" min="1" max="28" value="${it.start_day || 1}"></label>`);
    return `<form class="edit" data-a="save" data-k="${kind}" data-id="${esc(it.id || "")}"><div class="f">${f.join("")}</div>
      <div class="btnrow end">${isNew ? "" : `<button type="button" class="btn" data-a="del" data-k="${kind}" data-id="${esc(it.id)}">${ic("delete-outline")}Löschen</button>`}
      <button type="button" class="btn" data-a="cancel">${ic("close")}Abbrechen</button><button class="btn main" type="submit">${ic("check")}Speichern</button></div></form>`;
  }

  // 📊 Statistik: Durchschnitt, bester/schlechtester Monat, Vergleich und Jahressumme – nur aus dem, was schon gemerkt ist
  _statView(d) {
    // 📊 Statistik zum Verstehen (Marco 13.11.: „man versteht das meiste nicht“): ganze Sätze statt Zahlenkacheln,
    // überall dieselben Wörter (Ausgegeben = Fixkosten + Ausgaben, Eingenommen, Übrig = „Verfügbar“ am Monatsende), ⓘ an jedem Kasten
    const L = (de, en) => (FK_LANG === "en" ? en : de); // Sätze mit Zahlen gleich zweisprachig (das Wörterbuch kann keine Zahlen)
    const hist = d.history || [], s = d.summary, spent = (x) => (x.fix_total || 0) + (x.bookings || 0);
    const cur = { month: d.month, fix_total: s.fix_total, income_total: s.income_total, bookings: s.bookings_month, available_end: s.available };
    const avg = (f) => hist.reduce((a, x) => a + f(x), 0) / hist.length;
    const mn = (x) => esc(this._monthName(x.month));
    // 📊 1.0.7-beta.6 (Marco): jeder Kasten zum Einklappen – Überschrift antippen. Standard zu, wie der Rest der Karte (nichts gemerkt)
    const head = (icon, color, title) => { const k = `stz:${icon}:${String(title).replace(/<[^>]*>/g, "")}`, on = this._openSec.has(k);
      return `<div class="sechead click" data-a="sec" data-v="${esc(k)}" role="button" aria-expanded="${on}"><span class="ic" style="--ic:${color}">${ic(icon)}</span><h3>${title}</h3><span class="chev">${ic(on ? "chevron-up" : "chevron-down")}</span></div>`; };
    const help = (de, en) => `<p class="small help stat">${L(de, en)}</p>`;
    // 📈 Veränderung als Wort: „9 % weniger“ – grün, wenn es gut für dich ist
    const diff = (a, b, moreIsGood) => {
      if (!b) return "";
      const p = Math.round(((a - b) / Math.abs(b)) * 100);
      if (!p) return `<span class="trend">${L("genauso viel wie", "the same as")}</span>`;
      const good = moreIsGood ? p > 0 : p < 0;
      return `<span class="trend ${good ? "down" : "up"}">${Math.abs(p)} % ${p > 0 ? L("mehr", "more") : L("weniger", "less")}</span> ${L("als", "than")}`;
    };
    // 📊 1.0.7-beta.7 (Marco: „Style immer von der EL“): Reiter-Pillen oben wie die Statistik der Einkaufsliste – K = Konto, M = Monate, A = Ausgaben
    let K = this._curveHtml(d, L, head, help), M = "", A = "";
    if ((d.settings.view || {}).plan !== false) K += this._planHtml(d, L, head, help); // 📅 Nächste 30 Tage (ausblendbar in 👁️ Ansicht)
    if (hist.length) {
      const best = hist.reduce((a, x) => (x.available_end > a.available_end ? x : a)), worst = hist.reduce((a, x) => (x.available_end < a.available_end ? x : a));
      const sp = avg(spent), inc = avg((x) => x.income_total || 0), left = avg((x) => x.available_end || 0);
      M += `<div class="sec">${head("chart-line", "#5e35b1", L("Dein Monat im Schnitt", "Your average month"))}
        <p class="share">${L(`Du gibst im Monat <b>${this._m(sp)}</b> aus und nimmst <b>${this._m(inc)}</b> ein. Am Monatsende bleiben dir <b>${this._m(left, left < 0 ? "neg" : "pos")}</b> übrig.`, `You spend <b>${this._m(sp)}</b> a month and take in <b>${this._m(inc)}</b>. At the end of the month <b>${this._m(left, left < 0 ? "neg" : "pos")}</b> is left.`)}</p>
        ${hist.length > 1 ? `<p class="share small">🏆 ${L("Am meisten übrig", "Most left")}: <b>${mn(best)}</b> (${this._m(best.available_end)}) · 🙈 ${L("am wenigsten", "least")}: <b>${mn(worst)}</b> (${this._m(worst.available_end)})</p>` : ""}
        ${help(`<b>Ausgegeben</b> = Fixkosten + Ausgaben. <b>Übrig</b> = was am Monatsende noch bei „Verfügbar“ stand. Gerechnet aus ${hist.length} ${hist.length === 1 ? "fertigen Monat" : "fertigen Monaten"} – der laufende Monat zählt erst mit, wenn er vorbei ist.`, `<b>Spent</b> = fixed costs + expenses. <b>Left</b> = what “Available” showed at the end of the month. Based on ${hist.length} finished ${hist.length === 1 ? "month" : "months"} – the current month counts once it is over.`)}</div>`;
      const last = hist[hist.length - 1], prev = hist[hist.length - 2];
      const [ly, lm] = last.month.split("-"), yago = hist.find((x) => x.month === `${Number(ly) - 1}-${lm}`);
      const cmp = (o) => `<p class="share">${L("Ausgegeben", "Spent")}: ${diff(spent(last), spent(o), false)} ${L("im", "in")} <b>${mn(o)}</b> ${spent(last) <= spent(o) ? "👍" : "😕"}<br>${L("Eingenommen", "Taken in")}: ${diff(last.income_total, o.income_total, true)} ${L("im", "in")} <b>${mn(o)}</b></p>`;
      M += `<div class="sec">${head("compare-horizontal", "#00897b", L(`${mn(last)} im Vergleich`, `${mn(last)} compared`))}
        <p class="share">${L(`Im <b>${mn(last)}</b> hast du <b>${this._m(spent(last))}</b> ausgegeben und <b>${this._m(last.income_total)}</b> eingenommen.`, `In <b>${mn(last)}</b> you spent <b>${this._m(spent(last))}</b> and took in <b>${this._m(last.income_total)}</b>.`)}</p>
        ${prev && spent(prev) && prev.income_total ? cmp(prev) : ""}${yago && yago !== prev && spent(yago) && yago.income_total ? cmp(yago) : ""}
        ${prev ? "" : `<p class="small">${L("Den Vergleich gibt's ab dem zweiten fertigen Monat.", "The comparison starts with the second finished month.")}</p>`}
        ${help("Der letzte fertige Monat gegen den Monat davor (und gegen den gleichen Monat im Vorjahr, wenn es den schon gibt). <b>Grün</b> = gut für dich (weniger ausgegeben oder mehr eingenommen), <b>rot</b> = andersrum.", "The last finished month against the month before (and the same month last year, if there is one). <b>Green</b> = good for you (spent less or took in more), <b>red</b> = the other way round.")}</div>`;
    } else M += `<div class="sec"><p class="okmsg">${L("📊 Durchschnitt und Vergleich gibt's nach dem ersten Monatsende. Die Karte merkt sich jeden Monat von selbst.", "📊 Average and comparison appear after the first month has ended. The card remembers every month by itself.")}</p></div>`;
    const yr = d.month.slice(0, 4), ym = [...hist.filter((x) => x.month.startsWith(yr)), cur], sum = (f) => ym.reduce((a, x) => a + (f(x) || 0), 0);
    const yFix = sum((x) => x.fix_total), yBook = sum((x) => x.bookings), yInc = sum((x) => x.income_total);
    M += `<div class="sec">${head("calendar-month-outline", "#fb8c00", L(`${yr} bisher`, `${yr} so far`))}
      <p class="share">${L(`Dieses Jahr hast du <b>${this._m(yFix + yBook)}</b> ausgegeben und <b>${this._m(yInc)}</b> eingenommen.`, `This year you spent <b>${this._m(yFix + yBook)}</b> and took in <b>${this._m(yInc)}</b>.`)}</p>
      <p class="share small">${L(`Davon Fixkosten <b>${this._m(yFix)}</b> und Ausgaben <b>${this._m(yBook)}</b>.`, `Of that, fixed costs <b>${this._m(yFix)}</b> and expenses <b>${this._m(yBook)}</b>.`)}</p>
      ${help(`Alle ${ym.length} ${ym.length === 1 ? "Monat" : "Monate"} von ${yr}, die die Karte kennt – der laufende Monat mit dem Stand von heute.`, `All ${ym.length} ${ym.length === 1 ? "month" : "months"} of ${yr} the card knows – the current month as of today.`)}</div>`;
    { // 📊 1.0.7-beta.5: Wofür ging das Geld? Alle Ausgaben (auch ohne Schnellknopf) nach „Wofür?“ – Monat und Jahr, beide erst mal zu (Marco)
      const mon = fkSpentBy(d.bookings, d.month), yrMap = new Map(), add = (n, v) => { const k = String(n).toLowerCase(), r = yrMap.get(k) || { name: n, amount: 0 }; r.amount += Number(v) || 0; yrMap.set(k, r); };
      for (const x of hist) if (x.month.startsWith(yr) && x.spent) for (const [n, v] of Object.entries(x.spent)) add(n, v);
      for (const r of mon.values()) add(r.name, r.amount);
      const other = L("Sonstiges", "Other");
      const rows = (m) => {
        const all = [...m.values()].filter((r) => r.amount > 0 && r.name !== "…").sort((a, b) => b.amount - a.amount);
        const rest = all.slice(8).reduce((a, r) => a + r.amount, 0) + ([...m.values()].find((r) => r.name === "…")?.amount || 0);
        const top = all.slice(0, 8).concat(rest > 0 ? [{ name: other, amount: rest, other: true }] : []), tot = top.reduce((a, r) => a + r.amount, 0), max = Math.max(...top.map((r) => r.amount), 0);
        return top.length ? top.map((r) => `<div class="spr"><span class="spn" title="${esc(r.name)}">${esc(r.name)}</span><span class="spb"><i style="width:${Math.round((r.amount / max) * 100)}%;background:${r.other ? "#9e9e9e" : qcol(d, r.name) || "var(--primary-color,#03a9f4)"}"></i></span><span class="spa">${this._m(r.amount)}<small>${Math.round((r.amount / tot) * 100)} %</small></span></div>`).join("")
          : `<p class="small">${L("Noch keine Ausgaben.", "No expenses yet.")}</p>`;
      };
      const tog = (k, label, m) => { const on = this._openSec.has(k), total = [...m.values()].reduce((a, r) => a + (r.amount > 0 ? r.amount : 0), 0);
        return `<div class="ghead click spt" data-a="sec" data-v="${k}"><span>${label}</span><span class="n">${this._m(total)}</span><span class="chev">${ic(on ? "chevron-up" : "chevron-down")}</span></div>${on ? rows(m) : ""}`; };
      A += `<div class="sec spent-by">${head("chart-box", "#ff9800", L("Wofür ging das Geld?", "Where did the money go?"))}
        ${tog("st:mon", L(`Im ${mn({ month: d.month })}`, `In ${mn({ month: d.month })}`), mon)}${tog("st:yr", L(`${yr} bisher`, `${yr} so far`), yrMap)}
        ${help("Alle Ausgaben, nach „Wofür?“ zusammengezählt – egal ob per Schnellknopf oder von Hand eingetippt (Groß-/Kleinschreibung egal). Die größten 8 einzeln, der Rest als „Sonstiges“. Der Balken hat die Farbe des Schnellknopfs. Fürs Jahr merkt sich die Karte die Aufteilung jedes Monats ab Version 1.0.7-beta.5 – ältere Monate kennen nur die Summe.", "All expenses added up by “What for?” – whether via quick button or typed by hand (upper/lower case doesn’t matter). The 8 biggest on their own, the rest as “Other”. The bar has the quick button’s colour. For the year, the card remembers each month’s split from version 1.0.7-beta.5 on – older months only know the total.")}</div>`;
    }
    const fixAvg = hist.length ? avg((x) => x.fix_total || 0) : cur.fix_total || 0, incAvg = hist.length ? avg((x) => x.income_total || 0) : cur.income_total || 0;
    if (incAvg > 0) {
      const share = Math.round((fixAvg / incAvg) * 100), col = share <= 50 ? "#43a047" : share <= 70 ? "#fb8c00" : "#e53935";
      M += `<div class="sec">${head("chart-donut", col, L("Fixkosten-Anteil", "Fixed-cost share"))}
        <p class="share">${L(`Von 100 € Einnahmen gehen <b style="color:${col}">${share} €</b> für Fixkosten weg.`, `Out of every 100 of income, <b style="color:${col}">${share}</b> goes to fixed costs.`)}</p>
        <div class="sharebar"><i style="width:${Math.min(100, share)}%;background:${col}"></i></div>
        <p class="small">${share <= 50 ? L("😎 Entspannt – da bleibt Luft.", "😎 Relaxed – there’s room left.") : share <= 70 ? L("😐 Geht, aber viel Spielraum ist nicht.", "😐 Okay, but there isn’t much leeway.") : L("😱 Puh, das ist eng.", "😱 Phew, that’s tight.")}</p>
        ${help(`Fixkosten geteilt durch Einnahmen (${hist.length ? "Durchschnitt der fertigen Monate" : "Stand des laufenden Monats"}). Bis 50 % ist entspannt, bis 70 % geht es noch, darüber wird es eng.`, `Fixed costs divided by income (${hist.length ? "average of the finished months" : "as of the current month"}). Up to 50 % is relaxed, up to 70 % is okay, above that it gets tight.`)}</div>`;
    }
    { // 📈 Teurer geworden: Posten, deren Preis sich in den letzten 12 Monaten dauerhaft geändert hat (wie Rocket Money, nur ohne Bank)
      const ch = d.posten.filter((p) => p.active !== false).map((p) => ({ p, c: priceChange(p) })).filter((x) => x.c).sort((a, b) => b.c.diff - a.c.diff);
      const up = ch.filter((x) => x.c.diff > 0), plus = ch.reduce((a, x) => a + x.c.diff * ((x.p.months || []).length || 12) / 12, 0);
      A += `<div class="sec">${head("trending-up", "#e53935", L("Teurer geworden", "Got more expensive"))}
        ${ch.length ? `${ch.map((x) => `<div class="item" style="--cc:${x.c.diff > 0 ? "#e53935" : "#43a047"}"><div class="n"><b>${esc(x.p.name)}</b><div class="meta"><span class="tag">${esc(new Date(x.c.ts).toLocaleDateString(fkLoc(), { day: "2-digit", month: "2-digit", year: "numeric" }))}</span><span class="tag">${this._m(x.c.before)} → ${this._m(x.c.after)}</span></div></div><div class="amt"><span class="tag ${x.c.diff > 0 ? "up" : "down"}">${x.c.diff > 0 ? "+" : ""}${x.c.pct} %</span></div></div>`).join("")}
          <p class="share">${plus > 0 ? L(`Zusammen zahlst du jetzt <b style="color:#e53935">${this._m(plus)}</b> im Monat mehr als vor einem Jahr – das sind <b style="color:#e53935">${this._m(plus * 12)}</b> im Jahr.`, `Altogether you now pay <b style="color:#e53935">${this._m(plus)}</b> more per month than a year ago – that is <b style="color:#e53935">${this._m(plus * 12)}</b> per year.`) : L(`Zusammen zahlst du jetzt <b style="color:#43a047">${this._m(-plus)}</b> im Monat weniger als vor einem Jahr. 🎉`, `Altogether you now pay <b style="color:#43a047">${this._m(-plus)}</b> less per month than a year ago. 🎉`)}</p>
          ${up.length ? `<p class="small">${L("💡 Lohnt sich ein Anruf? Manchmal gibt es den alten Preis zurück, wenn man mit Kündigen droht.", "💡 Worth a call? Sometimes you get the old price back if you threaten to cancel.")}</p>` : ""}`
        : `<p class="okmsg">${L("😎 In den letzten 12 Monaten ist nichts teurer geworden.", "😎 Nothing got more expensive in the last 12 months.")}</p>`}
        ${help("Sobald du unter „Bearbeiten“ den Betrag eines Postens änderst, merkt sich die Karte den alten Preis. Hier steht alles, was sich in den letzten 12 Monaten geändert hat. „Nur diesen Monat“ zählt nicht. Posten nur in bestimmten Monaten werden aufs Jahr umgerechnet.", "As soon as you change an item’s amount under “Edit”, the card remembers the old price. Everything that changed in the last 12 months is listed here. “This month only” does not count. Items only in certain months are spread over the year.")}</div>`;
    }
    M += `<div class="sec">${head("chart-bar", "#e91e63", L("Monat für Monat", "Month by month"))}${this._histView(d)}
      ${help("Balken links: <b>rot</b> = Fixkosten, <b>orange</b> = Ausgaben (zusammen „Ausgegeben“). Balken rechts: <b>grün</b> = Eingenommen. <b>Übrig</b> = „Verfügbar“ am Monatsende. Der Monat mit * läuft noch.", "Left bar: <b>red</b> = fixed costs, <b>orange</b> = expenses (together “Spent”). Right bar: <b>green</b> = taken in. <b>Left</b> = “Available” at the end of the month. The month with * is still running.")}</div>`;
    const tabs = [["konto", "chart-line", L("Konto", "Account"), K], ["monate", "calendar-month-outline", L("Monate", "Months"), M], ["ausgaben", "chart-box", L("Ausgaben", "Expenses"), A]];
    const t = tabs.find((x) => x[0] === this._statTab) || tabs[0];
    const h = `<div class="tabs stattabs">${tabs.map(([k, i, n]) => `<button class="tab ${k === t[0] ? "active" : ""}" style="--pc:#5e35b1" data-a="stattab" data-v="${k}">${ic(i)}${n}</button>`).join("")}</div>${t[3]}`;
    return h.replace(/<div class="sec([^"]*)">(\s*<div class="sechead click"[^>]*aria-expanded="false")/g, (m, c, rest) => `<div class="sec${c} zu">${rest}`); // 📊 zugeklappt = nur die Überschrift
  }
  // 📈 Kontostand-Kurve im Monat: Tag für Tag sehen, wann es eng wird.
  // Durchgezogen = so stand das Konto (die Karte merkt sich jeden Tag den Kontostand),
  // gestrichelt = so geht es weiter: offene Ausgaben gehen heute ab, offene Fixkosten an ihrem Tag (fester Tag, sonst Starttag der Gruppe).
  // Einnahmen zählen erst, wenn du den neuen Kontostand einträgst – darum endet die Linie bei „Verfügbar“.
  _curve(d, now = new Date()) {
    const s = d.summary, last = fkLastDay(now), today = Math.min(now.getDate(), last), mk = d.month, days = d.days || {};
    const key = (n) => `${mk}-${String(n).padStart(2, "0")}`;
    let val = null;
    for (const k of Object.keys(days).sort()) if (k < key(1)) val = days[k]; // Stand vom Vormonat als Start
    const past = [];
    for (let n = 1; n <= today; n++) {
      if (key(n) in days) val = Number(days[key(n)]);
      if (n === today) val = s.balance; // heute immer der aktuelle Stand
      if (val != null) past.push([n, val]);
    }
    const due = {}; // Tag → Summe, die an dem Tag abgeht
    const add = (n, v) => { const t = Math.max(today, Math.min(n, last)); due[t] = (due[t] || 0) + v; };
    for (const p of d.posten) {
      if (!countsThisMonth(d, p) || d.paid?.[p.id]?.paid) continue;
      add(p.day ? Number(p.day) : Number(d.groups.find((g) => g.id === p.group)?.start_day || 1), pamt(d, p));
    }
    add(today, s.bookings_open || 0);
    const fut = [];
    let v = s.balance;
    for (let n = today; n <= last; n++) { v -= due[n] || 0; fut.push([n, fkR2(v)]); }
    const low = fut.reduce((a, x) => (x[1] < a[1] ? x : a), fut[0]);
    return { past, fut, low, last, today };
  }
  // 🗓️ Knopf unter Bearbeiten → Fixkosten: ab dem 20. „Neuen Monat starten“ (z. B. am Gehaltstag), sonst der normale Haken-Knopf ("" = normaler Knopf)
  _monthBtn(d) {
    const en = FK_LANG === "en";
    if (fkAhead(d)) return `<div class="btnrow"><button class="btn" data-a="resetpart" data-v="paid">${ic("undo-variant")}${en ? "Reset fixed-cost ticks" : "Fixkosten-Haken zurücksetzen"}</button></div><p class="small" translate="no">🗓️ ${en ? `<b>${esc(fkMonthName(d.month))}</b> is already running (started by hand). At midnight on the 1st nothing happens twice.` : `<b>${esc(fkMonthName(d.month))}</b> läuft schon (von Hand gestartet). Um Mitternacht am 1. passiert nichts doppelt.`}</p>`;
    if (new Date().getDate() < FK_NEW_MONTH_DAY) return "";
    const nm = esc(fkMonthName(fkNextMonth(d.month)));
    return `<div class="btnrow"><button class="btn" data-a="newmonth" translate="no">${ic("calendar-month-outline")}${en ? `Start new month (${nm})` : `Neuen Monat starten (${nm})`}</button></div><p class="small" translate="no">🗓️ ${en ? `From the ${FK_NEW_MONTH_DAY}th: starts <b>${nm}</b> right now (e.g. on payday). Posts for ${nm} count straight away, the old month goes to the statistics.` : `Ab dem ${FK_NEW_MONTH_DAY}.: startet <b>${nm}</b> schon jetzt (z. B. am Gehaltstag). Posten für ${nm} zählen sofort mit, der alte Monat kommt in die Statistik.`}</p>`;
  }
  _curveHtml(d, L, head, help) {
    if (d.month !== monthKey()) return ""; // nur für den laufenden Monat
    const c = this._curve(d), warn = d.settings.warn_enabled !== false ? Number(d.settings.warn_below) || 0 : null;
    const all = [...c.past, ...c.fut].map((x) => x[1]).concat(warn != null ? [warn] : [], [0]);
    const lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
    const W = 320, H = 150, T = 18, B = 22, X = (n) => 8 + ((n - 1) / Math.max(1, c.last - 1)) * (W - 16), Y = (v) => T + (1 - (v - lo) / span) * (H - T - B);
    const step = (pts, start) => pts.map(([n, v], i) => `${i || start ? "H" + X(n).toFixed(1) + " V" : "M" + X(n).toFixed(1) + " "}${Y(v).toFixed(1)}`).join(" ");
    const amt = (v) => (this._hidden ? "•••" : esc(money(v)));
    const pastPath = c.past.length ? step(c.past) : "";
    const futPath = `M${X(c.today).toFixed(1)} ${Y(c.past.length ? c.past[c.past.length - 1][1] : c.fut[0][1]).toFixed(1)} ` + step(c.fut, true);
    const tip = (n) => { const p = c.past.find((x) => x[0] === n), f = c.fut.find((x) => x[0] === n), v = f ? f[1] : p?.[1]; return v == null ? "" : `${n}.: ${amt(v)}${f && n > c.today ? L(" (Vorschau)", " (forecast)") : ""}`; };
    const low = c.low, lowCol = low[1] < 0 ? "var(--fk-red)" : warn != null && low[1] < warn ? "#fb8c00" : "var(--fk-green)";
    const svg = `<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(L("Kontostand-Kurve", "Balance curve"))}">
      ${lo < 0 ? `<line class="zero" x1="8" x2="${W - 8}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}"/>` : ""}
      ${warn != null && warn > 0 ? `<line class="warnl" x1="8" x2="${W - 8}" y1="${Y(warn).toFixed(1)}" y2="${Y(warn).toFixed(1)}"/><text class="lbl" x="${W - 8}" y="${(Y(warn) - 4).toFixed(1)}" text-anchor="end">${esc(L("Warngrenze", "Warning"))} ${amt(warn)}</text>` : ""}
      <line class="todayl" x1="${X(c.today).toFixed(1)}" x2="${X(c.today).toFixed(1)}" y1="${T - 6}" y2="${H - B}"/>
      ${pastPath ? `<path class="past" d="${pastPath}"/>` : ""}<path class="fut" d="${futPath}"/>
      <circle class="lowdot" cx="${X(low[0]).toFixed(1)}" cy="${Y(low[1]).toFixed(1)}" r="4" style="fill:${lowCol}"/>
      <text class="lbl strong" x="${Math.min(W - 40, Math.max(40, X(low[0]))).toFixed(1)}" y="${Math.min(H - B - 6, Y(low[1]) + 16).toFixed(1)}" text-anchor="middle">${amt(low[1])}</text>
      <text class="lbl" x="8" y="${H - 6}">1.</text><text class="lbl" x="${X(c.today).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(L("heute", "today"))}</text><text class="lbl" x="${W - 8}" y="${H - 6}" text-anchor="end">${c.last}.</text>
      ${Array.from({ length: c.last }, (_, i) => i + 1).map((n) => `<rect class="hit" x="${(X(n) - (W - 16) / c.last / 2).toFixed(1)}" y="0" width="${((W - 16) / c.last).toFixed(1)}" height="${H}"><title>${tip(n)}</title></rect>`).join("")}
    </svg>`;
    const mon = esc(this._monthName(d.month).split(" ")[0]), end = c.fut[c.fut.length - 1][1];
    const say = low[1] < 0 ? L(`😱 Am <b>${low[0]}.</b> rutschst du ins Minus: <b style="color:var(--fk-red)">${amt(low[1])}</b>.`, `😱 On the <b>${low[0]}.</b> you slip into the red: <b style="color:var(--fk-red)">${amt(low[1])}</b>.`)
      : warn != null && low[1] < warn ? L(`⚠️ Am <b>${low[0]}.</b> wird's eng: nur noch <b style="color:#fb8c00">${amt(low[1])}</b> – unter deiner Warngrenze.`, `⚠️ On the <b>${low[0]}.</b> it gets tight: only <b style="color:#fb8c00">${amt(low[1])}</b> left – below your warning limit.`)
      : L(`😎 Am engsten wird's am <b>${low[0]}.</b> mit <b>${amt(low[1])}</b> – alles im grünen Bereich.`, `😎 The tightest day is the <b>${low[0]}.</b> with <b>${amt(low[1])}</b> – all fine.`);
    return `<div class="sec">${head("chart-line", "#0288d1", L(`Dein Konto im ${mon}`, `Your account in ${mon}`))}
      <p class="share">${say}</p>${svg}
      <div class="legend"><span><i class="lpast"></i>${L("so war's", "so far")}</span><span><i class="lfut"></i>${L("kommt noch", "still to come")}</span><span>${L("Monatsende", "Month end")}: <b>${amt(end)}</b></span></div>
      ${help("Die Linie zeigt deinen Kontostand Tag für Tag. <b>Durchgezogen</b> = so stand dein Konto (die Karte merkt sich jeden Tag den Kontostand, den du einträgst). <b>Gestrichelt</b> = Vorschau: offene Ausgaben gehen heute ab, offene Fixkosten an ihrem Tag (fester Tag, sonst der Starttag der Gruppe). Einnahmen zählen erst, wenn du den neuen Kontostand einträgst – darum endet die Linie bei „Verfügbar“. Finger oder Maus auf einen Tag zeigt den Betrag.", "The line shows your balance day by day. <b>Solid</b> = what your account showed (the card remembers the balance you enter every day). <b>Dashed</b> = forecast: open expenses go off today, open fixed costs on their day (fixed day, otherwise the group’s start day). Income only counts once you enter the new balance – that’s why the line ends at “Available”. Touch or hover a day to see the amount.")}</div>`;
  }
  // 📅 Nächste 30 Tage: Liste „Datum · Posten · Betrag“ mit Summe – rot = geht ab, grün = kommt rein
  _planHtml(d, L, head, help) {
    const P = fkPlan(d), loc = fkLoc(), en = FK_LANG === "en";
    const dd = (t) => t.toLocaleDateString(loc, { weekday: "short", day: "2-digit", month: "2-digit" });
    const today = P.start.getTime();
    const rows = P.rows.map((r) => {
      if (r.kind === "cancel") return `<div class="prow cancel"><span class="pd">${r.date.getTime() === today ? L("heute", "today") : esc(dd(r.date))}</span><span class="pn">${L(`Letzter Tag: <b>${esc(r.name)}</b> kündigen`, `Last day to cancel <b>${esc(r.name)}</b>`)}</span><span class="pa">⏰</span></div>`;
      const name = r.kind === "book" ? L(`Offene Ausgaben (${r.name})`, `Open expenses (${r.name})`) : esc(r.name);
      const tag = r.late ? `<span class="tag late">${L("schon fällig", "already due")}</span>` : r.kind === "book" ? `<span class="tag">${L("noch nicht abgebucht", "not yet debited")}</span>` : "";
      return `<div class="prow ${r.kind}"><span class="pd">${r.date.getTime() === today ? L("heute", "today") : esc(dd(r.date))}</span><span class="pn">${name}${tag ? `<span class="meta">${tag}</span>` : ""}</span><span class="pa">${this._m(r.amount, r.amount < 0 ? "neg" : "pos")}</span></div>`;
    }).join("");
    const bis = esc(P.end.toLocaleDateString(loc, { day: "2-digit", month: "2-digit" }));
    const say = P.rows.length
      ? L(`Bis zum <b>${bis}</b> gehen noch <b style="color:var(--fk-red)">${this._m(P.out)}</b> weg.`, `Until <b>${bis}</b>, <b style="color:var(--fk-red)">${this._m(P.out)}</b> will still go out.`)
      : L("🎉 In den nächsten 30 Tagen geht nichts mehr ab.", "🎉 Nothing goes out in the next 30 days.");
    return `<div class="sec">${head("calendar-clock", "#3949ab", L("Nächste 30 Tage", "Next 30 days"))}
      <p class="share">${say}</p>
      ${rows ? `<div class="plan">${rows}</div>` : ""}
      ${P.rows.length ? `<div class="psum"><span>${L("Geht ab", "Going out")}</span><b>${this._m(-P.out, "neg")}</b></div>
      ${P.withInc && P.inc ? `<div class="psum"><span>${L("Kommt rein", "Coming in")}</span><b>${this._m(P.inc, "pos")}</b></div>` : ""}
      <div class="psum end"><span>${L("Konto danach ungefähr", "Account afterwards, roughly")}</span><b>${this._m(P.after, P.after < 0 ? "neg" : "")}</b></div>` : ""}
      ${P.noDay ? `<p class="small">${L(`${P.noDay} ${P.noDay === 1 ? "Einnahme hat" : "Einnahmen haben"} kein Datum mit Tag (z. B. „am 1.“) und ${P.noDay === 1 ? "fehlt" : "fehlen"} hier.`, `${P.noDay} income ${P.noDay === 1 ? "entry has" : "entries have"} no date with a day (e.g. “on the 1.”) and ${P.noDay === 1 ? "is" : "are"} missing here.`)}</p>` : ""}
      ${help(`Alles, was in den nächsten 30 Tagen abgeht – auch schon aus dem nächsten Monat. <b>Diesen Monat</b> zählen nur offene Posten (ohne Haken), mit Sonderpreis und ohne ausgesetzte. <b>Danach</b> gilt der gespeicherte Preis, „Nur in diesen Monaten“ und „Raten bis“ werden beachtet. Ohne festen Tag zählt der Starttag der Gruppe. Offene Ausgaben gehen heute ab. <b>Einnahmen</b> (grün) brauchen beim Datum einen Tag wie „am 1.“ – abschaltbar in ⚙️ → Rechnen &amp; Warnung. Ganz ausblenden: ⚙️ → Ansicht.`, `Everything going out in the next 30 days – including next month. <b>This month</b> only open items count (no tick), with their one-off price and without skipped ones. <b>After that</b> the saved price applies, “Only in these months” and “Instalments until” are respected. Without a fixed day the group's start day counts. Open expenses go out today. <b>Income</b> (green) needs a day in its date like “on the 1.” – can be switched off in ⚙️ → Calculation &amp; warning. Hide it completely: ⚙️ → View.`)}</div>`;
  }
  _histView(d) {
    const hist = [...(d.history || [])].slice(-12);
    const s = d.summary;
    hist.push({ month: d.month, fix_total: s.fix_total, fix_paid: s.fix_paid, income_total: s.income_total, bookings: s.bookings_month, available_end: s.available, now: true });
    const max = Math.max(1, ...hist.map((x) => Math.max(x.fix_total + x.bookings, x.income_total)));
    const hh = (v) => Math.max(2, (v / max) * 120).toFixed(0);
    return `<div class="legend"><span><i style="background:#e57373"></i>Fixkosten</span><span><i style="background:#ffb74d"></i>Ausgaben</span><span><i style="background:#81c784"></i>Einnahmen</span></div>
      <div class="hist">${hist.map((x) => `<div class="m" title="${esc(this._monthName(x.month))}">
        <div style="display:flex;gap:2px;align-items:flex-end;width:100%;justify-content:center">
          <div style="width:40%;display:flex;flex-direction:column;justify-content:flex-end"><div style="height:${hh(x.bookings)}px;background:#ffb74d;border-radius:4px 4px 0 0"></div><div style="height:${hh(x.fix_total)}px;background:#e57373"></div></div>
          <div style="width:40%;height:${hh(x.income_total)}px;background:#81c784;border-radius:4px 4px 0 0"></div></div>
        <span>${MONTHS[Number(x.month.slice(5, 7)) - 1]}${x.now ? "*" : ""}</span></div>`).join("")}</div>
      <table><tr><th>Monat</th><th>Ausgegeben</th><th>Eingenommen</th><th>Übrig</th></tr>
      ${[...hist].reverse().map((x) => `<tr><td>${esc(this._monthName(x.month))}${x.now ? " (läuft)" : ""}</td><td>${this._m(x.fix_total + x.bookings)}</td><td>${this._m(x.income_total)}</td><td>${this._m(x.available_end, x.available_end < 0 ? "neg" : "")}</td></tr>`).join("")}</table>
      <p class="small">Am Monatsende wird der Monat automatisch hier gemerkt (bis zu 3 Jahre).</p>`;
  }

  // 📖 Anleitung wie bei der Einkaufsliste: Kästen zum Aufklappen (immer nur einer offen), Suche oben, „Was ist neu“ zuerst
  _guideView() {
    const sec = (emo, title, sub, body) => `<details class="elg-sec"><summary><span class="elg-ic">${emo}</span><span class="elg-tt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ""}</span></summary><div>${body}</div></details>`;
    return `<div class="elg"><h2>💶 So funktionieren die Fixkosten</h2>
      <p class="elg-sub">Tipp auf eine Überschrift klappt sie auf. Diese Anleitung findest du immer über den Knopf <b>📖 Anleitung</b> ganz unten unter der Karte.</p>
      <input type="search" class="elg-q" placeholder="🔎 In dieser Anleitung suchen, z. B. PIN" aria-label="In dieser Anleitung suchen" autocomplete="off" enterkeyhint="search"><p class="elg-none" hidden>Nichts gefunden 🤷 – versuch ein anderes Wort.</p>
      ${sec("🆕", "Was ist neu", "die letzten Neuerungen", this._newsHtml())}
      ${FK_GUIDE.map((g, i) => sec(GUIDE_EMO[i] || "📌", g.title, GUIDE_SUB[i] || "", g.text)).join("")}
      ${sec("🙏", "Credits", "wer das gemacht hat", this._creditsHtml())}</div>`;
  }
  // 🆕 Was ist neu – in der Beta oben ein oranger Kasten mit dem, was in DIESER Beta neu ist
  _newsHtml() {
    if (FK_LANG === "en") return `<div class="betabox" translate="no"><b>${FK_IS_BETA ? "🧪 You are on beta" : "Version"} ${FK_VERSION}</b><p class="small" style="margin:4px 0 2px">The release notes are written in German. You find them (and every version) on <a href="https://github.com/misterm2310/fixkosten-card/releases" target="_blank" rel="noopener">GitHub → Releases</a>.</p></div>`;
    // 🆕 wie bei der Einkaufsliste: oben der orange Beta-Kasten (jede Beta dieser Version, höchste oben),
    // darunter „Die letzten Neuerungen bis Version …“ aus den offiziellen Versionen (höchstens 15, Neueste oben)
    const base = FK_VERSION.replace(/-beta.*$/, ""), sorted = [...FK_NEWS].sort((a, b) => fkVerCmp(b[0], a[0]));
    const betas = FK_IS_BETA ? sorted.filter((n) => n[0] === FK_VERSION || (n[0].startsWith(base + "-beta") && fkVerCmp(n[0], FK_VERSION) <= 0)) : [];
    const beta = betas.length ? `<div class="betabox"><b>🧪 Du bist in der Beta ${FK_VERSION}</b><p class="small" style="margin:4px 0 2px">Neu in dieser Beta:</p><ul style="margin:0">${betas.map((n) => `<li><b>${n[0]}</b> · ${n[1]}</li>`).join("")}</ul></div>` : "";
    const official = sorted.filter((n) => !/-beta/.test(n[0]) && fkVerCmp(n[0], FK_VERSION) <= 0);
    const items = official.flatMap((n) => n[1].split(" · ")).slice(0, 15);
    return `${beta}<p class="small">Die letzten Neuerungen bis Version <b>${official[0]?.[0] || FK_VERSION}</b> – das Neueste steht oben</p><ul>${items.map((x) => `<li>${x}</li>`).join("")}</ul>`;
  }
  // 🙏 Credits – genau wie bei der Einkaufsliste (Logo, Version, Knöpfe, PayPal), in ⚙️ und in der Anleitung
  _creditsHtml() {
    const t = (de, en) => (FK_LANG === "en" ? en : de);
    // 📥 Download-Zahl einmal nachladen und dann in die schon gezeichneten Credits eintragen
    if (FK_DL === null) fkLoadDownloads().then(() => (this.shadowRoot || this).querySelectorAll("[data-fkdl]").forEach((el) => { el.textContent = fkDlText(); el.hidden = !(FK_DL > 0); }));
    return `<div class="elcredits" translate="no">
      <div class="ellogo"><img src="/fixkosten/files/mister-m.webp?v=${FK_VERSION}" alt="Mister-M" loading="lazy"></div>
      <p class="elcv"><b>Fixkosten</b> v${FK_VERSION}</p>
      <p>${t("Gemacht von <b>Mister-M</b> – mit Hilfe von Claude 🤖", "Made by <b>Mister-M</b> – with help from Claude 🤖")}</p>
      <p>${t("Ich versuche, Updates und Fehler-Korrekturen zeitnah zu erledigen.", "I try to ship updates and fixes promptly.")}</p>
      <p class="elcsmall" data-fkdl ${FK_DL > 0 ? "" : "hidden"}>${fkDlText()}</p>
      <p class="elcsmall">📅 ${t("Neue offizielle Versionen kommen immer sonntags. An den anderen Tagen gibt es nur Test-Versionen (Beta) – die siehst du in HACS unter „Beta-Versionen anzeigen“.", "New official versions always come out on Sundays. On the other days there are only test versions (beta) – you see them in HACS under “Show beta versions”.")}</p>
      <div class="elcbtns">
        <a class="elcbtn star" href="${REPO}" target="_blank" rel="noopener">⭐ ${t("Gefällt dir die Karte? Gib uns einen Stern", "Like the card? Give us a star")}</a>
      </div>
      <p class="elcsmall">${t("Auf GitHub oben rechts auf „⭐ Star“ tippen (braucht ein kostenloses GitHub-Konto) – so sehe ich, wie vielen die Karte gefällt, und andere finden sie leichter. Beim Antippen öffnet sich GitHub im Browser; vorher geht nichts ins Internet.", "On GitHub, tap “⭐ Star” at the top right (needs a free GitHub account) – that shows me how many people like the card and helps others find it. Tapping opens GitHub in your browser; nothing goes to the internet before that.")}</p>
      <div class="elcbtns">
        <a class="elcbtn" href="${REPO}" target="_blank" rel="noopener">🐙 GitHub</a>
        <a class="elcbtn" href="${REPO}/discussions" target="_blank" rel="noopener">💡 ${t("Idee oder Wunsch", "Idea or request")}</a>
        <a class="elcbtn" href="${REPO}/issues" target="_blank" rel="noopener">🐞 ${t("Fehler melden", "Report a bug")}</a>
        <a class="elcbtn pp" href="${PAYPAL}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C1 8.6 2.7 5 6.2 5c2 0 3.5 1.1 5.8 3.4C14.3 6.1 15.8 5 17.8 5c3.5 0 5.2 3.6 3.8 6.8C19.5 16.4 12 21 12 21z" fill="#fff"/></svg><span>${t("Spenden mit PayPal", "Donate with PayPal")}</span></a>
      </div>
      <p class="elcsmall">${t("Die Fixkosten sind und bleiben kostenlos. Wenn sie dir gefallen, freue ich mich über eine kleine Spende – ganz freiwillig. Beim Antippen öffnet sich PayPal im Browser; vorher geht nichts ins Internet.", "Fixkosten is and stays free. If you like it, I would be happy about a small donation – completely voluntary. Tapping opens PayPal in your browser; nothing goes to the internet before that.")}</p>
      <p>🔒 ${t("Alle Daten bleiben in deinem Home Assistant. Keine Cloud, kein Tracking – ins Internet geht nichts. Mehr unter ⚙️ → Datenschutz.", "All data stays in your Home Assistant. No cloud, no tracking – nothing goes to the internet. More under ⚙️ → Privacy.")}</p>
      <p class="elcsmall">${t("Symbole: Material Design Icons (Pictogrammers) · Lizenz: MIT", "Icons: Material Design Icons (Pictogrammers) · License: MIT")}</p>
    </div>`;
  }

  // 🔢 PIN-Eingabe wie am Handy (wie bei der Einkaufsliste): Punkte, Zahlenfeld 1–9, ⌫ 0 ✔ und „Abbrechen“
  _padPage(d) {
    const p = this._pad;
    const what = this._view === "set" ? "⚙️ Einstellungen" : "Bearbeiten";
    const t = {
      unlock: ["PIN eingeben", this._lockAll ? "Die Fixkosten sind gesperrt. Mit der PIN geht's weiter." : `Für <b>${what}</b> brauchst du die PIN. Die Übersicht und das Abhaken gehen auch ohne.`],
      old: ["Alte PIN", p.purpose === "off" ? "Zum Ausschalten erst die jetzige PIN eintippen." : "Erst die jetzige PIN eintippen."],
      new: ["Neue PIN", "4 bis 8 Ziffern, dann ✔."],
      new2: ["Neue PIN nochmal", "Zur Sicherheit noch einmal dieselbe PIN."],
    }[p.step];
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "✔"];
    return { icon: "lock-outline", color: "#f4511e", title: t[0], html: `<div class="pinpad"><p class="small">${t[1]}</p>
      <div class="pdots">${p.buf ? "●".repeat(p.buf.length) : "&nbsp;"}</div>
      <div class="ppad">${keys.map((k) => `<button type="button" class="btn ${k === "✔" ? "primary" : ""}" data-a="pkey" data-v="${k}" aria-label="${k === "⌫" ? "Löschen" : k === "✔" ? "OK" : k}">${k}</button>`).join("")}</div>
      ${this._lockAll ? "" : `<button type="button" class="btn pcancel" data-a="back">Abbrechen</button>`}
      ${p.step === "unlock" ? `<p class="small" style="margin-top:16px">PIN vergessen? Ein Admin geht in Home Assistant auf <b>Einstellungen → Geräte & Dienste → Fixkosten → Konfigurieren</b> und hakt <b>„PIN zurücksetzen“</b> an.</p>` : ""}</div>` };
  }
  _padPress(k) {
    const p = this._pad;
    if (!p) return;
    try { navigator.vibrate?.(12); } catch (_) { /* egal */ }
    if (k === "⌫") p.buf = p.buf.slice(0, -1);
    else if (k === "✔") { if (p.buf.length >= 4) this._padNext(); else this._toast("Die PIN hat 4 bis 8 Ziffern"); }
    else if (/^\d$/.test(k) && p.buf.length < 8) p.buf += k;
    this._force = true; this._render();
  }
  _padNext() {
    const p = this._pad, v = p.buf;
    p.buf = "";
    const redraw = () => { this._force = true; this._render(); };
    const restart = () => { if (this._pad === p) { p.step = p.purpose === "unlock" ? "unlock" : this._data?.pin ? "old" : "new"; p.buf = ""; } redraw(); };
    const setPin = (pin) => this._pin("fixkosten/pin/set", { pin, old: p.old || null }).then((r) => {
      if (!r) { restart(); return; }
      PIN_LOCK.until = pin ? Date.now() + 10 * 60 * 1000 : 0;
      this._toast(pin ? "🔒 PIN gespeichert" : "🔓 PIN ist aus");
      this._pad = null; redraw();
    });
    if (p.step === "unlock") {
      if (this._hass?.connected === false) { // 📴 ohne Netz prüft die Karte selbst (Offline-Schlüssel aus dem letzten Stand)
        this._toast("🔎 PIN wird auf diesem Gerät geprüft …");
        pinCheckOffline(this._data?.pin_off, v).then((r) => {
          if (r.ok) { PIN_LOCK.until = Date.now() + 10 * 60 * 1000; this._pad = null; this._toast("🔓 Entsperrt (offline)"); }
          else if (r.wait) this._toast(`⏳ Zu oft falsch – bitte ${r.wait} Sekunden warten`);
          else if (r.unknown) this._toast("📴 Diese PIN kennt das Gerät noch nicht – einmal mit Netz eingeben, danach geht's auch offline");
          else this._toast("❌ Falsche PIN");
          redraw();
        });
        return;
      }
      this._pin("fixkosten/pin/check", { pin: v }).then((r) => {
        if (r?.ok) { PIN_LOCK.until = Date.now() + 10 * 60 * 1000; this._pad = null; this._toast("🔓 Entsperrt"); }
        else if (r) this._toast("❌ Falsche PIN");
        redraw();
      });
    } else if (p.step === "old") { p.old = v; if (p.purpose === "off") setPin(null); else p.step = "new"; }
    else if (p.step === "new") { p.neu = v; p.step = "new2"; }
    else if (p.step === "new2") { if (v === p.neu) setPin(v); else { this._toast("Die zwei PINs sind nicht gleich – bitte nochmal"); p.step = "new"; } }
  }
  _pinSetHtml(d) {
    return `<p class="small">${d.pin ? "🔒 PIN ist <b>an</b>. ⚙️ und „Bearbeiten“ fragen nach der PIN." : "Mit einer PIN (4–8 Ziffern) sperrst du ⚙️ und „Bearbeiten“, z. B. auf dem Wand-Tablet. Abhaken und Ausgaben gehen weiter ohne PIN."}</p>
      <div class="btnrow">${d.pin ? `<button class="btn main" data-a="padstart" data-v="set">${ic("lock-reset")}PIN ändern</button><button class="btn" data-a="padstart" data-v="off">${ic("lock-open-variant-outline")}PIN ausschalten</button>` : `<button class="btn main" data-a="padstart" data-v="set">${ic("lock-outline")}PIN einschalten</button>`}</div>
      ${d.pin ? `<label class="switch"><span>${ic("lock-outline")}<span class="vt"><b>Ganze Karte sperren</b><small>Aus = nur ⚙️ und Bearbeiten. An = ohne PIN sieht man gar nichts.</small></span></span><input type="checkbox" class="swchk" data-a="setlockall" ${d.settings.lock_all ? "checked" : ""}></label>` : ""}
      <p class="small help">Die PIN tippst du wie am Handy auf dem Zahlenfeld ein. Sie liegt nur als Prüfsumme in Home Assistant. Vergessen? Admin → <b>Geräte & Dienste → Fixkosten → Konfigurieren → „PIN zurücksetzen“</b>. 5× falsch = 1 Minute Pause.</p>`;
  }

  // ⚙️ Einstellungen wie bei der Einkaufsliste: Kategorien mit Kacheln, jede Kachel öffnet ein eigenes Fenster
  _sheets(d) {
    const st = d.settings, admin = this._hass?.user?.is_admin !== false;
    return {
      rechnen: { icon: "calculator-variant-outline", color: "#43a047", title: "Rechnen & Warnung", info: `${FK_MONEY.code}${st.warn_enabled === false ? " · Warnung aus" : ` · Warnung unter ${money(st.warn_below || 0)}`}`, html: () => `
        <label class="switch"><span>${ic("undo-variant")}Haken am Monatsanfang automatisch zurücksetzen</span><input type="checkbox" class="swchk" data-a="setreset" ${st.reset_checks !== false ? "checked" : ""}></label>
        <label class="switch"><span>${ic("file-document-alert-outline")}Offene Stände bei „Verfügbar“ mitrechnen</span><input type="checkbox" class="swchk" data-a="setdebts" ${st.debts_subtract ? "checked" : ""}></label>
        <p class="small help">An = die roten <b>🧾 „Ich muss zahlen“</b> gehen von „Verfügbar“ ab, die grünen <b>„Ich bekomme“</b> kommen dazu. Aus = beide sind nur Erinnerung und zählen nicht mit.</p>
        <label class="switch"><span>${ic("alert-outline")}Nach 5 Tagen noch offen? Warnen</span><input type="checkbox" class="swchk" data-a="setlate" ${st.late_on !== false ? "checked" : ""}></label>
        <p class="small help">Rot umrandet wird, was <b>5 Tage</b> lang offen ist: Fixkosten mit <b>festem Tag</b>, die 5 Tage danach noch keinen Haken haben, und <b>Ausgaben</b>, die seit 5 Tagen „noch nicht abgebucht“ sind. Vergessen zu haken – oder hat die Bank nicht abgebucht?</p>
        <label class="switch"><span>${ic("alarm")}Kündigungs-Wecker</span><input type="checkbox" class="swchk" data-a="setflag" data-v="cancel_on" ${st.cancel_on !== false ? "checked" : ""}></label>
        <p class="small help">Hat ein Posten <b>„Vertrag läuft bis“</b> und eine <b>Kündigungsfrist</b>, meldet die Karte <b>30 Tage vor dem letzten Kündigungstag</b> „⏰ kündigen bis …“ (oben und am Posten). Verpasst? Dann verlängert sich der Vertrag (Standard 12 Monate) und der Wecker fängt von vorne an.</p>
        <label class="switch"><span>${ic("cash-plus")}Einnahmen in „Nächste 30 Tage“ zeigen</span><input type="checkbox" class="swchk" data-a="setflag" data-v="plan_income" ${st.plan_income !== false ? "checked" : ""}></label>
        <label class="switch"><span>${ic("bell-outline")}Warnung an (Warn-Sensor)</span><input type="checkbox" class="swchk" data-a="setwarnon" ${st.warn_enabled !== false ? "checked" : ""}></label>
        ${st.warn_enabled === false ? "" : `<div class="switch"><span>${ic("alert-circle-outline")}Warnen, wenn „Verfügbar“ unter</span><span><input data-a="setwarn" inputmode="decimal" value="${numDe(st.warn_below ?? 0)}" style="width:90px;text-align:right"> ${FK_MONEY.sym}</span></div>`}
        <div class="switch"><span>${ic("cash-multiple")}Währung</span><select data-a="setcur" style="width:auto;max-width:60%">${Object.entries(FK_CUR).map(([c, n]) => `<option value="${c}" ${(st.currency || "EUR") === c ? "selected" : ""}>${n}</option>`).join("")}</select></div>
        <p class="small help">Ändert nur das Zeichen und die Schreibweise (z. B. <b>CHF 1’234.50</b>). Es wird <b>nichts umgerechnet</b>. Gilt für <b>alle</b> und auch für die Sensoren.</p>` }, // ↩️ „Haken zurücksetzen“ steht jetzt unter „Bearbeiten“ bei Fixkosten und Einnahmen (Marco)
      quick: { icon: "lightning-bolt-outline", color: "#fb8c00", title: "Schnellknöpfe", info: `${(st.quick || []).length} Knöpfe`, html: () => this._quickHtml(d) },
      csv: { icon: "database-import-outline", color: "#1e88e5", title: "Import & Sicherung", info: admin ? "CSV einlesen & sichern" : "nur Admins", html: () => admin ? `<p class="small help">Spalten: <b>Typ;Name;Betrag;Gruppe/Datum;Zahlart;Notiz</b> – Typ = ausgabe, einnahme, topf, stand (offener Stand, ich zahle), forderung (offener Stand, ich bekomme), iban (Konto-Info, IBAN in Spalte 3) oder kontostand (Betrag, Datum in Spalte 4). Gruppe = 1 oder 15 (oder der Name). Zahlart = ü, d, l, p, a, g, b oder -.</p>
        <input type="file" accept=".csv,text/csv,text/plain" data-a="file"><textarea data-a="csv" rows="5" style="margin-top:6px" placeholder="ausgabe;Miete;800,00;1;d"></textarea>
        <label class="switch"><span>vorhandene Posten, Einnahmen, Töpfe und offenen Stände vorher löschen</span><input type="checkbox" class="swchk" data-a="csvreplace"></label>
        <div class="btnrow"><button class="btn main" data-a="import">${ic("upload")}Einlesen</button><button class="btn" data-a="export">${ic("download")}Als CSV sichern</button></div>` : `<p class="small">Nur für Admins.</p>` },
      app: { icon: "cellphone-arrow-down", color: "#3949ab", title: "Offline-App", info: "auch ohne Netz", html: () => `
        <p class="small">Eine eigene kleine App nur für die Fixkosten. Sie öffnet sich auch <b>ohne Netz</b>, zeigt den letzten Stand, lässt dich abhaken und eintragen und schickt alles nach, sobald wieder Netz da ist.</p>
        <ol class="small steps"><li>Auf dem Handy im <b>Browser</b> (Chrome oder Safari, nicht in der HA-App) die Adresse unten öffnen.</li><li>Einmal mit deinem Home-Assistant-Benutzer <b>anmelden</b>.</li><li>Im Browser-Menü <b>„Zum Startbildschirm hinzufügen“</b> – fertig, eigenes 💶-Symbol.</li></ol>
        <p class="small">Unten in der App: <b>„👆 Fingerabdruck-Sperre“</b> (nur auf Handys, die Fingerabdruck oder Face ID können). <b>Abmelden</b> meldet nur das Handy ab – deine Daten in Home Assistant bleiben erhalten. Es braucht eine <b>https</b>-Adresse (z. B. Nabu Casa).</p>
        ${d.app_url ? `<p class="small"><b>Deine Adresse für die App:</b></p><input id="appUrl" readonly value="${esc(d.app_url)}" translate="no">
        <div class="btnrow"><button class="btn main" data-a="appcopy">${ic("content-copy")}Kopieren</button></div><p class="small">Kopieren, im Handy-Browser einfügen, fertig. Die Adresse funktioniert zu Hause und unterwegs.</p>`
        : `<p class="small">⚠️ Home Assistant kennt keine https-Adresse für unterwegs. Mit <b>Nabu Casa</b> (Einstellungen → Home Assistant Cloud → Fernzugriff) oder einer eigenen https-Adresse (Einstellungen → System → Netzwerk) klappt es. Zu Hause geht auch: <code>${esc(location.origin)}/fixkosten/app/</code></p>`}` },
      pin: { icon: d.pin ? "lock-outline" : "lock-open-variant-outline", color: "#f4511e", title: "Schutz", info: d.pin ? "PIN ist an" : "PIN fürs Zahnrad", html: () => this._pinSetHtml(d) },
      privacy: { icon: "shield-lock-outline", color: "#455a64", title: "Datenschutz", info: "alles lokal", html: () => `<p class="small">🔒 Deine Zahlen bleiben in <b>deinem</b> Home Assistant. Keine Cloud, kein Tracking, nichts geht ins Internet. IBANs stehen bewusst in keinem Sensor. In der Offline-App liegen die Zahlen zusätzlich im Handy, bis du dich abmeldest.</p>` },
      hist: { icon: "chart-bar", color: "#e91e63", title: "Rückblick", info: `${(d.history || []).length} Monate gemerkt`, html: () => this._histView(d) },
      factory: { icon: "nuke", color: "#b71c1c", title: "Werkseinstellungen", info: admin ? "alles zurücksetzen" : "nur Admins", html: () => admin ? `
        <p><b>💣 Werkseinstellungen</b><br>Setzt <b>wirklich alles</b> zurück, als hättest du die Fixkosten frisch installiert: Fixkosten, Gruppen, Einnahmen, Ausgaben, Töpfe, offene Stände, Konten, Kontostand, Haken, Rückblick und alle Schalter. Danach sind die Standard-Gruppen „ab dem 1.“ und „ab dem 15.“ wieder da. Nur die <b>PIN</b> bleibt. <b>Das geht nicht rückgängig</b> – vorher unter „Import &amp; Sicherung“ → „Als CSV sichern“.</p>
        <div class="btnrow"><button class="btn danger" data-a="factory">${ic("nuke")}Werkseinstellungen – alles löschen</button></div>` : `<p class="small">💣 Werkseinstellungen gibt es nur für Admins.</p>` },
      log: { icon: "history", color: "#5e35b1", title: "Verlauf", info: st.log_on === false ? "aus" : `${(d.log || []).length} Einträge · wer, wann, was`, html: () => this._logHtml(d, admin) },
      view: { icon: "eye-outline", color: "#00897b", title: "Ansicht – für alle", info: (() => { const n = FK_VIEW.filter(([k]) => (st.view || {})[k] === false).length; return n ? `${n} ausgeblendet` : "alles sichtbar"; })(), html: () => `
        <p class="small help">Was auf der Übersicht zu sehen ist. Gilt für <b>alle</b> – auf allen Handys, im Dashboard und in der App. Ausgeblendetes ist nicht weg, nur versteckt. Unter „Bearbeiten“ bleibt alles da.</p>
        <label class="switch"><span>${ic("eye-off-outline")}<span class="vt"><b>Summen von Einnahmen, Töpfen und „Komplett“ verschleiern</b><small>PC: Maus drüber · Handy: Betrag antippen = 4 Sekunden sichtbar</small></span></span><input type="checkbox" class="swchk" data-a="setveil" ${st.veil !== false ? "checked" : ""}></label>
        <label class="switch"><span>${ic("account-outline")}<span class="vt"><b>Bei Ausgaben zeigen, wer sie eingetragen hat</b><small>Name unter der Ausgabe – praktisch, wenn mehrere Leute eintragen</small></span></span><input type="checkbox" class="swchk" data-a="setshowby" ${st.show_by ? "checked" : ""}></label>
        ${FK_VIEW.map(([k, i, t, sub]) => `<label class="switch"><span>${ic(i)}<span class="vt"><b>${t}</b><small>${sub}</small></span></span><input type="checkbox" class="swchk" data-a="setview" data-v="${k}" ${(st.view || {})[k] !== false ? "checked" : ""}></label>`).join("")}` },
      labels: { icon: "format-text", color: "#546e7a", title: "Beschriftungen", info: st.labels ? "an – für alle" : "aus", html: () => `
        <label class="switch"><span>${ic("format-text")}Beschriftungen anzeigen</span><input type="checkbox" class="swchk" data-a="setlabels" ${st.labels ? "checked" : ""}></label>
        <p class="small help">Zeigt unter den kleinen Symbol-Knöpfen (🧮 Rechner, 👁️ Verstecken, ✓ abgebucht …) einen kurzen Text. Handys haben ja keine Tooltips. Gilt für <b>alle</b>. Auch ohne den Schalter gilt: <b>Länger auf ein Symbol drücken</b> zeigt kurz, was es macht.</p>` },
      mascot: { icon: "piggy-bank-outline", color: "#ec407a", title: "Maskottchen", info: st.mascot ? "Sparschwein ist da" : "aus", html: () => `
        <label class="switch"><span>${ic("piggy-bank-outline")}Sparschwein oben links zeigen</span><input type="checkbox" class="swchk" data-a="setmascot" ${st.mascot ? "checked" : ""}></label>
        <p class="small help">Statt der Geldbörse sitzt oben links ein <b>Sparschwein</b> und zeigt, wie es um dein Geld steht. Antippen = zurück zur Übersicht. Gilt für <b>alle</b>.</p>
        <div class="mascotprev">${[["happy", "im Plus"], ["worried", "knapp"], ["shock", "im Minus"], ["tired", "morgens"], ["sleep", "ab 21 Uhr"]].map(([m, t]) => `<span>${fkMascotSvg(m)}<small>${t}</small></span>`).join("")}</div>
        <p class="small help">😄 <b>Im Plus</b> freut es sich und wackelt · 😐 <b>knapp über der Warngrenze</b> guckt es skeptisch · 😱 <b>im Minus</b> erschrickt es · 🎉 Sind <b>alle Fixkosten abgehakt</b>, hüpft es einmal · 🥱 Morgens bis 9 Uhr gähnt es, 😴 ab 21 Uhr schläft es.</p>
        <p class="small"><b>👗 Kostüme</b> – das Schwein zieht sich selbst um, je nach Datum:</p>
        <div class="mascotprev">${[["spring", "Frühling"], ["summer", "Sommer"], ["autumn", "Herbst"], ["winter", "Winter"], ["bunny", "Ostern"], ["pumpkin", "Halloween"], ["santa", "Advent"], ["party", "Silvester"]].map(([c, t]) => `<span class="${fkMascotDeco() === c ? "now" : ""}">${fkMascotSvg("happy", c)}<small>${t}</small></span>`).join("")}</div>
        <p class="small help">🌸 März–Mai Blume · 😎 Juni–August Sonnenbrille · 🍂 September–November Blatt · 🧣 Dezember–Februar Schal · 🐰 Ostern Hasenohren · 🎃 17.10.–7.11. Kürbis · 🎅 bis 26.12. Mütze · 🎉 Silvester/Neujahr Partyhut. Das heutige Kostüm ist eingerahmt.</p>` },
      calm: { icon: "meditation", color: "#5c6bc0", title: "Ruhiger Modus", info: store.get(CALMKEY, false) ? "an – nur dieses Gerät" : "aus", html: () => `
        <label class="switch"><span>${ic("meditation")}Ruhiger Modus</span><input type="checkbox" class="swchk" data-a="setcalm" ${store.get(CALMKEY, false) ? "checked" : ""}></label>
        <p class="small help">Nur für <b>dieses Gerät</b>. Gedämpfte Farben, keine Animationen, das Sparschwein hält still – angenehm für empfindliche Augen und alte Tablets.</p>` },
      ...(this._app ? { theme: { icon: "theme-light-dark", color: "#37474f", title: "Hell / Dunkel", info: { light: "☀️ Hell", dark: "🌙 Dunkel" }[fkTheme()] || "🌓 Automatisch", html: () => `
        <p class="small help">Nur für die Offline-App auf diesem Gerät. „Automatisch“ richtet sich nach dem Handy – so wie Home Assistant auch.</p>
        <div class="btnrow">${[["auto", "🌓 Automatisch"], ["light", "☀️ Hell"], ["dark", "🌙 Dunkel"]].map(([v, l]) => `<button class="btn ${fkTheme() === v ? "main" : ""}" data-a="theme" data-v="${v}">${l}</button>`).join("")}</div>` } } : {}),
      check: { icon: "check-decagram-outline", color: "#43a047", title: "Alles ok?", info: "prüfen", html: () => this._checkHtml(d) },
      errors: { icon: "bug-outline", color: "#e53935", title: "Fehler-Protokoll", info: this._health ? (this._health.errors.length ? `${this._health.errors.length} Meldungen` : "keine Fehler 🎉") : "Meldungen ansehen", html: () => this._errorsHtml() },
      stats: { icon: "chart-donut", color: "#00897b", title: "Ressourcen", info: "Speicher & Umfang", html: () => this._statsHtml(d) },
      news: { icon: "new-box", color: "#fb8c00", title: "Was ist neu", info: `Version ${FK_VERSION}`, html: () => this._newsHtml() },
      credits: { icon: "hand-heart-outline", color: "#ec407a", title: "Credits", info: `v${FK_VERSION} · von Mister-M`, html: () => this._creditsHtml() },
    };
  }
  _setView(d) {
    // 🗂️ wie die Einkaufsliste: Kästen nach Zweck (zugeklappt), darin Zeilen mit bunten Symbolen – jede Zeile öffnet ein eigenes Fenster
    const sh = this._sheets(d);
    const cats = [["🧮", "Rechnen", ["rechnen", "quick"]], ["💾", "Daten", ["csv", "log", "hist", "factory"]], ["🩺", "Gesundheit", ["check", "errors", "stats"]], ["👁️", "Ansicht", ["view", "labels", "mascot", "calm", ...(this._app ? ["theme"] : [])]], ["📱", "App & Info", ["app", "pin", "privacy", "news", "credits"]]];
    return `<div class="sethead">${ic("cog-outline")}<span>Einstellungen</span></div>` + cats.map(([emo, title, keys]) => {
      const open = this._setOpen === title;
      const rows = open ? keys.map((k) => `<button class="lrow" data-a="sheet" data-v="${k}"><span class="ic" style="--ic:${sh[k].color}">${ic(sh[k].icon)}</span><span class="grow"><b>${sh[k].title}</b><small>${esc(sh[k].info)}</small></span>${ic("chevron-right")}</button>`).join("") : "";
      return `<div class="lgbox"><button class="lgroup" data-a="setgrp" data-v="${esc(title)}" aria-expanded="${open}"><span class="gem">${emo}</span><span class="grow"><b>${title}</b><small>${keys.map((k) => sh[k].title).join(", ")}</small></span>${ic(open ? "chevron-up" : "chevron-down")}</button>${rows}</div>`;
    }).join("");
  }
  // 📜 Verlauf: wer hat wann was geändert (neuestes oben, nach Tagen)
  _logHtml(d, admin) {
    const on = d.settings.log_on !== false, log = (d.log || []).slice().reverse();
    let day = "", rows = "";
    for (const e of log.slice(0, 150)) {
      const dt = new Date(e.ts), dk = dt.toLocaleDateString(fkLoc(), { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
      if (dk !== day) { day = dk; rows += `<div class="logday">${esc(dk)}</div>`; }
      rows += `<div class="logrow"><span class="lt">${dt.toLocaleTimeString(fkLoc(), { hour: "2-digit", minute: "2-digit" })}</span><span class="lx ${this._hidden ? "hidden-amt" : ""}">${esc(e.text)}</span>${e.by ? `<span class="tag">${esc(e.by)}</span>` : ""}</div>`;
    }
    return `<label class="switch"><span>${ic("history")}Verlauf an</span><input type="checkbox" class="swchk" data-a="setlog" ${on ? "checked" : ""}></label>
      <p class="small help">Merkt sich <b>wer wann was</b> geändert hat: abgehakt, Kontostand, Ausgaben, Töpfe, Bearbeiten … Die letzten 300 Einträge, nur in deinem Home Assistant.${this._queue.length ? " Was noch im Postausgang wartet, kommt dazu, sobald es angekommen ist." : ""}</p>
      ${log.length ? rows + (log.length > 150 ? `<p class="small">… und ${log.length - 150} ältere.</p>` : "") : `<p class="okmsg">Noch nichts passiert 🙂</p>`}
      ${admin && log.length ? `<div class="btnrow"><button class="btn" data-a="logclear">${ic("delete-sweep-outline")}Verlauf leeren</button></div>` : ""}`;
  }
  // 🩺 Alles ok? – sucht nach Dingen, die nicht zusammenpassen (wie bei der Einkaufsliste), jeder Fund mit „so reparierst du's“
  _checks(d) {
    const out = [], day = 86400000, now = Date.now();
    const gids = new Set(d.groups.map((g) => g.id));
    for (const p of d.posten.filter((x) => !gids.has(x.group))) out.push({ t: `„${p.name}“ hat keine Gruppe`, fix: "Unter „Bearbeiten“ antippen und eine Gruppe wählen – oder hier:", act: `<button class="btn small" data-a="fixgroup" data-id="${esc(p.id)}">${ic("wrench-outline")}In „${esc(d.groups[0]?.name || "")}“ schieben</button>` });
    for (const p of d.posten.filter((x) => !x.amount)) out.push({ t: `„${p.name}“ kostet ${money(0)}`, fix: "Unter „Bearbeiten“ den Betrag eintragen oder den Posten löschen." });
    if (!d.konto.updated) out.push({ t: "Kontostand wurde noch nie eingetragen", fix: "Oben auf die Kachel „Konto“ tippen." });
    else if (now - d.konto.updated > 7 * day) out.push({ t: `Kontostand ist ${Math.floor((now - d.konto.updated) / day)} Tage alt`, fix: "Oben auf die Kachel „Konto“ tippen und den Stand aus der Bank-App eintragen." });
    for (const b of d.bookings.filter((x) => !x.cleared && now - (x.ts || now) > 30 * day)) out.push({ t: `Ausgabe „${b.name}“ ist seit über 30 Tagen nicht abgebucht`, fix: "Längst auf dem Konto? Den Kreis vorne antippen. Sonst löschen." });
    for (const t of d.toepfe.filter((x) => x.amount < 0)) out.push({ t: `Topf „${t.name}“ steht im Minus`, fix: "Topf antippen und den richtigen Stand setzen." });
    for (const k of d.konten.filter((x) => x.iban && !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(String(x.iban).replace(/\s/g, "")))) out.push({ t: `IBAN von „${k.name}“ sieht komisch aus`, fix: "Unter „Bearbeiten“ → Meine Konten nachsehen." });
    if (d.month && d.month < monthKey()) out.push({ t: "Der Monat wurde noch nicht umgestellt", fix: "Passiert normalerweise um Mitternacht von selbst. Läuft Home Assistant?" });
    if (d.settings.warn_enabled !== false && !(d.settings.warn_below > 0)) out.push({ t: `Warngrenze ist ${money(0)}`, fix: "⚙️ → Rechnen & Warnung: Grenze eintragen oder die Warnung ausschalten." });
    return out;
  }
  _checkHtml(d) {
    const res = this._checks(d);
    return `<p class="small help">Sucht nach Dingen, die nicht zusammenpassen: Posten ohne Gruppe oder ohne Betrag, alter Kontostand, vergessene Ausgaben, Töpfe im Minus, komische IBANs. Jeder Fund steht einzeln da – mit „so reparierst du's“.</p>
      ${res.length ? `<p><b>${res.length} ${res.length === 1 ? "Sache" : "Sachen"} gefunden:</b></p>` + res.map((x) => `<div class="finding"><b>⚠️ ${esc(x.t)}</b><div class="small" style="margin:2px 0 0">${x.fix}</div>${x.act ? `<div class="btnrow">${x.act}</div>` : ""}</div>`).join("") : `<p class="okmsg">✅ Alles ok – nichts gefunden. 🎉</p>`}`;
  }
  async _loadHealth() {
    try { this._health = await this._hass.callWS({ type: "fixkosten/health", ...this._bk() }); }
    catch (_) { this._health = { errors: [], size: 0, counts: {}, offline: true }; }
    this._force = true; this._render();
  }
  _errorsHtml() {
    const h = this._health;
    if (!h) return `<p class="small">Lade …</p>`;
    if (h.offline) return `<p class="small">📴 Das Protokoll liegt in Home Assistant – dafür braucht es Netz.</p>`;
    return `<p class="small help">Hier steht, was beim Speichern nicht geklappt hat (z. B. eine Änderung, die Home Assistant abgelehnt hat). Nur Art und Fehler, keine Beträge. Wird beim Neustart von Home Assistant geleert.</p>
      ${h.errors.length ? h.errors.map((e) => `<div class="finding"><b>${esc(e.error)}</b><div class="small" style="margin:2px 0 0">${new Date(e.ts).toLocaleString(fkLoc())} · ${esc(e.type)}${e.by ? ` · ${esc(e.by)}` : ""}</div></div>`).join("")
        + `<div class="btnrow"><button class="btn" data-a="errclear">${ic("delete-sweep-outline")}Protokoll leeren</button></div>` : `<p class="okmsg">Keine Fehler 🎉</p>`}`;
  }
  _statsHtml(d) {
    const h = this._health;
    if (!h) return `<p class="small">Lade …</p>`;
    const kb = (n) => n > 1024 * 1024 ? `${(n / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
    const c = h.counts || {};
    const rows = [["Fixkosten", c.posten], ["Gruppen", c.groups], ["Einnahmen", c.einnahmen], ["Ausgaben (gemerkt)", c.bookings], ["Töpfe", c.toepfe], ["Offene Stände", c.staende], ["Meine Konten", c.konten], ["Rückblick (Monate)", c.history]];
    let local = 0;
    try { for (const k of [this._dk, this._qk, HKEY]) local += (localStorage.getItem(k) || "").length; } catch (_) { /* egal */ }
    return `<p class="small">So viel Platz brauchen die Fixkosten.</p>
      ${h.offline ? `<p class="small">📴 Ohne Netz sieht man nur den Platz auf diesem Gerät.</p>` : `<table><tr><td>In Home Assistant</td><td><b>${kb(h.size)}</b></td></tr>${rows.map(([l, n]) => `<tr><td>${l}</td><td>${n ?? 0}</td></tr>`).join("")}</table>`}
      <table><tr><td>Auf diesem Gerät</td><td><b>${kb(local)}</b></td></tr><tr><td>Im Postausgang</td><td>${this._queue.length}</td></tr></table>`;
  }

  // 🪟 Einstellungs-Seite IN der Karte (wie bei der Einkaufsliste), ← bringt zurück zur Liste der Einstellungen
  _sheetPage(d) {
    const x = this._sheets(d)[this._sheet];
    return x ? { icon: x.icon, color: x.color, title: x.title, html: x.html() } : null;
  }

  // ---------------------------------------------------------------- 👆 Klicks
  // ⓘ wie bei der Einkaufsliste: Erklärtexte sind zu, ein kleines ⓘ neben dem Feld (oder der Überschrift) klappt sie auf
  _helpify() {
    const root = this.shadowRoot, ps = [...root.querySelectorAll("p.help")];
    if (!ps.length) return;
    this._fhOpen = this._fhOpen || new Set();
    const pg = this._view + ":" + (this._sheet || ""), tip = fkT("Was ist das?");
    const btn = (k, open) => { const b = document.createElement("button"); b.type = "button"; b.className = "finfo"; b.dataset.a = "finfo"; b.dataset.v = k; b.title = tip; b.setAttribute("aria-label", tip); b.setAttribute("aria-expanded", String(open)); b.textContent = "i"; return b; };
    let headBtn = null;
    ps.forEach((p, i) => {
      const prev = p.previousElementSibling, sw = prev?.classList.contains("switch") ? prev : null;
      const k = sw ? `${pg}:${i}` : `${pg}:head`, open = this._fhOpen.has(k);
      p.classList.add("fhint"); p.dataset.h = k; p.hidden = !open;
      const st = p.classList.contains("stat") && p.closest(".sec")?.querySelector(".sechead h3"); // 📊 Statistik: ⓘ an jedem Kasten
      if (st) { const ks = `${pg}:stat${i}`, op = this._fhOpen.has(ks); p.dataset.h = ks; p.hidden = !op; const b = btn(ks, op); st.after(b); return; }
      const gh = prev?.classList.contains("ghead") ? prev : null; // ⓘ an einer Abschnitts-Überschrift (Übersicht und Bearbeiten)
      if (gh) { const kg = `${pg}:gh:${gh.dataset.v || i}`, og = this._fhOpen.has(kg); p.dataset.h = kg; p.hidden = !og; (gh.children[1] || gh).appendChild(btn(kg, og)); return; }
      if (sw) (sw.firstElementChild || sw).appendChild(btn(k, open));
      else if (!headBtn) { const h = root.querySelector(".pagehost .sechead h3"); if (h) { headBtn = btn(k, open); h.after(headBtn); } else p.hidden = false; }
    });
  }
  _bind() {
    const root = this.shadowRoot;
    root.querySelectorAll("input,textarea,select").forEach((el) => el.addEventListener("blur", () => {
      setTimeout(() => { if (this._pending && !["INPUT", "TEXTAREA", "SELECT"].includes(root.activeElement?.tagName)) { this._pending = false; this._render(); } }, 150);
    }));
    root.querySelectorAll("form").forEach((f) => f.addEventListener("submit", (e) => { e.preventDefault(); this._submit(f, e.submitter); }));
    // 💡 Vorschläge beim Tippen in „Wofür?“ (1.0.7-beta.6) – nur die Pillen werden neu gezeichnet, nicht die ganze Karte (schont den Fire TV)
    const bn = root.querySelector('form[data-a="booking"] input[name="name"]');
    if (bn) {
      bn.addEventListener("input", () => this._suggShow(bn));
      bn.addEventListener("focus", () => { if (bn.value.trim().length >= 2) this._suggShow(bn); });
      bn.addEventListener("keydown", (e) => { if (e.key === "Escape") this._suggHide(); });
      bn.addEventListener("blur", () => setTimeout(() => { if (bn.isConnected && root.activeElement !== bn) this._suggHide(); }, 250)); // daneben getippt = Pillen weg
    }
    // ✏️ Topf-Zahl in der Zeile: daneben tippen oder Esc = abbrechen, alles bleibt wie es war
    root.querySelectorAll("form.potinline input").forEach((i) => {
      const stop = () => { if (!this._potEdit) return; this._potEdit = null; this._force = true; this._render(); };
      i.addEventListener("blur", () => setTimeout(() => { if (i.isConnected && !i.closest("form")?.contains(root.activeElement)) stop(); }, 200)); // schon neu gezeichnet = nichts tun
      i.addEventListener("keydown", (e) => { if (e.key === "Escape") stop(); });
    });
    // 📖 Anleitung: immer nur ein Kasten offen, Suche zeigt nur passende Kästen (wie bei der Einkaufsliste)
    const gsecs = [...root.querySelectorAll("details.elg-sec")];
    let searching = false;
    gsecs.forEach((x) => x.addEventListener("toggle", () => { if (x.open && !searching) gsecs.forEach((o) => { if (o !== x) o.open = false; }); }));
    const gq = root.querySelector(".elg-q");
    if (gq) {
      const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
      const texts = gsecs.map((x) => norm(x.textContent));
      gq.addEventListener("input", () => {
        const words = norm(gq.value).split(/\s+/).filter(Boolean);
        searching = words.length > 0;
        let hits = 0;
        gsecs.forEach((x, i) => { const hit = !words.length || words.every((w) => texts[i].includes(w)); x.hidden = !hit; x.open = !!words.length && hit; if (hit && words.length) hits++; });
        root.querySelector(".elg-none").hidden = !words.length || hits > 0;
      });
    }
    root.querySelectorAll("[data-grip]").forEach((g) => {
      g.addEventListener("pointerdown", (e) => this._startDrag(g, e));
      g.addEventListener("click", (e) => e.stopPropagation());
    });
    root.querySelectorAll("[data-a]").forEach((el) => {
      if (el.tagName === "FORM") return;
      const ev = (el.tagName === "INPUT" && el.type !== "file") || el.tagName === "SELECT" ? "change" : el.type === "file" ? "change" : "click";
      el.addEventListener(ev, (e) => {
        if (el.dataset.v === "bg" && e.target !== el) return; // Klick IM Fenster schließt es nicht
        if (el.dataset.a !== "month") e.stopPropagation(); this._act(el, e);
      });
    });
  }

  // 💡 Pillen unter „Wofür?“ zeichnen: getippter Teil fett, ungefähr getroffen = gestrichelt, Farbe vom passenden Schnellknopf
  _suggShow(inp) {
    const box = inp.closest("form")?.nextElementSibling;
    if (!box?.classList.contains("sugg")) return;
    const list = fkSuggest(this._data, inp.value);
    if (!list.length) { this._suggHide(); return; }
    box.innerHTML = list.map((r) => {
      const nm = r.name, lbl = r.at >= 0 ? `${esc(nm.slice(0, r.at))}<b>${esc(nm.slice(r.at, r.at + r.len))}</b>${esc(nm.slice(r.at + r.len))}` : esc(nm), c = qcol(this._data, nm);
      return `<button type="button" class="sug${r.fuzzy ? " fuzzy" : ""}" data-v="${esc(nm)}"${c ? ` style="--sc:${c}"` : ""}><span>${lbl}</span></button>`; // <span>: sonst reißt die Lücke (gap) das Wort am fetten Teil auseinander
    }).join("");
    box.querySelectorAll(".sug").forEach((b) => {
      b.addEventListener("pointerdown", (e) => e.preventDefault()); // Tastatur bleibt offen, Feld verliert den Fokus nicht
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", (e) => { e.stopPropagation(); this._suggPick(b.dataset.v); });
    });
    box.hidden = false;
  }
  _suggHide() { const box = this.shadowRoot.querySelector(".sugg"); if (box && !box.hidden) { box.hidden = true; box.innerHTML = ""; } }
  // Antippen = Name rein, Pillen weg, Cursor ins (leere) Betragsfeld – ohne letzten Betrag (Marco)
  _suggPick(name) {
    const f = this.shadowRoot.querySelector('form[data-a="booking"]');
    if (!f) return;
    f.querySelector('input[name="name"]').value = name;
    this._quickName = name; // bleibt stehen, falls die Karte zwischendurch neu zeichnet
    this._suggHide();
    f.querySelector('input[name="amount"]')?.focus();
  }

  _act(el, e) {
    const a = el.dataset.a, id = el.dataset.id, d = this._data;
    const redraw = () => { this._force = true; this._render(); };
    if (a === "finfo") {
      e?.preventDefault?.(); const k = el.dataset.v, hs = this.shadowRoot.querySelectorAll(`p.fhint[data-h="${k}"]`), open = !this._fhOpen.has(k);
      if (open) this._fhOpen.add(k); else this._fhOpen.delete(k);
      hs.forEach((h) => { h.hidden = !open; }); el.setAttribute("aria-expanded", String(open)); return;
    }
    if (a === "awake") {
      if (this._awakeOn) { this._awakeStop(); this._toast("💡 Bildschirm wieder normal"); redraw(); return; }
      this._awakeOn = true; redraw();
      if (!this._awakeVis) { // 🌑 Display aus (oder andere App) = „Bildschirm an“ ganz aus, Glühbirne wieder aus
        this._awakeVis = () => { if (document.visibilityState === "hidden" && this._awakeOn) { this._awakeStop(); redraw(); } };
        document.addEventListener("visibilitychange", this._awakeVis);
      }
      fkKeepAwake(null, this._inHaApp()).then((w) => {
        if (!this._awakeOn || this._awakeH) { w.stop(); return; }
        if (!w.mode) { this._awakeOn = false; redraw(); this._toast(this._awakeHint()); w.stop(); return; }
        this._awakeH = w; this._toast("💡 Bildschirm bleibt an");
      }).catch(() => { this._awakeOn = false; redraw(); });
    }
    else if (a === "calc") { this._calc = this._calc ? null : { expr: "" }; redraw(); }
    else if (a === "ckey") {
      const k = el.dataset.v, c = this._calc;
      if (k === "C") c.expr = "";
      else if (k === "⌫") c.expr = c.expr.slice(0, -1);
      else if (k === "=") { const r = calcEval(c.expr); if (r != null) c.expr = numDe(r); }
      else if (k === "V") c.expr += numDe(d.summary.available);
      else c.expr += k;
      redraw();
    } else if (a === "cuse") {
      const r = calcEval(this._calc?.expr);
      if (r == null) return;
      if (el.dataset.v === "pay") { this._prefAmount = numDe(Math.abs(r)); this._view = "home"; this._calc = null; redraw(); setTimeout(() => this.shadowRoot.querySelector('form[data-a="booking"] input[name="name"]')?.focus(), 30); }
      else if (el.dataset.v === "balance") { if (fkConfirm(`Kontostand auf ${money(r)} setzen?`)) { this._calc = null; this._send({ type: "konto", balance: r }); } }
      else fkCopy(numDe(r), null).then(() => this._toast("📋 Kopiert"));
    }
    else if (a === "lock") {
      const appLock = this._app && window.__fkAppLock?.on?.();
      if (appLock) { PIN_LOCK.until = 0; this._pad = null; this._sheet = null; this._view = "home"; this._open = null; redraw(); window.__fkAppLock.now(); return; } // 📱 ganze App sperren (Fingerabdruck)
      if (!d?.pin) { this._toast("🔒 Erst eine PIN festlegen – dann sperrt das Schloss ⚙️ und Bearbeiten"); this._view = "set"; this._sheet = "pin"; this._pad = null; }
      else if (pinOpen()) { PIN_LOCK.until = 0; this._pad = null; this._toast("🔒 Gesperrt"); if (this._view === "edit" || this._view === "set") { this._view = "home"; this._sheet = null; } }
      else this._view = "set";
      this._open = null; redraw();
    }
    else if (a === "back") {
      if (this._pad) { const back = this._pad.back; this._pad = null; if (back !== "sheet") { this._view = "home"; this._sheet = null; } }
      else if (this._view === "set" && this._sheet === "quick" && this._qSel != null) this._qSel = null; // ⚡ erst zurück zur Knopf-Liste
      else if (this._view === "set" && this._sheet) this._sheet = null;
      else { this._view = "home"; this._sheet = null; }
      this._open = null; redraw();
    }
    else if (a === "pkey") this._padPress(el.dataset.v);
    else if (a === "padstart") { this._pad = { purpose: el.dataset.v, step: d.pin ? "old" : "new", buf: "", back: "sheet" }; redraw(); }
    else if (a === "reload") {
      // 🔄 nur die eigenen Zwischenspeicher leeren und den Offline-Helfer zum Aktualisieren bitten – wie bei der Einkaufsliste
      try { caches?.keys?.().then((ks) => ks.filter((k) => k.startsWith("fixkosten-")).forEach((k) => caches.delete(k))); } catch (_) { /* egal */ }
      try { navigator.serviceWorker?.getRegistrations?.().then((rs) => rs.forEach((r) => { if (/\/fixkosten\/app\//.test(r.scope)) r.update().catch(() => {}); })); } catch (_) { /* egal */ }
      setTimeout(() => location.reload(), 300);
    }
    else if (a === "sdir") { this._standDir = el.dataset.v === "get" ? "get" : "pay"; redraw(); setTimeout(() => this.shadowRoot.querySelector('form[data-a="standadd"] input[name="name"]')?.focus(), 30); }
    else if (a === "potamt") { this._potEdit = id; this._open = null; redraw(); setTimeout(() => { const i = this.shadowRoot.querySelector("form.potinline input"); i?.focus(); i?.select?.(); }, 30); } // ✏️ Topf-Zahl direkt ändern
    else if (a === "newmonth") { // 🗓️ Neuen Monat starten – mit Rückfrage, nur einmal pro Monat
      const d = this._data; if (!d || fkAhead(d) || new Date().getDate() < FK_NEW_MONTH_DAY) return;
      const nm = fkMonthName(fkNextMonth(d.month)), om = fkMonthName(d.month);
      if (confirm(FK_LANG === "en" ? `Start ${nm} now? ${om} will be closed and saved to the statistics.\n\nAll fixed-cost ticks, one-off prices and “skip this month” are removed. Unpaid seasonal fixed costs stay visible as overdue. Income ticks stay.\n\nThis works only once a month – at midnight on the 1st nothing happens twice.` : `${nm} jetzt starten? ${om} wird abgeschlossen und kommt in die Statistik.\n\nAlle Fixkosten-Haken, Sonderpreise und „Diesen Monat aussetzen“ gehen weg. Nicht bezahlte saisonale Fixkosten bleiben als überfällig stehen. Die Einnahmen-Haken bleiben.\n\nDas geht nur einmal pro Monat – um Mitternacht am 1. passiert dann nichts doppelt.`)) this._send({ type: "reset_checks", scope: "paid", new_month: true });
    }
    else if (a === "resetpart") { const paid = el.dataset.v === "paid"; if (fkConfirm(paid ? "Alle Fixkosten-Haken dieses Monats entfernen?\n\nAuch alle Sonderpreise („nur diesen Monat“) und „Diesen Monat aussetzen“ gehen weg – danach gilt wieder der gespeicherte Preis.\n\nBis Monatsende kommt für Posten bis heute kein „Abbuchung fehlt?“ mehr." : "Alle Einnahmen-Haken dieses Monats entfernen?")) this._send({ type: "reset_checks", scope: paid ? "paid" : "received" }); } // ↩️ nur dieser Abschnitt
    else if (a === "lateopen") { if (el.dataset.v) this._openSec.add("g:" + el.dataset.v); else this._openSec.delete("ausgaben_zu"); redraw(); setTimeout(() => this.shadowRoot.querySelector(el.dataset.c ? ".item.cancel" : ".item.late")?.scrollIntoView({ block: "center", behavior: "smooth" }), 40); } // ⚠️ Gruppe aufklappen
    else if (a === "setlate") this._send({ type: "settings", settings: { late_on: el.checked } });
    else if (a === "setflag") this._send({ type: "settings", settings: { [el.dataset.v]: el.checked } }); // ⏰ 📅 einfache Schalter
    else if (a === "sortday") { this._send({ type: "sort_day", kind: el.dataset.v }); this._toast("📅 Nach Tag sortiert"); }
    else if (a === "stattab") { this._statTab = el.dataset.v; redraw(); } // 📊 Statistik-Reiter wechseln (wie EL, nicht gemerkt)
    else if (a === "sec") { const k = el.dataset.v; this._openSec.has(k) ? this._openSec.delete(k) : this._openSec.add(k); redraw(); }
    else if (a === "sheet") { this._sheet = el.dataset.v; this._qSel = null; redraw(); if (["errors", "stats"].includes(this._sheet)) this._loadHealth(); }
    else if (a === "errclear") { this._hass.callWS({ type: "fixkosten/errors_clear", ...this._bk() }).then(() => this._loadHealth(), () => this._toast("📴 Geht nur mit Netz")); }
    else if (a === "fixgroup") { const p = d.posten.find((x) => x.id === id); if (p && d.groups[0]) this._send({ type: "posten_save", item: { id, group: d.groups[0].id } }); }
    else if (a === "factory") {
      if (!fkConfirm("Wirklich ALLES zurücksetzen?\n\nFixkosten, Gruppen, Einnahmen, Ausgaben, Töpfe, offene Stände, Konten, Kontostand, Rückblick und alle Schalter werden gelöscht. Nur die PIN bleibt.\n\nDas geht nicht rückgängig.")) return;
      if (!fkConfirm("Letzte Frage: Wirklich ALLES auf Werkseinstellungen setzen?")) return;
      this._queue = []; this._saveQueue();
      this._hass.callWS({ type: "fixkosten/factory_reset", ...this._bk() }).then(() => { this._toast("💣 Alles zurückgesetzt"); this._sheet = null; this._view = "home"; this._force = true; this._render(); }, (err) => this._toast("⚠️ " + (err?.message || "Das hat nicht geklappt")));
    }
    else if (a === "setgrp") { this._setOpen = this._setOpen === el.dataset.v ? null : el.dataset.v; redraw(); }
    else if (a === "appcopy") { const u = d.app_url || ""; fkCopy(u, this.shadowRoot.getElementById("appUrl")).then(() => this._toast("📋 Adresse kopiert")); }
    else if (a === "qsel") { this._qSel = el.dataset.v; redraw(); }
    else if (a === "qback") { this._qSel = null; redraw(); }
    else if (a === "qicon") { const ics = { ...(d.settings.quick_icons || {}) }; if (el.dataset.i) ics[el.dataset.v] = el.dataset.i; else delete ics[el.dataset.v]; this._send({ type: "settings", settings: { quick_icons: ics } }); }
    else if (a === "qrename") {
      const old = el.dataset.v, nu = el.value.trim().slice(0, 30), list = [...(d.settings.quick || [])];
      if (!nu || nu === old) { el.value = old; return; }
      if (list.some((q) => q.toLowerCase() === nu.toLowerCase() && q !== old)) { this._toast("Den Knopf gibt es schon"); el.value = old; return; }
      const ko = old.toLowerCase(), kn = nu.toLowerCase(), cols = { ...(d.settings.quick_colors || {}) }, ics = { ...(d.settings.quick_icons || {}) }, buds = { ...(d.settings.quick_budgets || {}) };
      if (ko !== kn) { if (cols[ko]) { cols[kn] = cols[ko]; delete cols[ko]; } if (ics[ko]) { ics[kn] = ics[ko]; delete ics[ko]; } if (buds[ko]) { buds[kn] = buds[ko]; delete buds[ko]; } }
      this._qSel = nu;
      this._quickSave(list.map((q) => (q === old ? nu : q)), { quick_colors: cols, quick_icons: ics, quick_budgets: buds });
    }
    else if (a === "qdel") {
      const name = el.dataset.v, old = { quick: [...(d.settings.quick || [])], quick_colors: { ...(d.settings.quick_colors || {}) }, quick_icons: { ...(d.settings.quick_icons || {}) }, quick_budgets: { ...(d.settings.quick_budgets || {}) } };
      this._qSel = null;
      this._quickSave(old.quick.filter((q) => q !== name));
      clearTimeout(this._undoT);
      this._undo = { label: `🗑️ Schnellknopf weg: „${name}“`, op: { type: "settings", settings: old } };
      this._undoT = setTimeout(() => { this._undo = null; this._force = true; this._render(); }, 8000);
    }
    else if (a === "qbudget") { // 🎯 Budget je Schnellknopf (leer/0 = keins)
      const v = String(el.value || "").trim(), n = v ? parseMoney(v) : 0, buds = { ...(d.settings.quick_budgets || {}) };
      if (v && (Number.isNaN(n) || n < 0)) { this._toast("Bitte einen Betrag eintippen"); return; }
      if (n > 0) buds[el.dataset.v] = n; else delete buds[el.dataset.v];
      this._send({ type: "settings", settings: { quick_budgets: buds } });
      this._toast(n > 0 ? `🎯 Budget ${money(n)} im Monat` : "🎯 Kein Budget mehr");
    }
    else if (a === "beleg") { // 📎 Foto groß ansehen (holt es übers Netz, merkt es sich bis zum Neuladen)
      const p = d.posten.find((x) => x.id === id); if (!p?.beleg) return;
      const key = id + ":" + p.beleg.ts;
      this._belegView = { id, name: p.name, pdf: p.beleg.type === "pdf", src: this._belegCache?.[key] || null };
      if (this._belegView.src && this._belegView.pdf) this._belegView.url = fkBlobUrl(this._belegView.src);
      redraw();
      if (!this._belegView.src) this._hass.callWS({ type: "fixkosten/beleg_get", posten: id, ...this._bk() }).then((r) => {
        this._belegCache = { [key]: r.data }; // nur das letzte merken (Fotos sind groß)
        if (this._belegView?.id === id) { this._belegView.src = r.data; if (this._belegView.pdf) this._belegView.url = fkBlobUrl(r.data); this._force = true; this._render(); }
      }, (err) => { this._belegView = null; this._force = true; this._render(); this._toast(navigator.onLine === false ? "📴 Belege gehen nur mit Netz" : "⚠️ " + (err?.message || "Beleg nicht da")); });
    }
    else if (a === "belegclose") { if (this._belegView?.url) URL.revokeObjectURL(this._belegView.url); this._belegView = null; redraw(); }
    else if (a === "belegfile") { // 📎 Foto anhängen / ersetzen
      const file = el.files?.[0]; if (!file) return;
      const pdf = fkIsPdf(file);
      if (!pdf && !/^image\//.test(file.type)) { this._toast("📎 Bitte ein Foto oder eine PDF wählen"); return; }
      if (pdf && file.size > FK_PDF_MAX) { this._toast(`📄 Die PDF ist zu groß (${fkSize(file.size)}) – höchstens ${fkSize(FK_PDF_MAX)}. Tipp: Seiten einzeln als Foto.`); return; }
      this._belegBusy = id; this._force = true; this._render();
      (pdf ? fkReadDataUrl(file) : fkShrinkPhoto(file)).then((url) => this._hass.callWS({ type: "fixkosten/beleg_set", posten: id, data: url, ...this._bk() }))
        .then(() => this._toast(pdf ? "📄 PDF gespeichert" : "📎 Foto gespeichert"), (err) => this._toast(navigator.onLine === false ? "📴 Belege gehen nur mit Netz" : "⚠️ " + (err?.message || "Das ging nicht")))
        .finally(() => { this._belegBusy = null; this._force = true; this._render(); });
    }
    else if (a === "belegdel") {
      if (!fkConfirm("Beleg wirklich entfernen? Das geht nicht rückgängig.")) return;
      this._hass.callWS({ type: "fixkosten/beleg_delete", posten: id, ...this._bk() }).then(() => this._toast("🗑️ Beleg entfernt"), () => this._toast("📴 Geht nur mit Netz"));
    }
    else if (a === "qcolreset") { const c = { ...(d.settings.quick_colors || {}) }; delete c[el.dataset.v]; this._send({ type: "settings", settings: { quick_colors: c } }); }
    else if (a === "hide") { this._hidden = !this._hidden; store.put(HKEY, this._hidden); redraw(); }
    else if (a === "tab") { this._view = el.dataset.v; this._open = null; this._sheet = null; if (this._pad?.step !== "unlock") this._pad = null; redraw(); }
    else if (a === "lentoff") { // 🐷 Geliehenes nicht mehr zurücklegen: Zettel weg, Geld gilt als ausgegeben
      const t = d.toepfe.find((x) => x.id === id);
      if (!t || !fkConfirm(`${money(t.lent)} aus „${t.name}“ nicht mehr zurücklegen?\n\nDer orange Zettel verschwindet, das Geld gilt als ausgegeben. Der Topf-Stand bleibt wie er ist.`)) return;
      this._open = null; this._force = true; this._send({ type: "topf_keep", id }); this._toast("✓ Zettel weg – Geld gilt als ausgegeben");
    }
    else if (a === "recv") this._send({ type: "received", id, value: !d.received?.[id]?.paid, month: d.month });
    else if (a === "mprice" && this._open?.kind === "mprice" && this._open.id === id) { this._open = null; redraw(); } // nochmal antippen = zuklappen
    else if (a === "mprice") { this._open = { kind: "mprice", id }; redraw(); setTimeout(() => { const i = this.shadowRoot.querySelector('form[data-a="mpsave"] input'); i?.focus(); i?.select?.(); }, 30); }
    else if (a === "mpreset") { this._open = null; this._force = true; this._send({ type: "posten_month", id, amount: "", month: d.month }); this._toast("↺ Wieder der normale Preis"); }
    else if (a === "skip") { // ⏭️ Diesen Monat aussetzen / doch abbuchen
      const on = el.dataset.v === "1";
      this._open = null; this._force = true; this._send({ type: "posten_skip", id, value: on, month: d.month });
      this._toast(on ? "⏭️ Diesen Monat ausgesetzt – nächsten Monat wieder normal" : "▶️ Wird diesen Monat doch abgebucht");
    }
    else if (a === "paid") this._send({ type: "paid", id, value: !d.paid[id]?.paid, month: d.month });
    else if (a === "quick") { this._quickName = this._quickName === el.dataset.v ? null : el.dataset.v; redraw(); setTimeout(() => this.shadowRoot.querySelector('input[name="amount"]')?.focus(), 30); }
    else if (a === "settle") this._removeWithUndo("stand", id, { type: "stand_delete", id }, d.staende.find((x) => x.id === id)?.dir === "get" ? "✓ Bekommen" : "✓ Beglichen");
    else if (a === "copy") {
      const k = d.konten.find((x) => x.id === id);
      const raw = (k?.iban || "").replace(/\s/g, "");
      fkCopy(raw, null).then(() => this._toast("📋 IBAN kopiert"));
    }
    else if (a === "clear") {
      const b = d.bookings.find((x) => x.id === id);
      clearTimeout(this._undoT);
      this._undo = { label: `✓ Abgebucht: „${b?.name || ""}“`, op: { type: "booking_clear", id, value: false } };
      this._undoT = setTimeout(() => { this._undo = null; this._force = true; this._render(); }, 8000);
      this._send({ type: "booking_clear", id, value: true });
    }
    else if (a === "bdel") this._open = null, this._removeWithUndo("booking", id, { type: "booking_delete", id }, "🗑️ Gelöscht");
    else if (a === "undo") { const u = this._undo; this._undo = null; clearTimeout(this._undoT); if (u) this._send(u.op); else redraw(); }
    else if (a === "balance") { this._view = "konto"; this._open = null; this._calc = null; redraw(); setTimeout(() => this.shadowRoot.querySelector('form[data-a="kontosave"] input')?.select(), 30); }
    else if ((a === "open" || a === "new") && this._dragEnd && Date.now() - this._dragEnd < 400) { /* gerade gezogen */ }
    else if (a === "open" && this._open?.kind === el.dataset.k && this._open.id === id) { this._open = null; redraw(); } // ✏️ nochmal antippen = zuklappen
    else if (a === "open" || a === "new") { this._open = { kind: el.dataset.k, id: a === "new" ? "new" : id }; if (a === "new") this._openSec.add("e:" + (el.dataset.k === "gruppe" ? "posten" : el.dataset.k)); redraw(); }
    else if (a === "cancel") { this._open = null; redraw(); }
    else if (a === "month") { e.preventDefault(); el.classList.toggle("on"); }
    else if (a === "del") {
      const k = el.dataset.k;
      if (k === "gruppe") { if (fkConfirm("Gruppe löschen? Ihre Posten wandern in die erste Gruppe.")) { this._open = null; this._send({ type: "gruppe_delete", id }); } }
      else { this._open = null; this._removeWithUndo(k, id, { type: `${k}_delete`, id }, "🗑️ Gelöscht"); }
    } else if (a === "setreset") this._send({ type: "settings", settings: { reset_checks: el.checked } });
    else if (a === "setdebts") this._send({ type: "settings", settings: { debts_subtract: el.checked } });
    else if (a === "setlog") this._send({ type: "settings", settings: { log_on: el.checked } });
    else if (a === "setview") this._send({ type: "settings", settings: { view: { [el.dataset.v]: el.checked } } });
    else if (a === "setlabels") this._send({ type: "settings", settings: { labels: el.checked } });
    else if (a === "setmascot") this._send({ type: "settings", settings: { mascot: el.checked } });
    else if (a === "peek") { // 🙈 4 Sekunden zeigen, dann wieder verschwimmen
      clearTimeout(this._peekT);
      this._peek = { key: el.dataset.v, until: Date.now() + 4000 };
      el.classList.add("peek");
      this._peekT = setTimeout(() => { this._peek = null; this.shadowRoot.querySelectorAll(".veil.peek").forEach((x) => x.classList.remove("peek")); }, 4000);
    }
    else if (a === "setlockall") this._send({ type: "settings", settings: { lock_all: el.checked } });
    else if (a === "setshowby") this._send({ type: "settings", settings: { show_by: el.checked } });
    else if (a === "setveil") this._send({ type: "settings", settings: { veil: el.checked } });
    else if (a === "setcalm") { store.put(CALMKEY, el.checked); redraw(); }
    else if (a === "theme") { // 🌓 nur Offline-App
      const v = el.dataset.v;
      try { v === "auto" ? localStorage.removeItem(THEMEKEY) : localStorage.setItem(THEMEKEY, v); } catch (_) { /* egal */ }
      v === "auto" ? document.documentElement.removeAttribute("data-theme") : document.documentElement.setAttribute("data-theme", v);
      redraw();
    }
    else if (a === "logclear") { if (fkConfirm("Den ganzen Verlauf löschen?")) this._send({ type: "log_clear" }); }
    else if (a === "setwarnon") this._send({ type: "settings", settings: { warn_enabled: el.checked } });
    else if (a === "qcolor") this._send({ type: "settings", settings: { quick_colors: { ...(d.settings.quick_colors || {}), [el.dataset.v]: el.value } } });
    else if (a === "setcur") this._send({ type: "settings", settings: { currency: el.value } });
    else if (a === "setwarn") { const v = parseMoney(el.value); if (!Number.isNaN(v)) this._send({ type: "settings", settings: { warn_below: v } }); }
    else if (a === "file") {
      const file = el.files?.[0];
      if (file) file.text().then((t) => { this.shadowRoot.querySelector('[data-a="csv"]').value = t; });
    } else if (a === "import") this._import();
    else if (a === "export") this._export(d);
  }

  async _pin(type, payload) {
    if (this._hass?.connected === false) { this._toast("📴 PIN ändern oder ausschalten geht nur mit Netz – entsperren klappt auch offline"); return null; }
    try { return await this._hass.callWS({ type, ...payload, ...this._bk() }); }
    catch (err) { this._toast("⚠️ " + (err?.message || "Ging nicht")); return null; }
  }

  _submit(f, submitter) {
    const a = f.dataset.a, data = Object.fromEntries(new FormData(f).entries());
    if (a === "qadd") { // ⚡ neuer Schnellknopf
      const n = String(data.name || "").trim().slice(0, 30), list = this._data.settings.quick || [];
      if (!n) { this._toast("Bitte einen Namen eintippen"); return; }
      if (list.some((q) => q.toLowerCase() === n.toLowerCase())) { this._toast("Den Knopf gibt es schon"); return; }
      this._quickSave([...list, n]); this._toast(`⚡ „${n}“ ist dazu`);
      return;
    }
    if (a === "kontosave") {
      const v = parseMoney(data.balance);
      if (Number.isNaN(v) || String(data.balance || "").trim() === "") { this._toast("Bitte den Kontostand eintippen"); return; }
      this._view = "home"; this.shadowRoot.activeElement?.blur(); this._force = true;
      this._send({ type: "konto", balance: v });
      return;
    }
    if (a === "potmove") {
      const v = parseMoney(data.amount), act = submitter?.value === "return" ? "return" : "take"; // ↵ Enter = Rausnehmen
      if (Number.isNaN(v) || !v || String(data.amount || "").trim() === "") { this._toast("Bitte einen Betrag eintippen"); return; }
      const id = f.dataset.id;
      this._open = null; this.shadowRoot.activeElement?.blur(); this._force = true;
      this._send({ type: act === "return" ? "topf_return" : "topf_take", id, amount: Math.abs(v) }); this._toast(act === "return" ? `➕ ${money(Math.abs(v))} zurückgelegt` : `➖ ${money(Math.abs(v))} rausgenommen`);
      return;
    }
    if (a === "potxfer") { // 🔀 Umbuchen in einen anderen Topf
      const v = parseMoney(data.amount), to = data.to === "konto" ? { id: "konto", name: fkT("Konto") } : data.to === "bar" ? { id: "bar", name: fkT("Bargeld") } : this._data?.toepfe?.find((t) => t.id === data.to);
      if (Number.isNaN(v) || !v || String(data.amount || "").trim() === "") { this._toast("Bitte einen Betrag eintippen"); return; }
      if (!to || to.id === f.dataset.id) { this._toast("Bitte einen anderen Topf wählen"); return; }
      this._open = null; this.shadowRoot.activeElement?.blur(); this._force = true;
      this._send({ type: "topf_move", id: f.dataset.id, to: to.id, amount: Math.abs(v) }); this._toast(to.id === "bar" ? `💶 ${money(Math.abs(v))} bar rausgenommen` : `🔀 ${money(Math.abs(v))} nach „${to.name}“ umgebucht`);
      return;
    }
    if (a === "potset") { // ✏️ Stand korrigieren: eigenes Feld, damit „Rausnehmen“ nie aus Versehen den Stand überschreibt
      const v = String(data.stand || "").trim() === "" ? 0 : parseMoney(data.stand); // leer = 0,00 (Marco)
      if (Number.isNaN(v)) { this._toast("Bitte den Stand eintippen"); return; }
      this._open = null; this._potEdit = null; this.shadowRoot.activeElement?.blur(); this._force = true;
      this._send({ type: "topf_save", item: { id: f.dataset.id, amount: v } }); this._toast(`✏️ Stand jetzt ${money(v)}`);
      return;
    }
    if (a === "mpsave") { // 💶 Preis nur für diesen Monat (gleich wie normal = Sonderpreis weg)
      const v = parseMoney(data.amount), p = this._data?.posten?.find((x) => x.id === f.dataset.id);
      if (Number.isNaN(v) || String(data.amount || "").trim() === "") { this._toast("Bitte einen Betrag eintippen"); return; }
      const same = p && Math.abs(Math.abs(v) - pnorm(this._data, p)) < 0.005;
      this._open = null; this.shadowRoot.activeElement?.blur(); this._force = true;
      this._send({ type: "posten_month", id: f.dataset.id, amount: same ? "" : Math.abs(v), month: this._data?.month });
      this._toast(same ? "↺ Wieder der normale Preis" : `💶 Nur diesen Monat: ${money(Math.abs(v))}`);
      return;
    }
    if (a === "bsave") {
      const amount = parseMoney(data.amount);
      if (!amount || Number.isNaN(amount)) { this._toast("Bitte einen Betrag eintippen"); return; }
      this._open = null; this.shadowRoot.activeElement?.blur(); this._force = true;
      this._send({ type: "booking_edit", id: f.dataset.id, name: (data.name || "").trim() || "Ausgabe", amount });
      return;
    }
    if (a === "booking") {
      const amount = parseMoney(data.amount);
      if (!amount || Number.isNaN(amount)) { this._toast("Bitte einen Betrag eintippen"); return; }
      this._quickName = null; this._prefAmount = null;
      f.reset();
      this.shadowRoot.activeElement?.blur();
      this._force = true;
      const name = (data.name || "").trim() || "Ausgabe";
      const bud = qbudOf(this._data, name), before = bud ? qspentOf(this._data, name) : 0;
      this._send({ type: "booking_add", name, amount });
      if (bud && before <= bud && before + amount > bud) this._toast(`🎯 ${name}: Budget von ${money(bud)} ist jetzt überschritten`); // nur beim Drüberrutschen, nicht jedes Mal
      return;
    }
    if (a === "standadd") { // ➕ offener Stand direkt aus der Übersicht (wie eine Ausgabe)
      const amount = parseMoney(data.amount), name = (data.name || "").trim();
      if (!name) { this._toast("Name fehlt"); return; }
      if (!amount || Number.isNaN(amount)) { this._toast("Bitte einen Betrag eintippen"); return; }
      f.reset();
      this.shadowRoot.activeElement?.blur();
      this._force = true;
      this._send({ type: "stand_save", item: { id: uid(), name, amount: Math.abs(amount), dir: this._standDir === "get" ? "get" : "pay", note: "" } });
      return;
    }
    if (a === "save") {
      const kind = f.dataset.k, item = { name: (data.name || "").trim() };
      if (!item.name) { this._toast("Name fehlt"); return; }
      if (f.dataset.id) item.id = f.dataset.id; else item.id = uid();
      if (kind === "konto") { item.iban = (data.iban || "").replace(/\s/g, "").toUpperCase().replace(/(.{4})/g, "$1 ").trim(); item.note = data.note || ""; }
      if (kind !== "gruppe" && kind !== "konto") {
        const amount = parseMoney(data.amount || 0);
        if (Number.isNaN(amount)) { this._toast("Betrag stimmt nicht"); return; }
        item.amount = Math.abs(amount);
      }
      if (kind === "posten") {
        item.group = data.group; item.pay = data.pay;
        const day = String(data.day || "").trim();
        if (day && !(Number(day) >= 1 && Number(day) <= 31)) { this._toast("Fester Tag: 1 bis 31 oder leer"); return; }
        item.day = day ? Number(day) : null;
        const until = data.until_m ? `${data.until_y}-${data.until_m}` : String(data.until || "").trim(); // 💳 Ratenzahlung bis (JJJJ-MM)
        if (until && !/^\d{4}-(0[1-9]|1[0-2])$/.test(until)) { this._toast("Raten bis: Monat wählen oder leer lassen"); return; }
        item.until = until || null;
        const end = String(data.contract_end || "").trim(), num = (k, top) => { const v = String(data[k] ?? "").trim(); return v === "" ? null : Number(v) >= 0 && Number(v) <= top && Number.isInteger(Number(v)) ? Number(v) : NaN; };
        item.notice = num("notice", 24); item.renew = num("renew", 36);
        if (end && !/^\d{4}-\d{2}-\d{2}$/.test(end)) { this._toast("Läuft bis: Datum wählen oder leer lassen"); return; }
        if (Number.isNaN(item.notice)) { this._toast("Kündigungsfrist: 0 bis 24 Monate"); return; }
        if (Number.isNaN(item.renew)) { this._toast("Verlängerung: 0 bis 36 Monate"); return; }
        if (end && item.notice == null) { this._toast("Bitte auch die Kündigungsfrist eintragen (z. B. 3)"); return; }
        item.contract_end = end || null;
        item.cancelled = !!f.querySelector('input[name="cancelled"]')?.checked;
      }
      if (kind === "einnahme") {
        item.date = data.date || "";
        const day = String(data.day || "").trim();
        if (day && !(Number(day) >= 1 && Number(day) <= 31)) { this._toast("Fester Tag: 1 bis 31 oder leer"); return; }
        item.day = day ? Number(day) : null;
      }
      if (kind === "stand") { item.note = data.note || ""; item.dir = data.dir === "get" ? "get" : "pay"; if (/^\d{4}-\d{2}-\d{2}$/.test(data.date || "")) item.date = data.date; }
      if (kind === "posten" || kind === "einnahme") {
        item.note = data.note || "";
        item.active = !!f.querySelector('input[name="active"]')?.checked;
        item.months = [...f.querySelectorAll(".months button.on")].map((b) => Number(b.dataset.v));
      }
      if (kind === "gruppe") item.start_day = Math.max(1, Math.min(28, Number(data.start_day) || 1));
      this._open = null;
      this.shadowRoot.activeElement?.blur();
      this._force = true;
      this._send({ type: `${kind}_save`, item });
    }
  }

  async _import() {
    const text = this.shadowRoot.querySelector('[data-a="csv"]')?.value || "";
    const replace = !!this.shadowRoot.querySelector('[data-a="csvreplace"]')?.checked;
    if (!text.trim()) { this._toast("Erst eine Datei wählen oder Text einfügen"); return; }
    if (replace && !fkConfirm("Vorhandene Posten, Einnahmen und Töpfe werden ersetzt. Weiter?")) return;
    try {
      const r = await this._hass.callWS({ type: "fixkosten/import", text, replace, ...this._bk() });
      this._toast(`✅ Eingelesen: ${r.ausgaben} Fixkosten, ${r.einnahmen} Einnahmen, ${r.toepfe} Töpfe, ${r.staende} offene Stände, ${r.konten} Konten${r.uebersprungen ? `, ${r.uebersprungen} Zeilen übersprungen` : ""}`);
      this._view = "home"; this._sheet = null; this._force = true; this._render();
    } catch (err) { this._toast("⚠️ " + (err?.message || "Einlesen ging nicht (ohne Netz geht das nicht)")); }
  }

  _export(d) {
    const num = (v) => String((Number(v) || 0).toFixed(2)).replace(".", ",");
    const gday = (id) => d.groups.find((g) => g.id === id)?.start_day || "";
    const q = (x) => /[;"\n]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : String(x ?? "");
    const day = (ms) => ms ? new Date(ms).toLocaleDateString(fkLoc(), { day: "2-digit", month: "2-digit", year: "numeric" }) : ""; // 📅 TT.MM.JJJJ
    const upd = day(d.summary?.balance_updated);
    const lines = ["Typ;Name;Betrag;Gruppe/Datum;Zahlart;Notiz",
      ["kontostand", "Konto", num(d.summary?.balance), upd, "", ""].map(q).join(";"), // 🏦 Kontostand mit Datum (für Tabellen & Sicherung)
      ...d.posten.map((p) => ["ausgabe", p.name, num(p.amount), gday(p.group), (PAY[p.pay] || PAY.keine)[1], p.note || ""].map(q).join(";")),
      ...d.einnahmen.map((e) => ["einnahme", e.name, num(e.amount), e.date || "", (PAY[e.pay] || PAY.keine)[1], e.note || ""].map(q).join(";")),
      ...d.toepfe.map((t) => ["topf", t.name, num(t.amount), day(t.updated), "", ""].map(q).join(";")),
      ...d.staende.map((x) => [x.dir === "get" ? "forderung" : "stand", x.name, num(x.amount), day(x.updated), "", x.note || ""].map(q).join(";")),
      ...d.konten.map((k) => ["iban", k.name, k.iban, "", "", k.note || ""].map(q).join(";"))];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + lines.join("\n")], { type: "text/csv" }));
    a.download = `fixkosten-${d.month}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
}

// ↩️ Zurück-Taste am Handy (wie bei der Einkaufsliste): Solange in der Karte eine Unterseite offen ist, liegt ein „Merkzettel“ im Verlauf.
// Zurück nimmt ihn weg und geht genau einen Schritt zurück (PIN → Einstellungen → Übersicht) – die Seite selbst bleibt stehen.
(function fkBackGuard() {
  if (window.__fkBackGuard) return;
  window.__fkBackGuard = true;
  let timer = null, ignorePop = false;
  const live = () => [...FK_CARDS].filter((c) => c.isConnected);
  const isOpen = () => live().some((c) => !c.fixkostenIsRoot());
  const push = (state) => {
    const prev = history.scrollRestoration;
    try { history.scrollRestoration = "manual"; } catch (_) { /* egal */ }
    history.pushState(state, "");
    try { history.scrollRestoration = prev || "auto"; } catch (_) { /* egal */ }
  };
  const sync = () => {
    timer = null;
    const open = isOpen(), st = history.state;
    if (open && !st?.fkCardGuard) push({ ...(st || {}), fkCardGuard: 1 });
    else if (!open && st?.fkCardGuard) { ignorePop = true; history.back(); }
  };
  window.addEventListener("popstate", () => {
    if (ignorePop) { ignorePop = false; return; }
    if (history.state?.fkCardGuard) return;
    const c = live().find((x) => !x.fixkostenIsRoot());
    if (c?.fixkostenBack()) setTimeout(sync, 60);
  });
  window.addEventListener("fixkosten-nav", () => { if (!timer) timer = setTimeout(sync, 80); });
})();

if (!customElements.get("fixkosten-card")) customElements.define("fixkosten-card", FixkostenCard);
FixkostenCard.mascotDeco = fkMascotDeco; // 🧪 für Tests: welches Kostüm an welchem Tag
FixkostenCard.plan = fkPlan; // 🧪 für Tests: Nächste 30 Tage
FixkostenCard.suggest = fkSuggest; // 🧪 für Tests: Vorschläge bei „Wofür?“
FixkostenCard.sortDay = fkSortDay; // 🧪 für Tests: Nach Tag sortieren
FixkostenCard.verCmp = (a, b) => fkVerCmp(b, a); // 🧪 für Tests: so sortiert „Was ist neu“ (absteigend)
FixkostenCard.i18n = { fkBlockKey, fkNorm, fkT, skip: FK_SKIP, attrs: FK_ATTRS }; // 🧪 für Tests: Übersetzung

// ✏️ Karten-Editor: Titel, welches Buch, Beträge erst nach Antippen zeigen
class FixkostenCardEditor extends HTMLElement {
  setConfig(config) { this._config = { ...config }; this._draw(); }
  set hass(hass) {
    const first = !this._hass; this._hass = hass;
    if (first) hass.callWS({ type: "fixkosten/books" }).then((r) => { this._books = r.books || []; this._draw(); }, () => { this._books = []; this._draw(); });
  }
  _set(key, value) {
    const c = { ...this._config };
    if (value === "" || value === false || value == null) delete c[key]; else c[key] = value;
    this._config = c;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: c }, bubbles: true, composed: true }));
  }
  _draw() {
    if (!this._config) return;
    const c = this._config, books = this._books || [];
    const esc2 = (x) => String(x ?? "").replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
    const opts = books.map((b) => `<option value="${b.primary ? "" : esc2(b.title)}" ${(b.primary ? !c.buch : String(c.buch || "").toLowerCase() === b.title.toLowerCase()) ? "selected" : ""}>${esc2(b.title)}${b.primary ? " (erstes Buch)" : ""}</option>`).join("");
    this.innerHTML = `<div style="display:grid;gap:12px;padding:4px 0">
      <label style="display:grid;gap:4px">Titel<input data-k="title" value="${esc2(c.title || "")}" style="padding:8px;border-radius:8px;border:1px solid var(--divider-color,#ccc);background:none;color:inherit;font:inherit"></label>
      <label style="display:grid;gap:4px">📚 Welches Buch?<select data-k="buch" style="padding:8px;border-radius:8px;border:1px solid var(--divider-color,#ccc);background:var(--card-background-color,#fff);color:inherit;font:inherit">${opts || `<option value="">Fixkosten</option>`}</select>
        <small style="opacity:.7">Weitere Bücher: Einstellungen → Geräte &amp; Dienste → Fixkosten → Eintrag hinzufügen. Mit „Sichtbarkeit“ der Karte siehst du nur dein eigenes Buch.</small></label>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-k="privat" ${c.privat ? "checked" : ""}> 🙈 Beträge erst nach Antippen zeigen</label>
      <label style="display:grid;gap:4px">🌍 Sprache / Language<select data-k="language" style="padding:8px;border-radius:8px;border:1px solid var(--divider-color,#ccc);background:var(--card-background-color,#fff);color:inherit;font:inherit">${[["", "Automatisch (wie Home Assistant)"], ["de", "Deutsch"], ["en", "English"]].map(([v, t]) => `<option value="${v}" ${(c.language || "") === v ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>`;
    this.querySelector('[data-k="title"]').addEventListener("change", (e) => this._set("title", e.target.value));
    this.querySelector('[data-k="buch"]').addEventListener("change", (e) => this._set("buch", e.target.value));
    this.querySelector('[data-k="privat"]').addEventListener("change", (e) => this._set("privat", e.target.checked));
    this.querySelector('[data-k="language"]').addEventListener("change", (e) => this._set("language", e.target.value));
  }
}
if (!customElements.get("fixkosten-card-editor")) customElements.define("fixkosten-card-editor", FixkostenCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "fixkosten-card")) {
  window.customCards.push({ type: "fixkosten-card", name: "Fixkosten", description: "Monatliche Fixkosten, Ausgaben und was noch verfügbar ist.", preview: false });
}
console.info(`%c 💶 FIXKOSTEN %c v${FK_VERSION} `, "background:#43a047;color:#fff;border-radius:3px 0 0 3px", "background:#333;color:#fff;border-radius:0 3px 3px 0");
