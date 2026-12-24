import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../domain/lap_service.dart';
import '../domain/models.dart';

/// Traduce entre el dominio y el JSON del backend.
class HttpRaceApi implements RaceApi {
  HttpRaceApi(this.baseUrl, {http.Client? client}) : _client = client ?? http.Client();

  Uri baseUrl;
  final http.Client _client;

  static const _timeout = Duration(seconds: 8);

  Uri _url(String path, [Map<String, String>? query]) => baseUrl.replace(path: path, queryParameters: query);

  Future<Map<String, dynamic>> _send(Future<http.Response> Function() call) async {
    final http.Response res;
    try {
      res = await call().timeout(_timeout);
    } on SocketException {
      throw const OfflineException('Sin conexión con el servidor. Tus vueltas siguen guardadas.');
    } on http.ClientException {
      throw const OfflineException('Sin conexión con el servidor. Tus vueltas siguen guardadas.');
    } on TimeoutException {
      throw const OfflineException('El servidor tardó demasiado. Tus vueltas siguen guardadas.');
    }
    if (res.statusCode != 200) {
      throw OfflineException('El servidor respondió con error ${res.statusCode}. Tus vueltas siguen guardadas.');
    }
    try {
      return jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
    } on Object {
      throw const OfflineException('Esa dirección no es el servidor de Carreras de Trineos.');
    }
  }

  @override
  Future<List<LapResult>> sendBatch(List<Lap> laps) async {
    final body = jsonEncode({
      'laps': [
        for (final lap in laps)
          {
            'id': lap.id,
            'driver_id': lap.driverId,
            'track_id': lap.trackId,
            'lap_ms': lap.lapMs,
            'recorded_at': lap.recordedAt.toUtc().toIso8601String(),
          },
      ],
    });
    final json = await _send(
      () => _client.post(_url('/sync/batch'), headers: {'content-type': 'application/json'}, body: body),
    );
    return [
      for (final r in json['results'] as List)
        LapResult(r['id'] as String, r['status'] as String, r['error']?['message'] as String?),
    ];
  }

  @override
  Future<RemoteChanges> leaderboard(String trackId, {String? updatedAfter}) async {
    final json = await _send(
      () => _client.get(_url('/leaderboard', {'track_id': trackId, 'updated_after': ?updatedAfter})),
    );
    return RemoteChanges(json['next_cursor'] as String, [
      for (final e in json['entries'] as List)
        BestLap(
          driverId: e['driver_id'] as String,
          lapMs: e['best_lap_ms'] as int,
          achievedAt: DateTime.parse(e['updated_at'] as String),
        ),
    ]);
  }
}
