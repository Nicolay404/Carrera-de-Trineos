//! Pruebas del reglamento con un repositorio en memoria: sin red ni PostgreSQL.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};

use uuid::Uuid;

use super::*;
use crate::business::BestLap;

#[derive(Clone, Default)]
struct InMemoryRepository {
    laps: Arc<Mutex<HashMap<Uuid, Lap>>>,
    /// Simula que la base se cae a partir de N inserciones.
    fail_after: Option<usize>,
}

impl InMemoryRepository {
    fn len(&self) -> usize {
        self.laps.lock().unwrap().len()
    }
}

impl RaceRepository for InMemoryRepository {
    async fn insert_if_absent(&self, lap: &Lap) -> Result<InsertOutcome, RepositoryError> {
        let mut laps = self.laps.lock().unwrap();
        if self.fail_after.is_some_and(|n| laps.len() >= n) {
            return Err(RepositoryError("sin conexión".into()));
        }
        if let Some(stored) = laps.get(&lap.id) {
            return Ok(InsertOutcome::AlreadyExists(stored.clone()));
        }
        laps.insert(lap.id, lap.clone());
        Ok(InsertOutcome::Inserted)
    }

    async fn best_laps(&self, track_id: &str) -> Result<Vec<BestLap>, RepositoryError> {
        let mut best: HashMap<String, Lap> = HashMap::new();
        for lap in self
            .laps
            .lock()
            .unwrap()
            .values()
            .filter(|l| l.track_id == track_id)
        {
            let key = |l: &Lap| (l.lap_ms, l.received_at, l.id);
            match best.get(&lap.driver_id) {
                Some(b) if key(b) <= key(lap) => {}
                _ => {
                    best.insert(lap.driver_id.clone(), lap.clone());
                }
            }
        }
        Ok(best
            .into_values()
            .map(|l| BestLap {
                lap_id: l.id,
                driver_id: l.driver_id,
                lap_ms: l.lap_ms,
                received_at: l.received_at,
            })
            .collect())
    }
}

fn at(secs: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(1_800_000_000 + secs, 0).unwrap()
}

fn lap(driver: &str, lap_ms: i64) -> NewLap {
    NewLap {
        id: Uuid::new_v4(),
        driver_id: driver.into(),
        track_id: "villa-nevada".into(),
        lap_ms,
        recorded_at: at(0),
    }
}

fn setup() -> (RaceService<InMemoryRepository>, InMemoryRepository) {
    let repo = InMemoryRepository::default();
    (RaceService::new(repo.clone()), repo)
}

#[tokio::test]
async fn acepta_el_minimo_exacto_y_rechaza_un_ms_menos() {
    let (service, repo) = setup();
    assert!(matches!(
        service.register_lap(lap("mapache", MIN_LAP_MS)).await,
        Ok(Registration::Created(_))
    ));
    for ms in [MIN_LAP_MS - 1, 0, -5] {
        assert_eq!(
            service.register_lap(lap("mapache", ms)).await,
            Err(RaceError::LapTooFast { lap_ms: ms })
        );
    }
    assert_eq!(repo.len(), 1);
}

#[tokio::test]
async fn reintentar_la_misma_vuelta_no_la_duplica() {
    let (service, repo) = setup();
    let mut l = lap("mapache", 52_000);
    // Más precisión de la que guarda la base: el reintento debe seguir siendo igual.
    l.recorded_at = DateTime::from_timestamp(1_800_000_000, 123_456_789).unwrap();
    let Ok(Registration::Created(first)) = service.register_lap_at(l.clone(), at(1)).await else {
        panic!("debía crearse");
    };
    // El duplicado devuelve la original, con su hora de recepción intacta.
    assert_eq!(
        service.register_lap_at(l, at(99)).await,
        Ok(Registration::Duplicate(first))
    );
    assert_eq!(repo.len(), 1);
}

#[tokio::test]
async fn reusar_un_id_con_otros_datos_es_conflicto() {
    let (service, repo) = setup();
    let l = lap("mapache", 52_000);
    service.register_lap(l.clone()).await.unwrap();
    let tampered = NewLap {
        lap_ms: 41_000,
        ..l
    };
    assert_eq!(
        service.register_lap(tampered).await,
        Err(RaceError::IdReused)
    );
    assert_eq!(
        repo.laps.lock().unwrap().values().next().unwrap().lap_ms,
        52_000
    );
}

