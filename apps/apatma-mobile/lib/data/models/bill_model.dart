enum BillType { rent, water, electricity, garbage, serviceCharge, parking, other }
enum BillStatus { draft, sent, partiallyPaid, paid, overdue, cancelled }

class BillModel {
  final String id;
  final String organizationId;
  final String propertyId;
  final String unitId;
  final String tenantId;
  final BillType billType;
  final String? description;
  final double amount;
  final String billingPeriod; // 'YYYY-MM'
  final DateTime dueDate;
  final BillStatus status;
  final double? previousReading;
  final double? currentReading;
  final double? consumption;
  final double? rate;
  final DateTime createdAt;

  BillModel({
    required this.id,
    required this.organizationId,
    required this.propertyId,
    required this.unitId,
    required this.tenantId,
    required this.billType,
    this.description,
    required this.amount,
    required this.billingPeriod,
    required this.dueDate,
    this.status = BillStatus.draft,
    this.previousReading,
    this.currentReading,
    this.consumption,
    this.rate,
    required this.createdAt,
  });

  factory BillModel.fromJson(Map<String, dynamic> json) {
    return BillModel(
      id: json['id'],
      organizationId: json['organization_id'],
      propertyId: json['property_id'],
      unitId: json['unit_id'],
      tenantId: json['tenant_id'],
      billType: _billTypeFromString(json['bill_type']),
      description: json['description'],
      amount: (json['amount'] as num).toDouble(),
      billingPeriod: json['billing_period'],
      dueDate: DateTime.parse(json['due_date']),
      status: _billStatusFromString(json['status']),
      previousReading: json['previous_reading'] != null ? (json['previous_reading'] as num).toDouble() : null,
      currentReading: json['current_reading'] != null ? (json['current_reading'] as num).toDouble() : null,
      consumption: json['consumption'] != null ? (json['consumption'] as num).toDouble() : null,
      rate: json['rate'] != null ? (json['rate'] as num).toDouble() : null,
      createdAt: DateTime.parse(json['created_at']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'organization_id': organizationId,
      'property_id': propertyId,
      'unit_id': unitId,
      'tenant_id': tenantId,
      'bill_type': _billTypeToString(billType),
      'description': description,
      'amount': amount,
      'billing_period': billingPeriod,
      'due_date': dueDate.toIso8601String().split('T')[0],
      'status': _billStatusToString(status),
      'previous_reading': previousReading,
      'current_reading': currentReading,
      'consumption': consumption,
      'rate': rate,
      'created_at': createdAt.toIso8601String(),
    };
  }

  static BillType _billTypeFromString(String val) {
    switch (val.toUpperCase()) {
      case 'WATER':
        return BillType.water;
      case 'ELECTRICITY':
        return BillType.electricity;
      case 'GARBAGE':
        return BillType.garbage;
      case 'SERVICE_CHARGE':
        return BillType.serviceCharge;
      case 'PARKING':
        return BillType.parking;
      case 'OTHER':
        return BillType.other;
      case 'RENT':
      default:
        return BillType.rent;
    }
  }

  static String _billTypeToString(BillType type) {
    switch (type) {
      case BillType.rent:
        return 'RENT';
      case BillType.water:
        return 'WATER';
      case BillType.electricity:
        return 'ELECTRICITY';
      case BillType.garbage:
        return 'GARBAGE';
      case BillType.serviceCharge:
        return 'SERVICE_CHARGE';
      case BillType.parking:
        return 'PARKING';
      case BillType.other:
        return 'OTHER';
    }
  }

  static BillStatus _billStatusFromString(String? val) {
    switch (val?.toUpperCase()) {
      case 'SENT':
        return BillStatus.sent;
      case 'PARTIALLY_PAID':
        return BillStatus.partiallyPaid;
      case 'PAID':
        return BillStatus.paid;
      case 'OVERDUE':
        return BillStatus.overdue;
      case 'CANCELLED':
        return BillStatus.cancelled;
      case 'DRAFT':
      default:
        return BillStatus.draft;
    }
  }

  static String _billStatusToString(BillStatus status) {
    switch (status) {
      case BillStatus.draft:
        return 'DRAFT';
      case BillStatus.sent:
        return 'SENT';
      case BillStatus.partiallyPaid:
        return 'PARTIALLY_PAID';
      case BillStatus.paid:
        return 'PAID';
      case BillStatus.overdue:
        return 'OVERDUE';
      case BillStatus.cancelled:
        return 'CANCELLED';
    }
  }

  String get typeLabel {
    switch (billType) {
      case BillType.rent:
        return 'Rent';
      case BillType.water:
        return 'Water Bill';
      case BillType.electricity:
        return 'Electricity';
      case BillType.garbage:
        return 'Garbage Fee';
      case BillType.serviceCharge:
        return 'Service Charge';
      case BillType.parking:
        return 'Parking';
      case BillType.other:
        return 'Other';
    }
  }
}
