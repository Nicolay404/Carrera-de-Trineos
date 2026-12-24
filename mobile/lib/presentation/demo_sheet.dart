import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../domain/ranking.dart';
import 'app_controller.dart';
import 'theme.dart';

/// Atajos para la exposición en clase, separados del flujo normal.
Future<void> showDemoSheet(BuildContext context, AppController app) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  backgroundColor: Tint.snow,
  builder: (sheet) => _DemoSheet(app, context),
);

class _DemoSheet extends StatefulWidget {
  const _DemoSheet(this.app, this.parent);

  final AppController app;
  final BuildContext parent;

  @override
  State<_DemoSheet> createState() => _DemoSheetState();
}

class _DemoSheetState extends State<_DemoSheet> {
  late final _url = TextEditingController(text: '${widget.app.api.baseUrl}');
  String? _error;

  @override
  void dispose() {
    _url.dispose();
    super.dispose();
  }

  Future<void> _run(Future<String> Function() work) async {
    Navigator.pop(context);
    final message = await work();
    if (widget.parent.mounted) showMessage(widget.parent, message);
  }

  Future<String> _lap(int ms) async {
    final lap = await widget.app.recordLap(ms);
    return '${formatLap(lap.lapMs)} guardada en el teléfono como pending.';
  }

  Future<void> _saveServer() async {
    final uri = AppController.parseServer(_url.text);
    if (uri == null) {
      setState(() => _error = 'Usa https://, o http:// con una IP de tu red, como http://192.168.1.20:8080');
      return;
    }
    await _run(() async {
      await widget.app.setServer(uri);
      return 'Servidor: $uri';
    });
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    child: SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(16, 20, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Herramientas de demo', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
          const SizedBox(height: 4),
          Text('Usan a ${widget.app.driver.name} en ${widget.app.track.name}.'),
          const SizedBox(height: 8),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Registrar vuelta simulada'),
            subtitle: const Text('Tiempo válido sin tener que correr'),
            onTap: () => _run(() => _lap(52000 + Random().nextInt(9000))),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Registrar vuelta imposible'),
            subtitle: const Text('12 segundos: el servidor debe rechazarla'),
            onTap: () => _run(() => _lap(12000)),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Reenviar vueltas sincronizadas'),
            subtitle: const Text('Comprueba que nada se guarda dos veces'),
            onTap: () => _run(widget.app.resend),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _url,
            keyboardType: TextInputType.url,
            autocorrect: false,
            onSubmitted: (_) => _saveServer(),
            decoration: InputDecoration(
              labelText: 'Dirección del servidor',
              errorText: _error,
              errorMaxLines: 3,
              border: const OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 10),
          OutlinedButton(onPressed: _saveServer, child: const Text('Guardar servidor')),
        ],
      ),
    ),
  );
}
