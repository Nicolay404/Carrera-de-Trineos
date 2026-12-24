import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'data/game_server.dart';
import 'data/http_race_api.dart';
import 'data/sqlite_lap_store.dart';
import 'domain/lap_service.dart';
import 'domain/models.dart';
import 'presentation/app_controller.dart';
import 'presentation/home_screen.dart';
import 'presentation/theme.dart';

/// Aquí, y solo aquí, se conectan las piezas concretas.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  final catalog = Catalog.fromJson(
    jsonDecode(await rootBundle.loadString('assets/game/catalog.json')) as Map<String, dynamic>,
  );
  final store = await SqliteLapStore.open();
  final saved = await store.setting(AppController.serverKey);
  final api = HttpRaceApi(Uri.parse(saved ?? AppController.defaultServer));
  final app = AppController(catalog: catalog, service: LapService(store, api), store: store, api: api);
  await app.refresh();
  runApp(TrineosApp(app: app, server: await GameServer.start()));
}

class TrineosApp extends StatelessWidget {
  const TrineosApp({super.key, required this.app, required this.server});

  final AppController app;
  final GameServer server;

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Carreras de Trineos',
    debugShowCheckedModeBanner: false,
    theme: buildTheme(),
    home: HomeScreen(app: app, server: server),
  );
}
