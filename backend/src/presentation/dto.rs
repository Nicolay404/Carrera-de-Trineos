//! Contrato JSON. Va aparte de los modelos de negocio para poder cambiar uno sin
//! romper el otro, y para que `business/` no dependa de serde.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::business::{Lap, Leaderboard, NewLap, RaceError, Registration};

use super::error::error_code;

#[derive(Deserialize)]
pub struct LapRequest {
    pub id: Uuid,
    pub driver_id: String,
    pub track_id: String,
    pub lap_ms: i64,
    pub recorded_at: DateTime<Utc>,
}

impl From<LapRequest> for NewLap {
    fn from(r: LapRequest) -> Self {
        Self {
            id: r.id,
            driver_id: r.driver_id,
            track_id: r.track_id,
            lap_ms: r.lap_ms,
            recorded_at: r.recorded_at,
        }
    }
}

#[derive(Serialize)]
pub struct LapResponse {
    pub id: Uuid,
    pub driver_id: String,
    pub track_id: String,
    pub lap_ms: i64,
    pub recorded_at: DateTime<Utc>,
    pub received_at: DateTime<Utc>,
}

impl From<Lap> for LapResponse {
    fn from(l: Lap) -> Self {
        Self {
            id: l.id,
            driver_id: l.driver_id,
            track_id: l.track_id,
            lap_ms: l.lap_ms,
            recorded_at: l.recorded_at,
            received_at: l.received_at,
        }
    }
}

#[derive(Deserialize)]
pub struct BatchRequest {
    pub laps: Vec<LapRequest>,
}

#[derive(Serialize)]
pub struct BatchResponse {
    pub results: Vec<BatchItem>,
}

/// Veredicto por vuelta, para que el móvil sepa qué hacer con cada una:
/// `created` y `duplicate` → synced; `rejected` → no reintentar.
#[derive(Serialize)]
pub struct BatchItem {
    pub id: Uuid,
    pub status: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<ErrorBody>,
}

impl BatchItem {
    pub fn new(id: Uuid, result: Result<Registration, RaceError>) -> Self {
        let (status, error) = match result {
            Ok(Registration::Created(_)) => ("created", None),
            Ok(Registration::Duplicate(_)) => ("duplicate", None),
            Err(e) => ("rejected", Some(ErrorBody::from(&e))),
        };
        Self { id, status, error }
    }
}

#[derive(Serialize)]
pub struct ErrorBody {
    pub code: &'static str,
    pub message: String,
}

impl From<&RaceError> for ErrorBody {
    fn from(e: &RaceError) -> Self {
        Self {
            code: error_code(e),
            message: e.to_string(),
        }
    }
}

#[derive(Deserialize)]
pub struct LeaderboardQuery {
    pub track_id: String,
    pub updated_after: Option<DateTime<Utc>>,
}

#[derive(Serialize)]
pub struct LeaderboardResponse {
    pub track_id: String,
    pub next_cursor: DateTime<Utc>,
    pub entries: Vec<EntryResponse>,
}

#[derive(Serialize)]
pub struct EntryResponse {
    pub position: usize,
    pub points: u32,
    pub driver_id: String,
    pub best_lap_ms: i64,
    pub lap_id: Uuid,
    pub updated_at: DateTime<Utc>,
}

impl From<Leaderboard> for LeaderboardResponse {
    fn from(b: Leaderboard) -> Self {
        Self {
            track_id: b.track_id,
            next_cursor: b.next_cursor,
            entries: b
                .entries
                .into_iter()
                .map(|e| EntryResponse {
                    position: e.position,
                    points: e.points,
                    driver_id: e.best.driver_id,
                    best_lap_ms: e.best.lap_ms,
                    lap_id: e.best.lap_id,
                    updated_at: e.best.received_at,
                })
                .collect(),
        }
    }
}
