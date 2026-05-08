use crate::db::models::{BasicStats, EquityPoint};
use crate::db::get_db_pool;
use crate::services::stats_service;
use crate::utils::error::Result;

#[tauri::command]
pub async fn get_basic_stats() -> Result<BasicStats> {
    let pool = get_db_pool()?;
    stats_service::get_basic_stats(pool).await
}

#[tauri::command]
pub async fn get_monthly_pnl() -> Result<Vec<(String, f64)>> {
    let pool = get_db_pool()?;
    stats_service::get_monthly_pnl(pool).await
}

#[tauri::command]
pub async fn get_equity_curve() -> Result<Vec<EquityPoint>> {
    let pool = get_db_pool()?;
    stats_service::get_equity_curve(pool).await
}
