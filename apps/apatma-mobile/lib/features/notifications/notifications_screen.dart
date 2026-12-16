import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../data/providers/apatma_providers.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final repo = ref.watch(apatmaRepositoryProvider);

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        title: const Text('Notification History & Audit Log', style: TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.bold)),
      ),
      body: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: repo.notifications.length,
        itemBuilder: (context, idx) {
          final notif = repo.notifications[idx];
          IconData icon = Icons.notifications_rounded;
          Color color = AppColors.accent;

          if (notif.channel == 'WHATSAPP') {
            icon = Icons.chat_rounded;
            color = Colors.green;
          } else if (notif.channel == 'EMAIL') {
            icon = Icons.email_rounded;
            color = AppColors.accent;
          } else if (notif.channel == 'PUSH') {
            icon = Icons.notifications_active_rounded;
            color = Colors.purple;
          } else if (notif.channel == 'SMS') {
            icon = Icons.sms_rounded;
            color = Colors.orange;
          }

          return Card(
            elevation: 0,
            margin: const EdgeInsets.only(bottom: 12),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: const BorderSide(color: AppColors.border),
            ),
            child: ListTile(
              leading: CircleAvatar(
                backgroundColor: color.withValues(alpha: 0.1),
                child: Icon(icon, color: color),
              ),
              title: Text(
                '${notif.channel} • ${notif.type}',
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
              ),
              subtitle: Text('Provider: ${notif.provider}\nMsg ID: ${notif.providerMessageId ?? "N/A"}'),
              trailing: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Chip(
                    label: Text(notif.status),
                    backgroundColor: AppColors.success.withValues(alpha: 0.1),
                    labelStyle: const TextStyle(color: AppColors.success, fontWeight: FontWeight.bold, fontSize: 10),
                  ),
                  Text(AppFormatters.formatDateTime(notif.createdAt), style: const TextStyle(fontSize: 10, color: AppColors.textMuted)),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
