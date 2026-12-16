enum UnitStatus { vacant, occupied, maintenance }

class UnitModel {
  final String id;
  final String propertyId;
  final String unitNumber;
  final String unitType;
  final double rentAmount;
  final double? _garbageAmount;
  double get garbageAmount => _garbageAmount ?? 0.0;
  final UnitStatus status;
  final DateTime createdAt;

  UnitModel({
    required this.id,
    required this.propertyId,
    required this.unitNumber,
    this.unitType = 'APARTMENT',
    required this.rentAmount,
    double? garbageAmount,
    this.status = UnitStatus.vacant,
    required this.createdAt,
  }) : _garbageAmount = garbageAmount ?? 0.0;

  factory UnitModel.fromJson(Map<String, dynamic> json) {
    return UnitModel(
      id: json['id'],
      propertyId: json['property_id'],
      unitNumber: json['unit_number'],
      unitType: json['unit_type'] ?? 'APARTMENT',
      rentAmount: (json['rent_amount'] as num).toDouble(),
      garbageAmount: (json['garbage_amount'] as num?)?.toDouble() ?? 0.0,
      status: _statusFromString(json['status']),
      createdAt: DateTime.parse(json['created_at']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'property_id': propertyId,
      'unit_number': unitNumber,
      'unit_type': unitType,
      'rent_amount': rentAmount,
      'garbage_amount': garbageAmount,
      'status': status.name.toUpperCase(),
      'created_at': createdAt.toIso8601String(),
    };
  }

  UnitModel copyWith({
    String? id,
    String? propertyId,
    String? unitNumber,
    String? unitType,
    double? rentAmount,
    double? garbageAmount,
    UnitStatus? status,
    DateTime? createdAt,
  }) {
    return UnitModel(
      id: id ?? this.id,
      propertyId: propertyId ?? this.propertyId,
      unitNumber: unitNumber ?? this.unitNumber,
      unitType: unitType ?? this.unitType,
      rentAmount: rentAmount ?? this.rentAmount,
      garbageAmount: garbageAmount ?? this.garbageAmount,
      status: status ?? this.status,
      createdAt: createdAt ?? this.createdAt,
    );
  }

  static UnitStatus _statusFromString(String? val) {
    switch (val?.toUpperCase()) {
      case 'OCCUPIED':
        return UnitStatus.occupied;
      case 'MAINTENANCE':
        return UnitStatus.maintenance;
      case 'VACANT':
      default:
        return UnitStatus.vacant;
    }
  }

  double get fixedMonthlyTotal => rentAmount + garbageAmount;

  String get statusLabel {
    switch (status) {
      case UnitStatus.occupied:
        return 'Occupied';
      case UnitStatus.maintenance:
        return 'Maintenance';
      case UnitStatus.vacant:
        return 'Vacant';
    }
  }

  String get unitTypeDisplay {
    switch (unitType.toUpperCase()) {
      case 'BEDSITTER':
        return 'Bedsitter';
      case 'ONE_BEDROOM':
      case '1_BEDROOM':
      case '1BD':
        return '1 Bedroom';
      case 'TWO_BEDROOM':
      case '2_BEDROOM':
      case '2BD':
        return '2 Bedroom';
      case 'THREE_BEDROOM':
      case '3_BEDROOM':
      case '3BD':
        return '3 Bedroom';
      case 'SINGLE_ROOM':
        return 'Single Room';
      case 'COMMERCIAL':
        return 'Commercial Office';
      case 'SHOP':
        return 'Retail Shop';
      case 'GODOWN':
        return 'Godown / Warehouse';
      case 'APARTMENT':
      default:
        return unitType;
    }
  }
}

