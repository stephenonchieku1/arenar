import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:uuid/uuid.dart';
import '../models/property_model.dart';
import '../models/unit_model.dart';
import '../models/tenant_model.dart';
import '../models/bill_model.dart';
import '../models/payment_model.dart';
import '../models/notification_model.dart';
import '../models/unit_type_rate_model.dart';
import '../models/user_profile_model.dart';

class ApatmaRepository extends ChangeNotifier {
  static final ApatmaRepository _instance = ApatmaRepository._internal();
  factory ApatmaRepository() => _instance;

  ApatmaRepository._internal() {
    _seedData();
    initSupabaseData();
  }

  final _uuid = const Uuid();
  bool _isLoadingFromSupabase = false;
  bool get isLoadingFromSupabase => _isLoadingFromSupabase;

  static const String demoOrgId = '00000000-0000-0000-0000-000000000001';

  // In-Memory Data Stores
  final List<PropertyModel> _properties = [];
  final List<UnitModel> _units = [];
  final List<TenantModel> _tenants = [];
  final List<BillModel> _bills = [];
  final List<PaymentModel> _payments = [];
  final List<NotificationModel> _notifications = [];

  // Getters
  List<PropertyModel> get properties => List.unmodifiable(_properties);
  List<UnitModel> get units => List.unmodifiable(_units);
  List<TenantModel> get tenants => List.unmodifiable(_tenants);
  List<BillModel> get bills => List.unmodifiable(_bills);
  List<PaymentModel> get payments => List.unmodifiable(_payments);
  List<NotificationModel> get notifications => List.unmodifiable(_notifications);

  // ---------------------------------------------------------------------------
  // Supabase Sync & Auto-Initialization
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // Supabase Sync & Auto-Initialization
  // ---------------------------------------------------------------------------
  Future<void> initSupabaseData() async {
    _isLoadingFromSupabase = true;
    notifyListeners();

    try {
      final client = Supabase.instance.client;

      // 1. Properties
      final List<dynamic> propertiesRes = await client.from('properties').select('*');
      if (propertiesRes.isNotEmpty) {
        for (final row in propertiesRes) {
          try {
            final p = PropertyModel.fromJson(row);
            final idx = _properties.indexWhere((existing) => existing.id == p.id);
            if (idx != -1) {
              _properties[idx] = p;
            } else {
              _properties.add(p);
            }
          } catch (e) {
            debugPrint('Error parsing property row: $e');
          }
        }
      }

      // 2. Units
      final List<dynamic> unitsRes = await client.from('units').select('*');
      if (unitsRes.isNotEmpty) {
        for (final row in unitsRes) {
          try {
            final u = UnitModel.fromJson(row);
            final idx = _units.indexWhere((existing) => existing.id == u.id);
            if (idx != -1) {
              _units[idx] = u;
            } else {
              _units.add(u);
            }
          } catch (e) {
            debugPrint('Error parsing unit row: $e');
          }
        }
      }

      // 3. Tenants
      final List<dynamic> tenantsRes = await client.from('tenants').select('*');
      if (tenantsRes.isNotEmpty) {
        for (final row in tenantsRes) {
          try {
            final t = TenantModel.fromJson(row);
            final idx = _tenants.indexWhere((existing) => existing.id == t.id);
            if (idx != -1) {
              _tenants[idx] = t;
            } else {
              _tenants.add(t);
            }
          } catch (e) {
            debugPrint('Error parsing tenant row: $e');
          }
        }
      }

      // 4. Bills
      final List<dynamic> billsRes = await client.from('bills').select('*');
      if (billsRes.isNotEmpty) {
        for (final row in billsRes) {
          try {
            final b = BillModel.fromJson(row);
            final idx = _bills.indexWhere((existing) => existing.id == b.id);
            if (idx != -1) {
              _bills[idx] = b;
            } else {
              _bills.add(b);
            }
          } catch (e) {
            debugPrint('Error parsing bill row: $e');
          }
        }
      }

      // 5. Payments
      final List<dynamic> paymentsRes = await client.from('payments').select('*');
      if (paymentsRes.isNotEmpty) {
        for (final row in paymentsRes) {
          try {
            final pay = PaymentModel.fromJson(row);
            final idx = _payments.indexWhere((existing) => existing.id == pay.id);
            if (idx != -1) {
              _payments[idx] = pay;
            } else {
              _payments.add(pay);
            }
          } catch (e) {
            debugPrint('Error parsing payment row: $e');
          }
        }
      }

      // 6. Notifications
      final List<dynamic> notifRes = await client.from('notifications').select('*');
      if (notifRes.isNotEmpty) {
        for (final row in notifRes) {
          try {
            final n = NotificationModel.fromJson(row);
            final idx = _notifications.indexWhere((existing) => existing.id == n.id);
            if (idx != -1) {
              _notifications[idx] = n;
            } else {
              _notifications.add(n);
            }
          } catch (e) {
            debugPrint('Error parsing notification row: $e');
          }
        }
      }

      // Sync complete from Supabase
    } catch (e) {
      debugPrint('Supabase connection/fetch note: $e');
    } finally {
      _isLoadingFromSupabase = false;
      notifyListeners();
    }
  }



