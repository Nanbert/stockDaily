//! Position 数据访问对象（基于 trade_sets 视图）

use crate::db::models::{Position, TradeStatus};
use crate::db::queries;
use super::DaoResult;
use sqlx::{SqlitePool, SqliteConnection};
use chrono::Local;

/// Position 数据访问对象
pub struct PositionDao;

impl PositionDao {
    /// 获取所有持仓
    pub async fn list_all(pool: &SqlitePool) -> DaoResult<Vec<Position>> {
        let positions = sqlx::query_as::<_, Position>(queries::SQL_GET_ALL_POSITIONS)
            .bind(TradeStatus::Open)
            .fetch_all(pool)
            .await?;

        Ok(positions)
    }

    /// 根据股票代码获取持仓
    pub async fn get_by_stock(
        pool: &SqlitePool,
        stock_code: &str,
    ) -> DaoResult<Option<Position>> {
        let position = sqlx::query_as::<_, Position>(queries::SQL_GET_POSITION_BY_STOCK)
            .bind(stock_code)
            .bind(TradeStatus::Open)
            .fetch_optional(pool)
            .await?;

        Ok(position)
    }

    /// 更新持仓的当前价格
    pub async fn update_current_price(
        pool: &SqlitePool,
        stock_code: &str,
        price: f64,
    ) -> DaoResult<()> {
        let now = Local::now().to_rfc3339();
        sqlx::query(
            "UPDATE trade_sets SET current_price = ?, updated_at = ? WHERE stock_code = ? AND status = ?"
        )
        .bind(price)
        .bind(&now)
        .bind(stock_code)
        .bind(TradeStatus::Open)
        .execute(pool)
        .await?;

        Ok(())
    }

    /// 更新做T统计（使用事务）
    pub async fn update_t_stats_tx(
        tx: &mut SqliteConnection,
        stock_code: &str,
        t_pnl: f64,
        success: bool,
    ) -> DaoResult<()> {
        let now = Local::now().to_rfc3339();
        let success_inc = if success { 1 } else { 0 };

        sqlx::query(
            r#"
            UPDATE trade_sets SET
                total_t_pnl = total_t_pnl + ?,
                t_count = t_count + 1,
                t_success_count = t_success_count + ?,
                updated_at = ?
            WHERE stock_code = ? AND status = ?
            "#
        )
        .bind(t_pnl)
        .bind(success_inc)
        .bind(&now)
        .bind(stock_code)
        .bind(TradeStatus::Open)
        .execute(tx)
        .await?;

        Ok(())
    }
}
