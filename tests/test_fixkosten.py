"""Tests für die Fixkosten (echtes Home Assistant im Testmodus). Nur ausgedachte Beispielzahlen!"""

from datetime import datetime
from unittest.mock import patch

import pytest
from freezegun.api import FrozenDateTimeFactory
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util

from custom_components.fixkosten.const import DOMAIN
from custom_components.fixkosten.manager import format_iban, parse_money

TZ = "Europe/Berlin"

CSV = """Typ;Name;Betrag;Gruppe/Datum;Zahlart;Notiz
ausgabe;Miete;-800,00 €;1;d;
ausgabe;Strom;65,00;1;ü;
ausgabe;Handyvertrag;45,00;15;ü;
ausgabe;Kfz-Steuer;120,00;15;ü;nur im März
einnahme;Lohn;2.400,00 €;30.01.2026;ü;
topf;Sparkonto;1.000,00;;;
topf;Bargeld zu Hause;150,00;;;
stand;Kumpel Tim;40,00;;;Pizza
iban;Girokonto;de00 1234 5678 9012 3456 78;;;BLZ 12345678
"""


@pytest.fixture
async def setup(hass: HomeAssistant, freezer: FrozenDateTimeFactory):
    await hass.config.async_set_time_zone(TZ)
    freezer.move_to(datetime(2026, 11, 10, 12, 0, tzinfo=dt_util.get_time_zone(TZ)))
    assert await async_setup_component(hass, "http", {})
    hass.config.components.update({"frontend", "lovelace"})
    entry = MockConfigEntry(domain=DOMAIN, title="Fixkosten", options={"sidebar": False})
    entry.add_to_hass(hass)
    with patch("custom_components.fixkosten.frontend.add_extra_js_url"):
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
    return entry


def mgr(hass):
    return hass.data[DOMAIN]["manager"]


def test_parse_money():
    assert parse_money("-1.234,56 €") == -1234.56
    assert parse_money("58,29") == 58.29
    assert parse_money("12.5") == 12.5
    assert parse_money("1.000.000") == 1000000
    assert parse_money("") == 0
    assert parse_money(7) == 7
    with pytest.raises(HomeAssistantError):
        parse_money("abc")
    assert format_iban("de00123456789012345678") == "DE00 1234 5678 9012 3456 78"


async def test_import_and_summary(hass, setup):
    m = mgr(hass)
    counts = m.import_csv(CSV)
    assert counts == {"ausgaben": 4, "einnahmen": 1, "toepfe": 2, "staende": 1, "konten": 1, "kontostand": 0, "uebersprungen": 0}
    # Kfz-Steuer gilt jeden Monat (Monate nur über die Karte), Miete ist positiv gespeichert
    assert m.find("posten", "Miete")["amount"] == 800
    assert m.find("posten", "Handyvertrag")["group"] == "g15"
    assert m.find("posten", "Miete")["pay"] == "dauerauftrag"
    assert m.find("einnahme", "Lohn")["date"] == "30.01.2026"
    assert m.find("konto", "Girokonto")["iban"] == "DE00 1234 5678 9012 3456 78"

    m.apply([{"type": "konto", "balance": "1.500,00"}])
    s = m.summary()
    assert s["fix_total"] == 1030 and s["fix_open"] == 1030
    assert s["available"] == 470
    assert s["income_total"] == 2400 and s["surplus"] == 1370
    assert s["total"] == 470 + 1150  # Verfügbar + Töpfe
    assert s["debts"] == 40
    # Am 10.: „ab dem 1.“ ist fällig, „ab dem 15.“ kommt noch
    g = {x["name"]: x for x in s["groups"]}
    assert g["ab dem 1."]["due"] and not g["ab dem 15."]["due"]
    assert s["next"]["name"] == "Miete" and s["next"]["due"]

    # Abhaken → zählt nicht mehr als offen
    m.apply([{"type": "paid", "id": "Miete", "value": True}])
    assert m.summary()["available"] == 1270
    await hass.async_block_till_done()
    assert hass.states.get("sensor.fixkosten_verfuegbar").state == "1270.0"
    assert hass.states.get("sensor.fixkosten_naechste_abbuchung").state == "Strom"
    assert hass.states.get("binary_sensor.fixkosten_warnung").state == "off"

    # Offene Stände nur abziehen, wenn eingeschaltet
    m.apply([{"type": "settings", "settings": {"debts_subtract": True}}])
    assert m.summary()["available"] == 1230


async def test_card_payments_and_offline_replay(hass, setup):
    m = mgr(hass)
    m.import_csv(CSV)
    m.apply([{"type": "konto", "balance": 1500}])
    # 💳 Kartenzahlung zählt sofort ab
    op = {"op_id": "abc123", "type": "booking_add", "name": "Bäckerei", "amount": "5,75", "ts": 1}
    m.apply([op])
    assert m.summary()["available"] == 470 - 5.75
    # Offline-App schickt dieselbe Änderung nochmal → zählt nicht doppelt
    res = m.apply([op])
    assert res[0]["duplicate"]
    assert len(m.data["bookings"]) == 1
    # ✓ abgebucht → fliegt aus der Rechnung, bleibt im Monat
    m.apply([{"type": "booking_clear", "id": "abc123"}])
    assert m.summary()["available"] == 470
    assert m.summary()["bookings_month"] == 5.75 or m.data["bookings"][0]["month"] != m.data["month"]

    # Haken: neuere Uhrzeit gewinnt (zwei Handys)
    m.apply([{"type": "paid", "id": "Strom", "value": True, "ts": 2000}])
    m.apply([{"type": "paid", "id": "Strom", "value": False, "ts": 1000}])
    assert m.data["paid"][m.find("posten", "Strom")["id"]]["paid"] is True
    # Haken aus dem letzten Monat (offline gesetzt) wird ignoriert
    m.apply([{"type": "paid", "id": "Handyvertrag", "value": True, "month": "2026-10"}])
    assert m.find("posten", "Handyvertrag")["id"] not in m.data["paid"]


async def test_month_rollover(hass, setup, freezer):
    m = mgr(hass)
    m.import_csv(CSV)
    m.apply([{"type": "paid", "id": "Miete"}])
    freezer.move_to(datetime(2026, 12, 1, 0, 0, 10, tzinfo=dt_util.get_time_zone(TZ)))
    async_fire_time_changed(hass, dt_util.utcnow())
    m._on_midnight(dt_util.now())
    await hass.async_block_till_done()
    assert m.data["month"] == "2026-12"
    assert m.data["paid"] == {}
    assert m.data["history"][-1]["month"] == "2026-11"
    assert m.data["history"][-1]["fix_paid"] == 800

    # Schalter aus → Haken bleiben stehen
    m.apply([{"type": "settings", "settings": {"reset_checks": False}}, {"type": "paid", "id": "Strom"}])
    freezer.move_to(datetime(2027, 1, 1, 0, 0, 10, tzinfo=dt_util.get_time_zone(TZ)))
    m._on_midnight(dt_util.now())
    assert m.data["month"] == "2027-01"
    assert m.data["paid"]


async def test_new_month_by_hand(hass, setup, freezer):
    """🗓️ „Neuen Monat starten“: ab dem 20. Dezember vorziehen, nur einmal, um Mitternacht nichts doppelt."""
    m = mgr(hass)
    m.import_csv(CSV)
    m.apply([{"type": "posten_save", "item": {"name": "Silvester", "amount": 50, "day": 31, "months": [12]}}])
    before = m.summary()["fix_total"]
    # vor dem 20. geht es nicht
    res = m.apply([{"type": "reset_checks", "scope": "paid", "new_month": True}])
    assert not res[0]["ok"] and m.data["month"] == "2026-11"
    freezer.move_to(datetime(2026, 11, 27, 9, 0, tzinfo=dt_util.get_time_zone(TZ)))
    m.apply([{"type": "paid", "id": "Miete"}, {"type": "einnahme_save", "item": {"name": "Gehalt", "amount": 2000}}])
    m.apply([{"type": "received", "id": "Gehalt", "value": True}])
    res = m.apply([{"type": "reset_checks", "scope": "paid", "new_month": True}])
    assert res[0]["ok"]
    assert m.data["month"] == "2026-12"
    assert m.data["history"][-1]["month"] == "2026-11" and m.data["history"][-1]["fix_paid"] == 800
    assert m.data["paid"] == {} and m.data["received"]  # Einnahmen-Haken bleiben
    assert m.summary()["fix_total"] == before + 50  # Dezember-Posten zählt sofort
    assert m.late_items() == []  # im vorgezogenen Monat fehlt noch nichts
    m.apply([{"type": "booking_add", "name": "Tanken", "amount": 40}])
    assert m.data["bookings"][-1]["month"] == "2026-12"
    # nur einmal pro Monat
    res = m.apply([{"type": "reset_checks", "scope": "paid", "new_month": True}])
    assert not res[0]["ok"] and m.data["month"] == "2026-12"
    # Neustart/Mitternacht im November rollt nicht zurück
    assert m._check_month() is False and m.data["month"] == "2026-12"
    m.apply([{"type": "paid", "id": "Miete"}])
    hist = len(m.data["history"])
    freezer.move_to(datetime(2026, 12, 1, 0, 0, 10, tzinfo=dt_util.get_time_zone(TZ)))
    m._on_midnight(dt_util.now())
    assert m.data["month"] == "2026-12" and len(m.data["history"]) == hist
    assert m.data["paid"]  # Haken vom Gehaltstag bleiben stehen
    # Jahreswechsel
    freezer.move_to(datetime(2026, 12, 28, 9, 0, tzinfo=dt_util.get_time_zone(TZ)))
    assert m.apply([{"type": "reset_checks", "scope": "paid", "new_month": True}])[0]["ok"]
    assert m.data["month"] == "2027-01"