  // ---------------------------------------------------------------------------
  // KPI Dashboard Calculations
  // ---------------------------------------------------------------------------
  int get totalUnits => _units.length;
  int get occupiedUnits => _units.where((u) => u.status == UnitStatus.occupied).length;
  int get vacantUnits => _units.where((u) => u.status == UnitStatus.vacant).length;

  double get totalBilled => _bills.fold(0.0, (sum, b) => sum + b.amount);
  double get totalCollected => _payments.fold(0.0, (sum, p) => sum + p.amount);
  double get outstandingBalance => totalBilled - totalCollected > 0 ? totalBilled - totalCollected : 0.0;
  int get overdueBillsCount => _bills.where((b) => b.status == BillStatus.overdue || (b.status == BillStatus.sent && b.dueDate.isBefore(DateTime.now()))).length;

  // ---------------------------------------------------------------------------
  // Domain Operations (Live Supabase + Optimistic Local State)
  // ---------------------------------------------------------------------------

  // Properties
  Future<void> addProperty(String name, String address, String type) async {
    final prop = PropertyModel(
      id: _uuid.v4(),
      organizationId: demoOrgId,
      name: name,
      address: address,
      propertyType: type,
      createdAt: DateTime.now(),
    );
    _properties.add(prop);
    notifyListeners();

    try {
      final client = Supabase.instance.client;
      // Ensure org exists in Supabase first to satisfy foreign key
      await client.from('organizations').upsert({
        'id': demoOrgId,
        'name': 'Arenar Demo Organization',
        'type': 'PROPERTY_MANAGEMENT',
      });
      await client.from('properties').insert(prop.toJson());
    } catch (e) {
      debugPrint('Error inserting property to Supabase: $e');
    }
  }

  Future<void> deleteProperty(String propertyId) async {
    _properties.removeWhere((p) => p.id == propertyId);

    // Clean up local child units, bills, etc.
    final propertyUnits = _units.where((u) => u.propertyId == propertyId).toList();
    final unitIds = propertyUnits.map((u) => u.id).toSet();

    _units.removeWhere((u) => u.propertyId == propertyId);
    _bills.removeWhere((b) => b.propertyId == propertyId);

    // Unassign tenants linked to these units
    for (int i = 0; i < _tenants.length; i++) {
      if (_tenants[i].unitId != null && unitIds.contains(_tenants[i].unitId)) {
        _tenants[i] = TenantModel(
          id: _tenants[i].id,
          organizationId: _tenants[i].organizationId,
          unitId: null,
          name: _tenants[i].name,
          phone: _tenants[i].phone,
          whatsappNumber: _tenants[i].whatsappNumber,
          email: _tenants[i].email,
          moveInDate: _tenants[i].moveInDate,
          moveOutDate: _tenants[i].moveOutDate,
          deposit: _tenants[i].deposit,
          status: 'INACTIVE',
          createdAt: _tenants[i].createdAt,
        );
      }
    }

    notifyListeners();

    try {
      await Supabase.instance.client.from('properties').delete().eq('id', propertyId);
    } catch (e) {
      debugPrint('Error deleting property in Supabase: $e');
    }
  }

