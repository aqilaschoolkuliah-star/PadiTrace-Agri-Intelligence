/**
 * PadiTrace — service blockchain (ethers.js v6)
 *
 * Menghubungkan UI dengan kontrak contracts/PadiTrace.sol.
 * Hanya HASH dan metadata minimum yang dikirim ke chain. Foto, dokumen, dan data pribadi
 * tetap off-chain.
 *
 * Konfigurasi (di .env.local, diisi otomatis oleh `npm run chain:deploy:*`):
 *   VITE_CONTRACT_ADDRESS, VITE_CHAIN_ID, VITE_DEPLOY_BLOCK, VITE_RPC_URL (opsional)
 */
import {
  BrowserProvider,
  Contract,
  JsonRpcProvider,
  id as keccakId,
  isAddress,
  sha256,
} from 'ethers';
import type { ContractTransactionResponse } from 'ethers';
import type { Status } from '../types';

/* ------------------------------------------------------------------ konfigurasi */

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

export const CONTRACT_ADDRESS = env.VITE_CONTRACT_ADDRESS ?? '';
export const CHAIN_ID = Number(env.VITE_CHAIN_ID ?? 11155111); // default: Sepolia
const RPC_URL = env.VITE_RPC_URL ?? '';
const DEPLOY_BLOCK = Number(env.VITE_DEPLOY_BLOCK ?? 0);

interface ChainInfo {
  chainName: string;
  rpcUrls: string[];
  nativeCurrency: { name: string; symbol: string; decimals: number };
  blockExplorerUrls?: string[];
}

const CHAINS: Record<number, ChainInfo> = {
  11155111: {
    chainName: 'Sepolia',
    rpcUrls: [RPC_URL || 'https://rpc.sepolia.org'],
    nativeCurrency: { name: 'Sepolia ETH', symbol: 'ETH', decimals: 18 },
    blockExplorerUrls: ['https://sepolia.etherscan.io'],
  },
  31337: {
    chainName: 'Hardhat Local',
    rpcUrls: ['http://127.0.0.1:8545'],
    nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
  },
};

/** ABI human-readable; harus sama dengan contracts/PadiTrace.sol. */
export const PADITRACE_ABI = [
  'function admin() view returns (address)',
  'function threshold() view returns (uint8)',
  'function batches(bytes32) view returns (bytes32 originHash, bytes32 inspectionHash, bytes32 documentHash, uint64 producedAt, uint8 status, uint8 approvals)',
  'function producers(address) view returns (bool)',
  'function inspectors(address) view returns (bool)',
  'function validators(address) view returns (bool)',
  'function hasVoted(bytes32, address) view returns (bool)',
  'function createBatch(bytes32 id, bytes32 originHash, bytes32 documentHash, uint64 producedAt)',
  'function recordInspection(bytes32 id, bytes32 inspectionHash)',
  'function vote(bytes32 id, bool approve)',
  'function openDispute(bytes32 id)',
  'function resolveDispute(bytes32 id, uint8 decision)',
  'event BatchCreated(bytes32 indexed batchId, bytes32 originHash, uint64 producedAt)',
  'event InspectionRecorded(bytes32 indexed batchId, bytes32 inspectionHash, address indexed inspector)',
  'event VoteRecorded(bytes32 indexed batchId, address indexed validator, bool approve)',
  'event StatusChanged(bytes32 indexed batchId, uint8 status)',
];

/** Urutan harus sama dengan enum Status di kontrak. */
export const ChainStatus = {
  Submitted: 0,
  Reviewed: 1,
  CommunityVerified: 2,
  Disputed: 3,
  Inconclusive: 4,
} as const;

/** Pemetaan ke label status yang dipakai UI (src/types). Sesuaikan jika istilahnya berbeda. */
const STATUS_LABEL: Record<number, Status> = {
  0: 'Perlu tinjauan komunitas',
  1: 'Sesuai indikasi',
  2: 'Terverifikasi komunitas',
  3: 'Dalam sengketa',
  4: 'Indikasi ketidaksesuaian',
};

/* ------------------------------------------------------------------ error */

export class BlockchainError extends Error {
  code: string;
  original?: unknown;
  constructor(code: string, message: string, original?: unknown) {
    super(message);
    this.name = 'BlockchainError';
    this.code = code;
    this.original = original;
  }
}

