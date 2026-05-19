use crate::db::models::{CreateTradeDto, Trade, UpdateTradeDto};
use crate::db::get_db_pool;
use crate::services::trade_service;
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

#[derive(Serialize, Clone)]
struct TMonitorPromptPayload {
    stock_code: String,
    stock_name: String,
    price: f64,
    quantity: f64,
    trade_date: String,
}

#[tauri::command]
pub async fn create_trade(
    app: tauri::AppHandle,
    dto: CreateTradeDto,
) -> Result<Trade> {
    let pool = get_db_pool()?;
    let trade = trade_service::create_trade(pool, dto).await?;
    let _ = app.emit("data-changed", DataChangedPayload {
        entity: "trade",
        action: "create",
        id: Some(trade.id),
        trade_set_id: trade.trade_set_id,
    });
    if trade.trade_type == crate::db::models::TradeType::Buy {
        let _ = app.emit("t-monitor-prompt", TMonitorPromptPayload {
            stock_code: trade.stock_code.clone(),
            stock_name: trade.stock_name.clone(),
            price: trade.price,
            quantity: trade.quantity,
            trade_date: trade.trade_date.clone(),
        });
    }
    Ok(trade)
}

#[tauri::command]
pub async fn get_trades(
    start_date: Option<String>,
    end_date: Option<String>,
    stock_code: Option<String>,
    include_closed: Option<bool>,
    page: i64,
    page_size: i64,
) -> Result<(Vec<Trade>, i64)> {
    let pool = get_db_pool()?;
    trade_service::get_trades(pool, start_date, end_date, stock_code, include_closed.unwrap_or(false), page, page_size).await
}

#[tauri::command]
pub async fn update_trade(
    app: tauri::AppHandle,
    id: i64,
    dto: UpdateTradeDto,
) -> Result<Trade> {
    let pool = get_db_pool()?;
    let trade = trade_service::update_trade(pool, id, dto).await?;
    let _ = app.emit("data-changed", DataChangedPayload {
        entity: "trade",
        action: "update",
        id: Some(id),
        trade_set_id: trade.trade_set_id,
    });
    Ok(trade)
}

#[tauri::command]
pub async fn delete_trade(
    app: tauri::AppHandle,
    id: i64,
) -> Result<()> {
    let pool = get_db_pool()?;
    trade_service::delete_trade(pool, id).await?;
    let _ = app.emit("data-changed", DataChangedPayload {
        entity: "trade",
        action: "delete",
        id: Some(id),
        trade_set_id: None,
    });
    Ok(())
}
