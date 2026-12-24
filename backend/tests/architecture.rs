//! Convierte las reglas de dependencia entre capas en una prueba que falla.

use std::{fs, path::Path};

fn assert_layer_never_mentions(layer: &str, forbidden: &[&str]) {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("src")
        .join(layer);
    let mut seen = 0;
    for file in fs::read_dir(dir).unwrap() {
        let path = file.unwrap().path();
        for (n, line) in fs::read_to_string(&path).unwrap().lines().enumerate() {
            let code = line.split("//").next().unwrap();
            for word in forbidden {
                assert!(
                    !code.contains(word),
                    "{}:{} usa {word}",
                    path.display(),
                    n + 1
                );
            }
        }
        seen += 1;
    }
    assert!(seen > 0, "no se revisó ningún archivo de {layer}");
}

#[test]
fn business_no_conoce_http_ni_sql() {
    assert_layer_never_mentions(
        "business",
        &[
            "axum",
            "sqlx",
            "serde",
            "crate::presentation",
            "crate::persistence",
        ],
    );
}

#[test]
fn presentation_y_persistence_no_se_conocen() {
    assert_layer_never_mentions("presentation", &["sqlx", "crate::persistence"]);
    assert_layer_never_mentions("persistence", &["axum", "crate::presentation"]);
}
