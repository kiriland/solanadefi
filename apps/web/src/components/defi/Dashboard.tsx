import type { LendingMarketSnapshot } from '@my-app/api/routers/lending';
import { RefreshCcw, TriangleAlert } from 'lucide-react';

import type { PortfolioState } from '../../hooks/useDefiPortfolio';

interface DashboardProps {
    portfolio: PortfolioState;
    snapshot?: LendingMarketSnapshot;
    isSnapshotLoading: boolean;
}

function formatUsd(value: number) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: value >= 100 ? 0 : 2,
    }).format(value);
}

function formatCompactUsd(value: number) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        notation: 'compact',
        maximumFractionDigits: 1,
    }).format(value);
}

function loadingValue(isLoading: boolean, value: string) {
    return isLoading ? '--' : value;
}

function formatHealth(healthFactor: number | null, isLoading: boolean) {
    if (isLoading || healthFactor === null) return '--';
    if (!Number.isFinite(healthFactor)) return '∞';
    return healthFactor.toFixed(2);
}

function healthTone(healthFactor: number | null) {
    if (healthFactor === null) return 'text-[#a9abb3]';
    if (!Number.isFinite(healthFactor) || healthFactor >= 2) return 'text-[#5cfd80]';
    if (healthFactor >= 1.2) return 'text-[#95aaff]';
    return 'text-[#ff6e84]';
}

