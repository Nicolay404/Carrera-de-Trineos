import 'dart:convert';
import 'dart:io';

import 'package:carreras_trineos/data/game_server.dart';
import 'package:carreras_trineos/data/http_race_api.dart';
import 'package:carreras_trineos/data/sqlite_lap_store.dart';
import 'package:carreras_trineos/domain/lap_service.dart';
import 'package:carreras_trineos/domain/models.dart';
import 'package:carreras_trineos/main.dart';
import 'package:carreras_trineos/presentation/app_controller.dart';
import 'package:carreras_trineos/presentation/privacy_screen.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

void main() {
  testWidgets('elige piloto y circuito, y muestra lo pendiente', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.6;
    addTearDown(tester.view.reset);
    sqfliteFfiInit();
    late AppController app;
    late GameServer server;
    await tester.runAsync(() async {
      final catalog = Catalog.fromJson(
        jsonDecode(File('assets/game/catalog.json').readAsStringSync()) as Map<String, dynamic>,
      );
      final store = await SqliteLapStore.open(
        factory: createDatabaseFactoryFfi(noIsolate: true),
        path: inMemoryDatabasePath,
      );
      final api = HttpRaceApi(Uri.parse(AppController.defaultServer));
      app = AppController(catalog: catalog, service: LapService(store, api), store: store, api: api);
      server = await GameServer.start();
    });
    await tester.pumpWidget(TrineosApp(app: app, server: server));
    expect(find.text('Rocco'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('driver-reno')));
    await tester.pumpAndSettle();
    expect(find.text('Bruno'), findsOneWidget);
    await tester.tap(find.text('Lago Espejo'));
    await tester.runAsync(() => app.recordLap(51000));
    await tester.pumpAndSettle();
    expect(app.track.id, 'lago-espejo');
    expect(find.text('Sincronizar (1)'), findsOneWidget);
    await tester.tap(find.byTooltip('Política de privacidad'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text(PrivacyScreen.privacyPolicyUrl),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text(PrivacyScreen.privacyPolicyUrl), findsOneWidget);
    await tester.runAsync(server.stop);
  });

  test('la dirección del servidor se valida', () {
    expect(AppController.parseServer('192.168.1.2:8080'), isNull);
    expect('${AppController.parseServer(' http://192.168.1.2:8080/algo ')}', 'http://192.168.1.2:8080');
  });

  test('fuera de la red local el servidor exige HTTPS', () {
    for (final ok in [
      'http://10.0.2.2:8080',
      'http://127.0.0.1:8080',
      'http://172.20.0.5',
      'https://trineos.example',
    ]) {
      expect(AppController.parseServer(ok), isNotNull, reason: ok);
    }
    for (final bad in [
      'http://trineos.example',
      'http://8.8.8.8:8080',
      'http://172.32.0.1',
      'http://10.evil.example',
    ]) {
      expect(AppController.parseServer(bad), isNull, reason: bad);
    }
  });
}
