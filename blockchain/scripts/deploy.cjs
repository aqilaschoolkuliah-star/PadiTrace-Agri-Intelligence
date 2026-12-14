const fs = require('fs');
const path = require('path');
const { ethers, network } = require('hardhat');
const { applyRoles } = require('./roles.cjs');

const root = path.join(__dirname, '..');

/** Menambah/menimpa KEY=VALUE di file env tanpa menghapus baris lain. */
function upsertEnv(file, values) {
  const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l !== '') : [];
  for (const [key, value] of Object.entries(values)) {
    const i = lines.findIndex((l) => l.startsWith(`${key}=`));
    if (i >= 0) lines[i] = `${key}=${value}`;
    else lines.push(`${key}=${value}`);
  }
  fs.writeFileSync(file, lines.join('\n') + '\n');
}

async function main() {
  const [deployer] = await ethers.getSigners();
  const net = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log(`Jaringan : ${network.name} (chainId ${net.chainId})`);
  console.log(`Deployer : ${deployer.address}`);
  console.log(`Saldo    : ${ethers.formatEther(balance)} ETH`);
  if (balance === 0n) throw new Error('Saldo deployer 0. Isi ETH testnet dari faucet terlebih dahulu.');

  const factory = await ethers.getContractFactory('PadiTrace');
  const contract = await factory.deploy();
  const deployTx = contract.deploymentTransaction();
  await contract.waitForDeployment();
  const receipt = await deployTx.wait();
  const address = await contract.getAddress();
  console.log(`PadiTrace di-deploy ke ${address} (blok ${receipt.blockNumber})`);

  await applyRoles(contract, deployer.address);

  const info = {
    network: network.name,
    chainId: Number(net.chainId),
    address,
    admin: deployer.address,
    txHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    deployedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.join(root, 'deployments'), { recursive: true });
  fs.writeFileSync(path.join(root, 'deployments', `${network.name}.json`), JSON.stringify(info, null, 2) + '\n');

  // Jaringan "hardhat" (in-memory) hilang setelah skrip selesai, jadi tidak ditulis ke env frontend.
  if (network.name !== 'hardhat') {
    upsertEnv(path.join(root, '..', 'frontend', '.env.local'), {
      VITE_CONTRACT_ADDRESS: address,
      VITE_CHAIN_ID: String(net.chainId),
      VITE_DEPLOY_BLOCK: String(receipt.blockNumber),
      VITE_RPC_URL: network.name === 'localhost' ? 'http://127.0.0.1:8545' : (process.env.SEPOLIA_RPC_URL || ''),
    });
    console.log('Frontend dikonfigurasi di .env.local (VITE_CONTRACT_ADDRESS, VITE_CHAIN_ID, VITE_DEPLOY_BLOCK).');
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
