use crate::services::price_cache_service::{get_all_prices, refresh_all_position_prices, CachedPrice};
use crate::utils::error::Result;
use std::collections::HashMap;

/// 读取当前的所有缓存价格（前端轮询接口）
#[tauri::command]
pub fn get_cached_prices() -> HashMap<String, CachedPrice> {
    get_all_prices()
}

/// 刷新所有持仓股票的最新价格（保留兼容接口）
#[tauri::command]
pub async fn refresh_all_stock_prices() -> Result<usize> {
    refresh_all_position_prices().await
}
