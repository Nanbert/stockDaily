use crate::db::models::{CreateTradeSetDto, TradeSet, TradeSetOperation, TradeStatus, TradeType, TradeCategory, TradeWithSet};
use crate::db::queries;
use crate::utils::error::{AppError, Result};
use chrono::Local;
use serde::{Deserialize, Serialize};
use sqlx::{SqlitePool, SqliteConnection, QueryBuilder, FromRow};

pub struct TradeSetService;

#[allow(dead_code)]
impl TradeSetService {
    pub async fn get_or_create_set_tx(
        tx: &mut SqliteConnection,
        dto: CreateTradeSetDto,
    ) -> Result<i64> {
        let existing = sqlx::query_as::<_, (i64,)>(queries::SQL_GET_OPEN_TRADE_SET_BY_STOCK)
            .bind(&dto.stock_code)
            .bind(TradeStatus::Open)
            .fetch_optional(&mut *tx)
            .await?;

        if let Some((id,)) = existing {
            return Ok(id);
        }

        let now = Local::now().to_rfc3339();
        let id = sqlx::query(
            r#"
            INSERT INTO trade_sets (
                stock_code, stock_name, start_date,
                current_quantity, avg_cost, total_buy_quantity, total_sell_quantity,
                total_buy_amount, total_sell_amount, total_commission, total_stamp_tax,
                net_profit, profit_rate, total_t_pnl, t_count, t_success_count,
                buy_count, sell_count, hold_days, created_at, updated_at
            ) VALUES (?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ?, ?)
            "#
        )
        .bind(&dto.stock_code)
        .bind(&dto.stock_name)
        .bind(&dto.start_date)
        .bind(&now)
        .bind(&now)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();

        Ok(id)
    }

    pub async fn get_or_create_set(
        pool: &SqlitePool,
        dto: CreateTradeSetDto,
    ) -> Result<i64> {
        let mut conn = pool.acquire().await?;
        Self::get_or_create_set_tx(&mut conn, dto).await
    }

    pub async fn get_all_sets(
        pool: &SqlitePool,
        status: Option<&str>,
    ) -> Result<Vec<TradeSet>> {
        let mut query = QueryBuilder::new("SELECT * FROM trade_sets WHERE 1=1");

        if let Some(s) = status {
            query.push(" AND status = ");
            query.push_bind(s);
        }

        query.push(" ORDER BY start_date DESC");

        let sets = query.build_query_as().fetch_all(pool).await?;
        Ok(sets)
    }

    pub async fn get_set_by_id(pool: &SqlitePool, set_id: i64) -> Result<TradeSet> {
        sqlx::query_as::<_, TradeSet>(queries::SQL_GET_TRADE_SET_BY_ID)
            .bind(set_id)
            .fetch_one(pool)
            .await
            .map_err(|e| match e {
                sqlx::Error::RowNotFound => AppError::NotFound(format!("交易 {} 不存在", set_id)),
                _ => AppError::Database(format!("查询失败: {}", e)),
            })
    }

    pub async fn get_open_set_by_stock(
        pool: &SqlitePool,
        stock_code: &str,
    ) -> Result<Option<TradeSet>> {
        let set = sqlx::query_as::<_, TradeSet>(queries::SQL_GET_OPEN_TRADE_SET_BY_STOCK)
            .bind(stock_code)
            .bind(TradeStatus::Open)
            .fetch_optional(pool)
            .await?;

        Ok(set)
    }

    pub async fn get_operations_by_set_id(
        pool: &SqlitePool,
        set_id: i64,
    ) -> Result<Vec<TradeSetOperation>> {
        let ops = sqlx::query_as::<_, TradeSetOperation>(queries::SQL_GET_OPERATIONS_BY_SET_ID)
            .bind(set_id)
            .fetch_all(pool)
            .await?;

        Ok(ops)
    }

