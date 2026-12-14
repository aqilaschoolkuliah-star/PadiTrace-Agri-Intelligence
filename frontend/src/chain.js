import {BrowserProvider,Contract,JsonRpcProvider,id,keccak256,toUtf8Bytes} from 'ethers';
export const address=import.meta.env.VITE_CONTRACT_ADDRESS||'';
export const chainId=Number(import.meta.env.VITE_CHAIN_ID||31337);
export const rpc=import.meta.env.VITE_RPC_URL||'http://127.0.0.1:8545';
export const abi=['function admin() view returns(address)','function producers(address) view returns(bool)','function inspectors(address) view returns(bool)','function validators(address) view returns(bool)','function batches(bytes32) view returns(bytes32 originHash,bytes32 inspectionHash,bytes32 documentHash,uint64 producedAt,uint8 status,uint8 approvals)','function createBatch(bytes32,bytes32,bytes32,uint64)','function recordInspection(bytes32,bytes32)','function vote(bytes32,bool)','function openDispute(bytes32)','function recordDistribution(bytes32,bytes32)','function setRoles(address,bool,bool,bool)','event BatchCreated(bytes32 indexed batchId,bytes32 originHash,uint64 producedAt)','event InspectionRecorded(bytes32 indexed batchId,bytes32 inspectionHash,address indexed inspector)','event VoteRecorded(bytes32 indexed batchId,address indexed validator,bool approve)','event StatusChanged(bytes32 indexed batchId,uint8 status)','event DistributionRecorded(bytes32 indexed batchId,bytes32 indexed movementHash,address indexed actor,uint64 recordedAt)'];
export const batchKey=(v)=>id(v.trim());
export function canonical(o){if(Array.isArray(o))return '['+o.map(canonical).join(',')+']';if(o&&typeof o==='object')return '{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}';return JSON.stringify(o)??'null'}
export const hashData=(o)=>keccak256(toUtf8Bytes(canonical(o)));
// Discover MetaMask explicitly. Multiple extensions may compete for window.ethereum.
// EIP-6963 identifies providers without relying on the last wallet to inject.
let selectedMetaMask = null;
const discovered = new Map();
if (typeof window !== 'undefined') {
  window.addEventListener('eip6963:announceProvider', (event) => {
    const detail = event.detail;
    if (detail?.info?.rdns && detail?.provider?.request) {
      discovered.set(detail.info.rdns.toLowerCase(), detail.provider);
    }
  });
  window.dispatchEvent(new Event('eip6963:requestProvider'));
}
function legacyMetaMask() {
  const candidates = [window.ethereum?.providers, [window.ethereum], [window.MetaMaskEthereumProvider]].flat().filter(Boolean);
  // Do not assume isMetaMask alone implies it is not Phantom: some providers report several flags.
  return candidates.find(p => p.isMetaMask === true && p.isPhantom !== true) || null;
}
export async function getMetaMaskProvider() {
  if (selectedMetaMask) return selectedMetaMask;
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  // Give EIP-6963 providers time to announce on page load.
  for (let attempt=0; attempt<8; attempt++) {
    const provider = discovered.get('io.metamask') || discovered.get('io.metamask.flask');
    if (provider) { selectedMetaMask=provider; return provider; }
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  const fallback=legacyMetaMask();
  if (fallback) { selectedMetaMask=fallback; return fallback; }
  throw Error('Provider MetaMask tidak ditemukan. Aktifkan ekstensi MetaMask di browser lalu refresh. Phantom tidak akan dipilih otomatis.');
}
export async function getMetaMaskSigner() {
  const injected = await getMetaMaskProvider();
  return new BrowserProvider(injected).getSigner();
}
export async function connect() {
  const injected=await getMetaMaskProvider();
  const provider=new BrowserProvider(injected);
  await injected.request({method:'eth_requestAccounts'});
  const current=Number((await provider.getNetwork()).chainId);
  if(current!==chainId){
    const hex='0x'+chainId.toString(16);
    try{await injected.request({method:'wallet_switchEthereumChain',params:[{chainId:hex}]})}
    catch(e){
      if(e.code===4902 && chainId===31337){
        await injected.request({method:'wallet_addEthereumChain',params:[{chainId:hex,chainName:'Hardhat Local',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:[rpc]}]});
        await injected.request({method:'wallet_switchEthereumChain',params:[{chainId:hex}]});
      }else throw e;
    }
  }
  const signer=await getMetaMaskSigner();
  return signer.address;
}
export async function write(method,args){
  if(!address)throw Error('Smart contract belum di-deploy. Ikuti README, lalu restart Vite.');
  await connect();
  const c=new Contract(address,abi,await getMetaMaskSigner());
  const tx=await c[method](...args);
  const r=await tx.wait();
  if(!r||r.status!==1)throw Error('Transaksi gagal');
  return {txHash:r.hash,blockNumber:r.blockNumber};
}
export async function readBatch(code){if(!address)return null;const c=new Contract(address,abi,new JsonRpcProvider(rpc));const r=await c.batches(batchKey(code));if(Number(r.producedAt)===0)return null;return {originHash:r.originHash,inspectionHash:r.inspectionHash,status:Number(r.status),approvals:Number(r.approvals)}}
export async function readRoles(wallet){if(!address||!wallet)return null;const c=new Contract(address,abi,new JsonRpcProvider(rpc));return {admin:(await c.admin()).toLowerCase()===wallet.toLowerCase(),producer:await c.producers(wallet),inspector:await c.inspectors(wallet),validator:await c.validators(wallet)}}
export async function history(code){if(!address)return [];const c=new Contract(address,abi,new JsonRpcProvider(rpc));const key=batchKey(code);const types=['BatchCreated','InspectionRecorded','VoteRecorded','StatusChanged','DistributionRecorded'];const result=[];for(const type of types){try{const logs=await c.queryFilter(c.filters[type](key),Number(import.meta.env.VITE_DEPLOY_BLOCK||0));for(const l of logs)result.push({type,hash:l.transactionHash,block:l.blockNumber})}catch(e){console.warn(type,e)}}return result.sort((a,b)=>a.block-b.block)}
