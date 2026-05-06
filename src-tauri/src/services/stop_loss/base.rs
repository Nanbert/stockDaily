//! 止损算法抽象基类定义

use crate::services::stop_loss_service::{PriceBar, StopLossParams, StopLossResult};
use crate::utils::error::Result;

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
}
