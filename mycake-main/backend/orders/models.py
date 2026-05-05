import uuid

from django.db import models


class OrderStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    ACCEPTED = "accepted", "Accepted"
    PREPARED = "prepared", "Prepared"
    DELIVERED = "delivered", "Delivered"


class StatusActor(models.TextChoices):
    SYSTEM = "system", "System"
    STAFF = "staff", "Staff"
    USER = "user", "User"


class Order(models.Model):
    public_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    customer_name = models.CharField(max_length=120, blank=True)
    customer_phone = models.CharField(max_length=32, blank=True)
    order_link = models.CharField(max_length=255, blank=True)
    summary_text = models.TextField(blank=True)
    notes = models.TextField(blank=True)
    selection_payload = models.JSONField(default=dict, blank=True)
    estimated_price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    estimated_prep_minutes = models.PositiveIntegerField(default=0)
    model_image_url = models.URLField(blank=True)
    model_image_base64 = models.TextField(blank=True)
    assigned_chef = models.CharField(max_length=120, blank=True)
    status = models.CharField(
        max_length=16,
        choices=OrderStatus.choices,
        default=OrderStatus.PENDING,
    )
    telegram_chat_id = models.CharField(max_length=64, blank=True)
    telegram_message_id = models.CharField(max_length=64, blank=True)
    telegram_message_has_photo = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Order {self.public_id} ({self.get_status_display()})"


class OrderStatusEvent(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="status_events")
    status = models.CharField(max_length=16, choices=OrderStatus.choices)
    changed_by = models.CharField(max_length=16, choices=StatusActor.choices, default=StatusActor.SYSTEM)
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self) -> str:
        return f"{self.order.public_id} -> {self.status}"
