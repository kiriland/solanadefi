import { Program } from '@coral-xyz/anchor';
import { type AnchorDefi, parseOraclePriceData } from '@my-app/anchor-client';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { Buffer } from 'buffer';
import { useCallback, useEffect, useState } from 'react';
import { getDeFiConfig, getSupportedAssets, MAX_LTV_RATIO } from '../utils/defi-config';

export interface AssetPosition {
    symbol: string;
    reserveAddress: string;
    positionPda: string;
    priceFeedAccount: string;
    depositedTokens: number;
    borrowedTokens: number;
    priceUsd: number | null;
    collateralUsd: number;
    borrowedUsd: number;
}

export interface PortfolioMetrics {
    positions: AssetPosition[];
    totalCollateralUsd: number;
    totalBorrowedUsd: number;
    maxBorrowUsd: number;
    availableBorrowUsd: number;
    ltv: number | null;
    healthFactor: number | null;
    missingPriceSymbols: string[];
    isLoading: boolean;
}

export interface PortfolioState extends PortfolioMetrics {
    refresh: () => void;
}

const EMPTY_PORTFOLIO: PortfolioMetrics = {
    positions: [],
    totalCollateralUsd: 0,
    totalBorrowedUsd: 0,
    maxBorrowUsd: 0,
    availableBorrowUsd: 0,
    ltv: null,
    healthFactor: null,
    missingPriceSymbols: [],
    isLoading: true,
};

export function useDefiPortfolio(program: Program<AnchorDefi> | null): PortfolioState {
    const { connection } = useConnection();
    const wallet = useWallet();
    const [portfolio, setPortfolio] = useState<PortfolioMetrics>(EMPTY_PORTFOLIO);
    const [refreshTick, setRefreshTick] = useState(0);

    const refresh = useCallback(() => {
        setRefreshTick((current) => current + 1);
    }, []);

    useEffect(() => {
        let isMounted = true;

        async function fetchPortfolio() {
            if (!program || !wallet.publicKey) {
                if (isMounted) {
                    setPortfolio({
                        ...EMPTY_PORTFOLIO,
                        isLoading: false,
                    });
                }
                return;
            }

            const config = getDeFiConfig();
            const assets = getSupportedAssets();
            const userAccountPdas = assets.map((asset) =>
                PublicKey.findProgramAddressSync(
                    [
                        Buffer.from('position'),
                        new PublicKey(config[asset].reserve).toBuffer(),
                        wallet.publicKey!.toBuffer(),
                    ],
                    program.programId
                )[0]
            );
            const priceAccountKeys = assets.map(
                (asset) => new PublicKey(config[asset].priceFeedAccount)
            );

            try {
                const [userAccountInfos, priceAccountInfos] = await Promise.all([
                    connection.getMultipleAccountsInfo(userAccountPdas, 'confirmed'),
                    connection.getMultipleAccountsInfo(priceAccountKeys, 'confirmed'),
                ]);

                const positions = await Promise.all(
                    assets.map(async (asset, index) => {
                        const assetConfig = config[asset];
                        const userAccountInfo = userAccountInfos[index];
                        const priceAccountInfo = priceAccountInfos[index];

                        let depositedTokens = 0;
                        let borrowedTokens = 0;

                        if (userAccountInfo) {
                            const userAccountState = await program.account.userPosition.fetch(userAccountPdas[index]);
                            depositedTokens =
                                userAccountState.depositedAmount.toNumber() / 10 ** assetConfig.decimals;
                            borrowedTokens =
                                userAccountState.borrowedAmount.toNumber() / 10 ** assetConfig.decimals;
                        }

                        let priceUsd: number | null = assetConfig.fallbackPriceUsd ?? null;
                        if (priceAccountInfo) {
                            priceUsd = parseOraclePriceData(priceAccountInfo.data)?.priceUsd ?? assetConfig.fallbackPriceUsd ?? null;
                        }

                        return {
                            symbol: asset,
                            reserveAddress: assetConfig.reserve,
                            positionPda: userAccountPdas[index].toBase58(),
                            priceFeedAccount: assetConfig.priceFeedAccount,
                            depositedTokens,
                            borrowedTokens,
                            priceUsd,
                            collateralUsd: priceUsd === null ? 0 : depositedTokens * priceUsd,
                            borrowedUsd: priceUsd === null ? 0 : borrowedTokens * priceUsd,
                        };
                    })
                );

                const activePositions = positions.filter(
                    (position) => position.depositedTokens > 0 || position.borrowedTokens > 0
                );
                const totalCollateralUsd = positions.reduce((sum, position) => sum + position.collateralUsd, 0);
                const totalBorrowedUsd = positions.reduce((sum, position) => sum + position.borrowedUsd, 0);
                const maxBorrowUsd = totalCollateralUsd * MAX_LTV_RATIO;
                const availableBorrowUsd = Math.max(0, maxBorrowUsd - totalBorrowedUsd);
                const ltv = totalCollateralUsd > 0 ? totalBorrowedUsd / totalCollateralUsd : null;
                const healthFactor =
                    totalBorrowedUsd > 0 ? maxBorrowUsd / totalBorrowedUsd : totalCollateralUsd > 0 ? Number.POSITIVE_INFINITY : null;
                const missingPriceSymbols = activePositions
                    .filter((position) => position.priceUsd === null)
                    .map((position) => position.symbol);

                if (isMounted) {
                    setPortfolio({
                        positions,
                        totalCollateralUsd,
                        totalBorrowedUsd,
                        maxBorrowUsd,
                        availableBorrowUsd,
                        ltv,
                        healthFactor,
                        missingPriceSymbols,
                        isLoading: false,
                    });
                }
            } catch (error) {
                console.error('Failed to fetch portfolio metrics', error);
                if (isMounted) {
                    setPortfolio({
                        ...EMPTY_PORTFOLIO,
                        isLoading: false,
                    });
                }
            }
        }

        setPortfolio((current) => ({
            ...current,
            isLoading: true,
        }));
        fetchPortfolio();

        const intervalId = setInterval(fetchPortfolio, 5000);

        return () => {
            isMounted = false;
            clearInterval(intervalId);
        };
    }, [connection, program, refreshTick, wallet.publicKey]);

    return {
        ...portfolio,
        refresh,
    };
}
