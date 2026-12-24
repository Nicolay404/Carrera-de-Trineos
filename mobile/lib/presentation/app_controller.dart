import 'package:flutter/foundation.dart';

import '../data/http_race_api.dart';
import '../data/sqlite_lap_store.dart';
import '../domain/lap_service.dart';
import '../domain/models.dart';

/// Estado que comparten las pantallas. Coordina; las reglas están en domain.
class AppController extends ChangeNotifier {
  AppController({required this.catalog, required this.service, required this.store, required this.api})
    : driver = catalog.drivers.first,
      track = catalog.tracks.first;

  static const serverKey = 'server_url';

  /// 10.0.2.2 es la PC vista desde el emulador de Android.
  static const defaultServer = 'http://10.0.2.2:8080';

  final Catalog catalog;
  final LapService service;
  final SqliteLapStore store;
  final HttpRaceApi api;

  Driver driver;
  Track track;
  int pending = 0;
  bool syncing = false;

  void selectDriver(Driver d) {
    driver = d;
    notifyListeners();
  }

  void selectTrack(Track t) {
    track = t;
    notifyListeners();
  }

  Driver driverById(String id) => catalog.drivers.firstWhere(
    (d) => d.id == id,
    orElse: () => Driver(id: id, name: id, species: '', number: '', color: 0xFF5B7288, accent: 0xFFD3E0EA),
  );
  Track? trackById(String id) => catalog.tracks.where((t) => t.id == id).firstOrNull;

  Future<void> refresh() async {
    pending = await service.pendingCount();
    notifyListeners();
  }

  Future<Lap> recordLap(int lapMs, {String? driverId, String? trackId}) async {
    final lap = await service.record(driverId: driverId ?? driver.id, trackId: trackId ?? track.id, lapMs: lapMs);
    await refresh();
    return lap;
  }

  /// Devuelve el mensaje para mostrar. Nunca lanza por falta de red.
  Future<String> sync() => _busy(() async {
    final r = await service.sync(catalog.tracks.map((t) => t.id));
    return [
      if (r.sent == 0) 'No había vueltas pendientes.',
      if (r.created > 0) _count(r.created, 'vuelta nueva guardada', 'vueltas nuevas guardadas'),
      if (r.duplicate > 0) _count(r.duplicate, 'ya estaba en el servidor', 'ya estaban en el servidor'),
      if (r.rejected.isNotEmpty) '${_count(r.rejected.length, 'rechazada', 'rechazadas')}: ${r.rejected.first}',
      'Tabla actualizada.',
    ].join('\n');
  });

  Future<String> resend() => _busy(() async {
    final r = await service.resendSynced();
    if (r.sent == 0) return 'Todavía no hay vueltas sincronizadas para reenviar.';
    return 'Reenviadas ${r.sent}: ${r.created} creadas, ${r.duplicate} duplicadas. '
        '${r.created == 0 ? 'El servidor no guardó nada dos veces.' : ''}';
  });

  static String _count(int n, String one, String many) => '$n ${n == 1 ? one : many}';

  Future<String> _busy(Future<String> Function() work) async {
    if (syncing) return 'Ya se está sincronizando.';
    syncing = true;
    notifyListeners();
    try {
      return await work();
    } on OfflineException catch (e) {
      return e.message;
    } finally {
      syncing = false;
      await refresh();
    }
  }

  /// Sin cifrar solo se admite la red local, que es donde corre la demo.
  static bool _isLocal(String host) =>
      host == 'localhost' ||
      RegExp(r'^(127|10)(\.\d{1,3}){3}$|^192\.168(\.\d{1,3}){2}$|^172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2}$')
          .hasMatch(host);

  static Uri? parseServer(String text) {
    final uri = Uri.tryParse(text.trim());
    if (uri == null || !{'http', 'https'}.contains(uri.scheme) || uri.host.isEmpty) return null;
    if (uri.scheme == 'http' && !_isLocal(uri.host)) return null;
    return Uri(scheme: uri.scheme, host: uri.host, port: uri.hasPort ? uri.port : null);
  }

  Future<void> setServer(Uri uri) async {
    if (uri == api.baseUrl) return;
    api.baseUrl = uri;
    await store.saveSetting(serverKey, '$uri');
    await store.forgetRemote();
    notifyListeners();
  }
}
