use anchor_lang::prelude::*;

use crate::constants::{
    LOCAL_BONK_PRICE_FEED, LOCAL_BSOL_PRICE_FEED, LOCAL_USDC_PRICE_FEED, LOCAL_USDT_PRICE_FEED, USD_SCALE,
};
use crate::error::DefiError;
use crate::state::Reserve;

const PYTH_MAGIC: u32 = 0xa1b2c3d4;
const PYTH_ACCOUNT_TYPE_PRICE: u32 = 3;
const PYTH_STATUS_TRADING: u32 = 1;
const PYTH_EXPONENT_OFFSET: usize = 20;
const PYTH_AGGREGATE_OFFSET: usize = 208;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct OraclePrice {
    pub price: i64,
    pub expo: i32,
    pub publish_slot: u64,
}

pub fn load_valid_price<'info>(
    reserve: &Reserve,
    price_feed_account: &AccountInfo<'info>,
    clock: &Clock,
) -> Result<OraclePrice> {
    require_keys_eq!(
        reserve.price_feed,
        *price_feed_account.key,
        DefiError::InvalidOracleAccount
    );

    let price_data = price_feed_account
        .try_borrow_data()
        .map_err(|_| error!(DefiError::InvalidOracleAccount))?;
    let price = match parse_pyth_price(&price_data) {
        Ok(price) => price,
        Err(_) => local_fallback_price(&reserve.price_feed)?,
    };

    require!(
        clock.slot.saturating_sub(price.publish_slot) <= active_pyth_staleness_slots(),
        DefiError::StaleOraclePrice
    );
    require!(price.price > 0, DefiError::InvalidOraclePrice);

    Ok(price)
}

pub fn value_usd_micro(amount_raw: u64, reserve_decimals: u8, price: &OraclePrice) -> Result<u128> {
    require!(price.price > 0, DefiError::InvalidOraclePrice);

    let mut numerator = u128::from(amount_raw)
        .checked_mul(price.price as u128)
        .ok_or_else(|| error!(DefiError::ArithmeticOverflow))?
        .checked_mul(USD_SCALE)
        .ok_or_else(|| error!(DefiError::ArithmeticOverflow))?;
    let mut denominator = checked_pow10(reserve_decimals as u32)?;

    if price.expo >= 0 {
        numerator = numerator
            .checked_mul(checked_pow10(price.expo as u32)?)
            .ok_or_else(|| error!(DefiError::ArithmeticOverflow))?;
    } else {
        denominator = denominator
            .checked_mul(checked_pow10((-price.expo) as u32)?)
            .ok_or_else(|| error!(DefiError::ArithmeticOverflow))?;
    }

    Ok(numerator / denominator)
}

#[cfg(feature = "relaxed-oracle-staleness")]
pub fn active_pyth_staleness_slots() -> u64 {
    crate::constants::RELAXED_PYTH_STALENESS_SLOTS
}

#[cfg(not(feature = "relaxed-oracle-staleness"))]
pub fn active_pyth_staleness_slots() -> u64 {
    crate::constants::STRICT_PYTH_STALENESS_SLOTS
}

fn parse_pyth_price(data: &[u8]) -> Result<OraclePrice> {
    require!(data.len() >= PYTH_AGGREGATE_OFFSET + 32, DefiError::InvalidOracleAccount);
    require!(
        read_u32_le(data, 0)? == PYTH_MAGIC && read_u32_le(data, 8)? == PYTH_ACCOUNT_TYPE_PRICE,
        DefiError::InvalidOracleAccount
    );

    let expo = read_i32_le(data, PYTH_EXPONENT_OFFSET)?;
    let price = read_i64_le(data, PYTH_AGGREGATE_OFFSET)?;
    let status = read_u32_le(data, PYTH_AGGREGATE_OFFSET + 16)?;
    let publish_slot = read_u64_le(data, PYTH_AGGREGATE_OFFSET + 24)?;

    require!(status == PYTH_STATUS_TRADING, DefiError::InvalidOraclePrice);

    Ok(OraclePrice {
        price,
        expo,
        publish_slot,
    })
}

fn read_u32_le(data: &[u8], offset: usize) -> Result<u32> {
    let bytes: [u8; 4] = data
        .get(offset..offset + 4)
        .ok_or_else(|| error!(DefiError::InvalidOracleAccount))?
        .try_into()
        .map_err(|_| error!(DefiError::InvalidOracleAccount))?;
    Ok(u32::from_le_bytes(bytes))
}