export function Dashboard({ portfolio, snapshot, isSnapshotLoading }: DashboardProps) {
    const protocol = snapshot?.protocol;
    const activePositions = portfolio.positions.filter(
        (position) => position.depositedTokens > 0 || position.borrowedTokens > 0
    );

    return (
        <div className="space-y-8">
            <section className="space-y-4">
                <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                    <div>
                        <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-[#a9abb3]">
                            User Portfolio
                        </p>
                        <h1 className="mt-2 font-['Manrope'] text-5xl font-extrabold tracking-[-0.03em] text-[#ecedf6]">
                            Your Capital Stack
                        </h1>
                        <p className="mt-4 max-w-[640px] text-base leading-[1.75] text-[#a9abb3]">
                            Monitor collateral, borrowing power, and reserve quality in one view while
                            you stage the next deposit from the panel on the right.
                        </p>
                    </div>

                    <div className="rounded-[8px] border border-white/5 bg-[#161a21] px-5 py-4">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                            Last Updated
                        </p>
                        <p className="mt-2 font-['Manrope'] text-2xl font-bold text-[#ecedf6]">
                            {snapshot ? new Date(snapshot.updatedAt).toLocaleTimeString() : '--'}
                        </p>
                        <p className="mt-1 text-sm text-[#a9abb3]">Live tRPC market snapshot</p>
                    </div>
                </div>

                <div className="grid gap-4 md:grid-cols-4">
                    <article className="rounded-[8px] border border-white/5 bg-[#161a21] p-6">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                            Collateral
                        </p>
                        <p className="mt-4 font-['Manrope'] text-3xl font-extrabold text-[#ecedf6]">
                            {loadingValue(portfolio.isLoading, formatUsd(portfolio.totalCollateralUsd))}
                        </p>
                        <p className="mt-2 text-sm text-[#a9abb3]">Assets supplied as borrow backing</p>
                    </article>

                    <article className="rounded-[8px] border border-white/5 bg-[#161a21] p-6">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                            Borrowed
                        </p>
                        <p className="mt-4 font-['Manrope'] text-3xl font-extrabold text-[#ecedf6]">
                            {loadingValue(portfolio.isLoading, formatUsd(portfolio.totalBorrowedUsd))}
                        </p>
                        <p className="mt-2 text-sm text-[#a9abb3]">Debt currently outstanding</p>
                    </article>

                    <article className="rounded-[8px] border border-white/5 bg-[#161a21] p-6">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                            Borrow Power
                        </p>
                        <p className="mt-4 font-['Manrope'] text-3xl font-extrabold text-[#5cfd80]">
                            {loadingValue(portfolio.isLoading, formatUsd(portfolio.availableBorrowUsd))}
                        </p>
                        <p className="mt-2 text-sm text-[#a9abb3]">Remaining capacity at 50% LTV</p>
                    </article>

                    <article className="rounded-[8px] border border-white/5 bg-[#161a21] p-6">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                            Health Factor
                        </p>
                        <p className={`mt-4 font-['Manrope'] text-3xl font-extrabold ${healthTone(portfolio.healthFactor)}`}>
                            {formatHealth(portfolio.healthFactor, portfolio.isLoading)}
                        </p>
                        <p className="mt-2 text-sm text-[#a9abb3]">
                            LTV {portfolio.ltv === null || portfolio.isLoading ? '--' : `${(portfolio.ltv * 100).toFixed(1)}%`}
                        </p>
                    </article>
                </div>
            </section>

            {portfolio.missingPriceSymbols.length > 0 ? (
                <div className="flex items-start gap-3 rounded-[8px] border border-[#ff6e84]/10 bg-[rgba(167,1,56,0.2)] p-4 text-sm text-[#ffb2b9]">
                    <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                        Missing live Pyth prices for {portfolio.missingPriceSymbols.join(', ')}. USD
                        portfolio previews are partial until those feeds are available.
                    </span>
                </div>
            ) : null}

            <section className="overflow-hidden rounded-[16px] border border-white/5 bg-[#161a21]">
                <div className="flex flex-col gap-4 border-b border-white/10 px-6 py-6 md:flex-row md:items-center md:justify-between">
                    <div>
                        <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-[#a9abb3]">
                            Portfolio Positions
                        </p>
                        <h2 className="mt-2 font-['Manrope'] text-[28px] font-bold text-[#ecedf6]">
                            Live reserve exposure
                        </h2>
                    </div>

                    <div className="rounded-[8px] border border-white/5 bg-[#10131a] px-4 py-3 text-sm text-[#a9abb3]">
                        <div className="flex items-center gap-2 text-[#ecedf6]">
                            <RefreshCcw className="h-4 w-4" />
                            <span>{isSnapshotLoading ? 'Refreshing markets...' : 'Markets synced every 5s'}</span>
                        </div>
                        <p className="mt-1 text-xs text-[#a9abb3]">
                            Protocol liquidity {formatCompactUsd(protocol?.availableLiquidityUsd ?? 0)}
                        </p>
                    </div>
                </div>

                {activePositions.length === 0 ? (
                    <div className="px-6 py-16 text-center">
                        <p className="font-['Manrope'] text-2xl font-bold text-[#ecedf6]">No active positions yet</p>
                        <p className="mt-3 text-sm text-[#a9abb3]">
                            Connect your wallet and supply collateral to start building a live position view.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full">
                            <thead className="border-b border-white/5 text-left text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                                <tr>
                                    <th className="px-6 py-4">Asset</th>
                                    <th className="px-6 py-4 text-right">Deposited</th>
                                    <th className="px-6 py-4 text-right">Borrowed</th>
                                    <th className="px-6 py-4 text-right">Price</th>
                                    <th className="px-6 py-4 text-right">Net Value</th>
                                </tr>
                            </thead>
                            <tbody>
                                {activePositions.map((position) => (
                                    <tr key={position.symbol} className="border-b border-white/5 last:border-b-0">
                                        <td className="px-6 py-5">
                                            <div className="flex items-center gap-4">
                                                <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#22262f] text-xs font-semibold text-[#ecedf6]">
                                                    {position.symbol.slice(0, 3)}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-semibold text-[#ecedf6]">{position.symbol}</p>
                                                    <p className="text-xs text-[#a9abb3]">{position.reserveAddress.slice(0, 8)}...</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-5 text-right text-sm text-[#ecedf6]">
                                            {position.depositedTokens.toFixed(4)} {position.symbol}
                                        </td>
                                        <td className="px-6 py-5 text-right text-sm text-[#ecedf6]">
                                            {position.borrowedTokens.toFixed(4)} {position.symbol}
                                        </td>
                                        <td className="px-6 py-5 text-right text-sm text-[#a9abb3]">
                                            {position.priceUsd === null ? '--' : formatUsd(position.priceUsd)}
                                        </td>
                                        <td className="px-6 py-5 text-right">
                                            <p className="text-sm font-semibold text-[#ecedf6]">
                                                {formatUsd(position.collateralUsd - position.borrowedUsd)}
                                            </p>
                                            <p className="text-xs text-[#a9abb3]">
                                                Collateral {formatUsd(position.collateralUsd)}
                                            </p>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
}