    pub async fn add_operation_tx(
        tx: &mut SqliteConnection,
        set_id: i64,
        trade: &TradeWithSet,
        category: TradeCategory,
        display_qty: Option<f64>,
    ) -> Result<()> {
        let now = Local::now().to_rfc3339();
        let qty = display_qty.unwrap_or(trade.quantity);
        let amt = qty * trade.price;
        let ratio = if trade.quantity > 0.0 { qty / trade.quantity } else { 1.0 };
        let commission = trade.commission * ratio;
        let stamp_tax = trade.stamp_tax * ratio;
        let transfer_fee = trade.transfer_fee * ratio;

        sqlx::query(
            r#"
            INSERT INTO trade_set_operations (
                trade_set_id, original_trade_id, trade_type, trade_category,
                trade_date, quantity, price, amount,
                commission, stamp_tax, transfer_fee, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(set_id)
        .bind(trade.id)
        .bind(&trade.trade_type)
        .bind(category)
        .bind(&trade.trade_date)
        .bind(qty)
        .bind(trade.price)
        .bind(amt)
        .bind(commission)
        .bind(stamp_tax)
        .bind(transfer_fee)
        .bind(&now)
        .execute(tx)
        .await?;

        Ok(())
    }

    pub async fn add_operation(
        pool: &SqlitePool,
        set_id: i64,
        trade: &TradeWithSet,
        category: TradeCategory,
        display_qty: Option<f64>,
    ) -> Result<()> {
        let mut conn = pool.acquire().await?;
        Self::add_operation_tx(&mut conn, set_id, trade, category, display_qty).await
    }

    pub async fn update_set_stats_tx(tx: &mut SqliteConnection, set_id: i64) -> Result<()> {
        let trades = sqlx::query_as::<_, TradeWithSet>(
            "SELECT * FROM trades WHERE trade_set_id = ?"
        )
        .bind(set_id)
        .fetch_all(&mut *tx)
        .await?;

        let buy_count = trades.iter().filter(|t| t.trade_type == TradeType::Buy).count() as i64;
        let sell_count = trades.iter().filter(|t| t.trade_type == TradeType::Sell).count() as i64;

        let total_buy_qty: f64 = trades.iter().filter(|t| t.trade_type == TradeType::Buy).map(|t| t.quantity).sum();
        let total_sell_qty: f64 = trades.iter().filter(|t| t.trade_type == TradeType::Sell).map(|t| t.quantity).sum();

        let total_buy_amount: f64 = trades.iter().filter(|t| t.trade_type == TradeType::Buy).map(|t| t.amount).sum();
        let total_sell_amount: f64 = trades.iter().filter(|t| t.trade_type == TradeType::Sell).map(|t| t.amount).sum();

        let total_commission: f64 = trades.iter().map(|t| t.commission).sum();
        let total_stamp_tax: f64 = trades.iter().map(|t| t.stamp_tax).sum();
        let total_transfer_fee: f64 = trades.iter().map(|t| t.transfer_fee).sum();

        let current_qty = total_buy_qty - total_sell_qty;

        let unpaired_buys: Vec<_> = trades.iter()
            .filter(|t| t.trade_type == TradeType::Buy && t.unpaired_quantity > 0.0)
            .collect();

        let avg_cost = if !unpaired_buys.is_empty() {
            let total_unpaired_value: f64 = unpaired_buys.iter().map(|t| t.unpaired_quantity * t.price).sum();
            let total_unpaired_qty: f64 = unpaired_buys.iter().map(|t| t.unpaired_quantity).sum();
            if total_unpaired_qty > 0.0 { total_unpaired_value / total_unpaired_qty } else { 0.0 }
        } else {
            0.0
        };

        let t_pnl: (f64,) = sqlx::query_as(
            "SELECT COALESCE(SUM(t_pnl), 0) FROM t_trade_pairs WHERE trade_set_id = ?"
        )
        .bind(set_id)
        .fetch_one(&mut *tx)
        .await?;

        let t_count: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM t_trade_pairs WHERE trade_set_id = ?"
        )
        .bind(set_id)
        .fetch_one(&mut *tx)
        .await?;

        let t_success_count: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM t_trade_pairs WHERE trade_set_id = ? AND t_pnl > 0"
        )
        .bind(set_id)
        .fetch_one(&mut *tx)
        .await?;

        let net_profit = total_sell_amount - total_buy_amount - total_commission - total_stamp_tax - total_transfer_fee;
        let profit_rate = if total_buy_amount > 0.0 { net_profit / total_buy_amount } else { 0.0 };

        let now = Local::now().to_rfc3339();

        sqlx::query(
            r#"
            UPDATE trade_sets SET
                current_quantity = ?,
                avg_cost = ?,
                total_buy_quantity = ?,
                total_sell_quantity = ?,
                total_buy_amount = ?,
                total_sell_amount = ?,
                total_commission = ?,
                total_stamp_tax = ?,
                total_transfer_fee = ?,
                net_profit = ?,
                profit_rate = ?,
                total_t_pnl = ?,
                t_count = ?,
                t_success_count = ?,
                buy_count = ?,
                sell_count = ?,
                updated_at = ?
            WHERE id = ?
            "#
        )
        .bind(current_qty)
        .bind(avg_cost)
        .bind(total_buy_qty)
        .bind(total_sell_qty)
        .bind(total_buy_amount)
        .bind(total_sell_amount)
        .bind(total_commission)
        .bind(total_stamp_tax)
        .bind(total_transfer_fee)
        .bind(net_profit)
        .bind(profit_rate)
        .bind(t_pnl.0)
        .bind(t_count.0)
        .bind(t_success_count.0)
        .bind(buy_count)
        .bind(sell_count)
        .bind(&now)
        .bind(set_id)
        .execute(tx)
        .await?;

        Ok(())
    }

    pub async fn update_set_stats(pool: &SqlitePool, set_id: i64) -> Result<()> {
        let mut conn = pool.acquire().await?;
        Self::update_set_stats_tx(&mut conn, set_id).await
    }

