//! T 仔盯盘 Tauri 命令

use crate::services::t_monitor::{T_MONITOR, TMonitorType, TMonitorSignal, TMonitorState, ConfirmSellResult};
use crate::services::stock_data_service::{get_historical_kline, fetch_latest_price};
use crate::utils::error::Result;

/// 开始监控一只股票
#[tauri::command]
pub async fn t_monitor_start(
    stock_code: String,
    stock_name: String,
    monitor_type: TMonitorType,
    buy_price: Option<f64>,
    buy_quantity: Option<i32>,
) -> Result<()> {
    // 获取 40 根日线作为基线（异步操作，不持有锁）
    let price_bars = get_historical_kline(&stock_code, 40).await?;

    // 获取锁并启动监控（同步操作）
    {
        let mut service = T_MONITOR.lock().map_err(|e| format!("获取锁失败: {}", e))?;
        service.start_monitoring_sync(&stock_code, &stock_name, monitor_type, buy_price, buy_quantity, price_bars);
    }

    // 立即刷新一次价格
    let _ = t_monitor_refresh_prices().await;

    Ok(())
}

/// 停止监控一只股票
#[tauri::command]
pub fn t_monitor_stop(stock_code: String) -> Result<()> {
    let mut service = T_MONITOR.lock().map_err(|e| format!("获取锁失败: {}", e))?;
    service.stop_monitoring(&stock_code)?;
    Ok(())
}

/// 刷新所有监控股票的价格（前端每 12 秒调用一次）
#[tauri::command]
pub async fn t_monitor_refresh_prices() -> Result<Vec<TMonitorSignal>> {
    let mut new_signals = Vec::new();

    // 获取当前监控的股票列表
    let stocks = {
        let service = T_MONITOR.lock().map_err(|e| format!("获取锁失败: {}", e))?;
        service.get_monitoring_stocks()
    };

    // 刷新每只股票的价格
    for state in stocks {
        // 使用实时接口获取最新价格
        match fetch_latest_price(&state.stock_code).await {
            Ok(price) if price > 0.0 => {
                let mut service = T_MONITOR.lock().map_err(|e| format!("获取锁失败: {}", e))?;
                if let Some(signal) = service.update_price(&state.stock_code, price) {
                    new_signals.push(signal);
                }
            }
            _ => continue,
        }
    }

    Ok(new_signals)
}

/// 获取未读信号
#[tauri::command]
pub fn t_monitor_get_unread_signals() -> Result<Vec<TMonitorSignal>> {
    let mut service = T_MONITOR.lock().map_err(|e| format!("获取锁失败: {}", e))?;
    Ok(service.get_unread_signals())
}

/// 获取所有监控中的股票
#[tauri::command]
pub fn t_monitor_get_monitoring_stocks() -> Result<Vec<TMonitorState>> {
    let service = T_MONITOR.lock().map_err(|e| format!("获取锁失败: {}", e))?;
    Ok(service.get_monitoring_stocks())
}

/// 确认买入价格
#[tauri::command]
pub fn t_monitor_confirm_buy_price(stock_code: String, buy_price: f64) -> Result<()> {
    let mut service = T_MONITOR.lock().map_err(|e| format!("获取锁失败: {}", e))?;
    service.confirm_buy_price(&stock_code, buy_price)?;
    Ok(())
}

/// 确认卖出（完成一次 T）
#[tauri::command]
pub fn t_monitor_confirm_sell(stock_code: String, sell_price: f64) -> Result<ConfirmSellResult> {
    let mut service = T_MONITOR.lock().map_err(|e| format!("获取锁失败: {}", e))?;
    let result = service.confirm_sell(&stock_code, sell_price)?;
    Ok(result)
}

/// 清空所有监控（收盘后调用）
#[tauri::command]
pub fn t_monitor_clear_all() -> Result<()> {
    let mut service = T_MONITOR.lock().map_err(|e| format!("获取锁失败: {}", e))?;
    service.clear_all();
    Ok(())
}
