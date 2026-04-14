use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, TokenAccount, Token};
use crate::state::Reserve;

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    pub liquidity_mint: Account<'info, Mint>,

    #[account(
        init,
        payer = authority,
        space = Reserve::INIT_SPACE,
        seeds = [b"reserve", liquidity_mint.key().as_ref()],
        bump
    )]
    pub reserve: Account<'info, Reserve>,

    #[account(
        init,
        payer = authority,
        token::mint = liquidity_mint,
        token::authority = reserve,
    )]
    pub vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn initialize_handler(ctx: Context<Initialize>, price_feed: Pubkey) -> Result<()> {
    let reserve = &mut ctx.accounts.reserve;
    reserve.authority = ctx.accounts.authority.key();
    reserve.liquidity_mint = ctx.accounts.liquidity_mint.key();
    reserve.vault = ctx.accounts.vault.key();
    reserve.price_feed = price_feed;
    reserve.total_deposits = 0;
    reserve.total_borrows = 0;
    reserve.decimals = ctx.accounts.liquidity_mint.decimals;
    reserve.bump = ctx.bumps.reserve;

    Ok(())
}
