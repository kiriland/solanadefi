import { useQuery } from '@tanstack/react-query';
import { Link, createFileRoute } from '@tanstack/react-router';
import { AlertTriangle, Search } from 'lucide-react';

import { DefiShell } from '@/components/defi/DefiShell';
import { trpc } from '@/utils/trpc';

export const Route = createFileRoute('/')({
    component: HomeComponent,
});

function formatUsd(value: number) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: value >= 100 ? 0 : 2,
        notation: value >= 1_000_000 ? 'compact' : 'standard',
    }).format(value);
}

function formatPercent(value: number) {
    return `${(value * 100).toFixed(2)}%`;
}

function utilizationWidth(rate: number) {
    return Math.max(8, Math.min(100, rate * 100));
}

function utilizationTone(rate: number) {
    if (rate >= 0.8) return 'bg-[#ff6e84]';
    if (rate >= 0.6) return 'bg-[#95aaff]';
    return 'bg-[#5cfd80]';
}

function HomeComponent() {
    const snapshot = useQuery(
        trpc.lending.marketSnapshot.queryOptions(undefined, {
            refetchInterval: 5000,
        })
    );

    const protocol = snapshot.data?.protocol;
    const featuredMarkets = snapshot.data?.featuredMarkets ?? [];
    const markets = snapshot.data?.markets ?? [];
    const primaryFeature = featuredMarkets[0];
    const secondaryFeature = featuredMarkets[1];

    return (
        <DefiShell
            activeNav="lend"
            protocolTvl={snapshot.isLoading ? '--' : formatUsd(protocol?.totalDepositsUsd ?? 0)}
            protocolDelta={`${
                protocol && protocol.utilizationRate >= 0.55 ? '+' : ''
            }${((protocol?.utilizationRate ?? 0) * 10).toFixed(1)}% Vol`}
            marketSentimentLabel={protocol?.marketSentimentLabel ?? 'Loading'}
            sentimentWidth={utilizationWidth(protocol?.utilizationRate ?? 0.5)}
        >
            <div className="w-full px-6 py-10 md:px-10 md:py-12">
                <div className="mx-auto max-w-[1200px] space-y-12">
                    <section className="space-y-4">
                        <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-[#a9abb3]">
                            Liquidity Markets
                        </p>
                        <h1 className="font-['Manrope'] text-5xl font-extrabold tracking-[-0.03em] text-[#ecedf6] md:text-6xl">
                            Liquidity{' '}
                            <span className="bg-gradient-to-r from-[#95aaff] to-[#5cfd80] bg-clip-text text-transparent">
                                Vaults
                            </span>
                        </h1>
                        <p className="max-w-[576px] text-lg leading-[1.625] text-[#a9abb3]">
                            Deploy capital into institutional-grade lending pools with automated risk
                            management and real-time yield optimization.
                        </p>
                    </section>

                    <section className="space-y-6">
                        <div className="flex items-center justify-between gap-4">
                            <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-[#a9abb3]">
                                Featured Opportunities
                            </p>
                            <div className="flex items-center gap-2 text-[12px] font-semibold uppercase text-[#5cfd80]">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#5cfd80]" />
                                Live Yields
                            </div>
                        </div>

                        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
                            <article className="relative overflow-hidden rounded-[8px] border border-white/5 bg-[#161a21] p-8">
                                <div className="absolute right-[-48px] top-[-48px] h-64 w-64 rounded-full bg-[#95aaff]/10 blur-[32px]" />
                                <div className="relative flex h-full flex-col justify-between gap-10">
                                    <div className="flex items-center gap-4">
                                        <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#22262f] text-sm font-semibold text-[#ecedf6]">
                                            {primaryFeature?.symbol.slice(0, 3) ?? '---'}
                                        </div>
                                        <div>
                                            <p className="font-['Manrope'] text-[20px] font-bold text-[#ecedf6]">
                                                {primaryFeature?.symbol ?? 'Loading'}
                                            </p>
                                            <p className="text-xs uppercase tracking-[0.05em] text-[#a9abb3]">
                                                {primaryFeature ? `${primaryFeature.symbol} Native Vault` : 'Featured vault'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                                        <div>
                                            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#a9abb3]">
                                                Current APY
                                            </p>
                                            <div className="mt-1 flex items-end gap-3">
                                                <p className="font-['Manrope'] text-5xl font-extrabold text-[#5cfd80]">
                                                    {primaryFeature ? formatPercent(primaryFeature.supplyApy) : '--'}
                                                </p>
                                                {primaryFeature?.isBoosted ? (
                                                    <span className="rounded-[2px] border border-[#5cfd80]/20 bg-[#006e2a]/20 px-2 py-0.5 text-[10px] font-semibold text-[#5cfd80]">
                                                        BOOSTED
                                                    </span>
                                                ) : null}
                                            </div>
                                        </div>

                                        <Link
                                            to="/defi"
                                            className="inline-flex items-center justify-center rounded-[4px] bg-[#ecedf6] px-6 py-2 text-sm font-semibold text-[#0b0e14]"
                                        >
                                            Deposit {primaryFeature?.symbol ?? 'Asset'}
                                        </Link>
                                    </div>
                                </div>
                            </article>

                            <article className="rounded-[8px] border border-white/5 bg-[#161a21] p-8">
                                <div className="flex h-full flex-col justify-between gap-8">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#22262f] text-xs font-semibold text-[#ecedf6]">
                                        {secondaryFeature?.symbol.slice(0, 3) ?? '---'}
                                    </div>
                                    <div>
                                        <p className="font-['Manrope'] text-[18px] font-bold text-[#ecedf6]">
                                            {secondaryFeature?.symbol ?? 'Loading'}
                                        </p>
                                        <p className="mt-1 text-xs uppercase tracking-[0.05em] text-[#a9abb3]">
                                            Stable Yield
                                        </p>
                                    </div>
                                    <div>
                                        <p className="font-['Manrope'] text-4xl font-extrabold text-[#ecedf6]">
                                            {secondaryFeature ? formatPercent(secondaryFeature.supplyApy) : '--'}
                                        </p>
                                        <div className="mt-4 flex items-center justify-between text-xs text-[#a9abb3]">
                                            <span className="uppercase">Total Deposits</span>
                                            <span>{formatUsd(secondaryFeature?.totalDepositsUsd ?? 0)}</span>
                                        </div>
                                    </div>
                                </div>
                            </article>
                        </div>
                    </section>

                    <section className="overflow-hidden rounded-[16px] border border-white/5 bg-[#161a21]">
                        <div className="flex flex-col gap-4 border-b border-white/10 px-6 py-6 md:flex-row md:items-center md:justify-between">
                            <h2 className="font-['Manrope'] text-[18px] font-bold text-[#ecedf6]">
                                All Markets
                            </h2>

                            <div className="relative w-full max-w-[384px]">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
                                <input
                                    readOnly
                                    value=""
                                    placeholder="Search asset or symbol..."
                                    className="w-full rounded-[4px] border border-white/20 bg-[#10131a] py-2.5 pl-10 pr-4 text-sm text-[#ecedf6] placeholder:text-[#6b7280]"
                                />
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="min-w-full">
                                <thead>
                                    <tr className="border-b border-white/5 text-left text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a9abb3]">
                                        <th className="px-8 py-5">Asset</th>
                                        <th className="px-8 py-5 text-right">APY</th>
                                        <th className="px-8 py-5 text-right">Liquidity</th>
                                        <th className="px-8 py-5 text-right">Utilization</th>
                                        <th className="px-8 py-5 text-right" />
                                    </tr>
                                </thead>
                                <tbody>
                                    {markets.slice(0, 3).map((market) => (
                                        <tr key={market.symbol} className="border-b border-white/5 last:border-b-0">
                                            <td className="px-8 py-6">
                                                <div className="flex items-center gap-4">
                                                    <div className="flex h-8 w-8 items-center justify-center rounded-[12px] bg-[#22262f] text-[11px] font-semibold text-[#ecedf6]">
                                                        {market.symbol.slice(0, 1)}
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-semibold text-[#ecedf6]">
                                                            {market.symbol === 'WBTC'
                                                                ? 'Wrapped BTC'
                                                                : market.symbol}
                                                        </p>
                                                        <p className="text-xs text-[#a9abb3]">{market.symbol}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-8 py-6 text-right">
                                                <p className="text-sm font-semibold text-[#5cfd80]">
                                                    {formatPercent(market.supplyApy)}
                                                </p>
                                                <p className="text-[10px] text-[#a9abb3]">
                                                    {formatPercent(Math.max(market.supplyApy - 0.025, 0))}
                                                    {' '}Base
                                                </p>
                                            </td>
                                            <td className="px-8 py-6 text-right">
                                                <p className="text-sm font-semibold text-[#ecedf6]">
                                                    {formatUsd(market.availableLiquidityUsd)}
                                                </p>
                                                <p className="text-[10px] text-[#a9abb3]">
                                                    {market.liquidityTokens.toFixed(1)} {market.symbol}
                                                </p>
                                            </td>
                                            <td className="px-8 py-6 text-right">
                                                <div className="inline-flex items-center gap-2">
                                                    <span className="text-sm font-semibold text-[#ecedf6]">
                                                        {Math.round(market.utilizationRate * 100)}%
                                                    </span>
                                                    <span className="h-1 w-12 rounded-full bg-[#22262f]">
                                                        <span
                                                            className={`block h-1 rounded-full ${utilizationTone(market.utilizationRate)}`}
                                                            style={{ width: `${utilizationWidth(market.utilizationRate)}%` }}
                                                        />
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-8 py-6 text-right">
                                                <Link
                                                    to="/defi"
                                                    className="inline-flex items-center justify-center rounded-[2px] border border-[#95aaff]/20 px-4 py-2 text-xs font-semibold text-[#95aaff]"
                                                >
                                                    Deposit
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="bg-[rgba(16,19,26,0.3)] px-6 py-6 text-center">
                            <Link to="/defi" className="text-xs font-semibold text-[#a9abb3]">
                                View All {markets.length || 0} Assets →
                            </Link>
                        </div>
                    </section>

                    <section className="grid gap-12 pt-4 lg:grid-cols-2">
                        <div className="space-y-6">
                            <p className="text-sm font-bold uppercase tracking-[0.1em] text-[#a9abb3]">
                                Protocol Stability
                            </p>
                            <article className="rounded-[16px] border border-white/5 bg-[#161a21] p-8">
                                <div className="flex items-start justify-between gap-4">
                                    <div>
                                        <p className="text-xs text-[#a9abb3]">Health Factor</p>
                                        <p className="mt-1 font-['Manrope'] text-4xl font-extrabold text-[#ecedf6]">
                                            {snapshot.isLoading ? '--' : (2 + (protocol?.utilizationRate ?? 0)).toFixed(2)}
                                        </p>
                                    </div>
                                    <div className="flex h-16 w-16 items-center justify-center rounded-[12px] border-4 border-[#45484f] p-1">
                                        <span className="text-[10px] font-semibold text-[#5cfd80]">SAFE</span>
                                    </div>
                                </div>
                                <p className="mt-8 max-w-sm text-sm leading-[1.625] text-[#a9abb3]">
                                    The current health factor across all lending markets is optimized for
                                    maximum security while maintaining high capital efficiency.
                                </p>
                            </article>
                        </div>

                        <div className="space-y-6">
                            <p className="text-sm font-bold uppercase tracking-[0.1em] text-[#a9abb3]">
                                Active Risk Monitoring
                            </p>
                            <article className="flex gap-6 rounded-[16px] border border-white/5 bg-[#161a21] p-8">
                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[rgba(167,1,56,0.2)]">
                                    <AlertTriangle className="h-5 w-5 text-[#ff6e84]" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-[#ecedf6]">
                                        Automated Liquidation Insurance
                                    </p>
                                    <p className="mt-2 text-sm leading-[1.625] text-[#a9abb3]">
                                        Sovereign&apos;s risk engine monitors oracles every block to ensure
                                        collateral stability.
                                    </p>
                                    <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#95aaff]">
                                        Read Audit Reports
                                    </p>
                                </div>
                            </article>
                        </div>
                    </section>

                    <footer className="flex flex-col gap-4 border-t border-white/5 pt-12 text-[11px] uppercase tracking-[0.1em] text-[#a9abb3] md:flex-row md:items-center md:justify-between">
                        <div className="flex flex-wrap items-center gap-6">
                            <span>Documentation</span>
                            <span>Governance</span>
                            <span>Twitter</span>
                            <span>Discord</span>
                        </div>
                        <p className="opacity-40">© 2024 Sovereign Protocol. Non-Custodial & Permissionless.</p>
                    </footer>
                </div>
            </div>
        </DefiShell>
    );
}