#[tokio::test]
async fn rechaza_identificadores_invalidos() {
    let (service, _) = setup();
    for bad in ["", "Con Mayúsculas", &"x".repeat(65)] {
        assert_eq!(
            service.register_lap(lap(bad, 50_000)).await,
            Err(RaceError::InvalidKey { field: "driver_id" })
        );
    }
    assert_eq!(
        service.leaderboard(" ", None).await,
        Err(RaceError::InvalidKey { field: "track_id" })
    );
}

#[tokio::test]
async fn una_vuelta_corrupta_no_bloquea_el_lote() {
    let (service, repo) = setup();
    let good = lap("mapache", 50_000);
    let results = service
        .register_batch(vec![
            good.clone(),
            lap("zorro", 12_000),
            good,
            lap("oso", 61_000),
        ])
        .await
        .unwrap();
    assert!(matches!(results[0], Ok(Registration::Created(_))));
    assert_eq!(results[1], Err(RaceError::LapTooFast { lap_ms: 12_000 }));
    assert!(matches!(results[2], Ok(Registration::Duplicate(_))));
    assert!(matches!(results[3], Ok(Registration::Created(_))));
    assert_eq!(repo.len(), 2);
}

#[tokio::test]
async fn si_cae_la_base_el_lote_falla_y_reintentar_es_seguro() {
    let (_, repo) = setup();
    let batch = vec![lap("mapache", 50_000), lap("zorro", 51_000)];
    let broken = RaceService::new(InMemoryRepository {
        fail_after: Some(1),
        ..repo.clone()
    });
    assert!(matches!(
        broken.register_batch(batch.clone()).await,
        Err(RaceError::Repository(_))
    ));
    let results = RaceService::new(repo.clone())
        .register_batch(batch)
        .await
        .unwrap();
    assert!(matches!(results[0], Ok(Registration::Duplicate(_))));
    assert!(matches!(results[1], Ok(Registration::Created(_))));
    assert_eq!(repo.len(), 2);
}

#[tokio::test]
async fn limita_el_tamano_del_lote() {
    let (service, repo) = setup();
    let batch = vec![lap("mapache", 50_000); MAX_BATCH + 1];
    assert_eq!(
        service.register_batch(batch).await,
        Err(RaceError::BatchTooLarge {
            size: MAX_BATCH + 1
        })
    );
    assert_eq!(repo.len(), 0);
}

#[tokio::test]
async fn clasifica_por_mejor_vuelta_con_puntos_y_desempate() {
    let (service, _) = setup();
    for (driver, ms, t) in [
        ("mapache", 60_000, 1),
        ("mapache", 48_000, 2), // solo cuenta su mejor vuelta
        ("zorro", 47_000, 3),
        ("oso", 48_000, 4), // empata con mapache, pero llegó después
    ] {
        service
            .register_lap_at(lap(driver, ms), at(t))
            .await
            .unwrap();
    }
    let board = service.leaderboard("villa-nevada", None).await.unwrap();
    let rows: Vec<_> = board
        .entries
        .iter()
        .map(|e| {
            (
                e.position,
                e.best.driver_id.as_str(),
                e.best.lap_ms,
                e.points,
            )
        })
        .collect();
    assert_eq!(
        rows,
        [
            (1, "zorro", 47_000, 25),
            (2, "mapache", 48_000, 18),
            (3, "oso", 48_000, 15)
        ]
    );
    assert!(
        service
            .leaderboard("otro", None)
            .await
            .unwrap()
            .entries
            .is_empty()
    );
}

#[tokio::test]
async fn updated_after_filtra_sin_alterar_posicion_ni_puntos() {
    let (service, _) = setup();
    service
        .register_lap_at(lap("zorro", 47_000), at(10))
        .await
        .unwrap();
    service
        .register_lap_at(lap("mapache", 50_000), at(20))
        .await
        .unwrap();

    let board = service
        .leaderboard_at("villa-nevada", Some(at(10)), at(30))
        .await
        .unwrap();
    assert_eq!(board.entries.len(), 1);
    let e = &board.entries[0];
    assert_eq!(
        (e.best.driver_id.as_str(), e.position, e.points),
        ("mapache", 2, 18)
    );
    assert_eq!(board.next_cursor, at(25));
}
