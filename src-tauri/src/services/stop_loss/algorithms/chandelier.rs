//! 吊灯式止损算法（Chandelier Exit，倒挂式离场系统）
//! 开发者：Chuck LeBeau
//! 来源出处：Van K. Tharp 《通向财务自由之路》(Trade Your Way to Financial Freedom)
//!
//! 核心思想：
//! 1. 止损价像吊灯一样挂在趋势最高点（多头）或最低点（空头）附近
//! 2. 多头公式：Chandelier = N日最高价 - 系数 × ATR(N)
//! 3. 空头公式：Chandelier = N日最低价 + 系数 × ATR(N)
//! 4. 只向有利方向移动不下移，天然具有追踪止损特性
//! 5. 波动率上升时止损自动放宽，波动率下降时止损自动收紧

use crate::services::stop_loss::base::{StopLossAlgorithm, ParamDescription};
use crate::services::stop_loss_service::{PriceBar, StopLossParams, StopLossResult};
use crate::utils::error::Result;

#[derive(Debug, Clone, Copy)]
pub struct ChandelierStopLoss;

impl ChandelierStopLoss {
    /// 计算真实波幅 ATR
    fn calculate_atr(&self, price_bars: &[PriceBar], period: usize) -> f64 {
        if price_bars.len() < 2 {
            return 0.0;
        }

        let mut tr_values = Vec::new();
        for i in 1..price_bars.len() {
            let high_low = price_bars[i].high - price_bars[i].low;
            let high_prev_close = (price_bars[i].high - price_bars[i - 1].close).abs();
            let low_prev_close = (price_bars[i].low - price_bars[i - 1].close).abs();
            let tr = high_low.max(high_prev_close).max(low_prev_close);
            tr_values.push(tr);
        }

        let atr_period = period.min(tr_values.len());
        if atr_period == 0 {
            return 0.0;
        }

        tr_values[tr_values.len() - atr_period..]
            .iter()
            .sum::<f64>() / atr_period as f64
    }

    /// 计算过去 N 天的最高价
    fn calculate_highest_high(&self, price_bars: &[PriceBar], period: usize) -> f64 {
        let lookback = period.min(price_bars.len());
        price_bars[price_bars.len() - lookback..]
            .iter()
            .map(|p| p.high)
            .fold(0.0, f64::max)
    }
}

impl StopLossAlgorithm for ChandelierStopLoss {
    fn id(&self) -> &'static str {
        "chandelier"
    }

    fn name(&self) -> &'static str {
        "吊灯式止损"
    }

    fn description(&self) -> &'static str {
        "吊灯式止损（倒挂式离场系统，Chandelier Exit）。止损像吊灯一样挂在趋势最高点下方，只上移不下移，天然具有追踪止损特性。波动率上升时止损自动放宽，波动率下降时止损自动收紧。公式（多头）：止损价 = N日最高价 - 系数 × ATR(N)。"
    }

    fn source(&self) -> &'static str {
        "开发者 Chuck LeBeau，收录于 Van K. Tharp 《通向财务自由之路》"
    }

    fn default_params(&self) -> StopLossParams {
        StopLossParams {
            lookback_period: 22,
            multiplier: 3.0,
            keep_days: 0,
        }
    }

    fn param_descriptions(&self) -> Vec<ParamDescription> {
        vec![
            ParamDescription {
                key: "lookback_period",
                name: "回溯期",
                description: "计算最高价和ATR的历史天数，书中推荐22天",
                min_value: 10.0,
                max_value: 60.0,
                default_value: 22.0,
            },
            ParamDescription {
                key: "multiplier",
                name: "ATR倍数",
                description: "止损距离 = ATR × 倍数，书中推荐3倍",
                min_value: 1.0,
                max_value: 5.0,
                default_value: 3.0,
            },
            ParamDescription {
                key: "keep_days",
                name: "保持期",
                description: "额外锁定利润天数（吊灯止损本身已只上移不下移）",
                min_value: 0.0,
                max_value: 10.0,
                default_value: 0.0,
            },
        ]
    }

    fn calculate(&self, price_bars: &[PriceBar], params: &StopLossParams) -> Result<f64> {
        if price_bars.len() < params.lookback_period {
            return Ok(0.0);
        }

        let highest_high = self.calculate_highest_high(price_bars, params.lookback_period);
        let atr = self.calculate_atr(price_bars, params.lookback_period);

        Ok(highest_high - params.multiplier * atr)
    }

    fn calculate_series(&self, price_bars: &[PriceBar], params: &StopLossParams) -> Result<Vec<StopLossResult>> {
        let mut results = Vec::with_capacity(price_bars.len());
        let mut highest_stop_loss = 0.0;

        for i in 0..price_bars.len() {
            // 关键修正：计算第 i 天的止损价时，只用 0..i 的数据（到前一交易日为止，不含当天）
            // 这样计算出来的止损价在当天是固定的，不会随着当天价格波动而变化
            let historical_data = &price_bars[0..i];
            let raw_stop_loss = self.calculate(historical_data, params)?;

            // 吊灯止损核心特性：只上移不下移
            let final_stop_loss = if raw_stop_loss > highest_stop_loss {
                highest_stop_loss = raw_stop_loss;
                raw_stop_loss
            } else {
                highest_stop_loss
            };

            results.push(StopLossResult {
                date: price_bars[i].date.clone(),
                current_low: price_bars[i].low,  // 用当天最低价来判断是否触发止损
                prev_low: if i > 0 { price_bars[i - 1].low } else { price_bars[i].low },
                penetration_points: 0.0,
                penetration_flag: 0,
                sum_penetration_10d: 0.0,
                count_penetration_10d: 0,
                avg_penetration: 0.0,
                raw_stop_loss,
                final_stop_loss,
            });
        }

        Ok(results)
    }
}
