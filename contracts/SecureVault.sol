// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title SecureVault — the "Money Market 5.2% APY" instrument.
/// @notice Holds MockUSDC principal. Yield is a simulated, time-based accrual (no real yield source).
///         backing() is the principal only: simulated yield never backs TKN-USD.
contract SecureVault is AccessControl {
    using SafeERC20 for IERC20;

    bytes32 public constant TREASURY = keccak256("TREASURY");
    uint256 public constant APY_BPS = 520;
    uint256 private constant YEAR = 365 days;

    IERC20 public immutable asset;
    IERC20 public token; // TKN-USD, set once after deployment

    uint256 public principal;
    uint256 public lastAccrual;
    uint256 private accruedStored;

    event Deposited(address indexed by, uint256 amount, uint256 newPrincipal);
    event Withdrawn(address indexed by, uint256 amount, uint256 newPrincipal);
    event TokenSet(address indexed token);

    error ZeroAmount();
    error ExceedsPrincipal(uint256 requested, uint256 principal);
    error WouldUnbackToken(uint256 remaining, uint256 outstanding);

    constructor(IERC20 asset_, address admin) {
        asset = asset_;
        lastAccrual = block.timestamp;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function setToken(IERC20 token_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(address(token) == address(0), "token already set");
        token = token_;
        emit TokenSet(address(token_));
    }

    /// @notice principal × 520 bps × elapsed / 365 days (plus previously checkpointed accrual).
    function accrued() public view returns (uint256) {
        return accruedStored + (principal * APY_BPS * (block.timestamp - lastAccrual)) / (10_000 * YEAR);
    }

    /// @notice Amount of TKN-USD the vault can back (principal only).
    function backing() external view returns (uint256) {
        return principal;
    }

    function deposit(uint256 amount) external onlyRole(TREASURY) {
        if (amount == 0) revert ZeroAmount();
        _checkpoint();
        asset.safeTransferFrom(msg.sender, address(this), amount);
        principal += amount;
        emit Deposited(msg.sender, amount, principal);
    }

    function withdraw(uint256 amount) external onlyRole(TREASURY) {
        if (amount == 0) revert ZeroAmount();
        if (amount > principal) revert ExceedsPrincipal(amount, principal);
        uint256 outstanding = address(token) == address(0) ? 0 : token.totalSupply();
        if (principal - amount < outstanding) revert WouldUnbackToken(principal - amount, outstanding);
        _checkpoint();
        principal -= amount;
        asset.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount, principal);
    }

    function _checkpoint() internal {
        accruedStored = accrued();
        lastAccrual = block.timestamp;
    }
}
