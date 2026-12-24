import 'package:material_ui/material_ui.dart';

abstract final class Tint {
  static const dark = Color(0xFF16324A);
  static const muted = Color(0xFF4D667C);
  static const line = Color(0xFFD3E0EA);
  static const snow = Color(0xFFF4F9FD);
  static const red = Color(0xFFCF2A27);
  static const gold = Color(0xFFFFC23D);
  static const green = Color(0xFF1F7A43);
}

ThemeData buildTheme() {
  final base = ThemeData(
    colorScheme: ColorScheme.fromSeed(
      seedColor: Tint.dark,
      primary: Tint.red,
      onPrimary: Colors.white,
      surface: Tint.snow,
      onSurface: Tint.dark,
    ),
    scaffoldBackgroundColor: Tint.snow,
  );
  return base.copyWith(
    textTheme: base.textTheme.apply(bodyColor: Tint.dark, displayColor: Tint.dark),
    appBarTheme: const AppBarTheme(backgroundColor: Tint.snow, foregroundColor: Tint.dark, scrolledUnderElevation: 0),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(64, 56),
        textStyle: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(64, 52),
        foregroundColor: Tint.dark,
        side: const BorderSide(color: Tint.dark, width: 1.5),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
    ),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating, backgroundColor: Tint.dark),
  );
}

void showMessage(BuildContext context, String text) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(text),
        duration: const Duration(seconds: 5),
        // Por encima de los botones de abajo, para no taparlos.
        margin: const EdgeInsets.fromLTRB(16, 0, 16, 168),
      ),
    );
}
