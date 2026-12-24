use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde_json::json;

use crate::business::RaceError;

/// El negocio dice QUÉ salió mal; esta capa decide cómo se dice en HTTP.
pub struct ApiError(pub RaceError);

impl From<RaceError> for ApiError {
    fn from(e: RaceError) -> Self {
        Self(e)
    }
}

pub fn error_code(e: &RaceError) -> &'static str {
    match e {
        RaceError::LapTooFast { .. } => "lap_too_fast",
        RaceError::InvalidKey { .. } => "invalid_key",
        RaceError::IdReused => "id_reused",
        RaceError::BatchTooLarge { .. } => "batch_too_large",
        RaceError::Repository(_) => "storage_unavailable",
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let status = match &self.0 {
            RaceError::LapTooFast { .. } | RaceError::InvalidKey { .. } => {
                StatusCode::UNPROCESSABLE_ENTITY
            }
            RaceError::IdReused => StatusCode::CONFLICT,
            RaceError::BatchTooLarge { .. } => StatusCode::PAYLOAD_TOO_LARGE,
            RaceError::Repository(_) => StatusCode::SERVICE_UNAVAILABLE,
        };
        let message = match &self.0 {
            // El detalle técnico va al log, no al cliente.
            RaceError::Repository(e) => {
                tracing::error!("{e}");
                "almacenamiento no disponible, intenta de nuevo".to_owned()
            }
            e => e.to_string(),
        };
        let body = json!({ "error": { "code": error_code(&self.0), "message": message } });
        (status, Json(body)).into_response()
    }
}
