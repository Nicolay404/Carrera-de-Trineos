//! Raíz de composición: lee configuración, crea las piezas concretas y las une.

use std::{env, error::Error, time::Duration};

use carreras_trineos_backend::{
    business::RaceService, persistence::PgRaceRepository, presentation,
};
use sqlx::postgres::PgPoolOptions;
use tokio::net::TcpListener;

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    tracing_subscriber::fmt().init();

    let database_url = env::var("DATABASE_URL").map_err(|_| "falta la variable DATABASE_URL")?;
    let port = env::var("PORT").unwrap_or_else(|_| "8080".into());

    let pool = PgPoolOptions::new()
        .max_connections(10)
        .acquire_timeout(Duration::from_secs(5))
        .connect(&database_url)
        .await?;
    sqlx::migrate!().run(&pool).await?;

    // Aquí, y solo aquí, se decide que el repositorio es PostgreSQL.
    let service = RaceService::new(PgRaceRepository::new(pool));
    let listener = TcpListener::bind(format!("0.0.0.0:{port}")).await?;
    tracing::info!("escuchando en {}", listener.local_addr()?);

    axum::serve(listener, presentation::router(service))
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    Ok(())
}

/// Docker detiene los contenedores con SIGTERM; Ctrl+C llega como SIGINT.
async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let terminate = async {
        use tokio::signal::unix::{SignalKind, signal};
        if let Ok(mut s) = signal(SignalKind::terminate()) {
            s.recv().await;
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! { _ = ctrl_c => {}, _ = terminate => {} }
}
