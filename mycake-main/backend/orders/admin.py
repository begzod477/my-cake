from django.contrib import admin

from .models import Order, OrderStatusEvent


class OrderStatusEventInline(admin.TabularInline):
    model = OrderStatusEvent
    extra = 0
    readonly_fields = ("status", "changed_by", "note", "created_at")


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = (
        "public_id",
        "customer_phone",
        "status",
        "estimated_price",
        "created_at",
        "telegram_message_id",
    )
    list_filter = ("status", "created_at")
    search_fields = ("public_id", "customer_phone", "customer_name", "summary_text")
    readonly_fields = (
        "public_id",
        "created_at",
        "updated_at",
        "telegram_chat_id",
        "telegram_message_id",
    )
    inlines = [OrderStatusEventInline]


@admin.register(OrderStatusEvent)
class OrderStatusEventAdmin(admin.ModelAdmin):
    list_display = ("order", "status", "changed_by", "created_at")
    list_filter = ("status", "changed_by", "created_at")
    search_fields = ("order__public_id", "note")
