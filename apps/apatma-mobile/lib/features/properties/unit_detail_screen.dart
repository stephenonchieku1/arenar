import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/bill_model.dart';
import '../../data/models/payment_model.dart';
import '../../data/models/unit_model.dart';
import '../../data/models/tenant_model.dart';
import '../../data/providers/apatma_providers.dart';

class UnitDetailScreen extends ConsumerStatefulWidget {
  final String unitId;

  const UnitDetailScreen({
    super.key,
    required this.unitId,
  });

  @override
  ConsumerState<UnitDetailScreen> createState() => _UnitDetailScreenState();
}

class _UnitDetailScreenState extends ConsumerState<UnitDetailScreen> {
  void _showEditUnitDialog(BuildContext context, UnitModel unit) {
    final unitNumCtrl = TextEditingController(text: unit.unitNumber);
    final rentCtrl = TextEditingController(text: unit.rentAmount.toStringAsFixed(0));
    final garbageCtrl = TextEditingController(text: unit.garbageAmount.toStringAsFixed(0));
    String unitType = unit.unitType;
    UnitStatus status = unit.status;

    showDialog(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) {
          return AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Text('Edit Unit ${unit.unitNumber}', style: const TextStyle(fontWeight: FontWeight.bold)),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  TextField(
                    controller: unitNumCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Unit Number / Identifier',
                      hintText: 'e.g. A101, Suite 202',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: rentCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Monthly Rent (KES)',
                      helperText: 'Fixed charge (set once, constant)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: garbageCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Monthly Garbage Fee (KES)',
                      helperText: 'Fixed charge (set once, constant)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 14),
                  DropdownButtonFormField<String>(
                    initialValue: unitType,
                    decoration: const InputDecoration(
                      labelText: 'Unit Type',
                      border: OutlineInputBorder(),
                    ),
                    items: const [
                      DropdownMenuItem(value: 'BEDSITTER', child: Text('Bedsitter')),
                      DropdownMenuItem(value: 'ONE_BEDROOM', child: Text('1 Bedroom')),
                      DropdownMenuItem(value: 'TWO_BEDROOM', child: Text('2 Bedroom')),
                      DropdownMenuItem(value: 'THREE_BEDROOM', child: Text('3 Bedroom')),
                      DropdownMenuItem(value: 'SINGLE_ROOM', child: Text('Single Room')),
                      DropdownMenuItem(value: 'COMMERCIAL', child: Text('Commercial Office')),
                      DropdownMenuItem(value: 'SHOP', child: Text('Retail Shop')),
                      DropdownMenuItem(value: 'GODOWN', child: Text('Godown / Warehouse')),
                    ],
                    onChanged: (val) {
                      if (val != null) setDialogState(() => unitType = val);
                    },
                  ),
                  const SizedBox(height: 14),
                  DropdownButtonFormField<UnitStatus>(
                    initialValue: status,
                    decoration: const InputDecoration(
                      labelText: 'Occupancy Status',
                      border: OutlineInputBorder(),
                    ),
                    items: UnitStatus.values.map((s) {
                      String label = 'Vacant';
                      if (s == UnitStatus.occupied) label = 'Occupied';
                      if (s == UnitStatus.maintenance) label = 'Maintenance';
                      return DropdownMenuItem(value: s, child: Text(label));
                    }).toList(),
                    onChanged: (val) {
                      if (val != null) setDialogState(() => status = val);
                    },
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Cancel'),
              ),
              ElevatedButton(
                onPressed: () {
                  final rentVal = double.tryParse(rentCtrl.text) ?? unit.rentAmount;
                  final garbageVal = double.tryParse(garbageCtrl.text) ?? unit.garbageAmount;
                  if (unitNumCtrl.text.trim().isNotEmpty) {
                    ref.read(apatmaRepositoryProvider).updateUnit(
                          id: unit.id,
                          unitNumber: unitNumCtrl.text.trim(),
                          rentAmount: rentVal,
                          garbageAmount: garbageVal,
                          unitType: unitType,
                          status: status,
                        );
                    Navigator.pop(context);
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Unit updated successfully!'),
                        backgroundColor: AppColors.success,
                      ),
                    );
                  }
                },
                style: ElevatedButton.styleFrom(backgroundColor: AppColors.accent),
                child: const Text('Save Changes', style: TextStyle(color: Colors.white)),
              ),
            ],
          );
        },
      ),
    );
  }

  void _confirmDeleteUnit(BuildContext context, UnitModel unit) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        title: Text('Delete Unit ${unit.unitNumber}?'),
        content: const Text(
          'Are you sure you want to delete this unit? Any assigned tenant will be unlinked. This action cannot be undone.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () {
              ref.read(apatmaRepositoryProvider).deleteUnit(unit.id);
              Navigator.pop(context);
              context.pop(); // Go back to properties screen
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text('Unit ${unit.unitNumber} deleted'),
                  backgroundColor: Colors.redAccent,
                ),
              );
            },
            style: ElevatedButton.styleFrom(backgroundColor: Colors.redAccent),
            child: const Text('Delete', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  void _showMoveOutDialog(BuildContext context, TenantModel tenant) {
    DateTime selectedMoveOutDate = DateTime.now();

    showDialog(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) {
          return AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Text('Move Out ${tenant.name}?', style: const TextStyle(fontWeight: FontWeight.bold)),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Record move-out date for ${tenant.name}. The unit will be marked Vacant, and tenant record will be saved in Tenancy History.',
                  style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                ),
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.background,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Move-Out Date: ${DateFormat('MMM d, yyyy').format(selectedMoveOutDate)}',
                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
                      ),
                      TextButton(
                        onPressed: () async {
                          final picked = await showDatePicker(
                            context: context,
                            initialDate: selectedMoveOutDate,
                            firstDate: DateTime(2020),
                            lastDate: DateTime(2030),
                          );
                          if (picked != null) {
                            setDialogState(() => selectedMoveOutDate = picked);
                          }
                        },
                        child: const Text('Change Date'),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Cancel'),
              ),
              ElevatedButton(
                onPressed: () {
                  ref.read(apatmaRepositoryProvider).moveOutTenant(
                        tenantId: tenant.id,
                        moveOutDate: selectedMoveOutDate,
                      );
                  Navigator.pop(context);
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text('${tenant.name} moved out on ${DateFormat('MMM d, yyyy').format(selectedMoveOutDate)}'),
                      backgroundColor: Colors.orange,
                    ),
                  );
                },
                style: ElevatedButton.styleFrom(backgroundColor: Colors.orange),
                child: const Text('Confirm Move Out', style: TextStyle(color: Colors.white)),
              ),
            ],
          );
        },
      ),
    );
  }

  void _showAssignTenantDialog(BuildContext context, UnitModel unit) {
    final nameCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final emailCtrl = TextEditingController();
    final depositCtrl = TextEditingController(text: unit.rentAmount.toStringAsFixed(0));
    DateTime moveInDate = DateTime.now();

    showDialog(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) {
          return AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Text('Assign Tenant to Unit ${unit.unitNumber}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  TextField(
                    controller: nameCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Tenant Full Name',
                      hintText: 'e.g. Mary Muthoni',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: phoneCtrl,
                    keyboardType: TextInputType.phone,
                    decoration: const InputDecoration(
                      labelText: 'Phone Number',
                      hintText: '+254712345678',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: emailCtrl,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(
                      labelText: 'Email Address (Optional)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: depositCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Deposit Amount (KES)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppColors.background,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'Move-In: ${DateFormat('MMM d, yyyy').format(moveInDate)}',
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
                        ),
                        TextButton(
                          onPressed: () async {
                            final picked = await showDatePicker(
                              context: context,
                              initialDate: moveInDate,
                              firstDate: DateTime(2020),
                              lastDate: DateTime(2030),
                            );
                            if (picked != null) {
                              setDialogState(() => moveInDate = picked);
                            }
                          },
                          child: const Text('Change Date', style: TextStyle(fontSize: 12)),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Cancel'),
              ),
              ElevatedButton(
                onPressed: () {
                  final dep = double.tryParse(depositCtrl.text) ?? 0.0;
                  if (nameCtrl.text.trim().isNotEmpty && phoneCtrl.text.trim().isNotEmpty) {
                    ref.read(apatmaRepositoryProvider).addTenant(
                          name: nameCtrl.text.trim(),
                          phone: phoneCtrl.text.trim(),
                          email: emailCtrl.text.trim().isNotEmpty ? emailCtrl.text.trim() : null,
                          unitId: unit.id,
                          deposit: dep,
                        );
                    Navigator.pop(context);
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text('${nameCtrl.text.trim()} assigned to Unit ${unit.unitNumber}!'),
                        backgroundColor: AppColors.success,
                      ),
                    );
                  }
                },
                style: ElevatedButton.styleFrom(backgroundColor: AppColors.accent),
                child: const Text('Assign & Move In', style: TextStyle(color: Colors.white)),
              ),
            ],
          );
        },
      ),
    );
  }

  void _showAddBillDialog(BuildContext context, UnitModel unit, TenantModel? tenant, {String? initialPeriod}) {
    bool isMonthlyPackage = true;
    final waterBills = ref
        .read(apatmaRepositoryProvider)
        .getUnitBills(unit.id)
        .where((b) => b.billType == BillType.water)
        .toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    final lastReading =
        waterBills.isNotEmpty ? (waterBills.last.currentReading ?? 0.0) : 0.0;

    final prevReadingCtrl = TextEditingController(
      text: lastReading > 0 ? lastReading.toStringAsFixed(0) : '0',
    );
    final currReadingCtrl = TextEditingController(
      text: lastReading > 0 ? lastReading.toStringAsFixed(0) : '0',
    );
    final unitsConsumedCtrl = TextEditingController(text: '0');
    final rateCtrl = TextEditingController(text: '200'); // Default KES 200/unit for Water
    final customAmountCtrl = TextEditingController(text: unit.rentAmount.toStringAsFixed(0));
    final descCtrl = TextEditingController();
    BillType customSelectedType = BillType.rent;
    String period = initialPeriod ?? DateFormat('yyyy-MM').format(DateTime.now());
    DateTime dueDate = DateTime.now().add(const Duration(days: 5));

    double calculateWaterAmount() {
      final prev = double.tryParse(prevReadingCtrl.text) ?? 0.0;
      final curr = double.tryParse(currReadingCtrl.text) ?? 0.0;
      final rate = double.tryParse(rateCtrl.text) ?? 200.0;
      final units = (curr >= prev) ? (curr - prev) : 0.0;
      return units * rate;
    }

    void updateWaterCalculation(StateSetter setDialogState) {
      final prev = double.tryParse(prevReadingCtrl.text);
      final curr = double.tryParse(currReadingCtrl.text);
      if (prev != null && curr != null && curr >= prev) {
        unitsConsumedCtrl.text = (curr - prev).toStringAsFixed(0);
      }
      setDialogState(() {});
    }

    showDialog(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) {
          final waterAmount = calculateWaterAmount();
          final monthlyTotal = unit.rentAmount + unit.garbageAmount + waterAmount;

          return AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Row(
              children: [
                const Icon(Icons.receipt_long_rounded, color: AppColors.accent, size: 22),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Bill for Unit ${unit.unitNumber}',
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                  ),
                ),
              ],
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Mode Selector Tabs
                  Row(
                    children: [
                      Expanded(
                        child: ChoiceChip(
                          label: const Center(
                            child: Text(
                              'Monthly (Water Only)',
                              style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold),
                            ),
                          ),
                          selected: isMonthlyPackage,
                          selectedColor: AppColors.accent,
                          labelStyle: TextStyle(
                            color: isMonthlyPackage ? Colors.white : AppColors.textPrimary,
                          ),
                          onSelected: (val) {
                            if (val) setDialogState(() => isMonthlyPackage = true);
                          },
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: ChoiceChip(
                          label: const Center(
                            child: Text(
                              'Custom Single Bill',
                              style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold),
                            ),
                          ),
                          selected: !isMonthlyPackage,
                          selectedColor: AppColors.accent,
                          labelStyle: TextStyle(
                            color: !isMonthlyPackage ? Colors.white : AppColors.textPrimary,
                          ),
                          onSelected: (val) {
                            if (val) setDialogState(() => isMonthlyPackage = false);
                          },
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  if (isMonthlyPackage) ...[
                    // Constant Charges Summary Card
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF1F5F9), // Slate 100
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Row(
                            children: [
                              Icon(Icons.lock_outline_rounded, size: 14, color: AppColors.textSecondary),
                              SizedBox(width: 4),
                              Text(
                                'Fixed Monthly Constants (Set Once on Unit)',
                                style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppColors.textSecondary),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text('🏠 Monthly Rent:', style: TextStyle(fontSize: 12)),
                              Text(
                                AppFormatters.formatCurrency(unit.rentAmount),
                                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
                              ),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text('🗑️ Monthly Garbage:', style: TextStyle(fontSize: 12)),
                              Text(
                                AppFormatters.formatCurrency(unit.garbageAmount),
                                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),

                    // Water Meter Reading Entry Card
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: Colors.blue.withValues(alpha: 0.05),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: Colors.blue.withValues(alpha: 0.2)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Row(
                            children: [
                              Icon(Icons.water_drop_rounded, size: 16, color: Colors.blue),
                              SizedBox(width: 6),
                              Text(
                                'Enter This Month\'s Water Meter Reading',
                                style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Colors.blue),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: prevReadingCtrl,
                                  keyboardType: TextInputType.number,
                                  decoration: const InputDecoration(
                                    labelText: 'Prev Meter',
                                    border: OutlineInputBorder(),
                                    isDense: true,
                                  ),
                                  onChanged: (_) => updateWaterCalculation(setDialogState),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: TextField(
                                  controller: currReadingCtrl,
                                  keyboardType: TextInputType.number,
                                  decoration: const InputDecoration(
                                    labelText: 'Curr Meter',
                                    border: OutlineInputBorder(),
                                    isDense: true,
                                  ),
                                  onChanged: (_) => updateWaterCalculation(setDialogState),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: unitsConsumedCtrl,
                                  keyboardType: TextInputType.number,
                                  decoration: const InputDecoration(
                                    labelText: 'Units Consumed',
                                    border: OutlineInputBorder(),
                                    isDense: true,
                                  ),
                                  onChanged: (_) {
                                    final u = double.tryParse(unitsConsumedCtrl.text) ?? 0.0;
                                    final p = double.tryParse(prevReadingCtrl.text) ?? 0.0;
                                    currReadingCtrl.text = (p + u).toStringAsFixed(0);
                                    setDialogState(() {});
                                  },
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: TextField(
                                  controller: rateCtrl,
                                  keyboardType: TextInputType.number,
                                  decoration: const InputDecoration(
                                    labelText: 'Rate / Unit (KES)',
                                    border: OutlineInputBorder(),
                                    isDense: true,
                                  ),
                                  onChanged: (_) => setDialogState(() {}),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text('Calculated Water Charge:', style: TextStyle(fontSize: 12, color: Colors.blueGrey)),
                              Text(
                                AppFormatters.formatCurrency(waterAmount),
                                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Colors.blue),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),

                    // Total Statement Live Summary
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: 0.04),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppColors.primary.withValues(alpha: 0.15)),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Total Monthly Due',
                                style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: AppColors.textPrimary),
                              ),
                              Text(
                                'Rent + Garbage + Water',
                                style: TextStyle(fontSize: 11, color: AppColors.textSecondary),
                              ),
                            ],
                          ),
                          Text(
                            AppFormatters.formatCurrency(monthlyTotal),
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 17,
                              color: AppColors.accent,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ] else ...[
                    // Custom Single Bill Form
                    DropdownButtonFormField<BillType>(
                      initialValue: customSelectedType,
                      decoration: const InputDecoration(
                        labelText: 'Bill Type',
                        border: OutlineInputBorder(),
                      ),
                      items: BillType.values.map((type) {
                        return DropdownMenuItem(
                          value: type,
                          child: Text(type.name.toUpperCase()),
                        );
                      }).toList(),
                      onChanged: (val) {
                        if (val != null) {
                          setDialogState(() {
                            customSelectedType = val;
                            if (val == BillType.rent) {
                              customAmountCtrl.text = unit.rentAmount.toStringAsFixed(0);
                            } else if (val == BillType.garbage) {
                              customAmountCtrl.text = unit.garbageAmount > 0
                                  ? unit.garbageAmount.toStringAsFixed(0)
                                  : '300';
                            }
                          });
                        }
                      },
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: customAmountCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Total Bill Amount (KES)',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: descCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Description (Optional)',
                        hintText: 'e.g. Ad-hoc charge',
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ],

                  if (tenant == null) ...[
                    const SizedBox(height: 12),
                    const Text(
                      'Note: Unit currently has no active tenant. Bill will be logged to unit.',
                      style: TextStyle(color: Colors.orange, fontSize: 12),
                    ),
                  ],
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Cancel'),
              ),
              ElevatedButton(
                onPressed: () async {
                  final tenantId = tenant?.id ?? 'unassigned_tenant';

                  if (isMonthlyPackage) {
                    final prev = double.tryParse(prevReadingCtrl.text);
                    final curr = double.tryParse(currReadingCtrl.text);
                    final units = double.tryParse(unitsConsumedCtrl.text);
                    final rate = double.tryParse(rateCtrl.text);

                    await ref.read(apatmaRepositoryProvider).createMonthlyBillPackage(
                          propertyId: unit.propertyId,
                          unitId: unit.id,
                          tenantId: tenantId,
                          billingPeriod: period,
                          dueDate: dueDate,
                          rentAmount: unit.rentAmount,
                          garbageAmount: unit.garbageAmount,
                          waterAmount: waterAmount,
                          previousWaterReading: prev,
                          currentWaterReading: curr,
                          waterConsumption: units,
                          waterRate: rate,
                        );

                    if (context.mounted) {
                      Navigator.pop(context);
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text(
                            'Monthly bill package generated! Total: ${AppFormatters.formatCurrency(monthlyTotal)}',
                          ),
                          backgroundColor: AppColors.success,
                        ),
                      );
                    }
                  } else {
                    final amt = double.tryParse(customAmountCtrl.text) ?? 0.0;
                    if (amt > 0) {
                      await ref.read(apatmaRepositoryProvider).createAndSendBill(
                            propertyId: unit.propertyId,
                            unitId: unit.id,
                            tenantId: tenantId,
                            billType: customSelectedType,
                            amount: amt,
                            billingPeriod: period,
                            dueDate: dueDate,
                            description: descCtrl.text.isNotEmpty ? descCtrl.text : null,
                          );

                      if (context.mounted) {
                        Navigator.pop(context);
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Custom bill created & sent!'),
                            backgroundColor: AppColors.success,
                          ),
                        );
                      }
                    }
                  }
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.accent,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                ),
                child: Text(
                  isMonthlyPackage ? 'Dispatch Monthly Bill' : 'Save & Send Bill',
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  void _showRecordPaymentDialog(BuildContext context, BillModel bill) {
    final amtCtrl = TextEditingController(text: (bill.amount).toStringAsFixed(0));
    final refCtrl = TextEditingController();
    PaymentMethod method = PaymentMethod.mpesa;

    showDialog(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) {
          return AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Text('Record Payment - ${bill.billType.name.toUpperCase()}', style: const TextStyle(fontWeight: FontWeight.bold)),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: amtCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Payment Amount (KES)',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 14),
                DropdownButtonFormField<PaymentMethod>(
                  initialValue: method,
                  decoration: const InputDecoration(
                    labelText: 'Payment Method',
                    border: OutlineInputBorder(),
                  ),
                  items: PaymentMethod.values.map((m) {
                    return DropdownMenuItem(value: m, child: Text(m.name.toUpperCase()));
                  }).toList(),
                  onChanged: (val) {
                    if (val != null) setDialogState(() => method = val);
                  },
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: refCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Reference Code (e.g. M-Pesa Code)',
                    hintText: 'QK98X12AB',
                    border: OutlineInputBorder(),
                  ),
                ),
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Cancel'),
              ),
              ElevatedButton(
                onPressed: () {
                  final amt = double.tryParse(amtCtrl.text) ?? 0.0;
                  if (amt > 0) {
                    ref.read(apatmaRepositoryProvider).recordPayment(
                          billId: bill.id,
                          tenantId: bill.tenantId,
                          unitId: bill.unitId,
                          amount: amt,
                          method: method,
                          reference: refCtrl.text.isNotEmpty ? refCtrl.text : null,
                        );
                    Navigator.pop(context);
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Payment recorded successfully!'),
                        backgroundColor: AppColors.success,
                      ),
                    );
                  }
                },
                style: ElevatedButton.styleFrom(backgroundColor: AppColors.success),
                child: const Text('Record Payment', style: TextStyle(color: Colors.white)),
              ),
            ],
          );
        },
      ),
    );
  }

  Future<void> _dispatchDefaultMonthlyBill(
    BuildContext context,
    UnitModel unit,
    TenantModel? tenant,
    String period,
  ) async {
    final repo = ref.read(apatmaRepositoryProvider);
    final waterBills = repo
        .getUnitBills(unit.id)
        .where((b) => b.billType == BillType.water)
        .toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    final lastReading =
        waterBills.isNotEmpty ? (waterBills.last.currentReading ?? 0.0) : 0.0;

    await repo.createMonthlyBillPackage(
      propertyId: unit.propertyId,
      unitId: unit.id,
      tenantId: tenant?.id ?? 'unassigned_tenant',
      billingPeriod: period,
      dueDate: DateTime.now().add(const Duration(days: 5)),
      rentAmount: unit.rentAmount,
      garbageAmount: unit.garbageAmount,
      waterAmount: 0.0,
      previousWaterReading: lastReading,
      currentWaterReading: lastReading,
      waterConsumption: 0.0,
      waterRate: 200.0,
    );

    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Bill package for ${_formatMonthHeader(period)} finalized (Rent & Garbage active, Water at KES 0.00).',
          ),
          backgroundColor: AppColors.success,
        ),
      );
    }
  }

  String _formatMonthHeader(String periodStr) {
    try {
      final parts = periodStr.split('-');
      if (parts.length == 2) {
        final year = int.parse(parts[0]);
        final month = int.parse(parts[1]);
        final dt = DateTime(year, month);
        return DateFormat('MMMM yyyy').format(dt);
      }
    } catch (_) {}
    return periodStr;
  }

  @override
  Widget build(BuildContext context) {
    final repo = ref.watch(apatmaRepositoryProvider);

    // Find Unit
    final unitList = repo.units.where((u) => u.id == widget.unitId).toList();
    if (unitList.isEmpty) {
      return Scaffold(
        appBar: AppBar(title: const Text('Unit Details')),
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.error_outline, size: 48, color: Colors.grey),
              const SizedBox(height: 12),
              const Text('Unit not found or deleted.'),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: () => context.pop(),
                child: const Text('Go Back'),
              )
            ],
          ),
        ),
      );
    }

    final unit = unitList.first;
    final property = repo.properties.firstWhere(
      (p) => p.id == unit.propertyId,
      orElse: () => repo.properties.first,
    );
    final tenant = repo.getTenantForUnit(unit.id);
    final pastTenants = repo.getPastTenantsForUnit(unit.id);
    final unitBills = repo.getUnitBills(unit.id);
    final unitPayments = repo.getUnitPayments(unit.id);

    final currentPeriod = DateFormat('yyyy-MM').format(DateTime.now());

    // Group Bills by Billing Period (e.g. '2026-09', '2026-08')
    final Map<String, List<BillModel>> groupedBills = {};
    for (final bill in unitBills) {
      groupedBills.putIfAbsent(bill.billingPeriod, () => []).add(bill);
    }

    final currentPeriodBills = groupedBills[currentPeriod] ?? [];
    final currentPeriodHasRent = currentPeriodBills.any((b) => b.billType == BillType.rent);
    final currentPeriodHasGarbage = currentPeriodBills.any((b) => b.billType == BillType.garbage);

    // Constant charges for current month if not yet explicitly in unitBills
    double defaultCurrentMonthConstant = 0.0;
    if (!currentPeriodHasRent) {
      defaultCurrentMonthConstant += unit.rentAmount;
    }
    if (!currentPeriodHasGarbage) {
      defaultCurrentMonthConstant += unit.garbageAmount;
    }

    // Financial Metrics: Total Billed incorporates current month's constant fees by default
    final totalBilled = unitBills.fold(0.0, (sum, b) => sum + b.amount) + defaultCurrentMonthConstant;
    final totalPaid = unitPayments.fold(0.0, (sum, p) => sum + p.amount);
    final balance = (totalBilled - totalPaid) > 0 ? (totalBilled - totalPaid) : 0.0;

    // Status Styling
    Color statusColor = AppColors.success;
    String statusText = 'Vacant';
    if (unit.status == UnitStatus.occupied) {
      statusColor = AppColors.accent;
      statusText = 'Occupied';
    } else if (unit.status == UnitStatus.maintenance) {
      statusColor = AppColors.warning;
      statusText = 'Maintenance';
    }

    // Ensure current month is always present in ledger
    final Set<String> allPeriods = Set.from(groupedBills.keys);
    allPeriods.add(currentPeriod);
    final sortedPeriods = allPeriods.toList()
      ..sort((a, b) => b.compareTo(a)); // Newest month first

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: Text(
          'Unit ${unit.unitNumber}',
          style: const TextStyle(fontWeight: FontWeight.bold),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.edit_rounded, color: AppColors.accent),
            tooltip: 'Edit Unit',
            onPressed: () => _showEditUnitDialog(context, unit),
          ),
          IconButton(
            icon: const Icon(Icons.delete_outline_rounded, color: Colors.redAccent),
            tooltip: 'Delete Unit',
            onPressed: () => _confirmDeleteUnit(context, unit),
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // 1. Overview Header Card
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [AppColors.primary, Color(0xFF1E293B)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(20),
                boxShadow: [
                  BoxShadow(
                    color: AppColors.primary.withValues(alpha: 0.2),
                    blurRadius: 10,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              property.name,
                              style: TextStyle(
                                color: Colors.white.withValues(alpha: 0.8),
                                fontSize: 13,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Unit ${unit.unitNumber}',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 24,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        decoration: BoxDecoration(
                          color: statusColor.withValues(alpha: 0.2),
                          border: Border.all(color: statusColor),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              width: 8,
                              height: 8,
                              decoration: BoxDecoration(
                                color: statusColor,
                                shape: BoxShape.circle,
                              ),
                            ),
                            const SizedBox(width: 6),
                            Text(
                              statusText,
                              style: TextStyle(
                                color: statusColor,
                                fontWeight: FontWeight.bold,
                                fontSize: 12,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  const Divider(color: Colors.white24, height: 1),
                  const SizedBox(height: 16),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Monthly Rent (Fixed)',
                            style: TextStyle(color: Colors.white.withValues(alpha: 0.7), fontSize: 11),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            AppFormatters.formatCurrency(unit.rentAmount),
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ],
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.center,
                        children: [
                          Text(
                            'Garbage (Fixed)',
                            style: TextStyle(color: Colors.white.withValues(alpha: 0.7), fontSize: 11),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            AppFormatters.formatCurrency(unit.garbageAmount),
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ],
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(
                            'Total Constant',
                            style: TextStyle(color: Colors.white.withValues(alpha: 0.7), fontSize: 11),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            AppFormatters.formatCurrency(unit.fixedMonthlyTotal),
                            style: const TextStyle(
                              color: Color(0xFF6EE7B7), // Mint green
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // 2. Current Active Tenant Details Card
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Row(
                        children: [
                          Icon(Icons.person_outline_rounded, color: AppColors.accent),
                          SizedBox(width: 8),
                          Text(
                            'Current Active Tenant',
                            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                          ),
                        ],
                      ),
                      if (tenant != null)
                        OutlinedButton.icon(
                          onPressed: () => _showMoveOutDialog(context, tenant),
                          icon: const Icon(Icons.logout_rounded, size: 14, color: Colors.orange),
                          label: const Text('Move Out', style: TextStyle(fontSize: 11, color: Colors.orange)),
                          style: OutlinedButton.styleFrom(
                            side: const BorderSide(color: Colors.orange),
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          ),
                        )
                      else
                        ElevatedButton.icon(
                          onPressed: () => _showAssignTenantDialog(context, unit),
                          icon: const Icon(Icons.person_add_rounded, size: 14, color: Colors.white),
                          label: const Text('Assign Tenant', style: TextStyle(fontSize: 11, color: Colors.white)),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.accent,
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (tenant != null) ...[
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(
                        tenant.name,
                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                      ),
                      subtitle: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const SizedBox(height: 4),
                          Row(
                            children: [
                              const Icon(Icons.phone_outlined, size: 14, color: AppColors.textSecondary),
                              const SizedBox(width: 4),
                              Text(tenant.phone, style: const TextStyle(fontSize: 13)),
                              if (tenant.email != null) ...[
                                const SizedBox(width: 12),
                                const Icon(Icons.email_outlined, size: 14, color: AppColors.textSecondary),
                                const SizedBox(width: 4),
                                Text(tenant.email!, style: const TextStyle(fontSize: 13)),
                              ],
                            ],
                          ),
                          const SizedBox(height: 6),
                          Row(
                            children: [
                              const Icon(Icons.calendar_today_outlined, size: 14, color: AppColors.textSecondary),
                              const SizedBox(width: 4),
                              Text(
                                'Moved In: ${tenant.moveInDate != null ? DateFormat('MMM d, yyyy').format(tenant.moveInDate!) : 'N/A'}',
                                style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                              ),
                              const SizedBox(width: 16),
                              Text(
                                'Deposit: ${AppFormatters.formatCurrency(tenant.deposit)}',
                                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AppColors.textPrimary),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ] else ...[
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.background,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Row(
                        children: [
                          Icon(Icons.info_outline, color: Colors.grey, size: 20),
                          SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'This unit is currently vacant. Click "Assign Tenant" to move in a new occupant.',
                              style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 20),

            // 3. Tenancy History & Past Occupants Timeline
            if (pastTenants.isNotEmpty) ...[
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.history_rounded, color: AppColors.textSecondary),
                        const SizedBox(width: 8),
                        Text(
                          'Past Occupants & Tenancy History (${pastTenants.length})',
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    ListView.separated(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemCount: pastTenants.length,
                      separatorBuilder: (context, idx) => const Divider(height: 16),
                      itemBuilder: (context, idx) {
                        final pastTenant = pastTenants[idx];
                        final moveInStr = pastTenant.moveInDate != null ? DateFormat('MMM d, yyyy').format(pastTenant.moveInDate!) : 'N/A';
                        final moveOutStr = pastTenant.moveOutDate != null ? DateFormat('MMM d, yyyy').format(pastTenant.moveOutDate!) : 'Present';

                        return Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: Colors.grey.withValues(alpha: 0.1),
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(Icons.person_off_outlined, color: Colors.grey, size: 18),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      Text(
                                        pastTenant.name,
                                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                                      ),
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: Colors.grey.withValues(alpha: 0.15),
                                          borderRadius: BorderRadius.circular(6),
                                        ),
                                        child: const Text(
                                          'MOVED OUT',
                                          style: TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: Colors.grey),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    'Tenancy: $moveInStr – $moveOutStr',
                                    style: const TextStyle(fontSize: 12, color: AppColors.textSecondary, fontWeight: FontWeight.w500),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    'Phone: ${pastTenant.phone}  •  Deposit: ${AppFormatters.formatCurrency(pastTenant.deposit)}',
                                    style: const TextStyle(fontSize: 11, color: AppColors.textSecondary),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        );
                      },
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),
            ],

            // 4. Financial Breakdown Summary
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.border),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Total Billed',
                          style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          AppFormatters.formatCurrency(totalBilled),
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                        ),
                      ],
                    ),
                  ),
                  Container(height: 30, width: 1, color: AppColors.border),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.center,
                      children: [
                        const Text(
                          'Total Paid',
                          style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          AppFormatters.formatCurrency(totalPaid),
                          style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 15,
                            color: AppColors.success,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(height: 30, width: 1, color: AppColors.border),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        const Text(
                          'Outstanding',
                          style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          AppFormatters.formatCurrency(balance),
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 15,
                            color: balance > 0 ? AppColors.warning : AppColors.textPrimary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),

            // 5. Bills by Month Section Header & Add Bill Action
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Bills & Ledger by Month',
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.bold,
                    color: AppColors.textPrimary,
                  ),
                ),
                ElevatedButton.icon(
                  onPressed: () => _showAddBillDialog(context, unit, tenant),
                  icon: const Icon(Icons.add_rounded, size: 18, color: Colors.white),
                  label: const Text('Add Bill', style: TextStyle(color: Colors.white, fontSize: 13)),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.accent,
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            // Bills List Grouped by Month
            Column(
              children: sortedPeriods.map((period) {
                final periodBills = groupedBills[period] ?? [];
                final isCurrentMonth = (period == currentPeriod);
                final hasWaterBill = periodBills.any((b) => b.billType == BillType.water);

                // If it is the current month and no explicit bills have been generated yet in DB:
                if (isCurrentMonth && periodBills.isEmpty) {
                  return _buildCurrentMonthDefaultCard(context, unit, tenant, period);
                }

                // If month has bills, render the month bills card (with missing water indicator if current month)
                return _buildMonthlyBillsCard(
                  context: context,
                  unit: unit,
                  tenant: tenant,
                  period: period,
                  periodBills: periodBills,
                  unitPayments: unitPayments,
                  isCurrentMonth: isCurrentMonth,
                  hasWaterBill: hasWaterBill,
                );
              }).toList(),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildCurrentMonthDefaultCard(
    BuildContext context,
    UnitModel unit,
    TenantModel? tenant,
    String period,
  ) {
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.accent.withValues(alpha: 0.3)),
        boxShadow: [
          BoxShadow(
            color: AppColors.accent.withValues(alpha: 0.04),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Month Header
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: AppColors.accent.withValues(alpha: 0.06),
              borderRadius: const BorderRadius.vertical(top: Radius.circular(16)),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    const Icon(Icons.calendar_month_rounded, size: 18, color: AppColors.accent),
                    const SizedBox(width: 8),
                    Text(
                      _formatMonthHeader(period),
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 15,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: AppColors.accent,
                        borderRadius: BorderRadius.circular(4),
                      ),
                      child: const Text(
                        'CURRENT MONTH',
                        style: TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: Colors.white),
                      ),
                    ),
                  ],
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: Colors.amber.shade50,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: Colors.amber.shade300),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.access_time_rounded, size: 12, color: Colors.amber.shade900),
                      const SizedBox(width: 4),
                      Text(
                        'Awaiting Water Reading',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                          color: Colors.amber.shade900,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const Divider(height: 1),

          // Default Bill Line Items
          // 1. Rent Item
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: const Icon(Icons.home_work_rounded, color: AppColors.primary, size: 20),
                    ),
                    const SizedBox(width: 12),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'RENT (FIXED)',
                          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                        ),
                        Text(
                          'Included by default • Standard rent',
                          style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                        ),
                      ],
                    ),
                  ],
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      AppFormatters.formatCurrency(unit.rentAmount),
                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                    ),
                    const SizedBox(height: 2),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: AppColors.success.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(4),
                        border: Border.all(color: AppColors.success.withValues(alpha: 0.3)),
                      ),
                      child: const Text(
                        'ACTIVE',
                        style: TextStyle(color: AppColors.success, fontSize: 9, fontWeight: FontWeight.bold),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const Divider(height: 1, indent: 16, endIndent: 16),

          // 2. Garbage Item
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: AppColors.accent.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: const Icon(Icons.delete_outline_rounded, color: AppColors.accent, size: 20),
                    ),
                    const SizedBox(width: 12),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'GARBAGE (FIXED)',
                          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                        ),
                        Text(
                          'Included by default • Sanitation fee',
                          style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                        ),
                      ],
                    ),
                  ],
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      AppFormatters.formatCurrency(unit.garbageAmount),
                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                    ),
                    const SizedBox(height: 2),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: AppColors.success.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(4),
                        border: Border.all(color: AppColors.success.withValues(alpha: 0.3)),
                      ),
                      child: const Text(
                        'ACTIVE',
                        style: TextStyle(color: AppColors.success, fontSize: 9, fontWeight: FontWeight.bold),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const Divider(height: 1, indent: 16, endIndent: 16),

          // 3. Water Item (at 0.00 awaiting meter reading)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: Colors.blue.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: const Icon(Icons.water_drop_rounded, color: Colors.blue, size: 20),
                    ),
                    const SizedBox(width: 12),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'WATER (METERED)',
                          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                        ),
                        Text(
                          'Awaiting current month meter reading',
                          style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                        ),
                      ],
                    ),
                  ],
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    const Text(
                      'KES 0.00',
                      style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Colors.grey),
                    ),
                    const SizedBox(height: 2),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: Colors.amber.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(4),
                        border: Border.all(color: Colors.amber.withValues(alpha: 0.4)),
                      ),
                      child: Text(
                        '0.00 • AWAITING READING',
                        style: TextStyle(color: Colors.amber.shade900, fontSize: 9, fontWeight: FontWeight.bold),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const Divider(height: 1),

          // Monthly Total & Action Buttons
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.background.withValues(alpha: 0.6),
              borderRadius: const BorderRadius.vertical(bottom: Radius.circular(16)),
            ),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Current Month Bill Total',
                          style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13, color: AppColors.textPrimary),
                        ),
                        Text(
                          'Rent & Garbage included • Water at KES 0.00',
                          style: TextStyle(fontSize: 11, color: AppColors.textSecondary),
                        ),
                      ],
                    ),
                    Text(
                      AppFormatters.formatCurrency(unit.fixedMonthlyTotal),
                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 17, color: AppColors.accent),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      flex: 3,
                      child: ElevatedButton.icon(
                        onPressed: () => _showAddBillDialog(context, unit, tenant, initialPeriod: period),
                        icon: const Icon(Icons.water_drop_rounded, size: 16, color: Colors.white),
                        label: const Text('Enter Water Reading', style: TextStyle(color: Colors.white, fontSize: 12)),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.accent,
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      flex: 2,
                      child: OutlinedButton.icon(
                        onPressed: () => _dispatchDefaultMonthlyBill(context, unit, tenant, period),
                        icon: const Icon(Icons.send_rounded, size: 14, color: AppColors.primary),
                        label: const Text('Dispatch (Water 0)', style: TextStyle(color: AppColors.primary, fontSize: 11)),
                        style: OutlinedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMonthlyBillsCard({
    required BuildContext context,
    required UnitModel unit,
    required TenantModel? tenant,
    required String period,
    required List<BillModel> periodBills,
    required List<PaymentModel> unitPayments,
    required bool isCurrentMonth,
    required bool hasWaterBill,
  }) {
    final periodTotal = periodBills.fold(0.0, (sum, b) => sum + b.amount);

    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: isCurrentMonth
              ? AppColors.accent.withValues(alpha: 0.3)
              : AppColors.border,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Month Header
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: isCurrentMonth
                  ? AppColors.accent.withValues(alpha: 0.06)
                  : AppColors.background,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(16)),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    const Icon(Icons.calendar_month_rounded, size: 18, color: AppColors.accent),
                    const SizedBox(width: 8),
                    Text(
                      _formatMonthHeader(period),
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 15,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    if (isCurrentMonth) ...[
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: AppColors.accent,
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: const Text(
                          'CURRENT MONTH',
                          style: TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: Colors.white),
                        ),
                      ),
                    ],
                  ],
                ),
                Row(
                  children: [
                    Text(
                      AppFormatters.formatCurrency(periodTotal),
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.bold,
                        color: AppColors.accent,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      '• ${periodBills.length} Bill${periodBills.length == 1 ? '' : 's'}',
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const Divider(height: 1),

          // Bills for this Month
          ListView.separated(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: periodBills.length,
            separatorBuilder: (context, idx) => const Divider(height: 1),
            itemBuilder: (context, idx) {
              final bill = periodBills[idx];
              final billPayments = unitPayments.where((p) => p.billId == bill.id).toList();
              final paidForBill = billPayments.fold(0.0, (sum, p) => sum + p.amount);

              Color bStatusColor = Colors.grey;
              String bStatusLabel = bill.status.name.toUpperCase();
              if (bill.status == BillStatus.paid) {
                bStatusColor = AppColors.success;
                bStatusLabel = 'PAID';
              } else if (bill.status == BillStatus.sent) {
                bStatusColor = AppColors.accent;
                bStatusLabel = 'SENT';
              } else if (bill.status == BillStatus.partiallyPaid) {
                bStatusColor = Colors.orange;
                bStatusLabel = 'PARTIALLY PAID';
              } else if (bill.status == BillStatus.overdue) {
                bStatusColor = Colors.redAccent;
                bStatusLabel = 'OVERDUE';
              }

              return Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: AppColors.accent.withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Icon(
                                _getBillIcon(bill.billType),
                                color: AppColors.accent,
                                size: 20,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  bill.billType.name.toUpperCase(),
                                  style: const TextStyle(
                                    fontWeight: FontWeight.bold,
                                    fontSize: 15,
                                  ),
                                ),
                                Text(
                                  'Due ${DateFormat('MMM d, yyyy').format(bill.dueDate)}',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(
                              AppFormatters.formatCurrency(bill.amount),
                              style: const TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 16,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                              decoration: BoxDecoration(
                                color: bStatusColor.withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(6),
                                border: Border.all(color: bStatusColor.withValues(alpha: 0.3)),
                              ),
                              child: Text(
                                bStatusLabel,
                                style: TextStyle(
                                  color: bStatusColor,
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),

                    if (bill.previousReading != null || bill.currentReading != null) ...[
                      const SizedBox(height: 10),
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: AppColors.background,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceAround,
                          children: [
                            Text('Prev: ${bill.previousReading ?? 0}', style: const TextStyle(fontSize: 12)),
                            Text('Curr: ${bill.currentReading ?? 0}', style: const TextStyle(fontSize: 12)),
                            Text('Units: ${bill.consumption ?? 0}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                            Text('@ KES ${bill.rate ?? 0}', style: const TextStyle(fontSize: 12)),
                          ],
                        ),
                      ),
                    ],

                    if (billPayments.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Text(
                        'Payments Received (${AppFormatters.formatCurrency(paidForBill)}):',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.bold,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 6),
                      ...billPayments.map((p) {
                        return Container(
                          margin: const EdgeInsets.only(bottom: 4),
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                          decoration: BoxDecoration(
                            color: AppColors.success.withValues(alpha: 0.05),
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(color: AppColors.success.withValues(alpha: 0.2)),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                '${p.paymentMethod.name.toUpperCase()} ${p.reference != null ? '(${p.reference})' : ''}',
                                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                              ),
                              Text(
                                '+${AppFormatters.formatCurrency(p.amount)}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.bold,
                                  color: AppColors.success,
                                ),
                              ),
                            ],
                          ),
                        );
                      }),
                    ],

                    if (bill.status != BillStatus.paid) ...[
                      const SizedBox(height: 12),
                      Align(
                        alignment: Alignment.centerRight,
                        child: OutlinedButton.icon(
                          onPressed: () => _showRecordPaymentDialog(context, bill),
                          icon: const Icon(Icons.payment_rounded, size: 16, color: AppColors.accent),
                          label: const Text('Record Payment', style: TextStyle(fontSize: 12)),
                          style: OutlinedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                            side: const BorderSide(color: AppColors.accent),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              );
            },
          ),

          // If Current Month and Water is missing from generated bills, show pending Water tile
          if (isCurrentMonth && !hasWaterBill) ...[
            const Divider(height: 1),
            Container(
              margin: const EdgeInsets.all(12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.blue.withValues(alpha: 0.05),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: Colors.blue.withValues(alpha: 0.2)),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(6),
                    decoration: BoxDecoration(
                      color: Colors.blue.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: const Icon(Icons.water_drop_rounded, color: Colors.blue, size: 18),
                  ),
                  const SizedBox(width: 10),
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Water Bill (Metered)',
                          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
                        ),
                        Text(
                          'Awaiting meter reading • Currently KES 0.00',
                          style: TextStyle(fontSize: 11, color: AppColors.textSecondary),
                        ),
                      ],
                    ),
                  ),
                  ElevatedButton.icon(
                    onPressed: () => _showAddBillDialog(context, unit, tenant, initialPeriod: period),
                    icon: const Icon(Icons.add, size: 14, color: Colors.white),
                    label: const Text('Enter Water', style: TextStyle(color: Colors.white, fontSize: 11)),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.accent,
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  IconData _getBillIcon(BillType type) {
    switch (type) {
      case BillType.rent:
        return Icons.home_work_rounded;
      case BillType.water:
        return Icons.water_drop_rounded;
      case BillType.electricity:
        return Icons.bolt_rounded;
      case BillType.garbage:
        return Icons.delete_outline_rounded;
      case BillType.serviceCharge:
        return Icons.cleaning_services_rounded;
      case BillType.parking:
        return Icons.local_parking_rounded;
      case BillType.other:
        return Icons.receipt_long_rounded;
    }
  }
}
