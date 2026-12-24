import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';

import '../domain/lap_service.dart';
import '../domain/models.dart';

/// Único archivo de la app que sabe SQL.
class SqliteLapStore implements LapStore {
  SqliteLapStore(this._db);

  final Database _db;

  static Future<SqliteLapStore> open({DatabaseFactory? factory, String? path}) async {
    final f = factory ?? databaseFactory;
    final db = await f.openDatabase(
      path ?? p.join(await f.getDatabasesPath(), 'trineos.db'),
      options: OpenDatabaseOptions(version: 1, onCreate: _create),
    );
    return SqliteLapStore(db);
  }

  static Future<void> _create(Database db, int _) async {
    await db.execute('''
      CREATE TABLE laps (
        id TEXT PRIMARY KEY,
        driver_id TEXT NOT NULL,
        track_id TEXT NOT NULL,
        lap_ms INTEGER NOT NULL,
        recorded_at TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'pending'
          CHECK (sync_status IN ('pending', 'synced', 'rejected')),
        error TEXT
      )''');
    await db.execute('CREATE INDEX laps_status ON laps (sync_status, recorded_at)');
    await db.execute('CREATE INDEX laps_track ON laps (track_id, driver_id, lap_ms)');
    // Copia local de lo que tiene el servidor: una mejor vuelta por piloto.
    await db.execute('''
      CREATE TABLE remote_best (
        track_id TEXT NOT NULL,
        driver_id TEXT NOT NULL,
        lap_ms INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (track_id, driver_id)
      )''');
    await db.execute('CREATE TABLE cursors (track_id TEXT PRIMARY KEY, value TEXT NOT NULL)');
    await db.execute('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  }

  @override
  Future<void> insert(Lap lap) => _db.insert('laps', {
    'id': lap.id,
    'driver_id': lap.driverId,
    'track_id': lap.trackId,
    'lap_ms': lap.lapMs,
    'recorded_at': lap.recordedAt.toIso8601String(),
    'sync_status': lap.status.name,
  });

  static Lap _lap(Map<String, Object?> r) => Lap(
    id: r['id']! as String,
    driverId: r['driver_id']! as String,
    trackId: r['track_id']! as String,
    lapMs: r['lap_ms']! as int,
    recordedAt: DateTime.parse(r['recorded_at']! as String),
    status: SyncStatus.values.byName(r['sync_status']! as String),
    error: r['error'] as String?,
  );

  @override
  Future<List<Lap>> pending(int limit) async => [
    for (final r in await _db.query('laps', where: "sync_status = 'pending'", orderBy: 'recorded_at', limit: limit))
      _lap(r),
  ];

  @override
  Future<List<Lap>> recent(int limit) async => [
    for (final r in await _db.query('laps', orderBy: 'recorded_at DESC', limit: limit)) _lap(r),
  ];

  @override
  Future<int> pendingCount() async =>
      Sqflite.firstIntValue(await _db.rawQuery("SELECT COUNT(*) FROM laps WHERE sync_status = 'pending'")) ?? 0;

  @override
  Future<void> applyResults(List<LapResult> results) => _db.transaction((tx) async {
    for (final r in results) {
      // `duplicate` también es éxito: el servidor ya la tenía.
      final status = r.outcome == 'rejected' ? 'rejected' : 'synced';
      await tx.update('laps', {'sync_status': status, 'error': r.message}, where: 'id = ?', whereArgs: [r.id]);
    }
  });

  @override
  Future<List<BestLap>> bestLaps(String trackId) async {
    final local = await _db.query('laps', where: "track_id = ? AND sync_status <> 'rejected'", whereArgs: [trackId]);
    final remote = await _db.query('remote_best', where: 'track_id = ?', whereArgs: [trackId]);
    return [
      for (final r in local)
        BestLap(
          driverId: r['driver_id']! as String,
          lapMs: r['lap_ms']! as int,
          achievedAt: DateTime.parse(r['recorded_at']! as String),
          pending: r['sync_status'] == 'pending',
        ),
      for (final r in remote)
        BestLap(
          driverId: r['driver_id']! as String,
          lapMs: r['lap_ms']! as int,
          achievedAt: DateTime.parse(r['updated_at']! as String),
        ),
    ];
  }

  @override
  Future<String?> cursor(String trackId) async {
    final rows = await _db.query('cursors', where: 'track_id = ?', whereArgs: [trackId]);
    return rows.isEmpty ? null : rows.first['value'] as String;
  }

  @override
  Future<void> saveRemote(String trackId, RemoteChanges changes) => _db.transaction((tx) async {
    for (final lap in changes.laps) {
      await tx.insert('remote_best', {
        'track_id': trackId,
        'driver_id': lap.driverId,
        'lap_ms': lap.lapMs,
        'updated_at': lap.achievedAt.toIso8601String(),
      }, conflictAlgorithm: ConflictAlgorithm.replace);
    }
    await tx.insert('cursors', {
      'track_id': trackId,
      'value': changes.cursor,
    }, conflictAlgorithm: ConflictAlgorithm.replace);
  });

  Future<String?> setting(String key) async {
    final rows = await _db.query('settings', where: 'key = ?', whereArgs: [key]);
    return rows.isEmpty ? null : rows.first['value'] as String;
  }

  Future<void> saveSetting(String key, String value) =>
      _db.insert('settings', {'key': key, 'value': value}, conflictAlgorithm: ConflictAlgorithm.replace);

  /// Al cambiar de servidor se olvida lo descargado del anterior.
  Future<void> forgetRemote() => _db.transaction((tx) async {
    await tx.delete('remote_best');
    await tx.delete('cursors');
  });
}