  Future<void> updateProperty({
    required String id,
    required String name,
    required String address,
    required String type,
  }) async {
    final idx = _properties.indexWhere((p) => p.id == id);
    if (idx != -1) {
      final updated = PropertyModel(
        id: id,
        organizationId: _properties[idx].organizationId,
        name: name,
        address: address,
        propertyType: type,
        latitude: _properties[idx].latitude,
        longitude: _properties[idx].longitude,
        status: _properties[idx].status,
        createdAt: _properties[idx].createdAt,
      );
      _properties[idx] = updated;
      notifyListeners();

      try {
        await Supabase.instance.client.from('properties').update({
          'name': name,
          'address': address,
          'property_type': type,
        }).eq('id', id);
      } catch (e) {
        debugPrint('Error updating property in Supabase: $e');
      }
    }
  }

  // Units
  Future<UnitModel> addUnit(
    String propertyId,
    String unitNumber,
    double rentAmount,
    String unitType, {
    double garbageAmount = 0.0,
    UnitStatus status = UnitStatus.vacant,
  }) async {
    final unit = UnitModel(
      id: _uuid.v4(),
      propertyId: propertyId,
      unitNumber: unitNumber,
      rentAmount: rentAmount,
      garbageAmount: garbageAmount,
      unitType: unitType,
      status: status,
      createdAt: DateTime.now(),
    );
    _units.add(unit);
    notifyListeners();

    try {
      await Supabase.instance.client.from('units').insert(unit.toJson());
    } catch (e) {
      debugPrint('Error inserting unit to Supabase: $e');
    }
    return unit;
  }

  Future<void> updateUnit({
    required String id,
    required String unitNumber,
    required double rentAmount,
    double? garbageAmount,
    required String unitType,
    required UnitStatus status,
  }) async {
    final idx = _units.indexWhere((u) => u.id == id);
    if (idx != -1) {
      final updatedUnit = UnitModel(
        id: id,
        propertyId: _units[idx].propertyId,
        unitNumber: unitNumber,
        unitType: unitType,
        rentAmount: rentAmount,
        garbageAmount: garbageAmount ?? _units[idx].garbageAmount,
        status: status,
        createdAt: _units[idx].createdAt,
      );
      _units[idx] = updatedUnit;
      notifyListeners();

      try {
        await Supabase.instance.client.from('units').update(updatedUnit.toJson()).eq('id', id);
      } catch (e) {
        debugPrint('Error updating unit in Supabase: $e');
      }
    }
  }

  Future<void> deleteUnit(String unitId) async {
    _units.removeWhere((u) => u.id == unitId);
    // Unassign unit from any tenant linked to this unit
    for (int i = 0; i < _tenants.length; i++) {
      if (_tenants[i].unitId == unitId) {
        final updatedTenant = TenantModel(
          id: _tenants[i].id,
          organizationId: _tenants[i].organizationId,
          unitId: null,
          name: _tenants[i].name,
          phone: _tenants[i].phone,
          whatsappNumber: _tenants[i].whatsappNumber,
          email: _tenants[i].email,
          moveInDate: _tenants[i].moveInDate,
          moveOutDate: _tenants[i].moveOutDate,
          deposit: _tenants[i].deposit,
          status: _tenants[i].status,
          createdAt: _tenants[i].createdAt,
        );
        _tenants[i] = updatedTenant;

        try {
          await Supabase.instance.client.from('tenants').update({'unit_id': null}).eq('id', updatedTenant.id);
        } catch (_) {}
      }
    }
    notifyListeners();

    try {
      await Supabase.instance.client.from('units').delete().eq('id', unitId);
    } catch (e) {
      debugPrint('Error deleting unit from Supabase: $e');
    }
  }

  TenantModel? getTenantForUnit(String unitId) {
    try {
      return _tenants.firstWhere((t) => t.unitId == unitId && t.status == 'ACTIVE');
    } catch (_) {
      return null;
    }
  }

