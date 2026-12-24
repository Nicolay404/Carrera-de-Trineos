import 'dart:io';

import 'package:flutter/services.dart';

/// Sirve el juego empaquetado al WebView desde el propio teléfono.
///
/// Un WebView no deja cargar modelos 3D con `file://`. Este servidor solo
/// escucha en 127.0.0.1, así que nadie de la red lo alcanza y sigue
/// funcionando en modo avión.
class GameServer {
  GameServer._(this._server);

  final HttpServer _server;

  static final _name = RegExp(r'^[a-z0-9_]+\.(html|js|json|glb|png)$');
  static const _types = {
    'html': 'text/html; charset=utf-8',
    'js': 'text/javascript; charset=utf-8',
    'json': 'application/json',
    'glb': 'model/gltf-binary',
    'png': 'image/png',
  };

  static Future<GameServer> start() async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen(_serve);
    return GameServer._(server);
  }

  Uri raceUrl({required String driverId, required String trackId}) => Uri(
    scheme: 'http',
    host: '127.0.0.1',
    port: _server.port,
    path: 'index.html',
    queryParameters: {'driver': driverId, 'track': trackId},
  );

  static Future<void> _serve(HttpRequest req) async {
    final res = req.response;
    final file = req.uri.pathSegments.lastOrNull ?? '';
    try {
      if (!_name.hasMatch(file)) throw const FormatException();
      final data = await rootBundle.load('assets/game/$file');
      res.headers.set(HttpHeaders.contentTypeHeader, _types[file.split('.').last]!);
      res.headers.set(HttpHeaders.cacheControlHeader, 'no-cache');
      res.add(data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes));
    } on Object {
      res.statusCode = HttpStatus.notFound;
    }
    // El WebView puede cerrar antes de tiempo al salir de la carrera.
    await res.close().catchError((_) {});
  }

  Future<void> stop() => _server.close(force: true);
}
