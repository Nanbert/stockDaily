use crate::db::models::{CreateSignalDto, RiskAlert, StockSignal};
use crate::db::get_db_pool;
use crate::services::signal_service;
use crate::utils::error::Result;

#[tauri::command]
pub async fn create_signal(dto: CreateSignalDto) -> Result<StockSignal> {
    let pool = get_db_pool()?;
    signal_service::create_signal(pool, dto).await
}

#[tauri::command]
pub async fn get_signals(
    stock_code: Option<String>,
    start_date: Option<String>,
    end_date: Option<String>,
    category: Option<String>,
) -> Result<Vec<StockSignal>> {
    let pool = get_db_pool()?;
    signal_service::get_signals(pool, stock_code, start_date, end_date, category).await
}

#[tauri::command]
pub async fn delete_signal(signal_id: i64) -> Result<()> {
    let pool = get_db_pool()?;
    signal_service::delete_signal(pool, signal_id).await
}

#[tauri::command]
pub async fn calculate_risk_score(stock_code: String) -> Result<RiskAlert> {
    let pool = get_db_pool()?;
    signal_service::calculate_risk_score(pool, &stock_code).await
}

#[tauri::command]
pub async fn get_risk_alerts() -> Result<Vec<RiskAlert>> {
    let pool = get_db_pool()?;
    signal_service::get_risk_alerts(pool).await
}

#[tauri::command]
pub async fn acknowledge_alert(alert_id: i64) -> Result<()> {
    let pool = get_db_pool()?;
    signal_service::acknowledge_alert(pool, alert_id).await
}
