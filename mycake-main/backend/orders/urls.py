from django.urls import path

from .views import (
    HealthView,
    OrderCreateView,
    OrderDetailView,
    OrderListView,
    OrderAcceptView,
    TelegramWebhookView,
)

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    path("orders/", OrderCreateView.as_view(), name="order-create"),
    path("orders/list/", OrderListView.as_view(), name="order-list"),
    path("orders/<uuid:public_id>/", OrderDetailView.as_view(), name="order-detail"),
    path("orders/<uuid:public_id>/accept/", OrderAcceptView.as_view(), name="order-accept"),
    path("telegram/webhook/<str:secret>/", TelegramWebhookView.as_view(), name="telegram-webhook"),
]
