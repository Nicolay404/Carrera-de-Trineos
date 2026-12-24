import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../domain/models.dart';
import 'theme.dart';

/// Miniatura del circuito, dibujada con los mismos puntos que usa el juego.
class TrackShape extends StatelessWidget {
  const TrackShape(this.track, {super.key, required this.color, this.stroke = 5});

  final Track track;
  final Color color;
  final double stroke;

  @override
  Widget build(BuildContext context) => CustomPaint(painter: _Painter(track.points, color, stroke));
}

class _Painter extends CustomPainter {
  _Painter(this.points, this.color, this.stroke);

  final List<(double, double)> points;
  final Color color;
  final double stroke;

  @override
  void paint(Canvas canvas, Size size) {
    final xs = points.map((p) => p.$1), ys = points.map((p) => p.$2);
    final x0 = xs.reduce(min), x1 = xs.reduce(max), y0 = ys.reduce(min), y1 = ys.reduce(max);
    final k = min((size.width - stroke * 2) / (x1 - x0), (size.height - stroke * 2) / (y1 - y0)) * 0.94;
    // Mismo sentido que el minimapa de la carrera.
    Offset at(int i) {
      final p = points[i % points.length];
      return Offset(size.width / 2 - (p.$1 - (x0 + x1) / 2) * k, size.height / 2 - (p.$2 - (y0 + y1) / 2) * k);
    }

    final n = points.length;
    final path = Path()..moveTo(at(0).dx, at(0).dy);
    for (var i = 0; i < n; i++) {
      final a = at(i + n - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      final c1 = b + (c - a) / 6, c2 = c - (d - b) / 6;
      path.cubicTo(c1.dx, c1.dy, c2.dx, c2.dy, c.dx, c.dy);
    }
    canvas.drawPath(
      path..close(),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = stroke
        ..strokeJoin = StrokeJoin.round
        ..color = color,
    );
    canvas.drawCircle(at(0), stroke * 1.1, Paint()..color = Tint.red);
  }

  @override
  bool shouldRepaint(_Painter old) => old.color != color || old.points != points;
}
