use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use specta::Type;

// ========== 枚举类型 ==========
// 预留类型定义，供未来使用

#[derive(Debug, Clone, Copy, Serialize, Deserialize, sqlx::Type, PartialEq, Eq, Type)]
#[sqlx(type_name = "TEXT", rename_all = "UPPERCASE")]
#[serde(rename_all = "UPPERCASE")]
pub enum TradeType {
    Buy,
    Sell,
}


#[derive(Debug, Clone, Copy, Serialize, Deserialize, sqlx::Type, PartialEq, Eq, Type)]
#[sqlx(type_name = "TEXT", rename_all = "UPPERCASE")]
#[serde(rename_all = "UPPERCASE")]
pub enum TradeStatus {
    Open,
    Closed,
}


#[derive(Debug, Clone, Copy, Serialize, Deserialize, sqlx::Type, PartialEq, Eq, Type)]
#[sqlx(type_name = "TEXT", rename_all = "UPPERCASE")]
#[serde(rename_all = "UPPERCASE")]
pub enum TradeCategory {
    Init,
    Add,
    #[serde(rename = "T_BUY")]
    #[sqlx(rename = "T_BUY")]
    TBuy,
    #[serde(rename = "T_SELL")]
    #[sqlx(rename = "T_SELL")]
    TSell,
    Close,
}


#[derive(Debug, Clone, Copy, Serialize, Deserialize, sqlx::Type, PartialEq, Eq, Type)]
#[sqlx(type_name = "TEXT", rename_all = "UPPERCASE")]
#[serde(rename_all = "UPPERCASE")]
pub enum SignalType {
    Positive,
    Negative,
    Neutral,
}

// ========== 共享验证工具函数 ==========

fn validate_stock_code(code: &str) -> Result<(), String> {
    if code.trim().is_empty() {
        return Err("股票代码不能为空".to_string());
    }
    Ok(())
}

fn validate_stock_name(name: &str) -> Result<(), String> {
    if name.trim().is_empty() {
        return Err("股票名称不能为空".to_string());
    }
    Ok(())
}

fn validate_trade_date(date: &str) -> Result<(), String> {
    if chrono::NaiveDate::parse_from_str(date, "%Y-%m-%d").is_err() {
        return Err("日期格式必须是 YYYY-MM-DD".to_string());
    }
    Ok(())
}

fn validate_quantity(quantity: f64) -> Result<(), String> {
    if quantity <= 0.0 {
        return Err("数量必须大于 0".to_string());
    }
    Ok(())
}

fn validate_price(price: f64) -> Result<(), String> {
    if price <= 0.0 {
        return Err("价格必须大于 0".to_string());
    }
    Ok(())
}

fn validate_fee(fee: f64, name: &str) -> Result<(), String> {
    if fee < 0.0 {
        return Err(format!("{name}不能为负数"));
    }
    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
#[serde(rename_all = "snake_case")]
pub struct Trade {
    pub id: i64,
    pub stock_code: String,
    pub stock_name: String,
    pub trade_type: TradeType,
    pub trade_date: String,
    pub quantity: f64,
    pub price: f64,
    pub amount: f64,
    pub commission: f64,
    pub stamp_tax: f64,
    pub transfer_fee: f64,
    pub net_amount: f64,
    pub realized_pnl: f64,
    pub is_t_trade: bool,
    pub t_pair_id: Option<i64>,
    pub trade_set_id: Option<i64>,
    pub trade_category: Option<TradeCategory>,
    pub paired_quantity: f64,
    pub unpaired_quantity: f64,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, Type)]
pub struct CreateTradeDto {
    pub stock_code: String,
    pub stock_name: String,
    pub trade_type: TradeType,
    pub trade_date: String,
    pub quantity: f64,
    pub price: f64,
    pub commission: f64,
    pub stamp_tax: f64,
    pub transfer_fee: f64,
    pub notes: Option<String>,
}

impl CreateTradeDto {
    pub fn validate(&self) -> Result<(), String> {
        validate_stock_code(&self.stock_code)?;
        validate_stock_name(&self.stock_name)?;
        validate_trade_date(&self.trade_date)?;
        validate_quantity(self.quantity)?;
        validate_price(self.price)?;
        validate_fee(self.commission, "佣金")?;
        validate_fee(self.stamp_tax, "印花税")?;
        validate_fee(self.transfer_fee, "过户费")?;
        Ok(())
    }
}

