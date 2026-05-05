from rest_framework import serializers

from .models import Order, OrderStatusEvent, StatusActor


class OrderStatusEventSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    changed_by_label = serializers.CharField(source="get_changed_by_display", read_only=True)

    class Meta:
        model = OrderStatusEvent
        fields = [
            "status",
            "status_label",
            "changed_by",
            "changed_by_label",
            "note",
            "created_at",
        ]


class OrderCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = [
            "customer_name",
            "customer_phone",
            "order_link",
            "summary_text",
            "selection_payload",
            "estimated_price",
            "estimated_prep_minutes",
            "model_image_url",
            "model_image_base64",
            "notes",
        ]

    def validate(self, attrs):
        customer_phone = attrs.get("customer_phone", "").strip()
        if not customer_phone:
            raise serializers.ValidationError({"customer_phone": "Customer phone is required."})

        attrs["customer_phone"] = customer_phone
        attrs["customer_name"] = attrs.get("customer_name", "").strip()
        attrs["order_link"] = attrs.get("order_link", "").strip()
        attrs["summary_text"] = attrs.get("summary_text", "").strip()
        attrs["model_image_url"] = attrs.get("model_image_url", "").strip()
        attrs["model_image_base64"] = attrs.get("model_image_base64", "").strip()
        return attrs

    def create(self, validated_data):
        order = Order.objects.create(**validated_data)
        OrderStatusEvent.objects.create(
            order=order,
            status=order.status,
            changed_by=StatusActor.SYSTEM,
            note="Order created from mobile app",
        )
        return order


class OrderDetailSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    status_history = OrderStatusEventSerializer(source="status_events", many=True, read_only=True)

    class Meta:
        model = Order
        fields = [
            "public_id",
            "customer_name",
            "customer_phone",
            "order_link",
            "summary_text",
            "selection_payload",
            "estimated_price",
            "estimated_prep_minutes",
            "model_image_url",
            "status",
            "status_label",
            "status_history",
            "assigned_chef",
            "notes",
            "created_at",
            "updated_at",
        ]


class OrderListSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Order
        fields = [
            "public_id",
            "customer_phone",
            "status",
            "status_label",
            "assigned_chef",
            "estimated_price",
            "created_at",
        ]
