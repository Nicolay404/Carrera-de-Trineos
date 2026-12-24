# Arquitectura

## Vista general

```mermaid
flowchart LR
  subgraph tel["Teléfono"]
    juego["Juego 3D<br/>three.js en WebView"]
    pres["presentation<br/>pantallas"]
    dom["domain<br/>LapService, ranking"]
    datos["data<br/>SQLite y HTTP"]
    db1[("SQLite")]
    juego -- "vuelta en ms" --> pres
    pres --> dom
    datos -. "implementa" .-> dom
    datos --> db1
  end
  subgraph srv["Docker Compose"]
    api["Backend Rust<br/>axum"]
    db2[("PostgreSQL")]
    api --> db2
  end
  datos -- "POST /sync/batch<br/>GET /leaderboard" --> api
```

El teléfono es la fuente de verdad de lo que **se corrió**; el servidor, de lo que **cuenta**.

## Backend: tres capas

```mermaid
flowchart TB
  subgraph P["presentation/ (axum, serde)"]
    H["handlers"] --- D["dto"] --- E["error → código HTTP"]
  end
  subgraph B["business/ (sin axum ni sqlx)"]
    S["RaceService"] --> T["trait RaceRepository"]
    S --> PT["points"]
  end
  subgraph R["persistence/ (sqlx)"]
    PG["PgRaceRepository"]
  end
  P -- "usa" --> B
  R -- "implementa el trait" --> B
  M["main.rs"] -. "conecta" .-> P & R
```

Las flechas apuntan siempre hacia el negocio. `persistence` depende de `business` y no al revés porque el trait `RaceRepository` lo define quien lo necesita. Por eso se puede cambiar PostgreSQL por un repositorio en memoria sin tocar una regla.

### Por qué cada regla vive en su capa

| Regla | Dónde | Por qué ahí |
| --- | --- | --- |
| Una vuelta dura al menos 40 000 ms | `business/service.rs` | Es una regla del deporte. Vale igual si llega por `/laps`, por lote o por otra vía futura. En SQL obligaría a migrar la base cuando cambie; en la app sería fácil de saltar. |
| Un `id` se registra una sola vez | Decisión en `business`, garantía en `persistence` | El negocio decide qué significa repetir: mismo contenido es reintento, contenido distinto es conflicto. Solo la clave primaria puede garantizarlo con dos peticiones simultáneas. |
| Puntos 25, 18, 15… y orden de la tabla | `business/points.rs` y `service.rs` | Es reglamento. SQL solo trae la mejor vuelta de cada piloto. |
| Máximo de 500 vueltas por lote | `presentation` | Protege al servidor HTTP; no significa nada para el deporte. |
| Error → 409, 422, 503 | `presentation/error.rs` | Los códigos son vocabulario de HTTP. El negocio habla de `lap_too_fast`. |
| Formato del JSON | `presentation/dto.rs` | Cambiar un nombre del JSON no debe tocar el dominio. |

`backend/tests/architecture.rs` revisa los `import` y falla si una capa usa lo que no debe. Las pruebas de `business/service_tests.rs` usan un repositorio en memoria.

## App móvil: offline-first

```mermaid
flowchart LR
  RS["RaceScreen"] --> AC["AppController"]
  LS["LeaderboardScreen"] --> AC
  AC --> SV["LapService"]
  SV --> LST["LapStore"]
  SV --> RA["RaceApi"]
  SQ["SqliteLapStore"] -. implementa .-> LST
  HT["HttpRaceApi"] -. implementa .-> RA
```

`lib/domain` no importa Flutter, SQLite ni HTTP, y una prueba lo comprueba.

### Estados de una vuelta

```mermaid
stateDiagram-v2
  [*] --> pending: cruza la meta
  pending --> pending: sin red
  pending --> synced: created o duplicate
  pending --> rejected: el servidor la rechaza
  synced --> [*]
  rejected --> [*]
```

`rejected` no se reintenta: una vuelta de 12 segundos seguirá siendo imposible mañana. Se conserva con su motivo para que el jugador lo vea.

### Sincronización

```mermaid
sequenceDiagram
  participant J as Juego
  participant A as App
  participant L as SQLite
  participant S as Backend
  participant P as PostgreSQL
  Note over J,L: Modo avión
  J->>A: vuelta terminada (ms)
  A->>L: INSERT con UUID, pending
  Note over A,P: Con conexión, botón Sincronizar
  A->>L: leer pending
  A->>S: POST /sync/batch
  S->>S: validar cada vuelta
  S->>P: INSERT ON CONFLICT DO NOTHING
  S-->>A: created, duplicate o rejected por vuelta
  A->>L: marcar synced o rejected
  A->>S: GET /leaderboard?updated_after=cursor
  S-->>A: cambios y cursor nuevo
  A->>L: guardar cambios y cursor en una transacción
```

