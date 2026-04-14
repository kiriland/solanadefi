use anchor_lang::prelude::*;

#[error_code]
pub enum DefiError {
    #[msg("Borrow amount exceeds LTV limit.")]
    ExceedsLtv,
    #[msg("Invalid oracle account.")]
    InvalidOracleAccount,
    #[msg("Stale oracle price.")]
    StaleOraclePrice,
    #[msg("Invalid oracle price.")]
    InvalidOraclePrice,
    #[msg("Invalid remaining accounts.")]
    InvalidRemainingAccounts,
    #[msg("Duplicate reserve provided in borrow accounts.")]
    DuplicateReserveInBorrow,
    #[msg("Missing reserve needed to value the portfolio.")]
    MissingReserveForPortfolio,
    #[msg("Too many active reserves in the portfolio.")]
    TooManyActiveReserves,
    #[msg("Arithmetic overflow.")]
    ArithmeticOverflow,
}
