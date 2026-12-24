export const CREATOR = '7uit4v3FecwKaQtsFE1zBb8uPzNszppsChemz8bSf54C'
export const MAINNET = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
export const PUBLIC_RPC = 'https://api.mainnet-beta.solana.com'
export const INTERVAL = 300_000
export const MINIMUM = 100_000
export const RESERVE = 10_000_000 // 0.01 SOL kept for transactions and account rent
export const MIN_PRIZE = 1_000_000 // Above zero-data account rent for new wallets.
export const isAddress = s => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)
export function initialState() {
  return {creator:CREATOR, mint:null, bot:null, prize:0, gifted:'0', eligible:null,
    interval:INTERVAL, minimum:MINIMUM, reserve:RESERVE, history:[], next:null,
    mainnet:false, status:'prelaunch', updated:Date.now(), snapshot:null, rules:null}
}