Decisiones que importan:

- **El UUID nace en el teléfono.** Si se pierde la respuesta, el reintento lleva el mismo `id` y el servidor contesta `duplicate`. Un `id` asignado por el servidor no permitiría reconocer el reintento.
- **`duplicate` cuenta como éxito.** El objetivo era que la vuelta estuviera en el servidor, y está.
- **Resultado por vuelta.** Una vuelta inválida no bloquea a las demás del lote.
- **El cursor lo da el servidor** y se devuelve tal cual, porque el reloj del teléfono puede estar mal. Se solapa 5 segundos para no perder filas que se confirmaron tarde; repetir una fila no hace daño.
- **La tabla se recalcula en el teléfono.** Permite que una vuelta sin sincronizar aparezca al instante. Además, la descarga es incremental: si alguien toma el primer lugar, las posiciones de los demás cambian sin que el servidor los reenvíe. Es la única regla repetida en los dos lados, y es solo para mostrar.

### Datos

```mermaid
erDiagram
  LAPS_SQLITE {
    text id PK
    text driver_id
    text track_id
    int lap_ms
    text recorded_at
    text sync_status "pending, synced, rejected"
    text error
  }
  REMOTE_BEST {
    text track_id PK
    text driver_id PK
    int lap_ms
    text updated_at
  }
  CURSORS {
    text track_id PK
    text value
  }
  LAPS_POSTGRES {
    uuid id PK
    text driver_id
    text track_id
    bigint lap_ms
    timestamptz recorded_at "reloj del teléfono"
    timestamptz received_at "reloj del servidor"
  }
  LAPS_SQLITE ||--o| LAPS_POSTGRES : "mismo id"
```

## El juego 3D

```mermaid
flowchart LR
  C["catalog.json<br/>pilotos y circuitos"] --> T["track.js<br/>geometría"]
  T --> SI["sim.js<br/>física, IA, cronómetro"]
  I["input.js<br/>joystick"] --> M["main.js"]
  SI --> M
  W["world.js<br/>escenario"] --> M
  M --> B["bridge.js"]
  B -- "lap, exit" --> F["RaceScreen de Flutter"]
```

- **three.js en un WebView.** Flutter no incluye un motor 3D maduro. three.js carga directamente los modelos hechos en Blender y se puede probar en un navegador.
- **Servidor local en 127.0.0.1.** Un WebView no permite cargar modelos con `file://`. `GameServer` entrega los archivos incluidos en la app, no es visible desde la red y funciona en modo avión.
- **`sim.js` no dibuja.** Así las pruebas corren carreras completas en milisegundos y comprueban que ningún circuito permite bajar de 40 segundos, ni conduciendo con impulso la mitad del tiempo. Un circuito más corto haría que el backend rechazara vueltas legítimas.
- **Las vueltas cuentan por avance sobre la pista.** Retroceder y volver a cruzar la meta no suma.
- **Solo se registran las vueltas del jugador.** Las de la IA no son telemetría de nadie.
- **`bridge.js` es la única salida.** El juego no conoce SQLite ni el servidor.

### Modelos

Los originales de Blender están en `assets/models/`. En `assets/juego/` están las versiones para el juego: un solo kart compartido, un piloto por personaje y una textura por corredor, que es lo que cambia los colores. A distancia se usa una versión de unos 4 000 triángulos en lugar de 40 000.

## Carpetas

```text
├── docker-compose.yml
├── backend/
│   ├── migrations/
│   ├── src/
│   │   ├── presentation/   HTTP y JSON
│   │   ├── business/       reglas y trait RaceRepository
│   │   ├── persistence/    PostgreSQL
│   │   └── main.rs         conecta las capas
│   └── tests/              límites entre capas
├── mobile/
│   ├── lib/
│   │   ├── presentation/   pantallas y estado
│   │   ├── domain/         LapService, clasificación, contratos
│   │   ├── data/           SQLite, HTTP, servidor del juego
│   │   └── main.dart       conecta las capas
│   ├── game/               código y pruebas del juego
│   ├── assets/game/        juego empaquetado y modelos
│   └── test/
└── assets/                 referencias y modelos de Blender
```

## Límites conocidos

- La API no tiene autenticación: cualquiera en la red puede enviar vueltas. Sirve para la clase, no para publicar.
- El tráfico al backend va por HTTP sin cifrar.
- El mínimo de 40 segundos detecta tiempos imposibles, no tiempos falsos creíbles.
