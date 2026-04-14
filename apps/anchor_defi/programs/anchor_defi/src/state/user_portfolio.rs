use anchor_lang::prelude::*;

use crate::constants::MAX_ACTIVE_RESERVES;
use crate::error::DefiError;

#[account]
pub struct UserPortfolio {
    pub owner: Pubkey,
    pub active_reserves: [Pubkey; MAX_ACTIVE_RESERVES],
    pub active_count: u8,
    pub bump: u8,
}

impl UserPortfolio {
    pub const INIT_SPACE: usize = 8 + 32 + (32 * MAX_ACTIVE_RESERVES) + 1 + 1;

    pub fn initialize(&mut self, owner: Pubkey, bump: u8) {
        self.owner = owner;
        self.active_reserves = [Pubkey::default(); MAX_ACTIVE_RESERVES];
        self.active_count = 0;
        self.bump = bump;
    }

    pub fn active_reserves(&self) -> &[Pubkey] {
        &self.active_reserves[..self.active_count as usize]
    }

    pub fn contains_reserve(&self, reserve: &Pubkey) -> bool {
        self.active_reserves().iter().any(|key| key == reserve)
    }

    pub fn add_reserve(&mut self, reserve: Pubkey) -> Result<()> {
        if self.contains_reserve(&reserve) {
            return Ok(());
        }

        require!(
            (self.active_count as usize) < MAX_ACTIVE_RESERVES,
            DefiError::TooManyActiveReserves
        );

        self.active_reserves[self.active_count as usize] = reserve;
        self.active_count += 1;

        Ok(())
    }
}
