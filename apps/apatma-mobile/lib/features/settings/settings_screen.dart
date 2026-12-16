import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/unit_type_rate_model.dart';
import '../../data/providers/apatma_providers.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  IconData _getUnitTypeIcon(String code) {
    switch (code.toUpperCase()) {
      case 'BEDSITTER':
        return Icons.single_bed_rounded;
      case 'ONE_BEDROOM':
      case '1BD':
      case '1BHD':
        return Icons.meeting_room_rounded;
      case 'TWO_BEDROOM':
      case '2BD':
      case '2BHD':
        return Icons.holiday_village_rounded;
      case 'THREE_BEDROOM':
      case '3BD':
      case '3BHD':
        return Icons.domain_rounded;
      case 'SINGLE_ROOM':
        return Icons.door_front_door_rounded;
      case 'COMMERCIAL':
        return Icons.business_center_rounded;
      case 'SHOP':
        return Icons.storefront_rounded;
      case 'GODOWN':
        return Icons.warehouse_rounded;
      default:
        return Icons.apartment_rounded;
    }
  }

  Color _getUnitTypeColor(String code) {
    switch (code.toUpperCase()) {
      case 'BEDSITTER':
        return const Color(0xFF8B5CF6); // Purple
      case 'ONE_BEDROOM':
      case '1BD':
      case '1BHD':
        return const Color(0xFF0284C7); // Sky blue
      case 'TWO_BEDROOM':
      case '2BD':
      case '2BHD':
        return const Color(0xFF0D9488); // Teal
      case 'THREE_BEDROOM':
      case '3BD':
      case '3BHD':
        return const Color(0xFF2563EB); // Royal blue
      case 'SINGLE_ROOM':
        return const Color(0xFFD97706); // Amber
      case 'COMMERCIAL':
        return const Color(0xFF4F46E5); // Indigo
      case 'SHOP':
        return const Color(0xFFEA580C); // Orange
      case 'GODOWN':
        return const Color(0xFF475569); // Slate
      default:
        return AppColors.accent;
    }
  }

  void _showEditRateDialog(BuildContext context, UnitTypeRate rate) {
    final rentCtrl =
        TextEditingController(text: rate.defaultRent.toStringAsFixed(0));
    final garbageCtrl =
        TextEditingController(text: rate.defaultGarbage.toStringAsFixed(0));
    final nameCtrl = TextEditingController(text: rate.name);
    final descCtrl = TextEditingController(text: rate.description);
    bool applyToExisting = false;

    final repo = ref.read(apatmaRepositoryProvider);
    final matchingUnitsCount = repo.units.where((u) {
      final t = u.unitType.toUpperCase();
      final c = rate.code.toUpperCase();
      return t == c ||
          (c == 'ONE_BEDROOM' && (t == '1_BEDROOM' || t == '1BD' || t == '1BHD')) ||
          (c == 'TWO_BEDROOM' && (t == '2_BEDROOM' || t == '2BD' || t == '2BHD')) ||
          (c == 'THREE_BEDROOM' && (t == '3_BEDROOM' || t == '3BD' || t == '3BHD'));
    }).length;

    showDialog(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) {
          final rent = double.tryParse(rentCtrl.text) ?? 0.0;
          final garbage = double.tryParse(garbageCtrl.text) ?? 0.0;
          final total = rent + garbage;

          return AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: _getUnitTypeColor(rate.code).withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Icon(
                    _getUnitTypeIcon(rate.code),
                    color: _getUnitTypeColor(rate.code),
                    size: 22,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Edit ${rate.name}',
                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                      ),
                      Text(
                        'Standard Pricing Template',
                        style: const TextStyle(fontSize: 11, color: AppColors.textSecondary),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  TextField(
                    controller: nameCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Display Name',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: descCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Description / Amenities',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: rentCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: 'Monthly Rent (KES)',
                            border: OutlineInputBorder(),
                            isDense: true,
                          ),
                          onChanged: (_) => setDialogState(() {}),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: garbageCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: 'Monthly Garbage (KES)',
                            border: OutlineInputBorder(),
                            isDense: true,
                          ),
                          onChanged: (_) => setDialogState(() {}),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),

                  // Total preview box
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
                        const Text(
                          'Combined Monthly Constant:',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                        ),
                        Text(
                          AppFormatters.formatCurrency(total),
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                            color: AppColors.accent,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

                  // Option to update existing units
                  if (matchingUnitsCount > 0) ...[
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: Colors.blue.withValues(alpha: 0.05),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: Colors.blue.withValues(alpha: 0.2)),
                      ),
                      child: CheckboxListTile(
                        value: applyToExisting,
                        contentPadding: EdgeInsets.zero,
                        dense: true,
                        activeColor: AppColors.accent,
                        title: Text(
                          'Apply to all $matchingUnitsCount existing ${rate.name} units in properties',
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                        ),
                        subtitle: const Text(
                          'Updates rent and garbage amounts for all current units of this type',
                          style: TextStyle(fontSize: 10, color: AppColors.textSecondary),
                        ),
                        onChanged: (val) {
                          setDialogState(() => applyToExisting = val ?? false);
                        },
                      ),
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
                  final newRent = double.tryParse(rentCtrl.text) ?? 0.0;
                  final newGarbage = double.tryParse(garbageCtrl.text) ?? 0.0;

                  await ref.read(apatmaRepositoryProvider).updateUnitTypeRate(
                        rate.code,
                        defaultRent: newRent,
                        defaultGarbage: newGarbage,
                        name: nameCtrl.text.isNotEmpty ? nameCtrl.text : null,
                        description: descCtrl.text.isNotEmpty ? descCtrl.text : null,
                        applyToExistingUnits: applyToExisting,
                      );

                  if (context.mounted) {
                    Navigator.pop(context);
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          'Rates for ${rate.name} updated! (Rent: ${AppFormatters.formatCurrency(newRent)}, Garbage: ${AppFormatters.formatCurrency(newGarbage)})',
                        ),
                        backgroundColor: AppColors.success,
                      ),
                    );
                  }
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.accent,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                ),
                child: const Text('Save Changes', style: TextStyle(color: Colors.white)),
              ),
            ],
          );
        },
      ),
    );
  }

  void _showAddCustomTypeDialog(BuildContext context) {
    final codeCtrl = TextEditingController();
    final nameCtrl = TextEditingController();
    final rentCtrl = TextEditingController(text: '15000');
    final garbageCtrl = TextEditingController(text: '300');
    final descCtrl = TextEditingController();

    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        title: const Row(
          children: [
            Icon(Icons.add_home_work_rounded, color: AppColors.accent),
            SizedBox(width: 8),
            Text('Add Unit Type', style: TextStyle(fontWeight: FontWeight.bold)),
          ],
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: nameCtrl,
                decoration: const InputDecoration(
                  labelText: 'Unit Type Name',
                  hintText: 'e.g. Studio Apartment, Penthouse, DSQ',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: codeCtrl,
                decoration: const InputDecoration(
                  labelText: 'Code Identifier',
                  hintText: 'e.g. STUDIO, PENTHOUSE',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: descCtrl,
                decoration: const InputDecoration(
                  labelText: 'Description',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: rentCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Default Rent (KES)',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: garbageCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Default Garbage (KES)',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                  ),
                ],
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
            onPressed: () async {
              if (nameCtrl.text.isEmpty) return;
              final code = codeCtrl.text.isNotEmpty
                  ? codeCtrl.text.trim().toUpperCase().replaceAll(' ', '_')
                  : nameCtrl.text.trim().toUpperCase().replaceAll(' ', '_');
              final rent = double.tryParse(rentCtrl.text) ?? 0.0;
              final garbage = double.tryParse(garbageCtrl.text) ?? 0.0;

              await ref.read(apatmaRepositoryProvider).updateUnitTypeRate(
                    code,
                    defaultRent: rent,
                    defaultGarbage: garbage,
                    name: nameCtrl.text,
                    description: descCtrl.text,
                  );

              if (context.mounted) {
                Navigator.pop(context);
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text('Custom unit type "${nameCtrl.text}" added!'),
                    backgroundColor: AppColors.success,
                  ),
                );
              }
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.accent,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
            ),
            child: const Text('Add Type', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  void _showEditProfileDialog(BuildContext context) {
    final repo = ref.read(apatmaRepositoryProvider);
    final p = repo.userProfile;

    final nameCtrl = TextEditingController(text: p.fullName);
    final emailCtrl = TextEditingController(text: p.email);
    final phoneCtrl = TextEditingController(text: p.phone);
    final roleCtrl = TextEditingController(text: p.role);
    final orgCtrl = TextEditingController(text: p.organizationName);
    final kraCtrl = TextEditingController(text: p.kraPin);
    final dueDayCtrl = TextEditingController(text: p.defaultDueDay.toString());
    final waterRateCtrl = TextEditingController(text: p.defaultWaterRate.toStringAsFixed(0));

    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        title: const Row(
          children: [
            Icon(Icons.person_outline_rounded, color: AppColors.accent),
            SizedBox(width: 8),
            Text('Edit User Profile & Org', style: TextStyle(fontWeight: FontWeight.bold)),
          ],
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: nameCtrl,
                decoration: const InputDecoration(
                  labelText: 'Full Name',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: emailCtrl,
                decoration: const InputDecoration(
                  labelText: 'Email Address',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: phoneCtrl,
                decoration: const InputDecoration(
                  labelText: 'Phone Number',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: roleCtrl,
                decoration: const InputDecoration(
                  labelText: 'Manager Role / Title',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: orgCtrl,
                decoration: const InputDecoration(
                  labelText: 'Organization / Property Group',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: kraCtrl,
                decoration: const InputDecoration(
                  labelText: 'KRA Tax PIN',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: dueDayCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Due Day of Month',
                        hintText: 'e.g. 5',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: waterRateCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Water Tariff (KES/unit)',
                        hintText: '200',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                  ),
                ],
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
              ref.read(apatmaRepositoryProvider).updateUserProfile(
                    fullName: nameCtrl.text,
                    email: emailCtrl.text,
                    phone: phoneCtrl.text,
                    role: roleCtrl.text,
                    organizationName: orgCtrl.text,
                    kraPin: kraCtrl.text,
                    defaultDueDay: int.tryParse(dueDayCtrl.text),
                    defaultWaterRate: double.tryParse(waterRateCtrl.text),
                  );
              Navigator.pop(context);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Profile updated successfully!'),
                  backgroundColor: AppColors.success,
                ),
              );
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.accent,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
            ),
            child: const Text('Save Profile', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  void _confirmLogout(BuildContext context) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Sign Out'),
        content: const Text('Are you sure you want to log out of APATMA?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(context);
              context.go('/login');
            },
            style: ElevatedButton.styleFrom(backgroundColor: Colors.redAccent),
            child: const Text('Log Out', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final repo = ref.watch(apatmaRepositoryProvider);
    final rates = repo.unitTypeRates;
    final profile = repo.userProfile;

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        title: const Text(
          'Settings & Configuration',
          style: TextStyle(fontWeight: FontWeight.bold, color: AppColors.textPrimary),
        ),
        bottom: TabBar(
          controller: _tabController,
          labelColor: AppColors.accent,
          unselectedLabelColor: AppColors.textSecondary,
          indicatorColor: AppColors.accent,
          indicatorWeight: 3,
          tabs: const [
            Tab(
              icon: Icon(Icons.meeting_room_rounded, size: 20),
              text: 'Unit Types & Rates',
            ),
            Tab(
              icon: Icon(Icons.person_rounded, size: 20),
              text: 'Profile & Organization',
            ),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          // -------------------------------------------------------------------
          // TAB 1: UNIT TYPES & PRICING
          // -------------------------------------------------------------------
          SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Banner Card
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [AppColors.primary, Color(0xFF1E293B)],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    borderRadius: BorderRadius.circular(16),
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.primary.withValues(alpha: 0.15),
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
                          const Row(
                            children: [
                              Icon(Icons.tune_rounded, color: AppColors.accent, size: 22),
                              SizedBox(width: 8),
                              Text(
                                'Unit Baseline Pricing',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 16,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ],
                          ),
                          ElevatedButton.icon(
                            onPressed: () => _showAddCustomTypeDialog(context),
                            icon: const Icon(Icons.add_rounded, size: 16, color: Colors.white),
                            label: const Text(
                              'Add Type',
                              style: TextStyle(color: Colors.white, fontSize: 12),
                            ),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.accent,
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      const Text(
                        'Set baseline Rent and Garbage charges for each unit type (e.g. Bedsitter, 1BHD, 2BHD). When adding units, these constant fees are automatically populated.',
                        style: TextStyle(color: Color(0xFFCBD5E1), fontSize: 13, height: 1.4),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),

                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Configured Unit Categories (${rates.length})',
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const Text(
                      'Tap card to edit rates',
                      style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                // Unit Type Rates List
                ...rates.map((rate) {
                  final color = _getUnitTypeColor(rate.code);
                  final matchingUnitsCount = repo.units.where((u) {
                    final t = u.unitType.toUpperCase();
                    final c = rate.code.toUpperCase();
                    return t == c ||
                        (c == 'ONE_BEDROOM' && (t == '1_BEDROOM' || t == '1BD' || t == '1BHD')) ||
                        (c == 'TWO_BEDROOM' && (t == '2_BEDROOM' || t == '2BD' || t == '2BHD')) ||
                        (c == 'THREE_BEDROOM' && (t == '3_BEDROOM' || t == '3BD' || t == '3BHD'));
                  }).length;

                  return Container(
                    margin: const EdgeInsets.only(bottom: 12),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AppColors.border),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.02),
                          blurRadius: 6,
                          offset: const Offset(0, 2),
                        ),
                      ],
                    ),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(16),
                      onTap: () => _showEditRateDialog(context, rate),
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(
                                    color: color.withValues(alpha: 0.12),
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: Icon(
                                    _getUnitTypeIcon(rate.code),
                                    color: color,
                                    size: 24,
                                  ),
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
                                            rate.name,
                                            style: const TextStyle(
                                              fontWeight: FontWeight.bold,
                                              fontSize: 15,
                                              color: AppColors.textPrimary,
                                            ),
                                          ),
                                          Container(
                                            padding: const EdgeInsets.symmetric(
                                                horizontal: 8, vertical: 2),
                                            decoration: BoxDecoration(
                                              color: color.withValues(alpha: 0.1),
                                              borderRadius: BorderRadius.circular(6),
                                              border: Border.all(
                                                  color: color.withValues(alpha: 0.3)),
                                            ),
                                            child: Text(
                                              rate.code,
                                              style: TextStyle(
                                                fontSize: 10,
                                                fontWeight: FontWeight.bold,
                                                color: color,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                      if (rate.description.isNotEmpty) ...[
                                        const SizedBox(height: 4),
                                        Text(
                                          rate.description,
                                          style: const TextStyle(
                                            fontSize: 12,
                                            color: AppColors.textSecondary,
                                          ),
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 14),
                            const Divider(height: 1),
                            const SizedBox(height: 12),

                            // Pricing Breakdown Row
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      '🏠 Monthly Rent',
                                      style: TextStyle(
                                          fontSize: 11, color: AppColors.textSecondary),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      AppFormatters.formatCurrency(rate.defaultRent),
                                      style: const TextStyle(
                                        fontWeight: FontWeight.bold,
                                        fontSize: 14,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                  ],
                                ),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      '🗑️ Garbage Fee',
                                      style: TextStyle(
                                          fontSize: 11, color: AppColors.textSecondary),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      AppFormatters.formatCurrency(rate.defaultGarbage),
                                      style: const TextStyle(
                                        fontWeight: FontWeight.bold,
                                        fontSize: 14,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                  ],
                                ),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.end,
                                  children: [
                                    const Text(
                                      'Total Constant',
                                      style: TextStyle(
                                          fontSize: 11,
                                          color: AppColors.accent,
                                          fontWeight: FontWeight.w600),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      AppFormatters.formatCurrency(rate.totalConstant),
                                      style: const TextStyle(
                                        fontWeight: FontWeight.bold,
                                        fontSize: 15,
                                        color: AppColors.accent,
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                            const SizedBox(height: 10),

                            // Footer Row: units count & edit action
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Row(
                                  children: [
                                    Icon(
                                      Icons.check_circle_outline_rounded,
                                      size: 14,
                                      color: matchingUnitsCount > 0
                                          ? AppColors.success
                                          : Colors.grey,
                                    ),
                                    const SizedBox(width: 4),
                                    Text(
                                      matchingUnitsCount > 0
                                          ? '$matchingUnitsCount units currently in properties'
                                          : 'No active units of this type yet',
                                      style: TextStyle(
                                        fontSize: 11,
                                        color: matchingUnitsCount > 0
                                            ? AppColors.textSecondary
                                            : Colors.grey,
                                      ),
                                    ),
                                  ],
                                ),
                                TextButton.icon(
                                  onPressed: () => _showEditRateDialog(context, rate),
                                  icon: const Icon(Icons.edit_rounded, size: 14),
                                  label: const Text('Edit Rates', style: TextStyle(fontSize: 12)),
                                  style: TextButton.styleFrom(
                                    visualDensity: VisualDensity.compact,
                                    foregroundColor: AppColors.accent,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                }),
              ],
            ),
          ),

          // -------------------------------------------------------------------
          // TAB 2: USER PROFILE & ORGANIZATION
          // -------------------------------------------------------------------
          SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Profile Hero Card
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [AppColors.primary, Color(0xFF0F172A)],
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
                    children: [
                      Row(
                        children: [
                          CircleAvatar(
                            radius: 34,
                            backgroundColor: AppColors.accent,
                            child: Text(
                              profile.fullName.isNotEmpty
                                  ? profile.fullName
                                      .split(' ')
                                      .map((e) => e.isNotEmpty ? e[0] : '')
                                      .take(2)
                                      .join('')
                                  : 'SO',
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                                fontSize: 22,
                              ),
                            ),
                          ),
                          const SizedBox(width: 16),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  profile.fullName,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 18,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  profile.email,
                                  style: const TextStyle(
                                    color: Color(0xFF94A3B8),
                                    fontSize: 13,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: AppColors.accent.withValues(alpha: 0.2),
                                    borderRadius: BorderRadius.circular(6),
                                    border: Border.all(
                                        color: AppColors.accent.withValues(alpha: 0.4)),
                                  ),
                                  child: Text(
                                    profile.role.toUpperCase(),
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 10,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 16),
                      const Divider(color: Color(0xFF334155), height: 1),
                      const SizedBox(height: 12),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Organization',
                                style: TextStyle(color: Color(0xFF94A3B8), fontSize: 11),
                              ),
                              Text(
                                profile.organizationName,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 13,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                          ElevatedButton.icon(
                            onPressed: () => _showEditProfileDialog(context),
                            icon: const Icon(Icons.edit_rounded, size: 14, color: Colors.white),
                            label: const Text('Edit Profile',
                                style: TextStyle(color: Colors.white, fontSize: 12)),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.accent,
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                              shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(8)),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),

                // Personal Details Card
                const Text(
                  'Personal Information',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Column(
                    children: [
                      _ProfileRow(
                        icon: Icons.person_outline_rounded,
                        label: 'Full Name',
                        value: profile.fullName,
                      ),
                      const Divider(height: 20),
                      _ProfileRow(
                        icon: Icons.email_outlined,
                        label: 'Email Address',
                        value: profile.email,
                      ),
                      const Divider(height: 20),
                      _ProfileRow(
                        icon: Icons.phone_outlined,
                        label: 'Phone Number',
                        value: profile.phone,
                      ),
                      const Divider(height: 20),
                      _ProfileRow(
                        icon: Icons.badge_outlined,
                        label: 'System Access Role',
                        value: profile.role,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),

                // Organization & Tax Info
                const Text(
                  'Organization & Billing Defaults',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Column(
                    children: [
                      _ProfileRow(
                        icon: Icons.business_rounded,
                        label: 'Management Suite',
                        value: profile.organizationName,
                      ),
                      const Divider(height: 20),
                      _ProfileRow(
                        icon: Icons.confirmation_number_outlined,
                        label: 'KRA Tax PIN',
                        value: profile.kraPin,
                      ),
                      const Divider(height: 20),
                      _ProfileRow(
                        icon: Icons.event_repeat_rounded,
                        label: 'Default Monthly Bill Due Day',
                        value: '${profile.defaultDueDay}th of each month',
                      ),
                      const Divider(height: 20),
                      _ProfileRow(
                        icon: Icons.water_drop_outlined,
                        label: 'Standard Water Tariff',
                        value: 'KES ${profile.defaultWaterRate.toStringAsFixed(0)} / unit consumed',
                      ),
                      const Divider(height: 20),
                      _ProfileRow(
                        icon: Icons.currency_exchange_rounded,
                        label: 'Operating Currency',
                        value: '${profile.defaultCurrency} (Kenyan Shilling)',
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),

                // Account Actions
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Column(
                    children: [
                      ListTile(
                        leading: Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: Colors.blue.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: const Icon(Icons.lock_outline_rounded, color: Colors.blue),
                        ),
                        title: const Text('Change Password', style: TextStyle(fontWeight: FontWeight.bold)),
                        subtitle: const Text('Update login credentials', style: TextStyle(fontSize: 12)),
                        trailing: const Icon(Icons.arrow_forward_ios_rounded, size: 14),
                        onTap: () {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('Password reset instructions sent to your email.')),
                          );
                        },
                      ),
                      const Divider(height: 1),
                      ListTile(
                        leading: Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: Colors.red.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: const Icon(Icons.logout_rounded, color: Colors.redAccent),
                        ),
                        title: const Text(
                          'Sign Out',
                          style: TextStyle(fontWeight: FontWeight.bold, color: Colors.redAccent),
                        ),
                        subtitle: const Text('Exit your active management session', style: TextStyle(fontSize: 12)),
                        onTap: () => _confirmLogout(context),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),

                // App Version info
                const Center(
                  child: Text(
                    'APATMA Suite v1.2.0 • Arenar Cloud Systems\nAll rights reserved © 2026',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 11,
                      color: AppColors.textSecondary,
                      height: 1.5,
                    ),
                  ),
                ),
                const SizedBox(height: 20),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ProfileRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _ProfileRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 20, color: AppColors.textSecondary),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: const TextStyle(fontSize: 11, color: AppColors.textSecondary),
              ),
              const SizedBox(height: 2),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
