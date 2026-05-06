//! DAO 公共工具

#[macro_export]
/// 辅助宏：绑定可选参数到 QueryBuilder
///
/// # 示例
/// ```
/// bind_opt!(query_builder, {
///     start_date => " AND trade_date >= ",
///     end_date => " AND trade_date <= ",
/// });
/// ```
macro_rules! bind_opt {
    ($qb:expr, { $($opt:expr => $cond:expr),* $(,)? }) => {{
        $(
            if let Some(v) = $opt {
                $qb.push($cond);
                $qb.push_bind(v);
            }
        )*
    }};
}
