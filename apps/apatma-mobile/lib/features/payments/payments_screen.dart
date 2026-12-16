import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/payment_model.dart';
import '../../data/providers/apatma_providers.dart';

class PaymentsScreen extends ConsumerWidget {
  const PaymentsScreen({super.key});

  void _showRecordPaymentModal(BuildContext context, WidgetRef ref) {
    final repo = ref.read(apatmaRepositoryProvider);
    String? selectedBillId = repo.bills.isNotEmpty ? repo.bills.first.id : null;
    final amountCtrl = TextEditingController(text: '3200');
    final refCtrl = TextEditingController(text: 'QK${DateTime.now().millisecondsSinceEpoch.toString().substring(5)}');
    PaymentMethod selectedMethod = PaymentMethod.mpesa;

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
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Record Manual Payment', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 16),
                  DropdownButtonFormField<String>(
                    decoration: const InputDecoration(labelText: 'Select Target Bill'),
                    initialValue: selectedBillId,
                    items: repo.bills.map((b) {
                      final tenant = repo.tenants.firstWhere((t) => t.id == b.tenantId, orElse: () => repo.tenants.first);
                      return DropdownMenuItem(
                        value: b.id,
                        child: Text('${b.typeLabel} (${b.billingPeriod}) - ${tenant.name}'),
                      );
                    }).toList(),
                    onChanged: (val) => setStateModal(() => selectedBillId = val),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: amountCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Payment Amount (KES)'),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<PaymentMethod>(
                    decoration: const InputDecoration(labelText: 'Payment Method'),
                    initialValue: selectedMethod,
                    items: PaymentMethod.values.map((m) {
                      return DropdownMenuItem(value: m, child: Text(m.name.toUpperCase()));
                    }).toList(),
                    onChanged: (val) => setStateModal(() => selectedMethod = val!),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: refCtrl,
                    decoration: const InputDecoration(labelText: 'Transaction Reference / Code'),
                  ),
                  const SizedBox(height: 24),
                  SizedBox(
                    width: double.infinity,
                    height: 48,
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(backgroundColor: AppColors.success),
                      onPressed: () {
                        if (selectedBillId != null && amountCtrl.text.isNotEmpty) {
                          final bill = repo.bills.firstWhere((b) => b.id == selectedBillId);
                          repo.recordPayment(
                            billId: selectedBillId!,
                            tenantId: bill.tenantId,
                            unitId: bill.unitId,
                            amount: double.tryParse(amountCtrl.text) ?? 0.0,
                            method: selectedMethod,
                            reference: refCtrl.text,
                          );
                          Navigator.pop(context);
                        }
                      },
                      child: const Text('Confirm Payment', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final repo = ref.watch(apatmaRepositoryProvider);

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        title: const Text('Payments Ledger', style: TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.bold)),
        actions: [
          IconButton(
            icon: const Icon(Icons.add_task_rounded, color: AppColors.success),
            onPressed: () => _showRecordPaymentModal(context, ref),
          ),
        ],
      ),
      body: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: repo.payments.length,
        itemBuilder: (context, idx) {
          final payment = repo.payments[idx];
          final tenant = repo.tenants.firstWhere((t) => t.id == payment.tenantId, orElse: () => repo.tenants.first);

          return Card(
            elevation: 0,
            margin: const EdgeInsets.only(bottom: 12),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: const BorderSide(color: AppColors.border),
            ),
            child: ListTile(
              leading: CircleAvatar(
                backgroundColor: AppColors.success.withValues(alpha: 0.1),
                child: const Icon(Icons.check_circle_rounded, color: AppColors.success),
              ),
              title: Text(
                AppFormatters.formatCurrency(payment.amount),
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
              ),
              subtitle: Text('${payment.methodLabel} • Ref: ${payment.reference ?? 'N/A'}\nTenant: ${tenant.name}'),
              trailing: Text(
                AppFormatters.formatDate(payment.paymentDate),
                style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
              ),
            ),
          );
        },
      ),
    );
  }
}
