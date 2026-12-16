import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../repositories/apatma_repository.dart';

final apatmaRepositoryProvider = ChangeNotifierProvider<ApatmaRepository>((ref) {
  return ApatmaRepository();
});