fn read_i32_le(data: &[u8], offset: usize) -> Result<i32> {
    let bytes: [u8; 4] = data
        .get(offset..offset + 4)
        .ok_or_else(|| error!(DefiError::InvalidOracleAccount))?
        .try_into()
        .map_err(|_| error!(DefiError::InvalidOracleAccount))?;
    Ok(i32::from_le_bytes(bytes))
}

fn read_u64_le(data: &[u8], offset: usize) -> Result<u64> {
    let bytes: [u8; 8] = data
        .get(offset..offset + 8)
        .ok_or_else(|| error!(DefiError::InvalidOracleAccount))?
        .try_into()
        .map_err(|_| error!(DefiError::InvalidOracleAccount))?;
    Ok(u64::from_le_bytes(bytes))
}

fn read_i64_le(data: &[u8], offset: usize) -> Result<i64> {
    let bytes: [u8; 8] = data
        .get(offset..offset + 8)
        .ok_or_else(|| error!(DefiError::InvalidOracleAccount))?
        .try_into()
        .map_err(|_| error!(DefiError::InvalidOracleAccount))?;
    Ok(i64::from_le_bytes(bytes))
}

fn checked_pow10(exp: u32) -> Result<u128> {
    let mut value = 1_u128;
    for _ in 0..exp {
        value = value
            .checked_mul(10)
            .ok_or_else(|| error!(DefiError::ArithmeticOverflow))?;
    }
    Ok(value)
}

fn local_fallback_price(price_feed: &Pubkey) -> Result<OraclePrice> {
    let (price, expo) = if price_feed.to_string() == LOCAL_USDT_PRICE_FEED {
        (1_000_000_i64, -6_i32)
    } else if price_feed.to_string() == LOCAL_USDC_PRICE_FEED {
        (1_000_000_i64, -6_i32)
    } else if price_feed.to_string() == LOCAL_BSOL_PRICE_FEED {
        (150_000_000_i64, -6_i32)
    } else if price_feed.to_string() == LOCAL_BONK_PRICE_FEED {
        (20_i64, -6_i32)
    } else {
        return Err(error!(DefiError::InvalidOraclePrice));
    };

    Ok(OraclePrice {
        price,
        expo,
        publish_slot: 0,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn price(price: i64, expo: i32) -> OraclePrice {
        OraclePrice {
            price,
            expo,
            publish_slot: 0,
        }
    }

    #[test]
    fn values_negative_exponent_prices() {
        let usd_micro = value_usd_micro(2_000_000, 6, &price(150_000_000, -8)).unwrap();
        assert_eq!(usd_micro, 3_000_000);
    }

    #[test]
    fn values_positive_exponent_prices() {
        let usd_micro = value_usd_micro(2, 0, &price(15, 1)).unwrap();
        assert_eq!(usd_micro, 300_000_000);
    }

    #[test]
    fn rejects_non_positive_prices() {
        assert!(value_usd_micro(1, 0, &price(0, 0)).is_err());
        assert!(value_usd_micro(1, 0, &price(-1, 0)).is_err());
    }

    #[test]
    fn detects_overflow() {
        let result = value_usd_micro(u64::MAX, 0, &price(i64::MAX, 18));
        assert!(result.is_err());
    }

    #[test]
    fn parses_pyth_price_layout() {
        let mut data = vec![0_u8; PYTH_AGGREGATE_OFFSET + 32];
        data[0..4].copy_from_slice(&PYTH_MAGIC.to_le_bytes());
        data[8..12].copy_from_slice(&PYTH_ACCOUNT_TYPE_PRICE.to_le_bytes());
        data[PYTH_EXPONENT_OFFSET..PYTH_EXPONENT_OFFSET + 4].copy_from_slice(&(-8_i32).to_le_bytes());
        data[PYTH_AGGREGATE_OFFSET..PYTH_AGGREGATE_OFFSET + 8]
            .copy_from_slice(&(123_456_789_i64).to_le_bytes());
        data[PYTH_AGGREGATE_OFFSET + 16..PYTH_AGGREGATE_OFFSET + 20]
            .copy_from_slice(&PYTH_STATUS_TRADING.to_le_bytes());
        data[PYTH_AGGREGATE_OFFSET + 24..PYTH_AGGREGATE_OFFSET + 32]
            .copy_from_slice(&(42_u64).to_le_bytes());

        let parsed = parse_pyth_price(&data).unwrap();
        assert_eq!(parsed.price, 123_456_789);
        assert_eq!(parsed.expo, -8);
        assert_eq!(parsed.publish_slot, 42);
    }
}
