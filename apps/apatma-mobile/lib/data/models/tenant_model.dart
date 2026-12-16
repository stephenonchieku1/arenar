class TenantModel {
  final String id;
  final String organizationId;
  final String? unitId;
  final String name;
  final String phone;
  final String? whatsappNumber;
  final String? email;
  final DateTime? moveInDate;
  final DateTime? moveOutDate;
  final double deposit;
  final String status;
  final DateTime createdAt;

  TenantModel({
    required this.id,
    required this.organizationId,
    this.unitId,
    required this.name,
    required this.phone,
    this.whatsappNumber,
    this.email,
    this.moveInDate,
    this.moveOutDate,
    this.deposit = 0.0,
    this.status = 'ACTIVE',
    required this.createdAt,
  });

  factory TenantModel.fromJson(Map<String, dynamic> json) {
    return TenantModel(
      id: json['id'],
      organizationId: json['organization_id'],
      unitId: json['unit_id'],
      name: json['name'],
      phone: json['phone'],
      whatsappNumber: json['whatsapp_number'],
      email: json['email'],
      moveInDate: json['move_in_date'] != null ? DateTime.parse(json['move_in_date']) : null,
      moveOutDate: json['move_out_date'] != null ? DateTime.parse(json['move_out_date']) : null,
      deposit: (json['deposit'] as num?)?.toDouble() ?? 0.0,
      status: json['status'] ?? 'ACTIVE',
      createdAt: DateTime.parse(json['created_at']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'organization_id': organizationId,
      'unit_id': unitId,
      'name': name,
      'phone': phone,
      'whatsapp_number': whatsappNumber,
      'email': email,
      'move_in_date': moveInDate?.toIso8601String(),
      'move_out_date': moveOutDate?.toIso8601String(),
      'deposit': deposit,
      'status': status,
      'created_at': createdAt.toIso8601String(),
    };
  }
}
