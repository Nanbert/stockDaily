use crate::db::dao::{TTradePairDao, PositionDao};
use crate::db::models::{TTradePair, TPairWithDetail, TradeType};
use crate::services::trade_set_service::TradeSetService;
use crate::utils::error::{AppError, Result};
use sqlx::SqlitePool;
use chrono::Local;

pub async fn get_t_trade_pairs(
    pool: &SqlitePool,
    stock_code: Option<String>,
) -> Result<Vec<TTradePair>> {
    let pairs = TTradePairDao::list_all(pool, stock_code.as_deref()).await?;
    Ok(pairs)
}

pub async fn get_t_trade_pairs_by_set(
    pool: &SqlitePool,
    trade_set_id: i64,
) -> Result<Vec<TPairWithDetail>> {
    let pairs = TTradePairDao::list_by_set_id_with_detail(pool, trade_set_id).await?;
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

    let buy = TTradePairDao::get_trade_quantity_price_tx(&mut tx, buy_trade_id, TradeType::Buy).await?
        .ok_or_else(|| AppError::NotFound("Buy trade not found".to_string()))?;

    let sell = TTradePairDao::get_trade_quantity_price_tx(&mut tx, sell_trade_id, TradeType::Sell).await?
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

    let id = TTradePairDao::create_with_notes_tx(
        &mut tx,
        stock_code,
        &t_date,
        buy_trade_id,
        sell_trade_id,
        t_quantity,
        t_pnl,
        t_cost,
        notes.as_deref(),
        trade_set_id,
        &now,
    ).await?;

    TTradePairDao::mark_trade_as_t_tx(&mut tx, id, buy_trade_id, sell_trade_id).await?;

    PositionDao::update_t_stats_tx(&mut tx, stock_code, t_pnl, t_pnl > 0.0).await?;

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

    let pair = TTradePairDao::get_by_id_tx(&mut tx, pair_id).await?;

    if let Some(p) = pair {
        TTradePairDao::unmark_trade_as_t_tx(&mut tx, p.buy_trade_id, p.sell_trade_id).await?;
        TTradePairDao::delete_tx(&mut tx, pair_id).await?;
        PositionDao::update_t_stats_tx(&mut tx, &p.stock_code, -p.t_pnl, false).await?;

        if let Some(set_id) = p.trade_set_id {
            TradeSetService::update_set_stats_tx(&mut tx, set_id).await?;
        }
    }

    tx.commit().await?;

    Ok(())
}
