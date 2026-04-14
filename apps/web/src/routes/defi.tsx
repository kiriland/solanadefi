import { AnchorProvider, Program } from '@coral-xyz/anchor';
import type { AnchorDefi } from '@my-app/anchor-client';
import { getAnchorDefiIdl } from '@my-app/anchor-client';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useMemo } from 'react';

import { Dashboard } from '../components/defi/Dashboard';
import { DefiShell } from '../components/defi/DefiShell';
import { Borrow } from '../components/defi/Borrow';
import { Deposit } from '../components/defi/Deposit';
import { useDefiPortfolio } from '../hooks/useDefiPortfolio';
import { trpc } from '../utils/trpc';

export const Route = createFileRoute('/defi')({
    component: DefiApp,
});

function formatCompactUsd(value: number) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        notation: 'compact',
        maximumFractionDigits: 1,
    }).format(value);
}

function DefiApp() {
    const { connection } = useConnection();
    const wallet = useWallet();

    const provider = useMemo(() => {
        if (!wallet.publicKey || !wallet.signTransaction || !wallet.signAllTransactions) return null;
        return new AnchorProvider(
            connection,
            // @ts-ignore
            wallet,
            { preflightCommitment: 'processed' }
        );
    }, [connection, wallet]);

    const program = useMemo(() => {
        if (!provider) return null;
        return new Program<AnchorDefi>(getAnchorDefiIdl(), provider);
    }, [provider]);

    const portfolio = useDefiPortfolio(program);
    const marketSnapshot = useQuery(
        trpc.lending.marketSnapshot.queryOptions(undefined, {
            refetchInterval: 5000,
        })
    );
    const markets = marketSnapshot.data?.markets ?? [];
    const protocol = marketSnapshot.data?.protocol;
    const walletLabel = wallet.connected
        ? `Wallet ${wallet.publicKey?.toBase58().slice(0, 4)}...${wallet.publicKey?.toBase58().slice(-4)}`
        : 'Connect a wallet to activate deposit and borrow actions.';

    return (
        <DefiShell
            activeNav="portfolio"
            protocolTvl={marketSnapshot.isLoading ? '--' : formatCompactUsd(protocol?.totalDepositsUsd ?? 0)}
            protocolDelta={`${Math.round((protocol?.utilizationRate ?? 0) * 100)}% utilization`}
            marketSentimentLabel={protocol?.marketSentimentLabel ?? 'Loading'}
            sentimentWidth={(protocol?.utilizationRate ?? 0.5) * 100}
            walletLabel={walletLabel}
            rpcEndpoint={connection.rpcEndpoint}
        >
            <div className="px-6 py-10 md:px-10 md:py-12">
                <div className="mx-auto grid max-w-[1200px] gap-8 xl:grid-cols-[minmax(0,1fr)_440px]">
                    <div className="space-y-8">
                        <Dashboard
                            portfolio={portfolio}
                            snapshot={marketSnapshot.data}
                            isSnapshotLoading={marketSnapshot.isLoading}
                        />

                        <Borrow program={program} portfolio={portfolio} markets={markets} />
                    </div>

                    <div className="xl:sticky xl:top-[96px] xl:h-fit">
                        <Deposit program={program} portfolio={portfolio} markets={markets} />
                    </div>
                </div>
            </div>
        </DefiShell>
    );
}
