enum PaymentMethod { cash, mpesa, bank, other }

class PaymentModel {
  final String id;
  final String organizationId;
  final String billId;
  final String tenantId;
  final String unitId;
  final double amount;
  final PaymentMethod paymentMethod;
  final String? reference;
  final DateTime paymentDate;
  final String status;
  final String? notes;
  final DateTime createdAt;

  PaymentModel({
    required this.id,
    required this.organizationId,
    required this.billId,
    required this.tenantId,
    required this.unitId,
    required this.amount,
    required this.paymentMethod,
    this.reference,
    required this.paymentDate,
    this.status = 'COMPLETED',
    this.notes,
    required this.createdAt,
  });

  factory PaymentModel.fromJson(Map<String, dynamic> json) {
    return PaymentModel(
      id: json['id'],
      organizationId: json['organization_id'],
      billId: json['bill_id'],
      tenantId: json['tenant_id'],
      unitId: json['unit_id'],
      amount: (json['amount'] as num).toDouble(),
      paymentMethod: _methodFromString(json['payment_method']),
      reference: json['reference'],
      paymentDate: DateTime.parse(json['payment_date']),
      status: json['status'] ?? 'COMPLETED',
      notes: json['notes'],
      createdAt: DateTime.parse(json['created_at']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'organization_id': organizationId,
      'bill_id': billId,
      'tenant_id': tenantId,
      'unit_id': unitId,
      'amount': amount,
      'payment_method': paymentMethod.name.toUpperCase(),
      'reference': reference,
      'payment_date': paymentDate.toIso8601String(),
      'status': status,
      'notes': notes,
      'created_at': createdAt.toIso8601String(),
    };
  }

  static PaymentMethod _methodFromString(String val) {
    switch (val.toUpperCase()) {
      case 'MPESA':
        return PaymentMethod.mpesa;
      case 'BANK':
        return PaymentMethod.bank;
      case 'OTHER':
        return PaymentMethod.other;
      case 'CASH':
      default:
        return PaymentMethod.cash;
    }
  }

  String get methodLabel {
    switch (paymentMethod) {
      case PaymentMethod.mpesa:
        return 'M-Pesa';
      case PaymentMethod.bank:
        return 'Bank Transfer';
      case PaymentMethod.other:
        return 'Other';
      case PaymentMethod.cash:
        return 'Cash';
    }
  }
}
