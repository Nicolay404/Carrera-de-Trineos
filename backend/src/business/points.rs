/// Puntos estilo F1 del 1.º al 10.º lugar.
///
/// Es negocio y no SQL ni JSON: es el reglamento del campeonato, y debe dar lo
/// mismo sin importar de dónde salgan los tiempos ni quién los consulte.
const POINTS: [u32; 10] = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

/// `position` empieza en 1. Del 11.º en adelante no se puntúa.
pub fn points_for_position(position: usize) -> u32 {
    position
        .checked_sub(1)
        .and_then(|i| POINTS.get(i))
        .copied()
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tabla_f1_completa() {
        let all: Vec<u32> = (1..=11).map(points_for_position).collect();
        assert_eq!(all, [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0]);
        assert_eq!(points_for_position(0), 0);
    }
}
