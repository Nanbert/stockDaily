//! ATR止损算法
//! 来源：技术分析标准指标
//!
//! 核心思想：
//! 1. ATR（平均真实波幅）衡量市场波动率
//! 2. 止损价 = 当前价格 - N * ATR
//! 3. 波动率高时止损自动放宽，波动率低时自动收紧

use crate::services::stop_loss::base::{StopLossAlgorithm, ParamDescription};
use crate::services::stop_loss_service::{PriceBar, StopLossParams, StopLossResult, StopLossAnalysis};
use crate::utils::error::Result;

#[derive(Debug, Clone, Copy)]
pub struct AtrStopLoss;

impl StopLossAlgorithm for AtrStopLoss {
    fn id(&self) -> &'static str {
        "atr"
    }

    fn name(&self) -> &'static str {
        "ATR止损"
    }

    fn description(&self) -> &'static str {
        "基于平均真实波幅（ATR）的自适应止损算法。利用ATR衡量市场波动率，波动率高时止损自动放宽，波动率低时止损自动收紧，能根据市场状态动态调整止损距离。"
    }

    fn source(&self) -> &'static str {
        "技术分析标准指标 - J. Welles Wilder Jr."
    }

    fn default_params(&self) -> StopLossParams {
        StopLossParams {
            lookback_period: 14,
            multiplier: 2.0,
            keep_days: 3,
        }
    }

    fn param_descriptions(&self) -> Vec<ParamDescription> {
        vec![
            ParamDescription {
                key: "lookback_period",
                name: "ATR周期",
                description: "计算ATR的历史天数，默认14天是Wilder推荐值",
                min_value: 5.0,
                max_value: 30.0,
                default_value: 14.0,
            },
            ParamDescription {
                key: "multiplier",
                name: "ATR倍数",
                description: "止损距离 = ATR * 倍数，常用2-3倍",
                min_value: 1.0,
                max_value: 5.0,
                default_value: 2.0,
            },
            ParamDescription {
                key: "keep_days",
                name: "保持期",
                description: "止损价不下移的天数，锁定利润",
                min_value: 0.0,
                max_value: 10.0,
                default_value: 3.0,
            },
        ]
    }

    fn calculate(&self, price_bars: &[PriceBar], params: &StopLossParams) -> Result<f64> {
        if price_bars.len() < params.lookback_period {
            return Ok(0.0);
        }

        // 计算真实波幅 TR
        let mut tr_values = Vec::new();
        for i in 1..price_bars.len() {
            let high_low = price_bars[i].high - price_bars[i].low;
            let high_prev_close = (price_bars[i].high - price_bars[i - 1].close).abs();
            let low_prev_close = (price_bars[i].low - price_bars[i - 1].close).abs();
            let tr = high_low.max(high_prev_close).max(low_prev_close);
            tr_values.push(tr);
        }

        // 计算ATR（简单移动平均）
        let atr_period = params.lookback_period.min(tr_values.len());
        let atr = tr_values[tr_values.len() - atr_period..]
            .iter()
            .sum::<f64>() / atr_period as f64;

        let current_close = price_bars.last().unwrap().close;
        Ok(current_close - params.multiplier * atr)
    }

    fn calculate_series(&self, price_bars: &[PriceBar], params: &StopLossParams) -> Result<Vec<StopLossResult>> {
        let mut results = Vec::with_capacity(price_bars.len());

        for i in 0..price_bars.len() {
            let partial_data = &price_bars[0..=i];
            let stop_loss = self.calculate(partial_data, params)?;

            results.push(StopLossResult {
                date: price_bars[i].date.clone(),
                current_low: price_bars[i].low,
                prev_low: if i > 0 { price_bars[i - 1].low } else { price_bars[i].low },
                penetration_points: 0.0,
                penetration_flag: 0,
                sum_penetration_10d: 0.0,
                count_penetration_10d: 0,
                avg_penetration: 0.0,
                raw_stop_loss: stop_loss,
                final_stop_loss: stop_loss,
            });
        }

        // 应用 keep_days 规则
        if params.keep_days > 0 {
            for i in params.keep_days..results.len() {
                let start_idx = i - params.keep_days + 1;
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
}
