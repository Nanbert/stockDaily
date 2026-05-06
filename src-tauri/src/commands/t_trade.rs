use crate::db::models::{TTradePair, TPairWithDetail};
use crate::db::get_db_pool;
use crate::services::t_trade_service;
use crate::utils::error::Result;

#[tauri::command]
pub async fn get_t_trade_pairs(stock_code: Option<String>) -> Result<Vec<TTradePair>> {
    let pool = get_db_pool()?;
    t_trade_service::get_t_trade_pairs(pool, stock_code).await
}

#[tauri::command]
pub async fn get_t_trade_pairs_by_set(id: i64) -> Result<Vec<TPairWithDetail>> {
    let pool = get_db_pool()?;
    t_trade_service::get_t_trade_pairs_by_set(pool, id).await
}

#[tauri::command]
pub async fn create_t_pair(
    stock_code: String,
    buy_trade_id: i64,
    sell_trade_id: i64,
    notes: Option<String>,
) -> Result<TTradePair> {
    let pool = get_db_pool()?;
    t_trade_service::create_t_pair(pool, &stock_code, buy_trade_id, sell_trade_id, notes).await
}

#[tauri::command]
pub async fn delete_t_pair(pair_id: i64) -> Result<()> {
    let pool = get_db_pool()?;
    t_trade_service::delete_t_pair(pool, pair_id).await
}
