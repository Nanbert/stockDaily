use crate::db::models::{TradeSet, TradeSetOperation};
use crate::db::get_db_pool;
use crate::services::trade_set_service::{BatchPnlResult, TradeSetService, TradeSetPnl};
use crate::utils::error::Result;

/// 获取所有完整交易
#[tauri::command]
pub async fn get_all_trade_sets(status: Option<String>) -> Result<Vec<TradeSet>> {
    let pool = get_db_pool()?;
    TradeSetService::get_all_sets(pool, status.as_deref()).await
}

/// 获取单个完整交易详情
#[tauri::command]
pub async fn get_trade_set_by_id(id: i64) -> Result<(TradeSet, Vec<TradeSetOperation>)> {
    let pool = get_db_pool()?;
    let set = TradeSetService::get_set_by_id(pool, id).await?;
    let operations = TradeSetService::get_operations_by_set_id(pool, id).await?;
    Ok((set, operations))
}

/// 获取股票的进行中交易
#[tauri::command]
pub async fn get_open_trade_set_by_stock(stock_code: String) -> Result<Option<TradeSet>> {
    let pool = get_db_pool()?;
    TradeSetService::get_open_set_by_stock(pool, &stock_code).await
}

/// 计算交易集的实时盈亏（统一接口，避免前端重复计算）
#[tauri::command]
pub async fn calculate_trade_set_pnl(id: i64) -> Result<TradeSetPnl> {
    let pool = get_db_pool()?;
    TradeSetService::calculate_real_time_pnl(pool, id).await
}

/// 批量计算多个交易集的实时盈亏（用于列表页，减少API调用次数）
#[tauri::command]
pub async fn batch_calculate_trade_set_pnl(ids: Vec<i64>) -> Result<Vec<BatchPnlResult>> {
    let pool = get_db_pool()?;
    TradeSetService::batch_calculate_pnl(pool, &ids).await
}