async def test_months_filter_and_groups(hass, setup):
    m = mgr(hass)
    m.apply([{"type": "posten_save", "item": {"name": "Kfz-Steuer", "amount": 120, "group": "15", "months": [3]}}])
    assert m.summary()["fix_total"] == 0  # im November nicht fällig
    m.apply([{"type": "posten_save", "item": {"name": "Zeitung", "amount": 20, "group": "ab dem 20."}}])
    m.apply([{"type": "posten_save", "item": {"name": "Abo", "amount": 5, "group": "20"}}])
    assert any(g["start_day"] == 20 for g in m.data["groups"])
    gid = m.find("gruppe", "ab dem 20.")["id"]
    m.apply([{"type": "gruppe_delete", "id": gid}])
    assert m.find("posten", "Abo")["group"] == m.data["groups"][0]["id"]
    res = m.apply([{"type": "posten_save", "item": {"name": ""}}])
    assert not res[0]["ok"]


async def test_services_and_websocket(hass, setup, hass_ws_client):
    await hass.services.async_call(DOMAIN, "csv_import", {"text": CSV}, blocking=True, return_response=True)
    await hass.services.async_call(DOMAIN, "kontostand_setzen", {"kontostand": 1000}, blocking=True)
    await hass.services.async_call(DOMAIN, "buchung_hinzufuegen", {"name": "Amazon", "betrag": 30}, blocking=True)
    await hass.services.async_call(DOMAIN, "abhaken", {"name": "Miete"}, blocking=True)
    await hass.services.async_call(DOMAIN, "topf_setzen", {"name": "PayPal", "betrag": 12.5}, blocking=True)
    res = await hass.services.async_call(DOMAIN, "daten_abrufen", {}, blocking=True, return_response=True)
    assert res["available"] == 1000 - 230 - 30
    assert res["pots_total"] == 1162.5
    with pytest.raises(HomeAssistantError):
        await hass.services.async_call(DOMAIN, "abhaken", {"name": "Gibtsnicht"}, blocking=True)
    with pytest.raises(HomeAssistantError):
        await hass.services.async_call(DOMAIN, "csv_import", {"datei": "../../etc/passwd"}, blocking=True, return_response=True)

    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": "fixkosten/subscribe"})
    assert (await client.receive_json())["success"]
    first = await client.receive_json()
    assert first["event"]["summary"]["available"] == 740
    assert "seen" not in first["event"]
    await client.send_json({"id": 2, "type": "fixkosten/apply", "ops": [{"op_id": "x1", "type": "booking_add", "name": "Bäckerei", "amount": 10}]})
    pushed = await client.receive_json()
    if pushed.get("type") == "event":
        assert pushed["event"]["summary"]["available"] == 730
        result = await client.receive_json()
    else:
        result = pushed
    assert result["result"]["results"][0]["ok"]


async def test_persistence(hass, setup):
    m = mgr(hass)
    m.import_csv(CSV)
    await m.async_save_now()
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert mgr(hass).find("posten", "Miete")["amount"] == 800


async def test_readme_lists_real_entities(hass, setup):
    """📖 Jede Entität aus der README gibt es wirklich – und umgekehrt."""
    import re
    from pathlib import Path

    readme = (Path(__file__).parent.parent / "README.md").read_text(encoding="utf-8")
    documented = set(re.findall(r"`((?:binary_)?sensor\.fixkosten_[a-z_]+)`", readme))
    real = {s.entity_id for s in hass.states.async_all() if "fixkosten" in s.entity_id}
    assert documented == real
    services = set(hass.services.async_services()[DOMAIN])
    assert services == set(re.findall(r"`fixkosten\.([a-z_]+)`", readme))


async def test_pin_lock_and_reset(hass, setup, hass_ws_client):
    """🔒 PIN setzen, prüfen, 5× falsch = Pause, Admin setzt sie im Optionsfenster zurück."""
    m = mgr(hass)
    assert m.check_pin("egal")  # ohne PIN ist alles offen
    with pytest.raises(HomeAssistantError):
        m.set_pin("12a4")
    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": "fixkosten/pin/set", "pin": "4711"})
    assert (await client.receive_json())["success"]
    assert m.snapshot()["pin"] is True
    assert "4711" not in str(m.data["pin"])  # nur Prüfsumme gespeichert
    await client.send_json({"id": 2, "type": "fixkosten/pin/check", "pin": "4711"})
    assert (await client.receive_json())["result"]["ok"]
    await client.send_json({"id": 3, "type": "fixkosten/pin/set", "pin": "1234", "old": "0000"})
    assert not (await client.receive_json())["success"]  # alte PIN falsch
    for _ in range(4):
        assert not m.check_pin("0000")
    with pytest.raises(HomeAssistantError):
        m.check_pin("4711")  # 5. Fehlversuch oben → Pause
    m._pin_locked_until = 0

    entry = hass.config_entries.async_entries(DOMAIN)[0]
    flow = await hass.config_entries.options.async_init(entry.entry_id)
    assert "reset_pin" in flow["data_schema"].schema
    res = await hass.config_entries.options.async_configure(flow["flow_id"], {"sidebar": False, "reset_pin": True})
    assert res["type"] == "create_entry"
    await hass.async_block_till_done()
    assert mgr(hass).snapshot()["pin"] is False
    assert mgr(hass).check_pin("")


async def test_app_files(hass, setup, hass_client_no_auth):
    """📱 Die Offline-App liefert Seite, Symbole und App-Icon aus."""
    client = await hass_client_no_auth()
    for f, ctype in (("index.html", "text/html"), ("icon-192.png", "image/png"), ("icons.json", "application/json"), ("sw.js", "text/javascript")):
        r = await client.get(f"/fixkosten/app/{f}")
        assert r.status == 200, f
        assert r.headers["Content-Type"].startswith(ctype)
    assert (await client.get("/fixkosten/app/../manager.py")).status == 404
    assert (await client.get("/fixkosten/app/icon.svg")).status == 404


