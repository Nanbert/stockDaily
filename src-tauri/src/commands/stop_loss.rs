//! 止损相关命令

use crate::services::stop_loss::*;
use crate::services::stop_loss_service::StopLossParams;
use crate::services::stock_data_service::get_historical_kline;
use crate::utils::error::Result;
use serde::Serialize;
use serde_json::Value;
use specta::Type;

/// 算法元数据（返回给前端）
#[derive(Debug, Clone, Serialize, Type)]
pub struct AlgorithmInfo {
    pub id: String,
    pub name: String,
    pub description: String,
    pub source: String,
    pub default_params: Value,
}

/// 持仓止损建议
#[derive(Debug, Clone, Serialize, Type)]
pub struct PositionStopLossAdvice {
    pub stock_code: String,
    pub stock_name: String,
    pub current_price: f64,
    pub stop_loss_price: f64,
    pub stop_loss_distance_pct: f64,
    pub is_triggered: bool,
    pub algorithm: String,
}

/// 获取所有可用的止损算法列表
#[tauri::command]
pub async fn get_stop_loss_algorithms() -> Result<Vec<AlgorithmInfo>> {
    let algorithms = get_all_algorithms();
    let mut result = Vec::new();

    for algo in algorithms {
        result.push(AlgorithmInfo {
            id: algo.id().to_string(),
            name: algo.name().to_string(),
            description: algo.description().to_string(),
            source: algo.source().to_string(),
            default_params: serde_json::to_value(algo.default_params()).unwrap_or_default(),
        });
    }

    Ok(result)
}

/// 计算单个算法的完整历史系列（用于图表展示）
#[tauri::command]
pub async fn calculate_stop_loss_series(
    stock_code: String,
    algorithm_id: String,
    lookback_period: Option<usize>,
    multiplier: Option<f64>,
    keep_days: Option<usize>,
    days: Option<u32>,
) -> Result<Vec<crate::services::stop_loss_service::StopLossResult>> {
    let algo = get_algorithm(&algorithm_id).ok_or_else(|| format!("未知算法: {}", algorithm_id))?;
    let prices = get_historical_kline(&stock_code, days.unwrap_or(60)).await?;

    let params = StopLossParams {
        lookback_period: lookback_period.unwrap_or_else(|| algo.default_params().lookback_period),
        multiplier: multiplier.unwrap_or_else(|| algo.default_params().multiplier),
        keep_days: keep_days.unwrap_or_else(|| algo.default_params().keep_days),
    };

    algo.calculate_series(&prices, &params)
}

/// 计算持仓止损建议
#[tauri::command]
pub async fn get_all_position_stop_loss(
    algorithm: Option<String>,
    lookback_days: Option<usize>,
    multiplier: Option<f64>,
    keep_days: Option<usize>,
) -> Result<Vec<PositionStopLossAdvice>> {
    use crate::services::position_service;
    use crate::db::get_db_pool;

    let algo_id = algorithm.as_deref().unwrap_or("safety_zone");
    let algo = get_algorithm(algo_id).ok_or_else(|| format!("未知算法: {}", algo_id))?;

    let pool = get_db_pool()?;
    let positions = position_service::get_positions(pool).await?;

    let params = StopLossParams {
        lookback_period: lookback_days.unwrap_or_else(|| algo.default_params().lookback_period),
        multiplier: multiplier.unwrap_or_else(|| algo.default_params().multiplier),
        keep_days: keep_days.unwrap_or_else(|| algo.default_params().keep_days),
    };

    let mut advices = Vec::new();

    for position in positions {
        match get_historical_kline(&position.stock_code, 60).await {
            Ok(prices) if !prices.is_empty() => {
                if let Ok(stop_loss_price) = algo.calculate(&prices, &params) {
                    if stop_loss_price > 0.0 {
                        let current_price = position.current_price.unwrap_or(position.avg_cost);
                        let stop_loss_distance_pct = if current_price > 0.0 {
                            (current_price - stop_loss_price) / current_price * 100.0
                        } else {
                            0.0
                        };
                        let is_triggered = current_price <= stop_loss_price;

                        advices.push(PositionStopLossAdvice {
                            stock_code: position.stock_code,
                            stock_name: position.stock_name,
                            current_price,
                            stop_loss_price,
                            stop_loss_distance_pct,
                            is_triggered,
                            algorithm: algo.name().to_string(),
                        });
                    }
                }
            }
            Err(e) => {
                tracing::warn!("获取K线失败 {}: {}", position.stock_code, e);
            }
            _ => {}
        }
    }

    Ok(advices)
}