  List<TenantModel> getPastTenantsForUnit(String unitId) {
    return _tenants
        .where((t) => t.unitId == unitId && t.status != 'ACTIVE')
        .toList()
      ..sort((a, b) {
        final aDate = a.moveOutDate ?? a.createdAt;
        final bDate = b.moveOutDate ?? b.createdAt;
        return bDate.compareTo(aDate); // Newest move-out first
      });
  }

  List<BillModel> getUnitBills(String unitId) {
    return _bills.where((b) => b.unitId == unitId).toList();
  }

  List<PaymentModel> getUnitPayments(String unitId) {
    return _payments.where((p) => p.unitId == unitId).toList();
  }

  // Move-Out Tenant Lifecycle Operation
  Future<void> moveOutTenant({
    required String tenantId,
    required DateTime moveOutDate,
  }) async {
    final idx = _tenants.indexWhere((t) => t.id == tenantId);
    if (idx != -1) {
      final tenant = _tenants[idx];
      final unitId = tenant.unitId;

      final updatedTenant = TenantModel(
        id: tenant.id,
        organizationId: tenant.organizationId,
        unitId: tenant.unitId,
        name: tenant.name,
        phone: tenant.phone,
        whatsappNumber: tenant.whatsappNumber,
        email: tenant.email,
        moveInDate: tenant.moveInDate,
        moveOutDate: moveOutDate,
        deposit: tenant.deposit,
        status: 'INACTIVE',
        createdAt: tenant.createdAt,
      );
      _tenants[idx] = updatedTenant;

      if (unitId != null) {
        final hasOtherActive = _tenants.any((t) => t.unitId == unitId && t.status == 'ACTIVE');
        if (!hasOtherActive) {
          final unitIdx = _units.indexWhere((u) => u.id == unitId);
          if (unitIdx != -1) {
            _units[unitIdx] = UnitModel(
              id: _units[unitIdx].id,
              propertyId: _units[unitIdx].propertyId,
              unitNumber: _units[unitIdx].unitNumber,
              unitType: _units[unitIdx].unitType,
              rentAmount: _units[unitIdx].rentAmount,
              garbageAmount: _units[unitIdx].garbageAmount,
              status: UnitStatus.vacant,
              createdAt: _units[unitIdx].createdAt,
            );

            try {
              await Supabase.instance.client.from('units').update({'status': 'VACANT'}).eq('id', unitId);
            } catch (_) {}
          }
        }
      }

      notifyListeners();

      try {
        await Supabase.instance.client.from('tenants').update({
          'status': 'INACTIVE',
          'move_out_date': moveOutDate.toIso8601String().split('T')[0],
        }).eq('id', tenantId);
      } catch (e) {
        debugPrint('Error updating tenant move-out in Supabase: $e');
      }
    }
  }

  // Assign Existing/New Tenant to Unit
  Future<void> assignTenantToUnit({
    required String tenantId,
    required String unitId,
    required DateTime moveInDate,
  }) async {
    final idx = _tenants.indexWhere((t) => t.id == tenantId);
    if (idx != -1) {
      final tenant = _tenants[idx];
      final updatedTenant = TenantModel(
        id: tenant.id,
        organizationId: tenant.organizationId,
        unitId: unitId,
        name: tenant.name,
        phone: tenant.phone,
        whatsappNumber: tenant.whatsappNumber,
        email: tenant.email,
        moveInDate: moveInDate,
        moveOutDate: null,
        deposit: tenant.deposit,
        status: 'ACTIVE',
        createdAt: tenant.createdAt,
      );
      _tenants[idx] = updatedTenant;

      final unitIdx = _units.indexWhere((u) => u.id == unitId);
      if (unitIdx != -1) {
        _units[unitIdx] = UnitModel(
          id: _units[unitIdx].id,
          propertyId: _units[unitIdx].propertyId,
          unitNumber: _units[unitIdx].unitNumber,
          unitType: _units[unitIdx].unitType,
          rentAmount: _units[unitIdx].rentAmount,
          garbageAmount: _units[unitIdx].garbageAmount,
          status: UnitStatus.occupied,
          createdAt: _units[unitIdx].createdAt,
        );

        try {
          await Supabase.instance.client.from('units').update({'status': 'OCCUPIED'}).eq('id', unitId);
        } catch (_) {}
      }

      notifyListeners();

      try {
        await Supabase.instance.client.from('tenants').update({
          'unit_id': unitId,
          'status': 'ACTIVE',
          'move_in_date': moveInDate.toIso8601String().split('T')[0],
        }).eq('id', tenantId);
      } catch (e) {
        debugPrint('Error assigning tenant in Supabase: $e');
      }
    }
  }

