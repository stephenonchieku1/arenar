import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/bill_model.dart';
import '../../data/providers/apatma_providers.dart';

class BillingScreen extends ConsumerStatefulWidget {
  const BillingScreen({super.key});

  @override
  ConsumerState<BillingScreen> createState() => _BillingScreenState();
}

class _BillingScreenState extends ConsumerState<BillingScreen> {
  BillStatus? _selectedStatusFilter;

  @override
  Widget build(BuildContext context) {
    final repo = ref.watch(apatmaRepositoryProvider);
    final filteredBills = _selectedStatusFilter == null
        ? repo.bills
        : repo.bills.where((b) => b.status == _selectedStatusFilter).toList();

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        title: const Text(
          'Bills & Utility Ledger',
          style: TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.bold),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.add_circle_outline_rounded, color: AppColors.accent),
            onPressed: () => context.push('/generate-bill'),
          ),
        ],
      ),
      body: Column(
        children: [
          // Filter Chips
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(
              children: [
                FilterChip(
                  label: const Text('All Bills'),
                  selected: _selectedStatusFilter == null,
                  onSelected: (selected) {
                    setState(() => _selectedStatusFilter = null);
                  },
                ),
                const SizedBox(width: 8),
                FilterChip(
                  label: const Text('Sent'),
                  selected: _selectedStatusFilter == BillStatus.sent,
                  onSelected: (selected) {
                    setState(() => _selectedStatusFilter = BillStatus.sent);
                  },
                ),
                const SizedBox(width: 8),
                FilterChip(
                  label: const Text('Partially Paid'),
                  selected: _selectedStatusFilter == BillStatus.partiallyPaid,
                  onSelected: (selected) {
                    setState(() => _selectedStatusFilter = BillStatus.partiallyPaid);
                  },
                ),
                const SizedBox(width: 8),
                FilterChip(
                  label: const Text('Paid'),
                  selected: _selectedStatusFilter == BillStatus.paid,
                  onSelected: (selected) {
                    setState(() => _selectedStatusFilter = BillStatus.paid);
                  },
                ),
              ],
            ),
          ),

          Expanded(
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: filteredBills.length,
              itemBuilder: (context, idx) {
                final bill = filteredBills[idx];
                final tenant = repo.tenants.firstWhere(
                  (t) => t.id == bill.tenantId,
                  orElse: () => repo.tenants.first,
                );

                return Card(
                  elevation: 0,
                  margin: const EdgeInsets.only(bottom: 12),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                    side: const BorderSide(color: AppColors.border),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(16.0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Row(
                              children: [
                                CircleAvatar(
                                  backgroundColor: AppColors.accent.withValues(alpha: 0.1),
                                  child: Icon(
                                    bill.billType == BillType.rent
                                        ? Icons.home_rounded
                                        : Icons.water_drop_rounded,
                                    color: AppColors.accent,
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '${bill.typeLabel} (${bill.billingPeriod})',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.bold,
                                        fontSize: 15,
                                      ),
                                    ),
                                    Text(
                                      'Tenant: ${tenant.name}',
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: AppColors.textSecondary,
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                            Text(
                              AppFormatters.formatCurrency(bill.amount),
                              style: const TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 16,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ],
                        ),
                        if (bill.previousReading != null && bill.currentReading != null) ...[
                          const SizedBox(height: 12),
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: AppColors.background,
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  'Meter: ${bill.previousReading} ➔ ${bill.currentReading}',
                                  style: const TextStyle(fontSize: 12),
                                ),
                                Text(
                                  'Consumption: ${bill.consumption} units @ KES ${bill.rate}',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.bold,
                                    color: AppColors.accent,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                        const Divider(height: 20),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              'Due Date: ${AppFormatters.formatDate(bill.dueDate)}',
                              style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: bill.status == BillStatus.paid
                                    ? AppColors.success.withValues(alpha: 0.1)
                                    : AppColors.warning.withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                bill.status.name.toUpperCase(),
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.bold,
                                  color: bill.status == BillStatus.paid
                                      ? AppColors.success
                                      : AppColors.warning,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
