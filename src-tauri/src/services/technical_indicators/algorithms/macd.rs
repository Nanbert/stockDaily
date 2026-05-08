//! MACD 指标算法实现

use async_trait::async_trait;
use serde_json::{json, Value};

use crate::services::stop_loss_service::PriceBar;
use crate::db::models::SignalType;

use super::super::traits::IndicatorAlgorithm;
use super::super::types::IndicatorSignal;
use super::super::utils::{ema, find_date_index};

/// MACD 算法
pub struct MacdAlgorithm;

#[async_trait]
impl IndicatorAlgorithm for MacdAlgorithm {
    fn id(&self) -> &'static str {
        "macd"
    }

    fn name(&self) -> &'static str {
        "MACD"
    }

    fn default_params(&self) -> Value {
        json!({
            "fast_period": 12,
            "slow_period": 26,
            "signal_period": 9
        })
    }

    async fn calculate(&self, klines: &[PriceBar], start_date: &str, params: Option<Value>) -> Vec<IndicatorSignal> {
        if klines.len() < 30 {
            return vec![];
        }

        // 解析参数（使用默认值或自定义参数）
        let default_params = self.default_params();
        let params = params.as_ref().unwrap_or(&default_params);
        let fast_period = params.get("fast_period").and_then(|v| v.as_i64()).unwrap_or(12) as usize;
        let slow_period = params.get("slow_period").and_then(|v| v.as_i64()).unwrap_or(26) as usize;
        let signal_period = params.get("signal_period").and_then(|v| v.as_i64()).unwrap_or(9) as usize;

        // 提取收盘价
        let closes: Vec<f64> = klines.iter().map(|k| k.close).collect();

        // 计算 MACD
        let (dif, dea, _hist) = calculate_macd(&closes, fast_period, slow_period, signal_period);

        // 找到开始统计的位置
        let start_idx = find_date_index(klines, start_date);

        // 检测金叉和死叉信号
        let mut signals = Vec::new();

        for i in (start_idx + 1)..klines.len() {
            // 确保之前的值有效
            if dif[i - 1] == 0.0 || dea[i - 1] == 0.0 || dif[i] == 0.0 || dea[i] == 0.0 {
                continue;
            }

            // 金叉：DIF 从下往上穿 DEA
            if dif[i - 1] <= dea[i - 1] && dif[i] > dea[i] {
                signals.push(IndicatorSignal {
                    date: klines[i].date.clone(),
                    signal_type: SignalType::Positive,
                    signal_name: "金叉".to_string(),
                    signal_tag: "golden_cross".to_string(),
                    indicator_value: json!({
                        "dif": dif[i],
                        "dea": dea[i],
                        "prev_dif": dif[i - 1],
                        "prev_dea": dea[i - 1]
                    }),
                    description: Some(format!("DIF={:.4} 上穿 DEA={:.4}", dif[i], dea[i])),
                });
            }

            // 死叉：DIF 从上往下穿 DEA
            if dif[i - 1] >= dea[i - 1] && dif[i] < dea[i] {
                signals.push(IndicatorSignal {
                    date: klines[i].date.clone(),
                    signal_type: SignalType::Negative,
                    signal_name: "死叉".to_string(),
                    signal_tag: "death_cross".to_string(),
                    indicator_value: json!({
                        "dif": dif[i],
                        "dea": dea[i],
                        "prev_dif": dif[i - 1],
                        "prev_dea": dea[i - 1]
                    }),
                    description: Some(format!("DIF={:.4} 下穿 DEA={:.4}", dif[i], dea[i])),
                });
            }
        }

        signals
    }
}

/// 计算 MACD 指标
/// 返回 (DIF, DEA, MACD 柱)
pub fn calculate_macd(closes: &[f64], fast: usize, slow: usize, signal: usize) -> (Vec<f64>, Vec<f64>, Vec<f64>) {
    if closes.is_empty() {
        return (vec![], vec![], vec![]);
    }

    let ema_fast = ema(closes, fast);
    let ema_slow = ema(closes, slow);

    // DIF = EMA(fast) - EMA(slow)
    let mut dif = vec![0.0; closes.len()];
    for i in 0..closes.len() {
        dif[i] = ema_fast[i] - ema_slow[i];
    }

    // DEA = EMA(DIF, signal)
    let dea = ema(&dif, signal);

    // MACD 柱 = 2 * (DIF - DEA)
    let mut macd_hist = vec![0.0; closes.len()];
    for i in 0..closes.len() {
        macd_hist[i] = 2.0 * (dif[i] - dea[i]);
    }

    (dif, dea, macd_hist)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_macd_calculation() {
        // 生成测试数据
        let closes: Vec<f64> = (1..=100).map(|x| x as f64).collect();
        let (dif, dea, hist) = calculate_macd(&closes, 12, 26, 9);

        assert_eq!(dif.len(), 100);
        assert_eq!(dea.len(), 100);
        assert_eq!(hist.len(), 100);
    }
}
