use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::constants::MAX_LTV_BPS;
use crate::error::DefiError;
use crate::state::{Reserve, UserPortfolio, UserPosition};
use crate::valuation::{load_valid_price, value_usd_micro};

#[derive(Accounts)]
pub struct Borrow<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(mut)]
    pub borrow_reserve: Account<'info, Reserve>,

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
        seeds = [b"position", borrow_reserve.key().as_ref(), owner.key().as_ref()],
        bump
    )]
    pub borrow_position: Account<'info, UserPosition>,

    #[account(mut)]
    pub user_token_account: Account<'info, TokenAccount>,

    #[account(mut, address = borrow_reserve.vault)]
    pub reserve_vault: Account<'info, TokenAccount>,

    /// CHECK: validated against `borrow_reserve.price_feed` and parsed as a Pyth price account.
    pub borrow_price_feed: UncheckedAccount<'info>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn borrow_handler(ctx: Context<Borrow>, amount: u64) -> Result<()> {
    let owner_key = ctx.accounts.owner.key();
    let borrow_reserve_key = ctx.accounts.borrow_reserve.key();
    let portfolio = &mut ctx.accounts.user_portfolio;
    let borrow_position = &mut ctx.accounts.borrow_position;
    let borrow_reserve = &mut ctx.accounts.borrow_reserve;

    if portfolio.owner == Pubkey::default() {
        portfolio.initialize(owner_key, ctx.bumps.user_portfolio);
    } else {
        require_keys_eq!(portfolio.owner, owner_key, DefiError::InvalidRemainingAccounts);
    }

    if borrow_position.owner == Pubkey::default() {
        borrow_position.owner = owner_key;
        borrow_position.reserve = borrow_reserve_key;
        borrow_position.deposited_amount = 0;
        borrow_position.borrowed_amount = 0;
        borrow_position.bump = ctx.bumps.borrow_position;
    } else {
        require_keys_eq!(borrow_position.owner, owner_key, DefiError::InvalidRemainingAccounts);
        require_keys_eq!(
            borrow_position.reserve,
            borrow_reserve_key,
            DefiError::InvalidRemainingAccounts
        );
    }

    let clock = Clock::get()?;
    let borrow_price = load_valid_price(
        borrow_reserve,
        &ctx.accounts.borrow_price_feed.to_account_info(),
        &clock,
    )?;

    let mut total_collateral_usd = value_usd_micro(
        borrow_position.deposited_amount,
        borrow_reserve.decimals,
        &borrow_price,
    )?;
    let mut total_borrowed_usd = value_usd_micro(
        borrow_position.borrowed_amount,
        borrow_reserve.decimals,
        &borrow_price,
    )?;

    let mut seen_reserves = Vec::with_capacity(portfolio.active_count as usize + 1);
    if portfolio.contains_reserve(&borrow_reserve_key) {
        seen_reserves.push(borrow_reserve_key);
    }

    let remaining_accounts = ctx.remaining_accounts;
    require!(
        remaining_accounts.len() % 3 == 0,
        DefiError::InvalidRemainingAccounts
    );

    for accounts in remaining_accounts.chunks(3) {
        let reserve_info = &accounts[0];
        let position_info = &accounts[1];
        let price_feed_info = &accounts[2];
        let reserve_key = *reserve_info.key;

        require!(
            reserve_key != borrow_reserve_key,
            DefiError::DuplicateReserveInBorrow
        );
        require!(
            !seen_reserves.iter().any(|key| key == &reserve_key),
            DefiError::DuplicateReserveInBorrow
        );
        require!(
            portfolio.contains_reserve(&reserve_key),
            DefiError::InvalidRemainingAccounts
        );

        let reserve = Account::<Reserve>::try_from(reserve_info)
            .map_err(|_| error!(DefiError::InvalidRemainingAccounts))?;
        let expected_position_key = Pubkey::find_program_address(
            &[b"position", reserve_key.as_ref(), owner_key.as_ref()],
            ctx.program_id,
        )
        .0;

        require_keys_eq!(
            expected_position_key,
            *position_info.key,
            DefiError::InvalidRemainingAccounts
        );

        let position = Account::<UserPosition>::try_from(position_info)
            .map_err(|_| error!(DefiError::InvalidRemainingAccounts))?;
        require_keys_eq!(position.owner, owner_key, DefiError::InvalidRemainingAccounts);
        require_keys_eq!(position.reserve, reserve_key, DefiError::InvalidRemainingAccounts);
        let price = load_valid_price(&reserve, price_feed_info, &clock)?;

        total_collateral_usd = total_collateral_usd
            .checked_add(value_usd_micro(position.deposited_amount, reserve.decimals, &price)?)
            .ok_or_else(|| error!(DefiError::ArithmeticOverflow))?;
        total_borrowed_usd = total_borrowed_usd
            .checked_add(value_usd_micro(position.borrowed_amount, reserve.decimals, &price)?)
            .ok_or_else(|| error!(DefiError::ArithmeticOverflow))?;

        seen_reserves.push(reserve_key);
    }

    for active_reserve in portfolio.active_reserves() {
        require!(
            seen_reserves.iter().any(|reserve| reserve == active_reserve),
            DefiError::MissingReserveForPortfolio
        );
    }

    let requested_debt_usd = value_usd_micro(amount, borrow_reserve.decimals, &borrow_price)?;
    let new_total_debt_usd = total_borrowed_usd
        .checked_add(requested_debt_usd)
        .ok_or_else(|| error!(DefiError::ArithmeticOverflow))?;
    let max_debt_usd = total_collateral_usd
        .checked_mul(MAX_LTV_BPS as u128)
        .ok_or_else(|| error!(DefiError::ArithmeticOverflow))?
        / 10_000;

    require!(new_total_debt_usd <= max_debt_usd, DefiError::ExceedsLtv);

    let liquidity_mint = borrow_reserve.liquidity_mint;
    let signer_seeds: &[&[u8]] = &[
        b"reserve",
        liquidity_mint.as_ref(),
        &[borrow_reserve.bump],
    ];
    let signer = &[signer_seeds];
    let transfer_ctx = CpiContext::new_with_signer(
        ctx.accounts.token_program.key(),
        Transfer {
            from: ctx.accounts.reserve_vault.to_account_info(),
            to: ctx.accounts.user_token_account.to_account_info(),
            authority: borrow_reserve.to_account_info(),
        },
        signer,
    );
    token::transfer(transfer_ctx, amount)?;

    borrow_position.borrowed_amount += amount;
    borrow_reserve.total_borrows += amount;
    portfolio.add_reserve(borrow_reserve_key)?;

    Ok(())
}
