use std::collections::HashMap;
use std::sync::Arc;
use std::sync::Mutex;
use once_cell::sync::Lazy;
use tokio::time::{sleep, Duration};
use crate::services::stock_data_service::fetch_latest_price;
use crate::db::get_db_pool;
use crate::utils::error::Result;

#[derive(Debug, Clone, serde::Serialize, specta::Type)]
pub struct CachedPrice {
    pub price: f64,
    pub timestamp: String,
    pub stock_name: String,
}

pub static PRICE_CACHE: Lazy<Arc<Mutex<HashMap<String, CachedPrice>>>> =
    Lazy::new(|| Arc::new(Mutex::new(HashMap::new())));

/// 启动后台定时刷新任务（每10秒刷新持仓价格）
pub fn spawn_price_cache_refresher() {
    tokio::spawn(async {
        sleep(Duration::from_secs(3)).await;
        loop {
            if let Ok(updated) = refresh_cache_once().await {
                tracing::debug!("价格缓存刷新完成，更新 {} 只股票", updated);
            }
            sleep(Duration::from_secs(10)).await;
        }
    });
}

/// 执行一次价格刷新
async fn refresh_cache_once() -> Result<usize> {
    let pool = match get_db_pool() {
        Ok(p) => p,
        Err(e) => {
            tracing::warn!("获取数据库连接失败: {}", e);
            return Ok(0);
        }
    };

    let positions: Vec<(String, String)> = match sqlx::query_as(
        "SELECT stock_code, stock_name FROM positions ORDER BY created_at"
    )
    .fetch_all(pool)
    .await
    {
        Ok(rows) => rows,
        Err(e) => {
            tracing::warn!("查询持仓失败: {}", e);
            return Ok(0);
        }
    };

    let mut updated = 0;
    let cache = PRICE_CACHE.clone();

    for (stock_code, stock_name) in positions {
        match fetch_latest_price(&stock_code).await {
            Ok(price) if price > 0.0 => {
                let now = chrono::Local::now().format("%H:%M:%S").to_string();
                cache.lock().unwrap().insert(stock_code.clone(), CachedPrice {
                    price,
                    timestamp: now,
                    stock_name,
                });
                // 同步写回数据库
                sqlx::query(
                    "UPDATE positions SET current_price = ?, updated_at = CURRENT_TIMESTAMP WHERE stock_code = ?"
                )
                .bind(price)
                .bind(&stock_code)
                .execute(pool)
                .await
                .ok();

                sqlx::query(
                    "UPDATE trade_sets SET current_price = ?, updated_at = CURRENT_TIMESTAMP WHERE stock_code = ? AND status = 'OPEN'"
                )
                .bind(price)
                .bind(&stock_code)
                .execute(pool)
                .await
                .ok();

                updated += 1;
            }
            Err(e) => {
                tracing::warn!("获取价格失败 {}: {}", stock_code, e);
            }
            _ => {}
        }
    }

    Ok(updated)
}

/// 读取当前所有缓存价格
pub fn get_all_prices() -> HashMap<String, CachedPrice> {
    PRICE_CACHE.lock().unwrap().clone()
}

/// 刷新所有持仓股票的价格并更新到数据库（保留旧接口兼容）
pub async fn refresh_all_position_prices() -> Result<usize> {
    refresh_cache_once().await
}
