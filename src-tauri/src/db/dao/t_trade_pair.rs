//! TTradePair 表数据访问对象

use crate::db::models::{TTradePair, TradeType, TPairWithDetail};
use crate::db::queries;
use super::DaoResult;
use sqlx::{SqliteConnection, SqlitePool};

/// TTradePair 数据访问对象
pub struct TTradePairDao;

impl TTradePairDao {
    /// 获取所有做T配对（支持按股票筛选）
    pub async fn list_all(
        pool: &SqlitePool,
        stock_code: Option<&str>,
    ) -> DaoResult<Vec<TTradePair>> {
        let sql = if stock_code.is_some() {
            "SELECT * FROM t_trade_pairs WHERE stock_code = ? ORDER BY t_date DESC"
        } else {
            "SELECT * FROM t_trade_pairs ORDER BY t_date DESC"
        };

        let mut query = sqlx::query_as::<_, TTradePair>(sql);
        if let Some(sc) = stock_code {
            query = query.bind(sc);
        }

        let pairs = query.fetch_all(pool).await?;
        Ok(pairs)
    }

    /// 获取某个交易集的做T配对详情（关联查询）
    pub async fn list_by_set_id_with_detail(
        pool: &SqlitePool,
        set_id: i64,
    ) -> DaoResult<Vec<TPairWithDetail>> {
        let pairs = sqlx::query_as::<_, TPairWithDetail>(
            queries::SQL_GET_T_PAIRS_BY_SET
        )
        .bind(set_id)
        .fetch_all(pool)
        .await?;

        Ok(pairs)
    }

    /// 根据 ID 获取做T配对（使用事务）
    pub async fn get_by_id_tx(
        tx: &mut SqliteConnection,
        id: i64,
    ) -> DaoResult<Option<TTradePair>> {
        let pair = sqlx::query_as::<_, TTradePair>(
            "SELECT * FROM t_trade_pairs WHERE id = ?"
        )
        .bind(id)
        .fetch_optional(&mut *tx)
        .await?;

        Ok(pair)
    }

    /// 创建做T配对（使用事务，带 notes 字段）
    pub async fn create_with_notes_tx(
        tx: &mut SqliteConnection,
        stock_code: &str,
        t_date: &str,
        buy_trade_id: i64,
        sell_trade_id: i64,
        t_quantity: f64,
        t_pnl: f64,
        t_cost: f64,
        notes: Option<&str>,
        trade_set_id: Option<i64>,
        now: &str,
    ) -> DaoResult<i64> {
        let id = sqlx::query(
            r#"
            INSERT INTO t_trade_pairs (
                stock_code, t_date, buy_trade_id, sell_trade_id,
                t_quantity, t_pnl, t_cost, notes, trade_set_id, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(stock_code)
        .bind(t_date)
        .bind(buy_trade_id)
        .bind(sell_trade_id)
        .bind(t_quantity)
        .bind(t_pnl)
        .bind(t_cost)
        .bind(notes)
        .bind(trade_set_id)
        .bind(now)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();

        Ok(id)
    }

    /// 删除做T配对（使用事务）
    pub async fn delete_tx(tx: &mut SqliteConnection, id: i64) -> DaoResult<()> {
        sqlx::query("DELETE FROM t_trade_pairs WHERE id = ?")
            .bind(id)
            .execute(&mut *tx)
            .await?;

        Ok(())
    }

    /// 删除某个交易集的所有做T配对（使用事务）
    pub async fn delete_by_set_id_tx(
        tx: &mut SqliteConnection,
        set_id: i64,
    ) -> DaoResult<()> {
        sqlx::query("DELETE FROM t_trade_pairs WHERE trade_set_id = ?")
            .bind(set_id)
            .execute(&mut *tx)
            .await?;

        Ok(())
    }

    /// 获取交易的数量和价格（使用事务）
    pub async fn get_trade_quantity_price_tx(
        tx: &mut SqliteConnection,
        trade_id: i64,
        trade_type: TradeType,
    ) -> DaoResult<Option<(f64, f64, String, Option<i64>)>> {
        let result = sqlx::query_as(
            "SELECT quantity, price, trade_date, trade_set_id FROM trades WHERE id = ? AND trade_type = ?"
        )
        .bind(trade_id)
        .bind(trade_type)
        .fetch_optional(&mut *tx)
        .await?;

        Ok(result)
    }

    /// 更新交易的做T标记（使用事务）
    pub async fn mark_trade_as_t_tx(
        tx: &mut SqliteConnection,
        pair_id: i64,
        buy_trade_id: i64,
        sell_trade_id: i64,
    ) -> DaoResult<()> {
        sqlx::query(
            "UPDATE trades SET is_t_trade = 1, t_pair_id = ? WHERE id IN (?, ?)"
        )
        .bind(pair_id)
        .bind(buy_trade_id)
        .bind(sell_trade_id)
        .execute(&mut *tx)
        .await?;

        Ok(())
    }

    /// 清除交易的做T标记（使用事务）
    pub async fn unmark_trade_as_t_tx(
        tx: &mut SqliteConnection,
        buy_trade_id: i64,
        sell_trade_id: i64,
    ) -> DaoResult<()> {
        sqlx::query(
            "UPDATE trades SET is_t_trade = 0, t_pair_id = NULL WHERE id IN (?, ?)"
        )
        .bind(buy_trade_id)
        .bind(sell_trade_id)
        .execute(&mut *tx)
        .await?;

        Ok(())
    }
}