const REVERT_MESSAGES: Record<string, string> = {
  ADMIN_ONLY: 'Hanya admin yang boleh melakukan aksi ini.',
  UNKNOWN_BATCH: 'Batch belum terdaftar di blockchain.',
  PRODUCER_ONLY: 'Wallet ini belum terdaftar sebagai petani/produsen.',
  INVALID_OR_DUPLICATE: 'Batch sudah terdaftar di blockchain atau data tidak valid.',
  INSPECTOR_ONLY: 'Wallet ini belum terdaftar sebagai pemeriksa lapangan.',
  EMPTY_HASH: 'Hash pemeriksaan tidak boleh kosong.',
  VALIDATOR_ONLY: 'Wallet ini belum terdaftar sebagai validator komunitas.',
  ALREADY_VOTED: 'Wallet ini sudah memberikan suara untuk batch tersebut.',
  ACTIVE_DISPUTE: 'Batch sedang dalam sengketa, voting ditutup.',
  NOT_AUTHORIZED: 'Wallet ini tidak berwenang membuka sengketa.',
  MIN_TWO_VALIDATORS: 'Ambang validator minimal 2.',
  INVALID_DECISION: 'Keputusan sengketa tidak valid.',
};

/** Mengubah error ethers/MetaMask menjadi pesan Indonesia yang bisa ditampilkan ke pengguna. */
export function explainError(e: unknown): string {
  const err = e as any;
  if (err?.code === 'ACTION_REJECTED' || err?.code === 4001) return 'Transaksi dibatalkan di wallet.';
  if (err?.code === 'INSUFFICIENT_FUNDS') return 'Saldo ETH testnet tidak cukup untuk biaya gas.';
  const text = [err?.reason, err?.shortMessage, err?.info?.error?.message, err?.message]
    .filter(Boolean)
    .join(' ');
  for (const key of Object.keys(REVERT_MESSAGES)) {
    if (text.includes(key)) return REVERT_MESSAGES[key];
  }
  return err?.shortMessage ?? err?.message ?? 'Terjadi kesalahan pada blockchain.';
}

/* ------------------------------------------------------------------ hashing */

/** "BATCH-001" -> bytes32 (keccak256 dari kode batch). Dipakai sebagai kunci di kontrak. */
export const toBatchId = (batchCode: string): string => keccakId(batchCode.trim());

/** JSON.stringify dengan urutan key tetap, agar hash selalu sama untuk data yang sama. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    const body = Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
      .join(',');
    return `{${body}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** Hash data terstruktur (asal sawah, hasil pemeriksaan, dsb.) menjadi bytes32. */
export const hashData = (data: unknown): string => keccakId(stableStringify(data));

/** Hash isi file (foto/dokumen) menjadi bytes32; file-nya sendiri TIDAK diunggah. */
export async function hashFile(file: Blob): Promise<string> {
  return sha256(new Uint8Array(await file.arrayBuffer()));
}

/* ------------------------------------------------------------------ wallet & jaringan */

export const isBlockchainConfigured = (): boolean => isAddress(CONTRACT_ADDRESS);
export const hasWallet = (): boolean => typeof window !== 'undefined' && !!(window as any).ethereum;

function ethereum(): any {
  const eth = typeof window !== 'undefined' ? (window as any).ethereum : undefined;
  if (!eth) {
    throw new BlockchainError('NO_WALLET', 'MetaMask tidak ditemukan. Pasang MetaMask atau gunakan mode simulasi.');
  }
  return eth;
}

function requireConfigured(): void {
  if (!isBlockchainConfigured()) {
    throw new BlockchainError(
      'NOT_CONFIGURED',
      'Alamat kontrak belum diisi. Jalankan deploy, lalu pastikan VITE_CONTRACT_ADDRESS ada di .env.local.',
    );
  }
}

/** Meminta MetaMask pindah ke jaringan yang dipakai kontrak (menambahkannya bila belum ada). */
export async function ensureCorrectNetwork(): Promise<void> {
  const eth = ethereum();
  const current = parseInt(await eth.request({ method: 'eth_chainId' }), 16);
  if (current === CHAIN_ID) return;

  const chainIdHex = `0x${CHAIN_ID.toString(16)}`;
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: chainIdHex }] });
  } catch (e: any) {
    if (e?.code === 4902 && CHAINS[CHAIN_ID]) {
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [{ chainId: chainIdHex, ...CHAINS[CHAIN_ID] }],
      });
    } else {
      throw new BlockchainError('WRONG_NETWORK', `Pindahkan wallet ke jaringan dengan chainId ${CHAIN_ID}.`, e);
    }
  }
}

/** Menghubungkan wallet dan mengembalikan alamat akun aktif. */
export async function connectWallet(): Promise<string> {
  try {
    const accounts: string[] = await new BrowserProvider(ethereum()).send('eth_requestAccounts', []);
    await ensureCorrectNetwork();
    return accounts[0];
  } catch (e) {
    if (e instanceof BlockchainError) throw e;
    throw new BlockchainError('CONNECT_FAILED', explainError(e), e);
  }
}

