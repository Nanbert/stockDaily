//! TradeSetOperation 表数据访问对象

use crate::db::models::{TradeCategory, TradeWithSet};
use super::DaoResult;
use sqlx::{SqliteConnection, SqlitePool};

/// TradeSetOperation 数据访问对象
pub struct TradeSetOperationDao;

impl TradeSetOperationDao {
    /// 获取交易集的所有操作记录
    pub async fn list_by_set_id(
        pool: &SqlitePool,
        set_id: i64,
    ) -> DaoResult<Vec<crate::db::models::TradeSetOperation>> {
        use crate::db::queries;

        let ops = sqlx::query_as::<_, crate::db::models::TradeSetOperation>(
            queries::SQL_GET_OPERATIONS_BY_SET_ID
        )
        .bind(set_id)
        .fetch_all(pool)
        .await?;

        Ok(ops)
    }

    /// 添加操作记录（使用事务）
    pub async fn add_tx(
        tx: &mut SqliteConnection,
        set_id: i64,
        trade: &TradeWithSet,
        category: TradeCategory,
        display_qty: Option<f64>,
        now: &str,
    ) -> DaoResult<()> {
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
        .bind(now)
        .execute(&mut *tx)
        .await?;

        Ok(())
    }

    /// 删除交易集的所有操作记录（使用事务）
    pub async fn delete_by_set_id_tx(
        tx: &mut SqliteConnection,
        set_id: i64,
    ) -> DaoResult<()> {
        sqlx::query("DELETE FROM trade_set_operations WHERE trade_set_id = ?")
            .bind(set_id)
            .execute(&mut *tx)
            .await?;

        Ok(())
    }
}
