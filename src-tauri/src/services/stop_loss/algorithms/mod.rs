//! 所有止损算法的实现

pub use super::base::{StopLossAlgorithm, ParamDescription};

mod safety_zone;
mod chandelier;

pub use safety_zone::SafetyZoneStopLoss;
pub use chandelier::ChandelierStopLoss;