/** Memantau pergantian akun/jaringan di MetaMask. Mengembalikan fungsi untuk berhenti memantau. */
export function onWalletChange(cb: (accounts: string[]) => void): () => void {
  const eth = typeof window !== 'undefined' ? (window as any).ethereum : undefined;
  if (!eth?.on) return () => {};
  const accountsChanged = (accs: string[]) => cb(accs);
  const chainChanged = () => window.location.reload(); // praktik yang disarankan MetaMask
  eth.on('accountsChanged', accountsChanged);
  eth.on('chainChanged', chainChanged);
  return () => {
    eth.removeListener?.('accountsChanged', accountsChanged);
    eth.removeListener?.('chainChanged', chainChanged);
  };
}

export function txUrl(txHash: string): string | undefined {
  const base = CHAINS[CHAIN_ID]?.blockExplorerUrls?.[0];
  return base ? `${base}/tx/${txHash}` : undefined;
}

/* ------------------------------------------------------------------ kontrak */

async function getWriteContract(): Promise<Contract> {
  requireConfigured();
  await ensureCorrectNetwork();
  const provider = new BrowserProvider(ethereum()); // dibuat ulang setelah ganti jaringan
  const signer = await provider.getSigner();
  return new Contract(CONTRACT_ADDRESS, PADITRACE_ABI, signer);
}

/** Baca-saja: pakai VITE_RPC_URL bila ada (agar halaman publik jalan tanpa wallet), jika tidak pakai wallet. */
function getReadContract(): Contract {
  requireConfigured();
  const runner = RPC_URL
    ? new JsonRpcProvider(RPC_URL, CHAIN_ID, { staticNetwork: true })
    : new BrowserProvider(ethereum());
  return new Contract(CONTRACT_ADDRESS, PADITRACE_ABI, runner);
}

export interface TxResult {
  txHash: string;
  blockNumber: number;
  explorerUrl?: string;
}

async function sendTx(fn: (c: Contract) => Promise<ContractTransactionResponse>): Promise<TxResult> {
  try {
    const contract = await getWriteContract();
    const response = await fn(contract);
    const receipt = await response.wait();
    if (!receipt || receipt.status !== 1) {
      throw new BlockchainError('TX_FAILED', 'Transaksi gagal dieksekusi di blockchain.');
    }
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber, explorerUrl: txUrl(receipt.hash) };
  } catch (e) {
    if (e instanceof BlockchainError) throw e;
    throw new BlockchainError('TX_ERROR', explainError(e), e);
  }
}

/* ------------------------------------------------------------------ aksi (transaksi) */

export interface CreateBatchInput {
  /** Kode batch di aplikasi, mis. "BATCH-001". */
  batchCode: string;
  /** Data asal (varietas, sawah, produsen, tanggal tanam/panen) — hanya hash-nya yang masuk chain. */
  origin: unknown;
  /** Metadata dokumen pendukung, atau hash file hasil hashFile(). */
  documents?: unknown;
  /** Tanggal produksi (ISO string / Date / unix detik). */
  producedAt: string | number | Date;
}

function toUnixSeconds(v: string | number | Date): number {
  const secs = typeof v === 'number' ? v : Math.floor(new Date(v).getTime() / 1000);
  if (!Number.isFinite(secs) || secs <= 0) {
    throw new BlockchainError('INVALID_DATE', 'Tanggal produksi tidak valid.');
  }
  return secs;
}

/** Role: produsen atau admin. */
export const createBatchOnChain = (i: CreateBatchInput) =>
  sendTx((c) =>
    c.createBatch(toBatchId(i.batchCode), hashData(i.origin), hashData(i.documents ?? {}), toUnixSeconds(i.producedAt)),
  );

/** Role: pemeriksa lapangan atau admin. `inspection` boleh berupa objek hasil pemeriksaan atau hash file foto. */
export const recordInspectionOnChain = (batchCode: string, inspection: unknown) =>
  sendTx((c) =>
    c.recordInspection(
      toBatchId(batchCode),
      typeof inspection === 'string' && /^0x[0-9a-fA-F]{64}$/.test(inspection) ? inspection : hashData(inspection),
    ),
  );

/** Role: validator komunitas. Satu wallet hanya boleh memberi satu suara per batch. */
export const voteOnChain = (batchCode: string, approve: boolean) =>
  sendTx((c) => c.vote(toBatchId(batchCode), approve));

/** Role: validator atau admin. */
export const openDisputeOnChain = (batchCode: string) => sendTx((c) => c.openDispute(toBatchId(batchCode)));

/* ------------------------------------------------------------------ pembacaan */

export interface ChainBatch {
  batchId: string;
  originHash: string;
  inspectionHash: string;
  documentHash: string;
  producedAt: number;
  status: number;
  statusLabel: Status;
  approvals: number;
}

