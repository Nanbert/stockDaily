use crate::db::models::{StrategyResult, StrategySignal, StrategyStockResult, Watchlist};
use crate::db::get_db_pool;
use crate::services::stock_data_service::get_historical_kline_cached;
use crate::services::technical_indicators::algorithms::rsi::calculate_rsi;
use crate::utils::error::Result;
use chrono::Utc;
use sqlx::Row;

// ========== 自选股操作 ==========

#[tauri::command]
pub async fn add_to_watchlist(
    stock_code: String,
    stock_name: String,
    added_reason: Option<String>,
) -> Result<Watchlist> {
    let pool = get_db_pool()?;

    let result = sqlx::query(
        "INSERT INTO watchlists (stock_code, stock_name, added_reason) VALUES (?, ?, ?) RETURNING id, stock_code, stock_name, added_reason, added_at, notes",
    )
    .bind(&stock_code)
    .bind(&stock_name)
    .bind(&added_reason)
    .fetch_one(pool)
    .await;

    match result {
        Ok(row) => Ok(Watchlist {
            id: row.get("id"),
            stock_code: row.get("stock_code"),
            stock_name: row.get("stock_name"),
            added_reason: row.get("added_reason"),
            added_at: row.get("added_at"),
            notes: row.get("notes"),
        }),
        Err(sqlx::Error::Database(e)) if e.to_string().contains("UNIQUE constraint") => {
            Err(crate::utils::error::AppError::Validation(format!(
                "股票 {} 已在自选股中",
                stock_code
            )))
        }
        Err(e) => Err(e.into()),
    }
}

