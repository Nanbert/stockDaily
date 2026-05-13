//! 游戏化系统业务逻辑层
//! 投资树等级计算、徽章检测、后悔记录管理

use crate::db::models::{Badge, TRegret, TreeState};
use crate::utils::error::Result;
use sqlx::{SqlitePool, query_as, query, query_scalar};
use chrono::{Utc, NaiveDate};

/// 计算做T净成功次数
/// 净成功 = 成功次数 - (总次数 - 成功次数) = 2*成功次数 - 总次数
pub fn calculate_t_net_success(t_success_count: i64, t_count: i64) -> i64 {
    2 * t_success_count - t_count
}

/// 计算投资树总分
pub fn calculate_tree_score(
    profit_rate: f64,    // 盈亏比例（如 0.123 表示盈利 12.3%）
    t_net_success: i64,  // 做T净成功次数（可负）
    hold_days: i64,       // 持仓天数
) -> f64 {
    let profit_score = (profit_rate * 5.0 * 100.0).min(100.0).max(0.0);
    // 净失败时得0分，净成功时每得10分
    let t_score = if t_net_success > 0 {
        (t_net_success as f64 * 10.0).min(100.0)
    } else {
        0.0
    };
    let time_score = (hold_days as f64 * 1.33).min(100.0);

    (profit_score * 0.5) + (t_score * 0.3) + (time_score * 0.2)
}

/// 根据总分计算树等级 (1-5)
pub fn calculate_tree_level(total_score: f64) -> i32 {
    match total_score {
        s if s <= 20.0 => 1,
        s if s <= 40.0 => 2,
        s if s <= 60.0 => 3,
        s if s <= 80.0 => 4,
        _ => 5,
    }
}

/// 获取树等级的描述
pub fn get_tree_level_name(level: i32) -> &'static str {
    match level {
        1 => "种子",
        2 => "小苗",
        3 => "小树",
        4 => "大树",
        5 => "古树",
        _ => "未知",
    }
}

/// 计算持仓天数
pub fn calculate_hold_days(first_buy_date: &str) -> Result<i64> {
    let start = NaiveDate::parse_from_str(first_buy_date, "%Y-%m-%d")
        .map_err(|e| format!("日期解析失败: {}", e))?;
    let today = Utc::now().date_naive();
    Ok((today - start).num_days())
}

/// 获取持仓的投资树状态
pub async fn get_position_tree_state(
    pool: &SqlitePool,
    position_id: i64,
) -> Result<TreeState> {
    #[derive(sqlx::FromRow)]
    struct PositionRow {
        avg_cost: f64,
        current_price: Option<f64>,
        t_success_count: i64,
        t_count: i64,
        first_buy_date: String,
    }

    let position = query_as::<_, PositionRow>(
        r#"
        SELECT avg_cost, current_price, t_success_count, t_count, first_buy_date
        FROM positions
        WHERE id = ?
        "#,
    )
    .bind(position_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| "持仓不存在".to_string())?;

    let current_price = position.current_price.unwrap_or(0.0);
    let profit_rate = if position.avg_cost > 0.0 && current_price > 0.0 {
        (current_price - position.avg_cost) / position.avg_cost
    } else {
        0.0
    };

    let hold_days = calculate_hold_days(&position.first_buy_date).unwrap_or(0);
    let t_net_success = calculate_t_net_success(position.t_success_count, position.t_count);
    let t_success_count = position.t_success_count;

    let profit_score = (profit_rate * 5.0 * 100.0).min(100.0).max(0.0);
    let t_score = if t_net_success > 0 {
        (t_net_success as f64 * 10.0).min(100.0)
    } else {
        0.0
    };
    let time_score = (hold_days as f64 * 1.33).min(100.0);

    let total_score = (profit_score * 0.5) + (t_score * 0.3) + (time_score * 0.2);
    let tree_level = calculate_tree_level(total_score);

    Ok(TreeState {
        tree_level,
        total_score,
        profit_score,
        t_score,
        time_score,
        hold_days,
        t_success_count,
        profit_rate,
    })
}

