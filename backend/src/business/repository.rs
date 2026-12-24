use std::{fmt, future::Future};

use super::model::{BestLap, Lap};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum InsertOutcome {
    Inserted,
    /// Ya había una vuelta con ese id; se devuelve la guardada.
    AlreadyExists(Lap),
}

/// Fallo técnico del almacenamiento. Es opaco a propósito: el negocio solo
/// necesita saber que no se pudo guardar, no que hubo un error de SQL.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RepositoryError(pub String);

impl fmt::Display for RepositoryError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "error de almacenamiento: {}", self.0)
    }
}

impl std::error::Error for RepositoryError {}

/// Lo que el negocio NECESITA del almacenamiento.
///
/// El trait vive aquí y no en `persistence/` para invertir la dependencia:
/// PostgreSQL se adapta al negocio, no al revés.
pub trait RaceRepository: Send + Sync + 'static {
    /// Debe ser atómico: si dos peticiones llegan a la vez con el mismo id,
    /// exactamente una recibe `Inserted`. Un "consulta y luego inserta" desde el
    /// servicio dejaría una ventana para duplicados.
    fn insert_if_absent(
        &self,
        lap: &Lap,
    ) -> impl Future<Output = Result<InsertOutcome, RepositoryError>> + Send;

    /// Una fila por piloto, con su mejor vuelta. El orden no importa: ordenar y
    /// puntuar es tarea del servicio.
    fn best_laps(
        &self,
        track_id: &str,
    ) -> impl Future<Output = Result<Vec<BestLap>, RepositoryError>> + Send;
}
