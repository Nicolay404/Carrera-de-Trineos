# Carreras de Trineos

> **Validación para tiendas de apps:** el resultado está en **[validacion.md](validacion.md)**.
>
> **Video:** [ver el tráiler del juego](https://utpl-my.sharepoint.com/:v:/g/personal/dnjimenez6_utpl_edu_ec/cQrXe6K-lKxET79izsOvDyCPEgUD1wkaXUYVGy1U4sTIhaxhvw)

![Salida de una carrera en Villa Nevada](docs/capturas/salida.jpg)

Carreras de Trineos es un juego de karts en la nieve para Android que registra el tiempo de cada vuelta. **Funciona sin conexión:** el teléfono guarda las vueltas al instante y, cuando hay red, las sincroniza con un servidor que las valida, evita duplicados y calcula la clasificación.

Es un proyecto universitario de Arquitectura de Software. Lo que demuestra es cómo separar un sistema en capas y cómo hacer que una app no dependa de la red.

**Contenido:** [Qué incluye](#qué-incluye) · [Capturas](#capturas) · [Cómo funciona](#cómo-funciona) · [Ejecutar](#ejecutar) · [API](#api) · [Pruebas](#pruebas) · [Demo en clase](#guion-de-demo-en-clase-unos-8-minutos)

## Qué incluye

**El juego**

- 6 pilotos con su propio kart: Rocco (mapache), Canela (zorra), Boris (oso polar), Nina (coneja), Bruno (reno) y Pipo (pingüino).
- 5 circuitos de dificultad creciente, con puentes, túneles y rampas.
- Carreras de 3 vueltas contra 5 rivales controlados por la IA.
- Joystick táctil, derrape con impulso y tres objetos: bola de nieve, menta y turbo.
- Obstáculos: conos, vallas, muñecos de nieve, placas de hielo y bolas gigantes.

**La app**

- Registro de vueltas en SQLite, también en modo avión.
- Leaderboard por circuito con puntos estilo F1 (25, 18, 15…), que se lee siempre del teléfono.
- Botón **Sincronizar**, que envía lo pendiente y descarga los cambios.
- Herramientas de demo para enseñar en clase el rechazo de tiempos imposibles y la protección contra duplicados.

**El servidor**

- API en Rust con PostgreSQL, que se levanta con un solo comando de Docker.
- Rechaza vueltas de menos de 40 segundos y no guarda dos veces la misma.

## Capturas

### La app

| Inicio | Leaderboard sin conexión | Herramientas de demo | Privacidad |
| :---: | :---: | :---: | :---: |
| <img src="docs/capturas/inicio.jpg" width="200" alt="Pantalla de inicio con el selector de piloto y circuito"> | <img src="docs/capturas/leaderboard.jpg" width="200" alt="Clasificación con vueltas pendientes de sincronizar"> | <img src="docs/capturas/herramientas-demo.jpg" width="200" alt="Panel con las herramientas de demo"> | <img src="docs/capturas/privacidad.jpg" width="200" alt="Política de privacidad dentro de la app"> |

### Los circuitos

| | |
| :---: | :---: |
| <img src="docs/capturas/villa-nevada.jpg" alt="Carrera en Villa Nevada"><br>**Villa Nevada** (nivel 1)<br>Curvas amplias para aprender | <img src="docs/capturas/lago-espejo.jpg" alt="Carrera en Lago Espejo"><br>**Lago Espejo** (nivel 2)<br>Atardecer sobre placas de hielo |
| <img src="docs/capturas/bosque-boreal.jpg" alt="Carrera en Bosque Boreal"><br>**Bosque Boreal** (nivel 3)<br>Noche cerrada bajo la aurora | <img src="docs/capturas/fabrica-de-dulces.jpg" alt="Carrera en Fábrica de Dulces"><br>**Fábrica de Dulces** (nivel 4)<br>Horquillas entre bastones gigantes |
| <img src="docs/capturas/pico-ventisca.jpg" alt="Carrera en Pico Ventisca"><br>**Pico Ventisca** (nivel 5)<br>Subida, bajada y bolas de nieve gigantes | |

**Video:** [ver el tráiler (1:28)](https://utpl-my.sharepoint.com/:v:/g/personal/dnjimenez6_utpl_edu_ec/cQrXe6K-lKxET79izsOvDyCPEgUD1wkaXUYVGy1U4sTIhaxhvw)

## Cómo funciona

```mermaid
flowchart LR
  juego["Juego 3D<br/>three.js"] -- "tiempo de vuelta" --> app["App Flutter"]
  app <--> local[("SQLite<br/>en el teléfono")]
  app -- "Sincronizar" --> api["Backend Rust"]
  api --> pg[("PostgreSQL")]
```

1. Al terminar una vuelta, la app le asigna un identificador único y la guarda como `pending`.
2. Al sincronizar, el servidor revisa cada vuelta por separado.
3. Las aceptadas pasan a `synced`. Las imposibles quedan como `rejected`, con el motivo a la vista.
4. Si la red se corta y la app reenvía una vuelta, el servidor reconoce el identificador y no la duplica.

El backend tiene tres capas: `presentation` (HTTP), `business` (reglas) y `persistence` (base de datos). Las reglas no dependen de las otras dos, y una prueba automática lo comprueba.

| Parte | Tecnología | Carpeta |
| --- | --- | --- |
| App | Flutter y SQLite | [mobile/](mobile/) |
| Juego | JavaScript y three.js, dentro de la app | [mobile/game/](mobile/game/) |
| Backend | Rust, axum y sqlx | [backend/](backend/) |
| Base de datos | PostgreSQL 17 en Docker | [docker-compose.yml](docker-compose.yml) |
| Modelos 3D | Blender | [assets/](assets/) |

### Documentación

- [validacion.md](validacion.md): revisión de la app para tiendas y sus correcciones.
- [arquitectura.md](arquitectura.md): decisiones de diseño, con diagramas.
- [privacidad.md](privacidad.md): política de privacidad.

## Requisitos

| Para | Necesitas |
| --- | --- |
| Backend | Docker Desktop |
| Pruebas del backend | Rust estable (no hace falta PostgreSQL) |
| App | Flutter 3.50 o posterior y Android SDK 36 |
| Modificar el juego | Node 22 o posterior |

Si `flutter` no está en el PATH, añádelo antes de usar los comandos de abajo. Por ejemplo, en PowerShell: `$env:Path += ";$HOME\flutter\bin"`.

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
