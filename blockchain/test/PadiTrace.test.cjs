const { expect } = require('chai');
const { ethers } = require('hardhat');

const ID = ethers.id('BATCH-001');
const H = (s) => ethers.id(s);
const now = () => Math.floor(Date.now() / 1000);

async function setup() {
  const [admin, producer, inspector, v1, v2, outsider] = await ethers.getSigners();
  const c = await (await ethers.getContractFactory('PadiTrace')).deploy();
  await c.waitForDeployment();
  await c.setRoles(producer.address, true, false, false);
  await c.setRoles(inspector.address, false, true, false);
  await c.setRoles(v1.address, false, false, true);
  await c.setRoles(v2.address, false, false, true);
  return { c, admin, producer, inspector, v1, v2, outsider };
}

async function withBatch() {
  const ctx = await setup();
  await ctx.c.connect(ctx.producer).createBatch(ID, H('asal'), H('dokumen'), now());
  return ctx;
}

describe('PadiTrace', () => {
  it('hanya produsen/admin yang boleh membuat batch, dan tidak boleh duplikat', async () => {
    const { c, producer, outsider } = await setup();
    await expect(c.connect(outsider).createBatch(ID, H('a'), H('d'), now())).to.be.revertedWith('PRODUCER_ONLY');
    await c.connect(producer).createBatch(ID, H('a'), H('d'), now());
    await expect(c.connect(producer).createBatch(ID, H('a'), H('d'), now())).to.be.revertedWith('INVALID_OR_DUPLICATE');
  });

  it('hanya pemeriksa yang boleh mencatat pemeriksaan pada batch yang ada', async () => {
    const { c, inspector, outsider } = await withBatch();
    await expect(c.connect(outsider).recordInspection(ID, H('i'))).to.be.revertedWith('INSPECTOR_ONLY');
    await expect(c.connect(inspector).recordInspection(H('tidak-ada'), H('i'))).to.be.revertedWith('UNKNOWN_BATCH');
    await c.connect(inspector).recordInspection(ID, H('i'));
    expect((await c.batches(ID)).status).to.equal(1n); // Reviewed
  });

  it('batch terverifikasi komunitas setelah 2 validator berbeda menyetujui', async () => {
    const { c, v1, v2, outsider } = await withBatch();
    await c.recordInspection(ID, H('inspeksi'));
    await expect(c.connect(outsider).vote(ID, true)).to.be.revertedWith('VALIDATOR_ONLY');
    await c.connect(v1).vote(ID, true);
    expect((await c.batches(ID)).approvals).to.equal(1n);
    expect((await c.batches(ID)).status).to.not.equal(2n);
    await expect(c.connect(v1).vote(ID, true)).to.be.revertedWith('ALREADY_VOTED');
    await c.connect(v2).vote(ID, true);
    expect((await c.batches(ID)).status).to.equal(2n); // CommunityVerified
  });

  it('sengketa menutup voting dan hanya admin yang dapat menyelesaikannya', async () => {
    const { c, v1, v2, outsider } = await withBatch();
    await c.recordInspection(ID, H('inspeksi'));
    await expect(c.connect(outsider).openDispute(ID)).to.be.revertedWith('NOT_AUTHORIZED');
    await c.connect(v1).openDispute(ID);
    expect((await c.batches(ID)).status).to.equal(3n); // Disputed
    await expect(c.connect(v2).vote(ID, true)).to.be.revertedWith('ACTIVE_DISPUTE');
    await expect(c.connect(v1).resolveDispute(ID, 1)).to.be.revertedWith('ADMIN_ONLY');
    await c.resolveDispute(ID, 1);
    expect((await c.batches(ID)).status).to.equal(1n);
  });

  it('ambang validator minimal 2', async () => {
    const { c } = await setup();
    await expect(c.setThreshold(1)).to.be.revertedWith('MIN_TWO_VALIDATORS');
    await c.setThreshold(3);
    expect(await c.threshold()).to.equal(3n);
  });
});
