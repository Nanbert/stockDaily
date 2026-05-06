use crate::services::stop_loss_service::PriceBar;
use crate::services::stock_data_service::{get_historical_kline, fetch_latest_price};
use crate::db::get_db_pool;
use crate::db::models::TradeStatus;
use crate::utils::error::Result;
use std::collections::HashMap;
use std::sync::Mutex;
use chrono::{DateTime, Utc};
use once_cell::sync::Lazy;

/// 价格缓存项
#[derive(Debug, Clone)]
struct CacheItem {
    latest_price: f64,
    historical_data: Vec<PriceBar>,
    timestamp: DateTime<Utc>,
}

/// 全局价格缓存
static PRICE_CACHE: Lazy<Mutex<HashMap<String, CacheItem>>> = Lazy::new(|| {
    Mutex::new(HashMap::new())
});

/// 缓存有效期（5分钟）
const CACHE_TTL_SECONDS: i64 = 300;

/// 检查缓存是否有效
fn is_cache_valid(item: &CacheItem) -> bool {
    Utc::now().timestamp() - item.timestamp.timestamp() < CACHE_TTL_SECONDS
}

/// 获取单只股票的历史数据（带缓存）
pub async fn get_stock_historical_data(stock_code: &str, days: u32) -> Result<Vec<PriceBar>> {
    // 先检查缓存
    {
        let cache = PRICE_CACHE.lock()?;
        if let Some(item) = cache.get(stock_code) {
            if is_cache_valid(item) && item.historical_data.len() >= days as usize {
                return Ok(item.historical_data.clone());
            }
        }
    }

    // 缓存失效或不存在，从API获取
    let historical_data = get_historical_kline(stock_code, days).await?;

    if historical_data.is_empty() {
        return Ok(Vec::new());
    }

    // 获取最新价格（最后一条数据的收盘价）
    let latest_price = historical_data.last().map(|bar: &PriceBar| bar.close).unwrap_or(0.0);

    // 更新缓存
    {
        let mut cache = PRICE_CACHE.lock()?;
        cache.insert(stock_code.to_string(), CacheItem {
            latest_price,
            historical_data: historical_data.clone(),
            timestamp: Utc::now(),
        });
    }

    Ok(historical_data)
}

/// 刷新所有持仓股票的价格并更新到数据库
/// 返回：成功更新的股票数量
pub async fn refresh_all_position_prices() -> Result<usize> {
    let pool = get_db_pool()?;

    // 获取所有持仓股票
    let positions: Vec<(String, String)> = sqlx::query_as(
        "SELECT stock_code, stock_name FROM positions ORDER BY created_at"
    )
    .fetch_all(pool)
    .await
    ?;

    let mut updated_count = 0;

    // 逐个更新价格 - 直接从API获取最新价格，绕过缓存
    for (stock_code, _stock_name) in positions {
        match fetch_latest_price(&stock_code).await {
            Ok(latest_price) if latest_price > 0.0 => {
                // 更新 positions 表
                sqlx::query(
                    "UPDATE positions SET current_price = ?, updated_at = CURRENT_TIMESTAMP WHERE stock_code = ?"
                )
                .bind(latest_price)
                .bind(&stock_code)
                .execute(pool)
                .await
                ?;

                // 更新 trade_sets 表
                sqlx::query(
                    "UPDATE trade_sets SET current_price = ?, updated_at = CURRENT_TIMESTAMP WHERE stock_code = ? AND status = ?"
                )
                .bind(latest_price)
                .bind(&stock_code)
                .bind(TradeStatus::Open)
                .execute(pool)
                .await
                ?;

                // 同时更新缓存，确保后续操作使用新价格
                {
                    let mut cache = PRICE_CACHE.lock()?;
                    if let Some(item) = cache.get_mut(&stock_code) {
                        item.latest_price = latest_price;
                        item.timestamp = Utc::now();
                    }
                }

                updated_count += 1;
            }
            Err(e) => {
                tracing::warn!("获取价格失败 {}: {}", stock_code, e);
            }
            _ => {}
        }
    }

    Ok(updated_count)
}

/// 清除所有缓存
pub fn clear_price_cache() -> Result<()> {
    let mut cache = PRICE_CACHE.lock()?;
    cache.clear();
    Ok(())
}

/// 获取缓存统计信息
pub fn get_cache_stats() -> Result<(usize, String)> {
    let cache = PRICE_CACHE.lock()?;
    let count = cache.len();

    // 找最早的缓存时间
    let oldest_time = cache.values()
        .map(|item: &CacheItem| item.timestamp)
        .min()
        .map(|t| t.format("%Y-%m-%d %H:%M:%S").to_string())
        .unwrap_or_else(|| "无".to_string());

    Ok((count, oldest_time))
}
