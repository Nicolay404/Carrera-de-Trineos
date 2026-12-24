use std::fmt;

use chrono::{DateTime, SubsecRound, TimeDelta, Utc};

use super::{
    model::{Lap, Leaderboard, LeaderboardEntry, NewLap},
    points::points_for_position,
    repository::{InsertOutcome, RaceRepository, RepositoryError},
};

/// Ningún circuito se puede completar en menos de 40 s. Un tiempo menor es
/// trampa o dato corrupto.
pub const MIN_LAP_MS: i64 = 40_000;
/// Límite por lote, para que un cliente no acapare el servidor.
pub const MAX_BATCH: usize = 500;
const MAX_KEY_LEN: usize = 64;
/// El cursor retrocede un poco: una vuelta puede recibir su hora un instante
/// antes de una consulta y confirmarse en la base un instante después. Sin este
/// solape, ese cliente no la vería nunca. Repetir filas es inofensivo.
const CURSOR_OVERLAP: TimeDelta = TimeDelta::seconds(5);

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RaceError {
    LapTooFast {
        lap_ms: i64,
    },
    InvalidKey {
        field: &'static str,
    },
    /// Mismo id con datos distintos: no es un reintento, es un conflicto.
    IdReused,
    BatchTooLarge {
        size: usize,
    },
    Repository(RepositoryError),
}

impl fmt::Display for RaceError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::LapTooFast { lap_ms } => {
                write!(
                    f,
                    "vuelta de {lap_ms} ms: el mínimo válido es {MIN_LAP_MS} ms"
                )
            }
            Self::InvalidKey { field } => write!(
                f,
                "{field} debe tener de 1 a {MAX_KEY_LEN} caracteres: minúsculas, números, '-' o '_'"
            ),
            Self::IdReused => write!(f, "ese id ya pertenece a otra vuelta"),
            Self::BatchTooLarge { size } => {
                write!(f, "lote de {size} vueltas: el máximo es {MAX_BATCH}")
            }
            Self::Repository(e) => e.fmt(f),
        }
    }
}

impl std::error::Error for RaceError {}

impl From<RepositoryError> for RaceError {
    fn from(e: RepositoryError) -> Self {
        Self::Repository(e)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Registration {
    Created(Lap),
    /// Reintento del mismo registro: es un éxito y no cambia nada.
    Duplicate(Lap),
}

/// Casos de uso. Es genérico sobre el repositorio: en producción recibe
/// PostgreSQL y en las pruebas un `HashMap`, con exactamente las mismas reglas.
#[derive(Debug, Clone)]
pub struct RaceService<R> {
    repository: R,
}

impl<R: RaceRepository> RaceService<R> {
    pub fn new(repository: R) -> Self {
        Self { repository }
    }

    pub async fn register_lap(&self, new: NewLap) -> Result<Registration, RaceError> {
        self.register_lap_at(new, Utc::now()).await
    }

    /// El tiempo entra como parámetro para que las pruebas sean deterministas.
    async fn register_lap_at(
        &self,
        new: NewLap,
        now: DateTime<Utc>,
    ) -> Result<Registration, RaceError> {
        validate_lap(&new)?;
        let lap = Lap {
            id: new.id,
            driver_id: new.driver_id,
            track_id: new.track_id,
            lap_ms: new.lap_ms,
            // Microsegundos: la precisión común a los clientes y al almacenamiento.
            // Sin truncar, un reintento idéntico parecería distinto al guardado.
            recorded_at: new.recorded_at.trunc_subsecs(6),
            received_at: now.trunc_subsecs(6),
        };
        match self.repository.insert_if_absent(&lap).await? {
            InsertOutcome::Inserted => Ok(Registration::Created(lap)),
            InsertOutcome::AlreadyExists(stored) if is_same_lap(&stored, &lap) => {
                Ok(Registration::Duplicate(stored))
            }
            InsertOutcome::AlreadyExists(_) => Err(RaceError::IdReused),
        }
    }

    /// Cada vuelta se juzga por separado: una corrupta no debe bloquear para
    /// siempre a las válidas que viajan en el mismo lote. El resultado conserva
    /// el orden de entrada.
    ///
    /// Un fallo técnico sí aborta el lote completo; el cliente lo reintenta sin
    /// riesgo, porque lo que ya entró volverá como `Duplicate`.
    pub async fn register_batch(
        &self,
        laps: Vec<NewLap>,
    ) -> Result<Vec<Result<Registration, RaceError>>, RaceError> {
        if laps.len() > MAX_BATCH {
            return Err(RaceError::BatchTooLarge { size: laps.len() });
        }
        let mut results = Vec::with_capacity(laps.len());
        for lap in laps {
            match self.register_lap(lap).await {
                Err(RaceError::Repository(e)) => return Err(e.into()),
                result => results.push(result),
            }
        }
        Ok(results)
    }

    /// Posición y puntos se calculan SIEMPRE sobre la clasificación completa, y
    /// solo después se filtra por `updated_after`. Al revés, el único piloto con
    /// cambios saldría siempre primero con 25 puntos.
    pub async fn leaderboard(
        &self,
        track_id: &str,
        updated_after: Option<DateTime<Utc>>,
    ) -> Result<Leaderboard, RaceError> {
        self.leaderboard_at(track_id, updated_after, Utc::now())
            .await
    }

    async fn leaderboard_at(
        &self,
        track_id: &str,
        updated_after: Option<DateTime<Utc>>,
        now: DateTime<Utc>,
    ) -> Result<Leaderboard, RaceError> {
        validate_key("track_id", track_id)?;
        let mut best = self.repository.best_laps(track_id).await?;
        // Empate: gana quien lo registró antes; el id evita un orden aleatorio.
        best.sort_by(|a, b| {
            (a.lap_ms, a.received_at, a.lap_id).cmp(&(b.lap_ms, b.received_at, b.lap_id))
        });
        let entries = best
            .into_iter()
            .enumerate()
            .map(|(i, best)| LeaderboardEntry {
                position: i + 1,
                points: points_for_position(i + 1),
                best,
            })
            .filter(|e| updated_after.is_none_or(|t| e.best.received_at > t))
            .collect();
        Ok(Leaderboard {
            track_id: track_id.to_owned(),
            entries,
            next_cursor: now - CURSOR_OVERLAP,
        })
    }
}

fn is_same_lap(a: &Lap, b: &Lap) -> bool {
    a.driver_id == b.driver_id
        && a.track_id == b.track_id
        && a.lap_ms == b.lap_ms
        && a.recorded_at == b.recorded_at
}

fn validate_lap(lap: &NewLap) -> Result<(), RaceError> {
    if lap.lap_ms < MIN_LAP_MS {
        return Err(RaceError::LapTooFast { lap_ms: lap.lap_ms });
    }
    validate_key("driver_id", &lap.driver_id)?;
    validate_key("track_id", &lap.track_id)
}

fn validate_key(field: &'static str, value: &str) -> Result<(), RaceError> {
    let ok = (1..=MAX_KEY_LEN).contains(&value.len())
        && value
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'_');
    if ok {
        Ok(())
    } else {
        Err(RaceError::InvalidKey { field })
    }
}

#[cfg(test)]
#[path = "service_tests.rs"]
mod tests;