async def test_order_restore_and_day(hass, setup):
    """⠿ Verschieben (auch in andere Gruppe), ↩️ Rückgängig und 📅 fester Tag."""
    m = mgr(hass)
    m.import_csv(CSV)
    ids = [p["id"] for p in m.data["posten"]]
    miete, strom, handy = (m.find("posten", n)["id"] for n in ("Miete", "Strom", "Handyvertrag"))
    m.apply([{"type": "order", "kind": "posten", "ids": [handy, strom, miete], "groups": {miete: "g15", strom: "kaputt"}}])
    order = [p["id"] for p in m.data["posten"]]
    assert order[:3] == [handy, strom, miete] and len(order) == len(ids)  # Unbekannte bleiben hinten
    assert m.find("posten", "Miete")["group"] == "g15"
    assert m.find("posten", "Strom")["group"] == "g01"  # unbekannte Gruppe wird ignoriert
    assert m.apply([{"type": "order", "kind": "gruppe", "ids": [g["id"] for g in reversed(m.data["groups"])]}])[0]["ok"]  # ⠿ Gruppen lassen sich auch verschieben
    assert m.data["groups"][0]["id"] == "g15" and m.summary()["groups"][0]["id"] == "g15"  # Liste bestimmt die Reihenfolge
    m.apply([{"type": "booking_add", "op_id": "b1", "name": "Bäckerei", "amount": 5}])
    m.apply([{"type": "booking_edit", "id": "b1", "name": "Tanken", "amount": "40,10"}])
    assert [(b["name"], b["amount"]) for b in m.data["bookings"] if b["id"] == "b1"] == [("Tanken", 40.1)]
    m.apply([{"type": "booking_delete", "id": "b1"}])
    # 🐷 Topf: rausnehmen und (in Teilen) zurücklegen
    sp = m.find("topf", "Sparkonto")["id"]
    before = m.summary()["pots_total"]
    m.apply([{"type": "topf_take", "id": sp, "amount": 50}])
    assert m.find("topf", "Sparkonto")["lent"] == 50 and m.summary()["pots_total"] == before - 50 and m.summary()["pots_lent"] == 50
    m.apply([{"type": "topf_return", "id": sp, "amount": 20}, {"type": "topf_return", "id": sp, "amount": 40}])
    assert m.find("topf", "Sparkonto")["lent"] == 0 and m.summary()["pots_total"] == before + 10
    m.apply([{"type": "topf_take", "id": sp, "amount": 30}, {"type": "topf_keep", "id": sp}])  # 🐷 doch nicht zurücklegen
    assert m.find("topf", "Sparkonto")["lent"] == 0 and m.summary()["pots_total"] == before - 20 and m.find("topf", "Sparkonto")["updated"]
    m.apply([{"type": "topf_save", "item": {"id": sp, "amount": 1000}}])
    # 🔕 Warnung aus
    m.apply([{"type": "konto", "balance": -5000}])
    assert m.summary()["warn"]
    m.apply([{"type": "settings", "settings": {"warn_enabled": False}}])
    assert not m.summary()["warn"]
    m.apply([{"type": "settings", "settings": {"warn_enabled": True}}])

    topf = dict(m.find("topf", "Sparkonto"))
    m.apply([{"type": "topf_delete", "id": topf["id"]}])
    assert m.find("topf", "Sparkonto") is None
    m.apply([{"type": "restore", "kind": "topf", "item": topf, "index": 0}])
    assert m.data["toepfe"][0]["name"] == "Sparkonto" and m.data["toepfe"][0]["amount"] == 1000
    m.apply([{"type": "restore", "kind": "topf", "item": topf, "index": 0}])  # doppelt = nichts passiert
    assert sum(t["id"] == topf["id"] for t in m.data["toepfe"]) == 1
    res = m.apply([{"type": "restore", "kind": "gruppe", "item": {"id": "x"}}])
    assert not res[0]["ok"]

    m.apply([{"type": "booking_add", "op_id": "b9", "name": "Bäckerei", "amount": 3}])
    b = dict(m.data["bookings"][0])
    m.apply([{"type": "booking_delete", "id": "b9"}])
    m.apply([{"type": "restore", "kind": "booking", "item": b}])
    assert m.data["bookings"][0]["id"] == "b9"

    m.apply([{"type": "posten_save", "item": {"id": miete, "day": 5}}])
    assert m.find("posten", "Miete")["day"] == 5
    m.apply([{"type": "posten_save", "item": {"id": miete, "day": None}}])
    assert m.find("posten", "Miete")["day"] is None
    assert not m.apply([{"type": "posten_save", "item": {"id": miete, "day": 40}}])[0]["ok"]
    assert m.snapshot()["app_url"] is None  # ohne https-Adresse keine App-Adresse


async def test_health_and_factory_reset(hass, setup):
    """🩺 Fehler-Protokoll, Speicher, 💵 Einnahmen abhaken und 💣 Werkseinstellungen (PIN bleibt)."""
    m = mgr(hass)
    m.import_csv(CSV)
    lohn = m.data["einnahmen"][0]["id"]
    assert m.apply([{"type": "received", "id": lohn, "value": True}])[0]["ok"]
    assert m.data["received"][lohn]["paid"]
    m.apply([{"type": "reset_checks"}])
    assert not m.data["received"]
    assert not m.apply([{"type": "gibtsnicht"}])[0]["ok"]
    h = m.health()
    assert h["errors"] and "gibtsnicht" in h["errors"][0]["error"] and h["size"] > 100 and h["counts"]["posten"] > 0
    m.clear_errors()
    assert not m.health()["errors"]
    m.set_pin("4711")
    m.factory_reset()
    assert not m.data["posten"] and len(m.data["groups"]) == 2 and m.data["pin"] and m.check_pin("4711")


async def test_import_kontostand_und_datum(hass, setup):
    # 🏦 Kontostand-Zeile und 📅 Topf-Datum aus dem CSV-Export kommen beim Einlesen wieder rein
    m = mgr(hass)
    counts = m.import_csv("Typ;Name;Betrag;Gruppe/Datum;Zahlart;Notiz\nkontostand;Konto;-12,50;31.10.2026;;\ntopf;Bargeld;150,00;24.10.2026;;\n")
    assert counts["kontostand"] == 1 and counts["toepfe"] == 1
    assert m.summary()["balance"] == -12.5
    from datetime import datetime
    upd = m.find("topf", "Bargeld")["updated"]
    assert datetime.fromtimestamp(upd / 1000).strftime("%d.%m.%Y") in ("23.10.2026", "24.10.2026")


async def test_mehrere_buecher(hass, setup, hass_ws_client):
    # 📚 Zweites Buch (wie eine zweite Anlage bei Solis): eigene Daten, eigene Sensoren, eigene PIN
    from custom_components.fixkosten.books import get_manager

    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] == "form" and "name" in result["data_schema"].schema
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"name": "fixkosten"})
    assert result["errors"] == {"name": "name_taken"}  # gleicher Name geht nicht
    with patch("custom_components.fixkosten.frontend.add_extra_js_url"):
        result = await hass.config_entries.flow.async_configure(result["flow_id"], {"name": "Partnerin"})
        await hass.async_block_till_done()
    assert result["type"] == "create_entry" and result["data"]["store"].startswith("fixkosten.")
    erstes, zweites = get_manager(hass), get_manager(hass, "partnerin")
    assert erstes is mgr(hass) and zweites is not erstes and not zweites.primary
    zweites.apply([{"type": "konto", "balance": 300}])
    erstes.apply([{"type": "konto", "balance": 1000}])
    await hass.async_block_till_done()
    assert hass.states.get("sensor.fixkosten_partnerin_verfuegbar").state == "300.0"
    assert float(hass.states.get("sensor.fixkosten_verfuegbar").state) == 1000.0 - erstes.summary()["fix_open"] - erstes.summary()["bookings_open"]
    assert hass.states.get("binary_sensor.fixkosten_partnerin_warnung") is not None
    # Aktion mit „buch“
    await hass.services.async_call(DOMAIN, "kontostand_setzen", {"buch": "Partnerin", "kontostand": 42}, blocking=True)
    assert zweites.summary()["balance"] == 42 and erstes.summary()["balance"] == 1000
    with pytest.raises(HomeAssistantError):
        await hass.services.async_call(DOMAIN, "kontostand_setzen", {"buch": "Gibtsnicht", "kontostand": 1}, blocking=True)
    # Websocket mit „book“
    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": "fixkosten/books"})
    msg = await client.receive_json()
    assert [b["title"] for b in msg["result"]["books"]] == ["Fixkosten", "Partnerin"]
    await client.send_json({"id": 2, "type": "fixkosten/apply", "book": "Partnerin", "ops": [{"type": "konto", "balance": 7}]})
    assert (await client.receive_json())["success"]
    assert zweites.summary()["balance"] == 7 and erstes.summary()["balance"] == 1000
    await client.send_json({"id": 3, "type": "fixkosten/subscribe", "book": "Partnerin"})
    assert (await client.receive_json())["success"]
    ev = await client.receive_json()
    assert ev["event"]["book"]["title"] == "Partnerin" and ev["event"]["konto"]["balance"] == 7
    # Buch löschen räumt seine Daten weg, das erste bleibt
    entry2 = hass.config_entries.async_get_entry(zweites.entry_id)
    await zweites.async_save_now()
    with patch("homeassistant.helpers.storage.Store.async_remove") as rm:
        assert await hass.config_entries.async_remove(entry2.entry_id)
        await hass.async_block_till_done()
    assert rm.called
    assert get_manager(hass) is erstes


