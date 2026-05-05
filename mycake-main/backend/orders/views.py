import logging

from django.conf import settings
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Order
from .serializers import OrderCreateSerializer, OrderDetailSerializer, OrderListSerializer
from .services.telegram import dispatch_order_to_telegram, handle_telegram_callback_update

logger = logging.getLogger(__name__)


class HealthView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(
            {
                "ok": True,
                "telegram_configured": bool(settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_GROUP_CHAT_ID),
            }
        )


class OrderCreateView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = serializer.save()

        dispatched_to_telegram = False
        telegram_error = ""

        try:
            dispatched_to_telegram = dispatch_order_to_telegram(order)
        except Exception as exc:
            logger.exception("Telegram dispatch failed for order %s", order.public_id)
            telegram_error = str(exc)

        data = OrderDetailSerializer(order).data
        data["telegram_dispatched"] = dispatched_to_telegram
        if telegram_error:
            data["telegram_error"] = telegram_error

        return Response(data, status=status.HTTP_201_CREATED)


class OrderDetailView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, public_id):
        order = get_object_or_404(Order, public_id=public_id)
        return Response(OrderDetailSerializer(order).data)


class OrderListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        status_filter = request.query_params.get('status')
        phone_filter = request.query_params.get('phone')

        queryset = Order.objects.all()

        if status_filter:
            queryset = queryset.filter(status=status_filter)

        if phone_filter:
            queryset = queryset.filter(customer_phone=phone_filter)

        serializer = OrderListSerializer(queryset, many=True)
        return Response(serializer.data)


class OrderAcceptView(APIView):
    permission_classes = [AllowAny]

    def post(self, request, public_id):
        from .models import OrderStatus, StatusActor
        from .services.telegram import set_order_status, refresh_telegram_message

        order = get_object_or_404(Order, public_id=public_id)

        chef_name = request.data.get('chef_name', '').strip()
        if not chef_name:
            return Response(
                {"detail": "chef_name is required"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            changed = set_order_status(
                order=order,
                status=OrderStatus.ACCEPTED,
                changed_by=StatusActor.STAFF,
                note=f"Accepted by {chef_name}",
            )

            if not changed:
                return Response(
                    {"detail": "Order already in this status"},
                    status=status.HTTP_400_BAD_REQUEST
                )

            order.assigned_chef = chef_name
            order.save(update_fields=["assigned_chef", "updated_at"])

            try:
                refresh_telegram_message(order)
            except Exception:
                logger.exception("Failed to refresh Telegram message after accept")

            return Response(OrderDetailSerializer(order).data, status=status.HTTP_200_OK)

        except Exception as exc:
            logger.exception("Failed to accept order %s", order.public_id)
            return Response(
                {"detail": "Failed to accept order"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class TelegramWebhookView(APIView):
    permission_classes = [AllowAny]

    def post(self, request, secret):
        if secret != settings.TELEGRAM_WEBHOOK_SECRET:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        update = request.data if isinstance(request.data, dict) else {}

        try:
            handled = handle_telegram_callback_update(update)
        except Exception:
            logger.exception("Failed to handle telegram webhook update")
            return Response({"ok": False}, status=status.HTTP_200_OK)

        return Response({"ok": True, "handled": handled}, status=status.HTTP_200_OK)