  // Tenants
  Future<TenantModel> addTenant({
    required String name,
    required String phone,
    String? whatsapp,
    String? email,
    String? unitId,
    required double deposit,
  }) async {
    final tenant = TenantModel(
      id: _uuid.v4(),
      organizationId: demoOrgId,
      unitId: unitId,
      name: name,
      phone: phone,
      whatsappNumber: whatsapp ?? phone,
      email: email,
      deposit: deposit,
      moveInDate: DateTime.now(),
      createdAt: DateTime.now(),
    );
    _tenants.add(tenant);

    if (unitId != null) {
      final unitIdx = _units.indexWhere((u) => u.id == unitId);
      if (unitIdx != -1) {
        _units[unitIdx] = UnitModel(
          id: _units[unitIdx].id,
          propertyId: _units[unitIdx].propertyId,
          unitNumber: _units[unitIdx].unitNumber,
          unitType: _units[unitIdx].unitType,
          rentAmount: _units[unitIdx].rentAmount,
          garbageAmount: _units[unitIdx].garbageAmount,
          status: UnitStatus.occupied,
          createdAt: _units[unitIdx].createdAt,
        );

        try {
          await Supabase.instance.client.from('units').update({'status': 'OCCUPIED'}).eq('id', unitId);
        } catch (_) {}
      }
    }
    notifyListeners();

    try {
      await Supabase.instance.client.from('tenants').insert(tenant.toJson());
    } catch (e) {
      debugPrint('Error inserting tenant to Supabase: $e');
    }
    return tenant;
  }


  // Bills & Flagship Generate/Send Workflow
  Future<BillModel> createAndSendBill({
    required String propertyId,
    required String unitId,
    required String tenantId,
    required BillType billType,
    required double amount,
    required String billingPeriod,
    required DateTime dueDate,
    String? description,
    double? previousReading,
    double? currentReading,
    double? consumption,
    double? rate,
    List<String> channels = const ['WHATSAPP', 'EMAIL'],
  }) async {
    final bill = BillModel(
      id: _uuid.v4(),
      organizationId: demoOrgId,
      propertyId: propertyId,
      unitId: unitId,
      tenantId: tenantId,
      billType: billType,
      amount: amount,
      billingPeriod: billingPeriod,
      dueDate: dueDate,
      description: description,
      previousReading: previousReading,
      currentReading: currentReading,
      consumption: consumption,
      rate: rate,
      status: BillStatus.sent,
      createdAt: DateTime.now(),
    );
    _bills.add(bill);

    // Record notification dispatch entries for selected channels
    for (final ch in channels) {
      final notif = NotificationModel(
        id: _uuid.v4(),
        organizationId: demoOrgId,
        tenantId: tenantId,
        channel: ch,
        type: 'BILL_CREATED',
        provider: ch == 'WHATSAPP' ? 'META_WHATSAPP' : (ch == 'EMAIL' ? 'RESEND' : 'AFRICAS_TALKING'),
        providerMessageId: 'prov_${_uuid.v4().substring(0, 8)}',
        status: 'SENT',
        createdAt: DateTime.now(),
      );
      _notifications.add(notif);

      try {
        await Supabase.instance.client.from('notifications').insert(notif.toJson());
      } catch (_) {}
    }

    notifyListeners();

    try {
      await Supabase.instance.client.from('bills').insert(bill.toJson());
    } catch (e) {
      debugPrint('Error inserting bill to Supabase: $e');
    }

    return bill;
  }