async def test_verlauf_und_ansicht(hass, setup):
    """📜 Verlauf merkt wer/wann/was · 👁️ Ansicht, 🔤 Beschriftungen, 🐷 Maskottchen sind Schalter für alle."""
    m = mgr(hass)
    m.import_csv(CSV)
    m.apply([{"type": "paid", "id": "Strom", "ts": 1000}], user="Tester")
    m.apply([{"op_id": "b1", "type": "booking_add", "name": "Bäckerei", "amount": "5,75", "ts": 2000}], user="Tester")
    m.apply([{"type": "konto", "balance": "1.234,50", "ts": 3000}])
    m.apply([{"type": "booking_delete", "id": "b1", "ts": 4000}])
    texts = [x["text"] for x in m.data["log"]]
    assert texts[0] == "✅ „Strom“ abgehakt" and m.data["log"][0]["by"] == "Tester"
    assert "💳 Ausgabe „Bäckerei“ 5,75 €" in texts
    assert "🏦 Kontostand 1.234,50 €" in texts
    assert "🗑️ Ausgabe „Bäckerei“ gelöscht" in texts  # Name kommt noch mit, obwohl gelöscht
    # Fehler landen nicht im Verlauf
    m.apply([{"type": "booking_add", "name": "x", "amount": "0"}])
    assert len(m.data["log"]) == 4
    # Schalter aus → nichts mehr merken; leeren geht
    m.apply([{"type": "settings", "settings": {"log_on": False, "labels": True, "mascot": True, "view": {"toepfe": False, "quatsch": False}, "veil": False, "lock_all": True}}])
    n = len(m.data["log"])
    m.apply([{"type": "paid", "id": "Miete"}])
    assert len(m.data["log"]) == n
    st = m.data["settings"]
    assert st["veil"] is False and st["lock_all"] is True and st["labels"] is True and st["mascot"] is True and st["view"] == {"toepfe": False}
    m.apply([{"type": "log_clear"}])
    assert m.data["log"] == [] and m.health()["counts"]["log"] == 0
    assert "log" in m.snapshot()


async def test_waehrung(hass, setup):
    """💱 Währung umstellen: Verlauf schreibt CHF, Beträge mit CHF/Fr./$ werden verstanden, Unsinn wird abgelehnt."""
    from custom_components.fixkosten.manager import parse_money
    m = mgr(hass)
    assert m.data["settings"]["currency"] == "EUR"
    m.apply([{"type": "settings", "settings": {"currency": "chf"}}])
    assert m.data["settings"]["currency"] == "CHF"
    m.apply([{"type": "konto", "balance": "CHF 1’234.50", "ts": 1}])
    assert m.data["konto"]["balance"] == 1234.5
    assert m.data["log"][-1]["text"] == "🏦 Kontostand 1.234,50 CHF"
    assert parse_money("Fr. 12.50") == 12.5 and parse_money("$1,234.56") == 1234.56 and parse_money("1.234,56 €") == 1234.56
    res = m.apply([{"type": "settings", "settings": {"currency": "XYZ"}}])
    assert res[0]["ok"] is False and m.data["settings"]["currency"] == "CHF"


async def test_pin_offline_key(hass, setup):
    """📴 Offline-Schlüssel: Karte bekommt nur PBKDF2, nie die PIN; ältere PINs holen ihn beim ersten richtigen Eintippen nach."""
    import hashlib  # noqa: PLC0415

    m = mgr(hass)
    m.set_pin("4711")
    off = m.snapshot()["pin_off"]
    assert off and "4711" not in str(off) and off["iter"] >= 100_000
    assert hashlib.pbkdf2_hmac("sha256", b"4711", bytes.fromhex(off["salt"]), off["iter"]).hex() == off["hash"]
    m.data["pin_off"] = None  # wie eine PIN aus beta.20
    assert m.snapshot()["pin_off"] is None
    assert not m.check_pin("0000") and m.data["pin_off"] is None
    assert m.check_pin("4711") and m.data["pin_off"]
    m.factory_reset()
    assert m.data["pin_off"]
    m.clear_pin()
    assert m.snapshot()["pin_off"] is None


async def test_preis_nur_diesen_monat(hass, setup, freezer):
    """💶 1.0.1-beta.1: Sonderpreis gilt nur im laufenden Monat, danach wieder der gespeicherte Preis."""
    m = mgr(hass)
    m.import_csv(CSV)
    strom = m.find("posten", "Strom")
    before = m.summary()
    res = m.apply([{"type": "posten_month", "id": strom["id"], "amount": "90,00", "month": "2026-11"}])
    assert res[0]["ok"]
    assert m.data["month_price"][strom["id"]] == 90
    assert strom["amount"] == 65  # gespeicherter Preis bleibt
    s = m.summary()
    assert s["fix_total"] == round(before["fix_total"] + 25, 2)
    assert s["fix_open"] == round(before["fix_open"] + 25, 2)
    assert "nur diesen Monat" in m.data["log"][-1]["text"]
    # Offline im alten Monat geändert → zählt nicht
    m.apply([{"type": "posten_month", "id": strom["id"], "amount": "1", "month": "2026-10"}])
    assert m.data["month_price"][strom["id"]] == 90
    # Leer = wieder normal
    m.apply([{"type": "posten_month", "id": strom["id"], "amount": ""}])
    assert strom["id"] not in m.data["month_price"]
    assert m.summary()["fix_total"] == before["fix_total"]
    # Neuer Monat → Sonderpreis weg, Rückblick hat ihn noch mitgezählt
    m.apply([{"type": "posten_month", "id": strom["id"], "amount": 100}])
    freezer.move_to(datetime(2026, 12, 1, 0, 0, 10, tzinfo=dt_util.get_time_zone(TZ)))
    m._on_midnight(dt_util.now())
    assert m.data["month_price"] == {}
    assert m.data["history"][-1]["fix_total"] == round(before["fix_total"] + 35, 2)
    assert m.summary()["fix_total"] == before["fix_total"]
    # Löschen räumt mit auf
    m.apply([{"type": "posten_month", "id": strom["id"], "amount": 70}, {"type": "posten_delete", "id": strom["id"]}])
    assert m.data["month_price"] == {}


async def test_topf_datum_bei_jeder_aenderung(hass, setup):
    """📅 Töpfe merken bei Rausnehmen, Zurücklegen und „nicht mehr zurücklegen“ das Datum."""
    m = mgr(hass)
    m.import_csv(CSV)
    pot = m.find("topf", "Sparkonto")
    m.apply([{"type": "topf_take", "id": pot["id"], "amount": 50, "ts": 1000}])
    assert pot["updated"] == 1000
    m.apply([{"type": "topf_keep", "id": pot["id"], "ts": 2000}])
    assert pot["updated"] == 2000 and pot["lent"] == 0


async def test_raten_und_knopf_farben(hass, setup, freezer):
    """💳 1.0.1-beta.3: Raten bis (letzter Monat) und eigene Farben für Schnellknöpfe."""
    m = mgr(hass)
    m.import_csv(CSV)
    before = m.summary()["fix_total"]
    res = m.apply([{"type": "posten_save", "item": {"name": "Fernseher", "amount": 30, "group": "1", "until": "2026-12"}}])
    assert res[0]["ok"]
    assert m.find("posten", "Fernseher")["until"] == "2026-12"
    assert m.summary()["fix_total"] == before + 30
    freezer.move_to(datetime(2027, 1, 1, 0, 0, 10, tzinfo=dt_util.get_time_zone(TZ)))
    m._on_midnight(dt_util.now())
    assert m.data["month"] == "2027-01"
    assert m.summary()["fix_total"] == before  # abbezahlt → zählt nicht mehr
    res = m.apply([{"type": "posten_save", "item": {"id": m.find("posten", "Fernseher")["id"], "until": "Dezember"}}])
    assert not res[0]["ok"]
    m.apply([{"type": "posten_save", "item": {"id": m.find("posten", "Fernseher")["id"], "until": ""}}])
    assert m.find("posten", "Fernseher")["until"] is None
    m.apply([{"type": "settings", "settings": {"quick_colors": {"Bäckerei": "#123456", "Kaputt": "rot"}}}])
    assert m.data["settings"]["quick_colors"] == {"bäckerei": "#123456"}
    m.apply([{"type": "settings", "settings": {"quick_icons": {"Bäckerei": "mdi:bread-slice-outline", "Böse": "javascript:alert(1)"}}}])
    assert m.data["settings"]["quick_icons"] == {"bäckerei": "mdi:bread-slice-outline"}


async def test_stand_ich_bekomme(hass, setup):
    # 💚 Offene Stände in beide Richtungen: ohne Schalter zählt nichts, mit Schalter rot ab und grün dazu
    m = mgr(hass)
    m.import_csv("Typ;Name;Betrag;Gruppe/Datum;Zahlart;Notiz\nkontostand;Konto;1000;;;\nstand;Zahnarzt;120,00;;;\nforderung;Kumpel Tim;50,00;;;Pizza\n")
    s = m.summary()
    assert s["debts"] == 120 and s["claims"] == 50
    assert m.find("stand", "Kumpel Tim")["dir"] == "get" and m.find("stand", "Zahnarzt")["dir"] == "pay"
    before = s["available"]
    m.data["settings"]["debts_subtract"] = True
    assert m.summary()["available"] == before - 120 + 50  # Schalter an: rot ab, grün dazu
    await hass.async_block_till_done()
    assert float(hass.states.get("sensor.fixkosten_offene_staende_ich_bekomme").state) == 50


