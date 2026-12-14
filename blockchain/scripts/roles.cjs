const { ethers } = require('hardhat');

const parseList = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);

/**
 * Membaca PRODUCER_ADDRESSES, INSPECTOR_ADDRESSES, VALIDATOR_ADDRESSES (dipisah koma)
 * lalu memanggil setRoles() satu kali per alamat.
 * PENTING: setRoles menimpa ketiga role sekaligus, jadi cantumkan alamat di SEMUA daftar
 * yang diperlukan untuk wallet tersebut.
 */
async function applyRoles(contract, adminAddress) {
  const lists = {
    producer: parseList(process.env.PRODUCER_ADDRESSES),
    inspector: parseList(process.env.INSPECTOR_ADDRESSES),
    validator: parseList(process.env.VALIDATOR_ADDRESSES),
  };

  const flagsByAddress = new Map();
  for (const [role, list] of Object.entries(lists)) {
    for (const raw of list) {
      if (!ethers.isAddress(raw)) {
        throw new Error(`Alamat tidak valid di ${role.toUpperCase()}_ADDRESSES: ${raw}`);
      }
      const address = ethers.getAddress(raw);
      const flags = flagsByAddress.get(address) ?? { producer: false, inspector: false, validator: false };
      flags[role] = true;
      flagsByAddress.set(address, flags);
    }
  }

  // Admin otomatis validator saat deploy; jangan sampai tercabut oleh setRoles.
  const admin = ethers.getAddress(adminAddress);
  if (flagsByAddress.has(admin)) flagsByAddress.get(admin).validator = true;

  if (flagsByAddress.size === 0) {
    console.log('Tidak ada alamat role di .env (PRODUCER/INSPECTOR/VALIDATOR_ADDRESSES). Lewati setRoles.');
    return;
  }

  for (const [address, f] of flagsByAddress) {
    const tx = await contract.setRoles(address, f.producer, f.inspector, f.validator);
    await tx.wait();
    console.log(`Role ${address} -> produsen:${f.producer} pemeriksa:${f.inspector} validator:${f.validator}`);
  }
}

module.exports = { applyRoles };
