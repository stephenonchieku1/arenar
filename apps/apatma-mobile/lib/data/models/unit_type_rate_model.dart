class UnitTypeRate {
  final String id;
  final String code; // 'BEDSITTER', 'ONE_BEDROOM', etc.
  final String name; // 'Bedsitter', '1 Bedroom (1BHD)', etc.
  final double defaultRent;
  final double defaultGarbage;
  final String description;

  const UnitTypeRate({
    required this.id,
    required this.code,
    required this.name,
    required this.defaultRent,
    required this.defaultGarbage,
    this.description = '',
  });

  double get totalConstant => defaultRent + defaultGarbage;

  UnitTypeRate copyWith({
    String? id,
    String? code,
    String? name,
    double? defaultRent,
    double? defaultGarbage,
    String? description,
  }) {
    return UnitTypeRate(
      id: id ?? this.id,
      code: code ?? this.code,
      name: name ?? this.name,
      defaultRent: defaultRent ?? this.defaultRent,
      defaultGarbage: defaultGarbage ?? this.defaultGarbage,
      description: description ?? this.description,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'code': code,
        'name': name,
        'default_rent': defaultRent,
        'default_garbage': defaultGarbage,
        'description': description,
      };

  factory UnitTypeRate.fromJson(Map<String, dynamic> json) => UnitTypeRate(
        id: json['id'] as String,
        code: json['code'] as String,
        name: json['name'] as String,
        defaultRent: (json['default_rent'] as num).toDouble(),
        defaultGarbage: (json['default_garbage'] as num).toDouble(),
        description: (json['description'] as String?) ?? '',
      );
}
