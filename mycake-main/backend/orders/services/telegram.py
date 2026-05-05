import base64
import json
import logging
from typing import Any

import requests
from django.conf import settings
from django.db import transaction

from orders.models import Order, OrderStatus, OrderStatusEvent, StatusActor

logger = logging.getLogger(__name__)


def _telegram_api_url(method: str) -> str:
    return f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/{method}"


def _reply_markup(order: Order) -> str:
    keyboard: dict[str, list] = {"inline_keyboard": []}

    if order.status == OrderStatus.PENDING:
        keyboard["inline_keyboard"].append([
            {"text": "✅ Accept Order", "callback_data": f"ord:{order.pk}:accept"},
        ])

    if order.status in {OrderStatus.PENDING, OrderStatus.ACCEPTED}:
        keyboard["inline_keyboard"].append([
            {"text": "🍰 Prepared", "callback_data": f"ord:{order.pk}:prepared"},
            {"text": "🚚 Delivered", "callback_data": f"ord:{order.pk}:delivered"},
        ])

    return json.dumps(keyboard)


def _order_message_text(order: Order) -> str:
    header = f"Order #{str(order.public_id)[:8]}"
    lines = [
        header,
        f"Phone: {order.customer_phone or '-'}",
        f"Status: {order.get_status_display()}",
    ]

    if order.assigned_chef:
        lines.append(f"Chef: {order.assigned_chef}")

    lines.extend([
        f"Price: ${order.estimated_price}",
        f"Prep: {order.estimated_prep_minutes} min",
    ])

    if order.order_link:
        lines.append(f"Link: {order.order_link}")

    if order.notes:
        lines.append(f"Notes: {order.notes}")

    if order.summary_text:
        lines.append("\nDetails:")
        lines.append(order.summary_text)

    return "\n".join(lines)


def _extract_image_bytes(base64_value: str) -> bytes | None:
    value = (base64_value or "").strip()
    if not value:
        return None

    if value.startswith("data:") and "," in value:
        value = value.split(",", 1)[1]

    try:
        return base64.b64decode(value, validate=False)
    except Exception:
        logger.warning("Failed to decode preview image base64 for order")
        return None


def _telegram_request(method: str, payload: dict[str, Any], files: dict[str, Any] | None = None) -> dict[str, Any]:
    response = requests.post(
        _telegram_api_url(method),
        data=payload,
        files=files,
        timeout=settings.TELEGRAM_REQUEST_TIMEOUT_SECONDS,
    )

    if response.status_code >= 400:
        raise RuntimeError(f"Telegram {method} failed with {response.status_code}: {response.text}")

    body = response.json()
    if not body.get("ok"):
        raise RuntimeError(f"Telegram {method} failed: {body}")

    return body


def _set_telegram_message_reference(order: Order, telegram_result: dict[str, Any], has_photo: bool) -> None:
    message_id = telegram_result.get("message_id")
    chat = telegram_result.get("chat", {})
    chat_id = chat.get("id")

    if message_id is None or chat_id is None:
        return

    order.telegram_message_id = str(message_id)
    order.telegram_chat_id = str(chat_id)
    order.telegram_message_has_photo = has_photo
    order.save(update_fields=["telegram_message_id", "telegram_chat_id", "telegram_message_has_photo", "updated_at"])


def dispatch_order_to_telegram(order: Order) -> bool:
    if not settings.TELEGRAM_BOT_TOKEN or not settings.TELEGRAM_GROUP_CHAT_ID:
        logger.info("Telegram credentials not configured, skipping order dispatch")
        return False

    message_text = _order_message_text(order)
    payload = {
        "chat_id": settings.TELEGRAM_GROUP_CHAT_ID,
        "reply_markup": _reply_markup(order),
    }

    image_bytes = _extract_image_bytes(order.model_image_base64)

    if image_bytes:
        send_photo_payload = {
            **payload,
            "caption": message_text[:1024],
        }
        files = {
            "photo": ("cake-preview.png", image_bytes, "image/png"),
        }
        body = _telegram_request("sendPhoto", send_photo_payload, files=files)
        _set_telegram_message_reference(order, body.get("result", {}), has_photo=True)
        return True

    send_message_payload = {
        **payload,
        "text": message_text[:4096],
    }
    body = _telegram_request("sendMessage", send_message_payload)
    _set_telegram_message_reference(order, body.get("result", {}), has_photo=False)
    return True


