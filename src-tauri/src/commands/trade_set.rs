use crate::db::models::{TradeSet, TradeSetOperation};
use crate::db::get_db_pool;
use crate::services::technical_indicators::types::IndicatorStatistics;
use crate::services::trade_set_service::TradeSetIndicatorSignal;
use crate::services::trade_set_service::{BatchPnlResult, TradeSetService, TradeSetPnl};
use crate::utils::error::Result;
use serde::Serialize;
use tauri::Emitter;

#[derive(Serialize, Clone)]
struct DataChangedPayload {
    entity: &'static str,
    action: &'static str,
    id: Option<i64>,
    trade_set_id: Option<i64>,
}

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

/// ==================== 技术指标相关命令 ====================

/// 计算交易集的所有技术指标信号（MACD/RSI/KDJ）
/// params: 可选的自定义参数，格式如 {"rsi": {"period": 14, "oversold": 30, "overbought": 70}}
#[tauri::command]
pub async fn calculate_trade_set_indicators(id: i64, params: Option<serde_json::Value>) -> Result<Vec<IndicatorStatistics>> {
    let pool = get_db_pool()?;
    crate::services::trade_set_service::calculate_trade_set_indicators(pool, id, params).await
}

/// 获取交易集的技术指标统计结果
#[tauri::command]
pub async fn get_trade_set_indicators(id: i64) -> Result<Vec<IndicatorStatistics>> {
    let pool = get_db_pool()?;
    crate::services::trade_set_service::get_trade_set_indicators(pool, id).await
}

/// 获取交易集的所有技术指标信号历史
#[tauri::command]
pub async fn get_trade_set_indicator_signals(id: i64) -> Result<Vec<TradeSetIndicatorSignal>> {
    let pool = get_db_pool()?;
    crate::services::trade_set_service::get_trade_set_indicator_signals(pool, id).await
}

/// 获取交易集的完整技术指标历史数据（用于画图）
/// params: 可选的自定义参数
#[tauri::command]
pub async fn get_trade_set_indicator_history(id: i64, params: Option<serde_json::Value>) -> Result<Vec<crate::services::technical_indicators::IndicatorHistoryPoint>> {
    let pool = get_db_pool()?;
    crate::services::trade_set_service::get_trade_set_indicator_history(pool, id, params).await
}

use crate::db::models::SignalType;

/// 创建手动信号
#[tauri::command]
pub async fn create_manual_signal(
    app: tauri::AppHandle,
    trade_set_id: i64,
    signal_date: String,
    signal_type: SignalType,
    signal_name: String,
    signal_tag: Option<String>,
    indicator_value: Option<String>,
    description: Option<String>,
) -> Result<i64> {
    let pool = get_db_pool()?;
    let id = crate::services::trade_set_service::create_manual_signal(
        pool,
        trade_set_id,
        &signal_date,
        signal_type,
        &signal_name,
        signal_tag.as_deref(),
        indicator_value.as_deref(),
        description.as_deref(),
    ).await?;
    let _ = app.emit("data-changed", DataChangedPayload {
        entity: "signal",
        action: "create",
        id: Some(id),
        trade_set_id: Some(trade_set_id),
    });
    Ok(id)
}

/// 更新手动信号
#[tauri::command]
pub async fn update_manual_signal(
    app: tauri::AppHandle,
    id: i64,
    signal_type: Option<SignalType>,
    signal_name: Option<String>,
    description: Option<String>,
) -> Result<()> {
    let pool = get_db_pool()?;
    crate::services::trade_set_service::update_manual_signal(
        pool,
        id,
        signal_type,
        signal_name.as_deref(),
        description.as_deref(),
    ).await?;
    let _ = app.emit("data-changed", DataChangedPayload {
        entity: "signal",
        action: "update",
        id: Some(id),
        trade_set_id: None,
    });
    Ok(())
}

/// 删除手动信号
#[tauri::command]
pub async fn delete_manual_signal(
    app: tauri::AppHandle,
    id: i64,
) -> Result<()> {
    let pool = get_db_pool()?;
    crate::services::trade_set_service::delete_manual_signal(pool, id).await?;
    let _ = app.emit("data-changed", DataChangedPayload {
        entity: "signal",
        action: "delete",
        id: Some(id),
        trade_set_id: None,
    });
    Ok(())
}

/// 获取盘口实时分析数据（量比、换手率等）
#[tauri::command]
pub async fn get_realtime_analysis(stock_code: String) -> Result<crate::services::stock_data_service::RealtimeAnalysisData> {
    crate::services::stock_data_service::get_realtime_analysis(&stock_code).await
}

/// 保存人工研判信号（algorithm_id = 'manual_analysis'）
#[tauri::command]
pub async fn save_manual_analysis(
    app: tauri::AppHandle,
    trade_set_id: i64,
    signal_date: String,
    signal_type: SignalType,
    inner_outer_plate: Option<String>,
    chip_peak: Option<String>,
) -> Result<i64> {
    let pool = get_db_pool()?;
    let id = crate::services::trade_set_service::save_manual_analysis(
        pool,
        trade_set_id,
        &signal_date,
        signal_type,
        inner_outer_plate.as_deref(),
        chip_peak.as_deref(),
    ).await?;
    let _ = app.emit("data-changed", DataChangedPayload {
        entity: "signal",
        action: "create",
        id: Some(id),
        trade_set_id: Some(trade_set_id),
    });
    Ok(id)
}

/// 获取今日未进行人工研判的持仓数量（旧接口，保留兼容）
#[tauri::command]
pub async fn get_pending_analysis_count(today: String) -> Result<i64> {
    let pool = get_db_pool()?;
    crate::services::trade_set_service::count_pending_manual_analysis(pool, &today).await
}

/// 获取盘口分析未读状态
#[tauri::command]
pub async fn get_market_analysis_pending_status(today: String) -> Result<Vec<crate::services::trade_set_service::MarketAnalysisPendingStatus>> {
    let pool = get_db_pool()?;
    crate::services::trade_set_service::get_market_analysis_pending_status(pool, &today).await
}

/// 获取持仓仪表板统计数据
#[tauri::command]
pub async fn get_position_dashboard_stats(trade_set_id: i64) -> Result<crate::services::trade_set_service::PositionDashboardStats> {
    let pool = get_db_pool()?;
    crate::services::trade_set_service::get_position_dashboard_stats(pool, trade_set_id).await
}

