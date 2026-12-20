"""🔌 Verbindung zur Karte und zur Offline-App."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError

from .books import get_manager, list_books


def _manager(hass: HomeAssistant, msg: dict[str, Any] | None = None):
    """📚 Das gewünschte Buch (ohne Angabe: das erste). Gibt es das nicht → None."""
    try:
        return get_manager(hass, (msg or {}).get("book"))
    except HomeAssistantError:
        return None


@callback
def async_register(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_apply)
    websocket_api.async_register_command(hass, ws_import)
    websocket_api.async_register_command(hass, ws_pin_set)
    websocket_api.async_register_command(hass, ws_pin_check)
    websocket_api.async_register_command(hass, ws_health)
    websocket_api.async_register_command(hass, ws_errors_clear)
    websocket_api.async_register_command(hass, ws_factory_reset)
    websocket_api.async_register_command(hass, ws_books)
    websocket_api.async_register_command(hass, ws_beleg_set)
    websocket_api.async_register_command(hass, ws_beleg_get)
    websocket_api.async_register_command(hass, ws_beleg_delete)


@websocket_api.websocket_command({vol.Required("type"): "fixkosten/books"})
@callback
def ws_books(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """📚 Alle Bücher (für den Karten-Editor)."""
    connection.send_result(msg["id"], {"books": list_books(hass)})


@websocket_api.websocket_command({vol.Required("type"): "fixkosten/subscribe", vol.Optional("book"): vol.Any(str, None)})
@callback
def ws_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Alles schicken – und bei jeder Änderung nochmal."""
    m = _manager(hass, msg)
    if m is None:
        connection.send_error(msg["id"], "not_ready", "Fixkosten ist noch nicht eingerichtet (oder das Buch gibt es nicht)")
        return

    @callback
    def push() -> None:
        connection.send_message(websocket_api.event_message(msg["id"], m.snapshot()))

    connection.subscriptions[msg["id"]] = m.add_listener(push)
    connection.send_result(msg["id"])
    push()


