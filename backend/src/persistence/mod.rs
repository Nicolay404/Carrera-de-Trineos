//! CAPA DE PERSISTENCIA: la única que habla SQL.
//!
//! Traduce entre filas y tipos del negocio. No decide qué vuelta es válida, ni
//! quién gana, ni cuántos puntos recibe.

mod pg_race_repository;

pub use pg_race_repository::PgRaceRepository;
