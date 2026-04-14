use anchor_lang::prelude::*;

#[account]
pub struct Reserve {
    pub authority: Pubkey,
    pub liquidity_mint: Pubkey,
    pub vault: Pubkey,
    pub price_feed: Pubkey,
    pub total_deposits: u64,
    pub total_borrows: u64,
    pub decimals: u8,
    pub bump: u8,
}

impl Reserve {
    // 8 discriminator + 4 pubkeys + 2 u64 + 2 u8
    pub const INIT_SPACE: usize = 8 + 32 + 32 + 32 + 32 + 8 + 8 + 1 + 1;
}
