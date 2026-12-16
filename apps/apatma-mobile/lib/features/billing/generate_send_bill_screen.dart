import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../core/utils/utility_calculator.dart';
import '../../data/models/bill_model.dart';
import '../../data/providers/apatma_providers.dart';

class GenerateSendBillScreen extends ConsumerStatefulWidget {
  const GenerateSendBillScreen({super.key});

  @override
  ConsumerState<GenerateSendBillScreen> createState() => _GenerateSendBillScreenState();
}

class _GenerateSendBillScreenState extends ConsumerState<GenerateSendBillScreen> {
  int _currentStep = 0;
  bool _isMonthlyPackage = true; // Default: Rent & Garbage are constant, user only enters Water

  String? _selectedPropertyId;
  String? _selectedUnitId;
  String? _selectedTenantId;
  BillType _selectedSingleBillType = BillType.water;

  final _singleAmountCtrl = TextEditingController(text: '3200');
  final _billingPeriodCtrl = TextEditingController(text: '2026-09');
  final _prevReadingCtrl = TextEditingController(text: '120');
  final _currReadingCtrl = TextEditingController(text: '136');
  final _rateCtrl = TextEditingController(text: '200');
  final _descriptionCtrl = TextEditingController();

  final DateTime _dueDate = DateTime.now().add(const Duration(days: 7));

  bool _sendWhatsApp = true;
  bool _sendEmail = true;
  bool _sendSms = false;

