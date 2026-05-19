//! Quote 相关命令（T仔智慧罐子）

use crate::db::models::Quote;
use crate::db::queries::*;
use crate::db::get_db_pool;
use crate::utils::error::Result;

/// 获取所有 active quote
#[tauri::command]
pub async fn get_quotes() -> Result<Vec<Quote>> {
    let pool = get_db_pool()?;
    sqlx::query_as(SQL_GET_ACTIVE_QUOTES)
        .fetch_all(pool)
        .await
        .map_err(|e| e.into())
}

/// 随机获取一条 active quote
#[tauri::command]
pub async fn get_random_quote() -> Result<Option<Quote>> {
    let pool = get_db_pool()?;
    sqlx::query_as(SQL_GET_RANDOM_QUOTE)
        .fetch_optional(pool)
        .await
        .map_err(|e| e.into())
}

/// 新增 quote
#[tauri::command]
pub async fn create_quote(content: String) -> Result<Quote> {
    let pool = get_db_pool()?;
    sqlx::query_as(SQL_CREATE_QUOTE)
        .bind(&content)
        .fetch_one(pool)
        .await
        .map_err(|e| e.into())
}

/// 删除 quote（软删除）
#[tauri::command]
pub async fn delete_quote(id: i64) -> Result<()> {
    let pool = get_db_pool()?;
    sqlx::query(SQL_DELETE_QUOTE)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}