  // Monthly Package Bill Generation: Constant Rent + Constant Garbage + Entered Water Bill
  Future<List<BillModel>> createMonthlyBillPackage({
    required String propertyId,
    required String unitId,
    required String tenantId,
    required String billingPeriod,
    required DateTime dueDate,
    required double rentAmount,
    required double garbageAmount,
    required double waterAmount,
    double? previousWaterReading,
    double? currentWaterReading,
    double? waterConsumption,
    double? waterRate,
    List<String> channels = const ['WHATSAPP', 'EMAIL'],
  }) async {
    final List<BillModel> createdBills = [];
    final client = Supabase.instance.client;

    // 1. Constant Rent Bill
    if (rentAmount > 0) {
      final rentBill = BillModel(
        id: _uuid.v4(),
        organizationId: demoOrgId,
        propertyId: propertyId,
        unitId: unitId,
        tenantId: tenantId,
        billType: BillType.rent,
        amount: rentAmount,
        billingPeriod: billingPeriod,
        dueDate: dueDate,
        description: 'Monthly Rent ($billingPeriod)',
        status: BillStatus.sent,
        createdAt: DateTime.now(),
      );
      _bills.add(rentBill);
      createdBills.add(rentBill);
      try {
        await client.from('bills').insert(rentBill.toJson());
      } catch (_) {}
    }

    // 2. Constant Garbage Bill
    if (garbageAmount > 0) {
      final garbageBill = BillModel(
        id: _uuid.v4(),
        organizationId: demoOrgId,
        propertyId: propertyId,
        unitId: unitId,
        tenantId: tenantId,
        billType: BillType.garbage,
        amount: garbageAmount,
        billingPeriod: billingPeriod,
        dueDate: dueDate,
        description: 'Monthly Garbage Fee ($billingPeriod)',
        status: BillStatus.sent,
        createdAt: DateTime.now(),
      );
      _bills.add(garbageBill);
      createdBills.add(garbageBill);
      try {
        await client.from('bills').insert(garbageBill.toJson());
      } catch (_) {}
    }

    // 3. Entered Water Bill
    if (waterAmount > 0) {
      final waterBill = BillModel(
        id: _uuid.v4(),
        organizationId: demoOrgId,
        propertyId: propertyId,
        unitId: unitId,
        tenantId: tenantId,
        billType: BillType.water,
        amount: waterAmount,
        billingPeriod: billingPeriod,
        dueDate: dueDate,
        description: 'Water Consumption ($billingPeriod)',
        previousReading: previousWaterReading,
        currentReading: currentWaterReading,
        consumption: waterConsumption,
        rate: waterRate,
        status: BillStatus.sent,
        createdAt: DateTime.now(),
      );
      _bills.add(waterBill);
      createdBills.add(waterBill);
      try {
        await client.from('bills').insert(waterBill.toJson());
      } catch (_) {}
    }

    // 4. Consolidated Notification Dispatch
    for (final ch in channels) {
      final notif = NotificationModel(
        id: _uuid.v4(),
        organizationId: demoOrgId,
        tenantId: tenantId,
        channel: ch,
        type: 'BILL_CREATED',
        provider: ch == 'WHATSAPP' ? 'META_WHATSAPP' : (ch == 'EMAIL' ? 'RESEND' : 'AFRICAS_TALKING'),
        providerMessageId: 'prov_${_uuid.v4().substring(0, 8)}',
        status: 'SENT',
        createdAt: DateTime.now(),
      );
      _notifications.add(notif);
      try {
        await client.from('notifications').insert(notif.toJson());
      } catch (_) {}
    }

    notifyListeners();
    return createdBills;
  }

