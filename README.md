<img src="docs/icon.png" width="96" align="right" alt="Icon">

# 💶 Fixkosten für Home Assistant

🇬🇧 **English?** → [README in English](README.en.md)

**Wie viel Geld ist diesen Monat wirklich noch übrig?** Genau das zeigt dir die Karte: groß, auf einen Blick, im Dashboard, in der Seitenleiste und als eigene Handy-App, die auch ohne Netz geht.

Ein Klick öffnet es direkt in deinem Home Assistant: [![In HACS öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=misterm2310&repository=fixkosten-card&category=integration) [![Integration hinzufügen](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=fixkosten) [![Downloads](https://img.shields.io/github/downloads/misterm2310/fixkosten-card/total?label=Downloads)](https://github.com/misterm2310/fixkosten-card/releases)

![Vorschau – Fixkosten (nur ausgedachte Beispielzahlen)](docs/screenshot.png)

> 🔒 **Deine Zahlen bleiben bei dir.** Alles liegt nur in deinem Home Assistant. Keine Cloud, kein fremder Server. In diesem Repo stehen nur ausgedachte Beispielzahlen.

---

## ✨ Was kann das Ding?

- 💰 **Verfügbar** = Kontostand − offene Fixkosten − Ausgaben, die noch nicht abgebucht sind.
- 📋 **Fixkosten in Gruppen** wie „ab dem 1.“ und „ab dem 15.“ – zum Aufklappen, abhaken, wenn abgebucht. Preis nur diesen Monat anders? Betrag antippen.
- 💳 **Ausgaben** per Schnellknopf („Bäckerei 5,75“) – sofort abgezogen. 🎯 Auf Wunsch mit **Monats-Budget** je Knopf („noch 9 €“).
- 📈 **Preis-Erhöhungs-Melder:** Wird ein Posten teurer, steht „📈 +2,00 € seit …“ dran. 📎 **Beleg als Foto oder PDF** (Vertrag, Rechnung) direkt am Posten.
- 🧮 **Taschenrechner** oben in der Karte, Ergebnis direkt als Zahlung oder Kontostand. 💡 Knopf, damit der Bildschirm anbleibt.
- 🐷 **Töpfe**, 🧾 **offene Stände**, 🏦 **IBAN-Liste** zum Kopieren, 💵 **Einnahmen** als Info.
- 📱 **Offline-App** mit Fingerabdruck-Sperre und 🔒 **PIN-Sperre** für Einstellungen.
- ⠿ **Alles verschiebbar** (auch in eine andere Gruppe), ↩️ **Rückgängig** nach dem Löschen.
- 📊 **Rückblick** über bis zu 3 Jahre, 📥 **CSV** einlesen und sichern, 📜 **Verlauf** (wer hat wann was geändert).
- 👁️ **Ansicht** wie bei der Einkaufsliste: Abschnitte ausblenden, Beschriftungen, ruhiger Modus – und ein 🐷 **Sparschwein** als Maskottchen, das sich je nach Jahreszeit verkleidet.
- 🌍 **Deutsch oder Englisch** (automatisch wie Home Assistant) und 💱 **Währung wählbar** (Euro, Franken, Dollar, Pfund …).

<details><summary>📋 Alle Funktionen im Detail</summary>

| | |
| --- | --- |
| 💰 **Verfügbar** | Kontostand − offene Fixkosten − Ausgaben, die noch nicht abgebucht sind = was du wirklich ausgeben kannst. Grün im Plus, rot im Minus |
| 📋 **Fixkosten** | In Gruppen wie „ab dem 1.“ und „ab dem 15.“, standardmäßig zugeklappt (Summe und „2 / 4“ stehen im Kopf). Freiwillig ein **fester Tag** (z. B. am 5.) – er steht am Posten. ⚠️ **Abbuchung fehlt?** Ist der Posten 5 Tage nach seinem Tag noch nicht abgehakt, bekommt er einen **roten Rahmen** und oben steht ein rot umrandeter Hinweis (antippen klappt die Gruppe auf) – vergessen zu haken oder hat die Bank nicht abgebucht? Schalter: ⚙️ → Rechnen & Warnung → „Nach 5 Tagen noch offen? Warnen“. Posten nur in bestimmten Monaten (z. B. Kfz-Steuer im März; nicht bezahlt = steht im nächsten Monat als **„⚠️ überfällig seit …“** weiter da) oder **pausiert** (steht grau und abgehakt drin, zählt nicht mit). Nur **diesen Monat** nicht? Betrag antippen → ⏭️ „Diesen Monat aussetzen“ |
| ⠿ **Verschieben** | Gruppen, Posten, Töpfe, Einnahmen und Konten am Griff ⠿ ziehen. Posten auch in eine andere Gruppe. Am oberen/unteren Rand scrollt die Seite von selbst mit (je näher am Rand, desto schneller) |
| 📂 **Bearbeiten** | Alle Abschnitte zum Zuklappen (beim Öffnen zu, ＋ Neu klappt auf). Die **Gruppen** stehen bei den Fixkosten (＋ Gruppe). **↩️ Haken zurücksetzen** je bei Fixkosten und bei Einnahmen (bei Fixkosten gehen auch Sonderpreise und „Aussetzen“ weg, wie am Monatsanfang; danach meldet bis Monatsende kein Posten mit Tag bis heute mehr „Abbuchung fehlt?“). **🗓️ Ab dem 20.** heißt der Fixkosten-Knopf **„Neuen Monat starten“**: z. B. am Gehaltstag drücken, dann läuft schon der nächste Monat (Posten nur für diesen Monat zählen sofort mit, der alte kommt in die Statistik; mit Rückfrage, einmal pro Monat, Einnahmen-Haken bleiben) |
| ↩️ **Rückgängig** | Nach Löschen, „beglichen“ oder „abgebucht“ steht 8 Sekunden lang „Rückgängig“ unten in der Karte |
| 💳 **Ausgaben** | Schnellknopf antippen, Betrag rein, fertig. Taucht es auf dem Konto auf: grüner Haken ✓. Eintrag antippen = ändern. ⚠️ Steht eine Ausgabe seit **5 Tagen** bei „noch nicht abgebucht“, bekommt sie einen **roten Rahmen** („seit X Tagen offen“) und steht oben im Hinweis (gleicher Schalter). Lange drücken auf einen Symbol-Knopf zeigt, was er macht |
| 💡 **Vorschläge beim Tippen** | Ab 2 Buchstaben in „Wofür?“ stehen darunter bis zu 5 runde Knöpfe mit Namen, die du schon benutzt hast (wie bei der Einkaufsliste): auch mitten im Wort („Mc“ → „PayPal - McDonalds“), getippter Teil fett, häufigste vorne, gestrichelt = ungefähr getroffen. Antippen = Name rein, Cursor springt ins Betragsfeld. Lernt von selbst aus deinen Ausgaben |
| 🧮 **Taschenrechner** | + − × ÷ %, Taste **V** setzt „Verfügbar“ ein. Ergebnis als Ausgabe, Kontostand oder kopieren. Am PC auch per Tastatur (Ziffern, + − * /, Enter, ⌫, Esc). Rechnet selbst, ohne `eval` |
| 💡 **Bildschirm an** | Glühbirne oben zwischen 👁️ und 🔒: einmal antippen, dann geht das Handy nicht aus (z. B. beim Abarbeiten der Rechnungen). Noch mal antippen = wieder normal. In der HA-App hilft nur deren Einstellung „Keep screen On“ |
| 💵 **Einnahmen** | Nur zur Info (Lohn, Nebenjob …), mit **festem Tag** (z. B. 27 = kommt am 27.) und Kreis zum Abhaken, sobald sie auf dem Konto sind. Zeigt, was nach den Fixkosten übrig bleibt |
| 🐷 **Töpfe** | Was wo liegt: Sparkonto, Bargeld zu Hause, PayPal … plus „Komplett“ = Verfügbar + alle Töpfe. ➖ Rausnehmen und ➕ Zurücklegen, Geliehenes steht in Orange dabei (im geöffneten Topf antippen = nicht mehr zurücklegen). 🔀 **Umbuchen** von Topf zu Topf (Konto und „Verfügbar“ bleiben gleich) oder aufs **🏦 Konto** (Kontostand und „Verfügbar“ steigen, endgültig). ✏️ Auf die **Zahl** eines Topfs tippen = neuen Stand direkt in der Zeile eintippen. |
| 🧾 **Offene Stände** | Was du noch begleichen musst (rot) oder bekommst (grün). Direkt in der Übersicht eintragen wie die Ausgaben (aufklappen, „Ich muss zahlen“ oder „Ich bekomme“ wählen, Name, Betrag, ＋). Zum Zuklappen (dann ist auch die Eingabe weg), beide Summen in der Überschrift, neuestes Datum oben, Antippen = Bearbeiten klappt darunter auf (auch das Datum ist änderbar), grüner Haken = erledigt. Auf Wunsch bei „Verfügbar“ mitrechnen |
| 🏦 **Meine Konten** | IBAN-Liste zum schnellen Kopieren (📋) |
| 👁️ **Verstecken** | Ein Tipp verschwimmt alle Beträge, z. B. wenn jemand mitschaut |
| 🙈 **Verschleiert** | Die Summen von Einnahmen und Töpfen (in der Überschrift) und „Komplett“ sind verschwommen, die einzelnen Einträge nicht. Am PC Maus drüber, am Handy auf den Betrag drücken = 4 Sekunden sichtbar. Abschaltbar in ⚙️ → Ansicht |
| 🔒 **PIN-Sperre** | ⚙️ und „Bearbeiten“ nur mit PIN. Abhaken und Zahlungen gehen ohne. Auf Wunsch die **ganze Karte** sperren (⚙️ → Schutz): dann sieht man ohne PIN gar nichts |
| 📊 **Rückblick** | Jeder Monat wird am Monatsende automatisch gemerkt (⚙️ → Daten → Rückblick). Der Reiter 📊 Statistik sieht aus wie die Statistik der Einkaufsliste: oben drei runde Reiter **Konto** (Kurve, Nächste 30 Tage), **Monate** (Schnitt, Vergleich, Jahr bisher, Fixkosten-Anteil, Monat für Monat) und **Ausgaben** (Wofür ging das Geld? als Balken-Rangliste, Teurer geworden). Jeder Kasten ist erst mal **zugeklappt** – Überschrift antippen = auf, nochmal = zu |
| 📈 **Konto im Monat** | Ganz oben im Reiter 📊 Statistik: der Kontostand Tag für Tag – durchgezogen = so war's (die Karte merkt sich jeden Tag den Kontostand), gestrichelt = was noch kommt (offene Ausgaben heute, offene Fixkosten an ihrem Tag), Punkt = engster Tag. Endet bei „Verfügbar“ |
| 📅 **Nächste 30 Tage** | Im Reiter 📊 Statistik unter der Kurve: Liste, was in den nächsten 30 Tagen abgeht (Datum · Posten · Betrag), auch schon aus dem nächsten Monat (gespeicherter Preis, „Nur in diesen Monaten“ und „Raten bis“ zählen). Unten die Summe und ungefähr der Kontostand danach. Einnahmen stehen grün dazwischen, wenn sie einen festen Tag haben (oder ihr Datum einen Tag hat, z. B. „am 1.“). Ein Haken, der mehr als 10 Tage vor dem Tag gesetzt wurde, gehört zur Zahlung davor – die nächste steht trotzdem drin. Letzte Kündigungstage stehen mit ⏰ drin |
| ⏰ **Kündigungs-Wecker** | Beim Posten „Vertrag läuft bis“, „Kündigungsfrist“ (Monate) und „Verlängert sich um“ (Standard 12 Monate) eintragen. Am Posten steht „📄 kündbar bis …“, 30 Tage vor dem letzten Kündigungstag oben und am Posten **„⏰ kündigen bis …“**. Verpasst = der Vertrag verlängert sich, der Wecker fängt von vorne an. **„schon gekündigt“** anhaken = kein Wecker, nach dem Laufzeit-Ende zählt der Posten nicht mehr. Sensor `sensor.fixkosten_bald_kuendigen` für eigene Meldungen |
| 📈 **Preis-Verlauf** | Änderst du unter „Bearbeiten“ den Betrag eines Postens, merkt sich die Karte den alten Preis (die letzten 12 Änderungen). 12 Monate lang steht am Posten **„📈 +2,00 € seit …“** (billiger: grün 📉), im Formular der ganze Verlauf. Im Reiter 📊 Statistik zeigt **„Teurer geworden“** alle Änderungen und „so viel zahlst du jetzt mehr als vor einem Jahr“ (im Monat und im Jahr). „Nur diesen Monat“ zählt nicht |
| 🎯 **Budget je Schnellknopf** | ⚙️ → Schnellknöpfe → Knopf antippen → **„Budget im Monat“**. Der Knopf zeigt dann „noch 9 €“ und unten einen dünnen Balken: grün, ab 80 % orange, drüber rot („3 € drüber“). Gezählt werden alle Ausgaben mit genau diesem Namen im laufenden Monat. Beim Drüberrutschen kommt einmal ein kurzer Hinweis. **Ohne Budget** steht klein, was du diesen Monat schon ausgegeben hast, z. B. „31,00 € diesen Monat“ (bei 0 € nichts). Passt der kleine Text nicht in den Knopf, läuft er als Lauftext durch – der Knopf wird dadurch nie breiter |
| 📎 **Beleg (Foto oder PDF)** | Unter „Bearbeiten“ einen Posten öffnen → **„Foto oder PDF anhängen“** (Vertrag, Rechnung …), später „Ansehen“, „Ersetzen“ oder „Entfernen“. Fotos werden vorher verkleinert (lange Seite 1.600 px), PDFs kommen unverändert rein (**bis 2,9 MB** – mehr passt nicht durch eine Home-Assistant-Nachricht). Alles liegt nur in deinem Home Assistant im Ordner `/config/fixkosten_belege/` (also auch in der Sicherung) und ist über **keine offene Adresse** erreichbar, nur über die angemeldete Verbindung. In der Übersicht steht „📎 Beleg“ (Foto) bzw. „📄 Beleg“ (PDF) am Posten – antippen = ansehen. PDFs zeigt die Karte am PC direkt an, am Handy öffnet „PDF öffnen“ den PDF-Betrachter vom Handy. Geht nur mit Netz. Posten löschen = Beleg weg |
| 🩺 **Gesundheit** | „Alles ok?“ findet Posten ohne Gruppe, alten Kontostand, vergessene Ausgaben …, dazu Fehler-Protokoll und Ressourcen |
| 📱 **Offline-App** | Eigene Handy-App mit Anmeldung, Fingerabdruck/Face-ID-Sperre und Postausgang |
| 📜 **Verlauf** | Wer hat wann was geändert: abgehakt, Kontostand, Ausgaben, Töpfe, Bearbeiten … Die letzten 300 Einträge, ausschaltbar, Admins können ihn leeren (⚙️ → Daten → Verlauf) |
| 👁️ **Ansicht** | Abschnitte für alle ausblenden (Nächste Abbuchung, Ausgaben, Fixkosten, Einnahmen, Offene Stände, Töpfe, Meine Konten, 📅 Nächste 30 Tage), **Beschriftungen** unter den Symbol-Knöpfen, **Ruhiger Modus** (nur dieses Gerät) und in der Offline-App **Hell / Dunkel** |
| 🐷 **Maskottchen** | Ein Sparschwein oben links (Standard aus): freut sich im Plus, guckt skeptisch knapp über der Warngrenze, erschrickt im Minus und hüpft, wenn alle Fixkosten abgehakt sind. Morgens gähnt es, ab 21 Uhr schläft es. Kostüme je nach Datum: Blume (Frühling), Sonnenbrille (Sommer), Blatt (Herbst), Schal (Winter), Hasenohren (Ostern), Kürbis (Halloween), Mütze (Advent), Partyhut (Silvester) |
| 💱 **Währung** | ⚙️ → Rechnen & Warnung: Euro, Schweizer Franken, US-Dollar, Pfund, Złoty, Kronen, Forint. Ändert nur Zeichen und Schreibweise (CHF 1’234.50), es wird nichts umgerechnet. Die Sensoren nehmen die Währung mit |
| 🌍 **Sprache** | Deutsch oder Englisch – automatisch wie Home Assistant, oder fest mit `language:` in der Karte. Deine eigenen Namen werden nie übersetzt |
| 📖 **Anleitung** | Steckt direkt in der Karte (unten „📖 Anleitung“) |

</details>

---

## 📦 Installation

> 💡 **Ab Home Assistant 2026.11** ist HACS in Home Assistant eingebaut und heißt **Einstellungen → Marketplace**. Die Schritte sind dieselben, nur der Weg dahin ist neu.

1. **HACS** öffnen, oben rechts **⋮ → Benutzerdefinierte Repositories**, `https://github.com/misterm2310/fixkosten-card` eintragen, Typ **Integration**, **Hinzufügen**.
2. Nach **Fixkosten** suchen, **Herunterladen**, danach **Home Assistant neu starten**.
3. **Einstellungen → Geräte & Dienste → Integration hinzufügen → Fixkosten** → Absenden, fertig. 🎉 (Hier kannst du auch gleich „In der Seitenleiste anzeigen“ anhaken.)
4. Dashboard → **Bearbeiten → Karte hinzufügen → Fixkosten**.

```yaml
type: custom:fixkosten-card
```

> 🙌 Eine Ressource musst du **nicht** von Hand eintragen, das macht die Integration selbst.
> Sieht die Karte nach einem Update komisch aus? In der App einmal nach unten ziehen oder im Browser Strg+F5.

<details><summary>Ohne HACS (von Hand)</summary>

Den Ordner `custom_components/fixkosten` nach `/config/custom_components/fixkosten` kopieren und Home Assistant neu starten. Dann weiter mit Schritt 3.
</details>

---

## 👆 So wird's benutzt

<details><summary>Kontostand, abhaken, Ausgaben, Rechner und Bearbeiten – <i>aufklappen</i></summary>

1. **Kontostand eintragen:** Kachel „Konto“ antippen, Stand aus der Bank-App eingeben.
2. **Abhaken:** Gruppe aufklappen (Tipp auf die Überschrift). Ist ein Posten abgebucht, den Kreis antippen ✅. Am Monatsanfang gehen die Haken von selbst wieder auf (Schalter in ⚙️).
   **Preis nur diesen Monat anders?** Hinten auf den Betrag tippen – nächsten Monat gilt wieder der gespeicherte Preis.
   **Wird diesen Monat gar nicht abgebucht?** Gleiche Stelle → **„Diesen Monat aussetzen“** ⏭️. Zählt dann nicht mit, keine Warnung, nächsten Monat ist er wieder da.
3. **Etwas bezahlt (Karte, PayPal, bar …)?** Schnellknopf (z. B. „Bäckerei“), Betrag, **＋**. Sofort abgezogen. Später den grünen Haken ✓ tippen.
4. **Rechnen:** Oben auf 🧮. Ergebnis per Tipp als Ausgabe, Kontostand oder kopieren.
5. **Anlegen und ändern:** Reiter **„Bearbeiten“** → ＋ Neu oder Eintrag antippen. Reihenfolge am Griff ⠿ vorne. Ausgabe antippen = Name und Betrag ändern.
6. **Versehentlich gelöscht?** Unten auf **„↩️ Rückgängig“** tippen.

Alles Weitere steht in der Karte unter **📖 Anleitung** – einfach aufklappen.

</details>

---

## 📱 Offline-App

<details><summary>Die Karte als App aufs Handy – mit Fingerabdruck, geht auch ohne Netz – <i>aufklappen</i></summary>

1. Am Handy im Browser öffnen: `https://DEINE-HA-ADRESSE/fixkosten/app/`
2. Mit deinem Home-Assistant-Benutzer anmelden (2-Faktor geht auch)
3. Im Browser-Menü **„Zum Startbildschirm“** – schon gibt es ein eigenes App-Symbol
4. Unten **„👆 Fingerabdruck-Sperre einschalten“** (der Knopf erscheint nur, wenn dein Handy Fingerabdruck oder Face ID kann). Nach 1 Minute im Hintergrund fragt die App wieder

**Ohne Netz?** Die App zeigt den zuletzt bekannten Stand. Was du einträgst oder abhakst, wartet im **Postausgang** (oben „⏳ wartet“) und wird von selbst nachgeschickt, sobald Home Assistant wieder erreichbar ist – dann meldet die Karte kurz „✅ Wieder online – N Änderungen nachgeschickt“. **Auf Android (Chrome) sogar im Hintergrund:** Machst du die App mit vollem Postausgang zu, schickt das Handy ihn los, sobald das Netz zurück ist – wie bei der Einkaufsliste. Beim nächsten Öffnen steht dann „✅ … im Hintergrund nachgeschickt“. iPhones können das nicht, dort geht es beim nächsten Öffnen los. Nichts zählt doppelt.

**Ehrlich gesagt:** Die Fingerabdruck-Sperre ist eine Sperre vor der Anzeige, kein Tresor. **Abmelden** löscht nur die Kopie im Handy, deine Daten in Home Assistant bleiben erhalten.

Hinter einem Reverse Proxy werden nur `/fixkosten/*`, `/auth/*` und `/api/*` gebraucht. Fingerabdruck geht nur über **https**.

</details>

---

## ⚙️ Die Einstellungen

<details><summary>Zahnrad in der Karte, Seitenleiste, PIN-Sperre und PIN zurücksetzen – <i>aufklappen</i></summary>

**In der Karte (⚙️)** – wie bei der Einkaufsliste: Kästen nach Zweck zum Aufklappen, jede Zeile öffnet eine eigene Seite in der Karte (← zurück). Die PIN tippst du auf einem Zahlenfeld wie am Handy:
- 🧮 **Rechnen & Warnung:** Haken am Monatsanfang automatisch zurücksetzen (Standard an; von Hand zurücksetzen unter „Bearbeiten“ bei Fixkosten bzw. Einnahmen), offene Stände von „Verfügbar“ abziehen (Standard aus), ⏰ Kündigungs-Wecker an/aus, Einnahmen in „Nächste 30 Tage“ an/aus, Warnung an/aus und Warngrenze, 💱 Währung
- ⚡ **Schnellknöpfe** für Ausgaben – wie die Kategorien der Einkaufsliste: Liste mit Farbe und Symbol, ⠿ ziehen = Reihenfolge, ＋ Neu, antippen = Name, Farbe, Symbol und 🎯 Budget im Monat ändern, 🗑️ löschen mit Rückgängig
- 💾 **Daten:** Import & Sicherung (CSV einlesen und sichern, nur Admins), 📜 Verlauf (an/aus, leeren), 📊 Rückblick, 💣 Werkseinstellungen (nur Admins, zwei Sicherheitsfragen, nur die PIN bleibt)
- 🩺 **Gesundheit:** Alles ok?, Fehler-Protokoll, Ressourcen
- 👁️ **Ansicht:** Ansicht für alle (Abschnitte ein-/ausblenden, Einnahmen/Töpfe/Komplett verschleiern), Beschriftungen, Maskottchen (alle drei gelten für alle Geräte), Ruhiger Modus (nur dieses Gerät), in der Offline-App Hell / Dunkel
- 📱 **Offline-App:** Anleitung und deine eigene App-Adresse mit „Kopieren“
- 🔒 **Schutz** (4–8 Ziffern): Dann fragen ⚙️ und „Bearbeiten“ nach der PIN – mit dem Schalter „Ganze Karte sperren“ sogar die ganze Karte (in der Offline-App mit Fingerabdruck reicht der Fingerabdruck). Das 🔓 oben sperrt sofort wieder, sonst nach 10 Minuten Ruhe. 5× falsch = 1 Minute Pause. Entsperren klappt auch offline.
- 🛡️ Datenschutz, 🆕 Was ist neu und 💙 Credits

**In Home Assistant** (Einstellungen → Geräte & Dienste → Fixkosten → **Konfigurieren**):
- **In der Seitenleiste anzeigen** – Fixkosten als eigener Eintrag links, ganz ohne Dashboard.
- **PIN zurücksetzen** – PIN vergessen? Haken setzen, speichern, PIN ist weg. Das geht nur als Admin.

<details><summary><b>🔐 Ehrlich zur Sicherheit</b></summary>

Die PIN liegt nur als Prüfsumme in Home Assistant und wird dort geprüft. Ohne Netz prüft die Karte selbst mit einem stark verwürfelten Offline-Schlüssel (nie die PIN selbst) – dafür die PIN nach dem Einschalten einmal mit Netz eintippen. Sie schützt die Anzeige von ⚙️ und „Bearbeiten“ vor neugierigen Fingern am Wand-Tablet. Wer Admin in Home Assistant ist, kommt trotzdem an alles – das ist so gewollt.

</details>

<details><summary><b>📥 CSV-Datei</b></summary>

Spalten (Semikolon): `Typ;Name;Betrag;Gruppe/Datum;Zahlart;Notiz`

| Typ | Bedeutung | Spalte 4 |
| --- | --- | --- |
| `ausgabe` | Fixkosten-Posten | Gruppe: `1`, `15` (oder Name). Neue Starttage legen eine Gruppe an |
| `einnahme` | Einnahme (nur Info) | Datum als Text |
| `topf` | Stand eines Topfs | Datum der letzten Änderung (`TT.MM.JJJJ`, optional) |
| `stand` | offener Stand – ich muss zahlen | Datum (optional) |
| `forderung` | offener Stand – ich bekomme | Datum (optional) |
| `iban` | Konto-Info, IBAN steht in Spalte 3 | – |
| `kontostand` | Kontostand (darf negativ sein) | Datum (optional) |

Zahlart-Kürzel: `ü` Überweisung · `d` Dauerauftrag · `l` Lastschrift · `p` PayPal · `a` Amex · `g` Google · `b` Bar · `-` keine.
Beträge gehen deutsch (`1.234,56 €`) oder mit Punkt. Minus wird ignoriert (außer beim Kontostand). Beispiel: [beispiel-fixkosten.csv](beispiel-fixkosten.csv)

Einlesen: in der Karte unter ⚙️ (nur Admins) oder per Aktion `fixkosten.csv_import` mit `datei: fixkosten.csv` (im config-Ordner).

</details>

<details><summary><b>🗓️ Monatswechsel</b></summary>

Am 1. eines Monats um 00:00 merkt sich die Integration den alten Monat für den Rückblick. Ist der Schalter **„Haken am Monatsanfang automatisch zurücksetzen“** (⚙️, Standard an) eingeschaltet, sind danach alle Haken wieder offen. Ist er aus, bleiben die Haken stehen, bis du sie selbst zurücksetzt. Hast du den Monat schon vorher mit **🗓️ „Neuen Monat starten“** begonnen, passiert um Mitternacht am 1. nichts mehr doppelt. Posten können auf bestimmte Monate beschränkt werden (z. B. Kfz-Steuer nur im März) oder pausiert werden.

**Kfz-Steuer im März nicht abgehakt?** Dann bleibt sie im April als **„⚠️ überfällig seit März“** stehen und zählt weiter mit – in der Statistik aber nur in dem Monat, in dem du sie bezahlst. Ist der Posten im April selbst wieder dran, stehen beide Beträge zusammen da („davon … von früher“), und ein Haken gilt für beide. Auch eine offene **letzte Rate** bleibt so stehen, bis sie bezahlt ist. Hakst du die Kfz-Steuer ab, bleibt sie bis zum nächsten Monatswechsel abgehakt sichtbar (Haken antippen = wieder offen). Danach ist sie weg, bis sie wieder dran ist.

</details>

</details>

---

## 🎛️ Karten-Optionen

<details><summary>Was du im YAML der Karte einstellen kannst – <i>aufklappen</i></summary>

```yaml
type: custom:fixkosten-card
title: Fixkosten   # optional
buch: Partnerin    # optional: welches Buch (leer = erstes Buch), auch im Karten-Editor wählbar
privat: true       # optional: Beträge erst nach Antippen von 👁️ zeigen (z. B. fürs Küchen-Tablet)
language: en       # optional: de oder en (ohne = wie Home Assistant), auch im Karten-Editor wählbar
```

</details>

---

## 🤖 Für Automationen

<details><summary>Sensoren und Aktionen – <i>aufklappen</i></summary>

| Entität | Inhalt |
| --- | --- |
| `sensor.fixkosten_verfuegbar` | Was wirklich noch da ist (Attribute: Kontostand, offene Fixkosten, Ausgaben offen, Monat) |
| `sensor.fixkosten_offene_fixkosten` | Summe der offenen Posten (Attribute: Anzahl, Namen, Gruppen, `abbuchung_fehlt` = Posten, die 5 Tage nach ihrem festen Tag noch keinen Haken haben, `ausgaben_seit_5_tagen_offen` = Ausgaben, die seit 5 Tagen nicht abgebucht sind) |
| `sensor.fixkosten_fixkosten_monat` | Alle Fixkosten dieses Monats |
| `sensor.fixkosten_einnahmen_monat` | Einnahmen (Info) |
| `sensor.fixkosten_ueberschuss` | Einnahmen − Fixkosten |
| `sensor.fixkosten_ausgaben_offen` | Noch nicht abgebuchte Ausgaben |
| `sensor.fixkosten_ausgaben_monat` | Alle Ausgaben dieses Monats |
| `sensor.fixkosten_offene_staende` | Summe der offenen Stände, die du noch zahlen musst |
| `sensor.fixkosten_offene_staende_ich_bekomme` | Summe der offenen Stände, die du noch bekommst („Ich bekomme“) |
| `sensor.fixkosten_gesamtvermoegen` | Verfügbar + alle Töpfe |
| `sensor.fixkosten_naechste_abbuchung` | Name des nächsten offenen Postens (Attribute: Betrag, Gruppe, ab Tag, fällig) |
| `sensor.fixkosten_bald_kuendigen` | ⏰ Wie viele Verträge du bald kündigen musst, sonst verlängern sie sich (Attribut `vertraege`: Name, kündigen bis, läuft bis, Tage) |
| `binary_sensor.fixkosten_warnung` | An, wenn „Verfügbar“ unter der Grenze aus ⚙️ liegt |

IBANs tauchen bewusst in keinem Sensor auf. Weitere Bücher bekommen den Namen dazwischen, z. B. sensor.fixkosten_partnerin_verfuegbar.

| Aktion | Was sie tut |
| --- | --- |
| `fixkosten.abhaken` | `name`, `erledigt` (Standard an): Posten für diesen Monat abhaken |
| `fixkosten.kontostand_setzen` | `kontostand` |
| `fixkosten.buchung_hinzufuegen` | Ausgabe: `name`, `betrag` |
| `fixkosten.topf_setzen` | `name`, `betrag` (legt den Topf an, wenn es ihn nicht gibt) |
| `fixkosten.haken_zuruecksetzen` | Alle Haken dieses Monats weg, dazu Sonderpreise und „Diesen Monat aussetzen“ |
| `fixkosten.csv_import` | `text` oder `datei`, optional `ersetzen` |
| `fixkosten.daten_abrufen` | Gibt alle Zahlen zurück (für Skripte) |

Alle Aktionen haben zusätzlich `buch` (z. B. `Partnerin`). Leer = erstes Buch.

</details>

---

## 📚 Mehrere Bücher (z. B. eins pro Person)

<details><summary>Wie bei mehreren Anlagen: jeder seine eigene Liste – <i>aufklappen</i></summary>

1. **Einstellungen → Geräte & Dienste → Fixkosten → Eintrag hinzufügen**, Namen eingeben (z. B. „Partnerin“).
2. Neue Karte anlegen, im Karten-Editor bei **„Welches Buch?“** das Buch wählen (oder `buch: Partnerin` im YAML).
3. In der Karte unter **Sichtbarkeit** nur den passenden Benutzer anhaken – dann sieht jeder nur sein Buch.

Jedes Buch hat **eigene** Fixkosten, Töpfe, Kontostand, PIN, Rückblick und Sensoren (`sensor.fixkosten_partnerin_…`). Das erste Buch bleibt genau wie bisher. Offline-App für ein anderes Buch: Adresse mit `?buch=Partnerin` öffnen (steht in dem Buch unter ⚙️ → Offline-App). Ein Buch löschen = Eintrag löschen, seine Daten gehen mit.

**Ehrlich:** Das ist Ordnung, kein Tresor – ein HA-Admin kann technisch alle Bücher sehen.

</details>

---

## ❓ Häufige Fragen

**Wo liegen die Daten?** Lokal in Home Assistant (`/config/.storage/fixkosten`). Keine Cloud. Deine HA-Backups sichern alles mit, dazu gibt's ⚙️ → „Als CSV sichern“.

**Die Karte sagt „Ist die Integration eingerichtet?“.** Dann fehlt Schritt 3 der Installation.

**Wann kommen neue Versionen?** Offizielle Versionen immer **sonntags**. An den anderen Tagen gibt es nur **Test-Versionen (Beta)**. Die siehst du in HACS, wenn du bei Fixkosten ⋮ → „Neu herunterladen“ wählst und **„Beta-Versionen anzeigen“** einschaltest. Eine Beta kann noch Ecken und Kanten haben; die Version steht oben rechts in der Karte.

**PIN vergessen?** Einstellungen → Geräte & Dienste → Fixkosten → Konfigurieren → „PIN zurücksetzen“.

**Holt die Karte meine Umsätze von der Bank?** Nein, mit Absicht. Kontostand und Zahlungen trägst du selbst ein – dafür geht nichts an fremde Server.

**⏳ Wann kommt die nächste Beta?** Ehrlich gesagt: Ich baue die Integrationen mit Hilfe von Claude (KI). Wie schnell neue Betas kommen, hängt davon ab, wie viel Claude-Kontingent (Tokens) gerade frei ist. Ist es aufgebraucht, muss ich warten, bis es wieder aufgefüllt ist – keine Tokens, keine Betas. 😅 Danke für eure Geduld und euer Verständnis! 🙏

---

## 💙 Gefällt dir die Fixkosten-Karte?

⭐ **Gefällt dir die Karte? Gib uns einen Stern:** Auf [GitHub](https://github.com/misterm2310/fixkosten-card) oben rechts auf „⭐ Star“ tippen (kostenloses GitHub-Konto nötig) – so sehe ich, wie vielen die Fixkosten-Karte gefällt, und andere finden sie leichter. Den Knopf gibt es auch unter ⚙️ → Credits.

📊 **Download-Zähler:** Das Schild „Downloads“ oben zählt, wie oft die fertige ZIP-Datei der Releases (Betas und offizielle Versionen zusammen) geladen wurde. Das zählt nur GitHub, von dir wird nichts übertragen. Unter ⚙️ → Credits steht die Zahl auch („rund N Downloads, Stand letztes Release“) – sie kommt beim Release mit in die ZIP, die Karte fragt dafür nicht bei GitHub nach.

Sie ist und bleibt **kostenlos**. Wenn du magst, kannst du mir ganz freiwillig eine kleine Spende per PayPal schicken: [paypal.me/MarcoStrickmann](https://paypal.me/MarcoStrickmann). Den Link gibt es auch unter ⚙️ → Credits. Danke! 🙏

[![PayPal](https://img.shields.io/badge/PayPal-Spenden-0070BA?logo=paypal&logoColor=white)](https://paypal.me/MarcoStrickmann)

---

## 💡 Ideen, Wünsche und Fehler

- **Idee oder Wunsch?** Schreib sie bei den [Diskussionen](https://github.com/misterm2310/fixkosten-card/discussions).
- **Etwas funktioniert nicht?** Mach ein [Issue](https://github.com/misterm2310/fixkosten-card/issues) auf. Hilfreich: deine Version (steht oben rechts in der Karte), was du getan hast und was passiert ist. **Bitte keine echten Kontodaten mitschicken!**

---

## 🧪 Für Entwickler

<details><summary>Tests – <i>aufklappen</i></summary>

```bash
pip install -r requirements_test.txt
pytest
```

Dazu gibt es einen **Oberflächen-Test** im Browser (Rechnen, Offline-Postausgang, Taschenrechner, PIN, Anleitung, Offline-App): `cd tests/ui && npm install && npx playwright install chromium && node ui.test.mjs`. Er läuft bei GitHub bei jeder Änderung automatisch mit.

</details>

Lizenz: MIT · von [Mister-M](https://github.com/misterm2310) · Symbole in der Offline-App: [Material Design Icons](https://pictogrammers.com) (Apache 2.0)
