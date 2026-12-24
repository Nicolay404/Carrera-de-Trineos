import 'dart:async';
import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../data/game_server.dart';
import '../domain/ranking.dart';
import 'app_controller.dart';
import 'theme.dart';

/// Aloja el juego 3D y convierte cada vuelta en un registro local.
class RaceScreen extends StatefulWidget {
  const RaceScreen({super.key, required this.app, required this.server});

  final AppController app;
  final GameServer server;

  @override
  State<RaceScreen> createState() => _RaceScreenState();
}

class _RaceScreenState extends State<RaceScreen> {
  late final WebViewController _web;
  // Se fijan al entrar: la vuelta pertenece a la carrera que se inició.
  late final _driver = widget.app.driver;
  late final _track = widget.app.track;
  String? _failure;

  @override
  void initState() {
    super.initState();
    SystemChrome.setPreferredOrientations([DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    final url = widget.server.raceUrl(driverId: _driver.id, trackId: _track.id);
    _web = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Tint.dark)
      ..addJavaScriptChannel('Trineos', onMessageReceived: (m) => _onMessage(m.message))
      ..setNavigationDelegate(
        NavigationDelegate(
          // El WebView solo muestra el juego empaquetado.
          onNavigationRequest: (r) =>
              Uri.parse(r.url).authority == url.authority ? NavigationDecision.navigate : NavigationDecision.prevent,
        ),
      )
      ..loadRequest(url);
  }

  @override
  void dispose() {
    SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    super.dispose();
  }

  Future<void> _onMessage(String raw) async {
    final json = jsonDecode(raw) as Map<String, dynamic>;
    switch (json['type']) {
      case 'lap':
        final ms = json['lapMs'] as int;
        try {
          await widget.app.recordLap(ms, driverId: _driver.id, trackId: _track.id);
          _toast('${formatLap(ms)} guardada');
        } on Object {
          _toast('No se pudo guardar la vuelta');
        }
      case 'exit':
        if (mounted) Navigator.of(context).pop();
      case 'error':
        if (mounted) setState(() => _failure = json['message'] as String?);
    }
  }

  void _toast(String text) {
    if (mounted) unawaited(_web.runJavaScript('window.trineosToast?.(${jsonEncode(text)})'));
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: _failure != null,
    onPopInvokedWithResult: (didPop, _) {
      if (!didPop) unawaited(_web.runJavaScript('window.trineosPause?.()'));
    },
    child: Scaffold(
      backgroundColor: Tint.dark,
      body: WebViewWidget(controller: _web),
    ),
  );
}
