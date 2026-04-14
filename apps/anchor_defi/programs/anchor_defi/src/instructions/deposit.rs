use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::state::{Reserve, UserPortfolio, UserPosition};

#[derive(Accounts)]
pub struct Deposit<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(mut)]
    pub reserve: Account<'info, Reserve>,

    #[account(
        init_if_needed,
        payer = owner,
        space = UserPortfolio::INIT_SPACE,
        seeds = [b"portfolio", owner.key().as_ref()],
        bump
    )]
    pub user_portfolio: Account<'info, UserPortfolio>,

    #[account(
        init_if_needed,
        payer = owner,
        space = UserPosition::INIT_SPACE,
        seeds = [b"position", reserve.key().as_ref(), owner.key().as_ref()],
        bump
    )]
    pub user_position: Account<'info, UserPosition>,

    #[account(mut)]
    pub user_token_account: Account<'info, TokenAccount>,

    #[account(mut, address = reserve.vault)]
    pub reserve_vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn deposit_handler(ctx: Context<Deposit>, amount: u64) -> Result<()> {
    let reserve_key = ctx.accounts.reserve.key();
    let owner_key = ctx.accounts.owner.key();
    let portfolio = &mut ctx.accounts.user_portfolio;
    let position = &mut ctx.accounts.user_position;
    let reserve = &mut ctx.accounts.reserve;

    if portfolio.owner == Pubkey::default() {
        portfolio.initialize(owner_key, ctx.bumps.user_portfolio);
    } else {
        require_keys_eq!(portfolio.owner, owner_key, crate::error::DefiError::InvalidRemainingAccounts);
    }

    if position.owner == Pubkey::default() {
        position.owner = owner_key;
        position.reserve = reserve_key;
        position.deposited_amount = 0;
        position.borrowed_amount = 0;
        position.bump = ctx.bumps.user_position;
    } else {
        require_keys_eq!(position.owner, owner_key, crate::error::DefiError::InvalidRemainingAccounts);
        require_keys_eq!(position.reserve, reserve_key, crate::error::DefiError::InvalidRemainingAccounts);
    }

    let transfer_ctx = CpiContext::new(
        ctx.accounts.token_program.key(),
        Transfer {
            from: ctx.accounts.user_token_account.to_account_info(),
            to: ctx.accounts.reserve_vault.to_account_info(),
            authority: ctx.accounts.owner.to_account_info(),
        },
    );
    token::transfer(transfer_ctx, amount)?;

    position.deposited_amount += amount;
    reserve.total_deposits += amount;
    portfolio.add_reserve(reserve_key)?;

    Ok(())
}