async def test_stand_datum_aenderbar(hass, setup):
    # 📅 Datum bei offenen Ständen: neu = heute, Ändern lässt es in Ruhe, „date“ setzt es neu
    m = mgr(hass)
    m.import_csv("Typ;Name;Betrag;Gruppe/Datum;Zahlart;Notiz\nstand;Zahnarzt;120,00;01.10.2026;;\n")
    st = m.find("stand", "Zahnarzt")
    alt = st["updated"]
    m._save_item("stand", {"id": st["id"], "name": "Zahnarzt", "amount": 130}, 999)
    assert st["updated"] == alt and st["amount"] == 130  # Betrag ändern = Datum bleibt
    m._save_item("stand", {"id": st["id"], "date": "2026-11-05"}, 999)
    assert datetime.fromtimestamp(st["updated"] / 1000, dt_util.DEFAULT_TIME_ZONE).strftime("%d.%m.%Y") == "05.11.2026"
    neu = m._save_item("stand", {"name": "Kumpel", "amount": 5, "dir": "get"}, 4242)
    assert neu["updated"] == 4242
    with pytest.raises(HomeAssistantError):
        m._save_item("stand", {"id": st["id"], "date": "kaputt"}, 1)


async def test_abbuchung_fehlt(hass, setup, freezer):
    """⚠️ Fester Tag + 5 Tage ohne Haken → „Abbuchung fehlt?“ (heute ist der 10.11.)."""
    m = mgr(hass)
    m.apply([
        {"type": "posten_save", "item": {"id": "a", "name": "Strom", "amount": 65, "day": 5}},
        {"type": "posten_save", "item": {"id": "b", "name": "Handy", "amount": 20, "day": 6}},
        {"type": "posten_save", "item": {"id": "c", "name": "Miete", "amount": 800}},
    ])
    assert [x["name"] for x in m.summary()["late"]] == ["Strom"]  # 5. + 5 = 10. ✔ · 6. + 5 = 11. noch nicht · ohne Tag nie
    m.apply([{"type": "paid", "id": "a", "value": True}])
    assert m.summary()["late"] == []
    freezer.move_to(datetime(2026, 11, 30, 12, 0, tzinfo=dt_util.get_time_zone(TZ)))
    m.apply([{"type": "posten_save", "item": {"id": "d", "name": "Bausparer", "amount": 50, "day": 31}}])
    assert [x["name"] for x in m.summary()["late"]] == ["Handy"]  # der 31. gibt's im November nicht → 30., erst ab 35. „orange“
    m.apply([{"type": "settings", "settings": {"late_on": False}}])
    assert m.summary()["late"] == []


async def test_topf_umbuchen(hass, setup):
    """🔀 Von Topf zu Topf: Summe der Töpfe und „Verfügbar“ bleiben gleich."""
    m = mgr(hass)
    m.apply([{"type": "topf_save", "item": {"id": "a", "name": "Sparkonto", "amount": 500}},
             {"type": "topf_save", "item": {"id": "b", "name": "Urlaub", "amount": 0}}])
    s0 = m.summary()
    res = m.apply([{"type": "topf_move", "id": "a", "to": "b", "amount": "120,50"}])
    assert res[0]["ok"]
    assert m.find("topf", "a")["amount"] == 379.5 and m.find("topf", "b")["amount"] == 120.5
    s1 = m.summary()
    assert s1["pots_total"] == s0["pots_total"] and s1["available"] == s0["available"]
    assert "umgebucht" in m.data["log"][-1]["text"]
    assert not m.apply([{"type": "topf_move", "id": "a", "to": "a", "amount": 1}])[0]["ok"]
    assert not m.apply([{"type": "topf_move", "id": "a", "to": "b", "amount": 0}])[0]["ok"]


async def test_kontostand_je_tag(hass, setup, freezer):
    """📈 Für die Kontostand-Kurve merkt sich die Karte pro Tag den Kontostand."""
    m = mgr(hass)
    m.apply([{"type": "konto", "balance": 1200}])
    m.apply([{"type": "konto", "balance": 1100}])
    assert m.data["days"]["2026-11-10"] == 1100
    freezer.move_to(datetime(2026, 11, 11, 9, 0, tzinfo=dt_util.get_time_zone(TZ)))
    m.apply([{"type": "konto", "balance": 900}])
    assert m.data["days"] == {"2026-11-10": 1100, "2026-11-11": 900}
    assert "days" in m.snapshot()


async def test_ausgabe_seit_5_tagen_offen(hass, setup, freezer):
    """⚠️ Ausgaben, die seit 5 Tagen nicht abgebucht sind, kommen in „late_bookings“."""
    m = mgr(hass)
    m.apply([{"op_id": "alt", "type": "booking_add", "name": "Tanken", "amount": 50},
             {"op_id": "neu", "type": "booking_add", "name": "Bäckerei", "amount": 3, "ts": int(dt_util.utcnow().timestamp() * 1000) + 2 * 86400000}])
    assert m.summary()["late_bookings"] == []
    freezer.move_to(datetime(2026, 11, 15, 12, 0, tzinfo=dt_util.get_time_zone(TZ)))
    assert [(x["name"], x["days"]) for x in m.summary()["late_bookings"]] == [("Tanken", 5)]
    m.apply([{"type": "booking_clear", "id": "alt", "value": True}])
    assert m.summary()["late_bookings"] == []
    m.apply([{"type": "booking_clear", "id": "alt", "value": False}, {"type": "settings", "settings": {"late_on": False}}])
    assert m.summary()["late_bookings"] == []


async def test_umbuchen_aufs_konto_und_haken_getrennt(hass, setup):
    """🏦 Umbuchen aufs Konto erhöht den Kontostand · ↩️ Haken nur für Fixkosten oder nur für Einnahmen zurücksetzen."""
    m = mgr(hass)
    m.apply([{"type": "konto", "balance": 1000}, {"type": "topf_save", "item": {"id": "a", "name": "Sparkonto", "amount": 500}}])
    avail = m.summary()["available"]
    assert m.apply([{"type": "topf_move", "id": "a", "to": "konto", "amount": 200}])[0]["ok"]
    assert m.find("topf", "a")["amount"] == 300 and m.data["konto"]["balance"] == 1200
    assert m.summary()["available"] == avail + 200 and m.summary()["pots_lent"] == 0
    assert "nach „Konto“" in m.data["log"][-1]["text"]
    m.apply([{"type": "posten_save", "item": {"id": "p", "name": "Miete", "amount": 800}},
             {"type": "einnahme_save", "item": {"id": "e", "name": "Lohn", "amount": 2000}},
             {"type": "paid", "id": "p", "value": True}, {"type": "received", "id": "e", "value": True}])
    m.apply([{"type": "posten_month", "id": "p", "amount": "900"}, {"type": "posten_skip", "id": "p"}])
    assert m.data["month_price"] and m.data["skip"]
    m.apply([{"type": "reset_checks", "scope": "received"}])
    assert m.data["month_price"] and m.data["skip"]  # 💵 Einnahmen-Knopf lässt Sonderpreise in Ruhe
    m.apply([{"type": "received", "id": "e", "value": True}, {"type": "reset_checks", "scope": "paid"}])
    assert not m.data["paid"] and m.data["received"]["e"]["paid"]
    assert not m.data["month_price"] and not m.data["skip"]  # ↩️ 1.0.4-beta.1: wie am Monatsanfang wieder der gespeicherte Preis
    assert "Sonderpreise" in m.data["log"][-1]["text"]
    m.apply([{"type": "paid", "id": "p", "value": True}, {"type": "reset_checks", "scope": "received"}])
    assert m.data["paid"]["p"]["paid"] and not m.data["received"]


