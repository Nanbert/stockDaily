//! 强力指标（Force Index）算法实现
//!
//! 出自《以交易为生》，结合价格变动和成交量，衡量多空双方力量的消长。
//!
//! 公式：强力指数 = (当日收盘价 - 前一日收盘价) × 当日成交量
//!
//! 使用 2 日 EMA 平滑用于精准进出场，使用 13 日 EMA 平滑用于长期趋势判断。

use async_trait::async_trait;
use serde_json::{json, Value};

use crate::services::stop_loss_service::PriceBar;
use crate::db::models::SignalType;

use super::super::traits::IndicatorAlgorithm;
use super::super::types::IndicatorSignal;
use super::super::utils::{ema, find_date_index};

/// 强力指标算法
pub struct ForceIndexAlgorithm;

#[async_trait]
impl IndicatorAlgorithm for ForceIndexAlgorithm {
    fn id(&self) -> &'static str {
        "force_index"
    }

    fn name(&self) -> &'static str {
        "强力指标"
    }

    fn default_params(&self) -> Value {
        json!({
            "short_period": 2,      // 短期平滑周期
            "long_period": 13,      // 长期平滑周期
            "extreme_lookback": 40, // 极端值计算回溯期（约2个月）
            "extreme_high_mult": 8.0,  // 极端强势倍数
            "extreme_low_mult": 4.0,   // 极端弱势倍数
            "divergence_lookback": 10, // 背离检测回溯期
            "bearish_divergence_threshold": 0.8,  // 顶背离阈值
            "bullish_divergence_threshold": 1.2,  // 底背离阈值
        })
    }

    async fn calculate(&self, klines: &[PriceBar], start_date: &str, params: Option<Value>) -> Vec<IndicatorSignal> {
        if klines.len() < 30 {
            return vec![];
        }

        // 解析参数
        let default_params = self.default_params();
        let params = params.as_ref().unwrap_or(&default_params);
        let short_period = params.get("short_period").and_then(|v| v.as_i64()).unwrap_or(2) as usize;
        let long_period = params.get("long_period").and_then(|v| v.as_i64()).unwrap_or(13) as usize;
        let extreme_lookback = params.get("extreme_lookback").and_then(|v| v.as_i64()).unwrap_or(40) as usize;
        let extreme_high_mult = params.get("extreme_high_mult").and_then(|v| v.as_f64()).unwrap_or(8.0);
        let extreme_low_mult = params.get("extreme_low_mult").and_then(|v| v.as_f64()).unwrap_or(4.0);
        let divergence_lookback = params.get("divergence_lookback").and_then(|v| v.as_i64()).unwrap_or(10) as usize;
        let bearish_divergence_threshold = params.get("bearish_divergence_threshold").and_then(|v| v.as_f64()).unwrap_or(0.8);
        let bullish_divergence_threshold = params.get("bullish_divergence_threshold").and_then(|v| v.as_f64()).unwrap_or(1.2);

        // 计算强力指数
        let (_force_raw, force_ema2, force_ema13) = calculate_force_index(klines, short_period, long_period);

        // 找到开始统计的位置
        let start_idx = find_date_index(klines, start_date);

        // 检测信号
        let mut signals = Vec::new();

        for i in (start_idx + 1)..klines.len() {
            // 确保数据有效
            if force_ema2[i] == 0.0 || force_ema2[i - 1] == 0.0 {
                continue;
            }

            // 1. 零线穿越：由负转正（买入信号）
            if force_ema2[i - 1] <= 0.0 && force_ema2[i] > 0.0 {
                signals.push(IndicatorSignal {
                    date: klines[i].date.clone(),
                    signal_type: SignalType::Positive,
                    signal_name: "转强买入".to_string(),
                    signal_tag: "cross_up_zero".to_string(),
                    indicator_value: json!({
                        "force_ema2": force_ema2[i],
                        "force_ema13": force_ema13[i],
                        "prev_force_ema2": force_ema2[i - 1],
                        "price": klines[i].close,
                        "prev_price": klines[i - 1].close,
                    }),
                    description: Some(format!("2日强力均线由负转正，值={:.0}", force_ema2[i])),
                });
            }

            // 2. 零线穿越：由正转负（卖出信号）
            if force_ema2[i - 1] >= 0.0 && force_ema2[i] < 0.0 {
                signals.push(IndicatorSignal {
                    date: klines[i].date.clone(),
                    signal_type: SignalType::Negative,
                    signal_name: "转弱卖出".to_string(),
                    signal_tag: "cross_down_zero".to_string(),
                    indicator_value: json!({
                        "force_ema2": force_ema2[i],
                        "force_ema13": force_ema13[i],
                        "prev_force_ema2": force_ema2[i - 1],
                        "price": klines[i].close,
                        "prev_price": klines[i - 1].close,
                    }),
                    description: Some(format!("2日强力均线由正转负，值={:.0}", force_ema2[i])),
                });
            }

            // 计算极端值阈值（仅当有足够回溯数据时）
            if i >= extreme_lookback {
                let window = &force_ema2[i - extreme_lookback..i];
                let avg_abs = window.iter().map(|&x| x.abs()).sum::<f64>() / extreme_lookback as f64;

                if avg_abs > 0.0 {
                    // 3. 极端强势信号
                    if force_ema2[i].abs() > avg_abs * extreme_high_mult && force_ema2[i] > 0.0 {
                        signals.push(IndicatorSignal {
                            date: klines[i].date.clone(),
                            signal_type: SignalType::Neutral,
                            signal_name: "极端强势".to_string(),
                            signal_tag: "extreme_strong".to_string(),
                            indicator_value: json!({
                                "force_ema2": force_ema2[i],
                                "avg_abs": avg_abs,
                                "ratio": force_ema2[i].abs() / avg_abs,
                                "price": klines[i].close,
                            }),
                            description: Some(format!("强力指标远超平均，多头狂热，当前值={:.0}", force_ema2[i])),
                        });
                    }

                    // 4. 极端弱势信号
                    if force_ema2[i].abs() > avg_abs * extreme_low_mult && force_ema2[i] < 0.0 {
                        signals.push(IndicatorSignal {
                            date: klines[i].date.clone(),
                            signal_type: SignalType::Neutral,
                            signal_name: "极端弱势".to_string(),
                            signal_tag: "extreme_weak".to_string(),
                            indicator_value: json!({
                                "force_ema2": force_ema2[i],
                                "avg_abs": avg_abs,
                                "ratio": force_ema2[i].abs() / avg_abs,
                                "price": klines[i].close,
                            }),
                            description: Some(format!("强力指标远低于平均，空方恐慌，当前值={:.0}", force_ema2[i])),
                        });
                    }
                }
            }
        }

        // 5. 检测顶背离和底背离（单独循环，需要更多上下文）
        for i in (start_idx + divergence_lookback..klines.len()).rev() {
            if force_ema2[i] == 0.0 {
                continue;
            }

            // 查找区间内的价格和指标极值
            let price_window: Vec<f64> = klines[i - divergence_lookback..=i].iter().map(|k| k.close).collect();
            let force_window: Vec<f64> = force_ema2[i - divergence_lookback..=i].to_vec();

            let price_high = price_window.iter().fold(f64::NEG_INFINITY, |a, &b| a.max(b));
            let price_low = price_window.iter().fold(f64::INFINITY, |a, &b| a.min(b));
            let force_high = force_window.iter().fold(f64::NEG_INFINITY, |a, &b| a.max(b));
            let force_low = force_window.iter().fold(f64::INFINITY, |a, &b| a.min(b));

            // 当前价格是区间新高
            if klines[i].close >= price_high && force_ema2[i] < force_high * bearish_divergence_threshold {
                signals.push(IndicatorSignal {
                    date: klines[i].date.clone(),
                    signal_type: SignalType::Negative,
                    signal_name: "顶背离".to_string(),
                    signal_tag: "bearish_divergence".to_string(),
                    indicator_value: json!({
                        "price": klines[i].close,
                        "price_high": price_high,
                        "force_current": force_ema2[i],
                        "force_high": force_high,
                        "threshold": bearish_divergence_threshold,
                    }),
                    description: Some("价格创新高但强力指标未能同步，顶背离".to_string()),
                });
            }

            // 当前价格是区间新低
            if klines[i].close <= price_low && force_ema2[i] > force_low * bullish_divergence_threshold && force_low < 0.0 {
                signals.push(IndicatorSignal {
                    date: klines[i].date.clone(),
                    signal_type: SignalType::Positive,
                    signal_name: "底背离".to_string(),
                    signal_tag: "bullish_divergence".to_string(),
                    indicator_value: json!({
                        "price": klines[i].close,
                        "price_low": price_low,
                        "force_current": force_ema2[i],
                        "force_low": force_low,
                        "threshold": bullish_divergence_threshold,
                    }),
                    description: Some("价格创新低但强力指标未能同步，底背离".to_string()),
                });
            }
        }

        // 按日期排序
        signals.sort_by(|a, b| a.date.cmp(&b.date));

        signals
    }
}

