// Menambah/mengubah role setelah deploy:  npm run chain:roles:sepolia
const fs = require('fs');
const path = require('path');
const { ethers, network } = require('hardhat');
const { applyRoles } = require('./roles.cjs');

async function main() {
  const file = path.join(__dirname, '..', 'deployments', `${network.name}.json`);
  if (!fs.existsSync(file)) throw new Error(`Belum ada deployments/${network.name}.json. Jalankan deploy dulu.`);
  const { address } = JSON.parse(fs.readFileSync(file, 'utf8'));

  const [signer] = await ethers.getSigners();
  const contract = await ethers.getContractAt('PadiTrace', address, signer);
  if ((await contract.admin()) !== signer.address) throw new Error('Akun ini bukan admin kontrak.');

  await applyRoles(contract, signer.address);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