  // Payments Ledgering
  Future<PaymentModel> recordPayment({
    required String billId,
    required String tenantId,
    required String unitId,
    required double amount,
    required PaymentMethod method,
    String? reference,
    String? notes,
  }) async {
    final payment = PaymentModel(
      id: _uuid.v4(),
      organizationId: demoOrgId,
      billId: billId,
      tenantId: tenantId,
      unitId: unitId,
      amount: amount,
      paymentMethod: method,
      reference: reference,
      paymentDate: DateTime.now(),
      notes: notes,
      createdAt: DateTime.now(),
    );
    _payments.add(payment);

    // Recalculate bill status
    final billIdx = _bills.indexWhere((b) => b.id == billId);
    BillStatus newStatus = BillStatus.sent;
    if (billIdx != -1) {
      final bill = _bills[billIdx];
      final totalPaidForBill = _payments
          .where((p) => p.billId == billId)
          .fold(0.0, (sum, p) => sum + p.amount);

      if (totalPaidForBill >= bill.amount) {
        newStatus = BillStatus.paid;
      } else if (totalPaidForBill > 0) {
        newStatus = BillStatus.partiallyPaid;
      }

      _bills[billIdx] = BillModel(
        id: bill.id,
        organizationId: bill.organizationId,
        propertyId: bill.propertyId,
        unitId: bill.unitId,
        tenantId: bill.tenantId,
        billType: bill.billType,
        description: bill.description,
        amount: bill.amount,
        billingPeriod: bill.billingPeriod,
        dueDate: bill.dueDate,
        status: newStatus,
        previousReading: bill.previousReading,
        currentReading: bill.currentReading,
        consumption: bill.consumption,
        rate: bill.rate,
        createdAt: bill.createdAt,
      );
    }

    // Add manager push notification log
    final notif = NotificationModel(
      id: _uuid.v4(),
      organizationId: demoOrgId,
      tenantId: tenantId,
      channel: 'PUSH',
      type: 'PAYMENT_RECEIVED',
      provider: 'FCM',
      providerMessageId: 'fcm_${_uuid.v4().substring(0, 8)}',
      status: 'DELIVERED',
      createdAt: DateTime.now(),
    );
    _notifications.add(notif);

    notifyListeners();

    try {
      final client = Supabase.instance.client;
      await client.from('payments').insert(payment.toJson());
      await client.from('bills').update({'status': _billStatusToString(newStatus)}).eq('id', billId);
      await client.from('notifications').insert(notif.toJson());
    } catch (e) {
      debugPrint('Error recording payment to Supabase: $e');
    }

    return payment;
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

  // ---------------------------------------------------------------------------
  // Initial Seed Data (Disabled for clean live Supabase operation)
  // ---------------------------------------------------------------------------
  void _seedData() {}

  // ---------------------------------------------------------------------------
  // Unit Type Rates & User Profile
  // ---------------------------------------------------------------------------
  final List<UnitTypeRate> _unitTypeRates = [
    const UnitTypeRate(
      id: 'ut_bedsitter',
      code: 'BEDSITTER',
      name: 'Bedsitter',
      defaultRent: 7500.0,
      defaultGarbage: 200.0,
      description: 'Studio unit with integrated kitchenette & en-suite washroom',
    ),
    const UnitTypeRate(
      id: 'ut_1bd',
      code: 'ONE_BEDROOM',
      name: '1 Bedroom (1BHD)',
      defaultRent: 12000.0,
      defaultGarbage: 300.0,
      description: 'Independent living room, master bedroom, kitchen & balcony',
    ),
    const UnitTypeRate(
      id: 'ut_2bd',
      code: 'TWO_BEDROOM',
      name: '2 Bedroom (2BHD)',
      defaultRent: 18000.0,
      defaultGarbage: 350.0,
      description: 'Spacious two bedrooms, dining lounge & laundry area',
    ),
    const UnitTypeRate(
      id: 'ut_3bd',
      code: 'THREE_BEDROOM',
      name: '3 Bedroom (3BHD)',
      defaultRent: 28000.0,
      defaultGarbage: 500.0,
      description: 'Executive family suite with master en-suite & guest washroom',
    ),
    const UnitTypeRate(
      id: 'ut_single',
      code: 'SINGLE_ROOM',
      name: 'Single Room',
      defaultRent: 4500.0,
      defaultGarbage: 150.0,
      description: 'Standard single occupant living space with shared amenities',
    ),
    const UnitTypeRate(
      id: 'ut_commercial',
      code: 'COMMERCIAL',
      name: 'Commercial Office',
      defaultRent: 35000.0,
      defaultGarbage: 600.0,
      description: 'Professional commercial space for offices, clinics & agencies',
    ),
    const UnitTypeRate(
      id: 'ut_shop',
      code: 'SHOP',
      name: 'Retail Shop',
      defaultRent: 20000.0,
      defaultGarbage: 400.0,
      description: 'Street or ground-level storefront unit with high foot traffic',
    ),
    const UnitTypeRate(
      id: 'ut_godown',
      code: 'GODOWN',
      name: 'Godown / Warehouse',
      defaultRent: 45000.0,
      defaultGarbage: 800.0,
      description: 'Industrial storage, distribution or light manufacturing space',
    ),
  ];

  UserProfile _userProfile = const UserProfile();

  List<UnitTypeRate> get unitTypeRates => List.unmodifiable(_unitTypeRates);
  UserProfile get userProfile => _userProfile;

  UnitTypeRate? getUnitTypeRate(String code) {
    try {
      return _unitTypeRates.firstWhere(
        (r) =>
            r.code.toUpperCase() == code.toUpperCase() ||
            (code.toUpperCase() == '1BD' && r.code == 'ONE_BEDROOM') ||
            (code.toUpperCase() == '2BD' && r.code == 'TWO_BEDROOM') ||
            (code.toUpperCase() == '3BD' && r.code == 'THREE_BEDROOM') ||
            (code.toUpperCase() == '1BHD' && r.code == 'ONE_BEDROOM') ||
            (code.toUpperCase() == '2BHD' && r.code == 'TWO_BEDROOM') ||
            (code.toUpperCase() == '3BHD' && r.code == 'THREE_BEDROOM'),
      );
    } catch (_) {
      return null;
    }
  }

  Future<void> updateUnitTypeRate(
    String code, {
    required double defaultRent,
    required double defaultGarbage,
    String? name,
    String? description,
    bool applyToExistingUnits = false,
  }) async {
    final idx = _unitTypeRates.indexWhere((r) => r.code.toUpperCase() == code.toUpperCase());
    if (idx != -1) {
      final old = _unitTypeRates[idx];
      _unitTypeRates[idx] = old.copyWith(
        defaultRent: defaultRent,
        defaultGarbage: defaultGarbage,
        name: name ?? old.name,
        description: description ?? old.description,
      );
    } else {
      _unitTypeRates.add(UnitTypeRate(
        id: 'ut_${code.toLowerCase()}',
        code: code.toUpperCase(),
        name: name ?? code,
        defaultRent: defaultRent,
        defaultGarbage: defaultGarbage,
        description: description ?? '',
      ));
    }

    if (applyToExistingUnits) {
      final client = Supabase.instance.client;
      for (int i = 0; i < _units.length; i++) {
        final u = _units[i];
        final matches = (u.unitType.toUpperCase() == code.toUpperCase()) ||
            (code.toUpperCase() == 'ONE_BEDROOM' && (u.unitType == '1_BEDROOM' || u.unitType == '1BD')) ||
            (code.toUpperCase() == 'TWO_BEDROOM' && (u.unitType == '2_BEDROOM' || u.unitType == '2BD')) ||
            (code.toUpperCase() == 'THREE_BEDROOM' && (u.unitType == '3_BEDROOM' || u.unitType == '3BD'));

        if (matches) {
          final updated = u.copyWith(rentAmount: defaultRent, garbageAmount: defaultGarbage);
          _units[i] = updated;
          try {
            await client.from('units').update({
              'rent_amount': defaultRent,
              'garbage_amount': defaultGarbage,
            }).eq('id', u.id);
          } catch (_) {}
        }
      }
    }

    notifyListeners();
  }

  void updateUserProfile({
    String? fullName,
    String? email,
    String? phone,
    String? role,
    String? organizationName,
    String? businessNumber,
    String? kraPin,
    String? defaultCurrency,
    int? defaultDueDay,
    double? defaultWaterRate,
  }) {
    _userProfile = _userProfile.copyWith(
      fullName: fullName,
      email: email,
      phone: phone,
      role: role,
      organizationName: organizationName,
      businessNumber: businessNumber,
      kraPin: kraPin,
      defaultCurrency: defaultCurrency,
      defaultDueDay: defaultDueDay,
      defaultWaterRate: defaultWaterRate,
    );
    notifyListeners();
  }
}
