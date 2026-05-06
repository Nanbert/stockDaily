use crate::db::models::{CreateJournalDto, TradeJournal, UpdateJournalDto, JournalQueryParams};
use crate::utils::error::{AppError, Result};
use chrono::Local;
use sqlx::SqlitePool;

/// 创建交易日志
pub async fn create_journal(pool: &SqlitePool, dto: CreateJournalDto) -> Result<TradeJournal> {
    dto.validate().map_err(AppError::Validation)?;

    let now = Local::now().to_rfc3339();

    let id = sqlx::query(
        r#"
        INSERT INTO trade_journals (
            title, content, stock_code, stock_name, trade_id, trade_set_id,
            journal_type, tags, emotion_score, execution_score, action_items,
            journal_date, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(&dto.title)
    .bind(&dto.content)
    .bind(&dto.stock_code)
    .bind(&dto.stock_name)
    .bind(dto.trade_id)
    .bind(dto.trade_set_id)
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

/// 更新日志
pub async fn update_journal(pool: &SqlitePool, id: i64, dto: UpdateJournalDto) -> Result<TradeJournal> {
    dto.validate().map_err(AppError::Validation)?;

    let now = Local::now().to_rfc3339();
    get_journal_by_id(pool, id).await?;

    sqlx::query(
        r#"
        UPDATE trade_journals
        SET title = COALESCE(?, title),
            content = COALESCE(?, content),
            stock_code = ?,
            stock_name = ?,
            trade_id = ?,
            trade_set_id = ?,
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
    let mut query_args: Vec<&str> = Vec::new();

    if let Some(stock_code) = &params.stock_code {
        conditions.push("stock_code = ?".to_string());
        query_args.push(stock_code);
    }

    if let Some(trade_set_id) = &trade_set_id_str {
        conditions.push("trade_set_id = ?".to_string());
        query_args.push(trade_set_id);
    }

    if let Some(journal_type) = &params.journal_type {
        conditions.push("journal_type = ?".to_string());
        query_args.push(journal_type);
    }

    if let Some(start_date) = &params.start_date {
        conditions.push("journal_date >= ?".to_string());
        query_args.push(start_date);
    }

    if let Some(end_date) = &params.end_date {
        conditions.push("journal_date <= ?".to_string());
        query_args.push(end_date);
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

/// 获取关联交易的日志
pub async fn get_journals_by_trade_set(pool: &SqlitePool, trade_set_id: i64) -> Result<Vec<TradeJournal>> {
    let journals = sqlx::query_as::<_, TradeJournal>(
        "SELECT * FROM trade_journals WHERE trade_set_id = ? ORDER BY journal_date DESC, created_at DESC"
    )
    .bind(trade_set_id)
    .fetch_all(pool)
    .await?;

    Ok(journals)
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