    pub async fn close_set_tx(tx: &mut SqliteConnection, set_id: i64, end_date: &str) -> Result<()> {
        let set = sqlx::query_as::<_, TradeSet>("SELECT * FROM trade_sets WHERE id = ?")
            .bind(set_id)
            .fetch_one(&mut *tx)
            .await
            .map_err(|_| AppError::NotFound(format!("Trade set {} not found", set_id)))?;

        let start = chrono::NaiveDate::parse_from_str(&set.start_date, "%Y-%m-%d")
            .map_err(|_| AppError::Custom("Invalid start date format".to_string()))?;
        let end = chrono::NaiveDate::parse_from_str(end_date, "%Y-%m-%d")
            .map_err(|_| AppError::Custom("Invalid end date format".to_string()))?;
        let hold_days = (end - start).num_days() as i64;

        let now = Local::now().to_rfc3339();

        sqlx::query(
            r#"
            UPDATE trade_sets SET
                status = 'CLOSED', end_date = ?, hold_days = ?,
                closed_at = ?, updated_at = ?
            WHERE id = ?
            "#
        )
        .bind(end_date)
        .bind(hold_days)
        .bind(&now)
        .bind(&now)
        .bind(set_id)
        .execute(tx)
        .await?;

        Ok(())
    }

    pub async fn close_set(pool: &SqlitePool, set_id: i64, end_date: &str) -> Result<()> {
        let mut conn = pool.acquire().await?;
        Self::close_set_tx(&mut conn, set_id, end_date).await
    }

    pub async fn recalculate_set(pool: &SqlitePool, set_id: i64) -> Result<()> {
        let mut tx = pool.begin().await?;
        super::trade_service::recalculate_set_tx(&mut tx, set_id).await?;
        tx.commit().await?;
        Ok(())
    }

    /// 计算交易集的实时盈亏（含做T和手续费分摊）
    /// 统一入口：所有前端都应调用此接口，避免重复计算
    ///
    /// ⚠️ 公式同步警告
    /// 此文件中的计算公式与前端 src/utils/pnl.ts 保持完全一致
    /// 修改时请务必同步修改两处！
    ///
    /// 公式清单：
    /// 1. 手续费分摊比例 = 持仓数量 / 总买入数量
    /// 2. 手续费分摊总额 = (总佣金 + 总过户费) × 分摊比例
    /// 3. 浮动盈亏 = (现价 - 平均成本) × 持仓数量
    /// 4. 总盈亏 = 做T盈亏 + 浮动盈亏 - 手续费分摊总额
    /// 5. 收益率 = 总盈亏 / (平均成本 × 持仓数量) × 100
    pub async fn calculate_real_time_pnl(
        pool: &SqlitePool,
        set_id: i64,
    ) -> Result<TradeSetPnl> {
        let set = sqlx::query_as::<_, TradeSet>("SELECT * FROM trade_sets WHERE id = ?")
            .bind(set_id)
            .fetch_one(pool)
            .await
            .map_err(|_| AppError::NotFound(format!("Trade set {} not found", set_id)))?;

        // 1. 计算持仓手续费分摊（按持仓数量占总买入数量的比例）
        let hold_fee_ratio = if set.total_buy_quantity > 0.0 {
            set.current_quantity / set.total_buy_quantity
        } else {
            0.0
        };
        let hold_fee_total = set.total_commission * hold_fee_ratio + set.total_transfer_fee * hold_fee_ratio;

        // 2. 计算浮动盈亏（不含做T）
        // 公式：(现价 - 平均成本) × 持仓数量
        let floating_pnl = if set.current_price.is_some() && set.current_quantity > 0.0 {
            (set.current_price.unwrap() - set.avg_cost) * set.current_quantity
        } else {
            0.0
        };

        // 3. 计算总盈亏 = 做T盈亏 + 浮动盈亏 - 持仓手续费
        let total_pnl = set.total_t_pnl + floating_pnl - hold_fee_total;

        // 4. 计算总投入 = 平均成本 × 持仓数量
        let total_investment = set.avg_cost * set.current_quantity;

        // 5. 计算收益率
        let yield_rate = if total_investment > 0.0 {
            (total_pnl / total_investment) * 100.0
        } else {
            0.0
        };

        Ok(TradeSetPnl {
            hold_fee_ratio,
            hold_fee_total,
            floating_pnl,
            total_pnl,
            total_investment,
            yield_rate,
        })
    }
}

/// 交易集实时盈亏计算结果
#[derive(Debug, Serialize, Deserialize, FromRow)]
pub struct TradeSetPnl {
    pub hold_fee_ratio: f64,      // 持仓手续费分摊比例
    pub hold_fee_total: f64,      // 持仓分摊的手续费总额
    pub floating_pnl: f64,        // 浮动盈亏（不含做T）
    pub total_pnl: f64,           // 总盈亏 = 做T盈亏 + 浮动盈亏 - 持仓手续费
    pub total_investment: f64,    // 总投入
    pub yield_rate: f64,          // 收益率 (%)
}
