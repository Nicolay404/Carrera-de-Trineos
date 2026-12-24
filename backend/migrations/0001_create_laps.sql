-- La base solo garantiza INTEGRIDAD ESTRUCTURAL (clave única, tipos, no nulos).
-- La regla "una vuelta válida dura al menos 40 000 ms" NO se repite aquí a
-- propósito: es una decisión de negocio y vive en src/business/. Tenerla en dos
-- sitios obligaría a migrar la base cada vez que cambie el reglamento.
CREATE TABLE laps (
    id          UUID        PRIMARY KEY,   -- lo genera el móvil: es la clave de idempotencia
    driver_id   TEXT        NOT NULL,
    track_id    TEXT        NOT NULL,
    lap_ms      BIGINT      NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL,      -- reloj del teléfono: cuándo se corrió
    received_at TIMESTAMPTZ NOT NULL       -- reloj del servidor: base de la sync incremental
);

-- Resuelve "mejor vuelta de cada piloto en un circuito" sin recorrer la tabla.
CREATE INDEX idx_laps_best ON laps (track_id, driver_id, lap_ms, received_at, id);
