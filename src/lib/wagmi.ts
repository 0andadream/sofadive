"use client";
import { createConfig, http } from "wagmi";
import { bsc } from "wagmi/chains";
import { injected, walletConnect } from "wagmi/connectors";
import { WC_PROJECT_ID, APP_URL } from "./config";

const connectors = [
  injected({ shimDisconnect: true }),
  ...(WC_PROJECT_ID
    ? [walletConnect({ projectId: WC_PROJECT_ID, showQrModal: true, metadata: { name: "Sofadive", description: "Find what's stuck down your wallet's sofa.", url: APP_URL, icons: [`${APP_URL}/icon.svg`] } })]
    : []),
];

export const wagmiConfig = createConfig({
  chains: [bsc],
  connectors,
  transports: { [bsc.id]: http("https://bsc-dataseed.bnbchain.org") },
  ssr: true,
});
