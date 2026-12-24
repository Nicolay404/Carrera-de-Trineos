use std::sync::Arc;

use axum::{
    Json,
    extract::{Query, State},
    http::StatusCode,
};

use crate::business::{RaceRepository, RaceService, Registration};

use super::{
    dto::{
        BatchItem, BatchRequest, BatchResponse, LapRequest, LapResponse, LeaderboardQuery,
        LeaderboardResponse,
    },
    error::ApiError,
};

type Service<R> = State<Arc<RaceService<R>>>;

pub async fn health() -> &'static str {
    "ok"
}

/// 201 si es nueva y 200 si ya estaba: ambos son éxito para quien reintenta.
pub async fn create_lap<R: RaceRepository>(
    State(service): Service<R>,
    Json(body): Json<LapRequest>,
) -> Result<(StatusCode, Json<LapResponse>), ApiError> {
    Ok(match service.register_lap(body.into()).await? {
        Registration::Created(lap) => (StatusCode::CREATED, Json(lap.into())),
        Registration::Duplicate(lap) => (StatusCode::OK, Json(lap.into())),
    })
}

/// Responde 200 aunque haya rechazadas: el lote se procesó y el detalle va por vuelta.
pub async fn sync_batch<R: RaceRepository>(
    State(service): Service<R>,
    Json(body): Json<BatchRequest>,
) -> Result<Json<BatchResponse>, ApiError> {
    let ids: Vec<_> = body.laps.iter().map(|l| l.id).collect();
    let results = service
        .register_batch(body.laps.into_iter().map(Into::into).collect())
        .await?;
    let results = ids
        .into_iter()
        .zip(results)
        .map(|(id, r)| BatchItem::new(id, r))
        .collect();
    Ok(Json(BatchResponse { results }))
}

pub async fn leaderboard<R: RaceRepository>(
    State(service): Service<R>,
    Query(q): Query<LeaderboardQuery>,
) -> Result<Json<LeaderboardResponse>, ApiError> {
    Ok(Json(
        service
            .leaderboard(&q.track_id, q.updated_after)
            .await?
            .into(),
    ))
}
