import 'package:material_ui/material_ui.dart';

import '../domain/models.dart';
import '../domain/ranking.dart';
import 'app_controller.dart';
import 'home_screen.dart';
import 'theme.dart';

/// Lee siempre de SQLite. Sincronizar solo cambia lo que hay en SQLite.
class LeaderboardScreen extends StatefulWidget {
  const LeaderboardScreen({super.key, required this.app});

  final AppController app;

  @override
  State<LeaderboardScreen> createState() => _LeaderboardScreenState();
}

class _LeaderboardScreenState extends State<LeaderboardScreen> {
  late Track _track = widget.app.track;
  List<Standing>? _rows;
  List<Lap> _laps = const [];

  @override
  void initState() {
    super.initState();
    widget.app.addListener(_load);
    _load();
  }

  @override
  void dispose() {
    widget.app.removeListener(_load);
    super.dispose();
  }

  Future<void> _load() async {
    final track = _track;
    final rows = await widget.app.service.leaderboard(track.id);
    final laps = await widget.app.service.recent();
    if (!mounted || track != _track) return;
    setState(() {
      _rows = rows;
      _laps = laps;
    });
  }

  Future<void> _sync() async {
    final message = await widget.app.sync();
    if (mounted) showMessage(context, message);
  }

  @override
  Widget build(BuildContext context) {
    final rows = _rows;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Leaderboard', style: TextStyle(fontWeight: FontWeight.w900)),
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: SyncButton(app: widget.app, onPressed: _sync),
        ),
      ),
      body: ListView(
        children: [
          SizedBox(
            height: 56,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              children: [
                for (final t in widget.app.catalog.tracks)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: ChoiceChip(
                      label: Text(t.name),
                      selected: t == _track,
                      showCheckmark: false,
                      selectedColor: Tint.dark,
                      labelStyle: TextStyle(fontWeight: FontWeight.w700, color: t == _track ? Colors.white : Tint.dark),
                      onSelected: (_) {
                        _track = t;
                        _load();
                      },
                    ),
                  ),
              ],
            ),
          ),
          if (rows != null && rows.isEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Text(
                'Nadie ha corrido aquí. Completa una vuelta o sincroniza para ver la de los demás.',
                style: TextStyle(fontSize: 16),
              ),
            ),
          for (final s in rows ?? const <Standing>[]) _StandingRow(s, widget.app.driverById(s.best.driverId)),
          if (_laps.isNotEmpty) ...[
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 24, 16, 4),
              child: Text('Vueltas en este teléfono', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            ),
            for (final lap in _laps) _LapRow(lap, widget.app),
          ],
          const SizedBox(height: 16),
        ],
      ),
    );
  }
}

const _digits = [FontFeature.tabularFigures()];

class _StandingRow extends StatelessWidget {
  const _StandingRow(this.standing, this.driver);

  final Standing standing;
  final Driver driver;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.symmetric(horizontal: 16),
    padding: const EdgeInsets.symmetric(vertical: 10),
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: Tint.line)),
    ),
    child: Row(
      children: [
        SizedBox(
          width: 34,
          child: Text(
            '${standing.position}',
            style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900, fontFeatures: _digits),
          ),
        ),
        Container(
          width: 48,
          height: 48,
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(color: Color(driver.color), borderRadius: BorderRadius.circular(12)),
          child: Image.asset(
            'assets/game/retrato_${driver.id}.png',
            fit: BoxFit.cover,
            alignment: Alignment.topCenter,
            cacheWidth: 160,
            errorBuilder: (_, _, _) => const SizedBox(),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(driver.name, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
              if (standing.best.pending)
                const Text(
                  'Sin sincronizar',
                  style: TextStyle(color: Tint.red, fontWeight: FontWeight.w600),
                ),
            ],
          ),
        ),
        Column(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Text(
              formatLap(standing.best.lapMs),
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, fontFeatures: _digits),
            ),
            Text(
              '${standing.points} pts',
              style: const TextStyle(color: Tint.muted, fontFeatures: _digits),
            ),
          ],
        ),
      ],
    ),
  );
}

class _LapRow extends StatelessWidget {
  const _LapRow(this.lap, this.app);

  final Lap lap;
  final AppController app;

  @override
  Widget build(BuildContext context) {
    // Se muestra el valor real de la columna sync_status.
    final color = switch (lap.status) {
      SyncStatus.pending => const Color(0xFF8A5A00),
      SyncStatus.synced => Tint.green,
      SyncStatus.rejected => Tint.red,
    };
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 7),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${formatLap(lap.lapMs)}  ${app.driverById(lap.driverId).name}, '
                  '${app.trackById(lap.trackId)?.name ?? lap.trackId}',
                  style: const TextStyle(fontSize: 15, fontFeatures: _digits),
                ),
                Text(
                  lap.error ?? 'id ${lap.id.substring(0, 8)}',
                  style: const TextStyle(fontSize: 13, color: Tint.muted),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Text(
            lap.status.name,
            style: TextStyle(fontWeight: FontWeight.w800, color: color),
          ),
        ],
      ),
    );
  }
}
