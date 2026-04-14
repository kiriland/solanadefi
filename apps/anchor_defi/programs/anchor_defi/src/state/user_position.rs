use anchor_lang::prelude::*;

#[account]
pub struct UserPosition {
    pub owner: Pubkey,
    pub reserve: Pubkey,
    pub deposited_amount: u64,
    pub borrowed_amount: u64,
    pub bump: u8,
}

impl UserPosition {
    pub const INIT_SPACE: usize = 8 + 32 + 32 + 8 + 8 + 1;

    pub fn has_nonzero_balance(&self) -> bool {
        self.deposited_amount > 0 || self.borrowed_amount > 0
    }
}