@websocket_api.websocket_command({
    vol.Required("type"): "fixkosten/apply",
    vol.Optional("book"): vol.Any(str, None),
    vol.Required("ops"): vol.All([dict], vol.Length(max=500)),
})
@websocket_api.async_response
async def ws_apply(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Änderungen anwenden (auch nachgeschickte aus der Offline-App)."""
    m = _manager(hass, msg)
    if m is None:
        connection.send_error(msg["id"], "not_ready", "Fixkosten ist noch nicht eingerichtet (oder das Buch gibt es nicht)")
        return
    user = connection.user.name if connection.user else None
    connection.send_result(msg["id"], {"results": m.apply(msg["ops"], user)})


@websocket_api.websocket_command({
    vol.Required("type"): "fixkosten/import",
    vol.Optional("book"): vol.Any(str, None),
    vol.Required("text"): str,
    vol.Optional("replace", default=False): bool,
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_import(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    m = _manager(hass, msg)
    if m is None:
        connection.send_error(msg["id"], "not_ready", "Fixkosten ist noch nicht eingerichtet (oder das Buch gibt es nicht)")
        return
    try:
        connection.send_result(msg["id"], m.import_csv(msg["text"], msg["replace"]))
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "import_failed", str(err))


@websocket_api.websocket_command({
    vol.Required("type"): "fixkosten/pin/set",
    vol.Optional("book"): vol.Any(str, None),
    vol.Optional("pin"): vol.Any(str, None),
    vol.Optional("old"): vol.Any(str, None),
})
@websocket_api.async_response
async def ws_pin_set(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """🔒 PIN festlegen, ändern oder (leer) entfernen."""
    m = _manager(hass, msg)
    if m is None:
        connection.send_error(msg["id"], "not_ready", "Buch nicht gefunden")
        return
    try:
        m.set_pin(msg.get("pin"), msg.get("old"))
        connection.send_result(msg["id"], {"ok": True})
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "pin", str(err))


@websocket_api.websocket_command({vol.Required("type"): "fixkosten/pin/check", vol.Required("pin"): str, vol.Optional("book"): vol.Any(str, None)})
@websocket_api.async_response
async def ws_pin_check(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    m = _manager(hass, msg)
    if m is None:
        connection.send_error(msg["id"], "not_ready", "Buch nicht gefunden")
        return
    try:
        connection.send_result(msg["id"], {"ok": m.check_pin(msg["pin"])})
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "pin", str(err))


@websocket_api.websocket_command({vol.Required("type"): "fixkosten/health", vol.Optional("book"): vol.Any(str, None)})
@callback
def ws_health(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """🩺 Fehler-Protokoll, Speicher und Umfang."""
    m = _manager(hass, msg)
    if m is None:
        connection.send_error(msg["id"], "not_ready", "Fixkosten ist noch nicht eingerichtet (oder das Buch gibt es nicht)")
        return
    connection.send_result(msg["id"], m.health())


@websocket_api.websocket_command({vol.Required("type"): "fixkosten/errors_clear", vol.Optional("book"): vol.Any(str, None)})
@callback
def ws_errors_clear(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    m = _manager(hass, msg)
    if m is not None:
        m.clear_errors()
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command({vol.Required("type"): "fixkosten/factory_reset", vol.Optional("book"): vol.Any(str, None)})
@websocket_api.require_admin
@callback
def ws_factory_reset(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """💣 Werkseinstellungen (nur Admins) – nur die PIN bleibt."""
    m = _manager(hass, msg)
    if m is None:
        connection.send_error(msg["id"], "not_ready", "Fixkosten ist noch nicht eingerichtet (oder das Buch gibt es nicht)")
        return
    m.factory_reset()
    connection.send_result(msg["id"], {"ok": True})



# 📎 Beleg-Fotos: eigene Befehle (zu groß für den Postausgang der Offline-App, gehen nur mit Netz).
# Die Fotos liegen in /config/fixkosten_belege/ und kommen nur über diese angemeldete Verbindung raus – keine offene Adresse.
@websocket_api.websocket_command({
    vol.Required("type"): "fixkosten/beleg_set",
    vol.Optional("book"): vol.Any(str, None),
    vol.Required("posten"): str,
    vol.Required("data"): vol.All(str, vol.Length(max=4_200_000)),
})
@websocket_api.async_response
async def ws_beleg_set(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    m = _manager(hass, msg)
    if m is None:
        connection.send_error(msg["id"], "not_ready", "Fixkosten ist noch nicht eingerichtet (oder das Buch gibt es nicht)")
        return
    try:
        user = connection.user.name if connection.user else None
        connection.send_result(msg["id"], await m.async_beleg_set(msg["posten"], msg["data"], user))
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "beleg_failed", str(err))


@websocket_api.websocket_command({
    vol.Required("type"): "fixkosten/beleg_get",
    vol.Optional("book"): vol.Any(str, None),
    vol.Required("posten"): str,
})
@websocket_api.async_response
async def ws_beleg_get(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    m = _manager(hass, msg)
    if m is None:
        connection.send_error(msg["id"], "not_ready", "Fixkosten ist noch nicht eingerichtet (oder das Buch gibt es nicht)")
        return
    try:
        connection.send_result(msg["id"], {"data": await m.async_beleg_get(msg["posten"])})
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "beleg_failed", str(err))


@websocket_api.websocket_command({
    vol.Required("type"): "fixkosten/beleg_delete",
    vol.Optional("book"): vol.Any(str, None),
    vol.Required("posten"): str,
})
@websocket_api.async_response
async def ws_beleg_delete(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    m = _manager(hass, msg)
    if m is None:
        connection.send_error(msg["id"], "not_ready", "Fixkosten ist noch nicht eingerichtet (oder das Buch gibt es nicht)")
        return
    user = connection.user.name if connection.user else None
    await m.async_beleg_delete(msg["posten"], user)
    connection.send_result(msg["id"], {"ok": True})
