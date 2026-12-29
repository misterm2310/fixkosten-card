<img src="docs/icon.png" width="96" align="right" alt="Icon">

# 💶 Fixed costs for Home Assistant

🇩🇪 **Deutsch?** → [README auf Deutsch](README.md) (the card speaks English when Home Assistant isn't set to German)

**How much money is really left this month?** The card shows exactly that: big and at a glance, in your dashboard, in the sidebar and as a phone app of its own that also works offline.

One click opens it right in your Home Assistant: [![Open in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=misterm2310&repository=fixkosten-card&category=integration) [![Add integration](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=fixkosten) [![Downloads](https://img.shields.io/github/downloads/misterm2310/fixkosten-card/total?label=Downloads)](https://github.com/misterm2310/fixkosten-card/releases)

![Preview – made-up example values only](docs/screenshot.png)

> 🔒 **Your numbers stay with you.** Everything is stored only in your Home Assistant. No cloud, no third-party server. This repo contains made-up example values only.

---

## ✨ What does it do?

- 💰 **Available** = balance − open fixed costs − payments not yet debited.
- 📋 **Fixed costs in groups** like "from the 1st" and "from the 15th" – collapsible, tick them off when debited. Different price just this month? Tap the amount.
- 💳 **Payments** via quick buttons ("bakery 5.75") – subtracted immediately. 🎯 Optional **monthly budget** per button ("9 € left").
- 📈 **Price-increase spotter:** if an item gets more expensive it shows "📈 +2.00 € since …". 📎 **Receipt as photo or PDF** (contract, invoice) right on the item.
- 🧮 **Calculator** at the top of the card, result straight into a payment or the balance. 💡 Button to keep the screen on.
- 🐷 **Pots**, 🧾 **open balances**, 🏦 **IBAN list** to copy, 💵 **income** as info.
- 📱 **Offline app** with fingerprint lock and 🔒 **PIN lock** for the settings.
- ⠿ **Everything can be reordered** (items also into another group), ↩️ **undo** after deleting.
- 📊 **Monthly review** for up to 3 years, 📥 **CSV** import and export, 📜 **history log** (who changed what and when).
- 👁️ **View** settings like the shopping list: hide sections, labels, calm mode – plus a 🐷 **piggy bank mascot** that dresses up for the season.
- 🌍 **English or German** (automatic like Home Assistant) and 💱 **selectable currency** (euro, franc, dollar, pound …).

<details><summary>📋 All features in detail</summary>

| | |
| --- | --- |
| 💰 **Available** | Balance − open fixed costs − payments not yet debited = what you can really spend. Green when positive, red when negative |
| 📋 **Fixed costs** | In groups like "from the 1st" and "from the 15th", collapsed by default (total and "2 / 4" are shown in the header). Optionally a **fixed day** (e.g. on the 5th) – shown on the item. ⚠️ **Debit missing?** If an item is still not ticked 5 days after its day, it gets a **red frame** and a red-framed hint appears at the top (tap it to open the group) – forgot to tick it, or did the bank not debit it? Switch: ⚙️ → Calculation & warning → "Still open after 5 days? Warn". Items only in certain months (e.g. car tax in March; not paid = it stays in the next month as **"⚠️ overdue since …"**) or **paused** (shown greyed out and ticked, not counted). Not **this month** only? Tap the amount → ⏭️ "Skip this month" |
| ⠿ **Reorder** | Drag groups, items, pots, income and accounts by the handle ⠿. Items also into another group. At the top/bottom edge the page scrolls by itself (the closer to the edge, the faster) |
| 📂 **Edit** | All sections collapsible (closed when opened, ＋ New opens them). The **groups** are under fixed costs (＋ Group). **↩️ Reset ticks** for fixed costs and for income (for fixed costs, special prices and "skip" go away too, like at the start of a month; afterwards no item with a day up to today reports "debit missing?" until the end of the month). **🗓️ From the 20th** the fixed-costs button is called **"Start new month"**: press it e.g. on payday and the next month is already running (items only for that month count right away, the old one goes to the statistics; with a confirmation, once a month, income ticks stay) |
| ↩️ **Undo** | After deleting, "settled" or "debited", "Undo" is shown at the bottom of the card for 8 seconds |
| 💳 **Payments** | Tap a quick button, enter the amount, done. Once it shows up on the account: green tick ✓. Tap an entry = change it. ⚠️ If a payment has been "not yet debited" for **5 days**, it gets a **red frame** ("open for X days") and is listed in the hint at the top (same switch). Long-press an icon button to see what it does |
| 💡 **Suggestions while typing** | From 2 letters in "What for?" up to 5 round buttons with names you have used before appear below (like in the shopping list): also in the middle of a word ("Mc" → "PayPal - McDonalds"), typed part bold, most frequent first, dashed = rough match. Tap = name filled in, the cursor jumps to the amount field. Learns by itself from your expenses |
| 🧮 **Calculator** | + − × ÷ %, the **V** key inserts "Available". Result as a payment, as the balance or copy it. On a PC also by keyboard (digits, + − * /, Enter, ⌫, Esc). Calculates by itself, without `eval` |
| 💡 **Screen on** | Light bulb at the top between 👁️ and 🔒: tap once and the phone doesn't go to sleep (e.g. while working through your bills). Tap again = back to normal. In the HA app only its own "Keep screen On" setting helps |
| 💵 **Income** | Info only (salary, side job …), with a **fixed day** (e.g. 27 = arrives on the 27th) and a circle to tick once it is on the account. Shows what is left after the fixed costs |
| 🐷 **Pots** | What is where: savings account, cash at home, PayPal … plus "Komplett" (total) = Available + all pots. ➖ Take out and ➕ put back, borrowed money is shown in orange (tap it inside the opened pot = no longer put back). 🔀 **Transfer** from pot to pot (account and "Available" stay the same) or to the **🏦 account** (balance and "Available" go up, for good). ✏️ Tap the **amount** of a pot = type the new value right in the row |
| 🧾 **Open balances** | What you still have to pay (red) or will get (green). Add them right in the overview like payments (open the section, choose "I have to pay" or "I get", name, amount, ＋). Collapsible (then the input is hidden too), both totals in the heading, newest date on top, tap = edit opens below (the date can be changed too), green tick = done. Optionally subtracted from "Available" |
| 🏦 **My accounts** | IBAN list for quick copying (📋) |
| 👁️ **Hide** | One tap blurs all amounts, e.g. when someone is looking over your shoulder |
| 🙈 **Blurred** | The totals of income and pots (in the heading) and "Komplett" are blurred, the single entries are not. On a PC hover over it, on a phone press the amount = visible for 4 seconds. Can be switched off in ⚙️ → View |
| 🔒 **PIN lock** | ⚙️ and "Edit" only with the PIN. Ticking and payments work without it. Optionally lock the **whole card** (⚙️ → Protection): then nothing is visible without the PIN |
| 📊 **Review** | Every month is saved automatically at the end of the month (⚙️ → Data → Review). The 📊 Statistics tab looks like the shopping list's statistics: three round tabs at the top, **Account** (curve, next 30 days), **Months** (average, comparison, year so far, fixed-cost share, month by month) and **Expenses** (Where did the money go? as a bar ranking, Got more expensive). Every box starts **collapsed** – tap the heading = open, tap again = closed |
| 📈 **Account this month** | At the very top of the 📊 Statistics tab: the balance day by day – solid = how it was (the card saves the balance every day), dashed = what is still coming (open payments today, open fixed costs on their day), dot = tightest day. Ends at "Available" |
| 📅 **Next 30 days** | In the 📊 Statistics tab below the curve: a list of what goes out in the next 30 days (date · item · amount), including next month (saved price, "Only in these months" and "Instalments until" count). At the bottom the total and roughly the balance afterwards. Income is shown in green in between if it has a fixed day (or its date has a day, e.g. "on the 1."). A tick set more than 10 days before that day belongs to the previous payment – the next one is still listed. Last cancellation days are listed with ⏰ |
| ⏰ **Cancellation alarm** | On an item enter "Contract runs until", "Notice period" (months) and "Renews by" (default 12 months). The item shows "📄 cancellable until …", and 30 days before the last cancellation day the card shows **"⏰ cancel by …"** at the top and on the item. Missed = the contract renews and the alarm starts over. Tick **"already cancelled"** = no alarm, and after the end of the term the item stops counting. Sensor `sensor.fixkosten_bald_kuendigen` for your own notifications |
| 📈 **Price history** | If you change an item's amount under "Edit", the card remembers the old price (the last 12 changes). For 12 months the item shows **"📈 +2.00 € since …"** (cheaper: green 📉), the form shows the whole history. In the 📊 Statistics tab **"Got more expensive"** lists all changes and "this is how much more you pay than a year ago" (per month and per year). "This month only" does not count |
| 🎯 **Budget per quick button** | ⚙️ → Quick buttons → tap a button → **"Monthly budget"**. The button then shows "9 € left" and a thin bar at the bottom: green, orange from 80 %, red when over ("3 € over"). All payments with exactly this name in the current month count. When you go over you get one short hint. **Without a budget** the button shows in small type what you already spent this month, e.g. "31.00 € this month" (nothing at 0 €). If the small text doesn't fit into the button it scrolls through as a ticker – the button never gets wider |
| 📎 **Receipt (photo or PDF)** | Open an item under "Edit" → **"Attach photo or PDF"** (contract, invoice …), later "View", "Replace" or "Remove". Photos are shrunk first (long side 1,600 px), PDFs are kept as they are (**up to 2.9 MB** – more does not fit through one Home Assistant message). Everything stays only in your Home Assistant in the folder `/config/fixkosten_belege/` (so it is in your backup too) and is **not reachable via any open address**, only through the signed-in connection. In the overview the item shows "📎 Receipt" (photo) or "📄 Receipt" (PDF) – tap = view. On a PC the card shows PDFs right away, on a phone "Open PDF" opens the phone's PDF viewer. Only works online. Deleting the item deletes the receipt |
| 🩺 **Health** | "All ok?" finds items without a group, an old balance, forgotten payments …, plus error log and resources |
| 📱 **Offline app** | A phone app of its own with login, fingerprint/Face ID lock and outbox |
| 📜 **History** | Who changed what and when: ticked, balance, payments, pots, edits … The last 300 entries, can be switched off, admins can clear it (⚙️ → Data → History) |
| 👁️ **View** | Hide sections for everyone (next debit, payments, fixed costs, income, open balances, pots, my accounts, 📅 next 30 days), **labels** under the icon buttons, **calm mode** (this device only) and in the offline app **light / dark** |
| 🐷 **Mascot** | A piggy bank at the top left (default off): happy when positive, sceptical just above the warning limit, shocked when negative and jumps when all fixed costs are ticked. Yawns in the morning, sleeps from 9 pm. Costumes by date: flower (spring), sunglasses (summer), leaf (autumn), scarf (winter), bunny ears (Easter), pumpkin (Halloween), Santa hat (Advent), party hat (New Year's Eve) |
| 💱 **Currency** | ⚙️ → Calculation & warning: euro, Swiss franc, US dollar, pound, złoty, kroner, forint. Only changes the symbol and number format (CHF 1’234.50), nothing is converted. The sensors use the currency too |
| 🌍 **Language** | German or English – automatic like Home Assistant, or fixed with `language:` in the card. Your own names are never translated |
| 📖 **Guide** | Built right into the card (at the bottom, "📖 Guide") |

</details>

---

## 📦 Installation

> 💡 **From Home Assistant 2026.11** HACS is built into Home Assistant and is called **Settings → Marketplace**. The steps stay the same, only the way there is new.

1. Open **HACS**, top right **⋮ → Custom repositories**, add `https://github.com/misterm2310/fixkosten-card`, type **Integration**, **Add**.
2. Search for **Fixkosten**, **Download**, then **restart Home Assistant**.
3. **Settings → Devices & services → Add integration → Fixkosten** → Submit, done. 🎉 (You can also tick "Show in sidebar" right here.)
4. Dashboard → **Edit → Add card → Fixkosten**.

```yaml
type: custom:fixkosten-card
```

> 🙌 You do **not** need to add a resource by hand, the integration does that itself.
> Does the card look odd after an update? Pull down once in the app, or press Ctrl+F5 in the browser.

<details><summary>Without HACS (by hand)</summary>

Copy the folder `custom_components/fixkosten` to `/config/custom_components/fixkosten` and restart Home Assistant. Then continue with step 3.
</details>

---

## 👆 How to use it

<details><summary>Balance, ticking, payments, calculator and editing – <i>expand</i></summary>

1. **Enter the balance:** tap the "Account" tile, enter the balance from your banking app.
2. **Tick off:** open a group (tap the heading). Once an item is debited, tap the circle ✅. At the start of a month the ticks open again by themselves (switch in ⚙️).
   **Different price just this month?** Tap the amount at the end – next month the saved price applies again.
   **Not debited at all this month?** Same spot → **"Skip this month"** ⏭️. It doesn't count then, no warning, next month it is back.
3. **Paid something (card, PayPal, cash …)?** Quick button (e.g. "Bakery"), amount, **＋**. Subtracted immediately. Later tap the green tick ✓.
4. **Calculate:** tap 🧮 at the top. Tap the result to use it as a payment, as the balance or to copy it.
5. **Add and change:** tab **"Edit"** → ＋ New or tap an entry. Reorder by the handle ⠿ at the front. Tap a payment = change name and amount.
6. **Deleted by mistake?** Tap **"↩️ Undo"** at the bottom.

Everything else is in the card under **📖 Guide** – just expand it.

</details>

---

## 📱 Offline app

<details><summary>The card as a phone app – with fingerprint, works without network – <i>expand</i></summary>

1. Open `https://YOUR-HA-ADDRESS/fixkosten/app/` in your phone's browser
2. Log in with your Home Assistant user (2FA works too)
3. Browser menu → **"Add to home screen"** – and you have an app icon of its own
4. Tap **"👆 Fingerabdruck-Sperre einschalten"** (turn on fingerprint lock) at the bottom (only shown if your phone supports fingerprint or Face ID). After 1 minute in the background the app asks again

**No network?** The app shows the last known state. Whatever you enter or tick waits in the **outbox** (at the top "⏳ waiting") and is sent automatically as soon as Home Assistant is reachable again – then the card briefly shows "✅ Back online – N changes sent". **On Android (Chrome) even in the background:** close the app with a full outbox and the phone sends it as soon as the network is back – just like the shopping list. The next time you open the app it says "✅ … sent in the background". iPhones can't do that; there it starts the next time you open the app. Nothing is counted twice.

**To be honest:** the fingerprint lock is a lock in front of the display, not a safe. **Logging out** only removes the copy on the phone, your data in Home Assistant stays.

Behind a reverse proxy only `/fixkosten/*`, `/auth/*` and `/api/*` are needed. Fingerprint only works via **https**.

</details>

---

## ⚙️ Settings

<details><summary>Gear in the card, sidebar, PIN lock and PIN reset – <i>expand</i></summary>

**In the card (⚙️)** – like the shopping list: collapsible boxes by purpose, every row opens its own page inside the card (← back). You type the PIN on a number pad like on your phone:
- 🧮 **Calculation & warning:** reset ticks automatically at the start of a month (default on; reset by hand under "Edit" for fixed costs or income), subtract open balances from "Available" (default off), ⏰ cancellation alarm on/off, income in "Next 30 days" on/off, warning on/off and warning limit, 💱 currency
- ⚡ **Quick buttons** for payments – like the categories of the shopping list: list with colour and icon, drag ⠿ = order, ＋ New, tap = change name, colour, icon and 🎯 monthly budget, 🗑️ delete with undo
- 💾 **Data:** import & backup (CSV import and export, admins only), 📜 history (on/off, clear), 📊 review, 💣 factory reset (admins only, two safety questions, only the PIN stays)
- 🩺 **Health:** All ok?, error log, resources
- 👁️ **View:** view for everyone (show/hide sections, blur income/pots/Komplett), labels, mascot (all three apply to all devices), calm mode (this device only), light / dark in the offline app
- 📱 **Offline app:** guide and your own app address with "Copy"
- 🔒 **Protection** (4–8 digits): then ⚙️ and "Edit" ask for the PIN – with the switch "Lock the whole card" even the whole card (in the offline app with fingerprint, the fingerprint is enough). The 🔓 at the top locks again right away, otherwise after 10 minutes of inactivity. 5× wrong = 1 minute pause. Unlocking also works offline.
- 🛡️ Privacy, 🆕 What's new and 💙 Credits

**In Home Assistant** (Settings → Devices & services → Fixkosten → **Configure**):
- **Show in sidebar** – Fixkosten as its own entry on the left, no dashboard needed.
- **Reset PIN** – forgot your PIN? Tick it, save, the PIN is gone. Admins only.

<details><summary><b>🔐 Honest about security</b></summary>

The PIN is stored only as a hash in Home Assistant and checked there. Without network the card checks it itself with a strongly hashed offline key (never the PIN itself) – for that, enter the PIN once while online after turning it on. It protects the display of ⚙️ and "Edit" from curious fingers on the wall tablet. Anyone who is an admin in Home Assistant can still reach everything – that's intended.

</details>

<details><summary><b>📥 CSV file</b></summary>

Columns (semicolon): `Typ;Name;Betrag;Gruppe/Datum;Zahlart;Notiz` (type; name; amount; group/date; payment method; note)

| Type | Meaning | Column 4 |
| --- | --- | --- |
| `ausgabe` | Fixed-cost item | Group: `1`, `15` (or name). New start days create a group |
| `einnahme` | Income (info only) | Date as text |
| `topf` | Balance of a pot | Date of the last change (`DD.MM.YYYY`, optional) |
| `stand` | Open balance – I have to pay | Date (optional) |
| `forderung` | Open balance – I get | Date (optional) |
| `iban` | Account info, IBAN is in column 3 | – |
| `kontostand` | Account balance (may be negative) | Date (optional) |

Payment method codes: `ü` bank transfer · `d` standing order · `l` direct debit · `p` PayPal · `a` Amex · `g` Google · `b` cash · `-` none.
Amounts work in German format (`1.234,56 €`) or with a dot. A minus is ignored (except for the balance). Example: [beispiel-fixkosten.csv](beispiel-fixkosten.csv)

Import: in the card under ⚙️ (admins only) or with the action `fixkosten.csv_import` and `datei: fixkosten.csv` (in the config folder).

</details>

<details><summary><b>🗓️ Month change</b></summary>

On the 1st of a month at 00:00 the integration saves the old month for the review. If the switch **"Reset ticks automatically at the start of a month"** (⚙️, default on) is on, all ticks are open again afterwards. If it is off, the ticks stay until you reset them yourself. If you already started the month earlier with **🗓️ "Start new month"**, nothing happens twice at midnight on the 1st. Items can be limited to certain months (e.g. car tax only in March) or paused.

**Car tax not ticked in March?** Then it stays in April as **"⚠️ overdue since March"** and still counts – but in the statistics only in the month you pay it. If the item is due again in April itself, both amounts are shown together ("of which … from before") and one tick covers both. An unpaid **last instalment** stays the same way until it is paid. Once you tick the car tax, it stays visible as ticked until the next month change (tap the tick = open again). After that it is gone until it is due again.

</details>

</details>

---

## 🎛️ Card options

<details><summary>What you can set in the card's YAML – <i>expand</i></summary>

```yaml
type: custom:fixkosten-card
title: Fixkosten   # optional
buch: Partner      # optional: which book (empty = first book), also selectable in the card editor
privat: true       # optional: show amounts only after tapping 👁️ (e.g. for the kitchen tablet)
language: en       # optional: de or en (without = like Home Assistant), also selectable in the card editor
```

</details>

---

## 🤖 For automations

<details><summary>Sensors and actions – <i>expand</i></summary>

| Entity | Content |
| --- | --- |
| `sensor.fixkosten_verfuegbar` | What is really still there (attributes: balance, open fixed costs, open payments, month) |
| `sensor.fixkosten_offene_fixkosten` | Total of the open items (attributes: count, names, groups, `abbuchung_fehlt` = items that still have no tick 5 days after their fixed day, `ausgaben_seit_5_tagen_offen` = payments not debited for 5 days) |
| `sensor.fixkosten_fixkosten_monat` | All fixed costs of this month |
| `sensor.fixkosten_einnahmen_monat` | Income (info) |
| `sensor.fixkosten_ueberschuss` | Income − fixed costs |
| `sensor.fixkosten_ausgaben_offen` | Payments not yet debited |
| `sensor.fixkosten_ausgaben_monat` | All payments of this month |
| `sensor.fixkosten_offene_staende` | Total of the open balances you still have to pay |
| `sensor.fixkosten_offene_staende_ich_bekomme` | Total of the open balances you will still get ("I get") |
| `sensor.fixkosten_gesamtvermoegen` | Available + all pots |
| `sensor.fixkosten_naechste_abbuchung` | Name of the next open item (attributes: amount, group, from day, due) |
| `sensor.fixkosten_bald_kuendigen` | ⏰ How many contracts you need to cancel soon before they renew (attribute `vertraege`: name, cancel by, runs until, days) |
| `binary_sensor.fixkosten_warnung` | On when "Available" is below the limit set in ⚙️ |

IBANs never appear in any sensor, on purpose. Further books get their name in between, e.g. sensor.fixkosten_partner_verfuegbar.

| Action | What it does |
| --- | --- |
| `fixkosten.abhaken` | `name`, `erledigt` (done, default on): tick an item for this month |
| `fixkosten.kontostand_setzen` | `kontostand` (balance) |
| `fixkosten.buchung_hinzufuegen` | Payment: `name`, `betrag` (amount) |
| `fixkosten.topf_setzen` | `name`, `betrag` (creates the pot if it doesn't exist) |
| `fixkosten.haken_zuruecksetzen` | Removes all ticks of this month, plus special prices and "Skip this month" |
| `fixkosten.csv_import` | `text` or `datei` (file), optional `ersetzen` (replace) |
| `fixkosten.daten_abrufen` | Returns all numbers (for scripts) |

All actions also take `buch` (book, e.g. `Partner`). Empty = first book.

</details>

---

## 📚 Several books (e.g. one per person)

<details><summary>Like several plants: everyone gets their own list – <i>expand</i></summary>

1. **Settings → Devices & services → Fixkosten → Add entry**, enter a name (e.g. "Partner").
2. Add a new card, choose the book in the card editor under **"📚 Welches Buch?"** (which book?) (or `buch: Partner` in YAML).
3. In the card under **Visibility** tick only the matching user – then everyone only sees their own book.

Every book has its **own** fixed costs, pots, balance, PIN, review and sensors (`sensor.fixkosten_partner_…`). The first book stays exactly as before. Offline app for another book: open the address with `?buch=Partner` (shown in that book under ⚙️ → Offline app). Deleting a book = deleting the entry, its data goes with it.

**To be honest:** this is about order, not a safe – an HA admin can technically see all books.

</details>

---

## ❓ FAQ

**Where is the data?** Locally in Home Assistant (`/config/.storage/fixkosten`). No cloud. Your HA backups include everything, and there's ⚙️ → "Save as CSV" as well.

**The card says "Is the integration set up?".** Then step 3 of the installation is missing.

**When are new versions released?** Official versions always on **Sundays**. On the other days there are only **test versions (beta)**. You can see them in HACS if you choose ⋮ → "Redownload" for Fixkosten and turn on **"Show beta versions"**. A beta may still have rough edges; the version is shown at the top right of the card.

**Forgot your PIN?** Settings → Devices & services → Fixkosten → Configure → "Reset PIN".

**Does the card fetch my transactions from the bank?** No, on purpose. You enter the balance and payments yourself – in return nothing goes to third-party servers.

**⏳ When will the next beta come?** To be honest: I build these integrations with the help of Claude (AI). How fast new betas come depends on how much Claude quota (tokens) is available. Once it is used up, I have to wait until it is refilled – no tokens, no betas. 😅 Thank you for your patience and understanding! 🙏

---

## 💙 Like the Fixkosten card?

⭐ **Like the card? Give us a star:** on [GitHub](https://github.com/misterm2310/fixkosten-card), tap "⭐ Star" at the top right (free GitHub account needed) – that shows me how many people like the Fixkosten card and helps others find it. The button is also under ⚙️ → Credits.

📊 **Download counter:** the "Downloads" badge at the top counts how often the ready-made ZIP file of the releases (betas and official versions together) was downloaded. Only GitHub counts this, nothing about you is sent. The number also shows under ⚙️ → Credits ("about N downloads, as of last release") – it is packed into the ZIP at release time, the card never asks GitHub for it.

It is and stays **free**. If you like, you can send me a small donation via PayPal – completely voluntary: [paypal.me/MarcoStrickmann](https://paypal.me/MarcoStrickmann). The link is also under ⚙️ → Credits. Thank you! 🙏

[![PayPal](https://img.shields.io/badge/PayPal-Donate-0070BA?logo=paypal&logoColor=white)](https://paypal.me/MarcoStrickmann)

---

## 💡 Ideas, wishes and bugs

- **Idea or wish?** Post it in the [Discussions](https://github.com/misterm2310/fixkosten-card/discussions).
- **Something doesn't work?** Open an [issue](https://github.com/misterm2310/fixkosten-card/issues). Helpful: your version (shown at the top right of the card), what you did and what happened. **Please never post real account data!**

---

## 🧪 For developers

<details><summary>Tests – <i>expand</i></summary>

```bash
pip install -r requirements_test.txt
pytest
```

There is also a **UI test** in the browser (calculation, offline outbox, calculator, PIN, guide, offline app): `cd tests/ui && npm install && npx playwright install chromium && node ui.test.mjs`. It runs automatically on GitHub with every change.

</details>

License: MIT · by [Mister-M](https://github.com/misterm2310) · Icons in the offline app: [Material Design Icons](https://pictogrammers.com) (Apache 2.0)
