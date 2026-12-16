class UserProfile {
  final String id;
  final String fullName;
  final String email;
  final String phone;
  final String role;
  final String organizationName;
  final String businessNumber;
  final String kraPin;
  final String defaultCurrency;
  final int defaultDueDay;
  final double defaultWaterRate;

  const UserProfile({
    this.id = 'usr_001',
    this.fullName = 'Stephen Onchieku',
    this.email = 'manager@arenar.com',
    this.phone = '+254 712 345 678',
    this.role = 'Lead Property Manager',
    this.organizationName = 'Sunset Heights Mgmt • Arenar Org',
    this.businessNumber = 'CPR/2023/98124',
    this.kraPin = 'P051239847K',
    this.defaultCurrency = 'KES',
    this.defaultDueDay = 5,
    this.defaultWaterRate = 200.0,
  });

  UserProfile copyWith({
    String? id,
    String? fullName,
    String? email,
    String? phone,
    String? role,
    String? organizationName,
    String? businessNumber,
    String? kraPin,
    String? defaultCurrency,
    int? defaultDueDay,
    double? defaultWaterRate,
  }) {
    return UserProfile(
      id: id ?? this.id,
      fullName: fullName ?? this.fullName,
      email: email ?? this.email,
      phone: phone ?? this.phone,
      role: role ?? this.role,
      organizationName: organizationName ?? this.organizationName,
      businessNumber: businessNumber ?? this.businessNumber,
      kraPin: kraPin ?? this.kraPin,
      defaultCurrency: defaultCurrency ?? this.defaultCurrency,
      defaultDueDay: defaultDueDay ?? this.defaultDueDay,
      defaultWaterRate: defaultWaterRate ?? this.defaultWaterRate,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'full_name': fullName,
        'email': email,
        'phone': phone,
        'role': role,
        'organization_name': organizationName,
        'business_number': businessNumber,
        'kra_pin': kraPin,
        'default_currency': defaultCurrency,
        'default_due_day': defaultDueDay,
        'default_water_rate': defaultWaterRate,
      };

  factory UserProfile.fromJson(Map<String, dynamic> json) => UserProfile(
        id: (json['id'] as String?) ?? 'usr_001',
        fullName: (json['full_name'] as String?) ?? 'Stephen Onchieku',
        email: (json['email'] as String?) ?? 'manager@arenar.com',
        phone: (json['phone'] as String?) ?? '+254 712 345 678',
        role: (json['role'] as String?) ?? 'Lead Property Manager',
        organizationName: (json['organization_name'] as String?) ?? 'Sunset Heights Mgmt • Arenar Org',
        businessNumber: (json['business_number'] as String?) ?? 'CPR/2023/98124',
        kraPin: (json['kra_pin'] as String?) ?? 'P051239847K',
        defaultCurrency: (json['default_currency'] as String?) ?? 'KES',
        defaultDueDay: (json['default_due_day'] as int?) ?? 5,
        defaultWaterRate: ((json['default_water_rate'] as num?) ?? 200.0).toDouble(),
      );
}
