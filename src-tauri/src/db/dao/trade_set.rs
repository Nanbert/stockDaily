//! TradeSet 表数据访问对象

use crate::bind_opt;
use crate::db::models::{CreateTradeSetDto, TradeSet};
use crate::db::queries;
use super::{DaoError, DaoResult};
use sqlx::{QueryBuilder, SqliteConnection, SqlitePool};

/// TradeSet 数据访问对象
pub struct TradeSetDao;

impl TradeSetDao {
    /// 根据 ID 获取交易集
    pub async fn get_by_id(pool: &SqlitePool, id: i64) -> DaoResult<TradeSet> {
        sqlx::query_as::<_, TradeSet>(queries::SQL_GET_TRADE_SET_BY_ID)
            .bind(id)
            .fetch_one(pool)
            .await
            .map_err(|e| match e {
                sqlx::Error::RowNotFound => DaoError::NotFound(format!("TradeSet {} not found", id)),
                _ => DaoError::Database(e),
            })
    }

    /// 获取股票的进行中交易集
    pub async fn get_open_by_stock(
        pool: &SqlitePool,
        stock_code: &str,
    ) -> DaoResult<Option<TradeSet>> {
        let set = sqlx::query_as::<_, TradeSet>(queries::SQL_GET_OPEN_TRADE_SET_BY_STOCK)
            .bind(stock_code)
            .fetch_optional(pool)
            .await?;

        Ok(set)
    }

    /// 获取股票的进行中交易集（使用事务）
    pub async fn get_open_by_stock_tx(
        tx: &mut SqliteConnection,
        stock_code: &str,
    ) -> DaoResult<Option<TradeSet>> {
        let set = sqlx::query_as::<_, TradeSet>(queries::SQL_GET_OPEN_TRADE_SET_BY_STOCK)
            .bind(stock_code)
            .fetch_optional(&mut *tx)
            .await?;

        Ok(set)
    }

    /// 获取所有交易集（支持按状态筛选）
    pub async fn list(
        pool: &SqlitePool,
        status: Option<&str>,
    ) -> DaoResult<Vec<TradeSet>> {
        let mut query = QueryBuilder::new("SELECT * FROM trade_sets WHERE 1=1");
        bind_opt!(query, {
            status => " AND status = ",
        });
        query.push(" ORDER BY start_date DESC");

        let sets = query.build_query_as().fetch_all(pool).await?;
        Ok(sets)
    }

    /// 创建交易集（使用事务）
    pub async fn create_tx(
        tx: &mut SqliteConnection,
        dto: &CreateTradeSetDto,
        now: &str,
    ) -> DaoResult<i64> {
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
        .bind(now)
        .bind(now)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();

        Ok(id)
    }

    /// 获取或创建交易集（使用事务）
    pub async fn get_or_create_tx(
        tx: &mut SqliteConnection,
        dto: &CreateTradeSetDto,
        now: &str,
    ) -> DaoResult<i64> {
        if let Some(existing) = Self::get_open_by_stock_tx(tx, &dto.stock_code).await? {
            return Ok(existing.id);
        }

        Self::create_tx(tx, dto, now).await
    }

    /// 删除交易集及相关操作记录（使用事务）
    pub async fn delete_with_operations_tx(
        tx: &mut SqliteConnection,
        set_id: i64,
    ) -> DaoResult<()> {
        sqlx::query("DELETE FROM trade_sets WHERE id = ?")
            .bind(set_id)
            .execute(&mut *tx)
            .await?;

        sqlx::query("DELETE FROM trade_set_operations WHERE trade_set_id = ?")
            .bind(set_id)
            .execute(&mut *tx)
            .await?;

        Ok(())
    }
}
