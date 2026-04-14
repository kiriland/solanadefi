import * as anchor from '@coral-xyz/anchor';
import { Program } from '@coral-xyz/anchor';
import type { AnchorDefi } from '@my-app/anchor-client';
import type { LendingMarket } from '@my-app/api/routers/lending';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import type { PortfolioState } from '../../hooks/useDefiPortfolio';
import { getDeFiConfig, getSupportedAssets, MAX_LTV_RATIO } from '../../utils/defi-config';

interface DepositProps {
    program: Program<AnchorDefi> | null;
    portfolio: PortfolioState;
    markets: LendingMarket[];
}

const config = getDeFiConfig();
const ASSETS = getSupportedAssets();
type AssetSymbol = (typeof ASSETS)[number];

function formatUsd(value: number) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: value >= 100 ? 0 : 2,
    }).format(value);
}

function formatToken(value: number, symbol: string) {
    return `${new Intl.NumberFormat('en-US', {
        maximumFractionDigits: value >= 100 ? 2 : 4,
    }).format(value)} ${symbol}`;
}

function formatHealth(value: number | null) {
    if (value === null) return '--';
    if (!Number.isFinite(value)) return '∞';
    return value.toFixed(2);
}

export function Deposit({ program, portfolio, markets }: DepositProps) {
    const { connection } = useConnection();
    const wallet = useWallet();
    const [amount, setAmount] = useState('');
    const [asset, setAsset] = useState<AssetSymbol>(ASSETS[0]!);
    const [walletBalance, setWalletBalance] = useState<number | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        let cancelled = false;

        async function fetchWalletBalance() {
            if (!wallet.publicKey) {
                setWalletBalance(null);
                return;
            }

            try {
                const assetConfig = config[asset];
                const ata = anchor.utils.token.associatedAddress({
                    mint: new PublicKey(assetConfig.mint),
                    owner: wallet.publicKey,
                });
                const response = await connection.getTokenAccountBalance(ata, 'confirmed');
                if (!cancelled) {
                    setWalletBalance(response.value.uiAmount ?? 0);
                }
            } catch {
                if (!cancelled) {
                    setWalletBalance(0);
                }
            }
        }

        fetchWalletBalance();
        return () => {
            cancelled = true;
        };
    }, [asset, connection, wallet.publicKey]);

    const parsedAmount = Number(amount.replace(/,/g, ''));
    const hasValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
    const assetPosition = portfolio.positions.find((position) => position.symbol === asset);
    const market = markets.find((entry) => entry.symbol === asset);
    const assetPrice = market?.priceUsd ?? assetPosition?.priceUsd ?? null;
    const depositValueUsd =
        Number.isFinite(parsedAmount) && parsedAmount > 0 && assetPrice !== null ? parsedAmount * assetPrice : 0;
    const currentHealth = portfolio.healthFactor;
    const projectedCollateralUsd = portfolio.totalCollateralUsd + depositValueUsd;
    const projectedHealth =
        portfolio.totalBorrowedUsd > 0
            ? (projectedCollateralUsd * MAX_LTV_RATIO) / portfolio.totalBorrowedUsd
            : projectedCollateralUsd > 0
                ? Number.POSITIVE_INFINITY
                : null;

    const disabledReason = useMemo(() => {
        if (!wallet.connected) return 'Connect your wallet to deposit.';
        if (!hasValidAmount) return 'Enter a deposit amount.';
        if (walletBalance !== null && parsedAmount > walletBalance + 1e-9) return 'Amount exceeds wallet balance.';
        return null;
    }, [hasValidAmount, parsedAmount, wallet.connected, walletBalance]);

    const selectPercentage = (ratio: number) => {
        if (walletBalance === null) return;
        const nextValue = walletBalance * ratio;
        setAmount(
            nextValue.toLocaleString('en-US', {
                minimumFractionDigits: 0,
                maximumFractionDigits: 4,
            })
        );
    };

    const handleDeposit = async () => {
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
                .deposit(amountBN)
                .accounts({
                    owner: wallet.publicKey,
                    reserve,
                    userTokenAccount,
                    reserveVault,
                })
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
            toast.success(`Deposited ${parsedAmount} ${asset}.`);
        } catch (error) {
            console.error(error);
            toast.error('Deposit failed. Check the console for the transaction simulation details.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <section className="overflow-hidden rounded-[8px] border-l border-white/10 bg-[#10131a] shadow-[0_0_80px_0_rgba(0,0,0,0.5)]">
            <div className="flex items-start justify-between gap-4 p-8">
                <div>
                    <h2 className="font-['Manrope'] text-[32px] font-extrabold tracking-[-0.02em] text-[#ecedf6]">
                        Deposit {asset}
                    </h2>
                    <p className="mt-1 text-sm text-[#a9abb3]">
                        Supplying as collateral for borrowing
                    </p>
                </div>

                <button
                    type="button"
                    className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#1c2028] text-[#ecedf6]/70"
                    aria-label="Close deposit panel"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>

            <div className="space-y-8 px-8 pb-8">
                <div className="rounded-[8px] border border-white/10 bg-black p-6">
                    <div className="flex items-center justify-between gap-4">
                        <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                            Amount
                        </p>
                        <p className="text-[12px] text-[#a9abb3]">
                            Balance:{' '}
                            <span className="text-[#ecedf6]">
                                {walletBalance === null ? '--' : formatToken(walletBalance, asset)}
                            </span>
                        </p>
                    </div>

                    <div className="mt-4 flex items-center gap-4">
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="0.00"
                            className="min-w-0 flex-1 bg-transparent font-['Manrope'] text-5xl font-extrabold tracking-[-0.03em] text-[#ecedf6] outline-none placeholder:text-[#45484f]"
                            value={amount}
                            onChange={(event) => setAmount(event.target.value)}
                        />

                        <div className="rounded-[4px] bg-[#161a21] px-3 py-2">
                            <select
                                className="bg-transparent text-sm font-semibold text-[#ecedf6] outline-none"
                                value={asset}
                                onChange={(event) => setAsset(event.target.value as AssetSymbol)}
                            >
                                {ASSETS.map((symbol) => (
                                    <option key={symbol} value={symbol} className="bg-[#161a21] text-[#ecedf6]">
                                        {symbol}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="mt-4 grid grid-cols-4 gap-2">
                        {[
                            { label: '25%', ratio: 0.25 },
                            { label: '50%', ratio: 0.5 },
                            { label: '75%', ratio: 0.75 },
                            { label: 'MAX', ratio: 1 },
                        ].map((preset) => (
                            <button
                                key={preset.label}
                                type="button"
                                className="rounded-[2px] bg-[#161a21] py-1.5 text-[10px] font-semibold uppercase tracking-[-0.05em] text-[#ecedf6]"
                                onClick={() => selectPercentage(preset.ratio)}
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="space-y-4">
                    <div className="flex items-center justify-between px-2">
                        <span className="text-sm text-[#a9abb3]">Supply APY</span>
                        <div className="flex items-center gap-2">
                            <span className="font-['Manrope'] text-[28px] font-bold text-[#5cfd80]">
                                {market ? `${(market.supplyApy * 100).toFixed(2)}%` : '--'}
                            </span>
                            {market?.isBoosted ? (
                                <span className="rounded-[2px] bg-[rgba(228,255,225,0.1)] px-2 py-0.5 text-[10px] font-semibold text-[#5cfd80]">
                                    +1.2% Boost
                                </span>
                            ) : null}
                        </div>
                    </div>

                    <div className="h-px bg-[#45484f]/10" />

                    <div className="flex items-center justify-between px-2">
                        <span className="text-sm text-[#a9abb3]">Collateral Factor</span>
                        <span className="text-base font-medium text-[#ecedf6]">
                            {(MAX_LTV_RATIO * 100).toFixed(1)}%
                        </span>
                    </div>
                </div>

                <div className="rounded-[8px] bg-[#161a21] p-6">
                    <div className="flex items-end justify-between gap-4">
                        <div>
                            <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                                Account Health
                            </p>
                            <div className="mt-1 flex items-end gap-2">
                                <span className="font-['Manrope'] text-[32px] font-extrabold text-[#ecedf6]">
                                    {formatHealth(currentHealth)}
                                </span>
                                <span className="pb-1 text-[12px] text-[#a9abb3]">
                                    → {formatHealth(projectedHealth)}
                                </span>
                            </div>
                        </div>
                        <span className="rounded-[2px] bg-[rgba(92,253,128,0.1)] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5cfd80]">
                            Safe
                        </span>
                    </div>

                    <div className="mt-5">
                        <div className="h-1.5 rounded-full bg-[#22262f]">
                            <div
                                className="h-1.5 rounded-full bg-gradient-to-r from-[#d73357] via-[#95aaff] to-[#5cfd80]"
                                style={{
                                    width: `${
                                        Math.max(
                                            15,
                                            Math.min(
                                                100,
                                                ((Number.isFinite(projectedHealth ?? NaN) ? (projectedHealth ?? 0) : 3) / 3) * 100
                                            )
                                        )
                                    }%`,
                                }}
                            />
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[10px] font-semibold uppercase text-[#a9abb3]">
                            <span>Liquidation</span>
                            <span>Current</span>
                        </div>
                    </div>

                    <p className="mt-5 text-[11px] italic leading-[1.625] text-[#a9abb3]">
                        Depositing more collateral increases your liquidation threshold, making your
                        position more resilient to market volatility.
                    </p>
                </div>
            </div>

            <div className="border-t border-white/10 bg-[#10131a] px-8 pb-8 pt-8">
                <div className="flex items-center justify-between text-sm">
                    <span className="text-[#a9abb3]">Estimated Gas Fee</span>
                    <span className="text-[#ecedf6]">$4.82</span>
                </div>

                <div className="mt-4 rounded-[2px] bg-gradient-to-br from-[#95aaff] to-[#3766ff] shadow-[0_10px_15px_-3px_rgba(149,170,255,0.2),0_4px_6px_-4px_rgba(149,170,255,0.2)]">
                    <button
                        className="w-full px-4 py-4 text-center font-['Manrope'] text-base font-extrabold uppercase tracking-[0.1em] text-[#00247e] disabled:cursor-not-allowed disabled:opacity-50"
                        onClick={handleDeposit}
                        disabled={Boolean(disabledReason) || isLoading}
                    >
                        {isLoading ? 'Submitting Deposit' : 'Confirm Deposit'}
                    </button>
                </div>

                <div className="mt-4 space-y-1 text-[12px] text-[#a9abb3]">
                    <div className="flex items-center justify-between">
                        <span>Deposit Value</span>
                        <span className="text-[#ecedf6]">{formatUsd(depositValueUsd)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                        <span>Existing Collateral</span>
                        <span className="text-[#ecedf6]">{formatUsd(assetPosition?.collateralUsd ?? 0)}</span>
                    </div>
                    {assetPrice !== null ? (
                        <div className="flex items-center justify-between">
                            <span>Live Price</span>
                            <span className="text-[#ecedf6]">{formatUsd(assetPrice)}</span>
                        </div>
                    ) : null}
                </div>

                <p className="mt-4 text-center text-[10px] text-[#a9abb3]">
                    By confirming, you agree to Sovereign&apos;s Terms of Service and Risk Disclosure.
                </p>

                {disabledReason ? (
                    <p className="mt-3 text-sm text-[#ffb2b9]">{disabledReason}</p>
                ) : null}
            </div>
        </section>
    );
}
