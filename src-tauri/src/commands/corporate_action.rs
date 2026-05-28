//! Corporate Action 相关命令

use crate::db::models::{CorporateAction, CreateCorporateActionDto};
use crate::services::corporate_action_service::CorporateActionService;
use crate::utils::error::Result;

/// 添加公司行为并调整持仓
#[tauri::command]
pub async fn add_corporate_action(dto: CreateCorporateActionDto) -> Result<CorporateAction> {
    CorporateActionService::add_action_and_adjust_position(dto).await
}

/// 删除公司行为并回滚持仓调整
#[tauri::command]
pub async fn delete_corporate_action(id: i64) -> Result<()> {
    CorporateActionService::delete_action_and_revert(id).await
}

/// 获取某个完整交易的所有公司行为
#[tauri::command]
pub async fn get_corporate_actions(trade_set_id: i64) -> Result<Vec<CorporateAction>> {
    CorporateActionService::get_actions_by_trade_set(trade_set_id).await
}