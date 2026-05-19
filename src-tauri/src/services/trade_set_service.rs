use crate::bind_opt;
use crate::db::models::{CreateTradeSetDto, TradeSet, TradeSetOperation, TradeType, TradeCategory, TradeWithSet, SignalType};
use crate::db::queries;
use crate::utils::error::{AppError, Result};
use chrono::{Local, NaiveDate};
use serde::{Deserialize, Serialize};
use sqlx::{SqlitePool, SqliteConnection, FromRow, QueryBuilder};

pub struct TradeSetService;

impl TradeSetService {
    /// 获取或创建交易集（使用事务）
    pub async fn get_or_create_set_tx(
        tx: &mut SqliteConnection,
        dto: CreateTradeSetDto,
    ) -> Result<i64> {
        let now = Local::now().to_rfc3339();

        // 检查是否已存在开放的交易集
        let existing = sqlx::query_as::<_, TradeSet>(queries::SQL_GET_OPEN_TRADE_SET_BY_STOCK)
            .bind(&dto.stock_code)
            .fetch_optional(&mut *tx)
            .await?;

        if let Some(set) = existing {
            return Ok(set.id);
        }

        // 创建新交易集
        let id = sqlx::query(
            r#"
            INSERT INTO trade_sets (
                stock_code, stock_name, start_date,
                current_quantity, avg_cost, total_buy_quantity, total_sell_quantity,
                total_buy_amount, total_sell_amount, total_commission, total_stamp_tax,
                total_transfer_fee, net_profit, profit_rate, total_t_pnl, t_count, t_success_count,
                buy_count, sell_count, hold_days, created_at, updated_at
            ) VALUES (?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?)
            "#
        )
        .bind(&dto.stock_code)
        .bind(&dto.stock_name)
        .bind(&dto.start_date)
        .bind(&now)
        .bind(&now)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();

        Ok(id)
    }

    /// 获取所有交易集（支持按状态筛选）
    pub async fn get_all_sets(
        pool: &SqlitePool,
        status: Option<&str>,
    ) -> Result<Vec<TradeSet>> {
        let mut query = QueryBuilder::new(crate::db::queries::SQL_GET_ALL_TRADE_SETS);
        bind_opt!(query, {
            status => " AND status = ",
        });
        query.push(" ORDER BY start_date DESC");

        let sets = query.build_query_as().fetch_all(pool).await?;
        Ok(sets)
    }

    /// 根据ID获取交易集
    pub async fn get_set_by_id(pool: &SqlitePool, set_id: i64) -> Result<TradeSet> {
        let set = sqlx::query_as::<_, TradeSet>(queries::SQL_GET_TRADE_SET_BY_ID)
            .bind(set_id)
            .fetch_one(pool)
            .await?;
        Ok(set)
    }

    /// 根据股票代码获取开放的交易集
    pub async fn get_open_set_by_stock(
        pool: &SqlitePool,
        stock_code: &str,
    ) -> Result<Option<TradeSet>> {
        let set = sqlx::query_as::<_, TradeSet>(queries::SQL_GET_OPEN_TRADE_SET_BY_STOCK)
            .bind(stock_code)
            .fetch_optional(pool)
            .await?;
        Ok(set)
    }

    /// 获取交易集的所有操作记录
    pub async fn get_operations_by_set_id(
        pool: &SqlitePool,
        set_id: i64,
    ) -> Result<Vec<TradeSetOperation>> {
        let ops = sqlx::query_as::<_, TradeSetOperation>(queries::SQL_GET_OPERATIONS_BY_SET_ID)
            .bind(set_id)
            .fetch_all(pool)
            .await?;
        Ok(ops)
    }