#[tauri::command]
pub async fn remove_from_watchlist(id: i64) -> Result<()> {
    let pool = get_db_pool()?;
    sqlx::query("DELETE FROM watchlists WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

#[tauri::command]
pub async fn get_watchlist() -> Result<Vec<Watchlist>> {
    let pool = get_db_pool()?;
    let items = sqlx::query_as::<_, Watchlist>(
        "SELECT id, stock_code, stock_name, added_reason, added_at, notes FROM watchlists ORDER BY added_at DESC",
    )
    .fetch_all(pool)
    .await?;
    Ok(items)
}

// ========== 策略执行 ==========

#[tauri::command]
pub async fn run_strategy(strategy_name: String) -> Result<StrategyResult> {
    let pool = get_db_pool()?;

    // 获取自选股列表
    let watchlist: Vec<(String, String)> =
        sqlx::query_as("SELECT stock_code, stock_name FROM watchlists")
            .fetch_all(pool)
            .await?;

    if watchlist.is_empty() {
        return Ok(StrategyResult {
            strategy_name: strategy_name.clone(),
            selected_stocks: vec![],
            execution_time: Utc::now().format("%Y-%m-%d %H:%M:%S").to_string(),
            latest_data_date: None,
        });
    }

    // 根据策略类型执行不同的计算逻辑
    let mut results: Vec<StrategyStockResult> = Vec::new();
    let mut latest_date: Option<String> = None;

    for (i, (stock_code, stock_name)) in watchlist.iter().enumerate() {
        let result = match strategy_name.as_str() {
            "momentum" => calculate_momentum_signal(stock_code, stock_name).await,
            "mean_reversion" => calculate_mean_reversion_signal(stock_code, stock_name).await,
            "low_volatility" => calculate_low_volatility_signal(stock_code, stock_name).await,
            _ => continue,
        };

        if let Ok(stock_result) = result {
            // 尝试获取K线数据的最新日期（取第一只股票的K线日期作为基准）
            if latest_date.is_none() {
                if let Ok(klines) = crate::services::stock_data_service::get_historical_kline_cached(stock_code, 1).await {
                    if let Some(last_kline) = klines.last() {
                        latest_date = Some(last_kline.date.clone());
                    }
                }
            }
            results.push(stock_result);
        }

        // 请求间隔：第1只后开始延时，每只间隔 200ms，避免API限流
        if i < watchlist.len() - 1 {
            tokio::time::sleep(tokio::time::Duration::from_millis(200)).await;
        }
    }

    // 排序：BUY信号优先，然后按信号强度
    results.sort_by(|a, b| {
        let type_order = match (a.signal_type.as_str(), b.signal_type.as_str()) {
            ("BUY", "BUY") => std::cmp::Ordering::Equal,
            ("BUY", _) => std::cmp::Ordering::Less,
            (_, "BUY") => std::cmp::Ordering::Greater,
            _ => std::cmp::Ordering::Equal,
        };
        if type_order != std::cmp::Ordering::Equal {
            type_order
        } else {
            b.signal_strength
                .partial_cmp(&a.signal_strength)
                .unwrap_or(std::cmp::Ordering::Equal)
        }
    });

    // 计算权重（简单的等权重）
    let buy_count = results.iter().filter(|r| r.signal_type == "BUY").count();
    if buy_count > 0 {
        let weight_per_stock = 1.0 / buy_count as f64;
        for r in &mut results {
            if r.signal_type == "BUY" {
                r.weight = weight_per_stock;
            }
        }
    }

    // 保存信号到数据库
    for result in &results {
        use serde_json::json;
        let factor_values = match strategy_name.as_str() {
            "momentum" => json!({ "momentum": result.momentum.unwrap_or(0.0) }).to_string(),
            "mean_reversion" => json!({ "rsi": result.rsi.unwrap_or(50.0) }).to_string(),
            "low_volatility" => json!({ "volatility": result.volatility.unwrap_or(0.0) }).to_string(),
            _ => "{}".to_string(),
        };

        sqlx::query(
            "INSERT INTO strategy_signals (strategy_name, stock_code, stock_name, signal_type, signal_strength, weight, factor_values) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&strategy_name)
        .bind(&result.stock_code)
        .bind(&result.stock_name)
        .bind(&result.signal_type)
        .bind(result.signal_strength)
        .bind(result.weight)
        .bind(factor_values)
        .execute(pool)
        .await?;
    }

    Ok(StrategyResult {
        strategy_name,
        selected_stocks: results,
        execution_time: Utc::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        latest_data_date: latest_date,
    })
}

// ========== 策略信号获取 ==========

#[tauri::command]
pub async fn get_strategy_signals(limit: Option<i64>) -> Result<Vec<StrategySignal>> {
    let pool = get_db_pool()?;
    let limit = limit.unwrap_or(50);

    let signals = sqlx::query_as::<_, StrategySignal>(
        "SELECT id, strategy_name, stock_code, stock_name, signal_type, signal_strength, weight, generated_at, is_viewed FROM strategy_signals ORDER BY generated_at DESC LIMIT ?",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;

    Ok(signals)
}

#[tauri::command]
pub async fn mark_signal_viewed(id: i64) -> Result<()> {
    let pool = get_db_pool()?;
    sqlx::query("UPDATE strategy_signals SET is_viewed = 1 WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

// ========== 具体策略实现 ==========

/// 动量策略：计算60日价格动量
async fn calculate_momentum_signal(stock_code: &str, stock_name: &str) -> Result<StrategyStockResult> {
    // 获取60+1天数据用于计算动量
    let klines = get_historical_kline_cached(stock_code, 61).await?;

    if klines.len() < 2 {
        return Ok(StrategyStockResult {
            stock_code: stock_code.to_string(),
            stock_name: stock_name.to_string(),
            weight: 0.0,
            signal_type: "HOLD".to_string(),
            signal_strength: 0.0,
            momentum: Some(0.0),
            rsi: None,
            volatility: None,
        });
    }

    // 计算动量 = (最新收盘价 - 60日前收盘价) / 60日前收盘价
    let first_close = klines.first().unwrap().close;
    let last_close = klines.last().unwrap().close;
    let momentum = if first_close > 0.0 {
        (last_close - first_close) / first_close
    } else {
        0.0
    };

    // 信号规则：动量 > 10% 为 BUY，< -10% 为 SELL，否则 HOLD
    let (signal_type, signal_strength) = if momentum > 0.10 {
        ("BUY".to_string(), momentum.min(0.5) + 0.5) // 映射到 0.6-1.0
    } else if momentum < -0.10 {
        ("SELL".to_string(), (-momentum).min(0.5) + 0.5)
    } else {
        ("HOLD".to_string(), momentum.abs() * 5.0) // 映射到 0-0.5
    };

    Ok(StrategyStockResult {
        stock_code: stock_code.to_string(),
        stock_name: stock_name.to_string(),
        weight: 0.0,
        signal_type,
        signal_strength,
        momentum: Some(momentum),
        rsi: None,
        volatility: None,
    })
}

/// 均值回归策略：RSI超卖时买入
async fn calculate_mean_reversion_signal(
    stock_code: &str,
    stock_name: &str,
) -> Result<StrategyStockResult> {
    // 获取足够的K线数据
    let klines = get_historical_kline_cached(stock_code, 60).await?;

    if klines.len() < 14 {
        return Ok(StrategyStockResult {
            stock_code: stock_code.to_string(),
            stock_name: stock_name.to_string(),
            weight: 0.0,
            signal_type: "HOLD".to_string(),
            signal_strength: 0.0,
            momentum: None,
            rsi: Some(50.0),
            volatility: None,
        });
    }

    // 计算 RSI
    let prices: Vec<f64> = klines.iter().map(|k| k.close).collect();
    let rsi = calculate_rsi(&prices, 14);
    let current_rsi = rsi.last().copied().unwrap_or(50.0);

    // 计算动量过滤（20日）
    let momentum = if prices.len() >= 20 {
        let first = prices[prices.len() - 20];
        let last = prices[prices.len() - 1];
        (last - first) / first
    } else {
        0.0
    };

    // 信号规则：
    // RSI < 30 且 动量在 -20% 到 0% 之间 → BUY（超卖且未极端下跌）
    // RSI > 70 → SELL（超买）
    let (signal_type, signal_strength) = if current_rsi < 30.0 && momentum > -0.20 && momentum < 0.0 {
        let strength = ((30.0 - current_rsi) / 30.0).min(1.0); // RSI越低强度越高
        ("BUY".to_string(), strength)
    } else if current_rsi > 70.0 {
        let strength = ((current_rsi - 70.0) / 30.0).min(1.0); // RSI越高强度越高
        ("SELL".to_string(), strength)
    } else {
        let strength = if current_rsi < 50.0 {
            current_rsi / 50.0 * 0.5
        } else {
            (100.0 - current_rsi) / 50.0 * 0.5
        };
        ("HOLD".to_string(), strength)
    };

    Ok(StrategyStockResult {
        stock_code: stock_code.to_string(),
        stock_name: stock_name.to_string(),
        weight: 0.0,
        signal_type,
        signal_strength,
        momentum: Some(momentum),
        rsi: Some(current_rsi),
        volatility: None,
    })
}

/// 低波动策略：选择波动率最低的股票
async fn calculate_low_volatility_signal(
    stock_code: &str,
    stock_name: &str,
) -> Result<StrategyStockResult> {
    let klines = get_historical_kline_cached(stock_code, 60).await?;

    if klines.len() < 10 {
        return Ok(StrategyStockResult {
            stock_code: stock_code.to_string(),
            stock_name: stock_name.to_string(),
            weight: 0.0,
            signal_type: "HOLD".to_string(),
            signal_strength: 0.0,
            momentum: None,
            rsi: None,
            volatility: Some(0.0),
        });
    }

    // 计算日收益率波动率（年化）
    let mut returns = Vec::new();
    for i in 1..klines.len() {
        let ret = (klines[i].close - klines[i - 1].close) / klines[i - 1].close;
        returns.push(ret);
    }

    let mean_ret = returns.iter().sum::<f64>() / returns.len() as f64;
    let variance = returns.iter().map(|r| (r - mean_ret).powi(2)).sum::<f64>() / returns.len() as f64;
    let daily_vol = variance.sqrt();
    let annual_vol = daily_vol * 252.0_f64.sqrt(); // 年化波动率

    // 信号规则：年化波动率 < 15% 为 BUY，> 40% 为 SELL（风险高）
    let (signal_type, signal_strength) = if annual_vol < 0.15 {
        let strength = (1.0 - annual_vol / 0.15).min(1.0).max(0.0); // 波动率越低强度越高
        ("BUY".to_string(), strength)
    } else if annual_vol > 0.40 {
        let strength = ((annual_vol - 0.40) / 0.20).min(1.0).max(0.0); // 波动率越高强度越高
        ("SELL".to_string(), strength)
    } else {
        let strength = if annual_vol < 0.275 {
            (annual_vol - 0.15) / 0.125 * 0.5
        } else {
            (0.40 - annual_vol) / 0.125 * 0.5
        };
        ("HOLD".to_string(), strength.max(0.0))
    };

    Ok(StrategyStockResult {
        stock_code: stock_code.to_string(),
        stock_name: stock_name.to_string(),
        weight: 0.0,
        signal_type,
        signal_strength,
        momentum: None,
        rsi: None,
        volatility: Some(annual_vol),
    })
}
