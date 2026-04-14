import { useMemo } from 'react';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import '@solana/wallet-adapter-react-ui/styles.css';
import { env } from '@my-app/env/web';

export function SolanaProvider({ children }: { children: React.ReactNode }) {
    const endpoint = useMemo(() => env.VITE_SOLANA_RPC_URL, []);

    const wallets = useMemo(
        () => [
            // Wallets that implement WalletStandard are automatically detected (e.g. Phantom, Solflare)
        ],
        []
    );

    return (
        <ConnectionProvider endpoint={endpoint}>
            <WalletProvider wallets={wallets} autoConnect>
                <WalletModalProvider>{children}</WalletModalProvider>
            </WalletProvider>
        </ConnectionProvider>
    );
}
