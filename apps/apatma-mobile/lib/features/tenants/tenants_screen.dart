import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/property_model.dart';
import '../../data/models/tenant_model.dart';
import '../../data/models/unit_model.dart';
import '../../data/providers/apatma_providers.dart';

class TenantsScreen extends ConsumerStatefulWidget {
  const TenantsScreen({super.key});

  @override
  ConsumerState<TenantsScreen> createState() => _TenantsScreenState();
}

class _TenantsScreenState extends ConsumerState<TenantsScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  String _searchQuery = '';
  String _selectedPropertyFilter = 'ALL'; // 'ALL' or property.id
  String _selectedStatusFilter = 'ALL'; // 'ALL', 'ACTIVE', 'INACTIVE'
  final Set<String> _collapsedPropertyIds = {};

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  void _showAddTenantModal(BuildContext context, {String? defaultUnitId}) {
    final nameCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final whatsappCtrl = TextEditingController();
    final emailCtrl = TextEditingController();
    final depositCtrl = TextEditingController(text: '45000');
    String? selectedUnitId = defaultUnitId;

    final repo = ref.read(apatmaRepositoryProvider);

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setStateModal) {
            return Padding(
              padding: EdgeInsets.only(
                left: 20,
                right: 20,
                top: 20,
                bottom: MediaQuery.of(context).viewInsets.bottom + 20,
              ),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Center(
                      child: Container(
                        width: 40,
                        height: 4,
                        margin: const EdgeInsets.only(bottom: 16),
                        decoration: BoxDecoration(
                          color: AppColors.border,
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                    ),
                    const Text(
                      'Add New Tenant',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: nameCtrl,
                      decoration: InputDecoration(
                        labelText: 'Full Name',
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: phoneCtrl,
                      decoration: InputDecoration(
                        labelText: 'Phone Number (+254...)',
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: whatsappCtrl,
                      decoration: InputDecoration(
                        labelText: 'WhatsApp Number (Optional)',
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: emailCtrl,
                      decoration: InputDecoration(
                        labelText: 'Email Address (Optional)',
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      ),
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      decoration: InputDecoration(
                        labelText: 'Assign Unit',
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      ),
                      initialValue: selectedUnitId,
                      items: repo.units.map((u) {
                        final prop = repo.properties.where((p) => p.id == u.propertyId).firstOrNull;
                        final propPrefix = prop != null ? '${prop.name} - ' : '';
                        return DropdownMenuItem(
                          value: u.id,
                          child: Text(
                            '$propPrefix${u.unitNumber} (${u.statusLabel})',
                            style: const TextStyle(fontSize: 13),
                            overflow: TextOverflow.ellipsis,
                          ),
                        );
                      }).toList(),
                      onChanged: (val) {
                        setStateModal(() {
                          selectedUnitId = val;
                        });
                      },
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: depositCtrl,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: 'Deposit Amount (KES)',
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      ),
                    ),
                    const SizedBox(height: 20),
                    SizedBox(
                      width: double.infinity,
                      height: 48,
                      child: ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.accent,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                        onPressed: () {
                          if (nameCtrl.text.trim().isNotEmpty && phoneCtrl.text.trim().isNotEmpty) {
                            repo.addTenant(
                              name: nameCtrl.text.trim(),
                              phone: phoneCtrl.text.trim(),
                              whatsapp: whatsappCtrl.text.trim().isNotEmpty ? whatsappCtrl.text.trim() : phoneCtrl.text.trim(),
                              email: emailCtrl.text.trim().isNotEmpty ? emailCtrl.text.trim() : null,
                              unitId: selectedUnitId,
                              deposit: double.tryParse(depositCtrl.text) ?? 0.0,
                            );
                            Navigator.pop(context);
                          }
                        },
                        child: const Text(
                          'Save Tenant',
                          style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  void _showTenantDetailsModal(
    BuildContext context,
    TenantModel tenant,
    UnitModel? unit,
    PropertyModel? property,
  ) {
    final isActive = tenant.status == 'ACTIVE';

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (context) {
        return Padding(
          padding: EdgeInsets.only(
            left: 20,
            right: 20,
            top: 16,
            bottom: MediaQuery.of(context).padding.bottom + 20,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 20),
                  decoration: BoxDecoration(
                    color: AppColors.border,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),

              // Header: Avatar & Name
              Row(
                children: [
                  CircleAvatar(
                    radius: 24,
                    backgroundColor: isActive
                        ? AppColors.accent.withValues(alpha: 0.12)
                        : Colors.grey.withValues(alpha: 0.15),
                    child: Text(
                      _getInitials(tenant.name),
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 16,
                        color: isActive ? AppColors.accent : Colors.grey.shade700,
                      ),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          tenant.name,
                          style: const TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.bold,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          property != null
                              ? '${property.name} • Unit ${unit?.unitNumber ?? 'Unassigned'}'
                              : 'Unit ${unit?.unitNumber ?? 'Unassigned'}',
                          style: const TextStyle(
                            fontSize: 13,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                    decoration: BoxDecoration(
                      color: isActive
                          ? AppColors.success.withValues(alpha: 0.1)
                          : Colors.grey.withValues(alpha: 0.15),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 6,
                          height: 6,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: isActive ? AppColors.success : Colors.grey,
                          ),
                        ),
                        const SizedBox(width: 5),
                        Text(
                          isActive ? 'Active' : 'Past',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: isActive ? AppColors.success : Colors.grey.shade700,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),

              const SizedBox(height: 20),

              // Minimal Info Card
              Container(
                decoration: BoxDecoration(
                  color: AppColors.background,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: AppColors.border),
                ),
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                child: Column(
                  children: [
                    _buildModalInfoRow(
                      icon: Icons.phone_outlined,
                      label: 'Phone',
                      value: tenant.phone,
                      onCopy: () => _copyToClipboard(context, tenant.phone, 'Phone number'),
                    ),
                    if (tenant.whatsappNumber != null && tenant.whatsappNumber != tenant.phone) ...[
                      const Divider(height: 16),
                      _buildModalInfoRow(
                        icon: Icons.chat_bubble_outline_rounded,
                        label: 'WhatsApp',
                        value: tenant.whatsappNumber!,
                        onCopy: () => _copyToClipboard(context, tenant.whatsappNumber!, 'WhatsApp number'),
                      ),
                    ],
                    if (tenant.email != null) ...[
                      const Divider(height: 16),
                      _buildModalInfoRow(
                        icon: Icons.mail_outline_rounded,
                        label: 'Email',
                        value: tenant.email!,
                        onCopy: () => _copyToClipboard(context, tenant.email!, 'Email address'),
                      ),
                    ],
                    const Divider(height: 16),
                    _buildModalInfoRow(
                      icon: Icons.calendar_today_outlined,
                      label: 'Move In',
                      value: tenant.moveInDate != null
                          ? DateFormat('MMM d, yyyy').format(tenant.moveInDate!)
                          : 'Not recorded',
                    ),
                    if (tenant.moveOutDate != null) ...[
                      const Divider(height: 16),
                      _buildModalInfoRow(
                        icon: Icons.event_busy_outlined,
                        label: 'Move Out',
                        value: DateFormat('MMM d, yyyy').format(tenant.moveOutDate!),
                      ),
                    ],
                    const Divider(height: 16),
                    _buildModalInfoRow(
                      icon: Icons.account_balance_wallet_outlined,
                      label: 'Deposit',
                      value: AppFormatters.formatCurrency(tenant.deposit),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 20),

              // Action Buttons
              Row(
                children: [
                  if (isActive) ...[
                    Expanded(
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: Colors.orange.shade800,
                          side: BorderSide(color: Colors.orange.shade300),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                          padding: const EdgeInsets.symmetric(vertical: 12),
                        ),
                        icon: const Icon(Icons.logout_rounded, size: 16),
                        label: const Text(
                          'Move Out',
                          style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                        ),
                        onPressed: () {
                          Navigator.pop(context);
                          _showMoveOutDialog(context, tenant);
                        },
                      ),
                    ),
                    const SizedBox(width: 12),
                  ],
                  Expanded(
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        padding: const EdgeInsets.symmetric(vertical: 12),
                      ),
                      onPressed: () => Navigator.pop(context),
                      child: const Text(
                        'Done',
                        style: TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w600,
                          fontSize: 13,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildModalInfoRow({
    required IconData icon,
    required String label,
    required String value,
    VoidCallback? onCopy,
  }) {
    return Row(
      children: [
        Icon(icon, size: 16, color: AppColors.textMuted),
        const SizedBox(width: 10),
        Text(
          label,
          style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
        ),
        const Spacer(),
        Text(
          value,
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
            color: AppColors.textPrimary,
          ),
        ),
        if (onCopy != null) ...[
          const SizedBox(width: 6),
          InkWell(
            onTap: onCopy,
            borderRadius: BorderRadius.circular(4),
            child: const Padding(
              padding: EdgeInsets.all(2.0),
              child: Icon(Icons.copy_rounded, size: 14, color: AppColors.textMuted),
            ),
          ),
        ],
      ],
    );
  }

  void _copyToClipboard(BuildContext context, String text, String label) {
    Clipboard.setData(ClipboardData(text: text));
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('$label copied to clipboard'),
        duration: const Duration(seconds: 2),
        behavior: SnackBarBehavior.floating,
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
            title: Text('Move Out ${tenant.name}?', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Record move-out date for ${tenant.name}. The assigned unit will be set to Vacant and tenant status updated to Past.',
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

  String _getInitials(String name) {
    final parts = name.trim().split(RegExp(r'\s+'));
    if (parts.isEmpty) return 'T';
    if (parts.length == 1) {
      return parts[0].isNotEmpty ? parts[0][0].toUpperCase() : 'T';
    }
    return '${parts[0][0]}${parts[1][0]}'.toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final repo = ref.watch(apatmaRepositoryProvider);

    // Map units by id for fast lookups
    final unitMap = {for (final u in repo.units) u.id: u};

    // Filter properties based on selected property filter
    final displayedProperties = _selectedPropertyFilter == 'ALL'
        ? repo.properties
        : repo.properties.where((p) => p.id == _selectedPropertyFilter).toList();

    // Map each property to its filtered list of tenants
    final Map<String, List<TenantModel>> propertyTenantsMap = {};
    int totalVisibleTenants = 0;

    for (final property in displayedProperties) {
      final tenantsForProp = repo.tenants.where((t) {
        if (t.unitId == null) return false;
        final unit = unitMap[t.unitId];
        if (unit == null || unit.propertyId != property.id) return false;

        // Status Filter
        if (_selectedStatusFilter == 'ACTIVE' && t.status != 'ACTIVE') return false;
        if (_selectedStatusFilter == 'INACTIVE' && t.status == 'ACTIVE') return false;

        // Search Filter
        if (_searchQuery.isNotEmpty) {
          final q = _searchQuery.toLowerCase();
          final nameMatch = t.name.toLowerCase().contains(q);
          final unitMatch = unit.unitNumber.toLowerCase().contains(q);
          return nameMatch || unitMatch;
        }
        return true;
      }).toList();

      propertyTenantsMap[property.id] = tenantsForProp;
      totalVisibleTenants += tenantsForProp.length;
    }

    // Check for unassigned tenants if "ALL" properties is selected
    List<TenantModel> unassignedTenants = [];
    if (_selectedPropertyFilter == 'ALL') {
      unassignedTenants = repo.tenants.where((t) {
        final unit = t.unitId != null ? unitMap[t.unitId] : null;
        final hasKnownProperty = unit != null && repo.properties.any((p) => p.id == unit.propertyId);
        if (hasKnownProperty) return false;

        if (_selectedStatusFilter == 'ACTIVE' && t.status != 'ACTIVE') return false;
        if (_selectedStatusFilter == 'INACTIVE' && t.status == 'ACTIVE') return false;

        if (_searchQuery.isNotEmpty) {
          final q = _searchQuery.toLowerCase();
          return t.name.toLowerCase().contains(q);
        }
        return true;
      }).toList();

      totalVisibleTenants += unassignedTenants.length;
    }

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        centerTitle: false,
        title: Row(
          children: [
            const Text(
              'Tenants',
              style: TextStyle(
                color: AppColors.textPrimary,
                fontWeight: FontWeight.w700,
                fontSize: 20,
              ),
            ),
            const SizedBox(width: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: AppColors.primary.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                '$totalVisibleTenants',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primary,
                ),
              ),
            ),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: TextButton.icon(
              style: TextButton.styleFrom(
                backgroundColor: AppColors.accent,
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              ),
              icon: const Icon(Icons.add_rounded, size: 18),
              label: const Text(
                'Add Tenant',
                style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
              ),
              onPressed: () => _showAddTenantModal(context),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          // Search & Filter Header
          Container(
            color: Colors.white,
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            child: Column(
              children: [
                // Minimal Search Bar
                Container(
                  height: 42,
                  decoration: BoxDecoration(
                    color: const Color(0xFFF1F5F9), // Slate 100
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: TextField(
                    controller: _searchCtrl,
                    onChanged: (val) {
                      setState(() {
                        _searchQuery = val.trim();
                      });
                    },
                    style: const TextStyle(fontSize: 13, color: AppColors.textPrimary),
                    decoration: InputDecoration(
                      hintText: 'Search tenant or unit number...',
                      hintStyle: const TextStyle(color: AppColors.textMuted, fontSize: 13),
                      prefixIcon: const Icon(Icons.search_rounded, size: 18, color: AppColors.textMuted),
                      suffixIcon: _searchQuery.isNotEmpty
                          ? IconButton(
                              icon: const Icon(Icons.clear_rounded, size: 16, color: AppColors.textMuted),
                              onPressed: () {
                                _searchCtrl.clear();
                                setState(() {
                                  _searchQuery = '';
                                });
                              },
                            )
                          : null,
                      border: InputBorder.none,
                      contentPadding: const EdgeInsets.symmetric(vertical: 11),
                    ),
                  ),
                ),

                const SizedBox(height: 10),

                // Minimal Filters: Property Chips & Status Filter
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      // Status Toggle Chips
                      _buildStatusFilterChip('ALL', 'All'),
                      const SizedBox(width: 6),
                      _buildStatusFilterChip('ACTIVE', 'Active'),
                      const SizedBox(width: 6),
                      _buildStatusFilterChip('INACTIVE', 'Past'),

                      const SizedBox(width: 12),
                      Container(
                        height: 20,
                        width: 1,
                        color: AppColors.border,
                      ),
                      const SizedBox(width: 12),

                      // Property Selector Chips
                      _buildPropertyChip(
                        id: 'ALL',
                        label: 'All Properties',
                        count: repo.tenants.length,
                      ),
                      for (final prop in repo.properties) ...[
                        const SizedBox(width: 6),
                        _buildPropertyChip(
                          id: prop.id,
                          label: prop.name,
                          count: repo.tenants.where((t) {
                            if (t.unitId == null) return false;
                            final u = unitMap[t.unitId];
                            return u != null && u.propertyId == prop.id;
                          }).length,
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),

          const Divider(height: 1, color: AppColors.border),

          // Grouped List of Tenants by Property
          Expanded(
            child: displayedProperties.isEmpty && unassignedTenants.isEmpty
                ? _buildEmptyState('No properties or tenants found')
                : ListView(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                    children: [
                      for (final property in displayedProperties)
                        _buildPropertySection(
                          property: property,
                          tenants: propertyTenantsMap[property.id] ?? [],
                          unitMap: unitMap,
                        ),

                      // Unassigned Section
                      if (unassignedTenants.isNotEmpty)
                        _buildUnassignedSection(
                          tenants: unassignedTenants,
                          unitMap: unitMap,
                        ),
                    ],
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildStatusFilterChip(String value, String label) {
    final isSelected = _selectedStatusFilter == value;
    return InkWell(
      onTap: () {
        setState(() {
          _selectedStatusFilter = value;
        });
      },
      borderRadius: BorderRadius.circular(8),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.primary : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(
            color: isSelected ? AppColors.primary : AppColors.border,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 12,
            fontWeight: isSelected ? FontWeight.w600 : FontWeight.normal,
            color: isSelected ? Colors.white : AppColors.textSecondary,
          ),
        ),
      ),
    );
  }

  Widget _buildPropertyChip({
    required String id,
    required String label,
    required int count,
  }) {
    final isSelected = _selectedPropertyFilter == id;
    return InkWell(
      onTap: () {
        setState(() {
          _selectedPropertyFilter = id;
        });
      },
      borderRadius: BorderRadius.circular(8),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.accent.withValues(alpha: 0.12) : const Color(0xFFF8FAFC),
          borderRadius: BorderRadius.circular(8),
          border: Border.all(
            color: isSelected ? AppColors.accent : AppColors.border,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: isSelected ? FontWeight.w600 : FontWeight.normal,
                color: isSelected ? AppColors.accent : AppColors.textPrimary,
              ),
            ),
            const SizedBox(width: 5),
            Text(
              '$count',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: isSelected ? AppColors.accent : AppColors.textMuted,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPropertySection({
    required PropertyModel property,
    required List<TenantModel> tenants,
    required Map<String, UnitModel> unitMap,
  }) {
    // If searching and this property has 0 matches, hide it for a cleaner search result
    if (_searchQuery.isNotEmpty && tenants.isEmpty) {
      return const SizedBox.shrink();
    }

    final isCollapsed = _collapsedPropertyIds.contains(property.id);

    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Property Header (Clickable to expand/collapse)
          InkWell(
            onTap: () {
              setState(() {
                if (isCollapsed) {
                  _collapsedPropertyIds.remove(property.id);
                } else {
                  _collapsedPropertyIds.add(property.id);
                }
              });
            },
            borderRadius: BorderRadius.vertical(
              top: const Radius.circular(14),
              bottom: isCollapsed ? const Radius.circular(14) : Radius.zero,
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              child: Row(
                children: [
                  Container(
                    width: 32,
                    height: 32,
                    decoration: BoxDecoration(
                      color: AppColors.accent.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: const Icon(
                      Icons.apartment_rounded,
                      size: 18,
                      color: AppColors.accent,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          property.name,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        if (property.address.isNotEmpty)
                          Text(
                            property.address,
                            style: const TextStyle(
                              fontSize: 11,
                              color: AppColors.textSecondary,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF1F5F9),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      '${tenants.length} ${tenants.length == 1 ? 'tenant' : 'tenants'}',
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ),
                  const SizedBox(width: 4),
                  Icon(
                    isCollapsed ? Icons.keyboard_arrow_down_rounded : Icons.keyboard_arrow_up_rounded,
                    color: AppColors.textMuted,
                    size: 20,
                  ),
                ],
              ),
            ),
          ),

          // Tenants List
          if (!isCollapsed) ...[
            const Divider(height: 1, color: AppColors.border),
            if (tenants.isEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 18, horizontal: 16),
                child: Center(
                  child: Text(
                    'No tenants currently assigned to ${property.name}',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textMuted,
                      fontStyle: FontStyle.italic,
                    ),
                  ),
                ),
              )
            else
              ListView.separated(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: tenants.length,
                separatorBuilder: (context, i) => const Divider(
                  height: 1,
                  indent: 52,
                  endIndent: 16,
                  color: Color(0xFFF1F5F9),
                ),
                itemBuilder: (context, idx) {
                  final tenant = tenants[idx];
                  final unit = tenant.unitId != null ? unitMap[tenant.unitId] : null;
                  return _buildTenantTile(
                    tenant: tenant,
                    unit: unit,
                    property: property,
                  );
                },
              ),
          ],
        ],
      ),
    );
  }

  Widget _buildUnassignedSection({
    required List<TenantModel> tenants,
    required Map<String, UnitModel> unitMap,
  }) {
    if (tenants.isEmpty) return const SizedBox.shrink();

    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Row(
              children: [
                Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(
                    color: Colors.grey.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Icon(
                    Icons.person_outline_rounded,
                    size: 18,
                    color: Colors.grey,
                  ),
                ),
                const SizedBox(width: 10),
                const Expanded(
                  child: Text(
                    'Unassigned / Other',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF1F5F9),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    '${tenants.length} tenants',
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const Divider(height: 1, color: AppColors.border),
          ListView.separated(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: tenants.length,
            separatorBuilder: (context, i) => const Divider(
              height: 1,
              indent: 52,
              endIndent: 16,
              color: Color(0xFFF1F5F9),
            ),
            itemBuilder: (context, idx) {
              final tenant = tenants[idx];
              final unit = tenant.unitId != null ? unitMap[tenant.unitId] : null;
              return _buildTenantTile(
                tenant: tenant,
                unit: unit,
                property: null,
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _buildTenantTile({
    required TenantModel tenant,
    required UnitModel? unit,
    required PropertyModel? property,
  }) {
    final isActive = tenant.status == 'ACTIVE';

    return InkWell(
      onTap: () => _showTenantDetailsModal(context, tenant, unit, property),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        child: Row(
          children: [
            // Minimal Avatar with subtle status indicator
            Stack(
              clipBehavior: Clip.none,
              children: [
                CircleAvatar(
                  radius: 17,
                  backgroundColor: isActive
                      ? AppColors.accent.withValues(alpha: 0.1)
                      : Colors.grey.withValues(alpha: 0.12),
                  child: Text(
                    _getInitials(tenant.name),
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: isActive ? AppColors.accent : Colors.grey.shade600,
                    ),
                  ),
                ),
                Positioned(
                  bottom: -1,
                  right: -1,
                  child: Container(
                    width: 8,
                    height: 8,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: isActive ? AppColors.success : Colors.grey.shade400,
                      border: Border.all(color: Colors.white, width: 1.5),
                    ),
                  ),
                ),
              ],
            ),

            const SizedBox(width: 12),

            // Tenant Name
            Expanded(
              child: Text(
                tenant.name,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),

            const SizedBox(width: 8),

            // Unit Pill
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: const Color(0xFFF8FAFC),
                borderRadius: BorderRadius.circular(6),
                border: Border.all(color: AppColors.border),
              ),
              child: Text(
                unit != null ? 'Unit ${unit.unitNumber}' : 'No Unit',
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
            ),

            if (!isActive) ...[
              const SizedBox(width: 6),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: Colors.grey.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(4),
                ),
                child: const Text(
                  'Past',
                  style: TextStyle(
                    fontSize: 9,
                    fontWeight: FontWeight.bold,
                    color: Colors.grey,
                  ),
                ),
              ),
            ],

            const SizedBox(width: 6),
            const Icon(
              Icons.chevron_right_rounded,
              size: 18,
              color: AppColors.textMuted,
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildEmptyState(String message) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              color: AppColors.border.withValues(alpha: 0.5),
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.people_outline_rounded,
              size: 28,
              color: AppColors.textMuted,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            message,
            style: const TextStyle(
              fontSize: 14,
              color: AppColors.textSecondary,
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }
}
