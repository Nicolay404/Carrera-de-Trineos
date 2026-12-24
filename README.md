# Carreras de Trineos

Carreras de karts en la nieve con registro de tiempos. El teléfono guarda cada vuelta aunque no haya red; cuando la hay, la sincroniza con un backend en Rust que valida, evita duplicados y calcula la clasificación.

- **App** (`mobile/`): Flutter + SQLite, con la carrera en 3D (three.js) incluida en la app.
- **Backend** (`backend/`): Rust, tres capas, PostgreSQL.
- 5 circuitos, 6 competidores, joystick táctil, derrape, objetos y obstáculos.

El diseño y sus motivos están en [arquitectura.md](arquitectura.md). La revisión para tiendas de apps está en [validacion.md](validacion.md) y la política de privacidad, en [privacidad.md](privacidad.md).

## Requisitos

| Para | Necesitas |
| --- | --- |
| Backend | Docker Desktop |
| Pruebas del backend | Rust estable (no hace falta PostgreSQL) |
| App | Flutter 3.50 o posterior y Android SDK 36 |
| Modificar el juego | Node 22 o posterior |

En esta PC Flutter está en `C:\Users\Nicolay\flutter\bin` y no está en el PATH. Para usar los comandos de abajo en PowerShell: `$env:Path += ";$HOME\flutter\bin"`.

## Ejecutar

```sh
# 1. Backend y base de datos
docker compose up -d --build
curl http://localhost:8080/health        # ok

# 2. App, con un emulador abierto o un teléfono conectado
cd mobile
flutter run
```

La app busca el servidor en `http://10.0.2.2:8080`, que es la PC vista desde el emulador. Se cambia en el botón de ajustes de la pantalla principal:

- **Teléfono por USB:** ejecuta `adb reverse tcp:8080 tcp:8080` y usa `http://127.0.0.1:8080`. En modo avión sigue habiendo conexión por el cable, así que para la demo usa Wi-Fi.
- **Teléfono por Wi-Fi:** usa la IP de la PC, por ejemplo `http://192.168.1.20:8080`. El firewall de Windows debe permitir el puerto 8080.

Fuera de la red local, la app solo acepta servidores con `https://`.

## Firmar la versión de release

`flutter build apk --release` firma con la clave indicada en `mobile/android/key.properties`, que no se guarda en el repositorio. Sin ese archivo usa la clave de depuración: sirve para probar, no para publicar.

```properties
storeFile=C:/ruta/a/la/clave.jks
storePassword=…
keyAlias=upload
keyPassword=…
```

## Controles

| Acción | Teléfono | Teclado (en navegador) |
| --- | --- | --- |
| Girar | Joystick a los lados | Flechas o A / D |
| Acelerar | Mantener el joystick | Flecha arriba o W |
| Frenar y reversa | Joystick hacia abajo | Flecha abajo o S |
| Derrapar | Mantener **Derrape** en la curva; al soltar da impulso | Espacio |
| Usar objeto | **Objeto** | X |

## API

| Método | Ruta | Uso |
| --- | --- | --- |
| `POST` | `/laps` | Registra una vuelta. Repetir el mismo `id` devuelve la que ya existe. |
| `POST` | `/sync/batch` | Hasta 500 vueltas; responde el resultado de cada una. |
| `GET` | `/leaderboard?track_id=…&updated_after=…` | Clasificación por mejor vuelta, con puntos F1. |
| `GET` | `/health` | Comprobación de vida. |

```sh
curl -i localhost:8080/laps -H 'content-type: application/json' -d '{
  "id": "0b8f3f0e-6d0b-4c53-9a37-0d3c9c1f7a10",
  "driver_id": "mapache", "track_id": "villa-nevada",
  "lap_ms": 52340, "recorded_at": "2026-12-23T18:00:00Z"
}'
```

| Código | Significado |
| --- | --- |
| 201 | Vuelta creada |
| 200 | Ya existía con los mismos datos (reintento) |
| 409 `id_reused` | Ese `id` ya pertenece a otra vuelta |
| 422 `lap_too_fast` | Menos de 40 000 ms |
| 422 `invalid_key` | Piloto o circuito con formato inválido |

## Pruebas

```sh
cd backend && cargo test              # reglas de negocio con repositorio en memoria, y límites entre capas
cd mobile && flutter test             # offline, sincronización, idempotencia y pantalla principal
cd mobile/game && npm install && npm test   # carreras completas simuladas en los 5 circuitos
```

## Modificar el juego

El código está en `mobile/game/src/` y el resultado empaquetado en `mobile/assets/game/game.js`, que sí se guarda en el repositorio para que `flutter run` no necesite Node.

```sh
cd mobile/game
npm install
npm run build
```

Para probarlo sin teléfono, sirve `mobile/assets/game/` con cualquier servidor estático, por ejemplo `python -m http.server 8123`, y abre `http://127.0.0.1:8123/index.html?track=lago-espejo&driver=zorra`. Con `&demo=1` maneja la IA.

---

## Guion de demo en clase (unos 8 minutos)

**Antes de empezar:** `docker compose up -d`, app abierta, y en una terminal deja lista la consulta que muestra lo que hay en la base:

```sh
docker compose exec db psql -U trineos -c "SELECT left(id::text,8) id, driver_id, track_id, lap_ms FROM laps ORDER BY received_at DESC LIMIT 10"
```

**1. Dos vueltas en modo avión**

1. Activa el modo avión. Enséñalo en la barra de estado.
2. Elige piloto y circuito y toca **Iniciar / Registrar vuelta**. Al cruzar la meta aparece «guardada» con el tiempo.
3. Para la segunda, completa otra vuelta, o ahorra un minuto con **Herramientas de demo → Registrar vuelta simulada**.
4. Abre **Leaderboard**: el tiempo ya está en la tabla con «Sin sincronizar», y las vueltas aparecen como `pending`.
5. Toca **Sincronizar**: avisa que no hay conexión y las vueltas siguen en `pending`.
6. Ejecuta la consulta: en PostgreSQL no hay nada todavía.

> Qué decir: la app no «funciona sin internet» como caso especial. Siempre escribe y lee en SQLite; la red solo interviene al sincronizar.

**2. Reconectar y sincronizar**

1. Quita el modo avión, espera la señal y toca **Sincronizar (2)**.
2. Las vueltas pasan a `synced`. Repite la consulta: ahora hay dos filas con los mismos `id` que muestra el teléfono.

**3. Idempotencia**

1. **Herramientas de demo → Reenviar vueltas sincronizadas**. Responde «0 creadas, 2 duplicadas».
2. Repite la consulta: siguen siendo dos filas.

> Qué decir: si la red se corta después de que el servidor guardó pero antes de que el teléfono lo supiera, el teléfono reenvía. El `id` nace en el teléfono, así que el servidor reconoce la vuelta.

**4. Tiempo inválido**

1. **Registrar vuelta imposible** (12 segundos). El teléfono la acepta como `pending`.
2. **Sincronizar**: el servidor la rechaza, queda `rejected` con el motivo y desaparece de la clasificación.
3. Las demás vueltas del mismo lote no se ven afectadas.

> Qué decir: la regla de los 40 segundos vive en la capa de negocio del backend. Si viviera en la app, bastaría modificar el APK para saltársela.

**5. Las capas, en vivo**

1. `cd backend && cargo test`: las reglas pasan sin PostgreSQL, porque el servicio depende de un trait.
2. Escribe `use sqlx::PgPool;` en `src/business/service.rs` y repite: falla la prueba de arquitectura. Deshaz el cambio.
