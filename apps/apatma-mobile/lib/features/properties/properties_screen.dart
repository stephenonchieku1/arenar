import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/property_model.dart';
import '../../data/models/unit_model.dart';
import '../../data/providers/apatma_providers.dart';

class PropertiesScreen extends ConsumerStatefulWidget {
  const PropertiesScreen({super.key});

  @override
  ConsumerState<PropertiesScreen> createState() => _PropertiesScreenState();
}

class _PropertiesScreenState extends ConsumerState<PropertiesScreen> {
  final Set<String> _expandedPropertyIds = {};
  bool _isInitialized = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_isInitialized) {
      final repo = ref.read(apatmaRepositoryProvider);
      for (final p in repo.properties) {
        _expandedPropertyIds.add(p.id);
      }
      _isInitialized = true;
    }
  }

  void _togglePropertyExpansion(String propertyId) {
    setState(() {
      if (_expandedPropertyIds.contains(propertyId)) {
        _expandedPropertyIds.remove(propertyId);
      } else {
        _expandedPropertyIds.add(propertyId);
      }
    });
  }

  void _showAddPropertyDialog(BuildContext context) {
    final nameCtrl = TextEditingController();
    final addressCtrl = TextEditingController();
    String type = 'RESIDENTIAL';

    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        title: const Text('Add New Property', style: TextStyle(fontWeight: FontWeight.bold)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: nameCtrl,
              decoration: const InputDecoration(
                labelText: 'Property Name',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: addressCtrl,
              decoration: const InputDecoration(
                labelText: 'Address / Location',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: type,
              decoration: const InputDecoration(
                labelText: 'Property Type',
                border: OutlineInputBorder(),
              ),
              items: const [
                DropdownMenuItem(value: 'RESIDENTIAL', child: Text('Residential')),
                DropdownMenuItem(value: 'COMMERCIAL', child: Text('Commercial')),
                DropdownMenuItem(value: 'MIXED_USE', child: Text('Mixed Use')),
              ],
              onChanged: (val) {
                if (val != null) type = val;
              },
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
              if (nameCtrl.text.trim().isNotEmpty && addressCtrl.text.trim().isNotEmpty) {
                ref.read(apatmaRepositoryProvider).addProperty(
                      nameCtrl.text.trim(),
                      addressCtrl.text.trim(),
                      type,
                    );
                Navigator.pop(context);
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('Property added successfully!'),
                    backgroundColor: AppColors.success,
                  ),
                );
              }
            },
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.accent),
            child: const Text('Save Property', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  void _confirmDeleteProperty(BuildContext context, PropertyModel property, int unitCount) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        title: Row(
          children: const [
            Icon(Icons.warning_amber_rounded, color: AppColors.danger, size: 28),
            SizedBox(width: 8),
            Text('Delete Property', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
          ],
        ),
        content: Text(
          'Are you sure you want to delete "${property.name}"?\n\n'
          'This action will permanently delete the property and remove all its $unitCount associated units.',
          style: const TextStyle(fontSize: 14),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () {
              ref.read(apatmaRepositoryProvider).deleteProperty(property.id);
              Navigator.pop(context);
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text('Property "${property.name}" deleted.'),
                  backgroundColor: AppColors.danger,
                ),
              );
            },
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.danger),
            child: const Text('Delete Property', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  void _showEditPropertyDialog(BuildContext context, PropertyModel property) {
    final nameCtrl = TextEditingController(text: property.name);
    final addressCtrl = TextEditingController(text: property.address);
    String type = property.propertyType;

    showDialog(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          title: Text('Update ${property.name}', style: const TextStyle(fontWeight: FontWeight.bold)),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Property Name',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: addressCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Address / Location',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: type,
                  decoration: const InputDecoration(
                    labelText: 'Property Type',
                    border: OutlineInputBorder(),
                  ),
                  items: const [
                    DropdownMenuItem(value: 'RESIDENTIAL', child: Text('Residential')),
                    DropdownMenuItem(value: 'COMMERCIAL', child: Text('Commercial')),
                    DropdownMenuItem(value: 'MIXED_USE', child: Text('Mixed Use')),
                  ],
                  onChanged: (val) {
                    if (val != null) {
                      setDialogState(() => type = val);
                    }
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
                if (nameCtrl.text.trim().isNotEmpty && addressCtrl.text.trim().isNotEmpty) {
                  ref.read(apatmaRepositoryProvider).updateProperty(
                        id: property.id,
                        name: nameCtrl.text.trim(),
                        address: addressCtrl.text.trim(),
                        type: type,
                      );
                  Navigator.pop(context);
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('Property updated successfully!'),
                      backgroundColor: AppColors.success,
                    ),
                  );
                }
              },
              style: ElevatedButton.styleFrom(backgroundColor: AppColors.accent),
              child: const Text('Save Changes', style: TextStyle(color: Colors.white)),
            ),
          ],
        ),
      ),
    );
  }

  void _showAddUnitDialog(BuildContext context, PropertyModel property) {
    final repo = ref.read(apatmaRepositoryProvider);
    String unitType = 'ONE_BEDROOM';
    final initialRate = repo.getUnitTypeRate(unitType);
    final unitNumCtrl = TextEditingController();
    final rentCtrl = TextEditingController(
      text: initialRate != null ? initialRate.defaultRent.toStringAsFixed(0) : '12000',
    );
    final garbageCtrl = TextEditingController(
      text: initialRate != null ? initialRate.defaultGarbage.toStringAsFixed(0) : '300',
    );
    UnitStatus status = UnitStatus.vacant;

    showDialog(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) {
          return AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Text('Add Unit to ${property.name}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextField(
                    controller: unitNumCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Unit Number / Code',
                      hintText: 'e.g. A104, Shop 3',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: unitType,
                    decoration: const InputDecoration(
                      labelText: 'Unit Type',
                      border: OutlineInputBorder(),
                    ),
                    items: repo.unitTypeRates.map((r) {
                      return DropdownMenuItem(value: r.code, child: Text(r.name));
                    }).toList(),
                    onChanged: (val) {
                      if (val != null) {
                        setDialogState(() {
                          unitType = val;
                          final rate = repo.getUnitTypeRate(val);
                          if (rate != null) {
                            rentCtrl.text = rate.defaultRent.toStringAsFixed(0);
                            garbageCtrl.text = rate.defaultGarbage.toStringAsFixed(0);
                          }
                        });
                      }
                    },
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: rentCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Monthly Rent (KES)',
                      hintText: '12000',
                      helperText: 'Fixed charge (set once, constant)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: garbageCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Monthly Garbage Fee (KES)',
                      hintText: '300',
                      helperText: 'Fixed charge (set once, constant)',
                      border: OutlineInputBorder(),
                    ),
                  ),

                  const SizedBox(height: 12),
                  DropdownButtonFormField<UnitStatus>(
                    initialValue: status,
                    decoration: const InputDecoration(
                      labelText: 'Status',
                      border: OutlineInputBorder(),
                    ),

                    items: const [
                      DropdownMenuItem(value: UnitStatus.vacant, child: Text('Vacant')),
                      DropdownMenuItem(value: UnitStatus.occupied, child: Text('Occupied')),
                      DropdownMenuItem(value: UnitStatus.maintenance, child: Text('Maintenance')),
                    ],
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
                  final rentVal = double.tryParse(rentCtrl.text) ?? 0.0;
                  final garbageVal = double.tryParse(garbageCtrl.text) ?? 0.0;
                  if (unitNumCtrl.text.trim().isNotEmpty && rentVal > 0) {
                    ref.read(apatmaRepositoryProvider).addUnit(
                          property.id,
                          unitNumCtrl.text.trim(),
                          rentVal,
                          unitType,
                          garbageAmount: garbageVal,
                          status: status,
                        );
                    Navigator.pop(context);

                    // Ensure this property is expanded to show new unit
                    setState(() {
                      _expandedPropertyIds.add(property.id);
                    });

                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text('Unit ${unitNumCtrl.text.trim()} created!'),
                        backgroundColor: AppColors.success,
                      ),
                    );
                  }
                },
                style: ElevatedButton.styleFrom(backgroundColor: AppColors.accent),
                child: const Text('Create Unit', style: TextStyle(color: Colors.white)),
              ),
            ],
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final repo = ref.watch(apatmaRepositoryProvider);

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        title: const Text(
          'Properties & Units',
          style: TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.bold),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.tune_rounded, color: AppColors.textSecondary),
            tooltip: 'Unit Type Pricing & Rates',
            onPressed: () => context.go('/settings'),
          ),
          IconButton(
            icon: const Icon(Icons.add_business_rounded, color: AppColors.accent),
            tooltip: 'Add Property',
            onPressed: () => _showAddPropertyDialog(context),
          ),
        ],
      ),
      body: repo.properties.isEmpty
          ? Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Icon(Icons.apartment_rounded, size: 64, color: Colors.grey),
                  const SizedBox(height: 16),
                  const Text('No properties added yet', style: TextStyle(fontSize: 16, color: AppColors.textSecondary)),
                  const SizedBox(height: 12),
                  ElevatedButton.icon(
                    onPressed: () => _showAddPropertyDialog(context),
                    icon: const Icon(Icons.add, color: Colors.white),
                    label: const Text('Add First Property', style: TextStyle(color: Colors.white)),
                    style: ElevatedButton.styleFrom(backgroundColor: AppColors.accent),
                  ),
                ],
              ),
            )
          : SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: repo.properties.map((property) {
                  final propertyUnits = repo.units.where((u) => u.propertyId == property.id).toList();
                  final isExpanded = _expandedPropertyIds.contains(property.id);

                  final occupiedCount = propertyUnits.where((u) => u.status == UnitStatus.occupied).length;
                  final vacantCount = propertyUnits.where((u) => u.status == UnitStatus.vacant).length;

                  return Container(
                    margin: const EdgeInsets.only(bottom: 20),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: isExpanded ? AppColors.accent.withValues(alpha: 0.4) : AppColors.border,
                        width: isExpanded ? 1.5 : 1.0,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.03),
                          blurRadius: 8,
                          offset: const Offset(0, 2),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Property Header Card (Clickable to expand/collapse)
                        InkWell(
                          onTap: () => _togglePropertyExpansion(property.id),
                          borderRadius: BorderRadius.vertical(
                            top: const Radius.circular(16),
                            bottom: Radius.circular(isExpanded ? 0 : 16),
                          ),
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(
                                    color: AppColors.accent.withValues(alpha: 0.1),
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: const Icon(Icons.apartment_rounded, color: AppColors.accent, size: 24),
                                ),
                                const SizedBox(width: 14),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        property.name,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 16,
                                          color: AppColors.textPrimary,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Row(
                                        children: [
                                          const Icon(Icons.location_on_outlined, size: 14, color: AppColors.textSecondary),
                                          const SizedBox(width: 2),
                                          Expanded(
                                            child: Text(
                                              property.address,
                                              style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                                              overflow: TextOverflow.ellipsis,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.end,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                      decoration: BoxDecoration(
                                        color: AppColors.background,
                                        borderRadius: BorderRadius.circular(12),
                                        border: Border.all(color: AppColors.border),
                                      ),
                                      child: Text(
                                        '${propertyUnits.length} Units',
                                        style: const TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.bold,
                                          color: AppColors.textPrimary,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        IconButton(
                                          icon: const Icon(Icons.edit_outlined, color: AppColors.accent, size: 20),
                                          tooltip: 'Update Property',
                                          constraints: const BoxConstraints(),
                                          padding: const EdgeInsets.all(4),
                                          onPressed: () => _showEditPropertyDialog(context, property),
                                        ),
                                        const SizedBox(width: 4),
                                        IconButton(
                                          icon: const Icon(Icons.delete_outline_rounded, color: Colors.grey, size: 20),
                                          tooltip: 'Delete Property',
                                          constraints: const BoxConstraints(),
                                          padding: const EdgeInsets.all(4),
                                          onPressed: () => _confirmDeleteProperty(context, property, propertyUnits.length),
                                        ),
                                        const SizedBox(width: 4),
                                        Icon(
                                          isExpanded ? Icons.keyboard_arrow_up_rounded : Icons.keyboard_arrow_down_rounded,
                                          color: AppColors.accent,
                                        ),
                                      ],
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ),

                        // Expanded Section displaying Units in Boxes
                        if (isExpanded) ...[
                          const Divider(height: 1),
                          Padding(
                            padding: const EdgeInsets.all(16.0),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                // Subheader with unit stats and "+ Add Unit" button
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Row(
                                      children: [
                                        const Text(
                                          'Units Breakdown',
                                          style: TextStyle(
                                            fontSize: 13,
                                            fontWeight: FontWeight.bold,
                                            color: AppColors.textSecondary,
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        Text(
                                          '($occupiedCount Occ • $vacantCount Vac)',
                                          style: const TextStyle(fontSize: 11, color: AppColors.textSecondary),
                                        ),
                                      ],
                                    ),
                                    TextButton.icon(
                                      onPressed: () => _showAddUnitDialog(context, property),
                                      icon: const Icon(Icons.add_rounded, size: 18, color: AppColors.accent),
                                      label: const Text(
                                        'Add Unit',
                                        style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.bold,
                                          color: AppColors.accent,
                                        ),
                                      ),
                                      style: TextButton.styleFrom(
                                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                        minimumSize: Size.zero,
                                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 12),

                                if (propertyUnits.isEmpty) ...[
                                  Container(
                                    width: double.infinity,
                                    padding: const EdgeInsets.all(20),
                                    decoration: BoxDecoration(
                                      color: AppColors.background,
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: Column(
                                      children: [
                                        const Text(
                                          'No units added to this property yet.',
                                          style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
                                        ),
                                        const SizedBox(height: 8),
                                        ElevatedButton.icon(
                                          onPressed: () => _showAddUnitDialog(context, property),
                                          icon: const Icon(Icons.add, size: 16, color: Colors.white),
                                          label: const Text('Add Unit', style: TextStyle(color: Colors.white, fontSize: 12)),
                                          style: ElevatedButton.styleFrom(backgroundColor: AppColors.accent),
                                        ),
                                      ],
                                    ),
                                  ),
                                ] else ...[
                                  // Grid of Units in Boxes
                                  GridView.builder(
                                    shrinkWrap: true,
                                    physics: const NeverScrollableScrollPhysics(),
                                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                                      crossAxisCount: 2,
                                      childAspectRatio: 1.8,
                                      crossAxisSpacing: 10,
                                      mainAxisSpacing: 10,
                                    ),
                                    itemCount: propertyUnits.length,
                                    itemBuilder: (context, idx) {
                                      final unit = propertyUnits[idx];
                                      final tenant = repo.getTenantForUnit(unit.id);

                                      Color statusColor = AppColors.success;
                                      String statusLabel = 'Vacant';
                                      if (unit.status == UnitStatus.occupied) {
                                        statusColor = AppColors.accent;
                                        statusLabel = 'Occupied';
                                      } else if (unit.status == UnitStatus.maintenance) {
                                        statusColor = AppColors.warning;
                                        statusLabel = 'Maintenance';
                                      }

                                      return Material(
                                        color: Colors.transparent,
                                        child: InkWell(
                                          onTap: () {
                                            context.push('/unit/${unit.id}');
                                          },
                                          borderRadius: BorderRadius.circular(12),
                                          child: Container(
                                            padding: const EdgeInsets.all(12),
                                            decoration: BoxDecoration(
                                              color: AppColors.background,
                                              borderRadius: BorderRadius.circular(12),
                                              border: Border.all(color: AppColors.border),
                                            ),
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                              children: [
                                                Row(
                                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                                  children: [
                                                    Expanded(
                                                      child: Text(
                                                        '${unit.unitNumber} (${unit.unitTypeDisplay})',
                                                        style: const TextStyle(
                                                          fontWeight: FontWeight.bold,
                                                          fontSize: 14,
                                                          color: AppColors.textPrimary,
                                                        ),
                                                        overflow: TextOverflow.ellipsis,
                                                      ),
                                                    ),
                                                    Container(
                                                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                                      decoration: BoxDecoration(
                                                        color: statusColor.withValues(alpha: 0.15),
                                                        borderRadius: BorderRadius.circular(6),
                                                      ),
                                                      child: Row(
                                                        mainAxisSize: MainAxisSize.min,
                                                        children: [
                                                          Container(
                                                            width: 6,
                                                            height: 6,
                                                            decoration: BoxDecoration(
                                                              color: statusColor,
                                                              shape: BoxShape.circle,
                                                            ),
                                                          ),
                                                          const SizedBox(width: 4),
                                                          Text(
                                                            statusLabel,
                                                            style: TextStyle(
                                                              color: statusColor,
                                                              fontSize: 9,
                                                              fontWeight: FontWeight.bold,
                                                            ),
                                                          ),
                                                        ],
                                                      ),
                                                    ),
                                                  ],
                                                ),
                                                Column(
                                                  crossAxisAlignment: CrossAxisAlignment.start,
                                                  children: [
                                                    Text(
                                                      AppFormatters.formatCurrency(unit.rentAmount),
                                                      style: const TextStyle(
                                                        fontSize: 12,
                                                        fontWeight: FontWeight.bold,
                                                        color: AppColors.textPrimary,
                                                      ),
                                                    ),
                                                    if (tenant != null)
                                                      Text(
                                                        tenant.name,
                                                        style: const TextStyle(
                                                          fontSize: 10,
                                                          color: AppColors.textSecondary,
                                                        ),
                                                        overflow: TextOverflow.ellipsis,
                                                      )
                                                    else
                                                      const Text(
                                                        'No tenant',
                                                        style: TextStyle(
                                                          fontSize: 10,
                                                          color: Colors.grey,
                                                          fontStyle: FontStyle.italic,
                                                        ),
                                                      ),
                                                  ],
                                                ),
                                              ],
                                            ),
                                          ),
                                        ),
                                      );
                                    },
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ],
                      ],
                    ),
                  );
                }).toList(),
              ),
            ),
    );
  }
}
