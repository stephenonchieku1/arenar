class NotificationModel {
  final String id;
  final String organizationId;
  final String? tenantId;
  final String channel; // 'WHATSAPP', 'EMAIL', 'SMS', 'PUSH'
  final String type;
  final String provider;
  final String? providerMessageId;
  final String status; // 'QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED'
  final String? error;
  final DateTime createdAt;

  NotificationModel({
    required this.id,
    required this.organizationId,
    this.tenantId,
    required this.channel,
    required this.type,
    required this.provider,
    this.providerMessageId,
    required this.status,
    this.error,
    required this.createdAt,
  });

  factory NotificationModel.fromJson(Map<String, dynamic> json) {
    return NotificationModel(
      id: json['id'],
      organizationId: json['organization_id'],
      tenantId: json['tenant_id'],
      channel: json['channel'],
      type: json['type'],
      provider: json['provider'],
      providerMessageId: json['provider_message_id'],
      status: json['status'],
      error: json['error'],
      createdAt: DateTime.parse(json['created_at']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'organization_id': organizationId,
      'tenant_id': tenantId,
      'channel': channel,
      'type': type,
      'provider': provider,
      'provider_message_id': providerMessageId,
      'status': status,
      'error': error,
      'created_at': createdAt.toIso8601String(),
    };
  }
}
