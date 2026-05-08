//! KDJ 随机指标算法实现

use async_trait::async_trait;
use serde_json::{json, Value};

use crate::services::stop_loss_service::PriceBar;
use crate::db::models::SignalType;

use super::super::traits::IndicatorAlgorithm;
use super::super::types::IndicatorSignal;
use super::super::utils::{find_date_index, highest, lowest};

/// KDJ 算法
pub struct KdjAlgorithm;

#[async_trait]
impl IndicatorAlgorithm for KdjAlgorithm {
    fn id(&self) -> &'static str {
        "kdj"
    }

    fn name(&self) -> &'static str {
        "KDJ"
    }

    fn default_params(&self) -> Value {
        json!({
            "n": 9,
            "m1": 3,
            "m2": 3,
            "oversold": 20,
            "overbought": 80
        })
    }

    async fn calculate(&self, klines: &[PriceBar], start_date: &str, params: Option<Value>) -> Vec<IndicatorSignal> {
        if klines.len() < 20 {
            return vec![];
        }

        // 解析参数（使用默认值或自定义参数）
        let default_params = self.default_params();
        let params = params.as_ref().unwrap_or(&default_params);
        let n = params.get("n").and_then(|v| v.as_i64()).unwrap_or(9) as usize;
        let m1 = params.get("m1").and_then(|v| v.as_i64()).unwrap_or(3) as usize;
        let m2 = params.get("m2").and_then(|v| v.as_i64()).unwrap_or(3) as usize;
        let overbought = params.get("overbought").and_then(|v| v.as_f64()).unwrap_or(80.0);
        let oversold = params.get("oversold").and_then(|v| v.as_f64()).unwrap_or(20.0);

        // 提取价格数据
        let highs: Vec<f64> = klines.iter().map(|k| k.high).collect();
        let lows: Vec<f64> = klines.iter().map(|k| k.low).collect();
        let closes: Vec<f64> = klines.iter().map(|k| k.close).collect();

        // 计算 KDJ
        let (k, d, j) = calculate_kdj(&highs, &lows, &closes, n, m1, m2);

        // 找到开始统计的位置
        let start_idx = find_date_index(klines, start_date);

        // 检测信号
        let mut signals = Vec::new();

        for i in (start_idx + 1)..klines.len() {
            if k[i] == 0.0 || d[i] == 0.0 {
                continue;
            }

            // KDJ 金叉（K 上穿 D）
            if k[i - 1] <= d[i - 1] && k[i] > d[i] {
                signals.push(IndicatorSignal {
                    date: klines[i].date.clone(),
                    signal_type: SignalType::Positive,
                    signal_name: "金叉".to_string(),
                    signal_tag: "golden_cross".to_string(),
                    indicator_value: json!({
                        "k": k[i],
                        "d": d[i],
                        "j": j[i],
                        "prev_k": k[i - 1],
                        "prev_d": d[i - 1]
                    }),
                    description: Some(format!("K={:.2} 上穿 D={:.2}", k[i], d[i])),
                });
            }

            // KDJ 死叉（K 下穿 D）
            if k[i - 1] >= d[i - 1] && k[i] < d[i] {
                signals.push(IndicatorSignal {
                    date: klines[i].date.clone(),
                    signal_type: SignalType::Negative,
                    signal_name: "死叉".to_string(),
                    signal_tag: "death_cross".to_string(),
                    indicator_value: json!({
                        "k": k[i],
                        "d": d[i],
                        "j": j[i],
                        "prev_k": k[i - 1],
                        "prev_d": d[i - 1]
                    }),
                    description: Some(format!("K={:.2} 下穿 D={:.2}", k[i], d[i])),
                });
            }

            // J 值进入超买区
            if j[i - 1] <= overbought && j[i] > overbought {
                signals.push(IndicatorSignal {
                    date: klines[i].date.clone(),
                    signal_type: SignalType::Negative,
                    signal_name: "超买".to_string(),
                    signal_tag: "overbought".to_string(),
                    indicator_value: json!({
                        "k": k[i],
                        "d": d[i],
                        "j": j[i],
                        "threshold": overbought
                    }),
                    description: Some(format!("J={:.2} 进入超买区", j[i])),
                });
            }

            // J 值进入超卖区
            if j[i - 1] >= oversold && j[i] < oversold {
                signals.push(IndicatorSignal {
                    date: klines[i].date.clone(),
                    signal_type: SignalType::Positive,
                    signal_name: "超卖".to_string(),
                    signal_tag: "oversold".to_string(),
                    indicator_value: json!({
                        "k": k[i],
                        "d": d[i],
                        "j": j[i],
                        "threshold": oversold
                    }),
                    description: Some(format!("J={:.2} 进入超卖区", j[i])),
                });
            }
        }

        signals
    }
}

/// 计算 KDJ 指标
/// 返回 (K, D, J)
pub fn calculate_kdj(highs: &[f64], lows: &[f64], closes: &[f64], n: usize, m1: usize, m2: usize) -> (Vec<f64>, Vec<f64>, Vec<f64>) {
    let len = closes.len();
    if len < n {
        return (vec![0.0; len], vec![0.0; len], vec![0.0; len]);
    }

    // 计算 n 日 RSV (Raw Stochastic Value)
    let mut rsv = vec![0.0; len];
    let high_n = highest(highs, n);
    let low_n = lowest(lows, n);

    for i in (n - 1)..len {
        let range = high_n[i] - low_n[i];
        if range > 0.0 {
            rsv[i] = (closes[i] - low_n[i]) / range * 100.0;
        } else {
            rsv[i] = 50.0;
        }
    }

    // 计算 K 值：K = 平滑 RSV
    // K = (m1 - 1) / m1 * 前K + 1 / m1 * RSV
    let mut k = vec![0.0; len];
    k[n - 1] = 50.0; // 初始 K 值
    for i in n..len {
        k[i] = ((m1 - 1) as f64 * k[i - 1] + rsv[i]) / m1 as f64;
    }

    // 计算 D 值：D = 平滑 K
    // D = (m2 - 1) / m2 * 前D + 1 / m2 * K
    let mut d = vec![0.0; len];
    d[n - 1] = 50.0; // 初始 D 值
    for i in n..len {
        d[i] = ((m2 - 1) as f64 * d[i - 1] + k[i]) / m2 as f64;
    }

    // 计算 J 值：J = 3K - 2D
    let mut j = vec![0.0; len];
    for i in 0..len {
        j[i] = 3.0 * k[i] - 2.0 * d[i];
    }

    (k, d, j)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_kdj_calculation() {
        let highs: Vec<f64> = (1..=30).map(|x| x as f64 + 5.0).collect();
        let lows: Vec<f64> = (1..=30).map(|x| x as f64).collect();
        let closes: Vec<f64> = (1..=30).map(|x| x as f64 + 2.0).collect();

        let (k, d, j) = calculate_kdj(&highs, &lows, &closes, 9, 3, 3);

        assert_eq!(k.len(), 30);
        assert_eq!(d.len(), 30);
        assert_eq!(j.len(), 30);
    }
}
