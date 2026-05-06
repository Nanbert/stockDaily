use crate::services::price_cache_service::{
    refresh_all_position_prices, clear_price_cache, get_cache_stats
};
use crate::utils::error::Result;

/// 获取股票最新价格（使用新浪财经API）
/// 已弃用，统一使用 price_cache_service
#[tauri::command]
pub async fn get_stock_price(_stock_code: &str) -> Result<Option<f64>> {
    Ok(None)
}

/// 刷新所有持仓股票的最新价格（从真实API获取，更新数据库，带缓存）
/// 返回：成功更新的股票数量
#[tauri::command]
pub async fn refresh_all_stock_prices() -> Result<usize> {
    refresh_all_position_prices().await
}

/// 清除价格缓存
#[tauri::command]
pub fn clear_stock_price_cache() -> Result<()> {
    clear_price_cache()
}

/// 获取缓存统计信息（用于调试）
#[tauri::command]
pub fn get_stock_price_cache_stats() -> Result<(usize, String)> {
    get_cache_stats()
}