    /// 添加操作记录（使用事务）
    pub async fn add_operation_tx(
        tx: &mut SqliteConnection,
        set_id: i64,
        trade: &TradeWithSet,
        category: TradeCategory,
        display_qty: Option<f64>,
    ) -> Result<()> {
        let now = Local::now().to_rfc3339();
        let qty = display_qty.unwrap_or(trade.quantity);
        let amt = qty * trade.price;
        let ratio = if trade.quantity > 0.0 { qty / trade.quantity } else { 1.0 };
        let commission = trade.commission * ratio;
        let stamp_tax = trade.stamp_tax * ratio;
        let transfer_fee = trade.transfer_fee * ratio;

        sqlx::query(
            r#"
            INSERT INTO trade_set_operations (
                trade_set_id, original_trade_id, trade_type, trade_category,
                trade_date, quantity, price, amount,
                commission, stamp_tax, transfer_fee, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(set_id)
        .bind(trade.id)
        .bind(&trade.trade_type)
        .bind(category)
        .bind(&trade.trade_date)
        .bind(qty)
        .bind(trade.price)
        .bind(amt)
        .bind(commission)
        .bind(stamp_tax)
        .bind(transfer_fee)
        .bind(&now)
        .execute(tx)
        .await?;

        Ok(())
    }

    /// 更新交易集统计数据
    pub async fn update_set_stats_tx(tx: &mut SqliteConnection, set_id: i64) -> Result<()> {
        let trades = sqlx::query_as::<_, TradeWithSet>(
            crate::db::queries::SQL_GET_TRADES_BY_SET_ID
        )
        .bind(set_id)
        .fetch_all(&mut *tx)
        .await?;

        let buy_count = trades.iter().filter(|t| t.trade_type == TradeType::Buy).count() as i64;
        let sell_count = trades.iter().filter(|t| t.trade_type == TradeType::Sell).count() as i64;

        let total_buy_qty: f64 = trades.iter().filter(|t| t.trade_type == TradeType::Buy).map(|t| t.quantity).sum();
        let total_sell_qty: f64 = trades.iter().filter(|t| t.trade_type == TradeType::Sell).map(|t| t.quantity).sum();

        let total_buy_amount: f64 = trades.iter().filter(|t| t.trade_type == TradeType::Buy).map(|t| t.amount).sum();
        let total_sell_amount: f64 = trades.iter().filter(|t| t.trade_type == TradeType::Sell).map(|t| t.amount).sum();

        let total_commission: f64 = trades.iter().map(|t| t.commission).sum();
        let total_stamp_tax: f64 = trades.iter().map(|t| t.stamp_tax).sum();
        let total_transfer_fee: f64 = trades.iter().map(|t| t.transfer_fee).sum();

        let current_qty = total_buy_qty - total_sell_qty;

        let unpaired_buys: Vec<_> = trades.iter()
            .filter(|t| t.trade_type == TradeType::Buy && t.unpaired_quantity > 0.0)
            .collect();

        let avg_cost = if !unpaired_buys.is_empty() {
            let total_unpaired_value: f64 = unpaired_buys.iter().map(|t| t.unpaired_quantity * t.price).sum();
            let total_unpaired_qty: f64 = unpaired_buys.iter().map(|t| t.unpaired_quantity).sum();
            if total_unpaired_qty > 0.0 { total_unpaired_value / total_unpaired_qty } else { 0.0 }
        } else {
            0.0
        };

        let t_pnl: (f64,) = sqlx::query_as(
            "SELECT COALESCE(SUM(t_pnl), 0.0) FROM t_trade_pairs WHERE trade_set_id = ?"
        )
        .bind(set_id)
        .fetch_one(&mut *tx)
        .await?;

        let t_count: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM t_trade_pairs WHERE trade_set_id = ?"
        )
        .bind(set_id)
        .fetch_one(&mut *tx)
        .await?;

        let t_success_count: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM t_trade_pairs WHERE trade_set_id = ? AND t_pnl > 0"
        )
        .bind(set_id)
        .fetch_one(&mut *tx)
        .await?;

        let net_profit = total_sell_amount - total_buy_amount - total_commission - total_stamp_tax - total_transfer_fee;
        let profit_rate = if total_buy_amount > 0.0 { net_profit / total_buy_amount } else { 0.0 };

        // start_date = 最早买入日期
        let start_date = trades.iter()
            .filter(|t| t.trade_type == TradeType::Buy)
            .map(|t| &t.trade_date)
            .min()
            .cloned()
            .unwrap_or_else(|| Local::now().format("%Y-%m-%d").to_string());

        // hold_days = start_date 到今天的天数
        let hold_days = NaiveDate::parse_from_str(&start_date, "%Y-%m-%d")
            .map(|d| (Local::now().date_naive() - d).num_days())
            .unwrap_or(0);

        let now = Local::now().to_rfc3339();

        sqlx::query(
            r#"
            UPDATE trade_sets SET
                start_date = ?,
                current_quantity = ?,
                avg_cost = ?,
                total_buy_quantity = ?,
                total_sell_quantity = ?,
                total_buy_amount = ?,
                total_sell_amount = ?,
                total_commission = ?,
                total_stamp_tax = ?,
                total_transfer_fee = ?,
                net_profit = ?,
                profit_rate = ?,
                total_t_pnl = ?,
                t_count = ?,
                t_success_count = ?,
                buy_count = ?,
                sell_count = ?,
                hold_days = ?,
                updated_at = ?
            WHERE id = ?
            "#
        )
        .bind(&start_date)
        .bind(current_qty)
        .bind(avg_cost)
        .bind(total_buy_qty)
        .bind(total_sell_qty)
        .bind(total_buy_amount)
        .bind(total_sell_amount)
        .bind(total_commission)
        .bind(total_stamp_tax)
        .bind(total_transfer_fee)
        .bind(net_profit)
        .bind(profit_rate)
        .bind(t_pnl.0)
        .bind(t_count.0)
        .bind(t_success_count.0)
        .bind(buy_count)
        .bind(sell_count)
        .bind(hold_days)
        .bind(&now)
        .bind(set_id)
        .execute(tx)
        .await?;

        Ok(())
    }

