import 'package:material_ui/material_ui.dart';

/// Resumen de `privacidad.md`. Va dentro de la app para poder leerlo sin conexión.
class PrivacyScreen extends StatelessWidget {
  const PrivacyScreen({super.key});

  static const privacyPolicyUrl = 'https://github.com/Nicolay404/Carrera-de-Trineos/blob/master/privacidad.md';

  static const _sections = [
    (
      'Qué guarda el teléfono',
      'Tus vueltas (identificador aleatorio, piloto, circuito, tiempo, fecha y estado), la última clasificación '
          'descargada, la dirección del servidor y tu última elección de piloto y circuito.',
    ),
    (
      'Qué se envía',
      'Solo al sincronizar o reenviar: el identificador de cada vuelta, el piloto, el circuito, el tiempo y la fecha. '
          'Sirve para calcular la clasificación.',
    ),
    (
      'Qué no se pide',
      'Ni nombre, ni correo, ni ubicación, ni contactos, ni el identificador del teléfono. No hay publicidad ni '
          'analítica, y los datos no se comparten con terceros.',
    ),
    (
      'Seguridad',
      'Fuera de una red local solo se permiten servidores con HTTPS. Con un servidor de la misma red, los datos '
          'viajan sin cifrar.',
    ),
    (
      'Cómo borrar los datos',
      'En el teléfono, borra los datos de la app o desinstálala. Para borrar una vuelta del servidor, sigue las '
          'indicaciones de la política completa.',
    ),
  ];

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Política de privacidad')),
    body: SafeArea(
      top: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
        children: [
          for (final (title, body) in _sections) ...[
            Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            Text(body, style: const TextStyle(fontSize: 16, height: 1.4)),
            const SizedBox(height: 18),
          ],
          const Text('Política completa', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          const SelectableText(privacyPolicyUrl, style: TextStyle(fontSize: 16, height: 1.4)),
        ],
      ),
    ),
  );
}