/// 计算强力指数
/// 返回 (原始强力指数, 2日EMA平滑, 13日EMA平滑)
pub fn calculate_force_index(klines: &[PriceBar], short_period: usize, long_period: usize) -> (Vec<f64>, Vec<f64>, Vec<f64>) {
    if klines.len() < 2 {
        return (vec![], vec![], vec![]);
    }

    // 计算原始强力指数（index 0 为 0，有效值从 index 1 开始）
    let mut force_raw = vec![0.0; klines.len()];
    for i in 1..klines.len() {
        force_raw[i] = (klines[i].close - klines[i - 1].close) * klines[i].volume;
    }

    // 跳过第一个无效的 0 值，从 index 1 开始计算 EMA
    let force_raw_valid = &force_raw[1..];
    let ema_short_valid = ema(force_raw_valid, short_period);
    let ema_long_valid = ema(force_raw_valid, long_period);

    // 结果前面补一个 0 保持长度对齐
    let mut force_ema_short = vec![0.0];
    force_ema_short.extend(ema_short_valid);
    let mut force_ema_long = vec![0.0];
    force_ema_long.extend(ema_long_valid);

    (force_raw, force_ema_short, force_ema_long)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_force_index_calculation() {
        // 生成测试数据：每天涨1元，成交量固定
        let klines: Vec<PriceBar> = (0..5).map(|i| PriceBar {
            date: format!("2024-01-{:02}", i + 1),
            high: 100.0 + i as f64,
            low: 99.0 + i as f64,
            close: 100.0 + i as f64,
            volume: 100000.0,
        }).collect();

        let (force_raw, force_ema2, force_ema13) = calculate_force_index(&klines, 2, 13);

        assert_eq!(force_raw.len(), 5);
        assert_eq!(force_ema2.len(), 5);
        assert_eq!(force_ema13.len(), 5);
        assert_eq!(force_raw[0], 0.0); // 第一天没有前收盘价

        // force_raw[1..] 都是 100000.0 (因为每天涨1元 * 100000成交量)
        for i in 1..5 {
            assert!((force_raw[i] - 100000.0).abs() < 0.001);
        }

        // EMA2 计算验证（跳过无效的第一个0）
        // 有效数据: [100000, 100000, 100000, 100000] (对应 index 1-4)
        // period=2: alpha = 2/3
        // EMA[1] = SMA(100000, 100000) = 100000
        // EMA[2] = 2/3*100000 + 1/3*100000 = 100000
        assert!((force_ema2[2] - 100000.0).abs() < 0.001);
    }
}
