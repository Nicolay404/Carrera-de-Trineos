FROM rust:1-slim-bookworm AS build
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
# Compila primero solo las dependencias: esa capa se reutiliza mientras no cambien.
RUN mkdir src && echo 'fn main() {}' > src/main.rs && touch src/lib.rs \
    && cargo build --release --locked && rm -rf src
COPY migrations ./migrations
COPY src ./src
RUN touch src/main.rs src/lib.rs && cargo build --release --locked

FROM debian:bookworm-slim
RUN useradd --system --no-create-home app
COPY --from=build /app/target/release/carreras-trineos-backend /usr/local/bin/backend
USER app
EXPOSE 8080
CMD ["backend"]