async def test_diesen_monat_aussetzen(hass, setup, freezer):
    """⏭️ 1.0.3-beta.6: Posten diesen Monat aussetzen = zählt nicht, keine Warnung, nächsten Monat wieder da."""
    m = mgr(hass)
    m.apply([
        {"type": "posten_save", "item": {"id": "a", "name": "Strom", "amount": 65, "day": 5}},
        {"type": "posten_save", "item": {"id": "b", "name": "Miete", "amount": 800}},
    ])
    assert [x["name"] for x in m.summary()["late"]] == ["Strom"]
    before = m.summary()
    res = m.apply([{"type": "posten_skip", "id": "a", "value": True, "month": m.data["month"]}])
    assert res[0]["ok"]
    s = m.summary()
    assert s["late"] == []  # ⚠️ keine Warnung mehr
    assert s["fix_total"] == round(before["fix_total"] - 65, 2)
    assert s["fix_open"] == round(before["fix_open"] - 65, 2)
    assert "ausgesetzt" in m.data["log"][-1]["text"]
    # Offline im alten Monat → zählt nicht
    m.apply([{"type": "posten_skip", "id": "a", "value": False, "month": "2026-10"}])
    assert "a" in m.data["skip"]
    # Doch abbuchen
    m.apply([{"type": "posten_skip", "id": "a", "value": False}])
    assert m.data["skip"] == {} and m.summary()["fix_total"] == before["fix_total"]
    # Neuer Monat → wieder normal
    m.apply([{"type": "posten_skip", "id": "a", "value": True}])
    freezer.move_to(datetime(2026, 12, 1, 0, 0, 10, tzinfo=dt_util.get_time_zone(TZ)))
    m._on_midnight(dt_util.now())
    assert m.data["skip"] == {}
    assert m.data["history"][-1]["fix_total"] == 800  # im Rückblick nicht mitgezählt
    assert m.summary()["fix_total"] == 865
    # Löschen räumt mit auf
    m.apply([{"type": "posten_skip", "id": "b", "value": True}, {"type": "posten_delete", "id": "b"}])
    assert m.data["skip"] == {}


async def test_nach_zuruecksetzen_keine_warnung(hass, setup, freezer):
    """↩️ 1.0.4-beta.3: Nach „Fixkosten-Haken zurücksetzen“ warnen Posten bis zum Reset-Tag diesen Monat nicht mehr (heute 10.11.)."""
    m = mgr(hass)
    m.apply([
        {"type": "posten_save", "item": {"id": "a", "name": "Strom", "amount": 65, "day": 5}},
        {"type": "posten_save", "item": {"id": "b", "name": "Handy", "amount": 20, "day": 15}},
    ])
    assert [x["name"] for x in m.summary()["late"]] == ["Strom"]
    m.apply([{"type": "reset_checks", "scope": "received"}])
    assert [x["name"] for x in m.summary()["late"]] == ["Strom"]  # 💵 Einnahmen-Knopf ändert nichts
    m.apply([{"type": "reset_checks", "scope": "paid"}])
    assert m.data["reset_day"] == 10 and m.summary()["late"] == []
    freezer.move_to(datetime(2026, 11, 25, 12, 0, tzinfo=dt_util.get_time_zone(TZ)))
    assert [x["name"] for x in m.summary()["late"]] == ["Handy"]  # 15. lag nach dem Zurücksetzen → warnt normal
    freezer.move_to(datetime(2026, 12, 10, 12, 0, tzinfo=dt_util.get_time_zone(TZ)))
    m._check_month()
    assert m.data["reset_day"] == 0 and [x["name"] for x in m.summary()["late"]] == ["Strom"]  # 📅 neuer Monat = wieder alle Warnungen


async def test_kuendigungs_wecker(hass, setup, freezer):
    """⏰ 1.0.7-beta.1: „Läuft bis“ − Kündigungsfrist = letzter Kündigungstag; 30 Tage vorher meldet die Karte, verpasst = verlängert."""
    from datetime import date

    from custom_components.fixkosten.manager import add_months, cancel_info

    assert add_months(date(2027, 3, 31), -1) == date(2027, 2, 28)
    assert add_months(date(2026, 12, 15), 2) == date(2027, 2, 15)
    m = mgr(hass)
    m.import_csv(CSV)
    m.apply([{"type": "posten_save", "item": {"id": m.find("posten", "Handyvertrag")["id"], "contract_end": "2027-03-31", "notice": 3}}])
    p = m.find("posten", "Handyvertrag")
    assert p["contract_end"] == "2027-03-31" and p["notice"] == 3
    # 10.11.: letzter Kündigungstag 31.12. ist noch 51 Tage weg → noch still
    assert cancel_info(p, date(2026, 11, 10)) == {"end": "2027-03-31", "deadline": "2026-12-31", "days": 51}
    assert m.summary()["cancel"] == []
    freezer.move_to(datetime(2026, 12, 5, 12, 0, tzinfo=dt_util.get_time_zone(TZ)))
    s = m.summary()
    assert [x["name"] for x in s["cancel"]] == ["Handyvertrag"] and s["cancel"][0]["days"] == 26
    m._changed()
    await hass.async_block_till_done()
    st = hass.states.get("sensor.fixkosten_bald_kuendigen")
    assert st.state == "1" and st.attributes["vertraege"][0]["kuendigen_bis"] == "2026-12-31"
    # verpasst → verlängert sich um 12 Monate, nächster Kündigungstag 31.12.2027
    assert cancel_info(p, date(2027, 1, 2))["deadline"] == "2027-12-31"
    # Schalter aus = still
    m.apply([{"type": "settings", "settings": {"cancel_on": False}}])
    assert m.summary()["cancel"] == []
    m.apply([{"type": "settings", "settings": {"cancel_on": True}}])
    # schon gekündigt: kein Wecker, nach März 2027 zählt er nicht mehr
    m.apply([{"type": "posten_save", "item": {"id": p["id"], "cancelled": True}}])
    assert m.summary()["cancel"] == []
    m.data["month"] = "2027-03"
    assert m._counts_this_month(p)
    m.data["month"] = "2027-04"
    assert not m._counts_this_month(p)
    # Unsinn wird abgelehnt
    assert not m.apply([{"type": "posten_save", "item": {"id": p["id"], "contract_end": "31.03.2027"}}])[0]["ok"]
    assert not m.apply([{"type": "posten_save", "item": {"id": p["id"], "notice": 99}}])[0]["ok"]
    assert m.find("posten", "Handyvertrag")["contract_end"] == "2027-03-31"


async def test_plan_ansicht_und_schalter(hass, setup):
    """📅 1.0.7-beta.1: „Nächste 30 Tage“ lässt sich ausblenden, Einnahmen darin abschalten."""
    m = mgr(hass)
    m.apply([{"type": "settings", "settings": {"view": {"plan": False}, "plan_income": False}}])
    assert m.data["settings"]["view"]["plan"] is False and m.data["settings"]["plan_income"] is False


async def test_preis_verlauf(hass, setup):
    """📈 1.0.7-beta.2: dauerhafte Preisänderung wird gemerkt, „nur diesen Monat“ nicht."""
    m = mgr(hass)
    m.apply([{"type": "posten_save", "item": {"id": "n", "name": "Streaming", "amount": 12.99}}])
    assert "prices" not in m.find("posten", "n")  # neu angelegt = noch kein Verlauf
    m.apply([{"type": "posten_month", "id": "n", "amount": "5"}])  # nur diesen Monat
    assert "prices" not in m.find("posten", "n")
    m.apply([{"type": "posten_save", "item": {"id": "n", "name": "Streaming", "amount": "13,99"}}])
    p = m.find("posten", "n")
    assert [(x["old"], x["new"]) for x in p["prices"]] == [(12.99, 13.99)]
    assert "📈" in m.data["log"][-1]["text"] and "→" in m.data["log"][-1]["text"]
    m.apply([{"type": "posten_save", "item": {"id": "n", "name": "Streaming Plus"}}])  # nur Name = kein neuer Eintrag
    m.apply([{"type": "posten_save", "item": {"id": "n", "amount": 13.99}}])  # gleicher Preis = kein neuer Eintrag
    assert len(m.find("posten", "n")["prices"]) == 1
    for i in range(20):
        m.apply([{"type": "posten_save", "item": {"id": "n", "amount": 14 + i}}])
    assert len(m.find("posten", "n")["prices"]) == 12  # nicht endlos


async def test_budget_je_schnellknopf(hass, setup):
    """🎯 1.0.7-beta.2: Budgets je Schnellknopf (klein geschrieben, 0/leer = weg)."""
    m = mgr(hass)
    m.apply([{"type": "settings", "settings": {"quick_budgets": {"Bäckerei": "40,00", "Amazon": 0, "x": "abc"}}}])
    assert m.data["settings"].get("quick_budgets", {}) == {}  # ungültiger Betrag → ganze Änderung abgelehnt
    res = m.apply([{"type": "settings", "settings": {"quick_budgets": {"Bäckerei": "40,00", "Amazon": 0}}}])
    assert res[0]["ok"]
    assert m.data["settings"]["quick_budgets"] == {"bäckerei": 40.0}


