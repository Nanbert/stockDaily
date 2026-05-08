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
    pub lookback_period: usize,      // 回溯期
    pub multiplier: f64,              // 倍数
    pub keep_days: usize,             // 保持不下移天数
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

/// 止损计算结果
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct StopLossResult {
    pub date: String,
    pub current_low: f64,                // 当日最低价(C列)
    pub prev_low: f64,                   // 前一日最低价
    pub penetration_points: f64,         // 下穿点数(E列): max(prev_low - current_low, 0)
    pub penetration_flag: i32,           // 穿透标记(G列): 1=下穿, 0=未下穿
    pub sum_penetration_10d: f64,        // 10天下穿点数总和(F列)
    pub count_penetration_10d: i32,      // 10天下穿次数(H列)
    pub avg_penetration: f64,            // 下穿点数均值(I列): sum / count
    pub raw_stop_loss: f64,              // 原始止损位(J列): 前一日低点 - 2*下穿均值
    pub final_stop_loss: f64,            // 最终止损位(K列): 保证3天不下移
}

