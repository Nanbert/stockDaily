use serde::{Deserialize, Serialize};
use specta::Type;

/// 价格K线数据
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct PriceBar {
    pub date: String,
    pub high: f64,      // 最高价
    pub low: f64,       // 最低价
    pub close: f64,     // 收盘价
    pub volume: f64,    // 成交量（手）
}

/// 止损计算参数
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct StopLossParams {
    pub lookback_period: usize,    // 回溯期
    pub multiplier: f64,           // 倍数
    pub keep_days: usize,          // 保持不下移天数
}

impl Default for StopLossParams {
    fn default() -> Self {
        Self {
            lookback_period: 10,
            multiplier: 2.0,
            keep_days: 3,
        }
    }
}
