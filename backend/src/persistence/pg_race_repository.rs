use chrono::{DateTime, Utc};
use sqlx::{FromRow, PgPool};
use uuid::Uuid;

use crate::business::{BestLap, InsertOutcome, Lap, RaceRepository, RepositoryError};

#[derive(Debug, Clone)]
pub struct PgRaceRepository {
    pool: PgPool,
}

impl PgRaceRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

/// Fila de la tabla. Separada de `Lap` para que el negocio no derive `FromRow`,
/// que es un tipo de sqlx.
#[derive(FromRow)]
struct LapRow {
    id: Uuid,
    driver_id: String,
    track_id: String,
    lap_ms: i64,
    recorded_at: DateTime<Utc>,
    received_at: DateTime<Utc>,
}

impl RaceRepository for PgRaceRepository {
    async fn insert_if_absent(&self, lap: &Lap) -> Result<InsertOutcome, RepositoryError> {
        // La atomicidad la da la clave primaria: ante dos peticiones simultáneas
        // con el mismo id, PostgreSQL deja pasar solo una.
        let inserted = sqlx::query(
            "INSERT INTO laps (id, driver_id, track_id, lap_ms, recorded_at, received_at)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (id) DO NOTHING",
        )
        .bind(lap.id)
        .bind(&lap.driver_id)
        .bind(&lap.track_id)
        .bind(lap.lap_ms)
        .bind(lap.recorded_at)
        .bind(lap.received_at)
        .execute(&self.pool)
        .await
        .map_err(technical)?;

        if inserted.rows_affected() == 1 {
            return Ok(InsertOutcome::Inserted);
        }
        let row: LapRow = sqlx::query_as(
            "SELECT id, driver_id, track_id, lap_ms, recorded_at, received_at
             FROM laps WHERE id = $1",
        )
        .bind(lap.id)
        .fetch_one(&self.pool)
        .await
        .map_err(technical)?;
        Ok(InsertOutcome::AlreadyExists(Lap {
            id: row.id,
            driver_id: row.driver_id,
            track_id: row.track_id,
            lap_ms: row.lap_ms,
            recorded_at: row.recorded_at,
            received_at: row.received_at,
        }))
    }

    async fn best_laps(&self, track_id: &str) -> Result<Vec<BestLap>, RepositoryError> {
        // DISTINCT ON es una optimización: trae una fila por piloto en vez de
        // todo el historial. La clasificación la arma el servicio.
        let rows: Vec<(Uuid, String, i64, DateTime<Utc>)> = sqlx::query_as(
            "SELECT DISTINCT ON (driver_id) id, driver_id, lap_ms, received_at
             FROM laps WHERE track_id = $1
             ORDER BY driver_id, lap_ms, received_at, id",
        )
        .bind(track_id)
        .fetch_all(&self.pool)
        .await
        .map_err(technical)?;
        Ok(rows
            .into_iter()
            .map(|(lap_id, driver_id, lap_ms, received_at)| BestLap {
                lap_id,
                driver_id,
                lap_ms,
                received_at,
            })
            .collect())
    }
}

/// Aquí termina sqlx: hacia arriba solo sube un error neutro.
fn technical(e: sqlx::Error) -> RepositoryError {
    RepositoryError(e.to_string())
}
