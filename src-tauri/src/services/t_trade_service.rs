use crate::db::models::{TTradePair, TPairWithDetail, TradeType};
use crate::db::queries;
use crate::services::position_service;
use crate::services::trade_set_service::TradeSetService;
use crate::utils::error::{AppError, Result};
use sqlx::SqlitePool;
use chrono::Local;

pub async fn get_t_trade_pairs(
    pool: &SqlitePool,
    stock_code: Option<String>,
) -> Result<Vec<TTradePair>> {
    let mut sql = "SELECT * FROM t_trade_pairs".to_string();
    if stock_code.is_some() {
        sql.push_str(" WHERE stock_code = ?");
    }
    sql.push_str(" ORDER BY t_date DESC");

    let mut query = sqlx::query_as::<_, TTradePair>(&sql);
    if let Some(sc) = &stock_code {
        query = query.bind(sc);
    }

    let pairs = query.fetch_all(pool).await?;
    Ok(pairs)
}

pub async fn get_t_trade_pairs_by_set(
    pool: &SqlitePool,
    trade_set_id: i64,
) -> Result<Vec<TPairWithDetail>> {
    let pairs = sqlx::query_as::<_, TPairWithDetail>(queries::SQL_GET_T_PAIRS_BY_SET)
        .bind(trade_set_id)
        .fetch_all(pool)
        .await?;

    Ok(pairs)
}

pub async fn create_t_pair(
    pool: &SqlitePool,
    stock_code: &str,
    buy_trade_id: i64,
    sell_trade_id: i64,
    notes: Option<String>,
) -> Result<TTradePair> {
    if stock_code.trim().is_empty() {
        return Err(AppError::Validation("股票代码不能为空".to_string()));
    }
    if buy_trade_id <= 0 {
        return Err(AppError::Validation("买入交易ID无效".to_string()));
    }
    if sell_trade_id <= 0 {
        return Err(AppError::Validation("卖出交易ID无效".to_string()));
    }
    if buy_trade_id == sell_trade_id {
        return Err(AppError::Validation("买入和卖出交易不能相同".to_string()));
    }

    let mut tx = pool.begin().await?;

    let buy: (f64, f64, String, Option<i64>) = sqlx::query_as(
        "SELECT quantity, price, trade_date, trade_set_id FROM trades WHERE id = ? AND trade_type = ?"
    )
    .bind(buy_trade_id)
    .bind(TradeType::Buy)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Buy trade not found".to_string()))?;

    let sell: (f64, f64, String, Option<i64>) = sqlx::query_as(
        "SELECT quantity, price, trade_date, trade_set_id FROM trades WHERE id = ? AND trade_type = ?"
    )
    .bind(sell_trade_id)
    .bind(TradeType::Sell)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Sell trade not found".to_string()))?;

    let t_quantity = buy.0.min(sell.0);
    let buy_amount = t_quantity * buy.1;
    let sell_amount = t_quantity * sell.1;
    let t_pnl = sell_amount - buy_amount;
    let t_cost = if buy.1 > 0.0 {
        (sell.1 - buy.1).abs() / buy.1
    } else {
        0.0
    };

    let t_date = buy.2.clone();
    let trade_set_id = buy.3.or(sell.3);
    let now = Local::now().to_rfc3339();

    let id = sqlx::query(
        r#"
        INSERT INTO t_trade_pairs (
            stock_code, t_date, buy_trade_id, sell_trade_id,
            t_quantity, t_pnl, t_cost, notes, trade_set_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(stock_code)
    .bind(&t_date)
    .bind(buy_trade_id)
    .bind(sell_trade_id)
    .bind(t_quantity)
    .bind(t_pnl)
    .bind(t_cost)
    .bind(&notes)
    .bind(trade_set_id)
    .bind(&now)
    .execute(&mut *tx)
    .await?
    .last_insert_rowid();

    sqlx::query(
        "UPDATE trades SET is_t_trade = 1, t_pair_id = ? WHERE id IN (?, ?)"
    )
    .bind(id)
    .bind(buy_trade_id)
    .bind(sell_trade_id)
    .execute(&mut *tx)
    .await?;

    position_service::update_position_t_stats_tx(&mut tx, stock_code, t_pnl, t_pnl > 0.0).await?;

    if let Some(set_id) = trade_set_id {
        TradeSetService::update_set_stats_tx(&mut tx, set_id).await?;
    }

    let pair = sqlx::query_as::<_, TTradePair>("SELECT * FROM t_trade_pairs WHERE id = ?")
        .bind(id)
        .fetch_one(&mut *tx)
        .await?;

    tx.commit().await?;

    Ok(pair)
}

pub async fn delete_t_pair(pool: &SqlitePool, pair_id: i64) -> Result<()> {
    let mut tx = pool.begin().await?;

    let pair: Option<TTradePair> = sqlx::query_as(
        "SELECT * FROM t_trade_pairs WHERE id = ?"
    )
    .bind(pair_id)
    .fetch_optional(&mut *tx)
    .await?;

    if let Some(p) = pair {
        sqlx::query(
            "UPDATE trades SET is_t_trade = 0, t_pair_id = NULL WHERE id IN (?, ?)"
        )
        .bind(p.buy_trade_id)
        .bind(p.sell_trade_id)
        .execute(&mut *tx)
        .await?;

        sqlx::query("DELETE FROM t_trade_pairs WHERE id = ?")
            .bind(pair_id)
            .execute(&mut *tx)
            .await?;

        position_service::update_position_t_stats_tx(&mut tx, &p.stock_code, -p.t_pnl, false).await?;

        if let Some(set_id) = p.trade_set_id {
            TradeSetService::update_set_stats_tx(&mut tx, set_id).await?;
        }
    }

    tx.commit().await?;

    Ok(())
}
