pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;
pub mod valuation;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("4ac38Ty8FdWQC9DPx6abgSiQgUGNxgQ8dDdhGpk49vc6");

#[program]
pub mod anchor_defi {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>, price_feed: Pubkey) -> Result<()> {
        initialize::initialize_handler(ctx, price_feed)
    }

    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        deposit::deposit_handler(ctx, amount)
    }

    pub fn borrow(ctx: Context<Borrow>, amount: u64) -> Result<()> {
        borrow::borrow_handler(ctx, amount)
    }
}