/// 更新持仓 game_state 字段
pub async fn update_position_game_state(
    pool: &SqlitePool,
    position_id: i64,
    game_state: &str,
) -> Result<()> {
    query(
        r#"
        UPDATE positions
        SET game_state = ?
        WHERE id = ?
        "#,
    )
    .bind(game_state)
    .bind(position_id)
    .execute(pool)
    .await?;

    Ok(())
}

/// 判断是否需要触发 T 仔提醒
/// 返回 (提醒层级, 提醒消息)
/// 层级: 0=无, 1=理性提醒, 2=吐槽提醒, 3=打脸警报
pub fn check_t_reminder(
    current_profit: f64,      // 当前浮盈金额
    current_profit_rate: f64, // 当前浮盈比例
    peak_profit: f64,         // 本次做T的最高浮盈
    hold_minutes: i64,        // 持有时间（分钟）
    regret_history_count: i64, // 历史后悔次数
) -> (i32, String) {
    let profit_rate_pct = current_profit_rate * 100.0;

    // 3. 打脸警报: 从峰值回撤 > 50%
    if peak_profit > 0.0 && current_profit < peak_profit * 0.5 {
        let dropped = peak_profit - current_profit;
        return (3, format!(
            "🔥 从峰值回撤了 ¥{:.0}！上次这么犹豫，最后亏了不少啊！",
            dropped
        ));
    }

    // 2. 吐槽提醒: 浮盈 > 1.5% 且持有 > 2小时
    if profit_rate_pct > 1.5 && hold_minutes > 120 {
        return (2, format!(
            "已经赚了 {:.1}% 了，还等什么？你历史上有 {} 次见好不收，最后后悔了！",
            profit_rate_pct, regret_history_count
        ));
    }

    // 1. 理性提醒: 浮盈 > 0.8%
    if profit_rate_pct > 0.8 {
        return (1, format!(
            "当前浮盈 {:.1}%，可以考虑止盈了。",
            profit_rate_pct
        ));
    }

    (0, String::new())
}

/// 获取所有徽章
pub async fn get_all_badges(pool: &SqlitePool) -> Result<Vec<Badge>> {
    let badges = query_as::<_, Badge>(
        r#"
        SELECT id, badge_key, badge_name, category, rarity,
               is_seasonal, season, unlocked_at, progress, is_unlocked,
               is_celebrated, created_at
        FROM badges
        ORDER BY category, rarity DESC
        "#,
    )
    .fetch_all(pool)
    .await?;

    Ok(badges)
}

/// 更新徽章进度
pub async fn update_badge_progress(
    pool: &SqlitePool,
    badge_key: &str,
    progress: f64,
) -> Result<()> {
    query(
        r#"
        UPDATE badges
        SET progress = ?
        WHERE badge_key = ?
        "#,
    )
    .bind(progress)
    .bind(badge_key)
    .execute(pool)
    .await?;

    Ok(())
}

/// 解锁徽章
pub async fn unlock_badge(
    pool: &SqlitePool,
    badge_key: &str,
) -> Result<()> {
    let now = Utc::now().to_rfc3339();
    query(
        r#"
        UPDATE badges
        SET is_unlocked = 1, unlocked_at = ?, progress = 1.0
        WHERE badge_key = ? AND is_unlocked = 0
        "#,
    )
    .bind(now)
    .bind(badge_key)
    .execute(pool)
    .await?;

    Ok(())
}