/** Mengambil status batch dari chain; null bila belum terdaftar. */
export async function getBatchFromChain(batchCode: string): Promise<ChainBatch | null> {
  try {
    const batchId = toBatchId(batchCode);
    const r = await getReadContract().batches(batchId);
    if (BigInt(r.producedAt) === 0n) return null;
    const status = Number(r.status);
    return {
      batchId,
      originHash: r.originHash,
      inspectionHash: r.inspectionHash,
      documentHash: r.documentHash,
      producedAt: Number(r.producedAt),
      status,
      statusLabel: STATUS_LABEL[status] ?? 'Perlu tinjauan komunitas',
      approvals: Number(r.approvals),
    };
  } catch (e) {
    if (e instanceof BlockchainError) throw e;
    throw new BlockchainError('READ_ERROR', explainError(e), e);
  }
}

/**
 * Pemeriksaan integritas yang sebenarnya: apakah data asal yang tampil di aplikasi
 * masih sama dengan hash yang dicatat di blockchain? Bernilai false bila localStorage/DB diubah.
 */
export async function verifyOriginOnChain(
  batchCode: string,
  origin: unknown,
): Promise<{ onChain: boolean; match: boolean }> {
  const batch = await getBatchFromChain(batchCode);
  if (!batch) return { onChain: false, match: false };
  return { onChain: true, match: batch.originHash === hashData(origin) };
}

export async function getRoles(address: string) {
  if (!isAddress(address)) throw new BlockchainError('INVALID_ADDRESS', 'Alamat wallet tidak valid.');
  const c = getReadContract();
  const [admin, producer, inspector, validator] = await Promise.all([
    c.admin(),
    c.producers(address),
    c.inspectors(address),
    c.validators(address),
  ]);
  return {
    isAdmin: String(admin).toLowerCase() === address.toLowerCase(),
    isProducer: Boolean(producer),
    isInspector: Boolean(inspector),
    isValidator: Boolean(validator),
  };
}

export interface ChainEvent {
  type: 'BatchCreated' | 'InspectionRecorded' | 'VoteRecorded' | 'StatusChanged';
  txHash: string;
  blockNumber: number;
  logIndex: number;
  timestamp: number; // unix detik
  actor?: string;
  detail: string;
  explorerUrl?: string;
}

/** Riwayat on-chain sebuah batch (untuk halaman audit dan /lacak/:id), terurut dari yang paling awal. */
export async function getBatchHistory(batchCode: string): Promise<ChainEvent[]> {
  try {
    const c = getReadContract();
    const batchId = toBatchId(batchCode);
    const [created, inspected, voted, changed] = await Promise.all([
      c.queryFilter(c.filters.BatchCreated(batchId), DEPLOY_BLOCK),
      c.queryFilter(c.filters.InspectionRecorded(batchId), DEPLOY_BLOCK),
      c.queryFilter(c.filters.VoteRecorded(batchId), DEPLOY_BLOCK),
      c.queryFilter(c.filters.StatusChanged(batchId), DEPLOY_BLOCK),
    ]);

    const blockTime = new Map<number, number>();
    const build = async (
      type: ChainEvent['type'],
      ev: any,
      detail: string,
      actor?: string,
    ): Promise<ChainEvent> => {
      if (!blockTime.has(ev.blockNumber)) blockTime.set(ev.blockNumber, (await ev.getBlock()).timestamp);
      return {
        type,
        txHash: ev.transactionHash,
        blockNumber: ev.blockNumber,
        logIndex: ev.index,
        timestamp: blockTime.get(ev.blockNumber) ?? 0,
        actor,
        detail,
        explorerUrl: txUrl(ev.transactionHash),
      };
    };

    const rows = await Promise.all([
      ...created.map((ev: any) => build('BatchCreated', ev, `Hash asal ${ev.args.originHash}`)),
      ...inspected.map((ev: any) =>
        build('InspectionRecorded', ev, `Hash pemeriksaan ${ev.args.inspectionHash}`, ev.args.inspector),
      ),
      ...voted.map((ev: any) =>
        build('VoteRecorded', ev, ev.args.approve ? 'Menyetujui' : 'Tidak menyetujui', ev.args.validator),
      ),
      ...changed.map((ev: any) =>
        build('StatusChanged', ev, `Status menjadi: ${STATUS_LABEL[Number(ev.args.status)] ?? ev.args.status}`),
      ),
    ]);

    return rows.sort((a, b) => a.blockNumber - b.blockNumber || a.logIndex - b.logIndex);
  } catch (e) {
    if (e instanceof BlockchainError) throw e;
    throw new BlockchainError('READ_ERROR', explainError(e), e);
  }
}
