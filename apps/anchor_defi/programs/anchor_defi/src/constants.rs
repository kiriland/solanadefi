use anchor_lang::prelude::*;

#[constant]
pub const SEED: &str = "anchor";

pub const MAX_LTV_BPS: u64 = 5_000;
pub const MAX_ACTIVE_RESERVES: usize = 16;
pub const USD_SCALE: u128 = 1_000_000;
pub const STRICT_PYTH_STALENESS_SLOTS: u64 = 25;
pub const RELAXED_PYTH_STALENESS_SLOTS: u64 = u64::MAX / 2;

pub const LOCAL_USDT_PRICE_FEED: &str = "HT2PLQBcG5EiCcNSaMHAjSgd9F98ecpATbk4Sk5oYuM";
pub const LOCAL_USDC_PRICE_FEED: &str = "Dpw1EAVrSB1ibxiDQyTAW6Zip3J4Btk2x4SgApQCeFbX";
pub const LOCAL_BSOL_PRICE_FEED: &str = "5cN76Xm2Dtx9MnrQqBDeZZRsWruTTcw37UruznAdSvvE";
pub const LOCAL_BONK_PRICE_FEED: &str = "DBE3N8uNjhKPRHfANdwGvCZghWXyLPdqdSbEW2XFwBiX";
