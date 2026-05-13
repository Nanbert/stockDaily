//! 安全地带止损算法
//! 来源：《走进我的交易室》- 亚历山大·埃尔德

use crate::services::stop_loss::base::StopLossAlgorithm;
use crate::services::stop_loss_service::{PriceBar, StopLossParams};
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
}
