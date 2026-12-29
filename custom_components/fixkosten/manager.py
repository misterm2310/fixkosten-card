"""🧠 Das Gehirn der Fixkosten: speichert alles, rechnet „Verfügbar“ aus und wechselt den Monat.

Alles läuft über „Änderungen“ (ops). Jede Änderung hat eine eigene Nummer (id) und eine Uhrzeit (ts).
Darum kann die Offline-App Änderungen sammeln und später nachschicken, ohne dass etwas doppelt zählt:
- schon gesehene Nummern werden einfach übersprungen,
- bei Haken gewinnt die neuere Uhrzeit,
- Tagesbuchungen werden addiert (zwei Handys = zwei Buchungen, kein Streit).
"""

from __future__ import annotations

import base64
import binascii
import csv
from urllib.parse import quote
import hashlib
import hmac
import io
import json
import logging
import re
import secrets
import time
import uuid
from collections.abc import Callable
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_time_change
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    PIN_OFF_ITER,
    APP_URL,
    BELEG_DIR,
    CURRENCIES,
    DEFAULT_GROUPS,
    DEFAULT_SETTINGS,
    LATE_DAYS,
    MAX_BOOKINGS_DAYS,
    MAX_DAYS,
    MAX_HISTORY,
    MAX_LOG,
    MAX_BELEG_BYTES,
    MAX_PRICES,
    MAX_SPENT_NAMES,
    MAX_SEEN_OPS,
    PAY_SHORT,
    PAY_TYPES,
    SIGNAL_UPDATE,
    STORAGE_KEY,
    STORAGE_VERSION,
    VERSION,
)

_LOGGER = logging.getLogger(__name__)

LIST_KINDS = {"posten": "posten", "einnahme": "einnahmen", "topf": "toepfe", "stand": "staende", "konto": "konten", "gruppe": "groups"}


def new_id() -> str:
    return uuid.uuid4().hex[:12]


_CUR_RE = re.compile(r"(?i)\b(EUR|CHF|SFr\.?|Fr\.|USD|US\$|GBP|PLN|CZK|DKK|SEK|NOK|HUF|zł|Kč|kr\.?|Ft)(?![a-z])|[€$£]")


def parse_money(value: Any) -> float:
    """„−1.234,56 €“, „-58,29“, „12.5“ → Zahl. Leer → 0."""
    if value is None:
        return 0.0
    if isinstance(value, (int, float)):
        return round(float(value), 2)
    s = str(value).strip().replace("−", "-")
    s = _CUR_RE.sub("", s)  # 💱 €, CHF, Fr., $, £ … weg
    s = s.replace(" ", "").replace("\u00a0", "").replace("\u202f", "").replace("'", "").replace("’", "")
    if not s:
        return 0.0
    if "," in s and "." in s:  # beide da: das letzte Zeichen ist das Komma (1.234,56 oder 1,234.56)
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:  # deutsche Schreibweise: Komma = Nachkomma
        s = s.replace(",", ".")
    elif s.count(".") > 1:
        s = s.replace(".", "")
    try:
        return round(float(s), 2)
    except ValueError as err:
        raise HomeAssistantError(f"„{value}“ ist kein Betrag") from err


def format_iban(value: Any) -> str:
    """„de00 1234…“ → „DE00 1234 …“ (Vierergruppen). Nur Anzeige, keine Prüfung."""
    raw = re.sub(r"\s", "", str(value or "")).upper()[:34]
    return " ".join(raw[i:i + 4] for i in range(0, len(raw), 4))


def month_key(now: datetime) -> str:
    return f"{now.year:04d}-{now.month:02d}"


def next_month_key(key: str) -> str:
    """🗓️ „2026-11“ → „2026-12“, „2026-12“ → „2027-01“."""
    y, m = int(key[:4]), int(key[5:7])
    return f"{y + m // 12:04d}-{m % 12 + 1:02d}"


MONTH_NAMES_DE = ("Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember")
NEW_MONTH_FROM_DAY = 20  # 🗓️ ab diesem Tag startet „Neuen Monat starten“ schon den nächsten Monat (Gehaltstag, Marco)


VIEW_KEYS = ("next", "ausgaben", "fixkosten", "einnahmen", "staende", "toepfe", "konten", "plan")  # plan = 📅 Nächste 30 Tage (Statistik)
CANCEL_WARN_DAYS = 30  # ⏰ Kündigungs-Wecker: so viele Tage vor dem letzten Kündigungstag geht er los