    /// 计算单个交易集的盈亏
    fn calculate_pnl_for_set(set: &TradeSet, current_price: Option<f64>) -> TradeSetPnl {
        let floating_pnl = if current_price.is_some() && set.current_quantity > 0.0 {
            (current_price.unwrap() - set.avg_cost) * set.current_quantity
        } else {
            0.0
        };

        let total_pnl = set.net_profit + current_price.unwrap_or(0.0) * set.current_quantity;

        let total_investment = set.avg_cost * set.current_quantity;

        let yield_rate = if total_investment > 0.0 {
            (total_pnl / total_investment) * 100.0
        } else {
            0.0
        };

        TradeSetPnl {
            hold_fee_ratio: 0.0,
            hold_fee_total: 0.0,
            floating_pnl,
            total_pnl,
            total_investment,
            yield_rate,
        }
    }

    /// 计算交易集的实时盈亏（含做T和手续费分摊）
    pub async fn calculate_real_time_pnl(
        pool: &SqlitePool,
        set_id: i64,
    ) -> Result<TradeSetPnl> {
        let set = sqlx::query_as::<_, TradeSet>(crate::db::queries::SQL_GET_TRADE_SET_BY_ID)
            .bind(set_id)
            .fetch_one(pool)
            .await
            .map_err(|_| AppError::NotFound(format!("Trade set {} not found", set_id)))?;

        let cache = crate::services::price_cache_service::get_all_prices();
        let price = cache.get(&set.stock_code).map(|c| c.price);

        Ok(Self::calculate_pnl_for_set(&set, price))
    }

    /// 批量计算多个交易集的实时盈亏
    pub async fn batch_calculate_pnl(
        pool: &SqlitePool,
        set_ids: &[i64],
    ) -> Result<Vec<BatchPnlResult>> {
        if set_ids.is_empty() {
            return Ok(vec![]);
        }

        let placeholders: Vec<String> = set_ids.iter().map(|_| "?".to_string()).collect();
        let sql = format!(
            "SELECT * FROM trade_sets WHERE id IN ({})",
            placeholders.join(",")
        );

        let mut query = sqlx::query_as::<_, TradeSet>(&sql);
        for &id in set_ids {
            query = query.bind(id);
        }

        let sets = query.fetch_all(pool).await?;

        let cache = crate::services::price_cache_service::get_all_prices();

        let results = sets
            .into_iter()
            .map(|set| {
                let price = cache.get(&set.stock_code).map(|c| c.price);
                let pnl = Self::calculate_pnl_for_set(&set, price);
                BatchPnlResult {
                    trade_set_id: set.id,
                    hold_fee_ratio: pnl.hold_fee_ratio,
                    hold_fee_total: pnl.hold_fee_total,
                    floating_pnl: pnl.floating_pnl,
                    total_pnl: pnl.total_pnl,
                    total_investment: pnl.total_investment,
                    yield_rate: pnl.yield_rate,
                }
            })
            .collect();

        Ok(results)
    }
}