@transaction.atomic
def set_order_status(order: Order, status: str, changed_by: str, note: str = "") -> bool:
    if status not in OrderStatus.values:
        raise ValueError(f"Unsupported status: {status}")

    if order.status == status:
        return False

    order.status = status
    order.save(update_fields=["status", "updated_at"])

    OrderStatusEvent.objects.create(
        order=order,
        status=status,
        changed_by=changed_by,
        note=note,
    )
    return True


def refresh_telegram_message(order: Order) -> None:
    if not order.telegram_chat_id or not order.telegram_message_id:
        return

    payload = {
        "chat_id": order.telegram_chat_id,
        "message_id": order.telegram_message_id,
        "reply_markup": _reply_markup(order),
    }

    if order.telegram_message_has_photo:
        payload["caption"] = _order_message_text(order)[:1024]
        _telegram_request("editMessageCaption", payload)
        return

    payload["text"] = _order_message_text(order)[:4096]
    _telegram_request("editMessageText", payload)


def _answer_callback(callback_query_id: str, text: str) -> None:
    if not settings.TELEGRAM_BOT_TOKEN:
        return

    payload = {
        "callback_query_id": callback_query_id,
        "text": text[:180],
    }
    try:
        _telegram_request("answerCallbackQuery", payload)
    except Exception:
        logger.exception("Failed to answer Telegram callback query")


def handle_telegram_callback_update(update: dict[str, Any]) -> bool:
    callback_query = update.get("callback_query")
    if not callback_query:
        return False

    callback_query_id = callback_query.get("id", "")
    callback_data = callback_query.get("data", "")

    if not callback_data.startswith("ord:"):
        _answer_callback(callback_query_id, "Unknown action")
        return True

    parts = callback_data.split(":")
    if len(parts) != 3:
        _answer_callback(callback_query_id, "Bad action payload")
        return True

    _, order_pk, action = parts

    order = Order.objects.filter(pk=order_pk).first()
    if not order:
        _answer_callback(callback_query_id, "Order not found")
        return True

    from_user = callback_query.get("from", {})
    chef_name = from_user.get("username") or from_user.get("first_name") or "Unknown"

    if action == "accept":
        if order.status != OrderStatus.PENDING:
            _answer_callback(callback_query_id, f"Order already {order.get_status_display()}")
            return True

        order.assigned_chef = chef_name
        order.save(update_fields=["assigned_chef", "updated_at"])

        changed = set_order_status(
            order=order,
            status=OrderStatus.ACCEPTED,
            changed_by=StatusActor.STAFF,
            note=f"Accepted by @{chef_name}",
        )

        msg = f"✅ Accepted by @{chef_name}"

    elif action in {OrderStatus.PREPARED, OrderStatus.DELIVERED}:
        if action not in OrderStatus.values:
            _answer_callback(callback_query_id, "Unsupported status")
            return True

        changed = set_order_status(
            order=order,
            status=action,
            changed_by=StatusActor.STAFF,
            note=f"Updated by @{chef_name}",
        )

        msg = f"Updated to {order.get_status_display()}"

    else:
        _answer_callback(callback_query_id, "Unknown action")
        return True

    if changed:
        try:
            refresh_telegram_message(order)
        except Exception:
            logger.exception("Failed to refresh Telegram message for order %s", order.public_id)

    _answer_callback(callback_query_id, msg)
    return True