async def test_beleg_foto(hass, setup, tmp_path):
    """📎 1.0.7-beta.2: Beleg-Foto speichern, holen, ersetzen, löschen – nur echte Bilder."""
    import base64
    m = mgr(hass)
    hass.config.config_dir = str(tmp_path)
    m.apply([{"type": "posten_save", "item": {"id": "v", "name": "Haftpflicht", "amount": 5}}])
    jpg = b"\xff\xd8\xff\xe0" + b"0" * 100
    url = "data:image/jpeg;base64," + base64.b64encode(jpg).decode()
    with pytest.raises(HomeAssistantError):
        await m.async_beleg_set("v", "data:text/plain;base64,aGFsbG8=")
    with pytest.raises(HomeAssistantError):
        await m.async_beleg_set("v", "data:image/jpeg;base64," + base64.b64encode(b"kein bild").decode())
    with pytest.raises(HomeAssistantError):
        await m.async_beleg_set("gibtsnicht", url)
    meta = await m.async_beleg_set("v", url, "Test")
    assert meta["size"] == len(jpg)
    path = tmp_path / "fixkosten_belege" / (m.entry_id or "fixkosten") / "v.jpg"
    assert path.read_bytes() == jpg
    assert await m.async_beleg_get("v") == url
    assert "📎" in m.data["log"][-1]["text"]
    await m.async_beleg_delete("v")
    assert "beleg" not in m.find("posten", "v") and not path.exists()
    with pytest.raises(HomeAssistantError):
        await m.async_beleg_get("v")
    # Posten löschen nimmt das Foto mit
    await m.async_beleg_set("v", url)
    m.apply([{"type": "posten_delete", "id": "v"}])
    for _ in range(50):  # Löschen läuft im Hintergrund (Datei-Zugriff nie im Hauptfaden)
        await hass.async_block_till_done()
        if not path.exists():
            break
        await hass.async_add_executor_job(path.exists)  # einmal durch die Hintergrund-Fäden
    assert not path.exists()


async def test_beleg_websocket(hass, setup, hass_ws_client, tmp_path):
    """📎 Beleg-Foto über die angemeldete Verbindung (eigene Befehle, nicht im Postausgang)."""
    import base64
    hass.config.config_dir = str(tmp_path)
    m = mgr(hass)
    m.apply([{"type": "posten_save", "item": {"id": "w", "name": "Kfz", "amount": 30}}])
    url = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"1" * 50).decode()
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "fixkosten/beleg_set", "posten": "w", "data": url})
    r = await ws.receive_json()
    assert r["success"] and r["result"]["type"] == "png"
    await ws.send_json({"id": 2, "type": "fixkosten/beleg_get", "posten": "w"})
    r = await ws.receive_json()
    assert r["success"] and r["result"]["data"] == url
    await ws.send_json({"id": 3, "type": "fixkosten/beleg_set", "posten": "../x", "data": url})
    r = await ws.receive_json()
    assert not r["success"]
    await ws.send_json({"id": 4, "type": "fixkosten/beleg_delete", "posten": "w"})
    r = await ws.receive_json()
    assert r["success"] and "beleg" not in m.find("posten", "w")


async def test_beleg_pdf(hass, setup, tmp_path):
    """📄 1.0.7-beta.2: Beleg auch als PDF – echte PDF-Prüfung, Foto↔PDF ersetzen räumt die alte Datei weg."""
    import base64
    m = mgr(hass)
    hass.config.config_dir = str(tmp_path)
    m.apply([{"type": "posten_save", "item": {"id": "q", "name": "Hausrat", "amount": 9}}])
    pdf = b"%PDF-1.4\n" + b"x" * 200 + b"\n%%EOF"
    url = "data:application/pdf;base64," + base64.b64encode(pdf).decode()
    with pytest.raises(HomeAssistantError):  # Endung PDF, Inhalt kein PDF
        await m.async_beleg_set("q", "data:application/pdf;base64," + base64.b64encode(b"\xff\xd8\xffkein pdf").decode())
    meta = await m.async_beleg_set("q", url)
    assert meta["type"] == "pdf"
    folder = tmp_path / "fixkosten_belege" / (m.entry_id or "fixkosten")
    assert (folder / "q.pdf").read_bytes() == pdf
    assert await m.async_beleg_get("q") == url
    assert "📄" in m.data["log"][-1]["text"]
    jpg = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff\xe0" + b"0" * 50).decode()
    await m.async_beleg_set("q", jpg)  # PDF durch Foto ersetzt
    assert (folder / "q.jpg").exists() and not (folder / "q.pdf").exists()
    await m.async_beleg_set("q", url)  # und zurück
    assert (folder / "q.pdf").exists() and not (folder / "q.jpg").exists()
    with pytest.raises(HomeAssistantError):  # zu groß
        await m.async_beleg_set("q", "data:application/pdf;base64," + base64.b64encode(b"%PDF-" + b"0" * 3_000_001).decode())
    await m.async_beleg_delete("q")
    assert not (folder / "q.pdf").exists() and "beleg" not in m.find("posten", "q")


async def test_einnahme_fester_tag(hass, setup):
    """📅 1.0.7-beta.3: Einnahmen haben auch einen festen Tag (1–31, leer = keiner)."""
    m = mgr(hass)
    m.import_csv(CSV)
    m.apply([{"type": "einnahme_save", "item": {"name": "Lohn Test", "amount": 2000, "day": 27, "date": "Vormonat"}}])
    e = m.find("einnahme", "Lohn Test")
    assert e["day"] == 27 and e["date"] == "Vormonat"
    m.apply([{"type": "einnahme_save", "item": {"id": e["id"], "day": ""}}])
    assert m.find("einnahme", "Lohn Test")["day"] is None
    res = m.apply([{"type": "einnahme_save", "item": {"id": e["id"], "day": 40}}])
    assert not res[0]["ok"]


async def test_sortieren_bargeld_wofuer(hass, setup):
    """📅 Nach Tag sortieren (ohne Tag hinten), 💶 Umbuchen nach Bargeld, 📊 Aufteilung der Ausgaben im Rückblick (1.0.7-beta.5)."""
    m = mgr(hass)
    m.import_csv(CSV)
    g = m.data["groups"][0]["id"]
    for p in m.data["posten"]:
        p["group"] = g
        p["day"] = None
    names = [p["name"] for p in m.data["posten"]]
    m.apply([{"type": "posten_save", "item": {"id": m.find("posten", names[-1])["id"], "day": 2}}])
    assert m.data["posten"][0]["name"] == names[-1]  # mit Tag nach vorn, die ohne Tag behalten ihre Reihenfolge
    assert [p["name"] for p in m.data["posten"][1:]] == names[:-1]
    m.apply([{"type": "posten_save", "item": {"id": m.find("posten", names[0])["id"], "day": 1}}])
    assert [p["name"] for p in m.data["posten"][:2]] == [names[0], names[-1]]
    m.apply([{"type": "posten_save", "item": {"id": m.find("posten", names[0])["id"], "day": ""}}])
    assert m.data["posten"][-1]["name"] == names[0]  # Tag weg = hinten dran
    m.apply([{"type": "einnahme_save", "item": {"name": "Spät", "amount": 1, "day": 28}}, {"type": "einnahme_save", "item": {"name": "Früh", "amount": 1, "day": 3}}])
    tagged = [e["name"] for e in m.data["einnahmen"] if e.get("day")]
    assert tagged == ["Früh", "Spät"] and m.data["einnahmen"][0]["name"] == "Früh"
    for p in m.data["posten"]:
        p["day"] = 9 if p["name"] == names[1] else None
    assert m.apply([{"type": "sort_day", "kind": "posten"}])[0]["ok"]
    assert m.data["posten"][0]["name"] == names[1]
    # 💶 Bargeld: Topf kleiner, Konto gleich
    sp = m.find("topf", "Sparkonto")
    before, konto = float(sp["amount"]), m.data["konto"]["balance"]
    m.apply([{"type": "topf_move", "id": sp["id"], "to": "bar", "amount": 50}])
    assert m.find("topf", "Sparkonto")["amount"] == round(before - 50, 2) and m.data["konto"]["balance"] == konto
    assert "bar aus" in m.data["log"][-1]["text"] if m.data.get("log") else True
    # 📊 Rückblick merkt sich, wofür das Geld ging
    mk = m.data["month"]
    m.apply([{"type": "booking_add", "op_id": "x1", "name": "Bäckerei", "amount": 5}, {"type": "booking_add", "op_id": "x2", "name": "bäckerei", "amount": 3},
             {"type": "booking_add", "op_id": "x3", "name": "Tanken", "amount": 40}])
    for b in m.data["bookings"]:
        b["month"] = mk
    m._roll_month("2099-01", by_hand=True)
    assert m.data["history"][-1]["spent"] == {"Tanken": 40.0, "Bäckerei": 8.0}


