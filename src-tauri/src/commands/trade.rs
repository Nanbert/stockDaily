use crate::db::models::{CreateTradeDto, Trade, UpdateTradeDto};
use crate::db::get_db_pool;
use crate::services::trade_service;
use crate::utils::error::Result;

#[tauri::command]
pub async fn create_trade(dto: CreateTradeDto) -> Result<Trade> {
    let pool = get_db_pool()?;
    trade_service::create_trade(pool, dto).await
}

#[tauri::command]
pub async fn get_trades(
    start_date: Option<String>,
    end_date: Option<String>,
    stock_code: Option<String>,
    page: i64,
    page_size: i64,
) -> Result<(Vec<Trade>, i64)> {
    let pool = get_db_pool()?;
    trade_service::get_trades(pool, start_date, end_date, stock_code, page, page_size).await
}

#[tauri::command]
pub async fn update_trade(id: i64, dto: UpdateTradeDto) -> Result<Trade> {
    let pool = get_db_pool()?;
    trade_service::update_trade(pool, id, dto).await
}

#[tauri::command]
pub async fn delete_trade(id: i64) -> Result<()> {
    let pool = get_db_pool()?;
    trade_service::delete_trade(pool, id).await
}