#[derive(Debug, Deserialize, Type)]
pub struct UpdateTradeDto {
    pub stock_code: Option<String>,
    pub stock_name: Option<String>,
    pub trade_type: Option<TradeType>,
    pub trade_date: Option<String>,
    pub quantity: Option<f64>,
    pub price: Option<f64>,
    pub commission: Option<f64>,
    pub stamp_tax: Option<f64>,
    pub transfer_fee: Option<f64>,
    pub notes: Option<String>,
}

impl UpdateTradeDto {
    pub fn validate(&self) -> Result<(), String> {
        if let Some(stock_code) = &self.stock_code {
            validate_stock_code(stock_code)?;
        }
        if let Some(stock_name) = &self.stock_name {
            validate_stock_name(stock_name)?;
        }
        if let Some(trade_date) = &self.trade_date {
            validate_trade_date(trade_date)?;
        }
        if let Some(quantity) = self.quantity {
            validate_quantity(quantity)?;
        }
        if let Some(price) = self.price {
            validate_price(price)?;
        }
        if let Some(commission) = self.commission {
            validate_fee(commission, "佣金")?;
        }
        if let Some(stamp_tax) = self.stamp_tax {
            validate_fee(stamp_tax, "印花税")?;
        }
        if let Some(transfer_fee) = self.transfer_fee {
            validate_fee(transfer_fee, "过户费")?;
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
#[serde(rename_all = "snake_case")]
pub struct Position {
    pub id: i64,
    pub stock_code: String,
    pub stock_name: String,
    pub quantity: f64,
    pub avg_cost: f64,
    pub total_investment: f64,
    pub total_realized_pnl: f64,
    pub total_t_pnl: f64,
    pub t_count: i64,
    pub t_success_count: i64,
    pub first_buy_date: Option<String>,
    pub last_trade_date: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
pub struct TTradePair {
    pub id: i64,
    pub stock_code: String,
    pub t_date: String,
    pub buy_trade_id: i64,
    pub sell_trade_id: i64,
    pub t_quantity: f64,
    pub t_pnl: f64,
    pub t_cost: f64,
    pub trade_set_id: Option<i64>,
    pub notes: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
pub struct TPairWithDetail {
    pub id: i64,
    pub stock_code: String,
    pub t_date: String,
    pub buy_trade_id: i64,
    pub sell_trade_id: i64,
    pub t_quantity: f64,
    pub t_pnl: f64,
    pub t_cost: f64,
    pub created_at: String,
    // 买入信息
    pub buy_date: String,
    pub buy_price: f64,
    pub buy_commission: f64,
    pub buy_transfer_fee: f64,
    // 卖出信息
    pub sell_date: String,
    pub sell_price: f64,
    pub sell_commission: f64,
    pub sell_stamp_tax: f64,
    pub sell_transfer_fee: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct BasicStats {
    pub total_trades: i64,
    pub win_trades: i64,
    pub lose_trades: i64,
    pub win_rate: f64,
    pub total_pnl: f64,
    pub avg_pnl: f64,
    pub max_profit: f64,
    pub max_loss: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct EquityPoint {
    pub date: String,
    pub equity: f64,
}

// ========== Trade Set System ==========
// 完整交易 - 统一管理进行中和已完成的交易

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct CreateTradeSetDto {
    pub stock_code: String,
    pub stock_name: String,
    pub start_date: String,
}

/// 完整交易（Trade Set）- 包含进行中和已完成状态
#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
pub struct TradeSet {
    pub id: i64,
    pub stock_code: String,
    pub stock_name: String,
    pub start_date: String,
    pub end_date: Option<String>,            // 平仓日期（None表示进行中）
    pub status: TradeStatus,                 // OPEN | CLOSED
    pub current_quantity: f64,                // 当前持仓数量
    pub avg_cost: f64,                        // 平均成本
    pub total_buy_quantity: f64,              // 总买入股数
    pub total_sell_quantity: f64,             // 总卖出股数
    pub total_buy_amount: f64,                // 总买入金额
    pub total_sell_amount: f64,               // 总卖出金额
    pub total_commission: f64,                // 总手续费
    pub total_stamp_tax: f64,                 // 总印花税
    pub total_transfer_fee: f64,              // 总过户费
    pub net_profit: f64,                      // 净盈亏
    pub profit_rate: f64,                     // 收益率
    pub total_t_pnl: f64,                     // 做T总盈亏
    pub t_count: i64,                         // 做T次数
    pub t_success_count: i64,                 // 做T盈利次数
    pub buy_count: i64,                       // 买入次数
    pub sell_count: i64,                      // 卖出次数
    pub hold_days: i64,                       // 持仓天数（平仓时计算）
    pub notes: Option<String>,
    pub indicator_stats: Option<String>,      // 技术指标统计（JSON格式）
    pub created_at: String,
    pub updated_at: String,
    pub closed_at: Option<String>,
}

/// 完整交易操作明细
#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
pub struct TradeSetOperation {
    pub id: i64,
    pub trade_set_id: i64,
    pub original_trade_id: i64,
    pub trade_type: TradeType,
    pub trade_category: TradeCategory,
    pub trade_date: String,
    pub quantity: f64,
    pub price: f64,
    pub amount: f64,
    pub commission: f64,
    pub stamp_tax: f64,
    pub transfer_fee: f64,
    pub t_pnl: Option<f64>,
    pub t_pair_id: Option<i64>,
    pub created_at: String,
}

/// 带完整交易信息的Trade扩展模型
#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
pub struct TradeWithSet {
    pub id: i64,
    pub stock_code: String,
    pub stock_name: String,
    pub trade_type: TradeType,
    pub trade_date: String,
    pub quantity: f64,
    pub price: f64,
    pub amount: f64,
    pub commission: f64,
    pub stamp_tax: f64,
    pub transfer_fee: f64,
    pub net_amount: f64,
    pub realized_pnl: f64,
    pub is_t_trade: bool,
    pub t_pair_id: Option<i64>,
    pub trade_set_id: Option<i64>,           // 所属完整交易ID
    pub trade_category: Option<TradeCategory>,       // 操作分类
    pub paired_quantity: f64,                 // 已配对数量
    pub unpaired_quantity: f64,               // 未配对数量
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

// ========== 系统配置 ==========

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
pub struct SystemConfig {
    pub id: i64,
    pub config_key: String,
    pub config_value: String,
    pub config_type: String,
    pub description: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct FeeConfig {
    pub commission_rate: f64,
    pub stamp_tax_rate: f64,
    pub transfer_fee_rate: f64,
    pub min_commission: f64,
}

impl Default for FeeConfig {
    fn default() -> Self {
        Self {
            commission_rate: 0.0003,
            stamp_tax_rate: 0.0005,
            transfer_fee_rate: 0.00001,
            min_commission: 5.0,
        }
    }
}

#[derive(Debug, Deserialize, Type)]
pub struct UpdateFeeConfigDto {
    pub commission_rate: f64,
    pub stamp_tax_rate: f64,
    pub transfer_fee_rate: f64,
    pub min_commission: f64,
}

// ========== 交易日志系统 ==========

#[derive(Debug, Clone, Copy, Serialize, Deserialize, sqlx::Type, PartialEq, Eq, Type)]
#[sqlx(type_name = "TEXT")]
pub enum JournalType {
    #[sqlx(rename = "BUY_ANALYSIS")]
    #[serde(rename = "BUY_ANALYSIS")]
    BuyAnalysis,      // 买入分析
    #[sqlx(rename = "HOLD_OBSERVATION")]
    #[serde(rename = "HOLD_OBSERVATION")]
    HoldObservation,  // 持仓观察
    #[sqlx(rename = "SELL_REFLECTION")]
    #[serde(rename = "SELL_REFLECTION")]
    SellReflection,   // 卖出反思
    #[sqlx(rename = "DAILY_REVIEW")]
    #[serde(rename = "DAILY_REVIEW")]
    DailyReview,      // 每日复盘
    #[sqlx(rename = "GENERAL")]
    #[serde(rename = "GENERAL")]
    General,          // 通用记录
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
#[serde(rename_all = "snake_case")]
pub struct TradeJournal {
    pub id: i64,
    pub title: String,
    pub content: String,
    pub stock_code: Option<String>,
    pub stock_name: Option<String>,
    pub trade_id: Option<i64>,
    pub trade_set_id: Option<i64>,
    pub operation_id: Option<i64>,  // 关联完整交易中的具体操作
    pub journal_type: JournalType,
    pub tags: Option<String>,
    pub emotion_score: Option<i64>,
    pub execution_score: Option<i64>,
    pub action_items: Option<String>,
    pub journal_date: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, Type)]
pub struct CreateJournalDto {
    pub title: String,
    pub content: String,
    pub stock_code: Option<String>,
    pub stock_name: Option<String>,
    pub trade_id: Option<i64>,
    pub trade_set_id: Option<i64>,
    pub operation_id: Option<i64>,  // 关联完整交易中的具体操作
    pub journal_type: JournalType,
    pub tags: Option<String>,
    pub emotion_score: Option<i64>,
    pub execution_score: Option<i64>,
    pub action_items: Option<String>,
    pub journal_date: String,
}

impl CreateJournalDto {
    pub fn validate(&self) -> Result<(), String> {
        if self.title.trim().is_empty() {
            return Err("标题不能为空".to_string());
        }
        if self.content.trim().is_empty() {
            return Err("内容不能为空".to_string());
        }
        if self.journal_date.trim().is_empty() {
            return Err("日志日期不能为空".to_string());
        }
        if chrono::NaiveDate::parse_from_str(&self.journal_date, "%Y-%m-%d").is_err() {
            return Err("日期格式必须是 YYYY-MM-DD".to_string());
        }
        if let Some(score) = self.emotion_score {
            if !(1..=10).contains(&score) {
                return Err("情绪评分必须在 1-10 之间".to_string());
            }
        }
        if let Some(score) = self.execution_score {
            if !(1..=10).contains(&score) {
                return Err("执行符合度评分必须在 1-10 之间".to_string());
            }
        }
        Ok(())
    }
}

#[derive(Debug, Deserialize, Type)]
pub struct UpdateJournalDto {
    pub title: Option<String>,
    pub content: Option<String>,
    pub stock_code: Option<String>,
    pub stock_name: Option<String>,
    pub trade_id: Option<i64>,
    pub trade_set_id: Option<i64>,
    pub operation_id: Option<i64>,  // 关联完整交易中的具体操作
    pub journal_type: Option<JournalType>,
    pub tags: Option<String>,
    pub emotion_score: Option<i64>,
    pub execution_score: Option<i64>,
    pub action_items: Option<String>,
    pub journal_date: Option<String>,
}

impl UpdateJournalDto {
    pub fn validate(&self) -> Result<(), String> {
        if let Some(title) = &self.title {
            if title.trim().is_empty() {
                return Err("标题不能为空".to_string());
            }
        }
        if let Some(content) = &self.content {
            if content.trim().is_empty() {
                return Err("内容不能为空".to_string());
            }
        }
        if let Some(date) = &self.journal_date {
            if chrono::NaiveDate::parse_from_str(date, "%Y-%m-%d").is_err() {
                return Err("日期格式必须是 YYYY-MM-DD".to_string());
            }
        }
        if let Some(score) = self.emotion_score {
            if !(1..=10).contains(&score) {
                return Err("情绪评分必须在 1-10 之间".to_string());
            }
        }
        if let Some(score) = self.execution_score {
            if !(1..=10).contains(&score) {
                return Err("执行符合度评分必须在 1-10 之间".to_string());
            }
        }
        Ok(())
    }
}

/// 用于日志关联选择的操作信息
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct OperationForLink {
    pub operation_id: i64,
    pub trade_id: i64,
    pub trade_set_id: i64,
    pub category: TradeCategory,
    pub date: String,
    pub quantity: f64,
    pub price: f64,
    pub amount: f64,
    pub description: String,
}

/// 用于日志关联选择的完整交易信息
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct TradeSetForLink {
    pub trade_set_id: i64,
    pub stock_code: String,
    pub stock_name: String,
    pub start_date: String,
    pub status: TradeStatus,
    pub operations: Vec<OperationForLink>,
}

/// 股票选项（用于下拉选择）
#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
pub struct StockOption {
    pub stock_code: String,
    pub stock_name: String,
}

#[derive(Debug, Deserialize, Type)]
pub struct JournalQueryParams {
    pub stock_code: Option<String>,
    pub trade_set_id: Option<i64>,
    pub journal_type: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

// ========== 策略选股系统 ==========

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
pub struct Watchlist {
    pub id: i64,
    pub stock_code: String,
    pub stock_name: String,
    pub added_reason: Option<String>,
    pub added_at: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
pub struct StrategySignal {
    pub id: i64,
    pub strategy_name: String,
    pub stock_code: String,
    pub stock_name: String,
    pub signal_type: String,
    pub signal_strength: Option<f64>,
    pub weight: Option<f64>,
    pub generated_at: String,
    pub is_viewed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrategyStockResult {
    pub stock_code: String,
    pub stock_name: String,
    pub weight: f64,
    pub signal_type: String,
    pub signal_strength: f64,
    pub momentum: Option<f64>,
    pub rsi: Option<f64>,
    pub volatility: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrategyResult {
    pub strategy_name: String,
    pub selected_stocks: Vec<StrategyStockResult>,
    pub execution_time: String,
    pub latest_data_date: Option<String>,
}

// ========== 游戏化系统模型 ==========

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
pub struct Badge {
    pub id: i64,
    pub badge_key: String,
    pub badge_name: String,
    pub category: String,
    pub rarity: String,
    pub is_seasonal: bool,
    pub season: Option<String>,
    pub unlocked_at: Option<String>,
    pub progress: f64,
    pub is_unlocked: bool,
    pub is_celebrated: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
pub struct TRegret {
    pub id: i64,
    pub stock_code: String,
    pub stock_name: String,
    pub position_id: Option<i64>,
    pub peak_profit: f64,
    pub peak_profit_rate: f64,
    pub final_profit: f64,
    pub regret_amount: f64,
    pub peak_time: String,
    pub sell_time: String,
    pub hold_duration_minutes: Option<i64>,
    pub notes: Option<String>,
    pub created_at: String,
}

/// 投资树状态 DTO
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct TreeState {
    pub tree_level: i32,
    pub total_score: f64,
    pub profit_score: f64,
    pub t_score: f64,
    pub time_score: f64,
    pub hold_days: i64,
    pub t_success_count: i64,
    pub profit_rate: f64,
}

// ========== Quote 系统 ==========

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
#[serde(rename_all = "snake_case")]
pub struct Quote {
    pub id: i64,
    pub content: String,
    pub is_active: bool,
    pub created_at: String,
}

// ========== 公司行为系统 ==========

#[derive(Debug, Clone, Copy, Serialize, Deserialize, sqlx::Type, PartialEq, Eq, Type)]
#[sqlx(type_name = "TEXT")]
pub enum CorporateActionType {
    #[sqlx(rename = "BONUS")]
    #[serde(rename = "BONUS")]
    Bonus,       // 送股
    #[sqlx(rename = "CONVERSION")]
    #[serde(rename = "CONVERSION")]
    Conversion,  // 转增
    #[sqlx(rename = "DIVIDEND")]
    #[serde(rename = "DIVIDEND")]
    Dividend,    // 派息（现金分红）
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
#[serde(rename_all = "snake_case")]
pub struct CorporateAction {
    pub id: i64,
    pub trade_set_id: i64,
    pub action_date: String,
    pub action_type: CorporateActionType,
    pub ratio_text: String,
    pub ratio_number: f64,
    pub note: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize, Type)]
pub struct CreateCorporateActionDto {
    pub trade_set_id: i64,
    pub action_date: String,
    pub action_type: CorporateActionType,
    pub ratio_text: String,
    pub note: Option<String>,
}

impl CreateCorporateActionDto {
    pub fn validate(&self) -> Result<(), String> {
        if self.action_date.trim().is_empty() {
            return Err("除权日期不能为空".to_string());
        }
        if chrono::NaiveDate::parse_from_str(&self.action_date, "%Y-%m-%d").is_err() {
            return Err("日期格式必须是 YYYY-MM-DD".to_string());
        }
        if self.ratio_text.trim().is_empty() {
            return Err("比例描述不能为空".to_string());
        }
        Ok(())
    }

    /// 解析 ratio_text 得到 ratio_number
    /// "10送5" -> 0.5, "10派3元" -> 0.3, "10转3" -> 0.3
    pub fn parse_ratio(&self) -> Result<f64, String> {
        let text = self.ratio_text.trim();

        let re = regex::Regex::new(r"(\d+)\s*送\s*(\d+)").map_err(|e| format!("正则表达式错误: {}", e))?;
        if let Some(caps) = re.captures(text) {
            let base: f64 = caps.get(1).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            let ratio: f64 = caps.get(2).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            return Ok(ratio / base);
        }

        let re = regex::Regex::new(r"(\d+)\s*转\s*(\d+)").map_err(|e| format!("正则表达式错误: {}", e))?;
        if let Some(caps) = re.captures(text) {
            let base: f64 = caps.get(1).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            let ratio: f64 = caps.get(2).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            return Ok(ratio / base);
        }

        let re = regex::Regex::new(r"(\d+)\s*派\s*([0-9.]+)\s*元").map_err(|e| format!("正则表达式错误: {}", e))?;
        if let Some(caps) = re.captures(text) {
            let base: f64 = caps.get(1).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            let amount: f64 = caps.get(2).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            return Ok(amount / base);
        }

        Err(format!("无法解析比例: {}，支持格式如 10送5、10转3、10派3元", text))
    }
}
