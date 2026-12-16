class PropertyModel {
  final String id;
  final String organizationId;
  final String name;
  final String address;
  final String propertyType;
  final double? latitude;
  final double? longitude;
  final String status;
  final DateTime createdAt;

  PropertyModel({
    required this.id,
    required this.organizationId,
    required this.name,
    required this.address,
    this.propertyType = 'RESIDENTIAL',
    this.latitude,
    this.longitude,
    this.status = 'ACTIVE',
    required this.createdAt,
  });

  factory PropertyModel.fromJson(Map<String, dynamic> json) {
    return PropertyModel(
      id: json['id'],
      organizationId: json['organization_id'],
      name: json['name'],
      address: json['address'],
      propertyType: json['property_type'] ?? 'RESIDENTIAL',
      latitude: json['latitude'] != null ? (json['latitude'] as num).toDouble() : null,
      longitude: json['longitude'] != null ? (json['longitude'] as num).toDouble() : null,
      status: json['status'] ?? 'ACTIVE',
      createdAt: DateTime.parse(json['created_at']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'organization_id': organizationId,
      'name': name,
      'address': address,
      'property_type': propertyType,
      'latitude': latitude,
      'longitude': longitude,
      'status': status,
      'created_at': createdAt.toIso8601String(),
    };
  }
}
