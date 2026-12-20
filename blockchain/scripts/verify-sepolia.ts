import fs from 'node:fs/promises';
import path from 'node:path';
import { ethers, run } from 'hardhat';
import type { DeployedBountyChain } from './deploy';

async function main(): Promise<void> {
  const network = await ethers.provider.getNetwork();
  if (network.chainId === 31337n || network.chainId === 1n) {
    throw new Error('Verification script targets testnets such as Ethereum Sepolia (11155111).');
  }
  if (!process.env.ETHERSCAN_API_KEY) {
    throw new Error('ETHERSCAN_API_KEY is required in blockchain/.env for verification.');
  }

  const manifestPath = path.resolve(__dirname, '..', 'deployments', `${network.chainId}.json`);
  const raw = await fs.readFile(manifestPath, 'utf8');
  const manifest = JSON.parse(raw) as DeployedBountyChain;

  const targets: Array<{ name: string; address: string; args: unknown[] }> = [
    { name: 'BountyFactory', address: manifest.factoryAddress, args: [manifest.deployer] },
    { name: 'Reputation', address: manifest.reputationAddress, args: [manifest.deployer] },
    {
      name: 'SubmissionRegistry',
      address: manifest.registryAddress,
      args: [manifest.deployer, manifest.factoryAddress, manifest.reputationAddress],
    },
    {
      name: 'BountyEscrow',
      address: manifest.escrowAddress,
      args: [
        manifest.deployer,
        manifest.factoryAddress,
        manifest.registryAddress,
        manifest.reputationAddress,
      ],
    },
    {
      name: 'DisputeResolver',
      address: manifest.disputeResolverAddress,
      args: [
        manifest.deployer,
        manifest.arbitrator,
        manifest.factoryAddress,
        manifest.registryAddress,
        manifest.escrowAddress,
      ],
    },
  ];

  for (const target of targets) {
    console.log(`Verifying ${target.name} at ${target.address}...`);
    try {
      await run('verify:verify', {
        address: target.address,
        constructorArguments: target.args,
      });
      console.log(`Verified ${target.name}`);
    } catch (error) {
      console.warn(
        `${target.name} verification note:`,
        error instanceof Error ? error.message : String(error),
      );
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
