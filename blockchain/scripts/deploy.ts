import fs from 'node:fs/promises';
import path from 'node:path';
import { ethers, run } from 'hardhat';

export interface DeployedBountyChain {
  network: string;
  chainId: number;
  deployer: string;
  admin: string;
  arbitrator: string;
  deployedAt: string;
  factoryAddress: string;
  reputationAddress: string;
  registryAddress: string;
  escrowAddress: string;
  disputeResolverAddress: string;
}

export async function deployProtocol(
  adminAddress: string,
  arbitratorAddress: string,
): Promise<
  Omit<
    DeployedBountyChain,
    'network' | 'chainId' | 'deployer' | 'admin' | 'arbitrator' | 'deployedAt'
  >
> {
  const [deployer] = await ethers.getSigners();
  const bootstrapAdmin = deployer.address;

  const Factory = await ethers.getContractFactory('BountyFactory');
  const factory = await Factory.deploy(bootstrapAdmin);
  await factory.waitForDeployment();
  const factoryAddress = await factory.getAddress();

  const Reputation = await ethers.getContractFactory('Reputation');
  const reputation = await Reputation.deploy(bootstrapAdmin);
  await reputation.waitForDeployment();
  const reputationAddress = await reputation.getAddress();

  const Registry = await ethers.getContractFactory('SubmissionRegistry');
  const registry = await Registry.deploy(bootstrapAdmin, factoryAddress, reputationAddress);
  await registry.waitForDeployment();
  const registryAddress = await registry.getAddress();

  const Escrow = await ethers.getContractFactory('BountyEscrow');
  const escrow = await Escrow.deploy(
    bootstrapAdmin,
    factoryAddress,
    registryAddress,
    reputationAddress,
  );
  await escrow.waitForDeployment();
  const escrowAddress = await escrow.getAddress();

  const Dispute = await ethers.getContractFactory('DisputeResolver');
  const disputeResolver = await Dispute.deploy(
    bootstrapAdmin,
    arbitratorAddress,
    factoryAddress,
    registryAddress,
    escrowAddress,
  );
  await disputeResolver.waitForDeployment();
  const disputeResolverAddress = await disputeResolver.getAddress();

  const updaterRole = await reputation.UPDATER_ROLE();
  await (await reputation.grantRole(updaterRole, registryAddress)).wait();
  await (await reputation.grantRole(updaterRole, escrowAddress)).wait();

  const escrowRole = await registry.ESCROW_ROLE();
  const disputeRole = await registry.DISPUTE_ROLE();
  await (await registry.grantRole(escrowRole, escrowAddress)).wait();
  await (await registry.grantRole(disputeRole, disputeResolverAddress)).wait();

  const disputeResolverRole = await escrow.DISPUTE_RESOLVER_ROLE();
  await (await escrow.grantRole(disputeResolverRole, disputeResolverAddress)).wait();

  if (adminAddress.toLowerCase() !== bootstrapAdmin.toLowerCase()) {
    const defaultAdminRole = await factory.DEFAULT_ADMIN_ROLE();
    const governanceRole = await factory.GOVERNANCE_ROLE();
    await (await factory.grantRole(defaultAdminRole, adminAddress)).wait();
    await (await factory.grantRole(governanceRole, adminAddress)).wait();
    await (await factory.renounceRole(governanceRole, bootstrapAdmin)).wait();
    await (await factory.renounceRole(defaultAdminRole, bootstrapAdmin)).wait();

    for (const contract of [reputation, registry, escrow, disputeResolver]) {
      await (await contract.grantRole(defaultAdminRole, adminAddress)).wait();
      await (await contract.renounceRole(defaultAdminRole, bootstrapAdmin)).wait();
    }
  }

  return {
    factoryAddress,
    reputationAddress,
    registryAddress,
    escrowAddress,
    disputeResolverAddress,
  };
}

