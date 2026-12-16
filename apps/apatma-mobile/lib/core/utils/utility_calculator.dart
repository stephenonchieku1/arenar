class UtilityCalculator {
  /// Calculates consumption based on previous and current meter readings.
  /// Returns 0.0 if readings are invalid or negative.
  static double calculateConsumption(double? previous, double? current) {
    if (previous == null || current == null) return 0.0;
    final diff = current - previous;
    return diff > 0 ? diff : 0.0;
  }

  /// Calculates total bill amount based on consumption and rate per unit.
  static double calculateAmount(double consumption, double rate) {
    if (consumption < 0 || rate < 0) return 0.0;
    return consumption * rate;
  }
}