/// 创建后悔记录
pub async fn create_regret(
    pool: &SqlitePool,
    stock_code: &str,
    stock_name: &str,
    position_id: Option<i64>,
    peak_profit: f64,
    peak_profit_rate: f64,
    final_profit: f64,
    peak_time: &str,
    sell_time: &str,
) -> Result<i64> {
    let result = query(
        r#"
        INSERT INTO t_regrets
        (stock_code, stock_name, position_id, peak_profit, peak_profit_rate,
         final_profit, peak_time, sell_time)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(stock_code)
    .bind(stock_name)
    .bind(position_id)
    .bind(peak_profit)
    .bind(peak_profit_rate)
    .bind(final_profit)
    .bind(peak_time)
    .bind(sell_time)
    .execute(pool)
    .await?;

    Ok(result.last_insert_rowid())
}

/// 获取某股票的历史后悔次数
pub async fn get_regret_count_for_stock(
    pool: &SqlitePool,
    stock_code: &str,
) -> Result<i64> {
    let result: Option<i64> = query_scalar(
        r#"
        SELECT COUNT(*)
        FROM t_regrets
        WHERE stock_code = ?
        "#,
    )
    .bind(stock_code)
    .fetch_one(pool)
    .await?;

    Ok(result.unwrap_or(0))
}

/// 获取所有后悔记录
pub async fn get_all_regrets(pool: &SqlitePool) -> Result<Vec<TRegret>> {
    let regrets = query_as::<_, TRegret>(
        r#"
        SELECT id, stock_code, stock_name, position_id, peak_profit, peak_profit_rate,
               final_profit, regret_amount, peak_time, sell_time, hold_duration_minutes,
               notes, created_at
        FROM t_regrets
        ORDER BY created_at DESC
        LIMIT 100
        "#,
    )
    .fetch_all(pool)
    .await?;

    Ok(regrets)
}

/// 获取已解锁但还未庆祝的徽章
pub async fn get_newly_unlocked_badges(pool: &SqlitePool) -> Result<Vec<Badge>> {
    let badges = query_as::<_, Badge>(
        r#"
        SELECT id, badge_key, badge_name, category, rarity,
               is_seasonal, season, unlocked_at, progress, is_unlocked,
               is_celebrated, created_at
        FROM badges
        WHERE is_unlocked = 1 AND is_celebrated = 0
        ORDER BY unlocked_at DESC
        "#,
    )
    .fetch_all(pool)
    .await?;
    Ok(badges)
}

/// 标记徽章为已庆祝
pub async fn mark_badges_celebrated(pool: &SqlitePool, ids: &[i64]) -> Result<()> {
    if ids.is_empty() { return Ok(()); }
    let placeholders = ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
    let sql = format!("UPDATE badges SET is_celebrated = 1 WHERE id IN ({})", placeholders);
    let mut q = sqlx::query(&sql);
    for id in ids { q = q.bind(id); }
    q.execute(pool).await?;
    Ok(())
}

/// 重新计算所有徽章的进度
pub async fn recalculate_all_badges_progress(pool: &SqlitePool) -> Result<()> {
    // 1. 获取所有持仓数据
    #[derive(sqlx::FromRow, Debug)]
    struct PositionStats {
        stock_code: String,
        hold_days: i64,
        t_success_count: i64,
        t_count: i64,
        t_profit: f64,
        tree_level: i32,
    }

    let positions = query_as::<_, PositionStats>(
        r#"
        SELECT
            p.stock_code,
            p.t_success_count,
            p.t_count,
            COALESCE(p.total_t_pnl, 0) as t_profit,
            CASE WHEN p.first_buy_date IS NOT NULL
                 THEN CAST(MAX(0, julianday('now') - julianday(p.first_buy_date)) AS INTEGER)
                 ELSE 0
            END as hold_days,
            1 as tree_level
        FROM positions p
        "#,
    )
    .fetch_all(pool)
    .await?;

    // 2. 获取交易统计
    let total_trades: i64 = query_scalar(
        "SELECT COUNT(*) FROM trades WHERE trade_type = 'SELL'"
    )
    .fetch_one(pool)
    .await?;

    let total_t_profit: f64 = query_scalar(
        "SELECT SUM(COALESCE(total_t_pnl, 0)) FROM positions"
    )
    .fetch_one(pool)
    .await?;

    // 3. 获取已解锁徽章数
    let unlocked_count: i64 = query_scalar(
        "SELECT COUNT(*) FROM badges WHERE is_unlocked = 1"
    )
    .fetch_one(pool)
    .await?;

    // 4. Lv.3 以上的树的数量
    let count_lv3_plus = positions.iter().filter(|p| {
        let t_net = 2 * p.t_success_count - p.t_count;
        let t_score = if t_net > 0 { (t_net as f64 * 10.0).min(100.0) } else { 0.0 };
        let time_score = (p.hold_days as f64 * 1.33).min(100.0);
        let total = t_score * 0.3 + time_score * 0.2;
        total > 40.0
    }).count() as i64;

    // 5. 获取最长持仓天数
    let max_hold_days = positions.iter()
        .map(|p| p.hold_days)
        .max()
        .unwrap_or(0);

    // 6. 做T净成功次数总和
    let _total_t_net_success: i64 = positions.iter()
        .map(|p| 2 * p.t_success_count - p.t_count)
        .sum();

    // 7. 更新各徽章进度

    // 持仓类
    update_badge_progress(pool, "three_day_zen", (max_hold_days as f64 / 3.0).min(1.0)).await?;
    update_badge_progress(pool, "weekly_player", (max_hold_days as f64 / 7.0).min(1.0)).await?;
    update_badge_progress(pool, "monthly_holder", (max_hold_days as f64 / 30.0).min(1.0)).await?;
    update_badge_progress(pool, "quarterly_holder", (max_hold_days as f64 / 75.0).min(1.0)).await?;
    update_badge_progress(pool, "value_investor", (max_hold_days as f64 / 150.0).min(1.0)).await?;
    update_badge_progress(pool, "heirloom", (max_hold_days as f64 / 365.0).min(1.0)).await?;

    // 做T类
    let total_t_success = positions.iter().map(|p| p.t_success_count).sum::<i64>();
    update_badge_progress(pool, "t_apprentice", (total_t_success as f64 / 10.0).min(1.0)).await?;
    update_badge_progress(pool, "scissor_hand", (total_t_success as f64 / 50.0).min(1.0)).await?;
    update_badge_progress(pool, "t_king", (total_t_profit / 5000.0).min(1.0)).await?;
    update_badge_progress(pool, "ten_k_profit", (total_t_profit / 10000.0).min(1.0)).await?;

    // 里程碑类
    update_badge_progress(pool, "hundred_trades", (total_trades as f64 / 100.0).min(1.0)).await?;
    update_badge_progress(pool, "collector", (unlocked_count as f64 / 15.0).min(1.0)).await?;
    update_badge_progress(pool, "farm_owner", (count_lv3_plus as f64 / 5.0).min(1.0)).await?;

    // === 惩戒徽章 ===

    // 蜗牛手：peak > 2% 且最终亏损出场，累计 3 次
    let snail_count: i64 = query_scalar(
        "SELECT COUNT(*) FROM t_regrets WHERE peak_profit_rate > 0.02 AND final_profit < 0"
    ).fetch_one(pool).await?;
    update_badge_progress(pool, "snail_hand", (snail_count as f64 / 3.0).min(1.0)).await?;

    // 荣誉股东：单只股票做T反被套超过 5 次（用 t_regrets 中 final_profit < 0 按 stock_code 分组）
    let honor_count: i64 = query_scalar(
        r#"
        SELECT COUNT(*) FROM (
          SELECT stock_code FROM t_regrets
          WHERE final_profit < 0
          GROUP BY stock_code
          HAVING COUNT(*) > 5
        )
        "#
    ).fetch_one(pool).await?;
    update_badge_progress(pool, "honor_shareholder", honor_count.min(1) as f64).await?;

    // 过山车：单日浮盈 peak > 3% 收盘浮亏（同上从 t_regrets 推断）
    let coaster_count: i64 = query_scalar(
        "SELECT COUNT(*) FROM t_regrets WHERE peak_profit_rate > 0.03 AND final_profit < 0"
    ).fetch_one(pool).await?;
    update_badge_progress(pool, "roller_coaster", (coaster_count as f64 / 1.0).min(1.0)).await?;

    // === 高难度做T徽章 ===

    // 闪电手：当日完成且盈利 > 1%，累计 5 次（需 buy_date == sell_date）
    let lightning_count: i64 = query_scalar(
        r#"
        SELECT COUNT(*) FROM t_trade_pairs
        WHERE DATE(buy_time) = DATE(sell_time)
          AND ((sell_price - buy_price) / buy_price) > 0.01
        "#
    ).fetch_one(pool).await.unwrap_or(0);
    update_badge_progress(pool, "lightning_hand", (lightning_count as f64 / 5.0).min(1.0)).await?;

    // 完美T：买价在当日最低 ±1%，卖价在当日最高 ±1%
    // 这个需要日K数据，当前没有。先用近似：单笔做T盈利率 > 5% 视为"完美"，累计 1 次解锁
    let perfect_count: i64 = query_scalar(
        "SELECT COUNT(*) FROM t_trade_pairs WHERE ((sell_price - buy_price) / buy_price) > 0.05"
    ).fetch_one(pool).await.unwrap_or(0);
    update_badge_progress(pool, "perfect_t", (perfect_count as f64 / 1.0).min(1.0)).await?;

    // 永动机：单只股票做T次数 > 30 且仍在持仓
    let perpetual_count: i64 = query_scalar(
        r#"
        SELECT COUNT(*) FROM positions
        WHERE t_count > 30 AND quantity > 0
        "#
    ).fetch_one(pool).await.unwrap_or(0);
    update_badge_progress(pool, "perpetual_motion", (perpetual_count as f64 / 1.0).min(1.0)).await?;

    // 神枪手与纪律大师暂留空，作为 follow-up（需要扩展 t_trade_pairs 字段）

    // 检查并解锁达到进度的徽章
    let badges = get_all_badges(pool).await?;
    for badge in badges {
        if badge.progress >= 1.0 && !badge.is_unlocked {
            unlock_badge(pool, &badge.badge_key).await?;
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_calculate_tree_score() {
        // 盈利 10%, 做T 5次, 持仓 10天
        let score = calculate_tree_score(0.1, 5, 10);
        assert!(score > 0.0);
        assert!(score <= 100.0);
    }

    #[test]
    fn test_calculate_tree_level() {
        assert_eq!(calculate_tree_level(10.0), 1);
        assert_eq!(calculate_tree_level(30.0), 2);
        assert_eq!(calculate_tree_level(50.0), 3);
        assert_eq!(calculate_tree_level(70.0), 4);
        assert_eq!(calculate_tree_level(90.0), 5);
    }

    #[test]
    fn test_check_t_reminder() {
        // 理性提醒: 浮盈 1%
        let (level, _) = check_t_reminder(100.0, 0.01, 100.0, 60, 0);
        assert_eq!(level, 1);

        // 吐槽提醒: 浮盈 2%, 持有 3 小时
        let (level, _) = check_t_reminder(200.0, 0.02, 200.0, 180, 5);
        assert_eq!(level, 2);

        // 打脸警报: 从峰值回撤 60%
        let (level, _) = check_t_reminder(40.0, 0.004, 100.0, 60, 0);
        assert_eq!(level, 3);
    }

    #[test]
    fn test_punishment_badge_thresholds() {
        // 这是公式可读性测试，不连真实数据库
        // 蜗牛手：3 次后进度 1.0
        assert_eq!((3.0_f64 / 3.0_f64).min(1.0), 1.0);
        assert_eq!((2.0_f64 / 3.0_f64).min(1.0), 2.0/3.0);
    }
}
