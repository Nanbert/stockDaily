//! Trade 表数据访问对象

use crate::bind_opt;
use crate::db::models::{CreateTradeDto, Trade};
use super::{DaoError, DaoResult};
use sqlx::{QueryBuilder, SqliteConnection, SqlitePool};

/// Trade 数据访问对象
pub struct TradeDao;

impl TradeDao {
    /// 根据 ID 获取单个交易
    pub async fn get_by_id(pool: &SqlitePool, id: i64) -> DaoResult<Trade> {
        sqlx::query_as::<_, Trade>("SELECT * FROM trades WHERE id = ?")
            .bind(id)
            .fetch_optional(pool)
            .await?
            .ok_or_else(|| DaoError::NotFound(format!("Trade {} not found", id)))
    }

    /// 获取交易列表（支持筛选和分页）
    pub async fn list(
        pool: &SqlitePool,
        start_date: Option<&str>,
        end_date: Option<&str>,
        stock_code: Option<&str>,
        page: i64,
        page_size: i64,
    ) -> DaoResult<(Vec<Trade>, i64)> {
        // 构建查询
        let mut query = QueryBuilder::new("SELECT * FROM trades WHERE 1=1");
        bind_opt!(query, {
            start_date => " AND trade_date >= ",
            end_date => " AND trade_date <= ",
            stock_code => " AND stock_code = ",
        });
        query.push(" ORDER BY trade_date DESC, id DESC");

        let offset = (page - 1) * page_size;
        query.push(" LIMIT ");
        query.push_bind(page_size);
        query.push(" OFFSET ");
        query.push_bind(offset);

        let trades: Vec<Trade> = query.build_query_as().fetch_all(pool).await?;

        // 获取总数
        let mut count_query = QueryBuilder::new("SELECT COUNT(*) as count FROM trades WHERE 1=1");
        bind_opt!(count_query, {
            start_date => " AND trade_date >= ",
            end_date => " AND trade_date <= ",
            stock_code => " AND stock_code = ",
        });

        let total: (i64,) = count_query.build_query_as().fetch_one(pool).await?;

        Ok((trades, total.0))
    }

    /// 创建新交易（使用事务）
    pub async fn create_tx(
        tx: &mut SqliteConnection,
        dto: &CreateTradeDto,
        amount: f64,
        commission: f64,
        stamp_tax: f64,
        transfer_fee: f64,
        net_amount: f64,
        trade_set_id: i64,
        now: &str,
    ) -> DaoResult<i64> {
        use crate::db::models::TradeCategory;

        let id = sqlx::query(
            r#"
            INSERT INTO trades (
                stock_code, stock_name, trade_type, trade_date, quantity, price,
                amount, commission, stamp_tax, transfer_fee, net_amount,
                realized_pnl, is_t_trade, t_pair_id, notes, trade_set_id,
                trade_category, paired_quantity, unpaired_quantity,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(&dto.stock_code)
        .bind(&dto.stock_name)
        .bind(&dto.trade_type)
        .bind(&dto.trade_date)
        .bind(dto.quantity)
        .bind(dto.price)
        .bind(amount)
        .bind(commission)
        .bind(stamp_tax)
        .bind(transfer_fee)
        .bind(net_amount)
        .bind(0.0)
        .bind(false)
        .bind(None::<i64>)
        .bind(&dto.notes)
        .bind(trade_set_id)
        .bind(TradeCategory::Add)
        .bind(0.0)
        .bind(dto.quantity)
        .bind(now)
        .bind(now)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();

        Ok(id)
    }

    /// 删除交易（使用事务）
    pub async fn delete_tx(tx: &mut SqliteConnection, id: i64) -> DaoResult<Option<i64>> {
        // 获取关联的 trade_set_id
        let set_id: Option<(i64,)> = sqlx::query_as(
            "SELECT trade_set_id FROM trades WHERE id = ?"
        )
        .bind(id)
        .fetch_optional(&mut *tx)
        .await?;

        sqlx::query("DELETE FROM trades WHERE id = ?")
            .bind(id)
            .execute(&mut *tx)
            .await?;

        Ok(set_id.map(|(id,)| id))
    }

    /// 获取某个交易集的交易数量（使用事务）
    pub async fn count_by_set_id_tx(
        tx: &mut SqliteConnection,
        set_id: i64,
    ) -> DaoResult<i64> {
        let count: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM trades WHERE trade_set_id = ?"
        )
        .bind(set_id)
        .fetch_one(&mut *tx)
        .await?;

        Ok(count.0)
    }

    /// 重置某个交易集的交易状态（使用事务）
    pub async fn reset_set_status_tx(
        tx: &mut SqliteConnection,
        set_id: i64,
    ) -> DaoResult<()> {
        sqlx::query(
            "UPDATE trades SET trade_category = NULL, paired_quantity = 0, unpaired_quantity = quantity WHERE trade_set_id = ?"
        )
        .bind(set_id)
        .execute(&mut *tx)
        .await?;

        Ok(())
    }
}
