//! CAPA DE NEGOCIO: el reglamento de la carrera.
//!
//! Regla de esta carpeta: prohibido importar `axum` o `sqlx`. Si mañana la API
//! pasa a gRPC o la base a otro motor, nada de aquí cambia, y por eso mismo las
//! pruebas corren sin servidor ni PostgreSQL (`tests/architecture.rs` lo vigila).

mod model;
mod points;
mod repository;
mod service;

pub use model::{BestLap, Lap, Leaderboard, LeaderboardEntry, NewLap};
pub use points::points_for_position;
pub use repository::{InsertOutcome, RaceRepository, RepositoryError};
pub use service::{MAX_BATCH, MIN_LAP_MS, RaceError, RaceService, Registration};
