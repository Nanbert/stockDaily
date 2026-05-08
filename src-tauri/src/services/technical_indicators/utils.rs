//! 技术指标通用工具函数

/// 计算指数移动平均 (EMA)
pub fn ema(data: &[f64], period: usize) -> Vec<f64> {
    if period == 0 || data.is_empty() {
        return vec![0.0; data.len()];
    }

    let mut result = vec![0.0; data.len()];
    let alpha = 2.0 / (period + 1) as f64;

    // 前 period 个数据使用 SMA 作为初始 EMA
    let mut initial_sum = 0.0;
    for i in 0..period.min(data.len()) {
        initial_sum += data[i];
        if i == period - 1 {
            result[i] = initial_sum / period as f64;
        }
    }

    // 后续数据使用 EMA 公式
    for i in period..data.len() {
        result[i] = alpha * data[i] + (1.0 - alpha) * result[i - 1];
    }

    result
}

/// 计算 n 日内最高值
pub fn highest(highs: &[f64], period: usize) -> Vec<f64> {
    if period == 0 || highs.is_empty() {
        return vec![0.0; highs.len()];
    }

    let mut result = Vec::with_capacity(highs.len());
    let mut window = Vec::with_capacity(period);

    for (i, &h) in highs.iter().enumerate() {
        window.push(h);
        if window.len() > period {
            window.remove(0);
        }
        if i >= period - 1 {
            result.push(*window.iter().max_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal)).unwrap_or(&0.0));
        } else {
            result.push(0.0);
        }
    }

    result
}

/// 计算 n 日内最低值
pub fn lowest(lows: &[f64], period: usize) -> Vec<f64> {
    if period == 0 || lows.is_empty() {
        return vec![0.0; lows.len()];
    }

    let mut result = Vec::with_capacity(lows.len());
    let mut window = Vec::with_capacity(period);

    for (i, &l) in lows.iter().enumerate() {
        window.push(l);
        if window.len() > period {
            window.remove(0);
        }
        if i >= period - 1 {
            result.push(*window.iter().min_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal)).unwrap_or(&0.0));
        } else {
            result.push(0.0);
        }
    }

    result
}

/// 找到指定日期在 K 线数组中的索引
/// 如果找不到，返回第一个不小于该日期的位置，或数组末尾
pub fn find_date_index(klines: &[crate::services::stop_loss_service::PriceBar], target_date: &str) -> usize {
    for (i, k) in klines.iter().enumerate() {
        if k.date.as_str() >= target_date {
            return i;
        }
    }
    klines.len().saturating_sub(1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ema() {
        let data = [1.0, 2.0, 3.0, 4.0, 5.0];
        let result = ema(&data, 3);
        // 前两个是 0，第三个是 SMA(1,2,3) = 2
        // 第四个: 2/4 * 4 + 2/4 * 2 = 3.0
        assert!((result[2] - 2.0).abs() < 0.001);
    }
}
