use sqlx::SqlitePool;
use std::sync::OnceLock;
use crate::utils::error::Result;

pub mod models;
pub mod queries;
pub mod dao;

static DB_POOL: OnceLock<SqlitePool> = OnceLock::new();

pub async fn init_db_pool(db_path: &str) -> Result<()> {
    let pool = sqlx::sqlite::SqlitePoolOptions::new()
        .max_connections(5)
        .connect(&format!("sqlite:{}?mode=rwc", db_path))
        .await?;

    sqlx::migrate!("./migrations").run(&pool).await?;

    DB_POOL
        .set(pool)
        .map_err(|_| "Failed to set DB_POOL".to_string())?;

    Ok(())
}

pub fn get_db_pool() -> Result<&'static SqlitePool> {
    DB_POOL
        .get()
        .ok_or_else(|| "Database pool not initialized".into())
}
