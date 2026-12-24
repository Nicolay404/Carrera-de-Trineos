//! CAPA DE PRESENTACIÓN: traduce HTTP/JSON ⇄ negocio.
//!
//! Decide códigos de estado y formato, nunca reglas. Si ves aquí un `40000` o un
//! `25`, está en la capa equivocada.

mod dto;
mod error;
mod handlers;

use std::sync::Arc;

use axum::{
    Router,
    routing::{get, post},
};
use tower_http::{cors::CorsLayer, trace::TraceLayer};

use crate::business::{RaceRepository, RaceService};

pub fn router<R: RaceRepository>(service: RaceService<R>) -> Router {
    Router::new()
        .route("/health", get(handlers::health))
        .route("/laps", post(handlers::create_lap::<R>))
        .route("/sync/batch", post(handlers::sync_batch::<R>))
        .route("/leaderboard", get(handlers::leaderboard::<R>))
        // API sin cookies ni sesión: abrir CORS solo facilita probarla desde un navegador.
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http())
        .with_state(Arc::new(service))
}
