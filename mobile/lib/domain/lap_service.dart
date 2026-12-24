import 'package:uuid/uuid.dart';

import 'models.dart';
import 'ranking.dart';

/// Lo que el dominio necesita guardar en el teléfono. Lo cumple SQLite.
abstract interface class LapStore {
  Future<void> insert(Lap lap);
  Future<List<Lap>> pending(int limit);
  Future<List<Lap>> recent(int limit);
  Future<int> pendingCount();
  Future<void> applyResults(List<LapResult> results);
  Future<List<BestLap>> bestLaps(String trackId);
  Future<String?> cursor(String trackId);

  /// Guarda filas y cursor en la misma transacción.
  Future<void> saveRemote(String trackId, RemoteChanges changes);
}

/// Lo que el dominio necesita del servidor. Lo cumple el cliente HTTP.
abstract interface class RaceApi {
  Future<List<LapResult>> sendBatch(List<Lap> laps);
  Future<RemoteChanges> leaderboard(String trackId, {String? updatedAfter});
}

class LapResult {
  const LapResult(this.id, this.outcome, [this.message]);

  final String id;

  /// `created`, `duplicate` o `rejected`.
  final String outcome;
  final String? message;
}

class RemoteChanges {
  const RemoteChanges(this.cursor, this.laps);

  final String cursor;
  final List<BestLap> laps;
}

/// El servidor no respondió. Las vueltas siguen guardadas y pendientes.
class OfflineException implements Exception {
  const OfflineException(this.message);

  final String message;

  @override
  String toString() => message;
}

class LapService {
  LapService(this._store, this._api, {String Function()? newId, DateTime Function()? now})
    : _newId = newId ?? const Uuid().v4,
      _now = now ?? DateTime.now;

  static const batchSize = 200;

  final LapStore _store;
  final RaceApi _api;
  final String Function() _newId;
  final DateTime Function() _now;

  /// Guarda la vuelta en el teléfono. No toca la red: por eso funciona igual en
  /// modo avión. Tampoco juzga el tiempo; esa regla vive en el backend, donde
  /// nadie puede saltársela modificando la app.
  Future<Lap> record({required String driverId, required String trackId, required int lapMs}) async {
    final lap = Lap(id: _newId(), driverId: driverId, trackId: trackId, lapMs: lapMs, recordedAt: _now().toUtc());
    await _store.insert(lap);
    return lap;
  }

  /// Sale siempre de SQLite; la red nunca hace esperar a esta pantalla.
  Future<List<Standing>> leaderboard(String trackId) async => buildStandings(await _store.bestLaps(trackId));

  Future<int> pendingCount() => _store.pendingCount();
  Future<List<Lap>> recent([int limit = 30]) => _store.recent(limit);

  /// Primero sube, luego baja: así la tabla descargada ya incluye lo propio.
  Future<SyncReport> sync(Iterable<String> trackIds) async {
    var created = 0, duplicate = 0, downloaded = 0;
    final rejected = <String>[];
    while (true) {
      final batch = await _store.pending(batchSize);
      if (batch.isEmpty) break;
      final sent = {for (final lap in batch) lap.id};
      final results = [
        for (final r in await _api.sendBatch(batch))
          if (sent.contains(r.id)) r,
      ];
      // Si la red se corta antes de esta línea, todo sigue `pending` y se
      // reenvía con el mismo UUID: el servidor contestará `duplicate`.
      await _store.applyResults(results);
      for (final r in results) {
        switch (r.outcome) {
          case 'created':
            created++;
          case 'duplicate':
            duplicate++;
          default:
            rejected.add(r.message ?? 'Vuelta rechazada');
        }
      }
      // Una respuesta incompleta no debe dejarnos dando vueltas para siempre.
      if (results.length < batch.length) break;
    }
    for (final id in trackIds) {
      final changes = await _api.leaderboard(id, updatedAfter: await _store.cursor(id));
      await _store.saveRemote(id, changes);
      downloaded += changes.laps.length;
    }
    return SyncReport(created: created, duplicate: duplicate, rejected: rejected, downloaded: downloaded);
  }

  /// Demo de idempotencia: vuelve a mandar vueltas ya sincronizadas.
  Future<SyncReport> resendSynced() async {
    final laps = [
      for (final lap in await _store.recent(batchSize))
        if (lap.status == SyncStatus.synced) lap,
    ];
    if (laps.isEmpty) return const SyncReport();
    final results = await _api.sendBatch(laps);
    return SyncReport(
      created: results.where((r) => r.outcome == 'created').length,
      duplicate: results.where((r) => r.outcome == 'duplicate').length,
      rejected: [
        for (final r in results)
          if (r.outcome == 'rejected') r.message ?? '',
      ],
    );
  }
}
