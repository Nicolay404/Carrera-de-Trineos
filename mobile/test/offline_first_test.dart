import 'package:carreras_trineos/data/sqlite_lap_store.dart';
import 'package:carreras_trineos/domain/lap_service.dart';
import 'package:carreras_trineos/domain/models.dart';
import 'package:carreras_trineos/domain/ranking.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

/// Backend de mentira con las mismas respuestas que el real.
class FakeApi implements RaceApi {
  bool online = false;

  /// Guarda el lote, pero la respuesta nunca llega al teléfono.
  bool loseResponse = false;
  final saved = <String, Lap>{};
  final cursors = <String?>[];

  @override
  Future<List<LapResult>> sendBatch(List<Lap> laps) async {
    if (!online) throw const OfflineException('sin red');
    final results = <LapResult>[];
    for (final lap in laps) {
      if (lap.lapMs < 40000) {
        results.add(LapResult(lap.id, 'rejected', 'muy rápida'));
      } else if (saved.containsKey(lap.id)) {
        results.add(LapResult(lap.id, 'duplicate'));
      } else {
        saved[lap.id] = lap;
        results.add(LapResult(lap.id, 'created'));
      }
    }
    if (loseResponse) throw const OfflineException('se cortó');
    return results;
  }

  @override
  Future<RemoteChanges> leaderboard(String trackId, {String? updatedAfter}) async {
    if (!online) throw const OfflineException('sin red');
    cursors.add(updatedAfter);
    return RemoteChanges('cursor-${cursors.length}', [
      BestLap(driverId: 'zorra', lapMs: 50000, achievedAt: DateTime.utc(2026)),
    ]);
  }
}

void main() {
  sqfliteFfiInit();
  late FakeApi api;
  late SqliteLapStore store;
  late LapService service;

  setUp(() async {
    api = FakeApi();
    store = await SqliteLapStore.open(factory: createDatabaseFactoryFfi(noIsolate: true), path: inMemoryDatabasePath);
    service = LapService(store, api);
  });

  Future<Lap> lap(int ms, [String driver = 'mapache']) =>
      service.record(driverId: driver, trackId: 'villa-nevada', lapMs: ms);

  test('en modo avión la vuelta queda pending y ya aparece en la tabla', () async {
    await lap(55000);
    await lap(53000);
    await expectLater(service.sync(['villa-nevada']), throwsA(isA<OfflineException>()));
    expect(await service.pendingCount(), 2);
    final table = await service.leaderboard('villa-nevada');
    expect(table.single.best.lapMs, 53000);
    expect(table.single.best.pending, isTrue);
  });

  test('al reconectar se marcan synced y se mezcla la tabla remota', () async {
    await lap(53000);
    api.online = true;
    final report = await service.sync(['villa-nevada']);
    expect(report.created, 1);
    expect(await service.pendingCount(), 0);
    final table = await service.leaderboard('villa-nevada');
    expect([for (final s in table) (s.best.driverId, s.points)], [('zorra', 25), ('mapache', 18)]);
  });

  test('si se pierde la respuesta, el reintento no duplica', () async {
    await lap(53000);
    api
      ..online = true
      ..loseResponse = true;
    await expectLater(service.sync(['villa-nevada']), throwsA(isA<OfflineException>()));
    expect(await service.pendingCount(), 1);
    api.loseResponse = false;
    expect((await service.sync(['villa-nevada'])).duplicate, 1);
    expect(api.saved, hasLength(1));
    expect(await service.pendingCount(), 0);
  });

  test('la vuelta imposible se rechaza, no se reintenta y sale de la tabla', () async {
    await lap(12000);
    api.online = true;
    expect((await service.sync(['villa-nevada'])).rejected, ['muy rápida']);
    expect(await service.pendingCount(), 0);
    expect((await service.recent()).single.status, SyncStatus.rejected);
    expect((await service.leaderboard('villa-nevada')).map((s) => s.best.driverId), ['zorra']);
  });

  test('la segunda descarga usa el cursor guardado', () async {
    api.online = true;
    await service.sync(['villa-nevada']);
    await service.sync(['villa-nevada']);
    expect(api.cursors, [null, 'cursor-1']);
  });

  test('reenviar vueltas sincronizadas solo produce duplicados', () async {
    await lap(53000);
    api.online = true;
    await service.sync(['villa-nevada']);
    final report = await service.resendSynced();
    expect((report.created, report.duplicate), (0, 1));
  });

  test('puntos F1: el undécimo no suma', () {
    final table = buildStandings([
      for (var i = 0; i < 11; i++) BestLap(driverId: 'p$i', lapMs: 50000 + i, achievedAt: DateTime.utc(2026)),
    ]);
    expect([for (final s in table) s.points], [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0]);
    expect(formatLap(61005), '1:01.005');
  });
}
