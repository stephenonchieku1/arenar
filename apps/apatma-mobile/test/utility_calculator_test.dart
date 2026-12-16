import 'package:flutter_test/flutter_test.dart';
import 'package:apatma_app/core/utils/utility_calculator.dart';

void main() {
  group('UtilityCalculator Unit Tests', () {
    test('calculateConsumption computes positive meter difference correctly', () {
      final consumption = UtilityCalculator.calculateConsumption(100.0, 125.5);
      expect(consumption, 25.5);
    });

    test('calculateConsumption returns 0.0 for negative or invalid readings', () {
      final consumption = UtilityCalculator.calculateConsumption(125.0, 100.0);
      expect(consumption, 0.0);
    });

    test('calculateAmount multiplies consumption by rate', () {
      final amount = UtilityCalculator.calculateAmount(15.0, 200.0);
      expect(amount, 3000.0);
    });
  });
}
