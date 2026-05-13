use crate::services::stop_loss_service::PriceBar;
use crate::utils::error::Result;
use once_cell::sync::Lazy;
use reqwest::Client;
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// 新浪财经K线数据结构
#[derive(Debug, Deserialize)]
struct SinaKLineItem {
    day: String,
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
            volume: item.volume.parse().unwrap_or(0.0),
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
            if parts.len() >= 6 {
                result.push(PriceBar {
                    date: parts[0].to_string(),
                    high: parts[3].parse().unwrap_or(0.0),
                    low: parts[4].parse().unwrap_or(0.0),
                    close: parts[2].parse().unwrap_or(0.0),
                    volume: parts[5].parse().unwrap_or(0.0),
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

// ========== K线数据缓存 ==========

/// K线缓存条目
struct KlineCacheEntry {
    data: Vec<PriceBar>,
    timestamp: Instant,
}

/// 全局K线缓存：(股票代码, 天数) -> 缓存数据
static KLINE_CACHE: Lazy<Mutex<HashMap<(String, u32), KlineCacheEntry>>> =
    Lazy::new(|| Mutex::new(HashMap::new()));

/// 缓存过期时间（5分钟）
const CACHE_EXPIRY: Duration = Duration::from_secs(300);

/// 从缓存获取K线数据，如果缓存失效则重新获取
pub async fn get_historical_kline_cached(stock_code: &str, days: u32) -> Result<Vec<PriceBar>> {
    let key = (stock_code.to_string(), days);

    // 先检查缓存
    {
        let cache = KLINE_CACHE.lock().map_err(|_| "缓存锁获取失败")?;
        if let Some(entry) = cache.get(&key) {
            if entry.timestamp.elapsed() < CACHE_EXPIRY {
                return Ok(entry.data.clone());
            }
        }
    }

    // 缓存失效或不存在，重新获取
    let data = get_historical_kline(stock_code, days).await?;

    // 更新缓存
    {
        let mut cache = KLINE_CACHE.lock().map_err(|_| "缓存锁获取失败")?;
        cache.insert(key, KlineCacheEntry {
            data: data.clone(),
            timestamp: Instant::now(),
        });
    }

    Ok(data)
}

/// 实时获取最新价格（直接从东财实时接口获取，不带缓存）
pub async fn fetch_latest_price(stock_code: &str) -> Result<f64> {
    // 优先使用东财实时盘口接口（真正的实时价格）
    match get_realtime_analysis(stock_code).await {
        Ok(data) if data.current_price > 0.0 => {
            return Ok(data.current_price);
        }
        _ => {}
    }

    // 实时接口失败，降级使用K线接口获取最新收盘价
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

/// 实时盘口分析数据（用于人工研判）
#[derive(Debug, Clone, serde::Serialize, specta::Type)]
pub struct RealtimeAnalysisData {
    pub stock_code: String,
    pub stock_name: String,
    pub current_price: f64,      // 当前价
    pub change_percent: f64,     // 涨跌幅(%)
    pub volume_ratio: f64,       // 量比
    pub turnover_rate: f64,      // 换手率(%)
    pub volume: i64,             // 成交量(手)
}

/// 东方财富盘口分析API响应结构
#[derive(Debug, Deserialize)]
struct EastmoneyAnalysisResponse {
    data: Option<EastmoneyAnalysisData>,
}

#[derive(Debug, Deserialize)]
struct EastmoneyAnalysisData {
    f58: Option<String>,     // 股票名称
    f43: Option<f64>,        // 当前价 (*100)
    f170: Option<f64>,       // 涨跌幅 (*100)
    f168: Option<f64>,       // 量比 (*100)
    f173: Option<f64>,       // 换手率 (%)
    f47: Option<i64>,        // 成交量 (手)
}

/// 获取盘口分析实时数据（量比、换手率等）
pub async fn get_realtime_analysis(stock_code: &str) -> Result<RealtimeAnalysisData> {
    let eastmoney_code = to_eastmoney_code(stock_code);
    let url = format!(
        "https://push2.eastmoney.com/api/qt/stock/get?secid={}&ut=fa5fd1943c7b386f172d6893dbfba10b&fields=f43,f58,f168,f170,f173,f47",
        eastmoney_code
    );

    let client = Client::builder()
        .timeout(Duration::from_secs(10))
        .build()?;

    let response = client
        .get(&url)
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .send()
        .await
        .map_err(|e| format!("盘口分析API请求失败: {}", e))?;

    let analysis_response: EastmoneyAnalysisResponse = response
        .json()
        .await
        .map_err(|e| format!("盘口分析API解析失败: {}", e))?;

    let data = analysis_response.data
        .ok_or_else(|| "盘口分析数据为空".to_string())?;

    Ok(RealtimeAnalysisData {
        stock_code: stock_code.to_string(),
        stock_name: data.f58.unwrap_or_default(),
        current_price: data.f43.unwrap_or(0.0) / 100.0,
        change_percent: data.f170.unwrap_or(0.0) / 100.0,
        volume_ratio: data.f168.unwrap_or(0.0) / 100.0,
        turnover_rate: data.f173.unwrap_or(0.0),
        volume: data.f47.unwrap_or(0),
    })
}

