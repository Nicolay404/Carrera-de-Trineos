//! Backend de "Carreras de Trineos" en tres capas.
//!
//! La dependencia siempre apunta hacia el negocio:
//! `presentation → business ← persistence`.
//! `main.rs` es el único lugar que conoce las tres y las conecta.

pub mod business;
pub mod persistence;
pub mod presentation;
