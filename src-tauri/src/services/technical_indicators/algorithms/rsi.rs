//! RSI 相对强弱指数算法实现

use async_trait::async_trait;
use serde_json::{json, Value};

use crate::services::stop_loss_service::PriceBar;
use crate::db::models::SignalType;

use super::super::traits::IndicatorAlgorithm;
use super::super::types::IndicatorSignal;
use super::super::utils::find_date_index;

/// RSI 算法
pub struct RsiAlgorithm;

#[async_trait]
impl IndicatorAlgorithm for RsiAlgorithm {
    fn id(&self) -> &'static str {
        "rsi"
    }

    fn name(&self) -> &'static str {
        "RSI"
    }

    fn default_params(&self) -> Value {
        json!({
            "period": 14,
            "oversold": 30,
            "overbought": 70
        })
    }

    async fn calculate(&self, klines: &[PriceBar], start_date: &str, params: Option<Value>) -> Vec<IndicatorSignal> {
        if klines.len() < 20 {
            return vec![];
        }

        // 解析参数（使用默认值或自定义参数）
        let default_params = self.default_params();
        let params = params.as_ref().unwrap_or(&default_params);
        let period = params.get("period").and_then(|v| v.as_i64()).unwrap_or(14) as usize;
        let overbought = params.get("overbought").and_then(|v| v.as_f64()).unwrap_or(70.0);
        let oversold = params.get("oversold").and_then(|v| v.as_f64()).unwrap_or(30.0);

        // 提取收盘价
        let closes: Vec<f64> = klines.iter().map(|k| k.close).collect();

        // 计算 RSI
        let rsi = calculate_rsi(&closes, period);

        // 找到开始统计的位置
        let start_idx = find_date_index(klines, start_date);

        // 记录每日 RSI 状态（超买/超卖/中性）
        let mut signals = Vec::new();

        for i in start_idx..klines.len() {
            if rsi[i] == 0.0 {
                continue;
            }

            let (signal_type, signal_name, signal_tag, description) = if rsi[i] > overbought {
                (
                    SignalType::Negative,
                    "超买".to_string(),
                    "overbought".to_string(),
                    format!("RSI={:.2} 超买区", rsi[i]),
                )
            } else if rsi[i] < oversold {
                (
                    SignalType::Positive,
                    "超卖".to_string(),
                    "oversold".to_string(),
                    format!("RSI={:.2} 超卖区", rsi[i]),
                )
            } else {
                (
                    SignalType::Neutral,
                    "中性".to_string(),
                    "normal".to_string(),
                    format!("RSI={:.2} 正常区间", rsi[i]),
                )
            };

            signals.push(IndicatorSignal {
                date: klines[i].date.clone(),
                signal_type,
                signal_name,
                signal_tag,
                indicator_value: json!({
                    "rsi": rsi[i],
                    "overbought": overbought,
                    "oversold": oversold
                }),
                description: Some(description),
            });
        }

        signals
    }
}

/// 计算 RSI 相对强弱指数
pub fn calculate_rsi(closes: &[f64], period: usize) -> Vec<f64> {
    if closes.len() < period + 1 {
        return vec![0.0; closes.len()];
    }

    let mut rsi = vec![0.0; closes.len()];

    // 计算价格变化
    let mut gains = Vec::with_capacity(closes.len());
    let mut losses = Vec::with_capacity(closes.len());

    for i in 1..closes.len() {
        let diff = closes[i] - closes[i - 1];
        if diff > 0.0 {
            gains.push(diff);
            losses.push(0.0);
        } else {
            gains.push(0.0);
            losses.push(-diff);
        }
    }

    // 前 period 个数据使用简单平均计算初始 RS
    let mut avg_gain = gains[0..period].iter().sum::<f64>() / period as f64;
    let mut avg_loss = losses[0..period].iter().sum::<f64>() / period as f64;

    // 第 period 个位置的 RSI
    if avg_loss == 0.0 {
        rsi[period] = 100.0;
    } else {
        let rs = avg_gain / avg_loss;
        rsi[period] = 100.0 - 100.0 / (1.0 + rs);
    }

    // 使用平滑方法计算后续 RSI
    for i in (period + 1)..closes.len() {
        let idx = i - 1; // gains/losses 的索引偏移了 1
        avg_gain = (avg_gain * (period - 1) as f64 + gains[idx]) / period as f64;
        avg_loss = (avg_loss * (period - 1) as f64 + losses[idx]) / period as f64;

        if avg_loss == 0.0 {
            rsi[i] = 100.0;
        } else {
            let rs = avg_gain / avg_loss;
            rsi[i] = 100.0 - 100.0 / (1.0 + rs);
        }
    }

    rsi
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rsi_calculation() {
        let closes: Vec<f64> = (1..=30).map(|x| x as f64).collect();
        let rsi = calculate_rsi(&closes, 14);

        assert_eq!(rsi.len(), 30);
        // 前 14 个应该是 0
        assert_eq!(rsi[0], 0.0);
        // 第 14 个及以后应该有值
        assert!(rsi[14] >= 0.0 && rsi[14] <= 100.0);
    }
}
