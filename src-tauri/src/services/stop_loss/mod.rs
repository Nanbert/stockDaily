//! 止损算法模块
//! 采用可扩展架构，新增算法只需：
//! 1. 在 algorithms/ 下创建新文件实现 StopLossAlgorithm trait
//! 2. 在本文件的 register_algorithms! 宏中添加注册
//! 3. 其他地方自动适配

pub mod base;
pub mod algorithms;

pub use base::{StopLossAlgorithm, ParamDescription};

use std::collections::HashMap;
use std::sync::Arc;
use once_cell::sync::Lazy;

/// 算法注册表 - 全局单例
pub static ALGORITHM_REGISTRY: Lazy<HashMap<&'static str, Arc<dyn StopLossAlgorithm>>> = Lazy::new(|| {
    let mut map: HashMap<&'static str, Arc<dyn StopLossAlgorithm>> = HashMap::new();

    // 注册所有算法
    let safety_zone = Arc::new(algorithms::SafetyZoneStopLoss);
    map.insert(safety_zone.id(), safety_zone);

    let chandelier = Arc::new(algorithms::ChandelierStopLoss);
    map.insert(chandelier.id(), chandelier);

    map
});

/// 获取所有已注册的算法
pub fn get_all_algorithms() -> Vec<Arc<dyn StopLossAlgorithm>> {
    ALGORITHM_REGISTRY.values().cloned().collect()
}

/// 根据ID获取算法
pub fn get_algorithm(id: &str) -> Option<Arc<dyn StopLossAlgorithm>> {
    ALGORITHM_REGISTRY.get(id).cloned()
}