def add_months(day: date, n: int) -> date:
    """📅 n Monate weiter (oder zurück); am 31. im kürzeren Monat zählt der letzte Tag."""
    y, m = divmod(day.year * 12 + day.month - 1 + n, 12)
    last = (date(y + (m + 1) // 12, (m + 1) % 12 + 1, 1) - timedelta(days=1)).day
    return date(y, m + 1, min(day.day, last))


def cancel_info(item: dict[str, Any], today: date) -> dict[str, Any] | None:
    """⏰ Kündigungs-Wecker: Laufzeit-Ende und letzter Kündigungstag (verpasst = Vertrag verlängert sich von selbst)."""
    end_s, notice = item.get("contract_end"), item.get("notice")
    if not end_s or notice is None:
        return None
    try:
        end = date.fromisoformat(str(end_s))
    except ValueError:
        return None
    renew = int(item.get("renew", 12) or 0)
    deadline = add_months(end, -int(notice))
    for _ in range(600):  # verpasst? Dann läuft er um „renew“ Monate weiter
        if deadline >= today or renew <= 0 or item.get("cancelled"):
            break
        end = add_months(end, renew)
        deadline = add_months(end, -int(notice))
    return {"end": end.isoformat(), "deadline": deadline.isoformat(), "days": (deadline - today).days}  # 👁️ was man ausblenden kann


def _empty() -> dict[str, Any]:
    return {
        "groups": [dict(g) for g in DEFAULT_GROUPS],
        "posten": [],
        "einnahmen": [],
        "toepfe": [],
        "staende": [],  # 🧾 offene Stände, die noch beglichen werden müssen
        "konten": [],   # 🏦 nur Info: Name + IBAN zum schnellen Kopieren
        "konto": {"balance": 0.0, "updated": 0},
        "month": "",
        "paid": {},
        "overdue": {},  # ⚠️ nicht bezahlte saisonale Fixkosten aus einem früheren Monat (Posten-id → erster offener Monat)
        "overdue_sum": {},  # ⚠️ mitgenommener offener Betrag, nur wenn er vom gespeicherten Preis abweicht (mehrere Monate offen, Sonderpreis)
        "received": {},
        "month_price": {},  # 💶 Preis nur für diesen Monat (Posten-id → Betrag), am Monatsanfang wieder weg
        "skip": {},  # ⏭️ diesen Monat ausgesetzt (Posten-id → Zeitstempel), am Monatsanfang wieder weg
        "reset_day": 0,  # ↩️ Tag, an dem die Fixkosten-Haken von Hand zurückgesetzt wurden (0 = nicht), am Monatsanfang wieder 0
        "bookings": [],
        "days": {},  # 📈 Kontostand je Tag (JJJJ-MM-TT → Betrag) für die Kontostand-Kurve, die letzten MAX_DAYS Tage
        "history": [],
        "log": [],  # 📜 Verlauf: wer, wann, was (die letzten MAX_LOG)
        "settings": dict(DEFAULT_SETTINGS),
        "seen": [],
        "pin": None,  # 🔒 PIN für ⚙️ und Bearbeiten (nur als Prüfsumme)
        "pin_off": None,  # 📴 Offline-Schlüssel: stark verwürfelte PIN (PBKDF2), damit die Karte ohne Netz selbst prüfen kann
    }


class FixkostenManager:
    """Hält die Daten, rechnet und meldet Änderungen an Karte und Sensoren."""

    def __init__(self, hass: HomeAssistant, store_key: str = STORAGE_KEY, entry_id: str = "", title: str = "Fixkosten") -> None:
        self.hass = hass
        # 📚 Mehrere Bücher (wie mehrere Anlagen bei Solis): das erste Buch behält den alten Speicher „fixkosten“
        self.store_key = store_key
        self.primary = store_key == STORAGE_KEY
        self.entry_id = entry_id
        self.title = title
        self.signal = f"{SIGNAL_UPDATE}_{entry_id}" if entry_id else SIGNAL_UPDATE
        self._store: Store = Store(hass, STORAGE_VERSION, store_key)
        self.data: dict[str, Any] = _empty()
        self._listeners: list[Callable[[], None]] = []
        self._unsub_time: CALLBACK_TYPE | None = None
        self._pin_fails = 0
        self._pin_locked_until = 0.0
        self.errors: list[dict[str, Any]] = []  # 🐞 Fehler-Protokoll (nur im Speicher, die letzten 50)

    # ------------------------------------------------------------------ 💾 Laden / Speichern
    async def async_load(self) -> None:
        stored = await self._store.async_load()
        base = _empty()
        if isinstance(stored, dict):
            base.update({k: v for k, v in stored.items() if k in base})
            base["settings"] = {**DEFAULT_SETTINGS, **(stored.get("settings") or {})}
            base["konto"] = {**_empty()["konto"], **(stored.get("konto") or {})}
        self.data = base
        self._check_month(save=False)
        if not self.data["month"]:
            self.data["month"] = month_key(dt_util.now())

    def _save(self) -> None:
        self._store.async_delay_save(lambda: self.data, 1.0)

    async def async_save_now(self) -> None:
        await self._store.async_save(self.data)

    # ------------------------------------------------------------------ ⏰ Monatswechsel
    @callback
    def async_start(self) -> None:
        self._unsub_time = async_track_time_change(self.hass, self._on_midnight, hour=0, minute=0, second=5)

    @callback
    def async_stop(self) -> None:
        if self._unsub_time:
            self._unsub_time()
            self._unsub_time = None

    @callback
    def _on_midnight(self, _now: datetime) -> None:
        if self._check_month():
            return
        self._changed()  # neuer Tag: „kommt noch“ → „jetzt fällig“ kann sich ändern

    def _check_month(self, save: bool = True) -> bool:
        """Neuer Monat? Dann Rückblick merken und (falls eingeschaltet) Haken zurücksetzen."""
        now_key = month_key(dt_util.now())
        old = self.data.get("month")
        if not old or now_key <= old:
            return False  # gleicher Monat – oder schon von Hand vorgezogen (🗓️ „Neuen Monat starten“): nichts doppelt
        self._roll_month(now_key, by_hand=False)
        if save:
            self._changed()
        return True

    def month_ahead(self) -> bool:
        """🗓️ Läuft schon der nächste Monat (von Hand vorgezogen, Kalender noch im alten)?"""
        return str(self.data.get("month") or "") > month_key(dt_util.now())

    def _roll_month(self, new_key: str, by_hand: bool) -> None:
        """Alten Monat in den Rückblick legen und den neuen frisch anfangen.
        by_hand = 🗓️ Knopf „Neuen Monat starten“: Fixkosten-Haken immer weg, Einnahmen-Haken bleiben (Gehalt ist ja schon da)."""
        old = self.data.get("month")
        summary = self.summary()
        overdue, overdue_sum, carried = self._carry_overdue(old)
        self.data["history"].append({
            "month": old,
            # 📊 Was offen in den neuen Monat mitgeht, zählt erst in dem Monat, in dem es bezahlt wird – sonst stünde es doppelt in der Statistik
            "fix_total": round(summary["fix_total"] - carried, 2),
            "fix_paid": summary["fix_paid"],
            "income_total": summary["income_total"],
            "bookings": summary["bookings_month"],
            "available_end": summary["available"],
            "spent": self._spent_by_name(old),  # 📊 1.0.7-beta.5: wofür das Geld ging (für „Wofür ging das Geld?“ im Jahr)
        })
        self.data["history"] = self.data["history"][-MAX_HISTORY:]
        self.data["overdue"], self.data["overdue_sum"] = overdue, overdue_sum
        if by_hand:
            self.data["paid"] = {}
        elif self.data["settings"].get("reset_checks", True):
            self.data["paid"] = {}
            self.data["received"] = {}
        self.data["month_price"] = {}  # 💶 Sonderpreise gelten nur einen Monat – danach wieder der gespeicherte Preis
        self.data["skip"] = {}  # ⏭️ „Diesen Monat aussetzen“ gilt auch nur einen Monat
        self.data["reset_day"] = 0  # ↩️ neuer Monat = wieder alle Warnungen
        self.data["month"] = new_key
        cutoff = (dt_util.utcnow() - timedelta(days=MAX_BOOKINGS_DAYS)).timestamp() * 1000
        self.data["bookings"] = [b for b in self.data["bookings"] if b.get("ts", 0) >= cutoff or not b.get("cleared")]
        _LOGGER.info("Fixkosten: neuer Monat %s%s", new_key, " (von Hand gestartet)" if by_hand else "")

    def _carry_overdue(self, old: str | None) -> tuple[dict[str, str], dict[str, float], float]:
        """⚠️ Welche saisonalen Fixkosten gehen offen in den neuen Monat mit? → (Marken, Beträge, Summe aus dem alten Monat).

        Die Marke bleibt auch nach dem Abhaken bis zum Monatswechsel stehen (Posten sichtbar, Haken rücknehmbar) – erst hier fliegen bezahlte raus."""
        marks, sums = self.data.get("overdue") or {}, self.data.get("overdue_sum") or {}
        overdue: dict[str, str] = {}
        overdue_sum: dict[str, float] = {}
        carried = 0.0
        for item in self.data["posten"]:
            pid = item["id"]
            if self.data["paid"].get(pid, {}).get("paid"):
                continue
            seasonal = 0 < len(set(item.get("months") or [])) < 12  # alle 12 Monate gewählt = ganz normaler Monatsposten
            if old and self._counts_this_month(item) and (pid in marks or seasonal):
                amount = round(self.amount_of(item), 2)  # samt älterer Schuld und Sonderpreis – so viel ist wirklich offen
                overdue[pid] = marks.get(pid, old)
                if amount != round(float(item.get("amount", 0)), 2):
                    overdue_sum[pid] = amount
                carried += amount
            elif pid in marks:  # pausiert oder ausgesetzt: alte Schuld unverändert behalten
                overdue[pid] = marks[pid]
                if pid in sums:
                    overdue_sum[pid] = sums[pid]
        return overdue, overdue_sum, carried

    def _spent_by_name(self, month: str | None) -> dict[str, float]:
        """📊 Ausgaben eines Monats nach „Wofür?“ zusammengezählt (Groß/klein egal, der erste Name gewinnt), die größten MAX_SPENT_NAMES."""
        sums: dict[str, list] = {}
        for b in self.data.get("bookings") or []:
            if b.get("month") != month:
                continue
            name = str(b.get("name") or "").strip() or "?"
            row = sums.setdefault(name.lower(), [name, 0.0])
            row[1] += float(b.get("amount") or 0)
        rows = sorted(sums.values(), key=lambda r: -r[1])
        out = {n: round(v, 2) for n, v in rows[:MAX_SPENT_NAMES]}
        rest = round(sum(v for _, v in rows[MAX_SPENT_NAMES:]), 2)
        if rest:
            out["…"] = round(out.get("…", 0) + rest, 2)
        return out

    def _sort_by_day(self, key: str, group: str | None = None, last: str | None = None) -> None:
        """📅 1.0.7-beta.5: nach festem Tag sortieren (01., 05., 27. …), ohne Tag hinten in alter Reihenfolge.
        Posten nur innerhalb ihrer Gruppe (group=None = jede Gruppe für sich). last = id, die gerade ihren Tag verloren hat → ganz hinten."""
        lst = self.data[key]
        if key == "posten":
            groups = [group] if group is not None else list(dict.fromkeys(x.get("group") for x in lst))
        else:
            groups = [None]
        for g in groups:
            idx = [i for i, x in enumerate(lst) if key != "posten" or x.get("group") == g]
            items = sorted((lst[i] for i in idx), key=lambda x: (0, int(x["day"])) if x.get("day") else (1, int(x["id"] == last)))
            for i, it in zip(idx, items):
                lst[i] = it

    # ------------------------------------------------------------------ 📣 Melden
    @callback
    def add_listener(self, cb: Callable[[], None]) -> Callable[[], None]:
        self._listeners.append(cb)
        return lambda: self._listeners.remove(cb) if cb in self._listeners else None

    def _remember_day(self) -> None:
        """📈 Kontostand von heute für die Kurve merken (ein Wert pro Tag, der letzte des Tages gewinnt)."""
        days = self.data.setdefault("days", {})
        days[dt_util.now().strftime("%Y-%m-%d")] = round(float(self.data["konto"].get("balance", 0) or 0), 2)
        if len(days) > MAX_DAYS:
            for k in sorted(days)[:-MAX_DAYS]:
                days.pop(k, None)

    def _changed(self) -> None:
        self._remember_day()
        self._save()
        for cb in list(self._listeners):
            cb()
        async_dispatcher_send(self.hass, self.signal)

    # ------------------------------------------------------------------ 🧮 Rechnen
    def _counts_this_month(self, item: dict[str, Any]) -> bool:
        if not item.get("active", True):
            return False
        if item.get("id") in (self.data.get("skip") or {}):
            return False  # ⏭️ diesen Monat ausgesetzt – zählt nirgends mit, keine Warnung
        if item.get("id") in (self.data.get("overdue") or {}):
            return True  # ⚠️ alte Schuld zählt immer, auch nach der letzten Rate oder dem Vertragsende
        return self._due_this_month(item)

    def _due_this_month(self, item: dict[str, Any]) -> bool:
        """📅 Ist der Posten laut Raten, Vertrag und „Nur in diesen Monaten“ in diesem Monat selbst dran (ohne alte Schuld)?"""
        until = item.get("until")  # 💳 Ratenzahlung: nach dem letzten Monat zählt der Posten nicht mehr
        if until and str(self.data["month"]) > str(until):
            return False
        if item.get("cancelled") and item.get("contract_end") and str(self.data["month"]) > str(item["contract_end"])[:7]:
            return False  # ✂️ gekündigt: nach dem letzten Laufzeit-Monat ist Schluss
        months = item.get("months") or []
        return not months or int(self.data["month"][5:7] or 0) in months

    def cancel_soon(self) -> list[dict[str, Any]]:
        """⏰ Verträge, deren letzter Kündigungstag in den nächsten CANCEL_WARN_DAYS Tagen liegt (gekündigte und pausierte nicht)."""
        if self.data["settings"].get("cancel_on", True) is False:
            return []
        today = dt_util.now().date()
        out = []
        for p in self.data["posten"]:
            if p.get("cancelled") or p.get("active", True) is False:
                continue
            info = cancel_info(p, today)
            if info and 0 <= info["days"] <= CANCEL_WARN_DAYS:
                out.append({"id": p["id"], "name": p.get("name", ""), "amount": round(float(p.get("amount", 0)), 2), **info})
        return sorted(out, key=lambda x: x["deadline"])

    def amount_of(self, item: dict[str, Any]) -> float:
        """💶 Betrag eines Postens in diesem Monat: Sonderpreis (nur dieser Monat) oder der gespeicherte – bei Überfälligem plus alte Schuld."""
        special = (self.data.get("month_price") or {}).get(item.get("id"))
        if special is not None:
            return float(special)
        amount = float(item.get("amount", 0))
        if item.get("id") not in (self.data.get("overdue") or {}):
            return amount
        debt = float((self.data.get("overdue_sum") or {}).get(item["id"], amount))
        return round(debt + (amount if self._due_this_month(item) else 0), 2)

    def summary(self) -> dict[str, Any]:
        """Alle Zahlen für Karte und Sensoren (Beträge immer positiv = Geld, das weggeht/reinkommt)."""
        d = self.data
        today = 0 if self.month_ahead() else dt_util.now().day  # 🗓️ vorgezogener Monat: noch nichts „jetzt fällig“
        groups = list(d["groups"])  # ⠿ Reihenfolge wie in der Liste (per Ziehen änderbar)
        paid = d["paid"]

        group_info = []
        fix_total = fix_open = 0.0
        next_item = None
        for g in groups:
            items = [p for p in d["posten"] if p.get("group") == g["id"] and self._counts_this_month(p)]
            total = sum(self.amount_of(p) for p in items)
            open_items = [p for p in items if not paid.get(p["id"], {}).get("paid")]
            open_sum = sum(self.amount_of(p) for p in open_items)
            due = today >= int(g.get("start_day", 1))
            fix_total += total
            fix_open += open_sum
            if open_items and next_item is None:
                first = open_items[0]
                next_item = {"name": first["name"], "amount": self.amount_of(first), "group": g["name"],
                             "start_day": g.get("start_day", 1), "due": due}
            group_info.append({"id": g["id"], "name": g["name"], "start_day": g.get("start_day", 1), "due": due,
                               "total": round(total, 2), "open": round(open_sum, 2), "count": len(items),
                               "done": len(items) - len(open_items)})
        # Posten ohne (gültige) Gruppe zählen trotzdem
        known = {g["id"] for g in groups}
        for p in d["posten"]:
            if p.get("group") not in known and self._counts_this_month(p):
                fix_total += self.amount_of(p)
                if not paid.get(p["id"], {}).get("paid"):
                    fix_open += self.amount_of(p)

        late = self.late_items(today)

        incomes = [e for e in d["einnahmen"] if self._counts_this_month(e)]
        income_total = sum(e["amount"] for e in incomes)

        konto = d["konto"]
        since = konto.get("updated", 0) or 0
        # 💳 Ausgaben zählen ab, bis sie als „abgebucht“ markiert sind (dann stecken sie im Kontostand)
        bookings_open = sum(b["amount"] for b in d["bookings"] if not b.get("cleared"))
        mk = d["month"]
        bookings_month = sum(b["amount"] for b in d["bookings"] if b.get("month") == mk)
        debts = sum(x["amount"] for x in d["staende"] if x.get("dir") != "get")  # 🧾 was ich noch zahlen muss
        claims = sum(x["amount"] for x in d["staende"] if x.get("dir") == "get")  # 💚 was ich noch bekomme
        available = float(konto.get("balance", 0)) - fix_open - bookings_open  # „Vorgemerkt“ gibt es nicht mehr (doppelt mit Ausgaben)
        if d["settings"].get("debts_subtract"):  # 🧾 Schalter „Offene Stände mitrechnen“: rot ab, grün dazu
            available += claims - debts
        pots = sum(t["amount"] for t in d["toepfe"])
        lent = sum(float(t.get("lent", 0) or 0) for t in d["toepfe"])  # 🐷 aus Töpfen geliehen, noch nicht zurückgelegt
        return {
            "month": mk,
            "today": today,
            "available": round(available, 2),
            "balance": round(float(konto.get("balance", 0)), 2),
            "balance_updated": since,
            "fix_total": round(fix_total, 2),
            "fix_open": round(fix_open, 2),
            "fix_paid": round(fix_total - fix_open, 2),
            "income_total": round(income_total, 2),
            "surplus": round(income_total - fix_total, 2),
            "bookings_open": round(bookings_open, 2),
            "bookings_month": round(bookings_month, 2),
            "pots_total": round(pots, 2),
            "pots_lent": round(lent, 2),
            "debts": round(debts, 2),
            "claims": round(claims, 2),
            "total": round(pots + available, 2),  # 💰 wie in der Tabelle: was verfügbar ist + alle Töpfe
            "warn": d["settings"].get("warn_enabled", True) is not False and available < float(d["settings"].get("warn_below", 0) or 0),
            "next": next_item,
            "groups": group_info,
            "late": late,  # ⚠️ „Abbuchung fehlt?“: fester Tag + LATE_DAYS vorbei, aber noch nicht abgehakt
            "late_bookings": self.late_bookings(),
            "cancel": self.cancel_soon(),  # ⏰ Kündigungs-Wecker: bald kündigen, sonst verlängert sich der Vertrag  # ⚠️ Ausgaben, die seit LATE_DAYS Tagen „noch nicht abgebucht“ sind
        }

    def late_bookings(self) -> list[dict[str, Any]]:
        """⚠️ Ausgaben, die vor LATE_DAYS (oder mehr) Tagen eingetragen wurden und immer noch nicht abgebucht sind."""
        if self.data["settings"].get("late_on", True) is False:
            return []
        limit = (dt_util.utcnow().timestamp() - LATE_DAYS * 86400) * 1000
        return [{"id": b["id"], "name": b.get("name", ""), "amount": b["amount"], "days": int((dt_util.utcnow().timestamp() * 1000 - b.get("ts", 0)) // 86400000)}
                for b in self.data["bookings"] if not b.get("cleared") and b.get("ts", 0) <= limit]

    def late_items(self, today: int | None = None) -> list[dict[str, Any]]:
        """⚠️ Posten mit festem Tag, die seit LATE_DAYS Tagen fällig sind und noch keinen Haken haben.

        Entweder vergessen zu haken – oder die Bank hat wirklich nicht abgebucht. Am 31. im 30-Tage-Monat zählt der letzte Tag."""
        d = self.data
        if d["settings"].get("late_on", True) is False or self.month_ahead():
            return []  # 🗓️ im vorgezogenen Monat kann noch nichts fehlen
        now = dt_util.now()
        today = now.day if today is None else today
        nxt = (now.replace(day=28) + timedelta(days=4)).replace(day=1)
        last_day = (nxt - timedelta(days=1)).day
        out = []
        for p in d["posten"]:
            day = p.get("day")
            if not day or not self._counts_this_month(p) or d["paid"].get(p["id"], {}).get("paid"):
                continue
            if min(int(day), last_day) <= int(d.get("reset_day") or 0):
                continue  # ↩️ Tag lag vor dem Zurücksetzen – frischer Monat ab da, keine Warnung (Marco)
            if today >= min(int(day), last_day) + LATE_DAYS:
                out.append({"id": p["id"], "name": p["name"], "day": int(day), "amount": round(self.amount_of(p), 2)})
        return out

    def snapshot(self) -> dict[str, Any]:
        """Was die Karte bekommt (ohne interne Merkliste)."""
        out = {k: v for k, v in self.data.items() if k not in ("seen", "pin", "pin_off")}
        out["pin"] = bool(self.data.get("pin"))
        out["pin_off"] = self.data.get("pin_off") if self.data.get("pin") else None  # 📴 nie die echte PIN, nur der Offline-Schlüssel
        out["summary"] = self.summary()
        out["app_url"] = self._app_url()
        out["version"] = VERSION  # 🔄 damit die Karte merkt, wenn sie veraltet ist
        out["book"] = {"id": self.entry_id, "title": self.title, "primary": self.primary}  # 📚 welches Buch
        return out

    def _app_url(self) -> str | None:
        """📱 Adresse der Offline-App von unterwegs (Nabu Casa bzw. externe https-Adresse) – wie bei der Einkaufsliste."""
        try:
            from homeassistant.helpers.network import NoURLAvailableError, get_url  # noqa: PLC0415
        except ImportError:  # pragma: no cover
            return None
        try:
            base = get_url(self.hass, allow_internal=False, allow_ip=False, require_ssl=True, prefer_cloud=True)
        except NoURLAvailableError:
            return None
        except Exception:  # noqa: BLE001 – lieber keine Adresse als ein Fehler
            return None
        return base.rstrip("/") + APP_URL + ("" if self.primary else "?buch=" + quote(self.title))

    # ------------------------------------------------------------------ 🔒 PIN (wie bei der Einkaufsliste)
    @staticmethod
    def _pin_hash(pin: str, salt: str) -> str:
        return salt + "$" + hashlib.sha256((salt + str(pin)).encode()).hexdigest()

    @staticmethod
    def _pin_offline(pin: str) -> dict[str, Any]:
        """📴 Offline-Schlüssel: PBKDF2-SHA256 mit eigenem Salz – die Karte rechnet ohne Netz genauso nach."""
        salt = secrets.token_hex(16)
        return {"salt": salt, "iter": PIN_OFF_ITER, "hash": hashlib.pbkdf2_hmac("sha256", str(pin).encode(), bytes.fromhex(salt), PIN_OFF_ITER).hex()}

    def check_pin(self, pin: str | None) -> bool:
        """PIN prüfen. 5× falsch = 60 Sekunden Pause (gegen Durchprobieren)."""
        if not self.data.get("pin"):
            return True
        left = self._pin_locked_until - time.monotonic()
        if left > 0:
            raise HomeAssistantError(f"Zu oft falsch – bitte {int(left) + 1} Sekunden warten")
        salt = self.data["pin"].split("$", 1)[0]
        ok = hmac.compare_digest(self._pin_hash(str(pin or ""), salt), self.data["pin"])
        if ok:
            self._pin_fails = 0
            if not self.data.get("pin_off"):  # 📴 ältere PIN: Offline-Schlüssel beim ersten richtigen Eintippen nachholen
                self.data["pin_off"] = self._pin_offline(str(pin))
                self._changed()
        else:
            self._pin_fails += 1
            if self._pin_fails >= 5:
                self._pin_fails = 0
                self._pin_locked_until = time.monotonic() + 60
        return ok

    def set_pin(self, pin: str | None, old: str | None = None) -> None:
        if self.data.get("pin") and not self.check_pin(old):
            raise HomeAssistantError("Die alte PIN stimmt nicht")
        pin = (pin or "").strip()
        if pin and not re.fullmatch(r"\d{4,8}", pin):
            raise HomeAssistantError("Die PIN muss 4 bis 8 Ziffern haben")
        self.data["pin"] = self._pin_hash(pin, secrets.token_hex(8)) if pin else None
        self.data["pin_off"] = self._pin_offline(pin) if pin else None
        self._changed()

    def clear_pin(self) -> None:
        """🔓 PIN vergessen? Ein Admin setzt sie unter Geräte & Dienste → Fixkosten → Konfigurieren zurück."""
        self.data["pin"] = None
        self.data["pin_off"] = None
        self._pin_fails = 0
        self._pin_locked_until = 0.0
        self._changed()

    # ------------------------------------------------------------------ ✏️ Ändern
    def find(self, kind: str, ref: str) -> dict[str, Any] | None:
        key = LIST_KINDS[kind]
        ref_l = str(ref).strip().lower()
        for it in self.data[key]:
            if it["id"] == ref or str(it.get("name", "")).strip().lower() == ref_l:
                return it
        return None

    def apply(self, ops: list[dict[str, Any]], user: str | None = None) -> list[dict[str, Any]]:
        """Mehrere Änderungen auf einmal. Gibt pro Änderung {id, ok, error?} zurück."""
        results = []
        changed = False
        for op in ops:
            oid = str(op.get("op_id") or new_id())
            if oid in self.data["seen"]:
                results.append({"op_id": oid, "ok": True, "duplicate": True})
                continue
            try:
                text = self._describe(op)  # 📜 vorher beschreiben (beim Löschen ist der Name danach weg)
                self._apply_one(op, user)
                changed = True
                results.append({"op_id": oid, "ok": True})
                self._log(op, text, user)
            except HomeAssistantError as err:
                results.append({"op_id": oid, "ok": False, "error": str(err)})
                self._log_error(op, str(err), user)
            except (KeyError, TypeError, ValueError) as err:
                results.append({"op_id": oid, "ok": False, "error": f"ungültig: {err}"})
                self._log_error(op, f"ungültig: {err}", user)
            self.data["seen"].append(oid)
        self.data["seen"] = self.data["seen"][-MAX_SEEN_OPS:]
        if changed:
            self._changed()
        else:
            self._save()
        return results

    # ------------------------------------------------------------------ 📜 Verlauf (wer, wann, was)
    def _eur(self, value: Any) -> str:
        """💱 Betrag mit der eingestellten Währung, deutsch geschrieben: 1.234,50 € · 1.234,50 CHF"""
        try:
            v = float(value)
        except (TypeError, ValueError):
            return "?"
        code = (self.data.get("settings") or {}).get("currency") or "EUR"
        sym = CURRENCIES.get(code, code)
        return f"{v:,.2f} {sym}".replace(",", "X").replace(".", ",").replace("X", ".")

    def _name(self, kind: str, ref: Any) -> str:
        if kind in LIST_KINDS and ref is not None:
            it = self.find(kind, str(ref))  # findet auch über den Namen
            return str((it or {}).get("name") or ref)
        for it in self.data.get("bookings") or []:
            if it.get("id") == ref:
                return str(it.get("name") or "")
        return str(ref or "")

    def _describe(self, op: dict[str, Any]) -> str | None:
        """📜 Ein Satz für den Verlauf, z. B. „✅ Miete abgehakt“. None = nicht merken."""
        t = str(op.get("type") or "")
        on = op.get("value", True) is not False
        what = {"posten": "Fixkosten", "einnahme": "Einnahme", "topf": "Topf", "stand": "Offener Stand", "konto": "Konto", "gruppe": "Gruppe"}
        kind, _, verb = t.partition("_")
        if kind in what and verb == "save":
            item = op.get("item") or {}
            name = item.get("name") or self._name(kind, item.get("id"))
            old = self.find(kind, item["id"]) if item.get("id") else None
            price = ""
            if kind == "posten" and old is not None and "amount" in item:
                before, after = float(old.get("amount", 0) or 0), abs(parse_money(item.get("amount", 0)))
                if before > 0 and round(before, 2) != round(after, 2):
                    price = f" ({'📈' if after > before else '📉'} {self._eur(before)} → {self._eur(after)})"
            return f"✏️ {what[kind]} „{name}“ {'geändert' if old else 'neu'}{price}"
        if kind in what and verb == "delete":
            return f"🗑️ {what[kind]} „{self._name(kind, op.get('id'))}“ gelöscht"
        if t == "paid":
            return f"{'✅' if on else '⭕'} „{self._name('posten', op.get('id'))}“ {'abgehakt' if on else 'Haken weg'}"
        if t == "received":
            return f"{'💵' if on else '⭕'} „{self._name('einnahme', op.get('id'))}“ {'ist da' if on else 'doch nicht da'}"
        if t == "posten_month":
            name = self._name("posten", op.get("id"))
            raw = op.get("amount")
            if raw is None or str(raw).strip() == "":
                return f"💶 „{name}“ diesen Monat wieder zum normalen Preis"
            return f"💶 „{name}“ nur diesen Monat: {self._eur(abs(parse_money(raw)))}"
        if t == "posten_skip":
            return f"{'⏭️' if op.get('value', True) else '▶️'} „{self._name('posten', op.get('id'))}“ {'diesen Monat ausgesetzt' if op.get('value', True) else 'wird diesen Monat doch abgebucht'}"
        if t == "reset_checks":
            scope = op.get("scope")
            if op.get("new_month"):
                return f"🗓️ Neuen Monat {MONTH_NAMES_DE[int(next_month_key(self.data['month'] or month_key(dt_util.now()))[5:7]) - 1]} gestartet (Fixkosten-Haken, Sonderpreise und Aussetzen zurückgesetzt)"
            return "↩️ Fixkosten-Haken, Sonderpreise und Aussetzen zurückgesetzt" if scope == "paid" else "↩️ Einnahmen-Haken zurückgesetzt" if scope == "received" else "↩️ Alle Haken, Sonderpreise und Aussetzen zurückgesetzt"
        if t == "konto" and "balance" in op:
            return f"🏦 Kontostand {self._eur(parse_money(op['balance']))}"
        if t == "booking_add":
            return f"💳 Ausgabe „{str(op.get('name') or 'Ausgabe').strip()[:60]}“ {self._eur(parse_money(op.get('amount', 0)))}"
        if t == "booking_clear":
            return f"{'✓' if on else '⭕'} „{self._name('booking', op.get('id'))}“ {'abgebucht' if on else 'doch nicht abgebucht'}"
        if t == "booking_edit":
            return f"✏️ Ausgabe „{op.get('name') or self._name('booking', op.get('id'))}“ geändert"
        if t == "booking_delete":
            return f"🗑️ Ausgabe „{self._name('booking', op.get('id'))}“ gelöscht"
        if t in ("topf_take", "topf_return"):
            amount = self._eur(abs(parse_money(op.get("amount", 0))))
            pot = self._name("topf", op.get("id"))
            return f"🐷 {amount} aus „{pot}“ genommen" if t == "topf_take" else f"🐷 {amount} in „{pot}“ zurückgelegt"
        if t == "topf_move":
            if op.get("to") == "bar":
                return f"💶 {self._eur(abs(parse_money(op.get('amount', 0))))} bar aus „{self._name('topf', op.get('id'))}“"
            to = "Konto" if op.get("to") == "konto" else self._name("topf", op.get("to"))
            return f"🔀 {self._eur(abs(parse_money(op.get('amount', 0))))} von „{self._name('topf', op.get('id'))}“ nach „{to}“ umgebucht"
        if t == "topf_keep":
            return f"🐷 „{self._name('topf', op.get('id'))}“: Geliehenes bleibt weg"
        if t == "restore":
            return f"↩️ „{(op.get('item') or {}).get('name') or ''}“ zurückgeholt"
        if t == "order":
            return "⠿ Reihenfolge geändert"
        if t == "sort_day":
            return "📅 Nach Tag sortiert"
        if t == "settings":
            return "⚙️ Einstellungen geändert"
        return None

    def _log(self, op: dict[str, Any], text: str | None, user: str | None) -> None:
        if not text or self.data["settings"].get("log_on", True) is False:
            return
        ts = int(op.get("ts") or dt_util.utcnow().timestamp() * 1000)
        log = self.data.setdefault("log", [])
        log.append({"ts": ts, "by": user, "text": text[:120]})
        self.data["log"] = log[-MAX_LOG:]

    # ------------------------------------------------------------------ 🩺 Gesundheit
    def _log_error(self, op: dict[str, Any], error: str, user: str | None) -> None:
        """🐞 Merkt sich, was nicht geklappt hat (ohne Beträge oder Namen – nur Art und Fehler)."""
        self.errors.append({"ts": int(dt_util.utcnow().timestamp() * 1000), "type": str(op.get("type"))[:40], "error": error[:200], "by": user})
        self.errors = self.errors[-50:]

    def clear_errors(self) -> None:
        self.errors = []

    def health(self) -> dict[str, Any]:
        """📊 Speicher und Umfang (für ⚙️ → Gesundheit)."""
        size = len(json.dumps(self.data, ensure_ascii=False).encode("utf-8"))
        counts = {k: len(self.data.get(k) or []) for k in ("groups", "posten", "einnahmen", "toepfe", "staende", "konten", "bookings", "history", "log")}
        return {"errors": list(reversed(self.errors)), "size": size, "counts": counts, "seen": len(self.data.get("seen") or [])}

    def factory_reset(self) -> None:
        """💣 Werkseinstellungen: alles zurück auf Anfang – nur die PIN bleibt."""
        pin, pin_off = self.data.get("pin"), self.data.get("pin_off")
        self.data = _empty()
        self.data["pin"], self.data["pin_off"] = pin, pin_off
        self.data["month"] = month_key(dt_util.now())
        self.errors = []
        self.hass.async_add_executor_job(self._beleg_remove_all)  # 📎 alle Beleg-Fotos dieses Buchs weg
        self._changed()

    # ------------------------------------------------------------------ 📎 Beleg-Fotos (liegen als Datei neben der Konfiguration, nie öffentlich)
    def _beleg_dir(self) -> Path:
        return Path(self.hass.config.path(BELEG_DIR)) / (self.entry_id or "fixkosten")

    def _beleg_path(self, posten_id: str, ext: str = "jpg") -> Path:
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", str(posten_id)):
            raise HomeAssistantError("Ungültiger Posten")
        return self._beleg_dir() / f"{posten_id}.{ext}"

    @staticmethod
    def _beleg_ext(beleg: dict[str, Any] | None) -> str:
        return "pdf" if (beleg or {}).get("type") == "pdf" else "jpg"  # 📄 PDF als .pdf, Fotos (jpeg/png/webp) wie bisher als .jpg

    def _beleg_remove(self, posten_id: str) -> None:
        try:
            for ext in ("jpg", "pdf"):  # egal was es war: beides weg
                self._beleg_path(posten_id, ext).unlink(missing_ok=True)
        except (OSError, HomeAssistantError) as err:
            _LOGGER.warning("Fixkosten: Beleg-Foto %s nicht gelöscht: %s", posten_id, err)

    def _beleg_remove_all(self) -> None:
        folder = self._beleg_dir()
        if folder.is_dir():
            for f in [*folder.glob("*.jpg"), *folder.glob("*.pdf")]:
                f.unlink(missing_ok=True)

    async def async_beleg_set(self, posten_id: str, data_url: str, user: str | None = None) -> dict[str, Any]:
        """📎 Foto (data:image/…;base64,…) oder 📄 PDF (data:application/pdf;base64,…) an einen Posten hängen – ersetzt ein altes."""
        item = self.find("posten", posten_id)
        if item is None:
            raise HomeAssistantError("Den Posten gibt es nicht (mehr)")
        head, _, b64 = str(data_url or "").partition(",")
        kind = re.fullmatch(r"data:(?:image/(jpeg|png|webp)|application/(pdf));base64", head)
        if not kind:
            raise HomeAssistantError("Nur Fotos (JPG, PNG, WebP) oder PDF")
        typ = kind.group(1) or kind.group(2)
        try:
            raw = base64.b64decode(b64, validate=True)
        except (binascii.Error, ValueError) as err:
            raise HomeAssistantError("Das Foto ist kaputt") from err
        if not raw or len(raw) > MAX_BELEG_BYTES:
            raise HomeAssistantError(f"Die Datei ist zu groß (höchstens {MAX_BELEG_BYTES / 1_000_000:.1f} MB)".replace(".", ","))
        if typ == "pdf":
            if raw[:5] != b"%PDF-":
                raise HomeAssistantError("Das ist keine PDF")
        elif not (raw[:3] == b"\xff\xd8\xff" or raw[:8] == b"\x89PNG\r\n\x1a\n" or (raw[:4] == b"RIFF" and raw[8:12] == b"WEBP")):
            raise HomeAssistantError("Das ist kein Foto")
        meta = {"ts": int(dt_util.utcnow().timestamp() * 1000), "size": len(raw), "type": typ}
        path = self._beleg_path(item["id"], self._beleg_ext(meta))
        other = self._beleg_path(item["id"], "jpg" if typ == "pdf" else "pdf")

        def _write() -> None:
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_suffix(".tmp")
            tmp.write_bytes(raw)
            tmp.replace(path)
            other.unlink(missing_ok=True)  # Foto durch PDF ersetzt (oder andersrum) = alte Datei weg

        await self.hass.async_add_executor_job(_write)
        item["beleg"] = meta
        self._log({"type": "beleg"}, f"{'📄 Beleg-PDF' if typ == 'pdf' else '📎 Beleg-Foto'} an „{item['name']}“", user)
        self._changed()
        return item["beleg"]

    async def async_beleg_get(self, posten_id: str) -> str:
        """📎 Foto als data-URL zurück (nur über die angemeldete Verbindung, nie als offene Adresse)."""
        item = self.find("posten", posten_id)
        if item is None or not item.get("beleg"):
            raise HomeAssistantError("Kein Beleg-Foto da")
        path = self._beleg_path(item["id"], self._beleg_ext(item["beleg"]))
        try:
            raw = await self.hass.async_add_executor_job(path.read_bytes)
        except OSError as err:
            raise HomeAssistantError("Der Beleg fehlt auf der Festplatte") from err
        typ = item["beleg"].get("type") or "jpeg"
        return f"data:{'application/pdf' if typ == 'pdf' else 'image/' + typ};base64," + base64.b64encode(raw).decode("ascii")

    async def async_beleg_delete(self, posten_id: str, user: str | None = None) -> None:
        item = self.find("posten", posten_id)
        if item is None:
            return
        await self.hass.async_add_executor_job(self._beleg_remove, item["id"])
        if item.pop("beleg", None) is not None:
            self._log({"type": "beleg"}, f"📎 Beleg von „{item['name']}“ entfernt", user)
            self._changed()

    def _apply_one(self, op: dict[str, Any], user: str | None) -> None:
        t = op.get("type")
        ts = int(op.get("ts") or dt_util.utcnow().timestamp() * 1000)
        d = self.data

        if t in ("posten_save", "einnahme_save", "topf_save", "stand_save", "konto_save", "gruppe_save"):
            kind = t.split("_")[0]
            self._save_item(kind, op.get("item") or {}, ts)
        elif t in ("posten_delete", "einnahme_delete", "topf_delete", "stand_delete", "konto_delete", "gruppe_delete"):
            kind = t.split("_")[0]
            key = LIST_KINDS[kind]
            item = self.find(kind, op["id"])
            if item is None:
                return  # schon weg – kein Fehler (kann beim Nachschicken passieren)
            if kind == "gruppe" and len(d["groups"]) <= 1:
                raise HomeAssistantError("Die letzte Gruppe kann nicht gelöscht werden")
            d[key] = [x for x in d[key] if x["id"] != item["id"]]
            if kind == "gruppe":
                fallback = d["groups"][0]["id"]
                for p in d["posten"]:
                    if p.get("group") == item["id"]:
                        p["group"] = fallback
            d["paid"].pop(item["id"], None)
            d["received"].pop(item["id"], None)
            d["month_price"].pop(item["id"], None)
            d["skip"].pop(item["id"], None)
            d["overdue"].pop(item["id"], None)
            d["overdue_sum"].pop(item["id"], None)
            if kind == "posten" and item.get("beleg"):
                self.hass.async_add_executor_job(self._beleg_remove, item["id"])  # 📎 Foto mit weg
        elif t in ("paid", "received"):
            kind = "posten" if t == "paid" else "einnahme"
            item = self.find(kind, op["id"])
            if item is None:
                raise HomeAssistantError(f"„{op['id']}“ gibt es nicht")
            if op.get("month") and op["month"] != d["month"]:
                return  # Haken aus dem letzten Monat (offline gesetzt) – im neuen Monat nicht mehr gültig
            store = d[t]
            old = store.get(item["id"])
            if old and old.get("ts", 0) > ts:
                return  # neuere Änderung ist schon da
            store[item["id"]] = {"paid": bool(op.get("value", True)), "ts": ts, "by": user}
        elif t == "posten_month":  # 💶 Preis nur für diesen Monat (leer = wieder der gespeicherte Preis)
            item = self.find("posten", op.get("id"))
            if item is None:
                raise HomeAssistantError(f"„{op.get('id')}“ gibt es nicht")
            if op.get("month") and op["month"] != d["month"]:
                return  # offline im alten Monat geändert – gilt im neuen Monat nicht mehr
            raw = op.get("amount")
            if raw is None or str(raw).strip() == "":
                d["month_price"].pop(item["id"], None)
            else:
                d["month_price"][item["id"]] = abs(parse_money(raw))
        elif t == "posten_skip":  # ⏭️ Diesen Monat aussetzen (value False = doch abbuchen)
            item = self.find("posten", op.get("id"))
            if item is None:
                raise HomeAssistantError(f"„{op.get('id')}“ gibt es nicht")
            if op.get("month") and op["month"] != d["month"]:
                return  # offline im alten Monat geändert – gilt im neuen Monat nicht mehr
            if op.get("value", True):
                d["skip"][item["id"]] = ts
            else:
                d["skip"].pop(item["id"], None)
        elif t == "reset_checks":  # ↩️ scope „paid“ = nur Fixkosten, „received“ = nur Einnahmen, ohne = beides
            scope = op.get("scope")
            if op.get("new_month"):  # 🗓️ „Neuen Monat starten“ (Gehaltstag): ab dem 20., nur einmal pro Monat
                now = dt_util.now()
                if self.month_ahead():
                    raise HomeAssistantError("Der nächste Monat läuft schon – einmal pro Monat reicht")
                if now.day < NEW_MONTH_FROM_DAY:
                    raise HomeAssistantError(f"Neuen Monat starten geht erst ab dem {NEW_MONTH_FROM_DAY}.")
                self._roll_month(next_month_key(d["month"] or month_key(now)), by_hand=True)
            else:
                if scope != "received":
                    d["paid"] = {}
                    d["month_price"] = {}  # 💶 wie am Monatsanfang: Sonderpreise weg, wieder der gespeicherte Preis (Marco)
                    d["skip"] = {}  # ⏭️ „Diesen Monat aussetzen“ auch weg
                    d["reset_day"] = 0 if self.month_ahead() else dt_util.now().day  # ↩️ ab heute frisch: Posten bis heute warnen diesen Monat nicht mehr
                if scope != "paid":
                    d["received"] = {}
        elif t == "konto":
            if "balance" in op:
                d["konto"]["balance"] = parse_money(op["balance"])
                d["konto"]["updated"] = ts
        elif t == "booking_add":
            amount = parse_money(op["amount"])
            if amount == 0:
                raise HomeAssistantError("Betrag fehlt")
            name = str(op.get("name") or "Ausgabe").strip()[:60]
            when = dt_util.as_local(dt_util.utc_from_timestamp(ts / 1000))
            bmonth = max(month_key(when), str(d["month"] or ""))  # 🗓️ nach „Neuen Monat starten“ zählt sie schon zum neuen Monat
            d["bookings"].append({"id": str(op.get("op_id") or new_id()), "name": name, "amount": amount,
                                  "ts": ts, "month": bmonth, "by": user, "cleared": False})
        elif t == "booking_clear":  # ✅ ist jetzt auf dem Konto abgebucht
            for b in d["bookings"]:
                if b["id"] == op["id"]:
                    b["cleared"] = bool(op.get("value", True))
        elif t == "booking_edit":  # ✏️ Name/Betrag nachträglich ändern
            for b in d["bookings"]:
                if b["id"] == op["id"]:
                    if "name" in op:
                        b["name"] = str(op.get("name") or "Ausgabe").strip()[:60]
                    if "amount" in op:
                        amount = parse_money(op["amount"])
                        if amount == 0:
                            raise HomeAssistantError("Betrag fehlt")
                        b["amount"] = amount
        elif t in ("topf_take", "topf_return"):  # 🐷 Geld aus dem Topf nehmen / wieder zurücklegen
            amount = abs(parse_money(op.get("amount", 0)))
            if amount == 0:
                raise HomeAssistantError("Betrag fehlt")
            pot = next((x for x in d["toepfe"] if x["id"] == op.get("id")), None)
            if pot is None:
                raise HomeAssistantError("Topf nicht gefunden")
            lent = float(pot.get("lent", 0) or 0)
            pot["updated"] = ts  # 📅 Datum der letzten Änderung (steht auch im CSV)
            if t == "topf_take":
                pot["amount"] = round(float(pot["amount"]) - amount, 2)
                pot["lent"] = round(lent + amount, 2)
            else:
                pot["amount"] = round(float(pot["amount"]) + amount, 2)
                pot["lent"] = round(max(0.0, lent - amount), 2)
        elif t == "topf_move":  # 🔀 Umbuchen: Geld von einem Topf in einen anderen (Konto und „Verfügbar“ bleiben gleich)
            amount = abs(parse_money(op.get("amount", 0)))
            if amount == 0:
                raise HomeAssistantError("Betrag fehlt")
            src = self._pot(op.get("id"))
            if src is None:
                raise HomeAssistantError("Topf nicht gefunden")
            if op.get("to") == "konto":  # 🏦 aufs Konto: Topf kleiner, Kontostand (und damit „Verfügbar“) größer – endgültig, nicht „geliehen“
                src["amount"] = round(float(src["amount"]) - amount, 2)
                src["updated"] = ts
                d["konto"]["balance"] = round(float(d["konto"].get("balance", 0) or 0) + amount, 2)
                return
            if op.get("to") == "bar":  # 💶 1.0.7-beta.5: bar rausnehmen – Topf kleiner, Kontostand bleibt (das Geld ist in der Hand)
                src["amount"] = round(float(src["amount"]) - amount, 2)
                src["updated"] = ts
                return
            dst = self._pot(op.get("to"))
            if dst is None:
                raise HomeAssistantError("Topf nicht gefunden")
            if src is dst:
                raise HomeAssistantError("Bitte einen anderen Topf wählen")
            src["amount"] = round(float(src["amount"]) - amount, 2)
            dst["amount"] = round(float(dst["amount"]) + amount, 2)
            src["updated"] = dst["updated"] = ts
        elif t == "topf_keep":  # 🐷 Geliehenes doch nicht zurücklegen: nur der orange Zettel geht weg (der Topf ist schon kleiner)
            pot = next((x for x in d["toepfe"] if x["id"] == op.get("id")), None)
            if pot is None:
                raise HomeAssistantError("Topf nicht gefunden")
            pot["lent"] = 0.0
            pot["updated"] = ts  # 📅 Datum der letzten Änderung
        elif t == "booking_delete":
            d["bookings"] = [b for b in d["bookings"] if b["id"] != op["id"]]
        elif t == "restore":  # ↩️ Rückgängig nach dem Löschen: Eintrag kommt an seinen alten Platz zurück
            kind = op.get("kind")
            key = "bookings" if kind == "booking" else LIST_KINDS.get(kind)
            item = op.get("item") or {}
            if not key or kind == "gruppe" or not isinstance(item, dict) or not item.get("id"):
                raise HomeAssistantError("Das kann man nicht zurückholen")
            if not any(x["id"] == item["id"] for x in d[key]):
                idx = max(0, min(int(op.get("index", len(d[key]))), len(d[key])))
                d[key].insert(idx, dict(item))
        elif t == "sort_day":  # 📅 Knopf „Nach Tag sortieren“ (Posten: jede Gruppe für sich)
            kind = op.get("kind")
            if kind not in ("posten", "einnahme"):
                raise HomeAssistantError("Diese Liste kann man nicht nach Tag sortieren")
            self._sort_by_day(LIST_KINDS[kind])
        elif t == "order":  # ⠿ Reihenfolge per Ziehen (Posten auch in eine andere Gruppe)
            kind = op.get("kind")
            if kind not in LIST_KINDS:
                raise HomeAssistantError("Diese Liste kann man nicht sortieren")
            key = LIST_KINDS[kind]
            pos = {str(i): n for n, i in enumerate(op.get("ids") or [])}
            d[key].sort(key=lambda x: pos.get(x["id"], len(pos)))  # Unbekannte bleiben hinten, in alter Reihenfolge
            if kind == "posten":
                known = {g["id"] for g in d["groups"]}
                for it in d[key]:
                    gid = (op.get("groups") or {}).get(it["id"])
                    if gid in known:
                        it["group"] = gid
        elif t == "settings":
            s = op.get("settings") or {}
            if "reset_checks" in s:
                d["settings"]["reset_checks"] = bool(s["reset_checks"])
            if "quick" in s:  # ⚡ Schnellknöpfe für Ausgaben
                d["settings"]["quick"] = [str(x).strip()[:30] for x in s["quick"] if str(x).strip()][:16]
            if isinstance(s.get("quick_colors"), dict):  # 🎨 selbst gewählte Farben je Schnellknopf (Name klein → #rrggbb)
                d["settings"]["quick_colors"] = {str(k).strip().lower()[:30]: v for k, v in list(s["quick_colors"].items())[:32]
                                                 if isinstance(v, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", v)}
            if isinstance(s.get("quick_icons"), dict):  # ⚡ Symbol je Schnellknopf (Name klein → mdi:…)
                d["settings"]["quick_icons"] = {str(k).strip().lower()[:30]: v for k, v in list(s["quick_icons"].items())[:32]
                                                if isinstance(v, str) and re.fullmatch(r"mdi:[a-z0-9-]{1,60}", v)}
            if isinstance(s.get("quick_budgets"), dict):  # 🎯 Monats-Budget je Schnellknopf (Name klein → Betrag, 0 = keins)
                budgets = {}
                for k, v in list(s["quick_budgets"].items())[:32]:
                    amount = abs(parse_money(v))
                    if amount > 0:
                        budgets[str(k).strip().lower()[:30]] = round(amount, 2)
                d["settings"]["quick_budgets"] = budgets
            if "debts_subtract" in s:
                d["settings"]["debts_subtract"] = bool(s["debts_subtract"])
            if "warn_enabled" in s:  # 🔕 Warnung an/aus
                d["settings"]["warn_enabled"] = bool(s["warn_enabled"])
            if "warn_below" in s:
                d["settings"]["warn_below"] = parse_money(s["warn_below"])
            if "currency" in s:  # 💱 Währung
                code = str(s["currency"] or "").upper().strip()
                if code not in CURRENCIES:
                    raise HomeAssistantError(f"Währung „{s['currency']}“ kenne ich nicht")
                d["settings"]["currency"] = code
            for flag in ("log_on", "labels", "mascot", "veil", "lock_all", "show_by", "late_on", "cancel_on", "plan_income"):  # 📜 🔤 🐷 einfache Schalter
                if flag in s:
                    d["settings"][flag] = bool(s[flag])
            if isinstance(s.get("view"), dict):  # 👁️ Abschnitte ein-/ausblenden (für alle)
                view = dict(d["settings"].get("view") or {})
                for k, v in s["view"].items():
                    if k in VIEW_KEYS:
                        view[k] = bool(v)
                d["settings"]["view"] = view
        elif t == "log_clear":  # 🧹 Verlauf leeren
            d["log"] = []
        else:
            raise HomeAssistantError(f"Unbekannte Änderung „{t}“")

    def _pot(self, ref: Any) -> dict[str, Any] | None:
        """🐷 Topf über seine id finden (oder None)."""
        return next((x for x in self.data["toepfe"] if x["id"] == ref), None) if ref else None

    def _save_item(self, kind: str, item: dict[str, Any], ts: int) -> dict[str, Any]:
        key = LIST_KINDS[kind]
        name = str(item.get("name", "")).strip()[:60]
        existing = None
        if item.get("id"):
            existing = next((x for x in self.data[key] if x["id"] == item["id"]), None)
        if existing is None and not name:
            raise HomeAssistantError("Name fehlt")
        target = existing or {"id": str(item.get("id") or new_id())}
        old_day, old_group = target.get("day"), target.get("group")
        if name:
            target["name"] = name
        if kind == "konto":
            if "iban" in item or existing is None:
                target["iban"] = format_iban(item.get("iban", ""))
            if "note" in item:
                target["note"] = str(item["note"] or "")[:100]
        elif kind == "gruppe":
            if "start_day" in item:
                day = int(item["start_day"])
                if not 1 <= day <= 28:
                    raise HomeAssistantError("Starttag muss zwischen 1 und 28 liegen")
                target["start_day"] = day
            target.setdefault("start_day", 1)
        else:
            if "amount" in item or existing is None:
                new_amount = abs(parse_money(item.get("amount", 0)))
                old_amount = float(target.get("amount", 0) or 0)
                if kind == "posten" and existing is not None and old_amount > 0 and round(new_amount, 2) != round(old_amount, 2):
                    # 📈 Preis-Verlauf: jede dauerhafte Preisänderung merken (nicht „nur diesen Monat“), die letzten MAX_PRICES
                    prices = list(target.get("prices") or [])
                    prices.append({"ts": ts, "old": round(old_amount, 2), "new": round(new_amount, 2)})
                    target["prices"] = prices[-MAX_PRICES:]
                target["amount"] = new_amount
            if kind == "topf":
                target["updated"] = ts
            elif kind == "stand":  # 📅 Datum ist änderbar: „date“ (JJJJ-MM-TT) setzt es, sonst bleibt es (neu = heute)
                day = str(item.get("date") or "").strip()
                if day:
                    try:
                        when = datetime.strptime(day, "%Y-%m-%d").replace(tzinfo=dt_util.DEFAULT_TIME_ZONE)
                    except ValueError as err:
                        raise HomeAssistantError("Datum stimmt nicht") from err
                    target["updated"] = int(when.timestamp() * 1000)
                elif not target.get("updated"):
                    target["updated"] = ts
            if kind in ("topf", "stand"):
                if kind == "stand" and ("dir" in item or existing is None):  # 💚 „Ich bekomme“ oder 🧾 „Ich muss zahlen“
                    target["dir"] = "get" if item.get("dir") == "get" else "pay"
                if "note" in item:
                    target["note"] = str(item["note"] or "")[:200]
            else:
                if "pay" in item or existing is None:
                    pay = str(item.get("pay") or "keine").lower()
                    target["pay"] = PAY_SHORT.get(pay, pay if pay in PAY_TYPES else "keine")
                if "note" in item:
                    target["note"] = str(item["note"] or "")[:200]
                if "active" in item or existing is None:
                    target["active"] = bool(item.get("active", True))
                if "months" in item or existing is None:
                    months = item.get("months") or []
                    target["months"] = sorted({int(m) for m in months if 1 <= int(m) <= 12})
                if kind == "posten" and ("group" in item or existing is None):
                    target["group"] = self._group_ref(item.get("group"))
                if kind in ("posten", "einnahme") and "day" in item:  # 📅 fester Tag (freiwillig): Abbuchung bzw. Geld kommt (1.0.7-beta.3 auch Einnahmen)
                    day = int(item["day"]) if str(item["day"] or "").strip() else None
                    if day is not None and not 1 <= day <= 31:
                        raise HomeAssistantError("Fester Tag muss zwischen 1 und 31 liegen")
                    target["day"] = day
                if kind == "posten" and "until" in item:  # 💳 Raten bis (JJJJ-MM, leer = keine Raten)
                    until = str(item["until"] or "").strip()
                    if until and not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", until):
                        raise HomeAssistantError("Raten bis: Monat als JJJJ-MM")
                    target["until"] = until or None
                if kind == "posten" and "contract_end" in item:  # ⏰ Vertrag läuft bis (JJJJ-MM-TT, leer = kein Wecker)
                    end = str(item["contract_end"] or "").strip()
                    if end:
                        try:
                            date.fromisoformat(end)
                        except ValueError as err:
                            raise HomeAssistantError("Läuft bis: Datum als JJJJ-MM-TT") from err
                    target["contract_end"] = end or None
                for fld, top in (("notice", 24), ("renew", 36)):  # ⏰ Kündigungsfrist / Verlängerung in Monaten
                    if kind == "posten" and fld in item:
                        raw = str(item[fld] if item[fld] is not None else "").strip()
                        val = int(raw) if raw else None
                        if val is not None and not 0 <= val <= top:
                            raise HomeAssistantError(f"{'Kündigungsfrist' if fld == 'notice' else 'Verlängerung'}: 0 bis {top} Monate")
                        target[fld] = val
                if kind == "posten" and "cancelled" in item:  # ✂️ schon gekündigt = kein Wecker, nach Laufzeit-Ende zählt er nicht mehr
                    target["cancelled"] = bool(item["cancelled"])
                if kind == "einnahme" and "date" in item:  # 📅 nur Info, z. B. „30.01.2026“ oder „monatlich am 1.“
                    target["date"] = str(item["date"] or "")[:30]
        if existing is None:
            self.data[key].append(target)
        if kind in ("posten", "einnahme") and "day" in item and (existing is None or target.get("day") != old_day or target.get("group") != old_group):
            self._sort_by_day(key, target.get("group") if kind == "posten" else None, None if target.get("day") else target["id"])  # 📅 Tag gespeichert = an die richtige Stelle (ohne Tag hinten)
        return target

    def _group_ref(self, ref: Any) -> str:
        """Gruppe per id, Name oder Starttag („15“) finden – sonst die erste."""
        groups = self.data["groups"]
        if ref in (None, ""):
            return groups[0]["id"]
        s = str(ref).strip().strip('"').lower()
        for g in groups:
            if g["id"] == ref or g["name"].lower() == s:
                return g["id"]
        digits = re.sub(r"\D", "", s)
        if digits:
            day = int(digits)
            for g in groups:
                if int(g.get("start_day", 1)) == day:
                    return g["id"]
            if 1 <= day <= 28:  # neue Gruppe „ab dem X.“
                g = {"id": new_id(), "name": f"ab dem {day}.", "start_day": day}
                groups.append(g)
                return g["id"]
        return groups[0]["id"]

    # ------------------------------------------------------------------ 📥 CSV-Import
    def import_csv(self, text: str, replace: bool = False) -> dict[str, int]:
        """Spalten: Typ;Name;Betrag;Gruppe/Datum;Zahlart;Notiz (Typ = ausgabe | einnahme | topf | stand | forderung | iban | kontostand). Kopfzeile optional.

        Bei Einnahmen steht in Spalte 4 ein Datum als Info (Einnahmen sind nur Info, sie ändern „Verfügbar“ nicht)."""
        if not text or not text.strip():
            raise HomeAssistantError("Die CSV-Datei ist leer")
        sample = text[:2000]
        if "\t" in sample and ";" not in sample:
            delim = "\t"
        else:
            delim = ";" if sample.count(";") >= sample.count(",") else ","
        rows = list(csv.reader(io.StringIO(text.lstrip("﻿")), delimiter=delim))
        counts = {"ausgaben": 0, "einnahmen": 0, "toepfe": 0, "staende": 0, "konten": 0, "kontostand": 0, "uebersprungen": 0}
        if replace:
            self.data["posten"], self.data["einnahmen"], self.data["toepfe"], self.data["staende"] = [], [], [], []
            self.data["paid"], self.data["received"], self.data["month_price"], self.data["skip"] = {}, {}, {}, {}
            self.hass.async_add_executor_job(self._beleg_remove_all)  # 📎 alte Beleg-Fotos gehören zu den alten Posten
        ts = int(dt_util.utcnow().timestamp() * 1000)
        kinds = {"ausgabe": "posten", "ausgaben": "posten", "posten": "posten", "fix": "posten",
                 "einnahme": "einnahme", "einnahmen": "einnahme", "topf": "topf", "toepfe": "topf", "töpfe": "topf", "iban": "konto", "bankkonto": "konto",
                 "stand": "stand", "offen": "stand", "staende": "stand", "stände": "stand", "schulden": "stand",
                 "forderung": "stand", "forderungen": "stand", "bekomme": "stand", "guthaben": "stand"}
        for row in rows:
            cells = [c.strip() for c in row] + [""] * 6
            typ = cells[0].lower()
            if not any(cells) or typ in ("typ", "type") or typ.startswith("#"):
                continue
            if typ in ("kontostand", "saldo"):  # 🏦 Kontostand (mit Vorzeichen, darf auch mal im Minus sein)
                try:
                    self.data["konto"]["balance"] = parse_money(cells[2])
                except HomeAssistantError:
                    counts["uebersprungen"] += 1
                    continue
                self.data["konto"]["updated"] = ts
                counts["kontostand"] += 1
                continue
            kind = kinds.get(typ)
            if kind is None or not cells[1]:
                counts["uebersprungen"] += 1
                continue
            try:
                amount = abs(parse_money(cells[2])) if kind != "konto" else 0.0
            except HomeAssistantError:
                counts["uebersprungen"] += 1
                continue
            item: dict[str, Any] = {"name": cells[1], "amount": amount}
            if kind == "posten":
                item.update(group=cells[3], pay=cells[4], note=cells[5])
            elif kind == "stand":
                item.update(note=cells[5], dir="get" if typ in ("forderung", "forderungen", "bekomme", "guthaben") else "pay")
            elif kind == "konto":
                item = {"name": cells[1], "iban": cells[2], "note": cells[5] or cells[3]}
            elif kind == "einnahme":
                item.update(date=cells[3], pay=cells[4], note=cells[5])
            same = self.find(kind, cells[1])
            if same is not None:
                item["id"] = same["id"]
            saved = self._save_item(kind, item, ts)
            if kind in ("topf", "stand") and cells[3]:  # 📅 Datum aus Spalte 4 (TT.MM.JJJJ) behalten
                try:
                    day = datetime.strptime(cells[3], "%d.%m.%Y").replace(tzinfo=dt_util.DEFAULT_TIME_ZONE)
                    saved["updated"] = int(day.timestamp() * 1000)
                except ValueError:
                    pass
            counts[{"posten": "ausgaben", "einnahme": "einnahmen", "topf": "toepfe", "stand": "staende", "konto": "konten"}[kind]] += 1
        self._changed()
        return counts
