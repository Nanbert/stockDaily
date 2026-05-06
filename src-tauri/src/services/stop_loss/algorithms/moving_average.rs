//! 移动均线止损算法
//!
//! 核心思想：
//! 1. 计算N日移动平均线
//! 2. 价格跌破均线时触发止损
//! 3. 可以设置均线折扣作为安全垫

use crate::services::stop_loss::base::{StopLossAlgorithm, ParamDescription};
use crate::services::stop_loss_service::{PriceBar, StopLossParams, StopLossResult, StopLossAnalysis};
use crate::utils::error::Result;

#[derive(Debug, Clone, Copy)]
pub struct MovingAverageStopLoss;

impl StopLossAlgorithm for MovingAverageStopLoss {
    fn id(&self) -> &'static str {
        "moving_average"
    }

    fn name(&self) -> &'static str {
        "均线止损"
    }

    fn description(&self) -> &'static str {
        "基于移动平均线的趋势跟踪止损策略。价格跌破N日均线时触发止损，适合中长期趋势跟踪。可以设置均线折扣作为安全垫，减少假信号触发。"
    }

    fn source(&self) -> &'static str {
        "经典技术分析"
    }

    fn default_params(&self) -> StopLossParams {
        StopLossParams {
            lookback_period: 20,
            multiplier: 0.97,
            keep_days: 2,
        }
    }

    fn param_descriptions(&self) -> Vec<ParamDescription> {
        vec![
            ParamDescription {
                key: "lookback_period",
                name: "均线周期",
                description: "移动平均线的计算天数，常用20日、60日",
                min_value: 5.0,
                max_value: 120.0,
                default_value: 20.0,
            },
            ParamDescription {
                key: "multiplier",
                name: "均线折扣",
                description: "止损价 = 均线 * 折扣，0.97表示在均线下方3%",
                min_value: 0.8,
                max_value: 1.0,
                default_value: 0.97,
            },
            ParamDescription {
                key: "keep_days",
                name: "保持期",
                description: "止损价不下移的天数，锁定利润",
                min_value: 0.0,
                max_value: 10.0,
                default_value: 2.0,
            },
        ]
    }

    fn calculate(&self, price_bars: &[PriceBar], params: &StopLossParams) -> Result<f64> {
        if price_bars.len() < params.lookback_period {
            return Ok(0.0);
        }

        // 计算N日均线
        let ma: f64 = price_bars[price_bars.len() - params.lookback_period..]
            .iter()
            .map(|p| p.close)
            .sum::<f64>() / params.lookback_period as f64;

        // 均线 * 折扣作为止损价
        Ok(ma * params.multiplier)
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
