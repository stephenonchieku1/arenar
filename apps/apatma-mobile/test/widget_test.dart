import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:apatma_app/main.dart';

void main() {
  testWidgets('Apatma app smoke test', (WidgetTester tester) async {
    await tester.pumpWidget(
      const ProviderScope(
        child: ApatmaApp(),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Sunset Heights Mgmt'), findsOneWidget);
  });
}