async function verifyContract(address: string, constructorArguments: unknown[]): Promise<void> {
  try {
    await run('verify:verify', { address, constructorArguments });
    console.log(`Verified ${address} on Etherscan`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.toLowerCase().includes('already verified')) {
      console.log(`Already verified: ${address}`);
    } else {
      console.warn(`Verification skipped/failed for ${address}: ${message}`);
    }
  }
}

async function main(): Promise<void> {
  const network = await ethers.provider.getNetwork();
  if (network.chainId === 1n) {
    throw new Error('Refusing to deploy experimental contracts to Ethereum Mainnet.');
  }

  const signers = await ethers.getSigners();
  const deployer = signers[0];
  const adminAddress = process.env.PROTOCOL_ADMIN_ADDRESS || deployer.address;
  const arbitratorAddress =
    process.env.ARBITRATOR_ADDRESS || (signers[1] ? signers[1].address : deployer.address);

  console.log(
    `Deploying BountyChain protocol on chainId=${network.chainId} from ${deployer.address}`,
  );
  const contracts = await deployProtocol(adminAddress, arbitratorAddress);

  const manifest: DeployedBountyChain = {
    network: network.name || `chain-${network.chainId}`,
    chainId: Number(network.chainId),
    deployer: deployer.address,
    admin: adminAddress,
    arbitrator: arbitratorAddress,
    deployedAt: new Date().toISOString(),
    ...contracts,
  };

  const outDir = path.resolve(__dirname, '..', 'deployments');
  await fs.mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, `${manifest.chainId}.json`);
  await fs.writeFile(outPath, JSON.stringify(manifest, null, 2), 'utf8');

  console.log('Deployment complete:');
  console.log(JSON.stringify(manifest, null, 2));
  console.log('\n--- Copy to frontend/.env ---');
  console.log(`VITE_TARGET_CHAIN_ID=${manifest.chainId}`);
  console.log(`VITE_BOUNTY_FACTORY_ADDRESS=${manifest.factoryAddress}`);
  console.log(`VITE_BOUNTY_ESCROW_ADDRESS=${manifest.escrowAddress}`);
  console.log(`VITE_SUBMISSION_REGISTRY_ADDRESS=${manifest.registryAddress}`);
  console.log(`VITE_REPUTATION_CONTRACT_ADDRESS=${manifest.reputationAddress}`);
  console.log(`VITE_DISPUTE_RESOLVER_ADDRESS=${manifest.disputeResolverAddress}`);

  console.log('\n--- Copy to backend/.env ---');
  console.log(`CHAIN_ID=${manifest.chainId}`);
  console.log(`BOUNTY_FACTORY_ADDRESS=${manifest.factoryAddress}`);
  console.log(`BOUNTY_ESCROW_ADDRESS=${manifest.escrowAddress}`);
  console.log(`SUBMISSION_REGISTRY_ADDRESS=${manifest.registryAddress}`);
  console.log(`REPUTATION_CONTRACT_ADDRESS=${manifest.reputationAddress}`);
  console.log(`DISPUTE_RESOLVER_ADDRESS=${manifest.disputeResolverAddress}`);

  if (network.chainId !== 31337n && process.env.ETHERSCAN_API_KEY) {
    console.log('\nVerifying deployed contracts on Etherscan...');
    await verifyContract(contracts.factoryAddress, [deployer.address]);
    await verifyContract(contracts.reputationAddress, [deployer.address]);
    await verifyContract(contracts.registryAddress, [
      deployer.address,
      contracts.factoryAddress,
      contracts.reputationAddress,
    ]);
    await verifyContract(contracts.escrowAddress, [
      deployer.address,
      contracts.factoryAddress,
      contracts.registryAddress,
      contracts.reputationAddress,
    ]);
    await verifyContract(contracts.disputeResolverAddress, [
      deployer.address,
      arbitratorAddress,
      contracts.factoryAddress,
      contracts.registryAddress,
      contracts.escrowAddress,
    ]);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
