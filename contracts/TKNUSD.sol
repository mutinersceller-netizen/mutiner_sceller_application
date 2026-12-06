// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

interface IBacking {
    function backing() external view returns (uint256);
}

/// @title TKN-USD — invoice-payment token, redeemable 1:1 for fiat (bank leg simulated).
contract TKNUSD is ERC20, AccessControl {
    bytes32 public constant TREASURY = keccak256("TREASURY");

    IBacking public immutable vault;

    event Redeemed(address indexed from, uint256 amount, string bankRef);

    error InsufficientBacking(uint256 requestedSupply, uint256 backing);
    error InvalidBankRef();

    constructor(IBacking vault_, address admin) ERC20("Mutiner Token USD", "TKN-USD") {
        vault = vault_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Mint to a supplier. Reverts if the new supply would exceed the vault's backing.
    function mintFor(address to, uint256 amount) external onlyRole(TREASURY) {
        uint256 b = vault.backing();
        uint256 next = totalSupply() + amount;
        if (next > b) revert InsufficientBacking(next, b);
        _mint(to, amount);
    }

    /// @notice Burn the caller's tokens and signal a fiat payout to `bankRef`.
    function redeem(uint256 amount, string calldata bankRef) external {
        uint256 len = bytes(bankRef).length;
        if (len == 0 || len > 64) revert InvalidBankRef();
        _burn(msg.sender, amount);
        emit Redeemed(msg.sender, amount, bankRef);
    }
}
