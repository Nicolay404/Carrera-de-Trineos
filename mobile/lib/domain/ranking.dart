import 'models.dart';

const _points = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

/// Une las mejores vueltas locales y remotas en una sola tabla.
///
/// Se recalcula en el teléfono, en vez de guardar la posición que mandó el
/// servidor, por dos razones: sin conexión una vuelta nueva debe mover la tabla
/// al momento, y la descarga es incremental (si alguien sube al primer lugar,
/// el servidor no reenvía a los demás aunque hayan bajado).
/// El backend sigue siendo la autoridad: al sincronizar, sus datos ganan.
List<Standing> buildStandings(Iterable<BestLap> laps) {
  final best = <String, BestLap>{};
  for (final lap in laps) {
    final current = best[lap.driverId];
    if (current == null || _compare(lap, current) < 0) best[lap.driverId] = lap;
  }
  final sorted = best.values.toList()..sort(_compare);
  return [
    for (final (i, lap) in sorted.indexed)
      Standing(position: i + 1, points: i < _points.length ? _points[i] : 0, best: lap),
  ];
}

/// En empate de tiempo, primero quien lo consiguió antes. Con todo igual se
/// prefiere la copia ya sincronizada.
int _compare(BestLap a, BestLap b) {
  final byTime = a.lapMs.compareTo(b.lapMs);
  if (byTime != 0) return byTime;
  if (a.pending != b.pending) return a.pending ? 1 : -1;
  final byDate = a.achievedAt.compareTo(b.achievedAt);
  return byDate != 0 ? byDate : a.driverId.compareTo(b.driverId);
}

String formatLap(int ms) {
  final m = ms ~/ 60000, s = (ms ~/ 1000) % 60;
  return '$m:${'$s'.padLeft(2, '0')}.${'${ms % 1000}'.padLeft(3, '0')}';
}
