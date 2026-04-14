import * as anchor from '@coral-xyz/anchor';
import { Program } from '@coral-xyz/anchor';
import type { AnchorDefi } from '@my-app/anchor-client';
import type { LendingMarket } from '@my-app/api/routers/lending';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { ArrowUpRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import type { PortfolioState } from '../../hooks/useDefiPortfolio';
import { getDeFiConfig, getSupportedAssets, MAX_LTV_RATIO } from '../../utils/defi-config';

interface BorrowProps {
    program: Program<AnchorDefi> | null;
    portfolio: PortfolioState;
    markets: LendingMarket[];
}

const config = getDeFiConfig();
const DEBT_ASSETS = getSupportedAssets().filter((symbol) => symbol === 'USDT' || symbol === 'USDC');
type DebtAssetSymbol = (typeof DEBT_ASSETS)[number];

function formatUsd(value: number) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: value >= 100 ? 0 : 2,
    }).format(value);
}

export function Borrow({ program, portfolio, markets }: BorrowProps) {
    const { connection } = useConnection();
    const wallet = useWallet();
    const [amount, setAmount] = useState('');
    const [asset, setAsset] = useState<DebtAssetSymbol>(DEBT_ASSETS[0]!);
    const [isLoading, setIsLoading] = useState(false);

    const parsedAmount = Number(amount);
    const assetPosition = portfolio.positions.find((position) => position.symbol === asset);
    const market = markets.find((entry) => entry.symbol === asset);
    const borrowAssetPrice = market?.priceUsd ?? assetPosition?.priceUsd ?? null;
    const borrowValueUsd =
        Number.isFinite(parsedAmount) && parsedAmount > 0 && borrowAssetPrice !== null
            ? parsedAmount * borrowAssetPrice
            : 0;
    const projectedBorrowUsd = portfolio.totalBorrowedUsd + borrowValueUsd;
    const projectedLtv =
        portfolio.totalCollateralUsd > 0 ? projectedBorrowUsd / portfolio.totalCollateralUsd : null;
    const exceedsClientLtv = borrowValueUsd > portfolio.availableBorrowUsd + 1e-9;
    const hasValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
    const remainingAccounts = portfolio.positions
        .filter(
            (position) =>
                position.symbol !== asset && (position.depositedTokens > 0 || position.borrowedTokens > 0)
        )
        .flatMap((position) => ([
            {
                pubkey: new PublicKey(position.reserveAddress),
                isSigner: false,
                isWritable: false,
            },
            {
                pubkey: new PublicKey(position.positionPda),
                isSigner: false,
                isWritable: false,
            },
            {
                pubkey: new PublicKey(position.priceFeedAccount),
                isSigner: false,
                isWritable: false,
            },
        ]));

    const disabledReason = useMemo(() => {
        if (!wallet.connected) return 'Connect your wallet to borrow.';
        if (!hasValidAmount) return 'Enter a borrow amount.';
        if (portfolio.totalCollateralUsd <= 0) return 'Deposit collateral before borrowing.';
        if (borrowAssetPrice === null) return `Missing a live Pyth price for ${asset}.`;
        if (portfolio.missingPriceSymbols.length > 0) {
            return `Portfolio pricing is incomplete while ${portfolio.missingPriceSymbols.join(', ')} is missing a Pyth price.`;
        }
        if (exceedsClientLtv) return 'This borrow would exceed the 50% LTV limit.';
        return null;
    }, [
        asset,
        borrowAssetPrice,
        exceedsClientLtv,
        hasValidAmount,
        portfolio.missingPriceSymbols,
        portfolio.totalCollateralUsd,
        wallet.connected,
    ]);

    const handleBorrow = async () => {
        if (!program || !wallet.publicKey || !asset) return;
        if (disabledReason) {
            toast.error(disabledReason);
            return;
        }

        setIsLoading(true);
        try {
            const assetConfig = config[asset];
            const amountBN = new anchor.BN(parsedAmount * 10 ** assetConfig.decimals);
            const mint = new PublicKey(assetConfig.mint);
            const reserve = new PublicKey(assetConfig.reserve);

            const reserveData = await program.account.reserve.fetch(reserve);
            const reserveVault = reserveData.vault;
            const userTokenAccount = anchor.utils.token.associatedAddress({
                mint,
                owner: wallet.publicKey,
            });

            const signature = await program.methods
                .borrow(amountBN)
                .accounts({
                    owner: wallet.publicKey,
                    borrowReserve: reserve,
                    userTokenAccount,
                    reserveVault,
                    borrowPriceFeed: new PublicKey(assetConfig.priceFeedAccount),
                })
                .remainingAccounts(remainingAccounts)
                .rpc();

            const latestBlockhash = await connection.getLatestBlockhash('confirmed');
            await connection.confirmTransaction(
                {
                    signature,
                    blockhash: latestBlockhash.blockhash,
                    lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
                },
                'confirmed'
            );

            portfolio.refresh();
            setAmount('');
            toast.success(`Borrowed ${parsedAmount} ${asset}.`);
        } catch (error) {
            console.error(error);
            toast.error('Borrow failed. Check the console for the transaction simulation details.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <section className="rounded-[16px] border border-white/5 bg-[#161a21] p-8">
            <div className="flex items-start justify-between gap-4">
                <div>
                    <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-[#a9abb3]">
                        Borrow Preview
                    </p>
                    <h2 className="mt-2 font-['Manrope'] text-[32px] font-bold text-[#ecedf6]">
                        Draw liquidity responsibly
                    </h2>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#1c2028] text-[#95aaff]">
                    <ArrowUpRight className="h-5 w-5" />
                </div>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-[1fr_1fr_auto]">
                <div>
                    <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#a9abb3]">
                        Debt asset
                    </label>
                    <select
                        className="w-full rounded-[8px] border border-white/10 bg-[#10131a] px-4 py-3 text-[#ecedf6] outline-none"
                        value={asset}
                        onChange={(event) => setAsset(event.target.value as DebtAssetSymbol)}
                    >
                        {DEBT_ASSETS.map((symbol) => (
                            <option key={symbol} value={symbol} className="bg-[#10131a] text-[#ecedf6]">
                                {symbol}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#a9abb3]">
                        Amount
                    </label>
                    <input
                        type="number"
                        placeholder="0.00"
                        className="w-full rounded-[8px] border border-white/10 bg-[#10131a] px-4 py-3 text-[#ecedf6] outline-none placeholder:text-[#73757d]"
                        value={amount}
                        onChange={(event) => setAmount(event.target.value)}
                    />
                </div>

                <div className="md:self-end">
                    <button
                        className="w-full rounded-[4px] border border-[#95aaff]/20 px-5 py-3 text-sm font-semibold text-[#95aaff] transition hover:bg-[#95aaff] hover:text-[#001a63] disabled:cursor-not-allowed disabled:opacity-50"
                        onClick={handleBorrow}
                        disabled={Boolean(disabledReason) || isLoading}
                    >
                        {isLoading ? 'Borrowing...' : `Borrow ${asset}`}
                    </button>
                </div>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-4">
                <article className="rounded-[8px] bg-[#10131a] p-5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                        Available Power
                    </p>
                    <p className="mt-3 font-['Manrope'] text-2xl font-bold text-[#ecedf6]">
                        {formatUsd(portfolio.availableBorrowUsd)}
                    </p>
                </article>

                <article className="rounded-[8px] bg-[#10131a] p-5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                        Asset Price
                    </p>
                    <p className="mt-3 font-['Manrope'] text-2xl font-bold text-[#ecedf6]">
                        {borrowAssetPrice === null ? '--' : formatUsd(borrowAssetPrice)}
                    </p>
                </article>

                <article className="rounded-[8px] bg-[#10131a] p-5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                        Borrow Value
                    </p>
                    <p className="mt-3 font-['Manrope'] text-2xl font-bold text-[#ecedf6]">
                        {formatUsd(borrowValueUsd)}
                    </p>
                </article>

                <article className="rounded-[8px] bg-[#10131a] p-5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                        Projected LTV
                    </p>
                    <p className="mt-3 font-['Manrope'] text-2xl font-bold text-[#ecedf6]">
                        {projectedLtv === null ? '--' : `${(projectedLtv * 100).toFixed(1)}%`}
                    </p>
                </article>
            </div>

            <p className="mt-5 text-sm text-[#a9abb3]">
                Frontend guard enforces a {Math.round(MAX_LTV_RATIO * 100)}% max LTV before your
                transaction is submitted.
            </p>

            {disabledReason ? (
                <p className="mt-3 text-sm text-[#ffb2b9]">{disabledReason}</p>
            ) : null}
        </section>
    );
}
