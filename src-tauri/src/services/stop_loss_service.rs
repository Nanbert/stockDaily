use crate::utils::error::Result;
use serde::{Deserialize, Serialize};
use specta::Type;

/// 价格K线数据
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct PriceBar {
    pub date: String,
    pub high: f64,      // 最高价
    pub low: f64,       // 最低价
    pub close: f64,     // 收盘价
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

/// 计算动态止损系列指标
/// 基于下穿点数均值的动态止损策略
/// lookback_period: 回溯期天数（默认10天）
/// stop_loss_multiplier: 止损倍数（默认2倍）
/// keep_days: 保持止损不下移的天数（默认3天）
pub fn calculate_stop_loss_series(
    price_bars: &[PriceBar],
    lookback_period: usize,
    stop_loss_multiplier: f64,
    keep_days: usize,
) -> Result<Vec<StopLossResult>> {
    if price_bars.len() < lookback_period + 1 {
        return Err("价格数据不足，需要至少回溯期+1天的数据".into());
    }

    let mut results = Vec::with_capacity(price_bars.len());

    // 第一步：计算每根K线的下穿点数和穿透标记 (E列, G列)
    for i in 0..price_bars.len() {
        let current = &price_bars[i];
        let prev_low = if i > 0 {
            price_bars[i - 1].low
        } else {
            current.low // 第一天没有前一天数据，用当天价格
        };

        let penetration_points = if i > 0 {
            (prev_low - current.low).max(0.0)
        } else {
            0.0
        };

        let penetration_flag = if i > 0 && current.low < prev_low {
            1
        } else {
            0
        };

        results.push(StopLossResult {
            date: current.date.clone(),
            current_low: current.low,
            prev_low,
            penetration_points,
            penetration_flag,
            sum_penetration_10d: 0.0,
            count_penetration_10d: 0,
            avg_penetration: 0.0,
            raw_stop_loss: 0.0,
            final_stop_loss: 0.0,
        });
    }

    // 第二步：计算回溯期内的下穿点数总和和次数 (F列, H列)
    for i in lookback_period - 1..results.len() {
        let start_idx = i - lookback_period + 1;
        let end_idx = i;

        let mut sum_pen = 0.0;
        let mut count_pen = 0;

        // 注意：E4:E13 对应从第4行到第13行（包含前一天的数据）
        // 这里我们计算回溯期内的下穿点数
        for j in start_idx..=end_idx {
            sum_pen += results[j].penetration_points;
            count_pen += results[j].penetration_flag;
        }

        results[i].sum_penetration_10d = sum_pen;
        results[i].count_penetration_10d = count_pen;

        // 第三步：计算下穿点数均值 (I列)
        results[i].avg_penetration = if count_pen > 0 {
            sum_pen / count_pen as f64
        } else {
            0.0
        };
    }

    // 第四步：计算原始止损位 (J列)
    // J14 = C13 - 2*I13 (用前一天的低点和前一天的下穿均值计算今日止损)
    for i in lookback_period..results.len() {
        let prev_idx = i - 1;
        let prev_avg = results[prev_idx].avg_penetration;
        let prev_low = results[prev_idx].current_low;

        results[i].raw_stop_loss = prev_low - stop_loss_multiplier * prev_avg;
        results[i].final_stop_loss = results[i].raw_stop_loss;
    }

    // 第五步：保证止损位3天不下移 (K列)
    // K16 = MAX(J14:J16) - 取3天内最高的止损位
    if keep_days > 0 {
        for i in lookback_period + keep_days - 1..results.len() {
            let start_idx = i - keep_days + 1;
            let mut max_stop = 0.0;

            for j in start_idx..=i {
                if results[j].raw_stop_loss > max_stop {
                    max_stop = results[j].raw_stop_loss;
                }
            }

            results[i].final_stop_loss = max_stop;
        }
    }

    Ok(results)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StopLossAnalysis {
    pub total_periods: usize,
    pub stop_loss_hits: i32,
    pub false_signals: i32,
    pub false_signal_rate: f64,
}
