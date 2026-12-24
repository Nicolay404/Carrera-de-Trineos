import 'package:material_ui/material_ui.dart';

import '../data/game_server.dart';
import '../domain/models.dart';
import 'app_controller.dart';
import 'demo_sheet.dart';
import 'leaderboard_screen.dart';
import 'privacy_screen.dart';
import 'race_screen.dart';
import 'theme.dart';
import 'track_shape.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key, required this.app, required this.server});

  final AppController app;
  final GameServer server;

  Future<void> _race(BuildContext context) async {
    await Navigator.push(
      context,
      MaterialPageRoute<void>(
        builder: (_) => RaceScreen(app: app, server: server),
      ),
    );
  }

  Future<void> _sync(BuildContext context) async {
    final message = await app.sync();
    if (context.mounted) showMessage(context, message);
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: app,
    builder: (context, _) => Scaffold(
      appBar: AppBar(
        title: const Text('Carreras de Trineos', style: TextStyle(fontWeight: FontWeight.w900)),
        actions: [
          IconButton(
            tooltip: 'Política de privacidad',
            icon: const Icon(Icons.privacy_tip_outlined),
            onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const PrivacyScreen())),
          ),
          IconButton(
            tooltip: 'Herramientas de demo',
            icon: const Icon(Icons.tune),
            onPressed: () => showDemoSheet(context, app),
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: Column(
          children: [
            Expanded(
              child: ListView(
                padding: const EdgeInsets.only(bottom: 16),
                children: [
                  _Pilot(app.driver),
                  const SizedBox(height: 12),
                  _DriverPicker(app),
                  const _Heading('Circuito'),
                  for (final t in app.catalog.tracks)
                    _TrackTile(t, selected: t == app.track, onTap: () => app.selectTrack(t)),
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: Tint.line)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  FilledButton(onPressed: () => _race(context), child: const Text('Iniciar / Registrar vuelta')),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => Navigator.push(
                            context,
                            MaterialPageRoute<void>(builder: (_) => LeaderboardScreen(app: app)),
                          ),
                          child: const Text('Leaderboard'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: SyncButton(app: app, onPressed: () => _sync(context)),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Muestra cuántas vueltas faltan por subir.
class SyncButton extends StatelessWidget {
  const SyncButton({super.key, required this.app, required this.onPressed});

  final AppController app;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => OutlinedButton(
    onPressed: app.syncing ? null : onPressed,
    child: FittedBox(
      child: Text(
        app.syncing
            ? 'Sincronizando…'
            : app.pending == 0
            ? 'Sincronizar'
            : 'Sincronizar (${app.pending})',
      ),
    ),
  );
}

class _Heading extends StatelessWidget {
  const _Heading(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 20, 16, 8),
    child: Text(text, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
  );
}

class _Pilot extends StatelessWidget {
  const _Pilot(this.driver);

  final Driver driver;

  @override
  Widget build(BuildContext context) {
    final color = Color(driver.color);
    final on = color.computeLuminance() > 0.4 ? Tint.dark : Colors.white;
    return AnimatedContainer(
      duration: const Duration(milliseconds: 220),
      height: 214,
      margin: const EdgeInsets.symmetric(horizontal: 16),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(24)),
      child: Stack(
        children: [
          Positioned(
            left: 18,
            bottom: 14,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  driver.number,
                  style: TextStyle(fontSize: 64, height: 1, fontWeight: FontWeight.w900, color: on),
                ),
                Text(
                  driver.name,
                  style: TextStyle(fontSize: 28, height: 1.15, fontWeight: FontWeight.w900, color: on),
                ),
                Text(driver.species, style: TextStyle(fontSize: 16, color: on)),
              ],
            ),
          ),
          Positioned(
            right: 4,
            top: 6,
            bottom: 0,
            child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 220),
              child: Image.asset(
                'assets/game/retrato_${driver.id}.png',
                key: ValueKey(driver.id),
                fit: BoxFit.contain,
                semanticLabel: '${driver.name} en su trineo',
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _DriverPicker extends StatelessWidget {
  const _DriverPicker(this.app);

  final AppController app;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 12),
    child: Row(
      children: [
        for (final d in app.catalog.drivers)
          Expanded(
            child: Semantics(
              button: true,
              selected: d == app.driver,
              label: '${d.name}, ${d.species}',
              excludeSemantics: true,
              child: InkWell(
                key: ValueKey('driver-${d.id}'),
                borderRadius: BorderRadius.circular(14),
                onTap: () => app.selectDriver(d),
                child: Container(
                  height: 64,
                  margin: const EdgeInsets.all(3),
                  clipBehavior: Clip.antiAlias,
                  decoration: BoxDecoration(
                    color: Color(d.color).withValues(alpha: d == app.driver ? 1 : 0.28),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: d == app.driver ? Tint.dark : Colors.transparent, width: 3),
                  ),
                  child: Image.asset(
                    'assets/game/retrato_${d.id}.png',
                    fit: BoxFit.cover,
                    alignment: Alignment.topCenter,
                    cacheWidth: 200,
                  ),
                ),
              ),
            ),
          ),
      ],
    ),
  );
}

class _TrackTile extends StatelessWidget {
  const _TrackTile(this.track, {required this.selected, required this.onTap});

  final Track track;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
    child: Material(
      color: selected ? Tint.dark : Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: selected ? Tint.dark : Tint.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Semantics(
          selected: selected,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                SizedBox(width: 62, height: 62, child: TrackShape(track, color: selected ? Colors.white : Tint.muted)),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        track.name,
                        style: TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          color: selected ? Colors.white : Tint.dark,
                        ),
                      ),
                      Text(track.description, style: TextStyle(fontSize: 14, color: selected ? Tint.line : Tint.muted)),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  'Nivel ${track.level}',
                  style: TextStyle(fontWeight: FontWeight.w700, color: selected ? Tint.gold : Tint.muted),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
