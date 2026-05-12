use crate::db::models::{
    CreateJournalDto, OperationForLink, TradeJournal, TradeSetForLink, TradeCategory,
    UpdateJournalDto, JournalQueryParams,
};
use crate::utils::error::{AppError, Result};
use chrono::Local;
use sqlx::{Row, SqlitePool};

/// 创建交易日志（自动补全关联字段）
pub async fn create_journal(pool: &SqlitePool, mut dto: CreateJournalDto) -> Result<TradeJournal> {
    dto.validate().map_err(AppError::Validation)?;

    // ✨ 核心逻辑：单一事实源 - 自动补全关联字段
    if let Some(operation_id) = dto.operation_id {
        // 如果传了 operation_id，自动查得 trade_id 和 trade_set_id
        let op = sqlx::query(
            r#"
            SELECT original_trade_id, trade_set_id
            FROM trade_set_operations
            WHERE id = ?
            "#,
        )
        .bind(operation_id)
        .fetch_optional(pool)
        .await?;

        if let Some(row) = op {
            dto.trade_id = row.try_get("original_trade_id")?;
            dto.trade_set_id = row.try_get("trade_set_id")?;
        }
    } else if dto.trade_set_id.is_none() {
        // 如果只传了 trade_id，且没有传 trade_set_id，尝试自动关联到完整交易
        if let Some(trade_id) = dto.trade_id {
            let ts = sqlx::query(
                r#"
                SELECT trade_set_id
                FROM trade_set_operations
                WHERE original_trade_id = ?
                LIMIT 1
                "#,
            )
            .bind(trade_id)
            .fetch_optional(pool)
            .await?;

            if let Some(row) = ts {
                dto.trade_set_id = row.try_get("trade_set_id")?;
            }
        }
    }

    let now = Local::now().to_rfc3339();

    let id = sqlx::query(
        r#"
        INSERT INTO trade_journals (
            title, content, stock_code, stock_name, trade_id, trade_set_id,
            operation_id, journal_type, tags, emotion_score, execution_score,
            action_items, journal_date, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(&dto.title)
    .bind(&dto.content)
    .bind(&dto.stock_code)
    .bind(&dto.stock_name)
    .bind(dto.trade_id)
    .bind(dto.trade_set_id)
    .bind(dto.operation_id)
    .bind(&dto.journal_type)
    .bind(&dto.tags)
    .bind(dto.emotion_score)
    .bind(dto.execution_score)
    .bind(&dto.action_items)
    .bind(&dto.journal_date)
    .bind(&now)
    .bind(&now)
    .execute(pool)
    .await?
    .last_insert_rowid();

    get_journal_by_id(pool, id).await
}

/// 根据ID获取日志
pub async fn get_journal_by_id(pool: &SqlitePool, id: i64) -> Result<TradeJournal> {
    let journal = sqlx::query_as::<_, TradeJournal>(
        "SELECT * FROM trade_journals WHERE id = ?"
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    journal.ok_or_else(|| AppError::NotFound(format!("日志 ID {id} 不存在")))
}

/// 更新日志（同样处理自动补全逻辑）
pub async fn update_journal(pool: &SqlitePool, id: i64, mut dto: UpdateJournalDto) -> Result<TradeJournal> {
    dto.validate().map_err(AppError::Validation)?;

    let now = Local::now().to_rfc3339();
    get_journal_by_id(pool, id).await?;

    // ✨ 更新时也处理自动补全
    if let Some(operation_id) = dto.operation_id {
        let op = sqlx::query(
            r#"
            SELECT original_trade_id, trade_set_id
            FROM trade_set_operations
            WHERE id = ?
            "#,
        )
        .bind(operation_id)
        .fetch_optional(pool)
        .await?;

        if let Some(row) = op {
            dto.trade_id = row.try_get("original_trade_id")?;
            dto.trade_set_id = row.try_get("trade_set_id")?;
        }
    }

    sqlx::query(
        r#"
        UPDATE trade_journals
        SET title = COALESCE(?, title),
            content = COALESCE(?, content),
            stock_code = ?,
            stock_name = ?,
            trade_id = ?,
            trade_set_id = ?,
            operation_id = ?,
            journal_type = COALESCE(?, journal_type),
            tags = ?,
            emotion_score = ?,
            execution_score = ?,
            action_items = ?,
            journal_date = COALESCE(?, journal_date),
            updated_at = ?
        WHERE id = ?
        "#
    )
    .bind(&dto.title)
    .bind(&dto.content)
    .bind(dto.stock_code)
    .bind(dto.stock_name)
    .bind(dto.trade_id)
    .bind(dto.trade_set_id)
    .bind(dto.operation_id)
    .bind(&dto.journal_type)
    .bind(dto.tags)
    .bind(dto.emotion_score)
    .bind(dto.execution_score)
    .bind(&dto.action_items)
    .bind(&dto.journal_date)
    .bind(&now)
    .bind(id)
    .execute(pool)
    .await?;

    get_journal_by_id(pool, id).await
}

/// 删除日志
pub async fn delete_journal(pool: &SqlitePool, id: i64) -> Result<()> {
    let result = sqlx::query("DELETE FROM trade_journals WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("日志 ID {id} 不存在")));
    }

    Ok(())
}

/// 查询日志列表
pub async fn get_journals(pool: &SqlitePool, params: JournalQueryParams) -> Result<Vec<TradeJournal>> {
    let trade_set_id_str = params.trade_set_id.map(|id| id.to_string());

    let mut conditions: Vec<String> = Vec::new();
    let mut query_args: Vec<String> = Vec::new();

    if let Some(stock_code) = &params.stock_code {
        conditions.push("stock_code = ?".to_string());
        query_args.push(stock_code.clone());
    }

    if let Some(trade_set_id) = &trade_set_id_str {
        conditions.push("trade_set_id = ?".to_string());
        query_args.push(trade_set_id.clone());
    }

    if let Some(journal_type) = &params.journal_type {
        conditions.push("journal_type = ?".to_string());
        query_args.push(journal_type.clone());
    }

    if let Some(start_date) = &params.start_date {
        conditions.push("journal_date >= ?".to_string());
        query_args.push(start_date.clone());
    }

    if let Some(end_date) = &params.end_date {
        conditions.push("journal_date <= ?".to_string());
        query_args.push(end_date.clone());
    }

    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };

    let limit_clause = if let Some(limit) = params.limit {
        format!("LIMIT {limit} OFFSET {}", params.offset.unwrap_or(0))
    } else {
        String::new()
    };

    let sql = format!(
        "SELECT * FROM trade_journals {where_clause} ORDER BY journal_date DESC, created_at DESC {limit_clause}"
    );

    let mut query = sqlx::query_as::<_, TradeJournal>(&sql);
    for arg in query_args {
        query = query.bind(arg);
    }

    let journals = query.fetch_all(pool).await?;

    Ok(journals)
}

/// 获取完整交易的所有关联日志（包括关联整个交易和关联具体操作的）
pub async fn get_journals_by_trade_set(pool: &SqlitePool, trade_set_id: i64) -> Result<Vec<TradeJournal>> {
    let journals = sqlx::query_as::<_, TradeJournal>(
        r#"
        SELECT * FROM trade_journals
        WHERE trade_set_id = ?
        ORDER BY journal_date DESC, created_at DESC
        "#
    )
    .bind(trade_set_id)
    .fetch_all(pool)
    .await?;

    Ok(journals)
}

/// 获取可关联操作列表（用于创建日志时选择）
pub async fn get_operations_for_journal_link(
    pool: &SqlitePool,
    trade_set_id: i64,
) -> Result<Vec<OperationForLink>> {
    let ops = sqlx::query(
        r#"
        SELECT
            id as operation_id,
            original_trade_id,
            trade_set_id,
            trade_category as category,
            trade_date as date,
            quantity,
            price,
            amount
        FROM trade_set_operations
        WHERE trade_set_id = ?
        ORDER BY trade_date ASC
        "#
    )
    .bind(trade_set_id)
    .fetch_all(pool)
    .await?;

    let mut result = Vec::new();
    for row in ops {
        let operation_id: i64 = row.try_get("operation_id")?;
        let original_trade_id: i64 = row.try_get("original_trade_id")?;
        let trade_set_id: i64 = row.try_get("trade_set_id")?;
        let category: Option<String> = row.try_get("category")?;
        let date: String = row.try_get("date")?;
        let quantity: f64 = row.try_get("quantity")?;
        let price: f64 = row.try_get("price")?;
        let amount: f64 = row.try_get("amount")?;

        let category_enum = match category.as_deref() {
            Some("INIT") => TradeCategory::Init,
            Some("ADD") => TradeCategory::Add,
            Some("T_BUY") => TradeCategory::TBuy,
            Some("T_SELL") => TradeCategory::TSell,
            Some("CLOSE") => TradeCategory::Close,
            _ => TradeCategory::Init,
        };

        let action = match category_enum {
            TradeCategory::Init => "建仓",
            TradeCategory::Add => "加仓",
            TradeCategory::TBuy | TradeCategory::TSell => "做T",
            TradeCategory::Close => "平仓",
        };

        let description = format!("[{}] {} {}股 @ {:.2}", action, date, quantity, price);

        result.push(OperationForLink {
            operation_id,
            trade_id: original_trade_id,
            trade_set_id,
            category: category_enum,
            date,
            quantity,
            price,
            amount,
            description,
        });
    }

    Ok(result)
}

/// 获取所有进行中的完整交易（用于关联选择）
pub async fn get_trade_sets_for_journal_link(pool: &SqlitePool) -> Result<Vec<TradeSetForLink>> {
    // 先获取所有完整交易
    let trade_sets = sqlx::query(
        r#"
        SELECT id as trade_set_id, stock_code, stock_name, start_date, status
        FROM trade_sets
        ORDER BY start_date DESC
        LIMIT 50
        "#
    )
    .fetch_all(pool)
    .await?;

    let mut result = Vec::with_capacity(trade_sets.len());

    for row in trade_sets {
        let trade_set_id: i64 = row.try_get("trade_set_id")?;
        let stock_code: Option<String> = row.try_get("stock_code")?;
        let stock_name: Option<String> = row.try_get("stock_name")?;
        let start_date: Option<String> = row.try_get("start_date")?;
        let status: Option<String> = row.try_get("status")?;

        // 获取每个完整交易的操作列表
        let operations = get_operations_for_journal_link(pool, trade_set_id).await?;

        let status_enum = match status.as_deref() {
            Some("OPEN") => crate::db::models::TradeStatus::Open,
            _ => crate::db::models::TradeStatus::Closed,
        };

        result.push(TradeSetForLink {
            trade_set_id,
            stock_code: stock_code.unwrap_or_default(),
            stock_name: stock_name.unwrap_or_default(),
            start_date: start_date.unwrap_or_default(),
            status: status_enum,
            operations,
        });
    }

    Ok(result)
}

/// 获取所有日志标签
pub async fn get_all_tags(pool: &SqlitePool) -> Result<Vec<String>> {
    let tags: Vec<(Option<String>,)> = sqlx::query_as(
        "SELECT DISTINCT tags FROM trade_journals WHERE tags IS NOT NULL AND tags != ''"
    )
    .fetch_all(pool)
    .await?;

    let mut all_tags = std::collections::HashSet::new();
    for (tag_str,) in tags {
        if let Some(s) = tag_str {
            for t in s.split(',') {
                let trimmed = t.trim();
                if !trimmed.is_empty() {
                    all_tags.insert(trimmed.to_string());
                }
            }
        }
    }

    let mut result: Vec<String> = all_tags.into_iter().collect();
    result.sort();

    Ok(result)
}

/// 获取所有股票代码和名称（用于下拉选择）
pub async fn get_all_stocks(pool: &SqlitePool) -> Result<Vec<crate::db::models::StockOption>> {
    // 从多个表中合并去重获取所有股票
    let stocks = sqlx::query_as(
        r#"
        SELECT DISTINCT stock_code, stock_name
        FROM (
            SELECT stock_code, stock_name FROM trades WHERE stock_code IS NOT NULL AND stock_code != ''
            UNION
            SELECT stock_code, stock_name FROM trade_sets WHERE stock_code IS NOT NULL AND stock_code != ''
            UNION
            SELECT stock_code, stock_name FROM trade_journals WHERE stock_code IS NOT NULL AND stock_code != ''
        )
        ORDER BY stock_code
        "#
    )
    .fetch_all(pool)
    .await?;

    Ok(stocks)
}
