import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('domain no conoce Flutter, SQLite, HTTP ni las otras capas', () {
    for (final f in Directory('lib/domain').listSync().whereType<File>()) {
      for (final line in f.readAsLinesSync().where((l) => l.startsWith('import'))) {
        for (final banned in ['flutter', 'material_ui', 'sqflite', 'http', '/data/', '/presentation/']) {
          expect(line.contains(banned), isFalse, reason: '${f.path}: $line');
        }
      }
    }
  });
}