async def test_unpaid_seasonal_fixed_cost_carries_over(hass, setup):
    m = mgr(hass)
    m.apply([
        {"type": "konto", "balance": 500},
        {"type": "posten_save", "item": {"name": "Kfz-Steuer", "amount": 120, "months": [11], "group": "g01"}},
        {"type": "posten_save", "item": {"name": "Schon bezahlt", "amount": 80, "months": [11], "group": "g01"}},
    ])
    seasonal = m.find("posten", "Kfz-Steuer")
    paid = m.find("posten", "Schon bezahlt")
    m.apply([{"type": "paid", "id": paid["id"], "value": True}])

    m._roll_month("2026-12", by_hand=True)

    assert m.data["overdue"][seasonal["id"]] == "2026-11"
    assert paid["id"] not in m.data["overdue"]
    assert m._counts_this_month(seasonal)
    assert m.summary()["fix_open"] == 120
    assert m.summary()["available"] == 380

    m.apply([{"type": "paid", "id": seasonal["id"], "value": True}])
    # ✅ 1.0.8-beta.3: abgehakt = bleibt bis zum Monatswechsel sichtbar und in der Summe
    assert m._counts_this_month(seasonal)
    s = m.summary()
    assert (s["fix_open"], s["fix_paid"], s["fix_total"], s["available"]) == (0, 120, 120, 500)

    # ↩️ Haken zurück = wieder überfällig und offen
    m.apply([{"type": "paid", "id": seasonal["id"], "value": False}])
    assert m.data["overdue"][seasonal["id"]] == "2026-11"
    assert m.summary()["fix_open"] == 120 and m.summary()["available"] == 380

    # 🗓️ Noch ein Monat unbezahlt: bleibt mit dem ersten Monat stehen
    m._roll_month("2027-01", by_hand=False)
    assert m.data["overdue"][seasonal["id"]] == "2026-11" and m.summary()["fix_open"] == 120

    # 🗓️ Bezahlt + Monatswechsel: jetzt weg, der Rückblick kennt den Betrag
    m.apply([{"type": "paid", "id": seasonal["id"], "value": True}])
    m._roll_month("2027-02", by_hand=True)
    assert m.data["history"][-1]["fix_total"] == m.data["history"][-1]["fix_paid"] == 120
    assert seasonal["id"] not in m.data["overdue"] and not m._counts_this_month(seasonal)
    assert m.summary()["fix_total"] == 0


async def test_paid_overdue_leaves_without_check_reset(hass, setup):
    """⚙️ „Haken am Monatsanfang zurücksetzen“ aus: ein bezahlter überfälliger Posten verschwindet trotzdem beim Monatswechsel."""
    m = mgr(hass)
    m.data["settings"]["reset_checks"] = False
    m.apply([{"type": "posten_save", "item": {"name": "Kfz-Steuer", "amount": 120, "months": [11], "group": "g01"}}])
    p = m.find("posten", "Kfz-Steuer")
    m._roll_month("2026-12", by_hand=False)
    m.apply([{"type": "paid", "id": p["id"], "value": True}])
    m._roll_month("2027-01", by_hand=False)
    assert p["id"] not in m.data["overdue"] and not m._counts_this_month(p)


async def test_overdue_counts_once_in_statistics(hass, setup):
    """📊 1.0.8-beta.4: 120 € offen im November, bezahlt im Dezember = 120 € im Jahr (nicht 240 €)."""
    m = mgr(hass)
    m.data["month"] = "2026-11"
    m.apply([
        {"type": "posten_save", "item": {"name": "Miete", "amount": 800, "group": "g01"}},
        {"type": "posten_save", "item": {"name": "Kfz-Steuer", "amount": 120, "months": [11], "group": "g01"}},
    ])
    rent, tax = m.find("posten", "Miete"), m.find("posten", "Kfz-Steuer")
    base = m.summary()["fix_total"] - 120
    m.apply([{"type": "paid", "id": rent["id"], "value": True}])
    m._roll_month("2026-12", by_hand=True)
    nov = m.data["history"][-1]
    assert (nov["month"], nov["fix_total"]) == ("2026-11", base)
    m.apply([{"type": "paid", "id": tax["id"], "value": True}])
    assert m.summary()["fix_total"] == base + 120
    m._roll_month("2027-01", by_hand=True)
    assert [h["fix_total"] for h in m.data["history"][-2:]] == [base, base + 120]


async def test_overdue_two_months_in_a_row(hass, setup):
    """➕ 1.0.8-beta.4: Posten gilt im November und Dezember – die Novemberschuld geht nicht verloren."""
    m = mgr(hass)
    m.data["month"] = "2026-11"
    m.apply([{"type": "posten_save", "item": {"name": "Heizöl", "amount": 100, "months": [11, 12], "group": "g01"}},
             {"type": "posten_save", "item": {"name": "Immer", "amount": 7, "months": list(range(1, 13)), "group": "g01"}}])
    p, every = m.find("posten", "Heizöl"), m.find("posten", "Immer")
    m._roll_month("2026-12", by_hand=True)
    assert m.data["overdue"] == {p["id"]: "2026-11"}  # alle 12 Monate = normaler Monatsposten, keine Schuld
    assert m.amount_of(p) == 200 and m.amount_of(every) == 7
    # ✏️ Preis geändert: gilt für beide, solange nichts Abweichendes gemerkt ist
    m.apply([{"type": "posten_save", "item": {"id": p["id"], "amount": 110}}])
    assert m.data["overdue_sum"] == {} and m.amount_of(p) == 220
    m.apply([{"type": "posten_save", "item": {"id": p["id"], "amount": 100}}])
    # 🗓️ auch der Dezember bleibt offen: im Januar 200 €, ohne neuen Monat dazu
    m._roll_month("2027-01", by_hand=False)
    assert m.data["overdue"][p["id"]] == "2026-11" and m.amount_of(p) == 200
    # ⏭️ ausgesetzt: zählt nicht, die Schuld bleibt aber gemerkt
    m.apply([{"type": "posten_skip", "id": p["id"], "value": True}])
    assert not m._counts_this_month(p)
    m._roll_month("2027-02", by_hand=True)
    assert m.amount_of(p) == 200 and m._counts_this_month(p)
    # ✅ bezahlt: ein Haken für alles, danach ist alles weg
    m.apply([{"type": "paid", "id": p["id"], "value": True}])
    m._roll_month("2027-03", by_hand=True)
    assert m.data["overdue"] == {} and m.data["overdue_sum"] == {} and not m._counts_this_month(p)
    assert sum(h["fix_paid"] for h in m.data["history"][-4:]) == 200


async def test_overdue_keeps_special_price(hass, setup):
    """💶 Sonderpreis nur für November, nicht bezahlt: offen bleibt der Sonderpreis."""
    m = mgr(hass)
    m.data["month"] = "2026-11"
    m.apply([{"type": "posten_save", "item": {"name": "Kfz-Steuer", "amount": 120, "months": [11], "group": "g01"}}])
    p = m.find("posten", "Kfz-Steuer")
    m.apply([{"type": "posten_month", "id": p["id"], "amount": 150}])
    m._roll_month("2026-12", by_hand=True)
    assert m.amount_of(p) == 150
    m.apply([{"type": "posten_delete", "id": p["id"]}])
    assert m.data["overdue"] == {} and m.data["overdue_sum"] == {}


async def test_overdue_last_rate_still_counts(hass, setup):
    """💳 1.0.8-beta.4: offene letzte Rate (nur in bestimmten Monaten) zählt nach dem Raten-Ende weiter mit."""
    m = mgr(hass)
    m.data["month"] = "2026-11"
    m.apply([{"type": "konto", "balance": 500},
             {"type": "posten_save", "item": {"name": "Rate", "amount": 50, "months": [5, 11], "until": "2026-11", "group": "g01"}}])
    p = m.find("posten", "Rate")
    m._roll_month("2026-12", by_hand=True)
    s = m.summary()
    assert m.data["overdue"][p["id"]] == "2026-11"
    assert (s["fix_open"], s["available"]) == (50, 450)
    m.apply([{"type": "paid", "id": p["id"], "value": True}])
    assert m.summary()["fix_open"] == 0
    m._roll_month("2027-05", by_hand=True)  # Mai wäre dran, aber die Raten sind durch
    assert not m._counts_this_month(p)
