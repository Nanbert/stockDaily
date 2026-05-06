use crate::services::stop_loss_service::PriceBar;
use crate::utils::error::Result;
use reqwest::Client;
use serde::Deserialize;
use std::time::Duration;

/// 新浪财经K线数据结构
#[derive(Debug, Deserialize)]
struct SinaKLineItem {
    day: String,
    open: String,
    high: String,
    low: String,
    close: String,
    volume: String,
}

/// 东方财富K线数据结构
#[derive(Debug, Deserialize)]
struct EastmoneyKLineResponse {
    data: Option<EastmoneyKLineData>,
}

#[derive(Debug, Deserialize)]
struct EastmoneyKLineData {
    klines: Vec<String>,
}

/// 转换股票代码为新浪格式
fn to_sina_code(stock_code: &str) -> String {
    if stock_code.starts_with('6') || stock_code.starts_with('5') || stock_code.starts_with("688") {
        format!("sh{}", stock_code)
    } else {
        format!("sz{}", stock_code)
    }
}

/// 转换股票代码为东方财富格式
fn to_eastmoney_code(stock_code: &str) -> String {
    if stock_code.starts_with('6') || stock_code.starts_with('5') || stock_code.starts_with("688") {
        format!("1.{}", stock_code)
    } else {
        format!("0.{}", stock_code)
    }
}

/// 从新浪财经获取历史K线数据
pub async fn get_historical_kline_from_sina(
    stock_code: &str,
    days: u32,
) -> Result<Vec<PriceBar>> {
    let sina_code = to_sina_code(stock_code);
    let url = format!(
        "https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/CN_MarketData.getKLineData?symbol={}&scale=240&ma=0&datalen={}",
        sina_code, days
    );

    let client = Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        ?;

    let response = client
        .get(&url)
        .header("Referer", "https://finance.sina.com.cn")
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .send()
        .await
        .map_err(|e| format!("新浪API请求失败: {}", e))?;

    let kline_data: Vec<SinaKLineItem> = response
        .json()
        .await
        .map_err(|e| format!("新浪API解析失败: {}", e))?;

    let result = kline_data
        .into_iter()
        .map(|item| PriceBar {
            date: item.day,
            high: item.high.parse().unwrap_or(0.0),
            low: item.low.parse().unwrap_or(0.0),
            close: item.close.parse().unwrap_or(0.0),
        })
        .filter(|bar| bar.high > 0.0 && bar.low > 0.0)
        .collect();

    Ok(result)
}

/// 从东方财富获取历史K线数据（备用）
pub async fn get_historical_kline_from_eastmoney(
    stock_code: &str,
    days: u32,
) -> Result<Vec<PriceBar>> {
    let eastmoney_code = to_eastmoney_code(stock_code);
    let url = format!(
        "https://push2his.eastmoney.com/api/qt/stock/kline/get?secid={}&ut=fa5fd1943c7b386f172d6893dbfba10b&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61&klt=101&fqt=1&end=20500101&lmt={}",
        eastmoney_code, days
    );

    let client = Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        ?;

    let response = client
        .get(&url)
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .send()
        .await
        .map_err(|e| format!("东财API请求失败: {}", e))?;

    let kline_response: EastmoneyKLineResponse = response
        .json()
        .await
        .map_err(|e| format!("东财API解析失败: {}", e))?;

    let mut result = Vec::new();

    if let Some(data) = kline_response.data {
        for kline_str in data.klines {
            let parts: Vec<&str> = kline_str.split(',').collect();
            if parts.len() >= 5 {
                result.push(PriceBar {
                    date: parts[0].to_string(),
                    high: parts[3].parse().unwrap_or(0.0),
                    low: parts[4].parse().unwrap_or(0.0),
                    close: parts[2].parse().unwrap_or(0.0),
                });
            }
        }
    }

    Ok(result)
}

/// 获取历史K线数据（优先新浪，失败回退东财）
pub async fn get_historical_kline(stock_code: &str, days: u32) -> Result<Vec<PriceBar>> {
    // 先尝试新浪
    match get_historical_kline_from_sina(stock_code, days).await {
        Ok(data) if !data.is_empty() => Ok(data),
        _ => {
            // 新浪失败，尝试东财
            get_historical_kline_from_eastmoney(stock_code, days).await
        }
    }
}

/// 实时获取最新价格（直接从API获取，不带缓存，用于刷新按钮）
/// 只获取最少天数（1天）的K线数据来获取最新收盘价
pub async fn fetch_latest_price(stock_code: &str) -> Result<f64> {
    // 优先尝试东财实时接口，备用新浪
    match get_historical_kline_from_eastmoney(stock_code, 1).await {
        Ok(data) if !data.is_empty() => {
            let latest_price = data.last().map(|bar| bar.close).unwrap_or(0.0);
            if latest_price > 0.0 {
                return Ok(latest_price);
            }
        }
        _ => {}
    }

    // 东财失败，尝试新浪
    match get_historical_kline_from_sina(stock_code, 1).await {
        Ok(data) if !data.is_empty() => {
            let latest_price = data.last().map(|bar| bar.close).unwrap_or(0.0);
            Ok(latest_price)
        }
        Err(e) => Err(e),
        _ => Ok(0.0),
    }
}
