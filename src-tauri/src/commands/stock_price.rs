use crate::services::price_cache_service::refresh_all_position_prices;
use crate::utils::error::Result;

/// 刷新所有持仓股票的最新价格（从真实API获取，更新数据库，带缓存）
/// 返回：成功更新的股票数量
#[tauri::command]
pub async fn refresh_all_stock_prices() -> Result<usize> {
    refresh_all_position_prices().await
}
