# Validación para tiendas de apps

Validación de la app móvil de **Carreras de Trineos** con [app-store-compliance](https://github.com/mjmirza/app-store-compliance), un escáner que busca causas de rechazo en App Store y Google Play.

| Dato | Valor |
|---|---|
| Fecha | 24 de diciembre de 2026 |
| Reglas | v2.6.1, commit `e35295d` |
| Carpeta analizada | `mobile/` (Flutter, solo Android) |
| Cobertura | Android y web completas. iOS no aplica: el proyecto no tiene carpeta `ios/` |
| Primera pasada | CLEAR: 0 críticos, 3 altos, 2 medios |
| Tras las correcciones | **CLEAR: 0 críticos, 1 alto (falso positivo), 2 medios** |

`CLEAR` significa que el escáner no encontró riesgos críticos en el código. No equivale a una aprobación de Google. Lo que se podía resolver en el código está corregido. Para publicar la app faltan los pasos externos de la última sección.

## Cómo repetirla

Requiere Git Bash. El escáner no instala nada ni modifica el proyecto. Desde la raíz del repositorio:

```bash
git clone https://github.com/mjmirza/app-store-compliance ../app-store-compliance
bash ../app-store-compliance/agent-os/hooks/app-store-compliance-guard.sh "$PWD/mobile"
```

## Hallazgos del escáner

Cada aviso se contrastó con el código y con la APK de release.

| Nivel | Regla | Estado | Detalle |
|---|---|---|---|
| Alto | `GOOGLE-MISSING-PRIVACY-POLICY` | **Corregido** | Se escribió [privacidad.md](privacidad.md) y se añadió una pantalla en la app, accesible desde el inicio y sin conexión |
| Alto | `ANDROID-R8-OPTIMIZATION-MISSING` | **Corregido** | R8 queda declarado en `build.gradle.kts`. Era un falso positivo: Flutter ya lo activaba por defecto y el DEX pesa lo mismo que antes (0,7 MB) |
| Alto | `WEB-LOCAL-STORAGE` | Falso positivo, sigue apareciendo | El escáner avisa ante cualquier uso de `localStorage`. `game/src/menu.js` solo guarda el último piloto y circuito elegidos, que no son datos personales |
| Medio | `FLUTTER-NO-IOS-RUNNER-FOUND` | No aplica | La app es solo para Android |
| Medio | `GOOGLE-12-TESTER-RULE` | Trámite al publicar | Una cuenta personal nueva necesita 12 probadores durante 14 días seguidos |

## Hallazgos de la revisión manual

El escáner no avisó de estos dos problemas.

| Problema | Estado | Detalle |
|---|---|---|
| La release se firmaba con la clave de depuración, que Google Play no acepta | **Corregido** | Usa una clave propia, guardada fuera del repositorio. Certificado comprobado en la APK: `CN=Carreras de Trineos` |
| La sincronización podía viajar sin cifrar a cualquier servidor | **Corregido en parte** | La app ya no permite configurar servidores `http://` fuera de la red local. La dirección por defecto sigue siendo la del servidor de la demo; falta desplegar el backend con HTTPS |

## Comprobaciones superadas

| Comprobación | Resultado |
|---|---|
| Nivel de Android | `targetSdk` 36, el mínimo exigido actualmente |
| Permisos | Solo `INTERNET`, necesario para sincronizar y para el servidor local del juego |
| Copias de seguridad | Desactivadas con `allowBackup="false"` |
| Cuentas, compras y publicidad | La app no tiene, así que no necesita cuenta de demostración ni Play Billing |
| Alineación de la APK a 16 KB | Correcta según `zipalign` |
| `flutter analyze` | Sin problemas |
| Pruebas | 11 de Flutter, 23 del juego y 12 del backend, todas correctas |
| Release en emulador | Instala, arranca, muestra la política de privacidad y abre la carrera, sin errores en el registro |

### Datos que salen del teléfono

Al sincronizar se envían el UUID de la vuelta, el piloto (un personaje del juego), el circuito, el tiempo y la fecha. No se envían nombre, correo, ubicación ni identificador del dispositivo. El formulario *Data Safety* de Google Play debe coincidir con esto.

## Pendientes antes de publicar

No se resuelven en el código: requieren un servidor, una cuenta de Play Console o teléfonos reales.

- [ ] Desplegar el backend con HTTPS y ponerlo como dirección por defecto.
- [ ] Completar *Data Safety*, la clasificación de contenido y la URL de la política en Play Console.
- [ ] Hacer la prueba cerrada, si la cuenta es personal y nueva.
- [ ] Probar la release en teléfonos reales, con la versión de Android más antigua admitida (7.0) y la más reciente.
- [ ] Preparar capturas y descripción de la ficha.