#[derive(Debug, Serialize, Deserialize, FromRow)]
pub struct TradeSetPnl {
    pub hold_fee_ratio: f64,
    pub hold_fee_total: f64,
    pub floating_pnl: f64,
    pub total_pnl: f64,
    pub total_investment: f64,
    pub yield_rate: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchPnlResult {
    pub trade_set_id: i64,
    pub hold_fee_ratio: f64,
    pub hold_fee_total: f64,
    pub floating_pnl: f64,
    pub total_pnl: f64,
    pub total_investment: f64,
    pub yield_rate: f64,
}

// ==================== 技术指标服务 ====================

use super::technical_indicators::INDICATOR_REGISTRY;
use super::technical_indicators::types::IndicatorStatistics;
use super::stock_data_service::get_historical_kline_cached;

/// 计算单个交易集的所有技术指标信号
pub async fn calculate_trade_set_indicators(pool: &SqlitePool, trade_set_id: i64, params: Option<serde_json::Value>) -> Result<Vec<IndicatorStatistics>> {
    // 1. 获取交易集信息
    let trade_set = sqlx::query_as::<_, TradeSet>("SELECT * FROM trade_sets WHERE id = ?")
        .bind(trade_set_id)
        .fetch_one(pool)
        .await
        .map_err(|_| AppError::NotFound(format!("Trade set {} not found", trade_set_id)))?;

    // 2. 获取 K 线数据（180 天足够计算所有指标）
    let klines = match get_historical_kline_cached(&trade_set.stock_code, 180).await {
        Ok(k) if !k.is_empty() => k,
        _ => return Ok(vec![]),
    };

    // 3. 获取所有启用的算法并计算
    let algorithms = INDICATOR_REGISTRY.all_enabled();
    let mut all_stats = Vec::new();
    let mut all_signals = Vec::new();

    for algo in algorithms {
        // 提取该算法的参数
        let algo_params = params.as_ref().and_then(|p| p.get(algo.id()).cloned());
        let signals = algo.calculate(&klines, &trade_set.start_date, algo_params).await;
        let stats = algo.aggregate_signals(&signals);

        all_signals.extend(signals.into_iter().map(|s| (algo.id().to_string(), s)));
        all_stats.push(stats);
    }

    // 4. 保存信号到数据库
    let now = chrono::Local::now().to_rfc3339();
    for (algo_id, signal) in all_signals {
        let value_json = serde_json::to_string(&signal.indicator_value).unwrap_or_default();
        let desc_json = serde_json::to_string(&signal.description).unwrap_or_default();

        // 使用 INSERT OR IGNORE 避免重复
        sqlx::query(
            r#"
            INSERT OR IGNORE INTO trade_set_indicator_signals
            (trade_set_id, algorithm_id, signal_date, signal_type, signal_name, signal_tag, indicator_value, description, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(trade_set_id)
        .bind(algo_id)
        .bind(signal.date)
        .bind(signal.signal_type)
        .bind(signal.signal_name)
        .bind(signal.signal_tag)
        .bind(value_json)
        .bind(desc_json)
        .bind(&now)
        .execute(pool)
        .await?;
    }

    // 5. 更新 trade_sets 表的统计 JSON 字段
    let stats_json = serde_json::to_string(&all_stats).unwrap_or_default();
    sqlx::query("UPDATE trade_sets SET indicator_stats = ? WHERE id = ?")
        .bind(stats_json)
        .bind(trade_set_id)
        .execute(pool)
        .await?;

    Ok(all_stats)
}

/// 获取交易集的技术指标统计结果
pub async fn get_trade_set_indicators(pool: &SqlitePool, trade_set_id: i64) -> Result<Vec<IndicatorStatistics>> {
    // 先尝试从 trade_sets 表获取缓存的统计结果
    let stats_json: Option<String> = sqlx::query_scalar("SELECT indicator_stats FROM trade_sets WHERE id = ?")
        .bind(trade_set_id)
        .fetch_optional(pool)
        .await?
        .flatten();

    if let Some(json) = stats_json {
        if let Ok(stats) = serde_json::from_str(&json) {
            return Ok(stats);
        }
    }

    Ok(vec![])
}

/// 获取交易集的所有技术指标信号历史
pub async fn get_trade_set_indicator_signals(pool: &SqlitePool, trade_set_id: i64) -> Result<Vec<TradeSetIndicatorSignal>> {
    let signals = sqlx::query_as::<_, TradeSetIndicatorSignal>(
        r#"
        SELECT * FROM trade_set_indicator_signals
        WHERE trade_set_id = ?
        ORDER BY signal_date DESC
        "#
    )
    .bind(trade_set_id)
    .fetch_all(pool)
    .await?;

    Ok(signals)
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, specta::Type)]
pub struct TradeSetIndicatorSignal {
    pub id: i64,
    pub trade_set_id: i64,
    pub algorithm_id: String,
    pub signal_date: String,
    pub signal_type: SignalType,
    pub signal_name: String,
    pub signal_tag: String,
    pub indicator_value: Option<String>,
    pub description: Option<String>,
    pub created_at: String,
}


// ==================== 手动信号服务 ====================

/// 创建手动信号
pub async fn create_manual_signal(
    pool: &SqlitePool,
    trade_set_id: i64,
    signal_date: &str,
    signal_type: SignalType,
    signal_name: &str,
    signal_tag: Option<&str>,
    indicator_value: Option<&str>,
    description: Option<&str>,
) -> Result<i64> {
    let now = chrono::Local::now().to_rfc3339();
    let desc_json = description.map(|d| serde_json::to_string(d).unwrap_or_default());
    let tag = signal_tag.unwrap_or("manual_user_input");
    let indicator_val = indicator_value.unwrap_or("{}");

    let id = sqlx::query(
        r#"
        INSERT INTO trade_set_indicator_signals
        (trade_set_id, algorithm_id, signal_date, signal_type, signal_name, signal_tag, indicator_value, description, created_at)
        VALUES (?, 'MANUAL', ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(trade_set_id)
    .bind(signal_date)
    .bind(signal_type)
    .bind(signal_name)
    .bind(tag)
    .bind(indicator_val)
    .bind(desc_json)
    .bind(&now)
    .execute(pool)
    .await?
    .last_insert_rowid();

    Ok(id)
}

/// 更新手动信号
pub async fn update_manual_signal(
    pool: &SqlitePool,
    signal_id: i64,
    signal_type: Option<SignalType>,
    signal_name: Option<&str>,
    description: Option<&str>,
) -> Result<()> {
    let mut query = QueryBuilder::new("UPDATE trade_set_indicator_signals SET ");
    let mut first = true;

    if let Some(t) = signal_type {
        if !first { query.push(", "); }
        query.push("signal_type = ").push_bind(t);
        first = false;
    }

    if let Some(n) = signal_name {
        if !first { query.push(", "); }
        query.push("signal_name = ").push_bind(n);
        first = false;
    }

    if let Some(d) = description {
        if !first { query.push(", "); }
        let desc_json = serde_json::to_string(d).unwrap_or_default();
        query.push("description = ").push_bind(desc_json);
    }

    query.push(" WHERE id = ").push_bind(signal_id).push(" AND algorithm_id = 'MANUAL'");

    query.build().execute(pool).await?;
    Ok(())
}

/// 删除手动信号
pub async fn delete_manual_signal(
    pool: &SqlitePool,
    signal_id: i64,
) -> Result<()> {
    sqlx::query("DELETE FROM trade_set_indicator_signals WHERE id = ? AND algorithm_id = 'MANUAL'")
        .bind(signal_id)
        .execute(pool)
        .await?;
    Ok(())
}

/// 保存人工研判信号（algorithm_id = 'manual_analysis'）
pub async fn save_manual_analysis(
    pool: &SqlitePool,
    trade_set_id: i64,
    signal_date: &str,
    signal_type: SignalType,
    inner_outer_plate: Option<&str>,
    chip_peak: Option<&str>,
) -> Result<i64> {
    let now = chrono::Local::now().to_rfc3339();

    // 获取实时数据用于生成描述
    let trade_set = sqlx::query_as::<_, TradeSet>("SELECT stock_code FROM trade_sets WHERE id = ?")
        .bind(trade_set_id)
        .fetch_one(pool)
        .await?;

    let analysis_result = super::stock_data_service::get_realtime_analysis(&trade_set.stock_code).await;
    let (volume_ratio, turnover_rate) = match analysis_result {
        Ok(data) => (data.volume_ratio, data.turnover_rate),
        Err(_) => (0.0, 0.0),
    };

    // 构建描述
    let mut description_parts = vec![];
    description_parts.push(format!("量比: {:.2}", volume_ratio));
    description_parts.push(format!("换手率: {:.2}%", turnover_rate));

    if let Some(plate) = inner_outer_plate {
        if !plate.is_empty() {
            description_parts.push(format!("内外盘: {}", plate));
        }
    }
    if let Some(chip) = chip_peak {
        if !chip.is_empty() {
            description_parts.push(format!("筹码峰: {}", chip));
        }
    }

    let description = description_parts.join("；");
    let desc_json = serde_json::to_string(&description).unwrap_or_default();

    // 构建 signal_tag（标记依据了哪些指标）
    let mut tags = vec!["volume_ratio", "turnover"];
    if inner_outer_plate.map_or(false, |s| !s.is_empty()) {
        tags.push("inner_outer_plate");
    }
    if chip_peak.map_or(false, |s| !s.is_empty()) {
        tags.push("chip_peak");
    }
    let signal_tag = tags.join(",");

    // 信号名称（根据类型）
    let signal_name = match signal_type {
        SignalType::Positive => "人工研判-看多",
        SignalType::Negative => "人工研判-看空",
        SignalType::Neutral => "人工研判-观望",
    };

    let id = sqlx::query(
        r#"
        INSERT INTO trade_set_indicator_signals
        (trade_set_id, algorithm_id, signal_date, signal_type, signal_name, signal_tag, indicator_value, description, created_at)
        VALUES (?, 'manual_analysis', ?, ?, ?, ?, '{}', ?, ?)
        "#
    )
    .bind(trade_set_id)
    .bind(signal_date)
    .bind(signal_type)
    .bind(signal_name)
    .bind(signal_tag)
    .bind(desc_json)
    .bind(&now)
    .execute(pool)
    .await?
    .last_insert_rowid();

    Ok(id)
}

/// 检查今日未进行人工研判的持仓数量
pub async fn count_pending_manual_analysis(pool: &SqlitePool, today: &str) -> Result<i64> {
    let count = sqlx::query_scalar::<_, i64>(
        r#"
        SELECT COUNT(*) FROM trade_sets ts
        WHERE ts.status = 'OPEN'
        AND NOT EXISTS (
            SELECT 1 FROM trade_set_indicator_signals tis
            WHERE tis.trade_set_id = ts.id
            AND tis.algorithm_id = 'manual_analysis'
            AND tis.signal_date = ?
        )
        "#
    )
    .bind(today)
    .fetch_one(pool)
    .await?;

    Ok(count)
}

#[derive(Debug, Serialize, Deserialize, FromRow)]
pub struct MarketAnalysisPendingStatus {
    pub trade_set_id: i64,
    pub algorithm_id: String,
    pub is_confirmed: bool,
}

/// 获取所有持仓的盘口分析未读状态
pub async fn get_market_analysis_pending_status(
    pool: &SqlitePool,
    today: &str,
) -> Result<Vec<MarketAnalysisPendingStatus>> {
    // 使用单个 LEFT JOIN 查询替代 N+1 查询模式
    let result = sqlx::query_as::<_, MarketAnalysisPendingStatus>(
        r#"
        WITH algorithms AS (
            SELECT 'volume_ratio' as algo_id UNION ALL
            SELECT 'turnover_rate' UNION ALL
            SELECT 'chip_peak' UNION ALL
            SELECT 'inner_outer_plate'
        )
        SELECT
            ts.id as trade_set_id,
            a.algo_id as algorithm_id,
            COUNT(tis.trade_set_id) > 0 as is_confirmed
        FROM trade_sets ts
        CROSS JOIN algorithms a
        LEFT JOIN trade_set_indicator_signals tis
            ON tis.trade_set_id = ts.id
            AND tis.algorithm_id = a.algo_id
            AND tis.signal_date = ?
        WHERE ts.status = 'OPEN'
        GROUP BY ts.id, a.algo_id
        "#
    )
    .bind(today)
    .fetch_all(pool)
    .await?;

    Ok(result)
}

/// 获取交易集的完整技术指标历史数据（用于画图，不存数据库）
pub async fn get_trade_set_indicator_history(
    pool: &SqlitePool,
    trade_set_id: i64,
    params: Option<serde_json::Value>,
) -> Result<Vec<crate::services::technical_indicators::IndicatorHistoryPoint>> {
    use crate::services::technical_indicators::algorithms::kdj::calculate_kdj;
    use crate::services::technical_indicators::algorithms::macd::calculate_macd;
    use crate::services::technical_indicators::algorithms::rsi::calculate_rsi;
    use crate::services::technical_indicators::algorithms::force_index::calculate_force_index;
    use crate::services::technical_indicators::IndicatorHistoryPoint;

    // 1. 获取交易集信息
    let trade_set = sqlx::query_as::<_, TradeSet>("SELECT * FROM trade_sets WHERE id = ?")
        .bind(trade_set_id)
        .fetch_one(pool)
        .await
        .map_err(|_| AppError::NotFound(format!("Trade set {} not found", trade_set_id)))?;

    // 2. 获取 K 线数据（180 天足够计算所有指标）
    let klines = match get_historical_kline_cached(&trade_set.stock_code, 180).await {
        Ok(k) if !k.is_empty() => k,
        _ => return Ok(vec![]),
    };

    // 3. 提取价格数据
    let closes: Vec<f64> = klines.iter().map(|k| k.close).collect();
    let highs: Vec<f64> = klines.iter().map(|k| k.high).collect();
    let lows: Vec<f64> = klines.iter().map(|k| k.low).collect();

    // 4. 解析参数（使用默认值或自定义参数）
    let rsi_period = params.as_ref().and_then(|p| p.get("rsi")).and_then(|p| p.get("period")).and_then(|v| v.as_i64()).unwrap_or(14) as usize;
    let macd_fast = params.as_ref().and_then(|p| p.get("macd")).and_then(|p| p.get("fast_period")).and_then(|v| v.as_i64()).unwrap_or(12) as usize;
    let macd_slow = params.as_ref().and_then(|p| p.get("macd")).and_then(|p| p.get("slow_period")).and_then(|v| v.as_i64()).unwrap_or(26) as usize;
    let macd_signal = params.as_ref().and_then(|p| p.get("macd")).and_then(|p| p.get("signal_period")).and_then(|v| v.as_i64()).unwrap_or(9) as usize;
    let kdj_n = params.as_ref().and_then(|p| p.get("kdj")).and_then(|p| p.get("n")).and_then(|v| v.as_i64()).unwrap_or(9) as usize;
    let kdj_m1 = params.as_ref().and_then(|p| p.get("kdj")).and_then(|p| p.get("m1")).and_then(|v| v.as_i64()).unwrap_or(3) as usize;
    let kdj_m2 = params.as_ref().and_then(|p| p.get("kdj")).and_then(|p| p.get("m2")).and_then(|v| v.as_i64()).unwrap_or(3) as usize;

    // 5. 计算所有指标
    let rsi = calculate_rsi(&closes, rsi_period);
    let (dif, dea, macd_hist) = calculate_macd(&closes, macd_fast, macd_slow, macd_signal);
    let (k, d, j) = calculate_kdj(&highs, &lows, &closes, kdj_n, kdj_m1, kdj_m2);
    let (force_raw, force_ema2, force_ema13) = calculate_force_index(&klines, 2, 13);

    // 6. 找到开始日期的索引
    let start_idx = klines.iter().position(|k| k.date >= trade_set.start_date).unwrap_or(0);

    // 7. 组装历史数据（只返回持仓期间的数据）
    let mut history = Vec::new();
    for i in start_idx..klines.len() {
        history.push(IndicatorHistoryPoint {
            date: klines[i].date.clone(),
            rsi: if rsi[i] != 0.0 { Some(rsi[i]) } else { None },
            macd_dif: if dif[i] != 0.0 { Some(dif[i]) } else { None },
            macd_dea: if dea[i] != 0.0 { Some(dea[i]) } else { None },
            macd_hist: if macd_hist[i] != 0.0 { Some(macd_hist[i]) } else { None },
            kdj_k: if k[i] != 0.0 { Some(k[i]) } else { None },
            kdj_d: if d[i] != 0.0 { Some(d[i]) } else { None },
            kdj_j: if j[i] != 0.0 { Some(j[i]) } else { None },
            force_raw: if force_raw[i] != 0.0 { Some(force_raw[i]) } else { None },
            force_ema2: if force_ema2[i] != 0.0 { Some(force_ema2[i]) } else { None },
            force_ema13: if force_ema13[i] != 0.0 { Some(force_ema13[i]) } else { None },
        });
    }

    Ok(history)
}

/// ==================== 持仓仪表板统计 ====================

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PositionDashboardStats {
    pub stock_code: String,
    pub stock_name: String,
    pub hold_days: i32,
    pub up_days: i32,
    pub down_days: i32,
    pub flat_days: i32,
    pub max_consecutive_up_days: i32,
    pub max_consecutive_down_days: i32,
    pub max_profit_rate: f64,
    pub max_loss_rate: f64,
    pub highest_price: f64,
    pub highest_price_date: String,
    pub lowest_price: f64,
    pub lowest_price_date: String,
    pub days_from_high: i32,
    pub days_from_low: i32,
    pub current_price: f64,
    pub avg_cost: f64,
    pub current_profit_rate: f64,
}

/// 获取持仓仪表板统计数据
pub async fn get_position_dashboard_stats(
    pool: &SqlitePool,
    trade_set_id: i64,
) -> Result<PositionDashboardStats> {

    // 1. 获取交易集信息
    let trade_set = sqlx::query_as::<_, (String, String, String, f64)>(
        "SELECT stock_code, stock_name, start_date, avg_cost FROM trade_sets WHERE id = ?"
    )
    .bind(trade_set_id)
    .fetch_one(pool)
    .await?;

    let (stock_code, stock_name, start_date, avg_cost) = trade_set;

    // 2. 获取历史K线数据（从持仓开始日期到现在）
    let klines = get_historical_kline_cached(&stock_code, 365).await?;
    if klines.is_empty() {
        return Ok(PositionDashboardStats {
            stock_code,
            stock_name,
            hold_days: 0,
            up_days: 0,
            down_days: 0,
            flat_days: 0,
            max_consecutive_up_days: 0,
            max_consecutive_down_days: 0,
            max_profit_rate: 0.0,
            max_loss_rate: 0.0,
            highest_price: 0.0,
            highest_price_date: String::new(),
            lowest_price: 0.0,
            lowest_price_date: String::new(),
            days_from_high: 0,
            days_from_low: 0,
            current_price: 0.0,
            avg_cost,
            current_profit_rate: 0.0,
        });
    }

    // 3. 筛选持仓期间的数据
    let hold_klines: Vec<_> = klines
        .iter()
        .filter(|k| k.date >= start_date)
        .collect();

    if hold_klines.is_empty() {
        return Ok(PositionDashboardStats {
            stock_code,
            stock_name,
            hold_days: 0,
            up_days: 0,
            down_days: 0,
            flat_days: 0,
            max_consecutive_up_days: 0,
            max_consecutive_down_days: 0,
            max_profit_rate: 0.0,
            max_loss_rate: 0.0,
            highest_price: 0.0,
            highest_price_date: String::new(),
            lowest_price: 0.0,
            lowest_price_date: String::new(),
            days_from_high: 0,
            days_from_low: 0,
            current_price: 0.0,
            avg_cost,
            current_profit_rate: 0.0,
        });
    }

    // 4. 计算涨跌天数和最长连续涨跌天数
    let mut up_days = 0;
    let mut down_days = 0;
    let mut flat_days = 0;
    let mut current_consecutive_up = 0;
    let mut current_consecutive_down = 0;
    let mut max_consecutive_up_days = 0;
    let mut max_consecutive_down_days = 0;

    for i in 1..hold_klines.len() {
        let prev_close = hold_klines[i-1].close;
        let curr_close = hold_klines[i].close;
        if curr_close > prev_close {
            up_days += 1;
            current_consecutive_up += 1;
            current_consecutive_down = 0;
            max_consecutive_up_days = max_consecutive_up_days.max(current_consecutive_up);
        } else if curr_close < prev_close {
            down_days += 1;
            current_consecutive_down += 1;
            current_consecutive_up = 0;
            max_consecutive_down_days = max_consecutive_down_days.max(current_consecutive_down);
        } else {
            flat_days += 1;
            current_consecutive_up = 0;
            current_consecutive_down = 0;
        }
    }

    // 5. 找最高价和最低价
    let mut highest_price = 0.0;
    let mut highest_price_date = String::new();
    let mut lowest_price = f64::MAX;
    let mut lowest_price_date = String::new();

    for kline in &hold_klines {
        if kline.high > highest_price {
            highest_price = kline.high;
            highest_price_date = kline.date.clone();
        }
        if kline.low < lowest_price {
            lowest_price = kline.low;
            lowest_price_date = kline.date.clone();
        }
    }

    // 6. 计算最大涨跌幅（按收盘价计算）
    let mut max_profit_rate = 0.0;
    let mut max_loss_rate = 0.0;
    let first_close = hold_klines[0].close;

    for kline in &hold_klines {
        let profit_rate = (kline.close - first_close) / first_close * 100.0;
        if profit_rate > max_profit_rate {
            max_profit_rate = profit_rate;
        }
        if profit_rate < max_loss_rate {
            max_loss_rate = profit_rate;
        }
    }

    // 7. 计算距离最高/最低的天数
    let today = Local::now().format("%Y-%m-%d").to_string();
    let cache = crate::services::price_cache_service::get_all_prices();
    let current_price = cache.get(&stock_code)
        .map(|c| c.price)
        .unwrap_or_else(|| hold_klines.last().unwrap().close);

    let days_from_high = if !highest_price_date.is_empty() {
        calculate_days_diff(&highest_price_date, &today)
    } else {
        0
    };

    let days_from_low = if !lowest_price_date.is_empty() {
        calculate_days_diff(&lowest_price_date, &today)
    } else {
        0
    };

    let hold_days = if !hold_klines.is_empty() {
        calculate_days_diff(&hold_klines[0].date, &today)
    } else {
        0
    };

    let current_profit_rate = if avg_cost > 0.0 {
        (current_price - avg_cost) / avg_cost * 100.0
    } else {
        0.0
    };

    Ok(PositionDashboardStats {
        stock_code,
        stock_name,
        hold_days,
        up_days,
        down_days,
        flat_days,
        max_consecutive_up_days,
        max_consecutive_down_days,
        max_profit_rate,
        max_loss_rate,
        highest_price,
        highest_price_date,
        lowest_price,
        lowest_price_date,
        days_from_high,
        days_from_low,
        current_price,
        avg_cost,
        current_profit_rate,
    })
}

fn calculate_days_diff(start_date: &str, end_date: &str) -> i32 {
    let start = NaiveDate::parse_from_str(start_date, "%Y-%m-%d").unwrap_or_else(|_| Local::now().date_naive());
    let end = NaiveDate::parse_from_str(end_date, "%Y-%m-%d").unwrap_or_else(|_| Local::now().date_naive());
    (end - start).num_days() as i32
}
