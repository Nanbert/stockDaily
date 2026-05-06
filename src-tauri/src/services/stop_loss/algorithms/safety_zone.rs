//! 安全地带止损算法
//! 来源：《走进我的交易室》- 亚历山大·埃尔德

use crate::services::stop_loss::base::{StopLossAlgorithm, ParamDescription};
use crate::services::stop_loss_service::{PriceBar, StopLossParams, StopLossResult};
use crate::utils::error::Result;

#[derive(Debug, Clone, Copy)]
pub struct SafetyZoneStopLoss;

impl StopLossAlgorithm for SafetyZoneStopLoss {
    fn id(&self) -> &'static str {
        "safety_zone"
    }

    fn name(&self) -> &'static str {
        "安全地带止损"
    }

    fn description(&self) -> &'static str {
        "基于下穿点数均值的动态止损策略。通过统计历史价格下穿行为，估算市场正常波动的噪声水平，将止损设置在噪声范围之外，避免被正常波动洗出局。同时保证止损价N天不下移，有助于锁定利润。"
    }

    fn source(&self) -> &'static str {
        "Come Into My Trading Room - Dr. Alexander Elder"
    }

    fn default_params(&self) -> StopLossParams {
        StopLossParams {
            lookback_period: 10,
            multiplier: 2.0,
            keep_days: 3,
        }
    }

    fn param_descriptions(&self) -> Vec<ParamDescription> {
        vec![
            ParamDescription {
                key: "lookback_period",
                name: "回溯期",
                description: "统计下穿点数的历史天数",
                min_value: 5.0,
                max_value: 60.0,
                default_value: 10.0,
            },
            ParamDescription {
                key: "multiplier",
                name: "倍数",
                description: "止损距离放大倍数",
                min_value: 0.5,
                max_value: 5.0,
                default_value: 2.0,
            },
            ParamDescription {
                key: "keep_days",
                name: "棘轮模式",
                description: "是否启用只上移不下移：0=禁用（止损可随价格回落），>0=启用（像棘轮一样只上移）",
                min_value: 0.0,
                max_value: 1.0,
                default_value: 1.0,
            },
        ]
    }

    fn calculate(&self, price_bars: &[PriceBar], params: &StopLossParams) -> Result<f64> {
        if price_bars.len() < params.lookback_period + 1 {
            return Ok(0.0);
        }

        let mut sum_penetration = 0.0;
        let mut count_penetration = 0;

        // 窗口截止到前一天（不包含当天），避免未来信息泄露
        // 原文：用前一日的下穿均值计算今日止损
        let end_idx = price_bars.len() - 2;
        let start_idx = end_idx - params.lookback_period + 1;

        for i in start_idx..=end_idx {
            if i > 0 {
                let penetration = price_bars[i - 1].low - price_bars[i].low;
                if penetration > 0.0 {
                    sum_penetration += penetration;
                    count_penetration += 1;
                }
            }
        }

        // 原文第7步：J14 = C13 - 2*I13 - 前一日低点 - 倍数 × 前一日下穿均值
        let prev_low = price_bars[price_bars.len() - 2].low;

        if count_penetration == 0 {
            return Ok(prev_low * 0.95);
        }

        let avg_penetration = sum_penetration / count_penetration as f64;
        let raw_stop_loss = prev_low - params.multiplier * avg_penetration;

        Ok(raw_stop_loss)
    }

    fn calculate_series(&self, price_bars: &[PriceBar], params: &StopLossParams) -> Result<Vec<StopLossResult>> {
        if price_bars.len() < params.lookback_period + 1 {
            return Ok(Vec::new());
        }

        let mut results = Vec::with_capacity(price_bars.len());

        for i in 0..price_bars.len() {
            let current = &price_bars[i];
            let prev_low = if i > 0 { price_bars[i - 1].low } else { current.low };
            let penetration_points = if i > 0 { (prev_low - current.low).max(0.0) } else { 0.0 };
            let penetration_flag = if i > 0 && current.low < prev_low { 1 } else { 0 };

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

        for i in params.lookback_period - 1..results.len() {
            let start_idx = i - params.lookback_period + 1;
            let mut sum_pen = 0.0;
            let mut count_pen = 0;

            for j in start_idx..=i {
                sum_pen += results[j].penetration_points;
                count_pen += results[j].penetration_flag;
            }

            results[i].sum_penetration_10d = sum_pen;
            results[i].count_penetration_10d = count_pen;
            results[i].avg_penetration = if count_pen > 0 { sum_pen / count_pen as f64 } else { 0.0 };
        }

        // 步骤7：计算原始止损价 J列 = 前一日低点 - 倍数 × 前一日下穿均值
        for i in params.lookback_period..results.len() {
            let prev_idx = i - 1;
            let prev_avg = results[prev_idx].avg_penetration;
            let prev_low = results[prev_idx].current_low;

            results[i].raw_stop_loss = prev_low - params.multiplier * prev_avg;
            results[i].final_stop_loss = results[i].raw_stop_loss;
        }

        // 步骤8：棘轮逻辑 - 保证N天不下移
        // 原文第8步：K16 = MAX(J14:J16) - 取keep_days天滑动窗口内的最高止损位
        if params.keep_days > 0 {
            for i in params.lookback_period..results.len() {
                let start_idx = if i >= params.keep_days {
                    i - params.keep_days + 1
                } else {
                    params.lookback_period
                };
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
