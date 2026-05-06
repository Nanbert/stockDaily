//! 止损算法抽象基类定义

use crate::services::stop_loss_service::{PriceBar, StopLossParams, StopLossResult, StopLossAnalysis};
use crate::utils::error::Result;

/// 算法参数说明
#[derive(Debug, Clone)]
pub struct ParamDescription {
    pub key: &'static str,
    pub name: &'static str,
    pub description: &'static str,
    pub min_value: f64,
    pub max_value: f64,
    pub default_value: f64,
}

/// 止损算法抽象接口
/// 所有新算法都需要实现这个 trait
pub trait StopLossAlgorithm: Send + Sync {
    /// 算法唯一ID（用于数据库存储和API调用）
    fn id(&self) -> &'static str;

    /// 算法显示名称
    fn name(&self) -> &'static str;

    /// 算法详细说明
    fn description(&self) -> &'static str;

    /// 算法来源（书籍/论文等）
    fn source(&self) -> &'static str {
        ""
    }

    /// 默认参数
    fn default_params(&self) -> StopLossParams;

    /// 参数说明列表
    fn param_descriptions(&self) -> Vec<ParamDescription>;

    /// 计算最新止损价（单点）
    ///
    /// # Arguments
    /// * `price_bars` - 历史K线数据，按时间升序排列（旧->新）
    /// * `params` - 计算参数
    fn calculate(&self, price_bars: &[PriceBar], params: &StopLossParams) -> Result<f64>;

    /// 批量计算历史序列的止损价（用于回溯测试和图表展示）
    /// 默认实现可以逐个调用 calculate，算法可以覆盖以优化性能
    fn calculate_series(&self, price_bars: &[PriceBar], params: &StopLossParams) -> Result<Vec<StopLossResult>> {
        let mut results = Vec::new();
        for i in 0..price_bars.len() {
            // 逐步增加数据量，模拟真实场景
            let partial_data = &price_bars[0..=i];
            match self.calculate(partial_data, params) {
                Ok(stop_loss) => {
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
                Err(_) => {
                    // 数据不足时跳过（正常现象）
                    results.push(StopLossResult {
                        date: price_bars[i].date.clone(),
                        current_low: price_bars[i].low,
                        prev_low: if i > 0 { price_bars[i - 1].low } else { price_bars[i].low },
                        penetration_points: 0.0,
                        penetration_flag: 0,
                        sum_penetration_10d: 0.0,
                        count_penetration_10d: 0,
                        avg_penetration: 0.0,
                        raw_stop_loss: 0.0,
                        final_stop_loss: 0.0,
                    });
                }
            }
        }
        Ok(results)
    }

    /// 分析算法有效性
    ///
    /// # Returns
    /// * `StopLossAnalysis` - 包含触发次数、假信号率等指标的分析结果
    fn analyze(&self, price_bars: &[PriceBar], params: &StopLossParams) -> Result<StopLossAnalysis> {
        let results = self.calculate_series(price_bars, params)?;

        let mut stop_loss_hits = 0;
        let mut false_signals = 0;
        let lookback_period = params.lookback_period;

        for i in lookback_period..results.len() {
            let stop_loss = results[i].final_stop_loss;
            let current_low = results[i].current_low;

            if current_low < stop_loss && stop_loss > 0.0 {
                stop_loss_hits += 1;

                // 检查是否是假信号：被止损后3天内价格又回升到止损价上方
                if i + 3 < results.len() {
                    let future_high = price_bars[i+1..=i+3].iter().map(|p| p.high).fold(0.0, f64::max);
                    if future_high > stop_loss {
                        false_signals += 1;
                    }
                }
            }
        }

        Ok(StopLossAnalysis {
            total_periods: results.len(),
            stop_loss_hits,
            false_signals,
            false_signal_rate: if stop_loss_hits > 0 {
                false_signals as f64 / stop_loss_hits as f64
            } else {
                0.0
            },
        })
    }
}
