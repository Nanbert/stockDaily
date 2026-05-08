//! 算法注册中心
//!
//! 管理所有可用的技术指标算法，支持动态注册和获取

use std::collections::HashMap;
use once_cell::sync::Lazy;

use super::traits::IndicatorAlgorithm;
use super::algorithms::*;

/// 算法注册中心 - 全局单例
pub static INDICATOR_REGISTRY: Lazy<IndicatorRegistry> = Lazy::new(IndicatorRegistry::new);

pub struct IndicatorRegistry {
    algorithms: HashMap<&'static str, Box<dyn IndicatorAlgorithm>>,
}

impl IndicatorRegistry {
    /// 创建新的注册中心并注册所有内置算法
    fn new() -> Self {
        let mut registry = Self {
            algorithms: HashMap::new(),
        };

        // 注册所有内置算法
        registry.register(Box::new(MacdAlgorithm));
        registry.register(Box::new(RsiAlgorithm));
        registry.register(Box::new(KdjAlgorithm));
        registry.register(Box::new(ForceIndexAlgorithm));

        registry
    }

    /// 注册新算法
    pub fn register(&mut self, algorithm: Box<dyn IndicatorAlgorithm>) {
        self.algorithms.insert(algorithm.id(), algorithm);
    }

    /// 获取所有算法
    pub fn all(&self) -> Vec<&dyn IndicatorAlgorithm> {
        self.algorithms.values().map(|a| a.as_ref()).collect()
    }

    /// 获取所有启用的算法（目前全部启用，未来可结合数据库配置）
    pub fn all_enabled(&self) -> Vec<&dyn IndicatorAlgorithm> {
        self.all()
    }
}
