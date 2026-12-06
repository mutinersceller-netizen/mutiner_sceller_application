// Hardhat is only used to compile the contracts (artifacts/ → read by scripts/deploy.ts).
require('dotenv').config({ path: '.env.local' });

/** @type {import('hardhat/config').HardhatUserConfig} */
module.exports = {
  solidity: {
    version: '0.8.24',
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'paris' },
  },
};
