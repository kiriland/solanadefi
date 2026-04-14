import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { Link } from '@tanstack/react-router';
import { Activity, ChartNoAxesColumn, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';

interface DefiShellProps {
    children: ReactNode;
    activeNav?: 'lend' | 'portfolio';
    protocolTvl: string;
    protocolDelta: string;
    marketSentimentLabel: string;
    sentimentWidth: number;
    walletLabel?: string;
    rpcEndpoint?: string;
}

function navTone(isActive: boolean) {
    return isActive
        ? 'border-b-2 border-[#0052ff] pb-1 text-[#0052ff]'
        : 'text-[#ecedf6]/60 hover:text-[#ecedf6]';
}

export function DefiShell({
    children,
    activeNav = 'lend',
    protocolTvl,
    protocolDelta,
    marketSentimentLabel,
    sentimentWidth,
    walletLabel,
    rpcEndpoint,
}: DefiShellProps) {
    return (
        <div className="min-h-screen bg-[#0b0e14] text-[#ecedf6]">
            <div className="sticky top-0 z-30 border-b border-white/10 bg-[rgba(11,14,20,0.8)] backdrop-blur-xl">
                <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-6 px-6 py-4 md:px-8">
                    <div className="flex items-center gap-6 md:gap-12">
                        <Link
                            to="/"
                            className="font-['Inter'] text-xl font-semibold tracking-[-0.05em] text-[#ecedf6]"
                        >
                            Sovereign
                        </Link>

                        <nav className="hidden items-center gap-8 md:flex">
                            <span className={navTone(false)}>SWAP</span>
                            <Link
                                to="/"
                                className={`text-[11px] font-bold uppercase tracking-[0.05em] ${navTone(activeNav === 'lend')}`}
                            >
                                LEND
                            </Link>
                            <span className={navTone(false)}>BORROW</span>
                            <Link
                                to="/defi"
                                className={`text-[11px] font-bold uppercase tracking-[0.05em] ${navTone(activeNav === 'portfolio')}`}
                            >
                                PORTFOLIO
                            </Link>
                        </nav>
                    </div>

                    <WalletMultiButton className="!h-auto !rounded-[4px] !border-0 !bg-gradient-to-br !from-[#95aaff] !to-[#3766ff] !px-6 !py-2.5 !text-sm !font-semibold !text-[#00247e] shadow-[0_10px_15px_-3px_rgba(149,170,255,0.1),0_4px_6px_-4px_rgba(149,170,255,0.1)]" />
                </div>
            </div>

            <div className="mx-auto flex max-w-[1440px] flex-col md:flex-row">
                <aside className="flex w-full shrink-0 flex-col gap-10 border-b border-white/5 bg-[#10131a] px-6 py-8 md:min-h-[calc(100vh-65px)] md:w-64 md:justify-between md:border-b-0 md:px-6">
                    <div className="space-y-10">
                        <div>
                            <p className="font-['Manrope'] text-4xl font-bold text-[#5cfd80] md:text-[2rem]">
                                {protocolTvl}
                            </p>
                            <p className="mt-1 text-xs uppercase tracking-[0.1em] text-[#ecedf6]/40">
                                {protocolDelta}
                            </p>
                        </div>

                        <div className="space-y-4">
                            <div className="flex items-center gap-3 rounded-[4px] bg-[#161a21] px-3 py-3">
                                <Wallet className="h-[18px] w-[18px] text-[#5cfd80]" />
                                <span className="text-sm font-semibold text-[#5cfd80]">Global TVL</span>
                            </div>
                            <div className="flex items-center gap-3 rounded-[4px] px-3 py-3 opacity-40">
                                <ChartNoAxesColumn className="h-4 w-4 text-[#ecedf6]" />
                                <span className="text-sm text-[#ecedf6]">24h Volume</span>
                            </div>
                            <div className="flex items-center gap-3 rounded-[4px] px-3 py-3 opacity-40">
                                <Activity className="h-4 w-4 text-[#ecedf6]" />
                                <span className="text-sm text-[#ecedf6]">Risk Engine</span>
                            </div>
                        </div>

                        {(rpcEndpoint || walletLabel) && (
                            <div className="rounded-[8px] border border-white/10 bg-[#1c2028] p-4">
                                <p className="text-[10px] font-semibold uppercase tracking-[-0.05em] text-[#a9abb3]">
                                    Connection
                                </p>
                                {rpcEndpoint ? (
                                    <p className="mt-2 break-all text-xs text-[#ecedf6]">{rpcEndpoint}</p>
                                ) : null}
                                {walletLabel ? (
                                    <p className="mt-2 text-xs text-[#a9abb3]">{walletLabel}</p>
                                ) : null}
                            </div>
                        )}
                    </div>

                    <div className="rounded-[8px] border border-white/10 bg-[#1c2028] p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-[-0.05em] text-[#a9abb3]">
                            Market Sentiment
                        </p>
                        <div className="mt-3 h-1.5 rounded-full bg-[#22262f]">
                            <div
                                className="h-1.5 rounded-full bg-[#5cfd80]"
                                style={{ width: `${Math.max(12, Math.min(100, sentimentWidth))}%` }}
                            />
                        </div>
                        <p className="mt-3 text-sm font-medium text-[#5cfd80]">{marketSentimentLabel}</p>
                    </div>
                </aside>

                <main className="min-w-0 flex-1">{children}</main>
            </div>
        </div>
    );
}
