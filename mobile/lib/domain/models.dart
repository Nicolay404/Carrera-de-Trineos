/// Tipos del dominio. Sin Flutter, SQLite ni HTTP: se prueban solos.
library;

enum SyncStatus { pending, synced, rejected }

class Lap {
  const Lap({
    required this.id,
    required this.driverId,
    required this.trackId,
    required this.lapMs,
    required this.recordedAt,
    this.status = SyncStatus.pending,
    this.error,
  });

  /// UUID creado en el teléfono. Nace aquí, y no en el servidor, para que un
  /// reenvío después de un corte de red sea la misma vuelta y no una copia.
  final String id;
  final String driverId;
  final String trackId;
  final int lapMs;
  final DateTime recordedAt;
  final SyncStatus status;
  final String? error;
}

class Driver {
  const Driver({
    required this.id,
    required this.name,
    required this.species,
    required this.number,
    required this.color,
    required this.accent,
  });

  final String id, name, species, number;
  final int color, accent;
}

class Track {
  const Track({
    required this.id,
    required this.name,
    required this.description,
    required this.level,
    required this.length,
    required this.points,
  });

  final String id, name, description;
  final int level, length;

  /// Puntos de control (x, z) del trazado; dibujan la miniatura.
  final List<(double, double)> points;
}

class Catalog {
  const Catalog(this.drivers, this.tracks);

  final List<Driver> drivers;
  final List<Track> tracks;

  static int _color(String hex) => 0xFF000000 | int.parse(hex.substring(1), radix: 16);

  factory Catalog.fromJson(Map<String, dynamic> json) => Catalog(
    [
      for (final d in json['drivers'] as List)
        Driver(
          id: d['id'] as String,
          name: d['name'] as String,
          species: d['species'] as String,
          number: d['number'] as String,
          color: _color(d['color'] as String),
          accent: _color(d['accent'] as String),
        ),
    ],
    [
      for (final t in json['tracks'] as List)
        Track(
          id: t['id'] as String,
          name: t['name'] as String,
          description: t['description'] as String,
          level: t['level'] as int,
          length: t['length'] as int,
          points: [for (final p in t['points'] as List) ((p[0] as num).toDouble(), (p[1] as num).toDouble())],
        ),
    ],
  );
}

/// Mejor vuelta de un piloto, venga del teléfono o del servidor.
class BestLap {
  const BestLap({required this.driverId, required this.lapMs, required this.achievedAt, this.pending = false});

  final String driverId;
  final int lapMs;
  final DateTime achievedAt;
  final bool pending;
}

class Standing {
  const Standing({required this.position, required this.points, required this.best});

  final int position, points;
  final BestLap best;
}

class SyncReport {
  const SyncReport({this.created = 0, this.duplicate = 0, this.rejected = const [], this.downloaded = 0});

  final int created, duplicate, downloaded;
  final List<String> rejected;

  int get sent => created + duplicate + rejected.length;
}
