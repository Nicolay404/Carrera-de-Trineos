use chrono::{DateTime, Utc};
use uuid::Uuid;

/// Vuelta tal como la reporta un cliente, todavía sin validar.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewLap {
    /// Lo genera el móvil al cruzar la meta, no el servidor: así la vuelta ya
    /// tiene identidad sin conexión y reenviarla nunca crea otra.
    pub id: Uuid,
    pub driver_id: String,
    pub track_id: String,
    pub lap_ms: i64,
    pub recorded_at: DateTime<Utc>,
}

/// Vuelta aceptada.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Lap {
    pub id: Uuid,
    pub driver_id: String,
    pub track_id: String,
    pub lap_ms: i64,
    pub recorded_at: DateTime<Utc>,
    /// Hora del servidor. La sync incremental usa este reloj y no `recorded_at`,
    /// porque una vuelta corrida ayer sin red puede llegar hoy.
    pub received_at: DateTime<Utc>,
}

/// Mejor vuelta de un piloto en un circuito.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BestLap {
    pub lap_id: Uuid,
    pub driver_id: String,
    pub lap_ms: i64,
    pub received_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LeaderboardEntry {
    pub position: usize,
    pub points: u32,
    pub best: BestLap,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Leaderboard {
    pub track_id: String,
    pub entries: Vec<LeaderboardEntry>,
    /// Valor que el cliente debe mandar como `updated_after` la próxima vez.
    pub next_cursor: DateTime<Utc>,
}
