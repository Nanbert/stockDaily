use crate::db::models::{CreateTradeDto, CreateTradeSetDto, FeeConfig, Trade, TradeType, TradeCategory, TradeStatus, UpdateTradeDto};
use crate::services::config_service::get_fee_config_tx;
use crate::services::trade_set_service::TradeSetService;
use crate::utils::error::{AppError, Result};
use crate::bind_opt;
use chrono::Local;
use sqlx::{SqlitePool, SqliteConnection, QueryBuilder};

fn calculate_fees_with_config(
    trade_type: TradeType,
    amount: f64,
    config: &FeeConfig,
) -> (f64, f64, f64) {
    let commission = (amount * config.commission_rate).max(config.min_commission);
    let transfer_fee = amount * config.transfer_fee_rate;
    let stamp_tax = if trade_type == TradeType::Sell {
        amount * config.stamp_tax_rate
    } else {
        0.0
    };
    (commission, stamp_tax, transfer_fee)
}

pub async fn create_trade(pool: &SqlitePool, dto: CreateTradeDto) -> Result<Trade> {
    dto.validate().map_err(AppError::Validation)?;

    let amount = dto.quantity * dto.price;

    let mut tx = pool.begin().await?;

    let fee_config = get_fee_config_tx(&mut tx).await?;
    let (commission, stamp_tax, transfer_fee) = if dto.commission == 0.0 && dto.stamp_tax == 0.0 && dto.transfer_fee == 0.0 {
        calculate_fees_with_config(dto.trade_type, amount, &fee_config)
    } else {
        (dto.commission, dto.stamp_tax, dto.transfer_fee)
    };

    let fees = commission + stamp_tax + transfer_fee;
    let net_amount = if dto.trade_type == TradeType::Buy {
        amount + fees
    } else {
        amount - fees
    };

    let now = Local::now().to_rfc3339();

    let set_id = TradeSetService::get_or_create_set_tx(
        &mut tx,
        CreateTradeSetDto {
            stock_code: dto.stock_code.clone(),
            stock_name: dto.stock_name.clone(),
            start_date: dto.trade_date.clone(),
        },
    ).await?;

    // 创建交易
    let id = sqlx::query(
        r#"
        INSERT INTO trades (
            stock_code, stock_name, trade_type, trade_date, quantity, price,
            amount, commission, stamp_tax, transfer_fee, net_amount,
            realized_pnl, is_t_trade, t_pair_id, notes, created_at, updated_at,
            trade_set_id, trade_category, paired_quantity, unpaired_quantity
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
    .bind(0.0)  // realized_pnl
    .bind(false)  // is_t_trade
    .bind(None::<i64>)  // t_pair_id
    .bind(&dto.notes)
    .bind(&now)  // created_at
    .bind(&now)  // updated_at
    .bind(set_id)  // trade_set_id
    .bind(TradeCategory::Add)  // trade_category
    .bind(0.0)  // paired_quantity
    .bind(dto.quantity)  // unpaired_quantity
    .execute(&mut *tx)
    .await?
    .last_insert_rowid();

    recalculate_set_tx(&mut tx, set_id).await?;

    tx.commit().await?;

    get_trade_by_id(pool, id).await
}

pub async fn get_trade_by_id(pool: &SqlitePool, id: i64) -> Result<Trade> {
    let trade = sqlx::query_as::<_, Trade>(crate::db::queries::SQL_GET_TRADE_BY_ID)
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Trade {} not found", id)))?;
    Ok(trade)
}

pub async fn get_trades(
    pool: &SqlitePool,
    start_date: Option<String>,
    end_date: Option<String>,
    stock_code: Option<String>,
    include_closed: bool,
    page: i64,
    page_size: i64,
) -> Result<(Vec<Trade>, i64)> {
    // 构建查询
    let mut query = QueryBuilder::new(
        "SELECT t.id, t.stock_code, t.stock_name, t.trade_type, t.trade_date, t.quantity, t.price,
                t.amount, t.commission, t.stamp_tax, t.transfer_fee, t.net_amount, t.realized_pnl,
                t.is_t_trade, t.t_pair_id, t.notes, t.created_at, t.updated_at,
                t.trade_set_id, t.trade_category, t.paired_quantity, t.unpaired_quantity
         FROM trades t WHERE 1=1"
    );
    bind_opt!(query, {
        start_date.as_deref() => " AND t.trade_date >= ",
        end_date.as_deref() => " AND t.trade_date <= ",
        stock_code.as_deref() => " AND t.stock_code = ",
    });
    if !include_closed {
        query.push(" AND (t.trade_set_id IS NULL OR NOT EXISTS (SELECT 1 FROM trade_sets ts WHERE ts.id = t.trade_set_id AND ts.status = 'CLOSED'))");
    }
    query.push(" ORDER BY t.trade_date DESC, t.id DESC");

    let offset = (page - 1) * page_size;
    query.push(" LIMIT ");
    query.push_bind(page_size);
    query.push(" OFFSET ");
    query.push_bind(offset);

    let trades: Vec<Trade> = query.build_query_as().fetch_all(pool).await?;

    // 获取总数
    let mut count_query = QueryBuilder::new("SELECT COUNT(*) as count FROM trades t WHERE 1=1");
    bind_opt!(count_query, {
        start_date.as_deref() => " AND t.trade_date >= ",
        end_date.as_deref() => " AND t.trade_date <= ",
        stock_code.as_deref() => " AND t.stock_code = ",
    });
    if !include_closed {
        count_query.push(" AND (t.trade_set_id IS NULL OR NOT EXISTS (SELECT 1 FROM trade_sets ts WHERE ts.id = t.trade_set_id AND ts.status = 'CLOSED'))");
    }

    let total: (i64,) = count_query.build_query_as().fetch_one(pool).await?;

    Ok((trades, total.0))
}

pub async fn update_trade(pool: &SqlitePool, id: i64, dto: UpdateTradeDto) -> Result<Trade> {
    dto.validate().map_err(AppError::Validation)?;

    let mut tx = pool.begin().await?;

    let mut trade = get_trade_by_id(pool, id).await?;

    if let Some(v) = dto.stock_code { trade.stock_code = v; }
    if let Some(v) = dto.stock_name { trade.stock_name = v; }
    if let Some(v) = dto.trade_type { trade.trade_type = v; }
    if let Some(v) = dto.trade_date { trade.trade_date = v; }
    if let Some(v) = dto.quantity { trade.quantity = v; }
    if let Some(v) = dto.price { trade.price = v; }
    if let Some(v) = dto.commission { trade.commission = v; }
    if let Some(v) = dto.stamp_tax { trade.stamp_tax = v; }
    if let Some(v) = dto.transfer_fee { trade.transfer_fee = v; }
    if let Some(v) = dto.notes { trade.notes = Some(v); }

    trade.amount = trade.quantity * trade.price;
    let fees = trade.commission + trade.stamp_tax + trade.transfer_fee;
    trade.net_amount = if trade.trade_type == TradeType::Buy {
        trade.amount + fees
    } else {
        trade.amount - fees
    };
    trade.updated_at = Local::now().to_rfc3339();

    sqlx::query(
        r#"
        UPDATE trades SET
            stock_code = ?, stock_name = ?, trade_type = ?, trade_date = ?,
            quantity = ?, price = ?, amount = ?, commission = ?, stamp_tax = ?,
            transfer_fee = ?, net_amount = ?, notes = ?, updated_at = ?
        WHERE id = ?
        "#
    )
    .bind(&trade.stock_code)
    .bind(&trade.stock_name)
    .bind(&trade.trade_type)
    .bind(&trade.trade_date)
    .bind(trade.quantity)
    .bind(trade.price)
    .bind(trade.amount)
    .bind(trade.commission)
    .bind(trade.stamp_tax)
    .bind(trade.transfer_fee)
    .bind(trade.net_amount)
    .bind(&trade.notes)
    .bind(&trade.updated_at)
    .bind(id)
    .execute(&mut *tx)
    .await?;

    if let Some(set_id) = trade.trade_set_id {
        recalculate_set_tx(&mut tx, set_id).await?;
    }

    tx.commit().await?;

    get_trade_by_id(pool, id).await
}

pub async fn delete_trade(pool: &SqlitePool, id: i64) -> Result<()> {
    let mut tx = pool.begin().await?;

    // 获取关联的 trade_set_id
    let set_id: Option<(i64,)> = sqlx::query_as(
        "SELECT trade_set_id FROM trades WHERE id = ?"
    )
    .bind(id)
    .fetch_optional(&mut *tx)
    .await?;

    // 删除交易
    sqlx::query("DELETE FROM trades WHERE id = ?")
        .bind(id)
        .execute(&mut *tx)
        .await?;

    if let Some((set_id,)) = set_id {
        // 统计该交易集剩余交易数
        let count: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM trades WHERE trade_set_id = ?"
        )
        .bind(set_id)
        .fetch_one(&mut *tx)
        .await?;

        if count.0 > 0 {
            recalculate_set_tx(&mut tx, set_id).await?;
        } else {
            // 删除空的交易集及其关联记录
            sqlx::query("DELETE FROM t_trade_pairs WHERE trade_set_id = ?")
                .bind(set_id)
                .execute(&mut *tx)
                .await?;
            sqlx::query("DELETE FROM trade_set_operations WHERE trade_set_id = ?")
                .bind(set_id)
                .execute(&mut *tx)
                .await?;
            sqlx::query("DELETE FROM trade_sets WHERE id = ?")
                .bind(set_id)
                .execute(&mut *tx)
                .await?;
        }
    }

    tx.commit().await?;

    Ok(())
}

pub async fn recalculate_set_tx(tx: &mut SqliteConnection, set_id: i64) -> Result<()> {
    // 重置交易状态
    sqlx::query(
        "UPDATE trades SET trade_category = NULL, paired_quantity = 0, unpaired_quantity = quantity WHERE trade_set_id = ?"
    )
    .bind(set_id)
    .execute(&mut *tx)
    .await?;

    // 删除相关的做T配对
    sqlx::query("DELETE FROM t_trade_pairs WHERE trade_set_id = ?")
        .bind(set_id)
        .execute(&mut *tx)
        .await?;

    // 删除相关的操作记录
    sqlx::query("DELETE FROM trade_set_operations WHERE trade_set_id = ?")
        .bind(set_id)
        .execute(&mut *tx)
        .await?;

    let mut trades = sqlx::query_as::<_, super::super::db::models::TradeWithSet>(
        crate::db::queries::SQL_GET_TRADES_BY_SET_ID
    )
    .bind(set_id)
    .fetch_all(&mut *tx)
    .await?;

    let mut unpaired_buys: Vec<super::super::db::models::TradeWithSet> = Vec::new();

    for trade in &mut trades {
        if trade.trade_type == TradeType::Buy {
            let category = if unpaired_buys.is_empty() { TradeCategory::Init } else { TradeCategory::Add };

            sqlx::query(
                "UPDATE trades SET trade_category = ?, unpaired_quantity = quantity WHERE id = ?"
            )
            .bind(category)
            .bind(trade.id)
            .execute(&mut *tx)
            .await?;

            TradeSetService::add_operation_tx(tx, set_id, trade, category, None).await?;

            let mut trade_with_unpaired = trade.clone();
            trade_with_unpaired.unpaired_quantity = trade.quantity;
            unpaired_buys.push(trade_with_unpaired);
        } else {
            // ========== 卖出操作：先收集配对关系 ==========
            let mut remaining_sell = trade.quantity;
            let mut total_paired = 0.0;
            let mut total_t_pnl = 0.0;

            struct MatchDetail {
                buy_trade: super::super::db::models::TradeWithSet,
                matched: f64,
                net_t_pnl: f64,
                buy_ratio: f64,
                fully_matched: bool,
            }

            let mut match_list: Vec<MatchDetail> = Vec::new();

            while remaining_sell > 0.0 {
                let Some(last_buy) = unpaired_buys.pop() else { break };
                let available = last_buy.unpaired_quantity;
                let matched = available.min(remaining_sell);

                let buy_ratio = matched / last_buy.quantity;
                let sell_ratio = matched / trade.quantity;

                let gross_pnl = (trade.price - last_buy.price) * matched;
                let buy_fee = (last_buy.commission + last_buy.transfer_fee) * buy_ratio;
                let sell_fee = (trade.commission + trade.stamp_tax + trade.transfer_fee) * sell_ratio;
                let net_t_pnl = gross_pnl - buy_fee - sell_fee;

                total_paired += matched;
                total_t_pnl += net_t_pnl;

                match_list.push(MatchDetail {
                    buy_trade: last_buy.clone(),
                    matched,
                    net_t_pnl,
                    buy_ratio,
                    fully_matched: matched >= available,
                });

                if matched < available {
                    let mut buy_remaining = last_buy.clone();
                    buy_remaining.unpaired_quantity = available - matched;
                    unpaired_buys.push(buy_remaining);
                }

                remaining_sell -= matched;
            }

            // ========== 判断是清仓还是做T：所有底仓消耗完 = Close ==========
            let total_unpaired: f64 = unpaired_buys.iter().map(|b| b.unpaired_quantity).sum();
            let category = if total_unpaired <= 0.0 {
                TradeCategory::Close
            } else {
                TradeCategory::TSell
            };

            let buy_category = if category == TradeCategory::Close {
                TradeCategory::Add
            } else {
                TradeCategory::TBuy
            };

            // ========== 仅 T_SELL 才写入 t_trade_pairs ==========
            let mut pair_ids: Vec<i64> = Vec::new();
            if category == TradeCategory::TSell {
                for detail in &match_list {
                    let now = Local::now().to_rfc3339();
                    let pair_id = sqlx::query(
                        r#"
                        INSERT INTO t_trade_pairs (
                            stock_code, t_date, buy_trade_id, sell_trade_id,
                            t_quantity, t_pnl, t_cost, trade_set_id, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        "#
                    )
                    .bind(&trade.stock_code)
                    .bind(&trade.trade_date)
                    .bind(detail.buy_trade.id)
                    .bind(trade.id)
                    .bind(detail.matched)
                    .bind(detail.net_t_pnl)
                    .bind(if detail.buy_trade.price > 0.0 { ((trade.price - detail.buy_trade.price) / detail.buy_trade.price).abs() } else { 0.0 })
                    .bind(set_id)
                    .bind(&now)
                    .execute(&mut *tx)
                    .await?
                    .last_insert_rowid();

                    pair_ids.push(pair_id);
                }
            }

            // ========== 根据最终分类，写入买入端的配对结果 ==========
            for (idx, detail) in match_list.iter().enumerate() {
                let pair_id = pair_ids.get(idx).copied();

                if detail.fully_matched {
                    sqlx::query(
                        "UPDATE trades SET trade_category = ?, paired_quantity = quantity, unpaired_quantity = 0, is_t_trade = 1, t_pair_id = ? WHERE id = ?"
                    )
                    .bind(buy_category)
                    .bind(pair_id)
                    .bind(detail.buy_trade.id)
                    .execute(&mut *tx)
                    .await?;

                    sqlx::query(
                        "UPDATE trade_set_operations SET trade_category = ?, quantity = ?, amount = ?, t_pnl = ? WHERE original_trade_id = ?"
                    )
                    .bind(buy_category)
                    .bind(detail.matched)
                    .bind(detail.matched * detail.buy_trade.price)
                    .bind(detail.net_t_pnl)
                    .bind(detail.buy_trade.id)
                    .execute(&mut *tx)
                    .await?;
                } else {
                    sqlx::query(
                        "UPDATE trades SET paired_quantity = paired_quantity + ?, unpaired_quantity = ? WHERE id = ?"
                    )
                    .bind(detail.matched)
                    .bind(detail.buy_trade.unpaired_quantity - detail.matched)
                    .bind(detail.buy_trade.id)
                    .execute(&mut *tx)
                    .await?;

                    sqlx::query(
                        "UPDATE trade_set_operations SET quantity = ?, amount = ? WHERE original_trade_id = ?"
                    )
                    .bind(detail.buy_trade.unpaired_quantity - detail.matched)
                    .bind((detail.buy_trade.unpaired_quantity - detail.matched) * detail.buy_trade.price)
                    .bind(detail.buy_trade.id)
                    .execute(&mut *tx)
                    .await?;

                    let now = Local::now().to_rfc3339();
                    sqlx::query(
                        r#"
                        INSERT INTO trade_set_operations (
                            trade_set_id, original_trade_id, trade_type, trade_category,
                            trade_date, quantity, price, amount,
                            commission, stamp_tax, transfer_fee, t_pnl, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        "#
                    )
                    .bind(set_id)
                    .bind(detail.buy_trade.id)
                    .bind(TradeType::Buy)
                    .bind(buy_category)
                    .bind(&detail.buy_trade.trade_date)
                    .bind(detail.matched)
                    .bind(detail.buy_trade.price)
                    .bind(detail.matched * detail.buy_trade.price)
                    .bind(detail.buy_trade.commission * detail.buy_ratio)
                    .bind(0.0)
                    .bind(detail.buy_trade.transfer_fee * detail.buy_ratio)
                    .bind(detail.net_t_pnl)
                    .bind(&now)
                    .execute(&mut *tx)
                    .await?;
                }
            }

            // ========== 更新卖出端 ==========
            sqlx::query(
                r#"
                UPDATE trades
                SET trade_category = ?, paired_quantity = ?, unpaired_quantity = ?, is_t_trade = ?
                WHERE id = ?
                "#
            )
            .bind(category)
            .bind(total_paired)
            .bind(remaining_sell)
            .bind(total_paired > 0.0)
            .bind(trade.id)
            .execute(&mut *tx)
            .await?;

            let now = Local::now().to_rfc3339();
            sqlx::query(
                r#"
                INSERT INTO trade_set_operations (
                    trade_set_id, original_trade_id, trade_type, trade_category,
                    trade_date, quantity, price, amount,
                    commission, stamp_tax, transfer_fee, t_pnl, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                "#
            )
            .bind(set_id)
            .bind(trade.id)
            .bind("SELL")
            .bind(category)
            .bind(&trade.trade_date)
            .bind(total_paired)
            .bind(trade.price)
            .bind(total_paired * trade.price)
            .bind(trade.commission * (total_paired / trade.quantity))
            .bind(trade.stamp_tax * (total_paired / trade.quantity))
            .bind(trade.transfer_fee * (total_paired / trade.quantity))
            .bind(total_t_pnl)
            .bind(&now)
            .execute(&mut *tx)
            .await?;
        }
    }

    TradeSetService::update_set_stats_tx(tx, set_id).await?;

    let current_set = sqlx::query_as::<_, super::super::db::models::TradeSet>(
        crate::db::queries::SQL_GET_TRADE_SET_BY_ID
    )
    .bind(set_id)
    .fetch_one(&mut *tx)
    .await?;

    if current_set.current_quantity <= 0.0 && current_set.status == TradeStatus::Open {
        if let Some(last_sell_date) = trades.iter()
            .filter(|t| t.trade_type == TradeType::Sell)
            .map(|t| &t.trade_date)
            .last()
        {
            let start = chrono::NaiveDate::parse_from_str(&current_set.start_date, "%Y-%m-%d")
                .map_err(|_| AppError::Custom("Invalid start date format".to_string()))?;
            let end = chrono::NaiveDate::parse_from_str(last_sell_date, "%Y-%m-%d")
                .map_err(|_| AppError::Custom("Invalid end date format".to_string()))?;
            let hold_days = (end - start).num_days() as i64;

            let now = Local::now().to_rfc3339();

            sqlx::query(
                r#"
                UPDATE trade_sets SET
                    status = ?, end_date = ?, hold_days = ?,
                    closed_at = ?, updated_at = ?
                WHERE id = ?
                "#
            )
            .bind(TradeStatus::Closed)
            .bind(last_sell_date)
            .bind(hold_days)
            .bind(&now)
            .bind(&now)
            .bind(set_id)
            .execute(&mut *tx)
            .await?;
        }
    }

    Ok(())
}
