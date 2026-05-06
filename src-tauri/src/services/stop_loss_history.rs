//! 止损历史数据管理服务
//! 负责计算、保存和查询止损历史记录

use crate::db::get_db_pool;
use crate::services::price_cache_service::get_stock_historical_data;
use crate::services::stop_loss::*;
use crate::services::stop_loss_service::PriceBar;
use crate::utils::error::Result;
use serde::Serialize;
use specta::Type;
use sqlx::Row;
use std::sync::Arc;

/// 单条止损历史记录
#[derive(Debug, Clone, Serialize, Type)]
pub struct StopLossHistory {
    pub id: i64,
    pub stock_code: String,
    pub algorithm_id: String,
    pub algorithm_name: Option<String>,
    pub calc_date: String,
    pub current_price: f64,
    pub stop_loss_price: f64,
    pub is_triggered: bool,
    pub created_at: String,
}

/// 计算并保存一只股票的所有算法的止损历史
pub async fn calculate_and_save_history(stock_code: &str, days: u32) -> Result<usize> {
    let prices = get_stock_historical_data(stock_code, days).await?;
    if prices.is_empty() {
        return Ok(0);
    }

    let algorithms = get_all_algorithms();
    let mut saved_count = 0;

    for algo in algorithms {
        saved_count += save_algorithm_history(stock_code, &prices, &algo).await?;
    }

    Ok(saved_count)
}

/// 计算并保存单个算法的历史数据
async fn save_algorithm_history(
    stock_code: &str,
    prices: &[PriceBar],
    algo: &Arc<dyn StopLossAlgorithm>,
) -> Result<usize> {
    let params = algo.default_params();
    let series = algo.calculate_series(prices, &params)?;

    let pool = get_db_pool()?;
    let mut count = 0;

    for (_i, result) in series.iter().enumerate() {
        if result.final_stop_loss <= 0.0 {
            continue;
        }

        let is_triggered = result.current_low <= result.final_stop_loss;
        let params_json = serde_json::to_string(&params).unwrap_or_default();

        let result = sqlx::query(
            "INSERT OR IGNORE INTO stop_loss_history
             (stock_code, algorithm_id, calc_date, current_price, stop_loss_price, is_triggered, params)
             VALUES (?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(stock_code)
        .bind(algo.id())
        .bind(&result.date)
        .bind(result.current_low)
        .bind(result.final_stop_loss)
        .bind(is_triggered)
        .bind(params_json)
        .execute(pool)
        .await;

        if let Ok(r) = result {
            count += r.rows_affected();
        }
    }

    Ok(count as usize)
}

/// 获取一只股票的所有算法止损历史
pub async fn get_history_by_stock(stock_code: &str, limit: i32) -> Result<Vec<StopLossHistory>> {
    let pool = get_db_pool()?;

    let rows = sqlx::query(
        "SELECT h.*, a.name as algorithm_name
         FROM stop_loss_history h
         LEFT JOIN stop_loss_algorithms a ON h.algorithm_id = a.id
         WHERE h.stock_code = ?
         ORDER BY h.calc_date DESC
         LIMIT ?"
    )
    .bind(stock_code)
    .bind(limit)
    .fetch_all(pool)
    .await;

    match rows {
        Ok(rows) => {
            let mut history = Vec::new();
            for row in rows {
                history.push(StopLossHistory {
                    id: row.try_get("id").unwrap_or(0),
                    stock_code: row.try_get("stock_code").unwrap_or_default(),
                    algorithm_id: row.try_get("algorithm_id").unwrap_or_default(),
                    algorithm_name: row.try_get("algorithm_name").ok(),
                    calc_date: row.try_get("calc_date").unwrap_or_default(),
                    current_price: row.try_get("current_price").unwrap_or(0.0),
                    stop_loss_price: row.try_get("stop_loss_price").unwrap_or(0.0),
                    is_triggered: row.try_get("is_triggered").unwrap_or(false),
                    created_at: row.try_get("created_at").unwrap_or_default(),
                });
            }
            Ok(history)
        }
        Err(e) => Err(e.to_string().into()),
    }
}

/// 获取一只股票的最新止损价（所有算法）
pub async fn get_latest_stop_loss(stock_code: &str) -> Result<Vec<StopLossHistory>> {
    let pool = get_db_pool()?;

    let rows = sqlx::query(
        "SELECT h.*, a.name as algorithm_name
         FROM stop_loss_history h
         LEFT JOIN stop_loss_algorithms a ON h.algorithm_id = a.id
         WHERE h.stock_code = ?
         AND h.calc_date = (SELECT MAX(calc_date) FROM stop_loss_history WHERE stock_code = ?)
         ORDER BY h.algorithm_id"
    )
    .bind(stock_code)
    .bind(stock_code)
    .fetch_all(pool)
    .await;

    match rows {
        Ok(rows) => {
            let mut history = Vec::new();
            for row in rows {
                history.push(StopLossHistory {
                    id: row.try_get("id").unwrap_or(0),
                    stock_code: row.try_get("stock_code").unwrap_or_default(),
                    algorithm_id: row.try_get("algorithm_id").unwrap_or_default(),
                    algorithm_name: row.try_get("algorithm_name").ok(),
                    calc_date: row.try_get("calc_date").unwrap_or_default(),
                    current_price: row.try_get("current_price").unwrap_or(0.0),
                    stop_loss_price: row.try_get("stop_loss_price").unwrap_or(0.0),
                    is_triggered: row.try_get("is_triggered").unwrap_or(false),
                    created_at: row.try_get("created_at").unwrap_or_default(),
                });
            }
            Ok(history)
        }
        Err(e) => Err(e.to_string().into()),
    }
}

/// 批量更新所有持仓股票的止损数据
pub async fn refresh_all_positions() -> Result<(usize, usize)> {
    let pool = get_db_pool()?;

    // 获取所有持仓股票
    let positions: Vec<(String,)> = sqlx::query_as(
        "SELECT DISTINCT stock_code FROM positions ORDER BY stock_code"
    )
    .fetch_all(pool)
    .await
    ?;

    let mut total_stocks = 0;
    let mut total_records = 0;

    for (stock_code,) in positions {
        match calculate_and_save_history(&stock_code, 60).await {
            Ok(count) => {
                total_stocks += 1;
                total_records += count;
            }
            Err(e) => {
                tracing::warn!("更新止损数据失败 {}: {}", stock_code, e);
            }
        }
    }

    Ok((total_stocks, total_records))
}
