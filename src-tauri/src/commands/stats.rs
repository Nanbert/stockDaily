use crate::db::models::{BasicStats, EquityPoint};
use crate::db::get_db_pool;
use crate::services::stats_service;
use crate::utils::error::Result;

#[tauri::command]
pub async fn get_basic_stats(start_date: Option<String>, end_date: Option<String>) -> Result<BasicStats> {
    let pool = get_db_pool()?;
    stats_service::get_basic_stats(pool, start_date, end_date).await
}

#[tauri::command]
pub async fn get_monthly_pnl() -> Result<Vec<(String, f64)>> {
    let pool = get_db_pool()?;
    stats_service::get_monthly_pnl(pool).await
}

#[tauri::command]
pub async fn get_equity_curve(start_date: Option<String>, end_date: Option<String>) -> Result<Vec<EquityPoint>> {
    let pool = get_db_pool()?;
    stats_service::get_equity_curve(pool, start_date, end_date).await
}