  bool _isDispatching = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final repo = ref.read(apatmaRepositoryProvider);
      if (repo.properties.isNotEmpty) {
        setState(() {
          _selectedPropertyId = repo.properties.first.id;
          final propertyUnits = repo.units.where((u) => u.propertyId == _selectedPropertyId).toList();
          if (propertyUnits.isNotEmpty) {
            _selectedUnitId = propertyUnits.first.id;
            final tenants = repo.tenants.where((t) => t.unitId == _selectedUnitId).toList();
            if (tenants.isNotEmpty) {
              _selectedTenantId = tenants.first.id;
            } else if (repo.tenants.isNotEmpty) {
              _selectedTenantId = repo.tenants.first.id;
            }
          }
          _updateDefaultBillValues();
        });
      }
    });
  }

  void _updateDefaultBillValues() {
    final repo = ref.read(apatmaRepositoryProvider);
    if (_selectedUnitId == null || repo.units.isEmpty) return;

    final unit = repo.units.firstWhere(
      (u) => u.id == _selectedUnitId,
      orElse: () => repo.units.first,
    );

    if (_selectedSingleBillType == BillType.rent) {
      _singleAmountCtrl.text = unit.rentAmount.toStringAsFixed(0);
    } else if (_selectedSingleBillType == BillType.garbage) {
      _singleAmountCtrl.text = unit.garbageAmount > 0 ? unit.garbageAmount.toStringAsFixed(0) : '300';
    } else if (_selectedSingleBillType == BillType.water) {
      _rateCtrl.text = '200';
      _calculateWaterAmount();
    } else if (_selectedSingleBillType == BillType.electricity) {
      _rateCtrl.text = '25';
      _calculateWaterAmount();
    }
  }

  double _calculateWaterAmount() {
    final prev = double.tryParse(_prevReadingCtrl.text);
    final curr = double.tryParse(_currReadingCtrl.text);
    final rate = double.tryParse(_rateCtrl.text) ?? 200.0;

    if (prev != null && curr != null && rate > 0) {
      final consumption = UtilityCalculator.calculateConsumption(prev, curr);
      final total = UtilityCalculator.calculateAmount(consumption, rate);
      _singleAmountCtrl.text = total.toStringAsFixed(2);
      return total;
    }
    return 0.0;
  }

  void _handleSendBill() async {
    if (_selectedPropertyId == null || _selectedUnitId == null || _selectedTenantId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please select property, unit, and tenant.')),
      );
      return;
    }

    setState(() => _isDispatching = true);
    final repo = ref.read(apatmaRepositoryProvider);

    final channels = <String>[];
    if (_sendWhatsApp) channels.add('WHATSAPP');
    if (_sendEmail) channels.add('EMAIL');
    if (_sendSms) channels.add('SMS');

    // Simulate Edge Function dispatch latency
    await Future.delayed(const Duration(milliseconds: 1200));

    final unit = repo.units.firstWhere(
      (u) => u.id == _selectedUnitId,
      orElse: () => repo.units.first,
    );

    if (_isMonthlyPackage) {
      final prev = double.tryParse(_prevReadingCtrl.text);
      final curr = double.tryParse(_currReadingCtrl.text);
      final rate = double.tryParse(_rateCtrl.text) ?? 200.0;
      final consumption = (prev != null && curr != null) ? UtilityCalculator.calculateConsumption(prev, curr) : null;
      final waterAmount = _calculateWaterAmount();

      await repo.createMonthlyBillPackage(
        propertyId: _selectedPropertyId!,
        unitId: _selectedUnitId!,
        tenantId: _selectedTenantId!,
        billingPeriod: _billingPeriodCtrl.text,
        dueDate: _dueDate,
        rentAmount: unit.rentAmount,
        garbageAmount: unit.garbageAmount,
        waterAmount: waterAmount,
        previousWaterReading: prev,
        currentWaterReading: curr,
        waterConsumption: consumption,
        waterRate: rate,
        channels: channels,
      );
    } else {
      final prev = double.tryParse(_prevReadingCtrl.text);
      final curr = double.tryParse(_currReadingCtrl.text);
      final rate = double.tryParse(_rateCtrl.text);
      final consumption = (prev != null && curr != null) ? UtilityCalculator.calculateConsumption(prev, curr) : null;
      final amount = double.tryParse(_singleAmountCtrl.text) ?? 0.0;

      await repo.createAndSendBill(
        propertyId: _selectedPropertyId!,
        unitId: _selectedUnitId!,
        tenantId: _selectedTenantId!,
        billType: _selectedSingleBillType,
        amount: amount,
        billingPeriod: _billingPeriodCtrl.text,
        dueDate: _dueDate,
        description: _descriptionCtrl.text,
        previousReading: prev,
        currentReading: curr,
        consumption: consumption,
        rate: rate,
        channels: channels,
      );
    }

    if (mounted) {
      setState(() => _isDispatching = false);
      showDialog(
        context: context,
        barrierDismissible: false,
        builder: (context) => AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          title: Row(
            children: const [
              Icon(Icons.check_circle_rounded, color: AppColors.success, size: 28),
              SizedBox(width: 8),
              Text('Bills Dispatched!'),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                _isMonthlyPackage
                    ? 'Monthly statement (Rent, Garbage, & Water) dispatched successfully via:'
                    : 'Bill marked SENT and notifications dispatched via:',
              ),
              const SizedBox(height: 12),
              if (_sendWhatsApp) const ListTile(dense: true, leading: Icon(Icons.chat, color: Colors.green), title: Text('WhatsApp (Meta Cloud API)')),
              if (_sendEmail) const ListTile(dense: true, leading: Icon(Icons.email, color: AppColors.accent), title: Text('Email (Resend Transactional)')),
              if (_sendSms) const ListTile(dense: true, leading: Icon(Icons.sms, color: Colors.orange), title: Text('SMS (Africa\'s Talking Sandbox)')),
            ],
          ),
          actions: [
            ElevatedButton(
              style: ElevatedButton.styleFrom(backgroundColor: AppColors.accent),
              onPressed: () {
                Navigator.pop(context);
                context.go('/billing');
              },
              child: const Text('View Bills Ledger', style: TextStyle(color: Colors.white)),
            ),
          ],
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final repo = ref.watch(apatmaRepositoryProvider);

    final selectedUnit = repo.units.where((u) => u.id == _selectedUnitId).firstOrNull;
    final waterAmount = _calculateWaterAmount();
    final totalMonthlyStatement = (selectedUnit?.rentAmount ?? 0.0) +
        (selectedUnit?.garbageAmount ?? 0.0) +
        waterAmount;

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.close, color: AppColors.textPrimary),
          onPressed: () => context.pop(),
        ),
        title: const Text(
          'Generate & Send Bill Wizard',
          style: TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.bold, fontSize: 16),
        ),
      ),
      body: Stepper(
        type: StepperType.vertical,
        currentStep: _currentStep,
        onStepContinue: () {
          if (_currentStep < 2) {
            setState(() => _currentStep += 1);
          } else {
            _handleSendBill();
          }
        },
        onStepCancel: () {
          if (_currentStep > 0) {
            setState(() => _currentStep -= 1);
          }
        },
        steps: [
          // Step 1: Target Selection & Mode
          Step(
            title: const Text('Target & Mode'),
            isActive: _currentStep >= 0,
            content: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Billing Mode Switcher
                Row(
                  children: [
                    Expanded(
                      child: ChoiceChip(
                        label: const Center(
                          child: Text('Monthly (Water Only)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                        ),
                        selected: _isMonthlyPackage,
                        selectedColor: AppColors.accent,
                        labelStyle: TextStyle(
                          color: _isMonthlyPackage ? Colors.white : AppColors.textPrimary,
                        ),
                        onSelected: (val) {
                          if (val) setState(() => _isMonthlyPackage = true);
                        },
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: ChoiceChip(
                        label: const Center(
                          child: Text('Custom Single Bill', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                        ),
                        selected: !_isMonthlyPackage,
                        selectedColor: AppColors.accent,
                        labelStyle: TextStyle(
                          color: !_isMonthlyPackage ? Colors.white : AppColors.textPrimary,
                        ),
                        onSelected: (val) {
                          if (val) setState(() => _isMonthlyPackage = false);
                        },
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),

                const Text('Select Property', style: TextStyle(fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  initialValue: _selectedPropertyId,
                  decoration: const InputDecoration(border: OutlineInputBorder()),
                  items: repo.properties.map((p) {
                    return DropdownMenuItem(value: p.id, child: Text(p.name));
                  }).toList(),
                  onChanged: (val) {
                    setState(() {
                      _selectedPropertyId = val;
                      final units = repo.units.where((u) => u.propertyId == val).toList();
                      if (units.isNotEmpty) {
                        _selectedUnitId = units.first.id;
                        final tenants = repo.tenants.where((ten) => ten.unitId == units.first.id).toList();
                        _selectedTenantId = tenants.isNotEmpty ? tenants.first.id : (repo.tenants.isNotEmpty ? repo.tenants.first.id : null);
                      }
                      _updateDefaultBillValues();
                    });
                  },
                ),
                const SizedBox(height: 16),

                const Text('Select Unit & Tenant', style: TextStyle(fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  initialValue: _selectedUnitId,
                  decoration: const InputDecoration(border: OutlineInputBorder()),
                  items: repo.units
                      .where((u) => _selectedPropertyId == null || u.propertyId == _selectedPropertyId)
                      .map((u) {
                    final tenants = repo.tenants.where((ten) => ten.unitId == u.id).toList();
                    final tenantName = tenants.isNotEmpty ? tenants.first.name : 'Vacant';
                    return DropdownMenuItem(value: u.id, child: Text('${u.unitNumber} ($tenantName)'));
                  }).toList(),
                  onChanged: (val) {
                    setState(() {
                      _selectedUnitId = val;
                      final tenants = repo.tenants.where((ten) => ten.unitId == val).toList();
                      if (tenants.isNotEmpty) {
                        _selectedTenantId = tenants.first.id;
                      } else if (repo.tenants.isNotEmpty) {
                        _selectedTenantId = repo.tenants.first.id;
                      }
                      _updateDefaultBillValues();
                    });
                  },
                ),
                const SizedBox(height: 16),

                if (!_isMonthlyPackage) ...[
                  const Text('Select Bill Type', style: TextStyle(fontWeight: FontWeight.bold)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: BillType.values.map((type) {
                      final isSelected = _selectedSingleBillType == type;
                      return ChoiceChip(
                        label: Text(type.name.toUpperCase()),
                        selected: isSelected,
                        selectedColor: AppColors.accent,
                        labelStyle: TextStyle(color: isSelected ? Colors.white : AppColors.textPrimary, fontWeight: FontWeight.bold),
                        onSelected: (selected) {
                          if (selected) {
                            setState(() {
                              _selectedSingleBillType = type;
                              _updateDefaultBillValues();
                            });
                          }
                        },
                      );
                    }).toList(),
                  ),
                ],
              ],
            ),
          ),

          // Step 2: Utility Readings & Amount
          Step(
            title: Text(_isMonthlyPackage ? 'Enter Water & View Statement' : 'Readings & Amount'),
            isActive: _currentStep >= 1,
            content: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (_isMonthlyPackage) ...[
                  // Constants Summary Card
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF1F5F9),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Row(
                          children: [
                            Icon(Icons.lock_rounded, size: 14, color: AppColors.textSecondary),
                            SizedBox(width: 4),
                            Text(
                              'Fixed Monthly Charges (Set Once on Unit)',
                              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 11, color: AppColors.textSecondary),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text('🏠 Monthly Rent:', style: TextStyle(fontSize: 12)),
                            Text(
                              AppFormatters.formatCurrency(selectedUnit?.rentAmount ?? 0.0),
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
                              AppFormatters.formatCurrency(selectedUnit?.garbageAmount ?? 0.0),
                              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

                  const Text(
                    '💧 Enter This Month\'s Water Meter Reading',
                    style: TextStyle(fontWeight: FontWeight.bold, color: Colors.blue, fontSize: 13),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _prevReadingCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Previous Reading', border: OutlineInputBorder()),
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: _currReadingCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Current Reading', border: OutlineInputBorder()),
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _rateCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Rate per Unit (KES)', border: OutlineInputBorder()),
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
                          decoration: BoxDecoration(
                            color: Colors.blue.withValues(alpha: 0.08),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: Colors.blue.withValues(alpha: 0.2)),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text('Water Bill:', style: TextStyle(fontSize: 10, color: Colors.blueGrey)),
                              Text(
                                AppFormatters.formatCurrency(waterAmount),
                                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Colors.blue),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  // Total Breakdown
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppColors.primary.withValues(alpha: 0.05),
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
                              'Total Monthly Statement',
                              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: AppColors.textPrimary),
                            ),
                            Text('Rent + Garbage + Water', style: TextStyle(fontSize: 11, color: AppColors.textSecondary)),
                          ],
                        ),
                        Text(
                          AppFormatters.formatCurrency(totalMonthlyStatement),
                          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17, color: AppColors.accent),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                ] else ...[
                  // Custom Single Bill Form
                  if (_selectedSingleBillType == BillType.water || _selectedSingleBillType == BillType.electricity) ...[
                    const Text('Utility Meter Calculation', style: TextStyle(fontWeight: FontWeight.bold)),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _prevReadingCtrl,
                            keyboardType: TextInputType.number,
                            decoration: const InputDecoration(labelText: 'Previous Reading', border: OutlineInputBorder()),
                            onChanged: (_) => _calculateWaterAmount(),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: TextField(
                            controller: _currReadingCtrl,
                            keyboardType: TextInputType.number,
                            decoration: const InputDecoration(labelText: 'Current Reading', border: OutlineInputBorder()),
                            onChanged: (_) => _calculateWaterAmount(),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _rateCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Rate per Unit (KES)', border: OutlineInputBorder()),
                      onChanged: (_) => _calculateWaterAmount(),
                    ),
                    const SizedBox(height: 16),
                  ],

                  TextField(
                    controller: _singleAmountCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Total Bill Amount (KES)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                ],

                TextField(
                  controller: _billingPeriodCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Billing Period (YYYY-MM)',
                    border: OutlineInputBorder(),
                  ),
                ),
              ],
            ),
          ),

          // Step 3: Channels & Dispatch
          Step(
            title: const Text('Channels & Send'),
            isActive: _currentStep >= 2,
            content: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Choose Notification Channels', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                const SizedBox(height: 8),
                CheckboxListTile(
                  title: const Text('WhatsApp (Meta Cloud API)'),
                  subtitle: const Text('Sends statement message to tenant\'s WhatsApp'),
                  value: _sendWhatsApp,
                  activeColor: Colors.green,
                  onChanged: (val) => setState(() => _sendWhatsApp = val ?? false),
                ),
                CheckboxListTile(
                  title: const Text('Email (Resend Transactional)'),
                  subtitle: const Text('Sends HTML invoice statement to tenant email'),
                  value: _sendEmail,
                  activeColor: AppColors.accent,
                  onChanged: (val) => setState(() => _sendEmail = val ?? false),
                ),
                CheckboxListTile(
                  title: const Text('SMS (Africa\'s Talking Sandbox)'),
                  subtitle: const Text('Fallback SMS channel'),
                  value: _sendSms,
                  activeColor: Colors.orange,
                  onChanged: (val) => setState(() => _sendSms = val ?? false),
                ),
                const SizedBox(height: 16),

                if (_isDispatching)
                  const Center(
                    child: Padding(
                      padding: EdgeInsets.all(24.0),
                      child: CircularProgressIndicator(),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
