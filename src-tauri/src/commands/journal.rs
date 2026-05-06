use crate::db::models::{CreateJournalDto, JournalQueryParams, TradeJournal, UpdateJournalDto};
use crate::db::get_db_pool;
use crate::services::journal_service;
use crate::utils::error::Result;

#[tauri::command]
pub async fn create_journal(dto: CreateJournalDto) -> Result<TradeJournal> {
    let pool = get_db_pool()?;
    journal_service::create_journal(pool, dto).await
}

#[tauri::command]
pub async fn get_journal_by_id(id: i64) -> Result<TradeJournal> {
    let pool = get_db_pool()?;
    journal_service::get_journal_by_id(pool, id).await
}

#[tauri::command]
pub async fn update_journal(id: i64, dto: UpdateJournalDto) -> Result<TradeJournal> {
    let pool = get_db_pool()?;
    journal_service::update_journal(pool, id, dto).await
}

#[tauri::command]
pub async fn delete_journal(id: i64) -> Result<()> {
    let pool = get_db_pool()?;
    journal_service::delete_journal(pool, id).await
}

#[tauri::command]
pub async fn get_journals(params: JournalQueryParams) -> Result<Vec<TradeJournal>> {
    let pool = get_db_pool()?;
    journal_service::get_journals(pool, params).await
}

#[tauri::command]
pub async fn get_journals_by_trade_set(id: i64) -> Result<Vec<TradeJournal>> {
    let pool = get_db_pool()?;
    journal_service::get_journals_by_trade_set(pool, id).await
}

#[tauri::command]
pub async fn get_all_journal_tags() -> Result<Vec<String>> {
    let pool = get_db_pool()?;
    journal_service::get_all_tags(pool).await
}
